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

const MIN_RETENTION = 10;
const MAX_RETENTION = 500;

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
    message: "Voice recognition engine ready.",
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

function enforceRetention(): void {
  const limit = Math.max(MIN_RETENTION, Math.min(MAX_RETENTION, settings.logRetentionCount));
  if (logs.length > limit) {
    logs = logs.slice(logs.length - limit);
  }
}

export function setLogRetentionCount(count: number): number {
  const clamped = Math.max(MIN_RETENTION, Math.min(MAX_RETENTION, Math.round(count)));
  settings.logRetentionCount = clamped;
  enforceRetention();
  return clamped;
}

/** Load last retention-count entries from the DB into memory on startup. */
export async function initLogsFromDB(): Promise<void> {
  if (logsSeeded || !db) return;
  logsSeeded = true;
  try {
    const limit = Math.max(MIN_RETENTION, Math.min(MAX_RETENTION, settings.logRetentionCount));
    const rows = await db
      .select()
      .from(activityLogsTable)
      .orderBy(desc(activityLogsTable.createdAt))
      .limit(limit);
    if (rows.length === 0) return;
    logs = rows.reverse().map((r) => ({
      id: String(r.id),
      timestamp: r.createdAt.toISOString(),
      level: (r.level as LogLevel) ?? "info",
      source: (r.source as LogSource) ?? "system",
      message: r.message,
      ...(r.action != null ? { action: r.action } : {}),
    }));
  } catch {
    // Non-fatal — keep in-memory seed logs
  }
}

/** Persist a log entry to PostgreSQL when configured (fire-and-forget). */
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
  enforceRetention();
  persistLog(entry);
  return entry;
}

export function clearLogs(): number {
  const count = logs.length;
  logs = [];
  if (db) {
    db.delete(activityLogsTable).catch(() => null);
  }
  return count;
}

export function getLogsSummary() {
  const byLevel = { info: 0, warning: 0, error: 0, success: 0 };
  const bySource = { voice: 0, biosignal: 0, system: 0, command: 0 };

  for (const log of logs) {
    byLevel[log.level]++;
    bySource[log.source]++;
  }

  return {
    total: logs.length,
    byLevel,
    bySource,
  };
}

export function getVoiceState(): VoiceState {
  return voiceState;
}

export function setVoiceState(state: VoiceState): void {
  voiceState = state;
}
