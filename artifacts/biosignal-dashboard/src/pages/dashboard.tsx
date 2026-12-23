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
  X,
  Send,
  Zap,
  Eye
} from "lucide-react";
import { LineChart, Line, ResponsiveContainer } from "recharts";
import { startListening, stopListening, isSupported, getIsListening, speakText } from "../utils/voice";
import { processCommand, executeCommand, isSafeHttpUrl, COMMAND_EXAMPLES } from "../utils/commandProcessor";
import { useSocket, BiosignalFrame, VoiceUpdate, LogsSummaryUpdate } from "../hooks/useSocket";
import { BioOscilloscope } from "@/components/bio-oscilloscope";
import { MicVisualizer } from "@/components/mic-visualizer";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { AnimatePresence, motion } from "framer-motion";
import {
  SquashSwitch,
  HoldToConfirmButton,
  MagneticButton,
  GlidingTabBar,
  SkeletonHandoff,
  ProgressMorphButton,
  OriginAwarePopover,
  ExpandableSearch,
  LiquidHeart,
} from "@/components/motion-primitives";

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
  const biosignalRef = useRef<BiosignalFrame | null>(null);
  useEffect(() => { biosignalRef.current = biosignal; }, [biosignal]);
  const [voice, setVoice] = useState<VoiceUpdate>({ status: 'idle', description: 'Awaiting input...' });
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const logsContainerRef = useRef<HTMLDivElement>(null);

  // Local voice transcripts & manual command input
  const [transcript, setTranscript] = useState("");
  const [manualCommand, setManualCommand] = useState("");
  const [aiResponse, setAiResponse] = useState("");
  const [aiConfidence, setAiConfidence] = useState<number | null>(null);
  const [confidenceSource, setConfidenceSource] = useState<"speech" | "rule" | "ai" | null>(null);

  // Interactive biosignal-to-HCI trigger mode & TTS voice feedback
  const [bioTriggerEnabled, setBioTriggerEnabled] = useState(true);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const ttsEnabledRef = useRef(ttsEnabled);
  useEffect(() => { ttsEnabledRef.current = ttsEnabled; }, [ttsEnabled]);
  const [lastBioAction, setLastBioAction] = useState<string | null>(null);
  const bioTriggerEnabledRef = useRef(bioTriggerEnabled);
  useEffect(() => { bioTriggerEnabledRef.current = bioTriggerEnabled; }, [bioTriggerEnabled]);
  const lastOpenUrlRef = useRef<{ url: string; label: string } | null>(null);

  // Biosignal history for sparkline (state-backed so chart always stays fresh)
  const [bpmHistory, setBpmHistory] = useState<number[]>([]);
  
  // Latency display
  const [latency, setLatency] = useState<number | null>(null);

  // Log filtering & origin-aware quick commands menu
  const [logSourceFilter, setLogSourceFilter] = useState<
    "all" | "voice" | "biosignal" | "command" | "system"
  >("all");
  const [logSearchQuery, setLogSearchQuery] = useState("");
  const [commandsMenuOpen, setCommandsMenuOpen] = useState(false);

  // Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Voice context — tracks last opened site for context-aware search (e.g. YouTube, Amazon)
  const [lastOpenedSite, setLastOpenedSite] = useState<string | null>(null);

  // URL queued by a voice command — user must click the launch card to open it
  // (programmatic window.open / anchor clicks are blocked by popup blockers inside iframes)
  const [lastOpenUrl, setLastOpenUrl] = useState<{ url: string; label: string } | null>(null);
  useEffect(() => { lastOpenUrlRef.current = lastOpenUrl; }, [lastOpenUrl]);

  // Zoom level (1 = 100%) — tracked in state so the indicator badge updates
  const [zoomLevel, setZoomLevel] = useState(1);

  // Always-fresh refs so voice callbacks never read stale React state.
  // React function closures capture variables from the render they were created in;
  // refs are mutable objects shared across all renders, so reading .current always
  // gives the latest value — critical for long-lived callbacks like the SR handler.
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
  const handleExportLogsRef = useRef<() => void>(() => {});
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
        setBpmHistory((prev) => {
          const next = [...prev, data.heartRate];
          return next.length > 30 ? next.slice(next.length - 30) : next;
        });
      }
      if (data.lastUpdated) {
        setLatency(Math.max(0, Date.now() - new Date(data.lastUpdated).getTime()));
      }
      // Wire biosignal events directly to HCI feedback/actions when Bio-Trigger Mode is on
      if (bioTriggerEnabledRef.current && data.status === "connected") {
        if (data.emgSpike) {
          setLastBioAction("EMG spike → Scroll pulse triggered");
          window.scrollBy({ top: 120, behavior: "smooth" });
        } else if (data.eyeBlink) {
          const queued = lastOpenUrlRef.current;
          if (queued && isSafeHttpUrl(queued.url)) {
            setLastBioAction(`Eye blink → Confirmed pending link: ${queued.label}`);
          } else {
            setLastBioAction("Eye blink → Focus / confirm pulse");
          }
        }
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

  // Reusable URL open helper (voice browser pattern + strict http/https safety check)
  const openUrlWithVoiceBrowser = (url: string, label: string, siteName?: string): boolean => {
    if (!isSafeHttpUrl(url)) {
      setLastOpenUrl(null);
      setAiResponse(`Blocked unsafe URL: ${url}`);
      return false;
    }
    let urlBlocked = false;
    if (voiceBrowserRef.current && !voiceBrowserRef.current.closed) {
      try {
        voiceBrowserRef.current.location.href = url;
      } catch {
        voiceBrowserRef.current = null;
        urlBlocked = true;
      }
    } else {
      const win = window.open(url, "_blank", "noopener,noreferrer");
      if (win) {
        voiceBrowserRef.current = win;
      } else {
        urlBlocked = true;
      }
    }
    if (siteName) setLastOpenedSite(siteName);
    setLastOpenUrl(urlBlocked ? { url, label } : null);
    return urlBlocked;
  };

  // Applies a parsed command (from local rules OR LLM fallback)
  const applyParsedCommand = (
    cmd: { action: string; target: string; label?: string; response: string; siteName?: string },
    allowOpen = true,
  ) => {
    if (cmd.action === "voice" && cmd.target === "idle") {
      stopListening();
      setAiResponse(cmd.response);
      socket.emit("voice:setStatus", "idle");
      return;
    }

    if (allowOpen && (cmd.action === "open" || (cmd.action === "tab" && cmd.target === "new"))) {
      const urlToOpen = cmd.action === "open" ? cmd.target : "about:blank";
      if (cmd.action === "open") {
        openUrlWithVoiceBrowser(urlToOpen, cmd.label ?? urlToOpen, cmd.siteName);
      } else {
        const win = window.open(urlToOpen, "_blank", "noopener,noreferrer");
        if (win) voiceBrowserRef.current = win;
        else setLastOpenUrl({ url: urlToOpen, label: cmd.label ?? "New Tab" });
      }
    }

    executeCommand(cmd);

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
      switch (cmd.target) {
        case "clear_logs":
          handleClearLogsRef.current();
          break;
        case "export_logs":
          handleExportLogsRef.current();
          break;
        case "show_settings":
          settingsPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          break;
        case "show_commands":
          setCommandsMenuOpen(true);
          break;
        case "clear_context":
          setLastOpenedSite(null);
          break;
        case "start_sim":
          handleToggleSimRef.current(true);
          break;
        case "stop_sim":
          handleToggleSimRef.current(false);
          break;
        case "toggle_sim":
          handleToggleSimRef.current(!(settingsRef.current?.biosignalSimEnabled ?? true));
          break;
        case "enable_voice":
          handleToggleVoiceRef.current(true);
          break;
        case "disable_voice":
          handleToggleVoiceRef.current(false);
          break;
        case "toggle_voice":
          handleToggleVoiceRef.current(!(settingsRef.current?.voiceEnabled ?? true));
          break;
        case "toggle_bio_trigger":
          setBioTriggerEnabled((prev) => !prev);
          break;
        case "trigger_emg":
          socket.emit("biosignal:trigger", "emg_spike");
          break;
        case "trigger_blink":
          socket.emit("biosignal:trigger", "eye_blink");
          break;
        case "read_bpm": {
          const b = biosignalRef.current;
          const msg =
            b && b.status === "connected"
              ? `Live heart rate: ${b.heartRate} BPM (signal ${Math.round(b.signalStrength * 100)}%).`
              : "Biosignal stream is not currently connected.";
          setAiResponse(msg);
          if (ttsEnabledRef.current) speakText(msg);
          break;
        }
        case "read_signal": {
          const b = biosignalRef.current;
          const msg =
            b && b.status === "connected"
              ? `Signal strength: ${Math.round(b.signalStrength * 100)}% (${b.status}).`
              : `Biosignal status: ${b?.status ?? "waiting"}.`;
          setAiResponse(msg);
          if (ttsEnabledRef.current) speakText(msg);
          break;
        }
        case "filter_all":
          setLogSourceFilter("all");
          break;
        case "filter_biosignal":
          setLogSourceFilter("biosignal");
          break;
        case "filter_voice":
          setLogSourceFilter("voice");
          break;
        case "filter_command":
          setLogSourceFilter("command");
          break;
        case "filter_system":
          setLogSourceFilter("system");
          break;
        default:
          break;
      }
    }
  };

  // Unified command handler used by both voice recognition and manual command input
  const handleCommandInput = (text: string, speechConfidence: number | null = null) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const cmd = processCommand(trimmed, { lastSite: lastOpenedSiteRef.current });
    setTranscript(trimmed);

    // Execute immediately if matched locally
    if (cmd.action !== "unknown") {
      setAiResponse(cmd.response);
      applyParsedCommand(cmd, true);
      setAiConfidence(speechConfidence ?? cmd.confidence);
      setConfidenceSource(speechConfidence !== null ? "speech" : "rule");
    } else {
      setAiResponse("Analyzing with backend parser...");
      setAiConfidence(null);
      setConfidenceSource(null);
    }

    if (cmd.action === "voice" && cmd.target === "idle") {
      return;
    }

    socket.emit("voice:setStatus", "processing");

    // Single backend call — handles logging + optional LLM fallback (no duplicate socket log!)
    processAi.mutate(
      { data: { command: trimmed, context: lastOpenedSiteRef.current ?? "dashboard" } },
      {
        onSuccess: (res) => {
          // Always show live backend responses for telemetry readouts & OS-level actions
          if (cmd.target !== "read_bpm" && cmd.target !== "read_signal") {
            setAiResponse(res.response);
            if (ttsEnabledRef.current && res.response) {
              speakText(res.response);
            }
          }
          // If local parser didn't match, execute the backend/LLM result safely now
          if (cmd.action === "unknown" && res.action !== "unknown") {
            applyParsedCommand(
              {
                action: res.action,
                target: res.target,
                label: `AI: ${res.action}`,
                response: res.response,
              },
              true,
            );
            setAiConfidence(res.confidence ?? null);
            setConfidenceSource("ai");
          } else if (speechConfidence === null) {
            setAiConfidence(res.confidence ?? cmd.confidence);
            setConfidenceSource(res.action === "unknown" ? null : "rule");
          }
          if (getIsListening()) {
            socket.emit("voice:setStatus", "listening");
          } else {
            socket.emit("voice:setStatus", "idle");
          }
        },
        onError: () => {
          if (cmd.action === "unknown") {
            setAiResponse("Backend unreachable and command not matched locally.");
          } else {
            setAiResponse(cmd.response);
          }
          if (getIsListening()) {
            socket.emit("voice:setStatus", "listening");
          } else {
            socket.emit("voice:setStatus", "idle");
          }
        },
      },
    );
  };

  // Handlers
  const handleStartListening = () => {
    if (settingsRef.current?.voiceEnabled === false) return;
    setTranscript("");
    setAiResponse("");
    setAiConfidence(null);
    setConfidenceSource(null);
    socket.emit("voice:setStatus", "listening");
    startListening(
      (text, speechConfidence) => {
        handleCommandInput(text, speechConfidence);
      },
      (state) => {
        if (state === "error") {
          socket.emit("voice:setStatus", "error");
        } else if (state === "idle" && !getIsListening()) {
          socket.emit("voice:setStatus", "idle");
        }
      },
    );
  };

  const handleStopListening = () => {
    stopListening();
    socket.emit("voice:setStatus", "idle");
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCommand.trim()) return;
    handleCommandInput(manualCommand, null);
    setManualCommand("");
  };

  // Auto-start listening once the socket connects and settings confirm voiceEnabled
  const hasAutoStartedRef = useRef(false);
  useEffect(() => {
    if (!isConnected || !isSupported() || hasAutoStartedRef.current) return;
    if (!settings) return;
    hasAutoStartedRef.current = true;
    if (!settings.voiceEnabled) return;
    const timer = setTimeout(() => {
      if (!getIsListening() && settingsRef.current?.voiceEnabled !== false) {
        handleStartListening();
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [isConnected, settings]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stop listening immediately if voiceEnabled is turned off in settings
  useEffect(() => {
    if (settings?.voiceEnabled === false && getIsListening()) {
      handleStopListening();
    }
  }, [settings?.voiceEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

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
    handleExportLogsRef.current = handleExportLogs;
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

  const filteredLogs = logs.filter((log) => {
    if (logSourceFilter !== "all" && log.source.toLowerCase() !== logSourceFilter) {
      return false;
    }
    if (logSearchQuery.trim()) {
      const q = logSearchQuery.toLowerCase();
      return (
        log.message.toLowerCase().includes(q) ||
        log.source.toLowerCase().includes(q) ||
        log.level.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="min-h-[100dvh] bg-background text-foreground font-mono p-4 md:p-8 flex flex-col gap-6">
      
      {/* Header / Summary Bar */}
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between border border-border bg-card p-4 rounded-xl shadow-lg" data-testid="dashboard-header">
        <div className="flex items-center gap-3">
          <Activity className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-bold tracking-tight uppercase text-primary-foreground dark:text-primary flex items-center gap-3">
            Biosignal HCI Control
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 uppercase tracking-widest animate-pulse shadow-[0_0_10px_rgba(var(--primary),0.3)]">
              LIVE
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

      {/* Main Grid */}
      <main className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1">
        
        <div className="flex flex-col gap-6 lg:col-span-1">
          {/* Biosignal Panel */}
          <Card className="border-border bg-card shadow-lg" data-testid="panel-biosignal">
            <CardHeader className="pb-3 border-b border-border/50">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold uppercase flex items-center gap-2 text-muted-foreground tracking-wider">
                  <HeartPulse className="h-4 w-4" />
                  Biosignal Array
                </CardTitle>
                <LiquidHeart
                  fill={biosignal?.status === "connected" ? biosignal.signalStrength : 0.08}
                  pulseKey={biosignal?.lastUpdated ?? "init"}
                  size={34}
                />
              </div>
            </CardHeader>
            <CardContent className="pt-6">
              <SkeletonHandoff
                loading={!biosignal}
                skeleton={
                  <div className="space-y-4">
                    <Skeleton className="h-12 w-full bg-muted" />
                    <Skeleton className="h-20 w-full bg-muted" />
                    <Skeleton className="h-9 w-full bg-muted" />
                  </div>
                }
              >
                {biosignal && (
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
                      {bpmHistory.length > 0 && (
                        <div className="absolute bottom-0 left-0 right-0 h-10 opacity-30 pointer-events-none">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={bpmHistory.map((bpm, i) => ({ index: i, bpm }))}>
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

                  {/* Manual Biosignal Trigger Controls (for live demo / hardware-free testing) */}
                  <div className="grid grid-cols-2 gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs border-primary/30 hover:bg-primary/10"
                      onClick={() => socket.emit("biosignal:trigger", "emg_spike")}
                      disabled={!isConnected}
                      data-testid="button-trigger-emg"
                    >
                      <Zap className="h-3.5 w-3.5 mr-1.5 text-primary" />
                      Trigger EMG
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs border-secondary/30 hover:bg-secondary/10"
                      onClick={() => socket.emit("biosignal:trigger", "eye_blink")}
                      disabled={!isConnected}
                      data-testid="button-trigger-blink"
                    >
                      <Eye className="h-3.5 w-3.5 mr-1.5 text-secondary" />
                      Trigger Blink
                    </Button>
                  </div>

                  {lastBioAction && (
                    <div className="px-3 py-1.5 rounded-md bg-background border border-border text-[10px] text-muted-foreground">
                      {lastBioAction}
                    </div>
                  )}

                  {/* 60fps Multi-Channel EEG / EMG / ECG Oscilloscope */}
                  <BioOscilloscope
                    heartRate={biosignal.heartRate}
                    signalStrength={biosignal.signalStrength}
                    emgSpike={biosignal.emgSpike}
                    eyeBlink={biosignal.eyeBlink}
                    connected={biosignal.status === "connected"}
                  />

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
              </SkeletonHandoff>
            </CardContent>
          </Card>

          {/* Voice Status Panel */}
          <Card className="border-border bg-card shadow-lg" data-testid="panel-voice">
            <CardHeader className="pb-3 border-b border-border/50 relative">
              <CardTitle className="text-sm font-semibold uppercase flex items-center gap-2 text-muted-foreground tracking-wider">
                <Mic className="h-4 w-4" />
                Voice Interface
                {lastOpenedSite && (
                  <Badge variant="outline" className="text-[10px] border-primary/40 text-primary uppercase tracking-widest normal-case font-mono">
                    ctx: {lastOpenedSite}
                  </Badge>
                )}
                <button
                  type="button"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => setCommandsMenuOpen((v) => !v)}
                  className="ml-auto inline-flex items-center gap-1 rounded-md border border-border bg-background/70 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors"
                  aria-expanded={commandsMenuOpen}
                  data-testid="button-quick-commands"
                >
                  <HelpCircle className="h-3 w-3" />
                  Quick
                </button>
              </CardTitle>
              <OriginAwarePopover
                open={commandsMenuOpen}
                onClose={() => setCommandsMenuOpen(false)}
                origin="top right"
                className="right-4 top-12 w-64"
              >
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">
                  Run a quick command
                </p>
                <div className="flex flex-col gap-1">
                  {[
                    "battery status",
                    "cpu usage",
                    "ram usage",
                    "open calculator",
                    "open notepad",
                    "take screenshot",
                    "brightness up",
                    "trigger emg",
                    "heart rate",
                    "what time",
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => {
                        setCommandsMenuOpen(false);
                        handleCommandInput(sample, null);
                      }}
                      className="rounded-md px-2.5 py-1.5 text-left text-xs text-foreground hover:bg-primary/15 hover:text-primary transition-colors"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </OriginAwarePopover>
            </CardHeader>
            <CardContent className="pt-6">
              {!isSupported() && (
                <div className="p-3 mb-4 bg-destructive/10 text-destructive text-xs rounded-lg border border-destructive/20 text-center">
                  Speech recognition is unavailable in this browser (use Chrome or Edge for mic input). Typed commands below work everywhere.
                </div>
              )}
              <div className="space-y-6">
                  <div className="flex flex-col items-center justify-center p-6 border border-border rounded-lg bg-background relative overflow-hidden">
                    
                    {/* Breathing background for listening */}
                    {voice.status === 'listening' && (
                      <div className="absolute inset-0 bg-primary/5 animate-breathe pointer-events-none"></div>
                    )}
                    
                    <div className={`p-4 rounded-full mb-4 ${voice.status === 'listening' ? 'bg-primary/20 text-primary animate-pulse' : 'bg-muted text-muted-foreground'}`}>
                      {voice.status === 'listening' ? <Mic className="h-8 w-8" /> : <MicOff className="h-8 w-8" />}
                    </div>
                    
                    <span className="text-lg font-bold uppercase tracking-widest mb-1" data-testid="text-voice-status">
                      {voice.status || "Idle"}
                    </span>
                    
                    <p className="text-xs text-muted-foreground text-center" data-testid="text-voice-desc">
                      {voice.description || "Awaiting input..."}
                    </p>

                    <MicVisualizer active={voice.status === "listening"} />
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
                                <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest block">
                                  Confidence{confidenceSource ? ` (${confidenceSource})` : ""}
                                </span>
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
                  
                  {/* URL Launch Card — appears when a voice command targets a URL.
                      A direct user click is required because browsers block programmatic
                      window.open / anchor clicks inside iframes (popup blocker policy). */}
                  <AnimatePresence>
                    {lastOpenUrl && (
                      <motion.div
                        key={lastOpenUrl.url}
                        initial={{ opacity: 0, y: -8, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.97 }}
                        transition={{ duration: 0.18 }}
                        className="rounded-lg border-2 border-primary bg-primary/10 overflow-hidden"
                      >
                        <div className="flex items-center justify-between px-3 pt-3 pb-1">
                          <div className="flex items-center gap-1.5">
                            <ExternalLink className="h-3.5 w-3.5 text-primary" />
                            <span className="text-[10px] text-primary font-bold uppercase tracking-widest">Ready to Open</span>
                          </div>
                          <button
                            onClick={() => setLastOpenUrl(null)}
                            className="text-muted-foreground hover:text-foreground transition-colors p-0.5"
                            aria-label="Dismiss"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="px-3 pb-1">
                          <p className="text-sm font-semibold text-foreground">{lastOpenUrl.label}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{lastOpenUrl.url}</p>
                        </div>
                        <div className="px-3 pb-3 pt-1">
                          <MagneticButton
                            onClick={() => {
                              // This click IS a user activation — window.open() always
                              // succeeds here. Store the reference so all future voice
                              // URL commands use Path A (location.href) permanently.
                              const win = window.open(lastOpenUrl!.url, "_blank");
                              if (win) voiceBrowserRef.current = win;
                              setLastOpenUrl(null);
                            }}
                            className="flex items-center justify-center gap-2 w-full bg-primary text-primary-foreground rounded-md py-2.5 font-bold text-sm tracking-wide hover:bg-primary/90 transition-colors"
                          >
                            <ExternalLink className="h-4 w-4" />
                            TAP TO OPEN
                          </MagneticButton>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Typed command input (works in every browser, even without a microphone) */}
                  <form onSubmit={handleManualSubmit} className="flex gap-2">
                    <input
                      type="text"
                      value={manualCommand}
                      onChange={(e) => setManualCommand(e.target.value)}
                      placeholder="Type a command (e.g. open github, scroll down)..."
                      className="flex-1 h-9 rounded-md border border-border bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      data-testid="input-manual-command"
                    />
                    <Button
                      type="submit"
                      size="icon"
                      variant="secondary"
                      className="h-9 w-9 shrink-0"
                      disabled={!manualCommand.trim()}
                      aria-label="Send command"
                      data-testid="button-manual-submit"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </form>

                  <div className="flex gap-3">
                    <MagneticButton
                      className="flex-1 h-9 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-medium inline-flex items-center justify-center disabled:opacity-50 disabled:pointer-events-none transition-colors"
                      onClick={handleStartListening}
                      disabled={
                        !isSupported() ||
                        settings?.voiceEnabled === false ||
                        voice.status === 'listening' ||
                        voice.status === 'processing'
                      }
                      data-testid="button-voice-start"
                    >
                      Start Listening
                    </MagneticButton>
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
            </CardContent>
          </Card>
        </div>

        {/* Activity Logs Panel */}
        <Card className="lg:col-span-2 border-border bg-card shadow-lg flex flex-col h-[600px] lg:h-auto" data-testid="panel-logs">
          <CardHeader className="pb-3 border-b border-border/50 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-sm font-semibold uppercase flex items-center gap-2 text-muted-foreground tracking-wider">
                <Activity className="h-4 w-4" />
                Activity Telemetry
              </CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <GlidingTabBar<"all" | "voice" | "biosignal" | "command" | "system">
                  tabs={[
                    { value: "all", label: "All" },
                    { value: "biosignal", label: "Bio" },
                    { value: "voice", label: "Voice" },
                    { value: "command", label: "Cmd" },
                    { value: "system", label: "Sys" },
                  ]}
                  value={logSourceFilter}
                  onChange={setLogSourceFilter}
                />
                <ExpandableSearch
                  value={logSearchQuery}
                  onChange={setLogSearchQuery}
                  placeholder="Filter logs..."
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-0 flex-1 overflow-hidden p-0 relative">
            <SkeletonHandoff
              loading={logsLoading && logs.length === 0}
              skeleton={
                <div className="p-6 space-y-3">
                  <Skeleton className="h-10 w-full bg-muted" />
                  <Skeleton className="h-10 w-full bg-muted" />
                  <Skeleton className="h-10 w-full bg-muted" />
                </div>
              }
            >
              <div ref={logsContainerRef} className="overflow-y-auto p-4 space-y-2 scroll-smooth max-h-[540px]">
                {filteredLogs.length === 0 ? (
                  <div className="flex items-center justify-center h-40 text-muted-foreground text-sm">
                    {logs.length === 0
                      ? "No telemetry data available."
                      : "No logs match the current filter."}
                  </div>
                ) : (
                  <AnimatePresence initial={false}>
                    {filteredLogs.map((log) => (
                      <motion.div 
                        key={log.id}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25 }}
                        className="flex items-start gap-3 p-3 rounded-md border border-border/50 bg-background/50 hover:bg-muted/30 transition-colors"
                        data-testid={`row-log-${log.id}`}
                      >
                        <div className="shrink-0 mt-0.5">
                          {getLogIcon(log.level)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <Badge variant="outline" className={`text-[9px] h-4 px-1 py-0 uppercase bg-transparent ${getSourceColor(log.source)}`}>
                              {log.source}
                            </Badge>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              {formatTime(log.timestamp)}
                            </span>
                          </div>
                          <p className={`text-xs ${log.level === 'error' ? 'text-destructive font-medium' : 'text-foreground'}`}>
                            {log.message}
                          </p>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                )}
              </div>
            </SkeletonHandoff>
          </CardContent>
        </Card>

      </main>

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
            <div className="flex flex-wrap gap-6">
              <div className="flex items-center space-x-3">
                <SquashSwitch
                  id="voice-enabled"
                  checked={settings?.voiceEnabled ?? false}
                  onCheckedChange={handleToggleVoice}
                  disabled={!settings}
                  data-testid="switch-voice"
                />
                <Label htmlFor="voice-enabled" className="uppercase text-xs tracking-wider cursor-pointer">Voice System</Label>
              </div>
              <div className="flex items-center space-x-3">
                <SquashSwitch
                  id="sim-enabled"
                  checked={settings?.biosignalSimEnabled ?? false}
                  onCheckedChange={handleToggleSim}
                  disabled={!settings}
                  data-testid="switch-sim"
                />
                <Label htmlFor="sim-enabled" className="uppercase text-xs tracking-wider cursor-pointer">Biosignal Simulation</Label>
              </div>
              <div className="flex items-center space-x-3">
                <SquashSwitch
                  id="bio-trigger-enabled"
                  checked={bioTriggerEnabled}
                  onCheckedChange={setBioTriggerEnabled}
                  data-testid="switch-bio-trigger"
                />
                <Label htmlFor="bio-trigger-enabled" className="uppercase text-xs tracking-wider cursor-pointer">Bio-Trigger Mode</Label>
              </div>
              <div className="flex items-center space-x-3">
                <SquashSwitch
                  id="tts-enabled"
                  checked={ttsEnabled}
                  onCheckedChange={setTtsEnabled}
                  data-testid="switch-tts"
                />
                <Label htmlFor="tts-enabled" className="uppercase text-xs tracking-wider cursor-pointer">Voice Reply (TTS)</Label>
              </div>
            </div>
            
            <div className="flex flex-wrap items-center gap-3">
              {logs.length > 0 && (
                <ProgressMorphButton
                  onAction={handleExportLogs}
                  label="Export Logs (CSV)"
                  icon={<Download className="h-3.5 w-3.5" />}
                />
              )}
              <HoldToConfirmButton
                onConfirm={handleClearLogs}
                disabled={clearLogs.isPending || logs.length === 0}
                label="Hold to Clear"
                holdingLabel="Keep holding..."
                confirmedLabel="Cleared"
                icon={<Trash2 className="h-3.5 w-3.5" />}
                data-testid="button-clear-logs"
              />
            </div>
          </div>
        </CardContent>
      </Card>
      
    </div>
  );
}
