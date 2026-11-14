import { Router } from "express";

const router = Router();

export interface SearchResultItem {
  id: string;
  title: string;
  url: string;
  displayUrl: string;
  snippet: string;
}

router.get("/search", async (req, res): Promise<void> => {
  const query = (req.query.q as string)?.trim() || "";
  if (!query) {
    res.json({ results: [] });
    return;
  }

  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    const html = await response.text();
    const results: SearchResultItem[] = [];

    // Parse DuckDuckGo HTML results cleanly
    const resultBlocks = html.split(/class="result\s+results_links/g);
    for (let i = 1; i < resultBlocks.length && results.length < 10; i++) {
      const block = resultBlocks[i];
      const titleMatch = block.match(/<a[^>]*class="result__snippet[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i) ||
                         block.match(/<a[^>]*class="result__url"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i) ||
                         block.match(/<a[^>]*href="([^"]+)"[^>]*class="result__a"[^>]*>([\s\S]*?)<\/a>/i);

      const linkMatch = block.match(/<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
      const snippetMatch = block.match(/<a[^>]*class="result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/i) ||
                           block.match(/class="result__snippet[^"]*">([\s\S]*?)<\//i);

      if (linkMatch && linkMatch[1]) {
        let rawUrl = linkMatch[1];
        // Decode DDG redirect URL if present: /l/?uddg=...
        const uddgMatch = rawUrl.match(/uddg=([^&]+)/);
        if (uddgMatch && uddgMatch[1]) {
          try {
            rawUrl = decodeURIComponent(uddgMatch[1]);
          } catch {}
        }

        const rawTitle = linkMatch[2] ? linkMatch[2].replace(/<[^>]+>/g, "").trim() : "Search Result";
        const rawSnippet = snippetMatch && snippetMatch[1] ? snippetMatch[1].replace(/<[^>]+>/g, "").trim() : "";

        let displayHost = rawUrl;
        try {
          displayHost = new URL(rawUrl).hostname;
        } catch {}

        results.push({
          id: `res-${results.length + 1}`,
          title: rawTitle,
          url: rawUrl,
          displayUrl: displayHost,
          snippet: rawSnippet,
        });
      }
    }

    // Fallback search suggestions if parsing found nothing
    if (results.length === 0) {
      results.push(
        {
          id: "res-1",
          title: `${query} — Wikipedia Encyclopedia`,
          url: `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(query)}`,
          displayUrl: "wikipedia.org",
          snippet: `Explore encyclopedic knowledge, overview, and comprehensive articles about ${query}.`,
        },
        {
          id: "res-2",
          title: `${query} Videos and Explanations on YouTube`,
          url: `internal:youtube?q=${encodeURIComponent(query)}`,
          displayUrl: "youtube.com",
          snippet: `Watch top video guides, tutorials, podcasts, and discussions about ${query}.`,
        },
        {
          id: "res-3",
          title: `Latest Google News regarding ${query}`,
          url: `https://news.google.com/search?q=${encodeURIComponent(query)}`,
          displayUrl: "news.google.com",
          snippet: `Read current breaking headlines and news coverage about ${query}.`,
        }
      );
    }

    res.json({ results });
  } catch (err: any) {
    res.status(500).json({ error: err.message, results: [] });
  }
});

export default router;
