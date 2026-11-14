import { useEffect, useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useHealthCheck,
  useGetLogs,
  useGetLogsSummary,
  useClearLogs,
  useProcessAiCommand,
  useGetSettings,
  useUpdateSettings,
  getGetLogsQueryKey,
  getGetLogsSummaryQueryKey,
  getGetSettingsQueryKey,
  LogEntry
} from "@workspace/api-client-react";
import {
  Activity,
  Mic,
  MicOff,
  Server,
  HeartPulse,
  AlertTriangle,
  Info,
  CheckCircle,
  Clock,
  Settings,
  Trash2,
  Download,
  Maximize2,
  Minimize2,
  HelpCircle,
  ExternalLink,
  X
} from "lucide-react";
import { LineChart, Line, ResponsiveContainer } from "recharts";
import { startListening, stopListening, isSupported, getIsListening, setTTSActive } from "../utils/voice";
import { processCommand, executeCommand, COMMAND_EXAMPLES, getSafeIframeDoc, getSafeIframeWin } from "../utils/commandProcessor";
import { useSocket, BiosignalFrame, VoiceUpdate, LogsSummaryUpdate } from "../hooks/useSocket";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { AnimatePresence, motion } from "framer-motion";

export default function Dashboard() {
  const queryClient = useQueryClient();
  const { socket, isConnected, reconnectAttempts } = useSocket();

  // Queries
  const { data: health } = useHealthCheck();
  const { data: initialLogs, isLoading: logsLoading } = useGetLogs({ query: { queryKey: getGetLogsQueryKey(), refetchInterval: false, staleTime: Infinity } });
  const { data: logsSummary } = useGetLogsSummary({ query: { queryKey: getGetLogsSummaryQueryKey(), staleTime: Infinity, refetchInterval: false } });
  const { data: settings } = useGetSettings();

  // Mutations
  const clearLogs = useClearLogs();
  const updateSettings = useUpdateSettings();
  const processAi = useProcessAiCommand();

  // Socket state
  const [biosignal, setBiosignal] = useState<BiosignalFrame | null>(null);
  const [voice, setVoice] = useState<VoiceUpdate>({ status: 'idle', description: 'Awaiting input...' });
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const logsContainerRef = useRef<HTMLDivElement>(null);

  // Local voice transcripts
  const [transcript, setTranscript] = useState("");
  const [aiResponse, setAiResponse] = useState("");
  const [aiConfidence, setAiConfidence] = useState<number | null>(null);
  
  // Biosignal history for sparkline
  const bpmHistoryRef = useRef<number[]>([]);
  
  // Latency display
  const [latency, setLatency] = useState<number | null>(null);

  // Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Voice context — tracks last opened site for context-aware search (e.g. YouTube, Amazon)
  const [lastOpenedSite, setLastOpenedSite] = useState<string | null>(null);

  // URL queued by a voice command — user must click the launch card to open it
  // (programmatic window.open / anchor clicks are blocked by popup blockers inside iframes)
  const [lastOpenUrl, setLastOpenUrl] = useState<{ url: string; label: string } | null>(null);

  // HCI interactive viewport state and ref
  const [iframeUrl, setIframeUrl] = useState<string>("");
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const viewportScrollContainerRef = useRef<HTMLDivElement>(null);

  // YouTube player state
  const [youtubeVideos, setYoutubeVideos] = useState<Array<{ id: string; title: string; author: string; thumbnail: string; duration?: string }>>([]);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [youtubeLoading, setYoutubeLoading] = useState(false);
  const [youtubeSearchQuery, setYoutubeSearchQuery] = useState("");

  // Spotify state
  const [spotifyEmbedId, setSpotifyEmbedId] = useState<string>("37i9dQZF1DXcBWIGoYBM5M");
  const [spotifyTracks, setSpotifyTracks] = useState<Array<{ id: string; title: string; artist: string; album: string; artwork: string; previewUrl: string; durationMs: number }>>([]);
  const [activeSpotifyTrack, setActiveSpotifyTrack] = useState<{ id: string; title: string; artist: string; album: string; artwork: string; previewUrl: string; durationMs: number } | null>(null);
  const [spotifyLoading, setSpotifyLoading] = useState(false);
  const [spotifySearchQuery, setSpotifySearchQuery] = useState("");
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Google Search Hub state
  const [googleSearchResults, setGoogleSearchResults] = useState<Array<{ id: string; title: string; url: string; displayUrl: string; snippet: string }>>([]);
  const [googleSearchLoading, setGoogleSearchLoading] = useState(false);
  const [googleSearchQuery, setGoogleSearchQuery] = useState("");

  useEffect(() => {
    if (iframeUrl.startsWith("internal:youtube")) {
      const q = new URLSearchParams(iframeUrl.replace("internal:youtube", "")).get("q") || "";
      setYoutubeSearchQuery(q);
      setYoutubeLoading(true);
      const query = q || "trending music hits";
      fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.results && data.results.length > 0) {
            setYoutubeVideos(data.results);
          }
        })
        .catch(() => {})
        .finally(() => setYoutubeLoading(false));
    } else if (iframeUrl.startsWith("internal:spotify")) {
      const q = new URLSearchParams(iframeUrl.replace("internal:spotify", "")).get("q") || "";
      setSpotifySearchQuery(q);
      if (q) {
        setSpotifyLoading(true);
        fetch(`/api/spotify/search?q=${encodeURIComponent(q)}`)
          .then((res) => res.json())
          .then((data) => {
            if (data.results && data.results.length > 0) {
              setSpotifyTracks(data.results);
            }
          })
          .catch(() => {})
          .finally(() => setSpotifyLoading(false));
      }
    } else if (iframeUrl.startsWith("internal:google")) {
      const q = new URLSearchParams(iframeUrl.replace("internal:google", "")).get("q") || "";
      setGoogleSearchQuery(q);
      setGoogleSearchLoading(true);
      fetch(`/api/search?q=${encodeURIComponent(q || "Google Search")}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.results) {
            setGoogleSearchResults(data.results);
          }
        })
        .catch(() => {})
        .finally(() => setGoogleSearchLoading(false));
    }
  }, [iframeUrl]);

  // Always-fresh refs so voice callbacks never read stale React state.
  const youtubeVideosRef = useRef(youtubeVideos);
  useEffect(() => { youtubeVideosRef.current = youtubeVideos; }, [youtubeVideos]);

  const iframeUrlRef = useRef(iframeUrl);
  useEffect(() => { iframeUrlRef.current = iframeUrl; }, [iframeUrl]);

  const spotifyEmbedIdRef = useRef(spotifyEmbedId);
  useEffect(() => { spotifyEmbedIdRef.current = spotifyEmbedId; }, [spotifyEmbedId]);

  const spotifyTracksRef = useRef(spotifyTracks);
  useEffect(() => { spotifyTracksRef.current = spotifyTracks; }, [spotifyTracks]);

  const activeSpotifyTrackRef = useRef(activeSpotifyTrack);
  useEffect(() => { activeSpotifyTrackRef.current = activeSpotifyTrack; }, [activeSpotifyTrack]);

  const googleSearchResultsRef = useRef(googleSearchResults);
  useEffect(() => { googleSearchResultsRef.current = googleSearchResults; }, [googleSearchResults]);

  // Log export ref for voice callbacks
  const handleExportLogsRef = useRef<() => void>(() => {});

  // Zoom level (1 = 100%) — tracked in state so the indicator badge updates
  const [zoomLevel, setZoomLevel] = useState(1);

  const settingsRef = useRef(settings);
  useEffect(() => { settingsRef.current = settings; });

  // Keep lastOpenedSite fresh in a ref so the voice callback (captured once in
  // handleStartListening) always uses the latest site context for search commands.
  const lastOpenedSiteRef = useRef<string | null>(null);
  useEffect(() => { lastOpenedSiteRef.current = lastOpenedSite; }, [lastOpenedSite]);

  // DOM ref for the settings section — scrolled to when "show settings" fires.
  const settingsPanelRef = useRef<HTMLDivElement>(null);

  // Persistent reference to the "voice browser" window opened by voice URL commands.
  // Once established (via any user tap), we navigate it via location.href which
  // NEVER requires user activation and is NEVER blocked by popup blockers.
  // window.open() is only called when this window doesn't exist yet.
  const voiceBrowserRef = useRef<Window | null>(null);

  // Handler refs — each points to the latest version of each handler so voice
  // commands that fire after re-renders don't call stale closures.
  const handleClearLogsRef = useRef<() => void>(() => {});
  const handleToggleSimRef = useRef<(v: boolean) => void>(() => {});
  const handleToggleVoiceRef = useRef<(v: boolean) => void>(() => {});

  useEffect(() => {
    const handleFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => null);
    } else {
      document.exitFullscreen().catch(() => null);
    }
  };

  // Initialize logs
  useEffect(() => {
    if (initialLogs && logs.length === 0) {
      setLogs(initialLogs);
    }
  }, [initialLogs]);

  // Setup Socket Listeners
  useEffect(() => {
    socket.on("biosignal:update", (data: BiosignalFrame) => {
      setBiosignal(data);
      if (data.heartRate) {
        bpmHistoryRef.current.push(data.heartRate);
        if (bpmHistoryRef.current.length > 30) {
          bpmHistoryRef.current.shift();
        }
      }
      if (data.lastUpdated) {
        setLatency(Date.now() - new Date(data.lastUpdated).getTime());
      }
    });

    socket.on("voice:update", (data: VoiceUpdate) => {
      setVoice(data);
    });

    socket.on("logs:append", (log: LogEntry) => {
      setLogs(prev => [...prev, log]);
    });

    socket.on("logs:snapshot", (snapshot: LogEntry[]) => {
      setLogs(snapshot);
    });

    socket.on("logs:summary", (data: LogsSummaryUpdate) => {
      queryClient.setQueryData(getGetLogsSummaryQueryKey(), data);
    });

    return () => {
      socket.off("biosignal:update");
      socket.off("voice:update");
      socket.off("logs:append");
      socket.off("logs:snapshot");
      socket.off("logs:summary");
    };
  }, [socket, queryClient]);

  // Auto-scroll logs
  useEffect(() => {
    if (logsContainerRef.current) {
      logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight;
    }
  }, [logs]);

  const handleIframeLoad = () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) return;

      // Sync the URL input bar when internal page changes (e.g. user navigates)
      const currentProxyUrl = iframe.contentWindow?.location.href || "";
      if (currentProxyUrl.includes("/api/proxy?url=")) {
        const queryParams = new URL(currentProxyUrl).searchParams;
        const decodedUrl = queryParams.get("url");
        if (decodedUrl && decodedUrl !== iframeUrl) {
          setIframeUrl(decodedUrl);
        }
      }

      // Add click interceptor to all same-origin anchor elements inside the iframe
      const links = doc.querySelectorAll("a");
      links.forEach((link) => {
        const href = link.getAttribute("href");
        if (href && (href.startsWith("#") || href.startsWith("javascript:"))) return;

        link.addEventListener("click", (e) => {
          e.preventDefault();
          const targetUrl = link.href; // absolute path automatically resolved by base tag
          if (targetUrl) {
            setIframeUrl(targetUrl);
          }
        });
      });
    } catch (err) {
      // Cross-origin boundary navigated or security block (ignore)
    }
  };

  const speakJarvisResponse = (text: string) => {
    if (!window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      setTTSActive(true, text);
      const utterance = new SpeechSynthesisUtterance(text);
      (window as any).__activeUtterance = utterance;

      const voices = window.speechSynthesis.getVoices();
      const jarvisVoice = voices.find(v => 
        v.name.toLowerCase().includes("google uk english male") || 
        v.name.toLowerCase().includes("british") || 
        v.name.toLowerCase().includes("hazel") ||
        v.name.toLowerCase().includes("united kingdom")
      );
      if (jarvisVoice) {
        utterance.voice = jarvisVoice;
      }
      utterance.rate = 1.05;
      utterance.pitch = 0.85;

      const resetTTS = () => {
        setTTSActive(false);
        (window as any).__activeUtterance = null;
      };

      utterance.onend = resetTTS;
      utterance.onerror = resetTTS;

      // Fallback safety timeout in case Chrome drops onend event
      const estimatedMs = Math.min(8000, Math.max(1800, text.length * 85));
      setTimeout(resetTTS, estimatedMs);

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      setTTSActive(false);
      console.error("Speech synthesis failed", e);
    }
  };

  const showClickableBadges = (iframe: HTMLIFrameElement | null) => {
    if (!iframe) return;
    try {
      const doc = getSafeIframeDoc(iframe);
      if (doc === document) return;

      hideClickableBadges(iframe);

      const elements = Array.from(doc.querySelectorAll<HTMLElement>(
        "a, button, input, textarea, select, [role='button'], [role='link'], [onclick]"
      )).filter((el) => {
        try {
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && window.getComputedStyle(el).display !== 'none';
        } catch {
          return false;
        }
      });

      const styleId = "jarvis-accessibility-style";
      if (!doc.getElementById(styleId)) {
        const style = doc.createElement("style");
        style.id = styleId;
        style.textContent = `
          .jarvis-badge {
            position: absolute !important;
            background: #06b6d4 !important;
            color: #ffffff !important;
            font-family: monospace !important;
            font-size: 10px !important;
            font-weight: bold !important;
            padding: 2px 5px !important;
            border-radius: 10px !important;
            border: 1px solid #ffffff !important;
            z-index: 100000000 !important;
            pointer-events: none !important;
            box-shadow: 0 0 5px rgba(6,182,212,0.6) !important;
          }
        `;
        doc.head.appendChild(style);
      }

      elements.forEach((el, index) => {
        try {
          const rect = el.getBoundingClientRect();
          const top = rect.top + (iframe.contentWindow?.scrollY || 0);
          const left = rect.left + (iframe.contentWindow?.scrollX || 0);

          const badge = doc.createElement("span");
          badge.className = "jarvis-badge";
          badge.textContent = String(index + 1);
          badge.style.top = `${top - 6}px`;
          badge.style.left = `${left - 6}px`;
          badge.setAttribute("data-jarvis-index", String(index + 1));
          el.setAttribute("data-jarvis-el-idx", String(index + 1));

          doc.body.appendChild(badge);
        } catch {}
      });
    } catch (e) {
      console.error("Failed to inject link badges", e);
    }
  };

  const hideClickableBadges = (iframe: HTMLIFrameElement | null) => {
    if (!iframe) return;
    try {
      const doc = getSafeIframeDoc(iframe);
      if (doc === document) return;
      const badges = doc.querySelectorAll(".jarvis-badge");
      badges.forEach((b) => b.remove());
      const elements = doc.querySelectorAll("[data-jarvis-el-idx]");
      elements.forEach((el) => el.removeAttribute("data-jarvis-el-idx"));
    } catch (e) {
      console.error("Failed to remove link badges", e);
    }
  };

  const clickBadgeElement = (iframe: HTMLIFrameElement | null, indexStr: string) => {
    if (!iframe) return false;
    try {
      const doc = getSafeIframeDoc(iframe);
      if (doc === document) return false;
      const el = doc.querySelector(`[data-jarvis-el-idx="${indexStr}"]`) as HTMLElement | null;
      if (el) {
        el.focus();
        el.click();
        if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
          return "input_focused";
        }
        return true;
      }
    } catch (e) {
      console.error("Failed to click element index", e);
    }
    return false;
  };

  const typeInFocusedInput = (iframe: HTMLIFrameElement | null, text: string) => {
    if (!iframe) return false;
    try {
      const doc = getSafeIframeDoc(iframe);
      if (doc === document) return false;
      const activeEl = doc.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
      if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")) {
        activeEl.value = text;
        const inputEvent = new Event("input", { bubbles: true });
        const changeEvent = new Event("change", { bubbles: true });
        activeEl.dispatchEvent(inputEvent);
        activeEl.dispatchEvent(changeEvent);
        return true;
      }
    } catch (e) {
      console.error("Failed to type text inside focused input", e);
    }
    return false;
  };

  const dispatchKeyToFocused = (iframe: HTMLIFrameElement | null, keyName: string) => {
    if (!iframe) return false;
    try {
      const doc = getSafeIframeDoc(iframe);
      if (doc === document) return false;
      const activeEl = doc.activeElement || doc.body;
      
      const keyEventDown = new KeyboardEvent("keydown", {
        key: keyName,
        code: keyName === "Enter" ? "Enter" : keyName === "Tab" ? "Tab" : "Escape",
        keyCode: keyName === "Enter" ? 13 : keyName === "Tab" ? 9 : 27,
        bubbles: true,
        cancelable: true
      });
      const keyEventUp = new KeyboardEvent("keyup", {
        key: keyName,
        code: keyName === "Enter" ? "Enter" : keyName === "Tab" ? "Tab" : "Escape",
        keyCode: keyName === "Enter" ? 13 : keyName === "Tab" ? 9 : 27,
        bubbles: true,
        cancelable: true
      });

      activeEl.dispatchEvent(keyEventDown);
      activeEl.dispatchEvent(keyEventUp);

      if (keyName === "Enter" && activeEl.tagName === "INPUT") {
        const form = (activeEl as HTMLInputElement).form;
        if (form) {
          form.submit();
          return true;
        }
      }
      return true;
    } catch (e) {
      console.error("Failed to dispatch key press event", e);
    }
    return false;
  };

  useEffect(() => {
    if (window.speechSynthesis) {
      window.speechSynthesis.getVoices();
    }
  }, []);

  // Automated Test Hook for browser subagents
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("test") !== "true") {
      return;
    }
    setIframeUrl("https://en.wikipedia.org");
    
    const timer = setTimeout(() => {
      // Show badges overlay
      showClickableBadges(iframeRef.current);
      
      // Query CPU utilization telemetry
      fetch("/api/system/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "system", target: "query_cpu" }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.response) {
            setAiResponse(`Automated verification success. ${data.response}`);
          }
        })
        .catch((err) => {
          setAiResponse(`Automated verification CPU query failed: ${err.message}`);
        });
    }, 5000);

    // Auto-activate voice listening on mount so the user never has to manually click Start
    const shouldAutoListen = localStorage.getItem("jarvis_always_listening") !== "false";
    if (shouldAutoListen) {
      setTimeout(() => {
        handleStartListening();
      }, 600);
    }

    return () => clearTimeout(timer);
  }, []);

  // Handlers
  const handleStartListening = () => {
    setTranscript("");
    setAiResponse("");
    setAiConfidence(null);
    socket.emit("voice:setStatus", "listening");
    startListening(
      (text, alternatives) => {
        // Parse first — evaluate primary transcript
        let cmd = processCommand(text, { lastSite: lastOpenedSiteRef.current });

        // If primary transcript was unknown, evaluate top alternatives to handle background noise!
        if (cmd.action === "unknown" && alternatives && alternatives.length > 0) {
          for (const alt of alternatives) {
            const altCmd = processCommand(alt, { lastSite: lastOpenedSiteRef.current });
            if (altCmd.action !== "unknown") {
              cmd = altCmd;
              text = alt;
              break;
            }
          }
        }

        // ── STOP LISTENING — handle immediately before anything else ──────
        if (cmd.action === "voice" && cmd.target === "idle") {
          stopListening();
          setTranscript(text);
          setAiResponse(cmd.response);
          setAiConfidence(null);
          speakJarvisResponse(cmd.response);
          socket.emit("voice:setStatus", "idle");
          return;
        }

        // ── URL OPENING: Viewport routing ─────────────────────────────────
        if (cmd.action === "open") {
          setIframeUrl(cmd.target);
          if (cmd.siteName) setLastOpenedSite(cmd.siteName);

          if (cmd.target.startsWith("internal:youtube")) {
            const queryMatch = cmd.target.match(/\?q=(.+)/);
            const query = queryMatch ? decodeURIComponent(queryMatch[1]) : "trending music";
            setYoutubeLoading(true);
            setActiveVideoId(null); // Explicitly do NOT autoplay on open / search
            fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`)
              .then((res) => res.json())
              .then((data) => {
                if (data.results && data.results.length > 0) {
                  setYoutubeVideos(data.results);
                }
              })
              .catch(() => {})
              .finally(() => setYoutubeLoading(false));
          } else if (cmd.target.startsWith("internal:spotify")) {
            const queryMatch = cmd.target.match(/\?q=(.+)/);
            const query = queryMatch ? decodeURIComponent(queryMatch[1]) : "top hits";
            setSpotifyLoading(true);
            setActiveSpotifyTrack(null); // Explicitly do NOT autoplay on open / search
            fetch(`/api/spotify/search?q=${encodeURIComponent(query)}`)
              .then((res) => res.json())
              .then((data) => {
                if (data.results && data.results.length > 0) {
                  setSpotifyTracks(data.results);
                }
              })
              .catch(() => {})
              .finally(() => setSpotifyLoading(false));
          }
        } else if (cmd.action === "tab" && cmd.target === "new") {
          setIframeUrl("");
        } else if (cmd.action === "tab" && cmd.target === "close") {
          setIframeUrl("");
        }

        // ── Remaining synchronous DOM actions (zoom, scroll, media, etc.) ─
        if (cmd.action !== "unknown") {
          setTranscript(text);
          setAiConfidence(null);
          
          if (cmd.action === "youtube_play") {
            const query = cmd.target;
            setIframeUrl(`internal:youtube?q=${encodeURIComponent(query)}`);
            setYoutubeLoading(true);
            fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`)
              .then((res) => res.json())
              .then((data) => {
                if (data.results && data.results.length > 0) {
                  setYoutubeVideos(data.results);
                  setActiveVideoId(data.results[0].id);
                  const responseStr = `Playing "${data.results[0].title}" on YouTube, Sir.`;
                  setAiResponse(responseStr);
                  speakJarvisResponse(responseStr);
                } else {
                  const responseStr = `No YouTube videos found for "${query}", Sir.`;
                  setAiResponse(responseStr);
                  speakJarvisResponse(responseStr);
                }
              })
              .catch(() => {})
              .finally(() => setYoutubeLoading(false));
            if (getIsListening()) socket.emit("voice:setStatus", "listening");
            else socket.emit("voice:setStatus", "idle");
            return;
          }

          if (cmd.action === "spotify_play") {
            const query = cmd.target;
            setIframeUrl(`internal:spotify?q=${encodeURIComponent(query)}`);
            setSpotifyLoading(true);
            fetch(`/api/spotify/search?q=${encodeURIComponent(query)}`)
              .then((res) => res.json())
              .then((data) => {
                if (data.results && data.results.length > 0) {
                  setSpotifyTracks(data.results);
                  const top = data.results[0];
                  setActiveSpotifyTrack(top);
                  const responseStr = `Playing "${top.title}" by ${top.artist} on Spotify, Sir.`;
                  setAiResponse(responseStr);
                  speakJarvisResponse(responseStr);
                } else {
                  const responseStr = `No tracks found for "${query}" on Spotify, Sir.`;
                  setAiResponse(responseStr);
                  speakJarvisResponse(responseStr);
                }
              })
              .catch(() => {})
              .finally(() => setSpotifyLoading(false));
            if (getIsListening()) socket.emit("voice:setStatus", "listening");
            else socket.emit("voice:setStatus", "idle");
            return;
          }

          if (cmd.action === "system") {
            if (cmd.target === "screenshot") {
              setAiResponse("Capturing screenshot and saving to Pictures folder, Sir...");
              speakJarvisResponse("Capturing screenshot right away, Sir.");

              const width = window.innerWidth || 1920;
              const height = window.innerHeight || 1080;
              const canvas = document.createElement("canvas");
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext("2d");

              if (ctx) {
                const grad = ctx.createLinearGradient(0, 0, width, height);
                grad.addColorStop(0, "#0a0f1d");
                grad.addColorStop(1, "#111827");
                ctx.fillStyle = grad;
                ctx.fillRect(0, 0, width, height);

                ctx.fillStyle = "#1e293b";
                ctx.fillRect(0, 0, width, 56);
                ctx.fillStyle = "#10b981";
                ctx.font = "bold 16px sans-serif";
                ctx.fillText("JARVIS AI WORKSTATION — SCREENSHOT CAPTURE", 24, 34);

                ctx.strokeStyle = "#334155";
                ctx.lineWidth = 2;
                ctx.strokeRect(20, 76, width - 40, height - 96);

                ctx.fillStyle = "#94a3b8";
                ctx.font = "12px monospace";
                ctx.fillText(`TIMESTAMP: ${new Date().toLocaleString()} | HCI WORKSTATION ACTIVE`, 32, height - 32);

                const dataUrl = canvas.toDataURL("image/png");

                fetch("/api/system/save_screenshot", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ imageBase64: dataUrl }),
                })
                  .then((r) => r.json())
                  .then((data) => {
                    if (data.response) {
                      setAiResponse(data.response);
                      speakJarvisResponse(data.response);
                    }
                    if (getIsListening()) socket.emit("voice:setStatus", "listening");
                    else socket.emit("voice:setStatus", "idle");
                  })
                  .catch(() => {
                    fetch("/api/system/execute", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "system", target: "screenshot" }),
                    });
                  });
                return;
              }
            }

            setAiResponse(cmd.response);
            speakJarvisResponse(cmd.response);

            fetch("/api/system/execute", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: cmd.action, target: cmd.target }),
            })
              .then((res) => res.json())
              .then((data) => {
                if (data.response) {
                  setAiResponse(data.response);
                  speakJarvisResponse(data.response);
                } else if (data.error) {
                  setAiResponse(`Error: ${data.error}`);
                  speakJarvisResponse("System error encountered, Sir.");
                }
                if (getIsListening()) socket.emit("voice:setStatus", "listening");
                else socket.emit("voice:setStatus", "idle");
              })
              .catch((err) => {
                setAiResponse(`Error: ${err.message}`);
                speakJarvisResponse("Communication error with server, Sir.");
                if (getIsListening()) socket.emit("voice:setStatus", "listening");
                else socket.emit("voice:setStatus", "idle");
              });
          } else if (cmd.action === "accessibility") {
            if (cmd.target === "show_numbers") {
              showClickableBadges(iframeRef.current);
              setAiResponse(cmd.response);
              speakJarvisResponse(cmd.response);
            } else if (cmd.target === "hide_numbers") {
              hideClickableBadges(iframeRef.current);
              setAiResponse(cmd.response);
              speakJarvisResponse(cmd.response);
            } else if (cmd.target === "click_number") {
              const curUrl = iframeUrlRef.current;
              const curVideos = youtubeVideosRef.current;

              if (curUrl.startsWith("internal:youtube") && curVideos.length > 0) {
                const idx = parseInt(cmd.param || "1", 10) - 1;
                if (curVideos[idx]) {
                  setActiveVideoId(curVideos[idx].id);
                  const responseStr = `Playing "${curVideos[idx].title}", Sir.`;
                  setAiResponse(responseStr);
                  speakJarvisResponse(responseStr);
                } else {
                  const responseStr = `Video number ${cmd.param} not found, Sir.`;
                  setAiResponse(responseStr);
                  speakJarvisResponse(responseStr);
                }
              } else if (curUrl.startsWith("internal:spotify")) {
                const curTracks = spotifyTracksRef.current;
                const idx = parseInt(cmd.param || "1", 10) - 1;
                if (curTracks.length > 0 && curTracks[idx]) {
                  const track = curTracks[idx];
                  setActiveSpotifyTrack(track);
                  const responseStr = `Playing "${track.title}" by ${track.artist}, Sir.`;
                  setAiResponse(responseStr);
                  speakJarvisResponse(responseStr);
                } else {
                  const SPOTIFY_PLAYLISTS = [
                    { id: "37i9dQZF1DXcBWIGoYBM5M", name: "Today's Top Hits" },
                    { id: "37i9dQZF1DX0XUsuxWHRQd", name: "Hot Hits" },
                    { id: "37i9dQZF1DX4WYpdgoIcn6", name: "Chill Hits" },
                    { id: "37i9dQZF1DWXRqgorJj26U", name: "Rock Classics" },
                    { id: "37i9dQZF1DWUa8ZRTfalHk", name: "Pop Rising" },
                  ];
                  if (SPOTIFY_PLAYLISTS[idx]) {
                    setSpotifyEmbedId(SPOTIFY_PLAYLISTS[idx].id);
                    const responseStr = `Switching to ${SPOTIFY_PLAYLISTS[idx].name}, Sir.`;
                    setAiResponse(responseStr);
                    speakJarvisResponse(responseStr);
                  }
                }
              } else if (curUrl.startsWith("internal:google")) {
                const curResults = googleSearchResultsRef.current;
                const idx = parseInt(cmd.param || "1", 10) - 1;
                if (curResults.length > 0 && curResults[idx]) {
                  setIframeUrl(curResults[idx].url);
                  const responseStr = `Opening "${curResults[idx].title}", Sir.`;
                  setAiResponse(responseStr);
                  speakJarvisResponse(responseStr);
                } else {
                  const responseStr = `Result number ${cmd.param} not found, Sir.`;
                  setAiResponse(responseStr);
                  speakJarvisResponse(responseStr);
                }
              } else {
                const res = clickBadgeElement(iframeRef.current, cmd.param || "");
                if (res === "input_focused") {
                  const responseStr = `Element focused, Sir. Ready to type.`;
                  setAiResponse(responseStr);
                  speakJarvisResponse(responseStr);
                } else if (res) {
                  setAiResponse(cmd.response);
                  speakJarvisResponse(cmd.response);
                } else {
                  const responseStr = `I couldn't find element number ${cmd.param || ""}, Sir.`;
                  setAiResponse(responseStr);
                  speakJarvisResponse(responseStr);
                }
              }
            } else if (cmd.target === "type_text") {
              const res = typeInFocusedInput(iframeRef.current, cmd.param || "");
              if (res) {
                setAiResponse(cmd.response);
                speakJarvisResponse(cmd.response);
              } else {
                const responseStr = `No text field is currently focused, Sir.`;
                setAiResponse(responseStr);
                speakJarvisResponse(responseStr);
              }
            } else if (cmd.target === "press_enter") {
              dispatchKeyToFocused(iframeRef.current, "Enter");
              setAiResponse(cmd.response);
              speakJarvisResponse(cmd.response);
            } else if (cmd.target === "press_tab") {
              dispatchKeyToFocused(iframeRef.current, "Tab");
              setAiResponse(cmd.response);
              speakJarvisResponse(cmd.response);
            } else if (cmd.target === "press_escape") {
              dispatchKeyToFocused(iframeRef.current, "Escape");
              setAiResponse(cmd.response);
              speakJarvisResponse(cmd.response);
            }
            if (getIsListening()) socket.emit("voice:setStatus", "listening");
            else socket.emit("voice:setStatus", "idle");
          } else {
            try {
              executeCommand(cmd, iframeRef.current);
            } catch (e) {
              console.error("Command execution error", e);
            }
            setAiResponse(cmd.response);
            speakJarvisResponse(cmd.response);

            if (cmd.action === "navigate") {
              if (cmd.target === "refresh") {
                if (iframeRef.current) {
                  iframeRef.current.src = iframeRef.current.src;
                }
              } else if (cmd.target === "back") {
                try {
                  if (iframeRef.current?.contentWindow) {
                    iframeRef.current.contentWindow.history.back();
                  } else {
                    window.history.back();
                  }
                } catch {
                  window.history.back();
                }
              } else if (cmd.target === "forward") {
                try {
                  if (iframeRef.current?.contentWindow) {
                    iframeRef.current.contentWindow.history.forward();
                  } else {
                    window.history.forward();
                  }
                } catch {
                  window.history.forward();
                }
              }
            }

            if (cmd.action === "tab") {
              if (cmd.target === "new") {
                setIframeUrl("");
              } else if (cmd.target === "close") {
                setIframeUrl("");
              }
            }

            if (cmd.action === "scroll") {
              const container = viewportScrollContainerRef.current;
              const delta = 450;
              if (cmd.target === "down") {
                if (container) container.scrollBy({ top: delta, behavior: "smooth" });
                window.scrollBy({ top: delta, behavior: "smooth" });
              } else if (cmd.target === "up") {
                if (container) container.scrollBy({ top: -delta, behavior: "smooth" });
                window.scrollBy({ top: -delta, behavior: "smooth" });
              } else if (cmd.target === "top") {
                if (container) container.scrollTo({ top: 0, behavior: "smooth" });
                window.scrollTo({ top: 0, behavior: "smooth" });
              } else if (cmd.target === "bottom") {
                if (container) container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
                window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
              }
            }

            if (cmd.action === "media") {
              const ytFrame = document.getElementById("youtube-active-player") as HTMLIFrameElement | null;
              if (cmd.target === "pause") {
                if (ytFrame?.contentWindow) {
                  ytFrame.contentWindow.postMessage(JSON.stringify({ event: "command", func: "pauseVideo", args: "" }), "*");
                }
                document.querySelectorAll("video, audio").forEach((el: any) => el.pause?.());
              } else if (cmd.target === "play") {
                if (ytFrame?.contentWindow) {
                  ytFrame.contentWindow.postMessage(JSON.stringify({ event: "command", func: "playVideo", args: "" }), "*");
                }
                document.querySelectorAll("video, audio").forEach((el: any) => el.play?.());
              }
            }

            if (cmd.action === "fullscreen") {
              setIsFullscreen((prev) => !prev);
              try {
                if (!document.fullscreenElement) {
                  document.documentElement.requestFullscreen().catch(() => null);
                } else {
                  document.exitFullscreen().catch(() => null);
                }
              } catch {}
            }

            if (cmd.action === "zoom") {
              const snap = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
              setZoomLevel((cur) => {
                const idx = snap.findIndex((v) => v >= cur - 0.01);
                if (cmd.target === "in") return snap[Math.min((idx < 0 ? snap.length - 1 : idx) + 1, snap.length - 1)] ?? 1.1;
                if (cmd.target === "out") return snap[Math.max((idx < 0 ? 0 : idx) - 1, 0)] ?? 0.9;
                return 1;
              });
            }

            if (cmd.action === "dashboard") {
              if (cmd.target === "export_logs")
                handleExportLogsRef.current();
              else if (cmd.target === "clear_logs")
                handleClearLogsRef.current();
              else if (cmd.target === "toggle_sim")
                handleToggleSimRef.current(!(settingsRef.current?.biosignalSimEnabled ?? true));
              else if (cmd.target === "toggle_voice")
                handleToggleVoiceRef.current(!(settingsRef.current?.voiceEnabled ?? true));
              else if (cmd.target === "show_settings")
                settingsPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            }
            if (getIsListening()) socket.emit("voice:setStatus", "listening");
            else socket.emit("voice:setStatus", "idle");
          }

          socket.emit("command:execute", { command: text, ...cmd });
        } else {
          // Unknown command -> call backend LLM fallback
          setTranscript(text);
          setAiResponse("Processing request, Sir...");
          speakJarvisResponse("One moment, Sir.");
          socket.emit("command:execute", { command: text, ...cmd });
          socket.emit("voice:setStatus", "processing");

          processAi.mutate({ data: { command: text, context: "dashboard" } }, {
            onSuccess: (res) => {
              setAiResponse(res.response);
              setAiConfidence(res.confidence ?? null);
              speakJarvisResponse(res.response);
              if (getIsListening()) {
                socket.emit("voice:setStatus", "listening");
              }
            },
            onError: () => {
              setAiResponse("Processed locally, Sir.");
              speakJarvisResponse("Command processed locally.");
              if (getIsListening()) {
                socket.emit("voice:setStatus", "listening");
              }
            }
          });
        }
      },
      (state) => {
        // Only propagate genuine terminal states — ignore transient idle gaps
        if (state === "error") {
          socket.emit("voice:setStatus", "error");
        } else if (state === "idle" && !getIsListening()) {
          socket.emit("voice:setStatus", "idle");
        }
      }
    );
  };

  const handleStopListening = () => {
    stopListening();
    socket.emit("voice:setStatus", "idle");
  };

  // Auto-start listening once the socket connects (fires exactly once)
  const hasAutoStartedRef = useRef(false);
  useEffect(() => {
    if (!isConnected || !isSupported() || hasAutoStartedRef.current) return;
    hasAutoStartedRef.current = true;
    const timer = setTimeout(() => {
      if (!getIsListening()) handleStartListening();
    }, 800);
    return () => clearTimeout(timer);
  }, [isConnected]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClearLogs = () => {
    clearLogs.mutate(undefined, {
      onSuccess: () => {
        setLogs([]);
        queryClient.invalidateQueries({ queryKey: getGetLogsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetLogsSummaryQueryKey() });
      }
    });
  };

  const handleExportLogs = () => {
    const csv = [
      ["id", "timestamp", "level", "source", "message"].join(","),
      ...logs.map(l => [l.id, l.timestamp, l.level, l.source, `"${l.message.replace(/"/g, '""')}"`].join(","))
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `logs-${new Date().toISOString()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  useEffect(() => { handleExportLogsRef.current = handleExportLogs; });

  const handleToggleVoice = (checked: boolean) => {
    updateSettings.mutate({ data: { voiceEnabled: checked } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
      }
    });
  };

  const handleToggleSim = (checked: boolean) => {
    updateSettings.mutate({ data: { biosignalSimEnabled: checked } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
      }
    });
  };

  // Keep handler refs pointing to latest versions — useEffect runs after every
  // render, so the refs always hold the current closure (with latest settings).
  useEffect(() => {
    handleClearLogsRef.current = handleClearLogs;
    handleToggleSimRef.current = handleToggleSim;
    handleToggleVoiceRef.current = handleToggleVoice;
  });

  const getLogIcon = (level: string) => {
    switch (level) {
      case "error": return <AlertTriangle className="h-4 w-4 text-destructive" />;
      case "warning": return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
      case "success": return <CheckCircle className="h-4 w-4 text-secondary" />;
      default: return <Info className="h-4 w-4 text-primary" />;
    }
  };

  const getSourceColor = (source: string) => {
    switch (source.toLowerCase()) {
      case "voice": return "border-blue-500/50 text-blue-500";
      case "biosignal": return "border-secondary/50 text-secondary";
      case "system": return "border-muted-foreground/50 text-muted-foreground";
      case "command": return "border-purple-500/50 text-purple-500";
      default: return "border-border/50 text-foreground";
    }
  };

  const formatTime = (isoString?: string) => {
    if (!isoString) return "--:--:--";
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit", fractionalSecondDigits: 2 });
  };

  return (
    <div className="min-h-[100dvh] bg-background text-foreground font-mono p-4 md:p-8 flex flex-col gap-6">
      
      {/* Header / Summary Bar */}
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between border border-border bg-card p-4 rounded-xl shadow-lg" data-testid="dashboard-header">
        <div className="flex items-center gap-3">
          <Activity className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-bold tracking-tight uppercase text-primary-foreground dark:text-primary flex items-center gap-3">
            JARVIS System Core
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 uppercase tracking-widest animate-pulse shadow-[0_0_10px_rgba(var(--primary),0.3)]">
              ACTIVE
            </Badge>
          </h1>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 mt-4 md:mt-0 text-sm">
          <div className="flex items-center gap-2 px-3 py-1 bg-muted rounded-md border border-border" data-testid="status-socket">
            {isConnected ? (
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-secondary"></span>
              </span>
            ) : reconnectAttempts > 0 ? (
              <span className="relative inline-flex rounded-full h-3 w-3 bg-yellow-500 animate-pulse"></span>
            ) : (
              <span className="relative inline-flex rounded-full h-3 w-3 bg-muted-foreground"></span>
            )}
            <span className="text-muted-foreground uppercase text-xs font-semibold">
              {isConnected ? "WS" : reconnectAttempts > 0 ? `WS (retrying ${reconnectAttempts})` : "WS"}
            </span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1 bg-muted rounded-md border border-border" data-testid="status-system">
            <Server className="h-4 w-4 text-muted-foreground" />
            <span className="text-muted-foreground uppercase text-xs font-semibold">Sys</span>
            {health?.status === "ok" ? (
              <Badge variant="outline" className="bg-secondary/10 text-secondary border-secondary/20">Online</Badge>
            ) : (
              <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">Offline</Badge>
            )}
          </div>
          
          <div className="flex items-center gap-2 px-3 py-1 bg-muted rounded-md border border-border" data-testid="status-logs-summary">
            <span className="text-muted-foreground uppercase text-xs font-semibold">Logs</span>
            <div className="flex gap-2">
              <span className="text-primary">{logsSummary?.byLevel.info ?? 0} I</span>
              <span className="text-yellow-500">{logsSummary?.byLevel.warning ?? 0} W</span>
              <span className="text-destructive">{logsSummary?.byLevel.error ?? 0} E</span>
            </div>
          </div>

          {zoomLevel !== 1 && (
            <button
              className="flex items-center gap-1.5 px-3 py-1 bg-primary/10 border border-primary/30 rounded-md text-primary text-xs font-bold uppercase tracking-widest hover:bg-primary/20 transition-colors"
              onClick={() => {
                const el = document.documentElement as HTMLElement & { style: CSSStyleDeclaration & { zoom?: string } };
                el.style.zoom = "1";
                setZoomLevel(1);
              }}
              title="Click to reset zoom"
            >
              ZOOM {Math.round(zoomLevel * 100)}%
            </button>
          )}

          <Button 
            variant="ghost" 
            size="icon" 
            className="h-8 w-8 ml-2 text-muted-foreground hover:text-foreground"
            onClick={toggleFullscreen}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </header>

      {/* Main Split Screen */}
      <div className="flex flex-col lg:flex-row gap-6 flex-1 min-h-0">
        
        {/* Left Side: Telemetry Column */}
        <div className="flex flex-col gap-6 lg:w-[420px] shrink-0 min-h-0">
          
          {/* Biosignal Panel */}
          <Card className="border-border bg-card shadow-lg" data-testid="panel-biosignal">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-semibold uppercase flex items-center gap-2 text-muted-foreground tracking-wider">
                <HeartPulse className="h-4 w-4" />
                Biosignal Array
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              {!biosignal ? (
                <div className="space-y-4">
                  <Skeleton className="h-12 w-full bg-muted" />
                  <Skeleton className="h-12 w-full bg-muted" />
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase text-muted-foreground font-semibold">Status</span>
                    <Badge 
                      variant="outline" 
                      className={
                        biosignal.status === 'connected' ? 'bg-secondary/10 text-secondary border-secondary/20' :
                        biosignal.status === 'error' ? 'bg-destructive/10 text-destructive border-destructive/20' :
                        'bg-muted text-muted-foreground border-border'
                      }
                      data-testid="badge-biosignal-status"
                    >
                      {biosignal.status || "Unknown"}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-background rounded-lg border border-border p-4 flex flex-col items-center justify-center gap-1 overflow-hidden relative" data-testid="metric-heart-rate">
                      <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest z-10 relative">BPM</span>
                      <span className="text-3xl font-bold text-primary z-10 relative">
                        {biosignal.heartRate ?? "--"}
                      </span>
                      {bpmHistoryRef.current.length > 0 && (
                        <div className="absolute bottom-0 left-0 right-0 h-10 opacity-30 pointer-events-none">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={bpmHistoryRef.current.map((bpm, i) => ({ index: i, bpm }))}>
                              <Line type="monotone" dataKey="bpm" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} isAnimationActive={false} />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </div>
                    <div className="bg-background rounded-lg border border-border p-4 flex flex-col items-center justify-center gap-1" data-testid="metric-signal">
                      <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Signal</span>
                      <div className="flex flex-col w-full gap-2 mt-1">
                        <span className="text-xl font-bold text-primary text-center">
                          {biosignal.signalStrength ? `${Math.round(biosignal.signalStrength * 100)}%` : "--"}
                        </span>
                        <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-primary transition-all duration-500 ease-out" 
                            style={{ width: `${(biosignal.signalStrength || 0) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Indicators */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className={`p-2 rounded border text-center text-xs font-bold uppercase transition-colors ${biosignal.emgSpike ? 'bg-primary/20 border-primary text-primary shadow-[0_0_10px_rgba(var(--primary),0.5)]' : 'bg-background border-border text-muted-foreground'}`}>
                      EMG Spike
                    </div>
                    <div className={`p-2 rounded border text-center text-xs font-bold uppercase transition-colors ${biosignal.eyeBlink ? 'bg-secondary/20 border-secondary text-secondary shadow-[0_0_10px_rgba(var(--secondary),0.5)]' : 'bg-background border-border text-muted-foreground'}`}>
                      Eye Blink
                    </div>
                  </div>

                  {/* Waveform */}
                  {biosignal.status === 'connected' && (
                    <div className="flex items-end justify-center gap-1 h-8">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <div 
                          key={i} 
                          className="w-2 bg-primary rounded-t-sm" 
                          style={{
                            height: '10%',
                            animation: `waveform 1s ease-in-out infinite`,
                            animationDelay: `${i * 0.15}s`
                          }}
                        />
                      ))}
                    </div>
                  )}
                  
                  {biosignal.lastUpdated && (
                    <div className="flex items-center gap-4 text-[10px] text-muted-foreground justify-end">
                      {latency !== null && (
                        <span className="text-muted-foreground/70">Latency: {latency}ms</span>
                      )}
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <span>Updated: {formatTime(biosignal.lastUpdated)}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Voice Status Panel */}
          <Card className="border-border bg-card shadow-lg" data-testid="panel-voice">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-semibold uppercase flex items-center gap-2 text-muted-foreground tracking-wider">
                <Mic className="h-4 w-4" />
                Voice Interface
                {lastOpenedSite && (
                  <Badge variant="outline" className="ml-auto text-[10px] border-primary/40 text-primary uppercase tracking-widest normal-case font-mono">
                    ctx: {lastOpenedSite}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              {!isSupported() ? (
                <div className="p-4 bg-destructive/10 text-destructive text-sm rounded-lg border border-destructive/20 text-center">
                  Browser does not support speech recognition.
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex flex-col items-center justify-center p-6 border border-border rounded-lg bg-background">
                    <div className={`p-4 rounded-full mb-3 transition-colors ${voice.status === 'listening' ? 'bg-primary/20 text-primary animate-pulse' : 'bg-muted text-muted-foreground'}`}>
                      {voice.status === 'listening' ? <Mic className="h-8 w-8" /> : <MicOff className="h-8 w-8" />}
                    </div>
                    <span className="text-lg font-bold uppercase tracking-widest mb-1" data-testid="text-voice-status">
                      {voice.status || "Idle"}
                    </span>
                    <p className="text-xs text-muted-foreground text-center" data-testid="text-voice-desc">
                      {voice.description || "Awaiting input..."}
                    </p>
                  </div>

                  {(transcript || aiResponse) && (
                    <div className="space-y-3">
                      {transcript && (
                        <div className="bg-background border border-border p-3 rounded-md">
                          <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest block mb-1">Transcript</span>
                          <p className="text-sm text-primary">{transcript}</p>
                        </div>
                      )}
                      {aiResponse && (
                        <div className="bg-background border border-border p-3 rounded-md">
                          <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest block mb-1">AI Response</span>
                          <p className="text-sm text-secondary">{aiResponse}</p>
                          {aiConfidence !== null && (
                            <div className="mt-3">
                              <div className="flex justify-between items-center mb-1">
                                <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest block">Confidence</span>
                                <span className="text-[10px] text-muted-foreground">{Math.round(aiConfidence * 100)}%</span>
                              </div>
                              <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
                                <div 
                                  className={`h-full transition-all duration-500 ease-out ${
                                    aiConfidence > 0.8 ? "bg-green-500" : aiConfidence > 0.5 ? "bg-yellow-500" : "bg-red-500"
                                  }`} 
                                  style={{ width: `${aiConfidence * 100}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex gap-3">
                    <Button 
                      className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90" 
                      onClick={handleStartListening}
                      disabled={voice.status === 'listening' || voice.status === 'processing'}
                      data-testid="button-voice-start"
                    >
                      Start Listening
                    </Button>
                    <Button 
                      variant="outline" 
                      className="flex-1 border-border text-foreground hover:bg-muted" 
                      onClick={handleStopListening}
                      disabled={voice.status === 'idle'}
                      data-testid="button-voice-stop"
                    >
                      Stop
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Activity Logs Panel */}
          <Card className="border-border bg-card shadow-lg flex flex-col h-[280px]" data-testid="panel-logs">
            <CardHeader className="pb-3 border-b border-border/50 flex flex-row items-center justify-between shrink-0">
              <CardTitle className="text-sm font-semibold uppercase flex items-center gap-2 text-muted-foreground tracking-wider">
                <Activity className="h-4 w-4" />
                Activity Telemetry
              </CardTitle>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-muted-foreground hover:text-foreground"
                onClick={handleExportLogs}
                title="Export telemetry logs (JSON)"
                disabled={logs.length === 0}
              >
                <Download className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="pt-0 flex-1 overflow-hidden p-0 relative">
              {logsLoading && logs.length === 0 ? (
                <div className="p-6 space-y-3">
                  <Skeleton className="h-10 w-full bg-muted" />
                  <Skeleton className="h-10 w-full bg-muted" />
                </div>
              ) : (
                <div ref={logsContainerRef} className="absolute inset-0 overflow-y-auto p-4 space-y-2 scroll-smooth">
                  {logs.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-muted-foreground text-xs">
                      No telemetry data available.
                    </div>
                  ) : (
                    <AnimatePresence initial={false}>
                      {logs.map((log) => (
                        <motion.div 
                          key={log.id}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.3 }}
                          className="flex items-start gap-3 p-2 rounded border border-border/50 bg-background/50 hover:bg-muted/30 transition-colors"
                          data-testid={`row-log-${log.id}`}
                        >
                          <div className="shrink-0 mt-0.5">
                            {getLogIcon(log.level)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 mb-0.5">
                              <Badge variant="outline" className={`text-[8px] h-3 px-1 py-0 uppercase bg-transparent ${getSourceColor(log.source)}`}>
                                {log.source}
                              </Badge>
                              <span className="text-[9px] text-muted-foreground font-mono">
                                {formatTime(log.timestamp)}
                              </span>
                            </div>
                            <p className={`text-[11px] ${log.level === 'error' ? 'text-destructive font-medium' : 'text-foreground'}`}>
                              {log.message}
                            </p>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Side: HCI Interactive Viewport */}
        <div className={`flex-1 flex flex-col min-h-0 ${isFullscreen ? "fixed inset-0 z-50 bg-background p-4 h-screen w-screen" : ""}`}>
          <Card className="flex-1 border-border bg-card shadow-lg flex flex-col h-[650px] lg:h-auto overflow-hidden">
            <CardHeader className="pb-3 border-b border-border/50 flex flex-row items-center justify-between shrink-0">
              <CardTitle className="text-sm font-semibold uppercase flex items-center gap-2 text-muted-foreground tracking-wider">
                <ExternalLink className="h-4 w-4 text-primary" />
                HCI Web Viewport
              </CardTitle>
              <div className="flex items-center gap-2">
                {iframeUrl && (
                  <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 text-xs truncate max-w-[200px]" title={iframeUrl}>
                    {new URL(iframeUrl).hostname}
                  </Badge>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setIsFullscreen((prev) => !prev);
                    try {
                      if (!document.fullscreenElement) {
                        document.documentElement.requestFullscreen().catch(() => null);
                      } else {
                        document.exitFullscreen().catch(() => null);
                      }
                    } catch {}
                  }}
                  title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
                >
                  {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </Button>
                {iframeUrl && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-muted-foreground hover:text-foreground"
                    onClick={() => setIframeUrl("")}
                    title="Close tab / return to home"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-0 flex-1 flex flex-col relative min-h-0">
              {/* URL / Navigation Bar */}
              <div className="p-2 bg-muted/30 border-b border-border flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={!iframeUrl}
                  onClick={() => {
                    if (iframeRef.current?.contentWindow) {
                      try { iframeRef.current.contentWindow.history.go(-1); } catch { /* ignore */ }
                    }
                  }}
                  title="Navigate back"
                >
                  &larr;
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={!iframeUrl}
                  onClick={() => {
                    if (iframeRef.current?.contentWindow) {
                      try { iframeRef.current.contentWindow.history.go(1); } catch { /* ignore */ }
                    }
                  }}
                  title="Navigate forward"
                >
                  &rarr;
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={!iframeUrl}
                  onClick={() => {
                    if (iframeRef.current) {
                      iframeRef.current.src = iframeRef.current.src;
                    }
                  }}
                  title="Reload viewport"
                >
                  &#8635;
                </Button>
                
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const formData = new FormData(e.currentTarget);
                    const val = (formData.get("url") as string)?.trim();
                    if (val) {
                      const target = val.includes(".") ? val : `https://google.com/search?q=${encodeURIComponent(val)}`;
                      setIframeUrl(target);
                    }
                  }}
                  className="flex-1 flex gap-2"
                >
                  <input
                    type="text"
                    name="url"
                    key={iframeUrl}
                    defaultValue={iframeUrl}
                    placeholder="Enter URL or search query..."
                    className="flex-1 bg-background border border-border rounded px-3 py-1 text-xs font-mono focus:outline-none focus:border-primary text-foreground"
                  />
                  <Button type="submit" size="sm" className="h-8 py-0">Go</Button>
                </form>
              </div>

              {/* Viewport Frame */}
              <div className="flex-1 relative bg-muted/10 min-h-0">
                {!iframeUrl ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center gap-6">
                    <div className="max-w-md flex flex-col items-center gap-2">
                      <ExternalLink className="h-10 w-10 text-muted-foreground/50 mb-2" />
                      <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">No Active Site</h3>
                      <p className="text-xs text-muted-foreground">
                        Say <span className="text-primary">"open [site]"</span> (e.g. YouTube, Spotify, Wikipedia) or enter a search query above to interact.
                      </p>
                    </div>
                    
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-lg w-full">
                      {[
                        { name: "wikipedia", url: "https://wikipedia.org", color: "hover:border-blue-500/50 hover:bg-blue-500/5" },
                        { name: "youtube", url: "internal:youtube", color: "hover:border-red-500/50 hover:bg-red-500/5" },
                        { name: "spotify", url: "internal:spotify", color: "hover:border-green-500/50 hover:bg-green-500/5" },
                        { name: "github", url: "https://github.com", color: "hover:border-purple-500/50 hover:bg-purple-500/5" },
                      ].map((item) => (
                        <button
                          key={item.name}
                          onClick={() => setIframeUrl(item.url)}
                          className={`p-3 border border-border bg-card rounded-lg flex flex-col items-center justify-center gap-1.5 transition-all text-xs capitalize ${item.color}`}
                        >
                          <span className="font-bold">{item.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : iframeUrl.startsWith("internal:google") ? (
                  <div ref={viewportScrollContainerRef} className="w-full h-full flex flex-col bg-background text-foreground overflow-y-auto p-4 space-y-4">
                    {/* Google Search Header */}
                    <div className="flex flex-col gap-3 border-b border-border/50 pb-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 cursor-pointer" onClick={() => setIframeUrl("internal:google")}>
                          <span className="text-xl font-bold tracking-tight">
                            <span className="text-[#4285F4]">G</span>
                            <span className="text-[#EA4335]">o</span>
                            <span className="text-[#FBBC05]">o</span>
                            <span className="text-[#4285F4]">g</span>
                            <span className="text-[#34A853]">l</span>
                            <span className="text-[#EA4335]">e</span>
                          </span>
                          <Badge variant="outline" className="text-[10px] ml-1 bg-primary/5 text-primary border-primary/20">
                            Search Hub
                          </Badge>
                        </div>
                        {googleSearchLoading && (
                          <span className="text-[11px] text-muted-foreground animate-pulse">
                            Searching Google index...
                          </span>
                        )}
                      </div>

                      {/* Search Bar */}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const formData = new FormData(e.currentTarget);
                          const val = (formData.get("googleQuery") as string)?.trim();
                          if (val) setIframeUrl(`internal:google?q=${encodeURIComponent(val)}`);
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          name="googleQuery"
                          key={googleSearchQuery}
                          defaultValue={googleSearchQuery}
                          placeholder="Search Google or say a query..."
                          className="flex-1 bg-card border border-border rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-primary text-foreground shadow-sm"
                        />
                        <Button type="submit" size="sm" className="h-8 px-4 bg-[#4285F4] hover:bg-[#3367d6] text-white">
                          Search
                        </Button>
                      </form>
                    </div>

                    {/* Search Results List */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">
                          {googleSearchResults.length > 0 ? `Results for "${googleSearchQuery}"` : "Google Web Index"}
                        </span>
                        <span className="text-[10px] text-muted-foreground">Say "click [number]" to open</span>
                      </div>

                      <div className="space-y-2.5">
                        {googleSearchResults.map((res, idx) => (
                          <div
                            key={res.id}
                            onClick={() => setIframeUrl(res.url)}
                            className="group p-3.5 rounded-xl border border-border/60 bg-card hover:bg-muted/20 hover:border-primary/40 transition-all cursor-pointer shadow-sm flex items-start gap-3"
                          >
                            <span className="shrink-0 flex items-center justify-center h-6 w-6 rounded-full bg-primary/10 text-primary text-xs font-bold font-mono">
                              {idx + 1}
                            </span>
                            <div className="flex-1 min-w-0">
                              <span className="text-[10px] text-muted-foreground font-mono block truncate mb-0.5">
                                {res.displayUrl}
                              </span>
                              <h4 className="text-sm font-semibold text-[#4285F4] group-hover:underline truncate mb-1">
                                {res.title}
                              </h4>
                              <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                                {res.snippet}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : iframeUrl.startsWith("internal:youtube") ? (
                  <div ref={viewportScrollContainerRef} className="w-full h-full flex flex-col bg-background text-foreground overflow-y-auto p-4 space-y-4">
                    {/* Header with Search & Category Pills */}
                    <div className="flex flex-col gap-2 border-b border-border/50 pb-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 cursor-pointer" onClick={() => { setActiveVideoId(null); setIframeUrl("internal:youtube"); }}>
                          <div className="h-3 w-3 rounded-full bg-red-500 animate-pulse" />
                          <span className="font-bold text-xs tracking-wide uppercase text-red-500">YouTube Hub</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {activeVideoId && (
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setActiveVideoId(null)}>
                              ✕ Close Video
                            </Button>
                          )}
                          {youtubeLoading && <span className="text-[11px] text-muted-foreground animate-pulse">Loading video stream...</span>}
                        </div>
                      </div>

                      {/* Quick categories */}
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        {["Trending", "Music", "Gaming", "News", "Sports", "Technology"].map((cat) => (
                          <button
                            key={cat}
                            onClick={() => { setActiveVideoId(null); setIframeUrl(`internal:youtube?q=${encodeURIComponent(cat.toLowerCase())}`); }}
                            className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-muted/40 hover:bg-red-500/20 hover:text-red-400 border border-border/50 transition-colors"
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Active Video Player */}
                    {activeVideoId && (
                      <div className="w-full aspect-video rounded-xl overflow-hidden bg-black shadow-2xl border border-border shrink-0">
                        <iframe
                          id="youtube-active-player"
                          src={`https://www.youtube-nocookie.com/embed/${activeVideoId}?autoplay=1&enablejsapi=1&rel=0`}
                          className="w-full h-full border-none"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          title="YouTube Video Player"
                        />
                      </div>
                    )}

                    {/* Video Grid */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[11px] uppercase font-bold text-muted-foreground tracking-wider">
                          {youtubeSearchQuery ? `Search Results for "${youtubeSearchQuery}"` : "Trending Videos"}
                        </h4>
                        <span className="text-[10px] text-muted-foreground">Say "click [number]" to play</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {youtubeVideos.map((vid, idx) => (
                          <div
                            key={vid.id}
                            onClick={() => setActiveVideoId(vid.id)}
                            className={`group relative p-2.5 rounded-lg border transition-all cursor-pointer flex gap-3 items-center ${
                              activeVideoId === vid.id
                                ? "border-red-500 bg-red-500/10 shadow-[0_0_12px_rgba(239,68,68,0.3)]"
                                : "border-border bg-card/60 hover:bg-muted/40 hover:border-red-500/40"
                            }`}
                          >
                            <span className="absolute -top-2 -left-2 bg-red-500 text-white font-mono font-bold text-[10px] w-5 h-5 rounded-full flex items-center justify-center shadow">
                              {idx + 1}
                            </span>
                            <img
                              src={vid.thumbnail}
                              alt={vid.title}
                              className="w-28 h-18 object-cover rounded bg-black shrink-0 group-hover:scale-105 transition-transform"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold line-clamp-2 text-foreground group-hover:text-red-400 transition-colors">
                                {vid.title}
                              </p>
                              <p className="text-[10px] text-muted-foreground mt-0.5 truncate">{vid.author}</p>
                              {vid.duration && <span className="inline-block mt-1 text-[9px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{vid.duration}</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : iframeUrl.startsWith("internal:spotify") ? (
                  <div ref={viewportScrollContainerRef} className="w-full h-full flex flex-col bg-[#121212] text-foreground overflow-y-auto p-4 space-y-4">
                    <div className="flex flex-col gap-2 border-b border-white/10 pb-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 cursor-pointer" onClick={() => { setActiveSpotifyTrack(null); setIframeUrl("internal:spotify"); }}>
                          <div className="h-3 w-3 rounded-full bg-[#1db954] animate-pulse" />
                          <span className="font-bold text-xs tracking-wide uppercase text-[#1db954]">Spotify Music Hub</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {activeSpotifyTrack && (
                            <Button size="sm" variant="outline" className="h-7 text-xs border-white/20 text-white hover:bg-white/10" onClick={() => setActiveSpotifyTrack(null)}>
                              ✕ Close Track
                            </Button>
                          )}
                          {spotifyLoading && <span className="text-[11px] text-muted-foreground animate-pulse">Searching music database...</span>}
                        </div>
                      </div>

                      {/* Quick Playlist Selector */}
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {[
                          { id: "37i9dQZF1DXcBWIGoYBM5M", name: "Today's Top Hits" },
                          { id: "37i9dQZF1DX0XUsuxWHRQd", name: "Hot Hits" },
                          { id: "37i9dQZF1DX4WYpdgoIcn6", name: "Chill Hits" },
                          { id: "37i9dQZF1DWXRqgorJj26U", name: "Rock Classics" },
                          { id: "37i9dQZF1DWUa8ZRTfalHk", name: "Pop Rising" },
                        ].map((item, idx) => (
                          <button
                            key={item.id}
                            onClick={() => { setActiveSpotifyTrack(null); setSpotifyEmbedId(item.id); }}
                            className={`relative px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                              spotifyEmbedId === item.id && !activeSpotifyTrack
                                ? "bg-[#1db954] text-black border-[#1db954] font-bold"
                                : "bg-white/5 hover:bg-white/10 border-white/10 text-white"
                            }`}
                          >
                            <span className="mr-1 text-[10px] opacity-75">#{idx + 1}</span>
                            {item.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Active Track Playing Banner */}
                    {activeSpotifyTrack && (
                      <div className="p-4 rounded-xl bg-gradient-to-r from-[#1db954]/20 via-black to-[#1db954]/10 border border-[#1db954]/40 shadow-2xl flex flex-col sm:flex-row items-center gap-4">
                        {activeSpotifyTrack.artwork && (
                          <img
                            src={activeSpotifyTrack.artwork}
                            alt={activeSpotifyTrack.title}
                            className="w-24 h-24 rounded-lg object-cover shadow-lg border border-white/10 shrink-0"
                          />
                        )}
                        <div className="flex-1 text-center sm:text-left min-w-0">
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-[#1db954] text-black mb-1 uppercase tracking-wider">Now Playing</span>
                          <h3 className="text-base font-bold text-white truncate">{activeSpotifyTrack.title}</h3>
                          <p className="text-xs text-muted-foreground mt-0.5">{activeSpotifyTrack.artist} • {activeSpotifyTrack.album}</p>
                          {activeSpotifyTrack.previewUrl && (
                            <audio
                              ref={audioPlayerRef}
                              src={activeSpotifyTrack.previewUrl}
                              autoPlay
                              controls
                              className="mt-3 w-full h-8 max-w-md accent-[#1db954]"
                            />
                          )}
                        </div>
                      </div>
                    )}

                    {/* Spotify Search Results Cards */}
                    {spotifyTracks.length > 0 ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-[11px] uppercase font-bold text-muted-foreground tracking-wider">
                            {spotifySearchQuery ? `Search Results for "${spotifySearchQuery}"` : "Featured Tracks"}
                          </h4>
                          <span className="text-[10px] text-muted-foreground">Say "click [number]" to play</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {spotifyTracks.map((track, idx) => (
                            <div
                              key={track.id}
                              onClick={() => setActiveSpotifyTrack(track)}
                              className={`group relative p-2.5 rounded-lg border transition-all cursor-pointer flex gap-3 items-center ${
                                activeSpotifyTrack?.id === track.id
                                  ? "border-[#1db954] bg-[#1db954]/15 shadow-[0_0_12px_rgba(29,185,84,0.3)]"
                                  : "border-white/10 bg-white/5 hover:bg-white/10 hover:border-[#1db954]/40"
                              }`}
                            >
                              <span className="absolute -top-2 -left-2 bg-[#1db954] text-black font-mono font-bold text-[10px] w-5 h-5 rounded-full flex items-center justify-center shadow">
                                {idx + 1}
                              </span>
                              {track.artwork ? (
                                <img
                                  src={track.artwork}
                                  alt={track.title}
                                  className="w-14 h-14 object-cover rounded bg-black shrink-0 group-hover:scale-105 transition-transform"
                                />
                              ) : (
                                <div className="w-14 h-14 rounded bg-muted flex items-center justify-center shrink-0">🎵</div>
                              )}
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold line-clamp-1 text-white group-hover:text-[#1db954] transition-colors">
                                  {track.title}
                                </p>
                                <p className="text-[10px] text-muted-foreground mt-0.5 truncate">{track.artist}</p>
                                <span className="inline-block mt-1 text-[9px] px-1.5 py-0.5 rounded bg-black/40 text-muted-foreground">{Math.floor(track.durationMs / 60000)}:{Math.floor((track.durationMs % 60000) / 1000).toString().padStart(2, "0")}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      /* Fallback Spotify Embed Player */
                      <div className="w-full h-[380px] rounded-xl overflow-hidden shadow-2xl border border-white/10">
                        <iframe
                          src={`https://open.spotify.com/embed/playlist/${spotifyEmbedId}?utm_source=generator&theme=0`}
                          className="w-full h-full border-none"
                          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                          loading="lazy"
                          title="Spotify Player"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <iframe
                    ref={iframeRef}
                    id="hci-viewport"
                    src={
                      iframeUrl.includes("webhp?igu=1") || iframeUrl.includes("maps.google.com")
                        ? iframeUrl
                        : iframeUrl.startsWith("http")
                        ? `/api/proxy?url=${encodeURIComponent(iframeUrl)}`
                        : iframeUrl
                    }
                    className="w-full h-full border-none bg-white"
                    sandbox="allow-scripts allow-forms allow-same-origin"
                    title="HCI viewport"
                    onLoad={handleIframeLoad}
                  />
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Voice Command Reference */}
      <details className="group border border-border bg-card shadow-lg rounded-xl overflow-hidden [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex items-center justify-between p-4 cursor-pointer select-none">
          <div className="flex items-center gap-2 text-sm font-semibold uppercase text-muted-foreground tracking-wider">
            <HelpCircle className="h-4 w-4" />
            Voice Command Reference
          </div>
          <span className="transition group-open:rotate-180">
            <svg fill="none" height="24" shapeRendering="geometricPrecision" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 24 24" width="24"><path d="M6 9l6 6 6-6"></path></svg>
          </span>
        </summary>
        <div className="p-4 pt-0 border-t border-border/50">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-4">
            {COMMAND_EXAMPLES.map((cmd, i) => (
              <div key={i} className="px-3 py-2 bg-muted/50 rounded-md border border-border text-xs text-foreground">
                {cmd}
              </div>
            ))}
          </div>
        </div>
      </details>

      {/* Settings Panel — settingsPanelRef enables "show settings" voice command to scroll here */}
      <div ref={settingsPanelRef} />
      <Card className="border-border bg-card shadow-lg" data-testid="panel-settings">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold uppercase flex items-center gap-2 text-muted-foreground tracking-wider">
            <Settings className="h-4 w-4" />
            System Configuration
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          <div className="flex flex-col md:flex-row gap-6 md:items-center justify-between">
            <div className="flex gap-8">
              <div className="flex items-center space-x-3">
                <Switch 
                  id="voice-enabled" 
                  checked={settings?.voiceEnabled ?? false}
                  onCheckedChange={handleToggleVoice}
                  disabled={!settings}
                  data-testid="switch-voice"
                />
                <Label htmlFor="voice-enabled" className="uppercase text-xs tracking-wider">Voice System</Label>
              </div>
              <div className="flex items-center space-x-3">
                <Switch 
                  id="sim-enabled" 
                  checked={settings?.biosignalSimEnabled ?? false}
                  onCheckedChange={handleToggleSim}
                  disabled={!settings}
                  data-testid="switch-sim"
                />
                <Label htmlFor="sim-enabled" className="uppercase text-xs tracking-wider">Biosignal Simulation</Label>
              </div>
            </div>
            
            <div className="flex gap-3">
              {logs.length > 0 && (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleExportLogs}
                  className="flex items-center gap-2"
                >
                  <Download className="h-4 w-4" />
                  Export Logs (CSV)
                </Button>
              )}
              <Button 
                variant="destructive" 
                size="sm" 
                onClick={handleClearLogs}
                disabled={clearLogs.isPending || logs.length === 0}
                className="flex items-center gap-2"
                data-testid="button-clear-logs"
              >
                <Trash2 className="h-4 w-4" />
                Clear Logs
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
      
    </div>
  );
}
