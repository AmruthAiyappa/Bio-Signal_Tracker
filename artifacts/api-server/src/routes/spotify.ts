import { Router } from "express";

const router = Router();

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  artwork: string;
  previewUrl: string;
  durationMs: number;
  spotifyUri?: string;
}

// Popular playlists fallback
const POPULAR_PLAYLISTS = [
  { id: "37i9dQZF1DXcBWIGoYBM5M", name: "Today's Top Hits", artist: "Spotify", artwork: "https://i.scdn.co/image/ab67706f00000002b0fe40a6e450da8c036d4855" },
  { id: "37i9dQZF1DX0XUsuxWHRQd", name: "Hot Hits", artist: "Spotify", artwork: "https://i.scdn.co/image/ab67706f000000024f2e46b0d91f24d77b819f71" },
  { id: "37i9dQZF1DX4WYpdgoIcn6", name: "Chill Hits", artist: "Spotify", artwork: "https://i.scdn.co/image/ab67706f000000028a30ef141dd022f46abf1d43" },
  { id: "37i9dQZF1DWXRqgorJj26U", name: "Rock Classics", artist: "Spotify", artwork: "https://i.scdn.co/image/ab67706f00000002e21245a49806c9a3bfb287a9" },
  { id: "37i9dQZF1DWUa8ZRTfalHk", name: "Pop Rising", artist: "Spotify", artwork: "https://i.scdn.co/image/ab67706f0000000201d4a6f671607ef3a56247c4" },
];

router.get("/spotify/search", async (req, res): Promise<void> => {
  const query = (req.query.q as string) || "";
  
  if (!query.trim()) {
    res.json({ results: [], playlists: POPULAR_PLAYLISTS });
    return;
  }

  try {
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=10`;
    const response = await fetch(itunesUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)",
      },
    });

    if (!response.ok) {
      res.json({ results: [], playlists: POPULAR_PLAYLISTS });
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any = await response.json();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const results: MusicTrack[] = (data.results || []).map((item: any, idx: number) => ({
      id: String(item.trackId || idx + 1),
      title: item.trackName || "Unknown Track",
      artist: item.artistName || "Unknown Artist",
      album: item.collectionName || "",
      artwork: item.artworkUrl100 ? item.artworkUrl100.replace("100x100bb", "300x300bb") : "",
      previewUrl: item.previewUrl || "",
      durationMs: item.trackTimeMillis || 0,
      spotifyUri: `spotify:search:${encodeURIComponent(item.trackName + " " + item.artistName)}`,
    }));

    res.json({ results, playlists: POPULAR_PLAYLISTS });
  } catch (err: any) {
    res.status(500).json({ error: err.message, results: [], playlists: POPULAR_PLAYLISTS });
  }
});

export default router;
