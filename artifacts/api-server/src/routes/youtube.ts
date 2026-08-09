import { Router } from "express";

const router = Router();

export interface YouTubeVideoItem {
  id: string;
  title: string;
  author: string;
  thumbnail: string;
  duration?: string;
}

router.get("/youtube/search", async (req, res): Promise<void> => {
  const query = (req.query.q as string)?.trim() || "trending";

  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    const html = await response.text();
    const videos: YouTubeVideoItem[] = [];

    // Method 1: Extract ytInitialData JSON
    const jsonMatch = html.match(/ytInitialData\s*=\s*({.+?});<\/script>/s);
    if (jsonMatch && jsonMatch[1]) {
      try {
        const data = JSON.parse(jsonMatch[1]);
        const contents =
          data.contents?.twoColumnSearchResultsRenderer?.primaryContents
            ?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents ||
          [];

        for (const item of contents) {
          const vr = item.videoRenderer;
          if (vr && vr.videoId) {
            const title = vr.title?.runs?.[0]?.text || vr.title?.simpleText || "Video";
            const author = vr.ownerText?.runs?.[0]?.text || "YouTube Creator";
            const thumbnail =
              vr.thumbnail?.thumbnails?.[0]?.url ||
              `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`;
            const duration = vr.lengthText?.simpleText || "";

            videos.push({
              id: vr.videoId,
              title,
              author,
              thumbnail,
              duration,
            });

            if (videos.length >= 8) break;
          }
        }
      } catch (err) {
        // Fallback to regex extraction
      }
    }

    // Method 2: Fallback regex extraction if ytInitialData parsing was empty
    if (videos.length === 0) {
      const videoIdRegex = /\/watch\?v=([a-zA-Z0-9_-]{11})/g;
      const foundIds = new Set<string>();
      let m;
      while ((m = videoIdRegex.exec(html)) !== null) {
        const id = m[1];
        if (!foundIds.has(id) && id !== "00000000000") {
          foundIds.add(id);
          videos.push({
            id,
            title: `${query} Video (${videos.length + 1})`,
            author: "YouTube Creator",
            thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          });
          if (videos.length >= 8) break;
        }
      }
    }

    res.json({
      query,
      results: videos,
    });
  } catch (error: any) {
    res.status(500).json({
      error: `Failed to search YouTube: ${error.message}`,
      results: [],
    });
  }
});

export default router;
