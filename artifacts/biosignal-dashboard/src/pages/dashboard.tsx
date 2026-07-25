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
import { startListening, stopListening, isSupported, getIsListening } from "../utils/voice";
import { processCommand, executeCommand, COMMAND_EXAMPLES } from "../utils/commandProcessor";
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

  // Handlers
  const handleStartListening = () => {
    setTranscript("");
    setAiResponse("");
    setAiConfidence(null);
    socket.emit("voice:setStatus", "listening");
    startListening(
      (text) => {
        // Parse first — everything else flows from the command.
        // Use the ref (not the closure variable) so we always get the
        // latest lastOpenedSite regardless of when the callback was registered.
        const cmd = processCommand(text, { lastSite: lastOpenedSiteRef.current });

        // ── STOP LISTENING — handle immediately before anything else ──────
        if (cmd.action === "voice" && cmd.target === "idle") {
          stopListening();
          setTranscript(text);
          setAiResponse(cmd.response);
          setAiConfidence(null);
          socket.emit("voice:setStatus", "idle");
          return;
        }

        // ── URL OPENING: voice browser pattern ───────────────────────────
        // We maintain a persistent voice-browser window reference.
        //
        // Path A (fast path — after first open): the window is already open.
        //   We navigate it via location.href. This requires ZERO user activation
        //   and is NEVER blocked by popup blockers. This is permanent once
        //   established and works for every subsequent voice URL command.
        //
        // Path B (first time or window was closed): try window.open().
        //   This needs user activation (recent click). Calling it here —
        //   before any setState or socket.emit — gives it the best chance.
        //   On success: store the window ref so Path A applies from now on.
        //   On failure (popup blocked): show the launch card. The user taps
        //   it once; the onClick stores the window ref and Path A takes over.
        let urlBlocked = false;
        if (cmd.action === "open" || (cmd.action === "tab" && cmd.target === "new")) {
          const urlToOpen = cmd.action === "open" ? cmd.target : "about:blank";

          if (voiceBrowserRef.current && !voiceBrowserRef.current.closed) {
            // Path A — navigate the existing window. Always succeeds.
            try {
              voiceBrowserRef.current.location.href = urlToOpen;
            } catch {
              // Unexpected failure (shouldn't happen for opener→child navigation)
              // Reset the ref and fall through to show the launch card.
              voiceBrowserRef.current = null;
              urlBlocked = true;
            }
          } else {
            // Path B — no window yet, try to open one.
            const win = window.open(urlToOpen, "_blank");
            if (win) {
              voiceBrowserRef.current = win; // Establish voice browser for future commands
            } else {
              urlBlocked = true; // Blocked → show launch card for one-time tap
            }
          }

          if (cmd.action === "open" && cmd.siteName) setLastOpenedSite(cmd.siteName);
        }

        // ── Remaining synchronous DOM actions (zoom, scroll, media, etc.) ─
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
          if (cmd.target === "clear_logs")
            handleClearLogsRef.current();
          else if (cmd.target === "toggle_sim")
            handleToggleSimRef.current(!(settingsRef.current?.biosignalSimEnabled ?? true));
          else if (cmd.target === "toggle_voice")
            handleToggleVoiceRef.current(!(settingsRef.current?.voiceEnabled ?? true));
          else if (cmd.target === "show_settings")
            settingsPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }

        // ── React state updates (after synchronous DOM work) ──────────────
        setTranscript(text);
        setLastOpenUrl(
          urlBlocked
            ? { url: cmd.action === "open" ? cmd.target : "about:blank", label: cmd.label }
            : null
        );

        socket.emit("command:execute", { command: text, ...cmd });
        socket.emit("voice:setStatus", "processing");

        processAi.mutate({ data: { command: text, context: "dashboard" } }, {
          onSuccess: (res) => {
            setAiResponse(res.response);
            setAiConfidence(res.confidence ?? null);
            // Stay in listening mode — mic is still active
            if (getIsListening()) {
              socket.emit("voice:setStatus", "listening");
            }
          },
          onError: () => {
            setAiResponse("Command processed locally.");
            if (getIsListening()) {
              socket.emit("voice:setStatus", "listening");
            }
          }
        });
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
                          <button
                            onClick={() => {
                              // This click IS a user activation — window.open() always
                              // succeeds here. Store the reference so all future voice
                              // URL commands use Path A (location.href) permanently.
                              const win = window.open(lastOpenUrl!.url, "_blank");
                              if (win) voiceBrowserRef.current = win;
                              setLastOpenUrl(null);
                            }}
                            className="flex items-center justify-center gap-2 w-full bg-primary text-primary-foreground rounded-md py-2.5 font-bold text-sm tracking-wide hover:bg-primary/90 active:scale-[0.98] transition-all"
                          >
                            <ExternalLink className="h-4 w-4" />
                            TAP TO OPEN
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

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
        </div>

        {/* Activity Logs Panel */}
        <Card className="lg:col-span-2 border-border bg-card shadow-lg flex flex-col h-[600px] lg:h-auto" data-testid="panel-logs">
          <CardHeader className="pb-3 border-b border-border/50 shrink-0">
            <CardTitle className="text-sm font-semibold uppercase flex items-center gap-2 text-muted-foreground tracking-wider">
              <Activity className="h-4 w-4" />
              Activity Telemetry
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 flex-1 overflow-hidden p-0 relative">
            {logsLoading && logs.length === 0 ? (
              <div className="p-6 space-y-3">
                <Skeleton className="h-10 w-full bg-muted" />
                <Skeleton className="h-10 w-full bg-muted" />
                <Skeleton className="h-10 w-full bg-muted" />
              </div>
            ) : (
              <div ref={logsContainerRef} className="absolute inset-0 overflow-y-auto p-4 space-y-2 scroll-smooth">
                {logs.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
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
            )}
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
