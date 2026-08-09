import { randomUUID } from "crypto";
import { db, activityLogsTable } from "@workspace/db";
import { desc } from "drizzle-orm";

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
let logsSeeded = false;
let voiceState: VoiceState = "idle";

export const settings: Settings = {
  voiceEnabled: true,
  biosignalSimEnabled: true,
  logRetentionCount: 100,
};

/** Load last MAX_LOGS entries from the DB into the in-memory array on startup. */
export async function initLogsFromDB(): Promise<void> {
  if (logsSeeded) return;
  logsSeeded = true;
  if (!db) return;
  try {
    const rows = await db
      .select()
      .from(activityLogsTable)
      .orderBy(desc(activityLogsTable.createdAt))
      .limit(MAX_LOGS);
    if (rows.length === 0) return;
    const dbLogs: LogEntry[] = rows.reverse().map((r: any) => ({
      id: String(r.id),
      timestamp: r.createdAt.toISOString(),
      level: (r.level as LogLevel) ?? "info",
      source: (r.source as LogSource) ?? "system",
      message: r.message,
      ...(r.action != null ? { action: r.action } : {}),
    }));
    logs = dbLogs;
  } catch (err) {
    // Non-fatal — fall back to seed logs
  }
}

/** Persist a log entry to the DB (fire-and-forget). */
function persistLog(entry: LogEntry): void {
  if (!db) return;
  db.insert(activityLogsTable)
    .values({
      level: entry.level,
      source: entry.source,
      message: entry.message,
      ...(entry.action != null ? { action: entry.action } : {}),
    })
    .catch(() => {
      // Non-fatal
    });
}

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
  // Persist to DB asynchronously
  persistLog(entry);
  return entry;
}

export function clearLogs(): number {
  const count = logs.length;
  logs = [...seedLogs];
  // Clear DB too (fire-and-forget)
  if (db) {
    db.delete(activityLogsTable).catch(() => null);
  }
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
