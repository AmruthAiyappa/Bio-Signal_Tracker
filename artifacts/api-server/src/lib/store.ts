import { randomUUID } from "crypto";

export type LogLevel = "info" | "warning" | "error" | "success";
export type LogSource = "voice" | "biosignal" | "system" | "command";

export interface LogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  source: LogSource;
  message: string;
  action?: string;
}

export interface Settings {
  voiceEnabled: boolean;
  biosignalSimEnabled: boolean;
  logRetentionCount: number;
}

export type VoiceState = "idle" | "listening" | "processing" | "error";

const MAX_LOGS = 200;

const seedLogs: LogEntry[] = [
  {
    id: "log-seed-1",
    timestamp: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    level: "success",
    source: "biosignal",
    message: "Biosignal stream connected — electrode impedance nominal.",
  },
  {
    id: "log-seed-2",
    timestamp: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
    level: "info",
    source: "system",
    message: "HCI session initialized. Signal sampling at 256 Hz.",
  },
  {
    id: "log-seed-3",
    timestamp: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
    level: "info",
    source: "voice",
    message: "Voice recognition model loaded successfully.",
  },
  {
    id: "log-seed-4",
    timestamp: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    level: "warning",
    source: "biosignal",
    message: "Muscle artifact detected in EMG channel 3 — filtering applied.",
  },
  {
    id: "log-seed-5",
    timestamp: new Date(Date.now() - 60 * 1000).toISOString(),
    level: "success",
    source: "system",
    message: "Adaptive baseline calibration complete.",
  },
];

let logs: LogEntry[] = [...seedLogs];
let voiceState: VoiceState = "idle";

export const settings: Settings = {
  voiceEnabled: true,
  biosignalSimEnabled: true,
  logRetentionCount: 100,
};

export function getLogs(): LogEntry[] {
  return [...logs];
}

export function appendLog(
  level: LogLevel,
  source: LogSource,
  message: string,
  action?: string,
): LogEntry {
  const entry: LogEntry = {
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    level,
    source,
    message,
    ...(action != null ? { action } : {}),
  };
  logs.push(entry);
  if (logs.length > MAX_LOGS) {
    logs = logs.slice(logs.length - MAX_LOGS);
  }
  return entry;
}

export function clearLogs(): number {
  const count = logs.length;
  logs = [];
  return count;
}

export function getLogsSummary() {
  return {
    total: logs.length,
    byLevel: {
      info: logs.filter((l) => l.level === "info").length,
      warning: logs.filter((l) => l.level === "warning").length,
      error: logs.filter((l) => l.level === "error").length,
      success: logs.filter((l) => l.level === "success").length,
    },
    bySource: {
      voice: logs.filter((l) => l.source === "voice").length,
      biosignal: logs.filter((l) => l.source === "biosignal").length,
      system: logs.filter((l) => l.source === "system").length,
      command: logs.filter((l) => l.source === "command").length,
    },
  };
}

export function getVoiceState(): VoiceState {
  return voiceState;
}

export function setVoiceState(state: VoiceState): void {
  voiceState = state;
}
