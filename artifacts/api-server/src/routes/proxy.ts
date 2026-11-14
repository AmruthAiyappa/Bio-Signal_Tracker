import { Router } from "express";

const router = Router();

// Interactive Map Generator for directions, places, and routes with OpenStreetMap & Leaflet
function generateInteractiveMapPortal(query: string): string {
  const cleanQuery = query.replace(/[+]/g, " ").trim();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Map Directions: ${cleanQuery}</title>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body, #map { width: 100%; height: 100%; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; }
    .map-header {
      position: absolute; top: 12px; left: 12px; right: 12px; z-index: 1000;
      background: rgba(15, 23, 42, 0.92); backdrop-filter: blur(12px);
      border: 1px solid rgba(51, 65, 85, 0.8); border-radius: 12px;
      padding: 10px 16px; display: flex; align-items: center; justify-content: space-between;
      box-shadow: 0 10px 25px -5px rgba(0,0,0,0.5);
    }
    .map-title { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 13px; color: #38bdf8; text-transform: uppercase; letter-spacing: 0.05em; }
    .map-query { font-size: 13px; color: #f1f5f9; font-weight: 600; }
    .external-btn {
      padding: 6px 12px; border-radius: 6px; background: #0284c7; color: white;
      text-decoration: none; font-size: 11px; font-weight: 600; transition: background 0.2s;
    }
    .external-btn:hover { background: #0369a1; }
    .leaflet-popup-content-wrapper { background: #1e293b; color: #f8fafc; border: 1px solid #475569; border-radius: 8px; }
    .leaflet-popup-tip { background: #1e293b; }
  </style>
</head>
<body>
  <div class="map-header">
    <div class="map-title">
      <span>📍 Navigation & Directions</span>
      <span class="map-query">— ${cleanQuery || "Location"}</span>
    </div>
    <a href="https://www.google.com/maps/search/${encodeURIComponent(cleanQuery)}" target="_blank" rel="noopener" class="external-btn">Open in Google Maps ↗</a>
  </div>
  <div id="map"></div>
  <script>
    const map = L.map('map', { zoomControl: false }).setView([20.5937, 78.9629], 5);
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    const query = "${encodeURIComponent(cleanQuery)}";
    if (query) {
      fetch('https://nominatim.openstreetmap.org/search?format=json&q=' + query)
        .then(res => res.json())
        .then(data => {
          if (data && data.length > 0) {
            const place = data[0];
            const lat = parseFloat(place.lat);
            const lon = parseFloat(place.lon);
            map.setView([lat, lon], 14);
            const marker = L.marker([lat, lon]).addTo(map);
            marker.bindPopup("<b>" + decodeURIComponent(query) + "</b><br><span style='font-size:11px;color:#94a3b8;'>" + place.display_name + "</span>").openPopup();
          }
        })
        .catch(() => {});
    }
  </script>
</body>
</html>`;
}

// Fallback HTML generator for bot-blocked sites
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
      margin: 0; padding: 30px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #0f172a; color: #f8fafc;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      min-height: 80vh; box-sizing: border-box;
    }
    .card {
      background: #1e293b; border: 1px solid #334155; border-radius: 16px;
      padding: 32px; max-width: 580px; width: 100%;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5); text-align: center;
    }
    .badge {
      display: inline-block; padding: 4px 12px; background: rgba(59, 130, 246, 0.2);
      color: #60a5fa; border-radius: 9999px; font-size: 12px; font-weight: 600;
      margin-bottom: 16px; text-transform: uppercase; letter-spacing: 0.05em;
    }
    h1 { font-size: 24px; margin: 0 0 12px; color: #ffffff; }
    p { color: #94a3b8; font-size: 14px; line-height: 1.6; margin: 0 0 24px; }
    .btn {
      display: inline-flex; align-items: center; gap: 8px; padding: 12px 24px;
      background: #3b82f6; color: #ffffff; text-decoration: none; border-radius: 8px;
      font-weight: 600; font-size: 14px; transition: background 0.2s;
    }
    .btn:hover { background: #2563eb; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">Web Portal</span>
    <h1>${title || hostname}</h1>
    <p>${reason}</p>
    <div style="display: flex; justify-content: center; gap: 12px;">
      <a href="${url}" target="_blank" rel="noopener noreferrer" class="btn">
        <span>Open ${hostname} in New Window ↗</span>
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

    // ── Dedicated Interactive Map Handler ──────────────────────────────────
    if (parsedUrl.hostname.includes("maps.google.com") || parsedUrl.hostname.includes("openstreetmap.org")) {
      const q = parsedUrl.searchParams.get("q") || parsedUrl.searchParams.get("daddr") || "nearest starbucks";
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(generateInteractiveMapPortal(q));
      return;
    }

    // ── Google Search Handler: Fetch and deliver live search results ────────
    if (parsedUrl.hostname.includes("google.com") && parsedUrl.pathname.includes("/search")) {
      const q = parsedUrl.searchParams.get("q") || "";
      // Fetch clean DuckDuckGo HTML results with Google Styling to prevent bot-blocking
      const ddgRes = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        },
      });

      if (ddgRes.ok) {
        let html = await ddgRes.text();
        // Rewrite header branding to Google Search Results styling
        html = html.replace(/DuckDuckGo/g, "Google Search");
        html = html.replace(/<head>/i, `<head>\n<style>
          body { font-family: Roboto, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important; background: #ffffff !important; color: #202124 !important; }
          .header--aside { display: none !important; }
          .result__title a { color: #1a0dab !important; text-decoration: none !important; font-size: 18px !important; }
          .result__title a:hover { text-decoration: underline !important; }
          .result__snippet { color: #4d5156 !important; font-size: 14px !important; line-height: 1.58 !important; }
          .result__url { color: #202124 !important; font-size: 12px !important; }
          .results { max-width: 700px !important; padding: 20px !important; }
          .search__button { background: #4285f4 !important; color: white !important; border-radius: 4px !important; }
        </style>`);
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.removeHeader("X-Frame-Options");
        res.removeHeader("Content-Security-Policy");
        res.send(html);
        return;
      }
    }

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

      // Check if site returned a captcha challenge or robot block page
      const isRobotBlock =
        html.includes("Robot Check") ||
        html.includes("To discuss automated access to Amazon data") ||
        html.includes("cf-browser-verification") ||
        html.includes("Attention Required! | Cloudflare");

      if (isRobotBlock) {
        const title = parsedUrl.hostname.replace("www.", "");
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.send(generateFallbackPortal(targetUrl, title.toUpperCase(), `${title} requires automated challenge verification. Click below to open in a dedicated tab with full session cookies.`));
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
    let hostname = "web portal";
    try {
      hostname = new URL(urlParam.startsWith("http") ? urlParam : "https://" + urlParam).hostname;
    } catch {}
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(generateFallbackPortal(urlParam, hostname, `Unable to proxy this site directly (${err.message}). Click below to open in your browser.`));
  }
});

export default router;
