import React, { useEffect, useMemo } from "react";
import {
  useHealthCheck,
  useGetVoiceStatus,
  useGetBiosignalStatus,
  useGetLogs,
  useGetLogsSummary,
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
  Wifi,
  WifiOff,
  Clock
} from "lucide-react";
import { startListening, stopListening } from "../utils/voice";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export default function Dashboard() {
  const { data: health } = useHealthCheck({ query: { refetchInterval: 10000 } });
  
  const { data: voiceStatus, isLoading: voiceLoading } = useGetVoiceStatus({ 
    query: { refetchInterval: 3000 } 
  });
  
  const { data: biosignalStatus, isLoading: biosignalLoading } = useGetBiosignalStatus({ 
    query: { refetchInterval: 3000 } 
  });
  
  const { data: logs, isLoading: logsLoading } = useGetLogs({ 
    query: { refetchInterval: 3000 } 
  });
  
  const { data: logsSummary } = useGetLogsSummary({ 
    query: { refetchInterval: 5000 } 
  });

  const getLogIcon = (level: string) => {
    switch (level) {
      case "error": return <AlertTriangle className="h-4 w-4 text-destructive" />;
      case "warning": return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
      case "success": return <CheckCircle className="h-4 w-4 text-secondary" />;
      default: return <Info className="h-4 w-4 text-primary" />;
    }
  };

  const formatTime = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit", fractionalSecondDigits: 2 });
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-mono p-4 md:p-8 flex flex-col gap-6">
      
      {/* Header / Summary Bar */}
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between border border-border bg-card p-4 rounded-xl shadow-lg" data-testid="dashboard-header">
        <div className="flex items-center gap-3">
          <Activity className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-bold tracking-tight uppercase text-primary-foreground dark:text-primary">
            Biosignal HCI Control
          </h1>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 mt-4 md:mt-0 text-sm">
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
              {biosignalLoading ? (
                <div className="space-y-4">
                  <Skeleton className="h-12 w-full bg-muted" />
                  <Skeleton className="h-12 w-full bg-muted" />
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase text-muted-foreground font-semibold">Status</span>
                    <div className="flex items-center gap-2">
                      {biosignalStatus?.status === 'connected' && (
                        <span className="relative flex h-3 w-3">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-3 w-3 bg-secondary"></span>
                        </span>
                      )}
                      <Badge 
                        variant="outline" 
                        className={
                          biosignalStatus?.status === 'connected' ? 'bg-secondary/10 text-secondary border-secondary/20' :
                          biosignalStatus?.status === 'error' ? 'bg-destructive/10 text-destructive border-destructive/20' :
                          'bg-muted text-muted-foreground border-border'
                        }
                        data-testid="badge-biosignal-status"
                      >
                        {biosignalStatus?.status || "Unknown"}
                      </Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-background rounded-lg border border-border p-4 flex flex-col items-center justify-center gap-1" data-testid="metric-heart-rate">
                      <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">BPM</span>
                      <span className="text-3xl font-bold text-primary">
                        {biosignalStatus?.heartRate ?? "--"}
                      </span>
                    </div>
                    <div className="bg-background rounded-lg border border-border p-4 flex flex-col items-center justify-center gap-1" data-testid="metric-signal">
                      <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Signal</span>
                      <span className="text-3xl font-bold text-primary">
                        {biosignalStatus?.signalStrength ? `${Math.round(biosignalStatus.signalStrength * 100)}%` : "--"}
                      </span>
                    </div>
                  </div>
                  
                  {biosignalStatus?.lastUpdated && (
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground justify-end">
                      <Clock className="h-3 w-3" />
                      <span>Updated: {formatTime(biosignalStatus.lastUpdated)}</span>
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
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              {voiceLoading ? (
                <Skeleton className="h-24 w-full bg-muted" />
              ) : (
                <div className="space-y-6">
                  <div className="flex flex-col items-center justify-center p-6 border border-border rounded-lg bg-background relative overflow-hidden">
                    
                    {/* Breathing background for listening */}
                    {voiceStatus?.status === 'listening' && (
                      <div className="absolute inset-0 bg-primary/5 animate-breathe pointer-events-none"></div>
                    )}
                    
                    <div className={`p-4 rounded-full mb-4 ${voiceStatus?.status === 'listening' ? 'bg-primary/20 text-primary animate-pulse' : 'bg-muted text-muted-foreground'}`}>
                      {voiceStatus?.status === 'listening' ? <Mic className="h-8 w-8" /> : <MicOff className="h-8 w-8" />}
                    </div>
                    
                    <span className="text-lg font-bold uppercase tracking-widest mb-1" data-testid="text-voice-status">
                      {voiceStatus?.status || "Idle"}
                    </span>
                    
                    <p className="text-xs text-muted-foreground text-center" data-testid="text-voice-desc">
                      {voiceStatus?.description || "Awaiting input..."}
                    </p>
                  </div>
                  
                  <div className="flex gap-3">
                    <Button 
                      className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90" 
                      onClick={() => startListening()}
                      disabled={voiceStatus?.status === 'listening'}
                      data-testid="button-voice-start"
                    >
                      Initialize
                    </Button>
                    <Button 
                      variant="outline" 
                      className="flex-1 border-border text-foreground hover:bg-muted" 
                      onClick={() => stopListening()}
                      disabled={voiceStatus?.status === 'idle'}
                      data-testid="button-voice-stop"
                    >
                      Halt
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
            {logsLoading && !logs ? (
              <div className="p-6 space-y-3">
                <Skeleton className="h-10 w-full bg-muted" />
                <Skeleton className="h-10 w-full bg-muted" />
                <Skeleton className="h-10 w-full bg-muted" />
              </div>
            ) : (
              <div className="absolute inset-0 overflow-y-auto p-4 space-y-2">
                {logs?.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
                    No telemetry data available.
                  </div>
                ) : (
                  logs?.map((log, i) => (
                    <div 
                      key={log.id} 
                      className="flex items-start gap-3 p-3 rounded-md border border-border/50 bg-background/50 hover:bg-muted/30 transition-colors animate-in fade-in slide-in-from-bottom-2 duration-300"
                      style={{ animationDelay: `${Math.min(i * 50, 500)}ms`, animationFillMode: 'both' }}
                      data-testid={`row-log-${log.id}`}
                    >
                      <div className="shrink-0 mt-0.5">
                        {getLogIcon(log.level)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <Badge variant="outline" className="text-[9px] h-4 px-1 py-0 uppercase border-border/50">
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
                    </div>
                  ))
                )}
              </div>
            )}
          </CardContent>
        </Card>

      </main>
    </div>
  );
}
