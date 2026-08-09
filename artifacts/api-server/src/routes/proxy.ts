import { Router } from "express";

const router = Router();

// Fallback HTML generator for sites with strict bot blocks (e.g. Amazon robot challenge, login walls)
function generateFallbackPortal(url: string, title: string, reason: string): string {
  const parsed = new URL(url);
  const hostname = parsed.hostname;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} — JARVIS Web Viewport</title>
  <style>
    body {
      margin: 0;
      padding: 30px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #0f172a;
      color: #f8fafc;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 80vh;
      box-sizing: border-box;
    }
    .card {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 16px;
      padding: 32px;
      max-width: 580px;
      width: 100%;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5);
      text-align: center;
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      background: rgba(59, 130, 246, 0.2);
      color: #60a5fa;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 16px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    h1 {
      font-size: 24px;
      margin: 0 0 12px;
      color: #ffffff;
    }
    p {
      color: #94a3b8;
      font-size: 14px;
      line-height: 1.6;
      margin: 0 0 24px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 12px 24px;
      background: #3b82f6;
      color: #ffffff;
      text-decoration: none;
      border-radius: 8px;
      font-weight: 600;
      font-size: 14px;
      transition: background 0.2s;
    }
    .btn:hover {
      background: #2563eb;
    }
    .search-box {
      margin-top: 20px;
      display: flex;
      gap: 8px;
    }
    .search-input {
      flex: 1;
      padding: 10px 14px;
      border-radius: 8px;
      border: 1px solid #475569;
      background: #0f172a;
      color: #f8fafc;
      font-size: 14px;
    }
    .search-btn {
      padding: 10px 16px;
      border-radius: 8px;
      border: none;
      background: #10b981;
      color: white;
      font-weight: 600;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">Protected Web Portal</span>
    <h1>${title || hostname}</h1>
    <p>${reason}</p>
    <div style="display: flex; justify-content: center; gap: 12px;">
      <a href="${url}" target="_blank" rel="noopener noreferrer" class="btn">
        <span>Launch ${hostname} in Dedicated Tab ↗</span>
      </a>
    </div>
  </div>
</body>
</html>`;
}

router.get("/proxy", async (req, res): Promise<void> => {
  const urlParam = req.query.url as string;
  if (!urlParam) {
    res.status(400).send("url parameter is required");
    return;
  }

  try {
    let targetUrl = urlParam.trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      targetUrl = "https://" + targetUrl;
    }

    const parsedUrl = new URL(targetUrl);

    // Fetch target with real Chrome 128 headers
    const response = await fetch(targetUrl, {
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Sec-Ch-Ua": '"Chromium";v="128", "Not;A=Brand";v="24", "Google Chrome";v="128"',
        "Sec-Ch-Ua-Mobile": "?0",
        "Sec-Ch-Ua-Platform": '"Windows"',
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1",
        "Upgrade-Insecure-Requests": "1",
      },
    });

    const contentType = response.headers.get("content-type") || "";

    if (contentType.includes("text/html")) {
      let html = await response.text();

      // Check if site returned a captcha challenge or robot block page (Amazon, Cloudflare, etc.)
      const isRobotBlock =
        html.includes("Robot Check") ||
        html.includes("To discuss automated access to Amazon data") ||
        html.includes("cf-browser-verification") ||
        html.includes("Attention Required! | Cloudflare");

      if (isRobotBlock) {
        const title = parsedUrl.hostname.replace("www.", "");
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.send(generateFallbackPortal(targetUrl, title.toUpperCase(), `${title} requires automated challenge verification. You can open it directly in a dedicated tab with full session cookies.`));
        return;
      }

      // Base URL tag for relative assets
      const baseHref = `${parsedUrl.origin}${parsedUrl.pathname}${parsedUrl.pathname.endsWith("/") ? "" : "/"}`;
      const baseTag = `<base href="${baseHref}">`;

      if (html.includes("<head>")) {
        html = html.replace("<head>", `<head>\n${baseTag}`);
      } else if (html.includes("<HEAD>")) {
        html = html.replace("<HEAD>", `<HEAD>\n${baseTag}`);
      } else {
        html = baseTag + html;
      }

      // Frame Buster prevention script
      const antiBustScript = `
        <script>
          try {
            window.top = window.self;
          } catch(e) {}
        </script>
      `;

      if (html.includes("</head>")) {
        html = html.replace("</head>", `${antiBustScript}\n</head>`);
      } else if (html.includes("</HEAD>")) {
        html = html.replace("</HEAD>", `${antiBustScript}\n</HEAD>`);
      } else {
        html = html + antiBustScript;
      }

      // Set clean headers stripping frame blockers
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.removeHeader("X-Frame-Options");
      res.removeHeader("Content-Security-Policy");
      res.send(html);
    } else {
      res.redirect(targetUrl);
    }
  } catch (err: any) {
    const parsed = new URL(urlParam.startsWith("http") ? urlParam : "https://" + urlParam);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(generateFallbackPortal(urlParam, parsed.hostname, `Unable to proxy this site directly (${err.message}). Click below to open in your browser.`));
  }
});

export default router;
