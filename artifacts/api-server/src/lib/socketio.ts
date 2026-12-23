import { Server as SocketIOServer } from "socket.io";
import type { Server as HttpServer } from "http";
import { logger } from "./logger.js";
import {
  appendLog,
  getLogs,
  getLogsSummary,
  getVoiceState,
  setVoiceState,
} from "./store.js";
import { startBiosignalSim, triggerBiosignalEvent } from "./biosignal-sim.js";

let io: SocketIOServer | null = null;

export function getIO(): SocketIOServer {
  if (!io) throw new Error("Socket.IO not initialized");
  return io;
}

export function initSocketIO(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: { origin: "*", methods: ["GET", "POST"] },
    path: "/api/socket.io",
    pingInterval: 10000,
    pingTimeout: 5000,
    connectTimeout: 10000,
  });

  io.on("connection", (socket) => {
    logger.info({ socketId: socket.id }, "WebSocket client connected");

    // Push current state immediately on connect
    socket.emit("voice:update", {
      status: getVoiceState(),
      description: "Voice system ready.",
      lastUpdated: new Date().toISOString(),
    });
    socket.emit("logs:snapshot", getLogs().slice(-50));
    socket.emit("logs:summary", getLogsSummary());

    // ── Voice state changes ──────────────────────────────────────────────
    socket.on("voice:setStatus", (status: unknown) => {
      const validStates = ["idle", "listening", "processing", "error"] as const;
      if (
        typeof status !== "string" ||
        !validStates.includes(status as (typeof validStates)[number])
      ) {
        return;
      }

      setVoiceState(status as (typeof validStates)[number]);

      const descriptions: Record<string, string> = {
        listening: "Voice recognition activated — awaiting command.",
        idle: "Voice system returned to idle state.",
        processing: "Processing voice command...",
        error: "Voice system encountered an error.",
      };

      const desc = descriptions[status] ?? `Voice state: ${status}.`;
      const entry = appendLog("info", "voice", desc);

      io!.emit("voice:update", {
        status,
        description: desc,
        lastUpdated: new Date().toISOString(),
      });
      io!.emit("logs:append", entry);
      io!.emit("logs:summary", getLogsSummary());
    });

    // ── Manual biosignal trigger (for demo / hardware-free testing) ─────
    socket.on("biosignal:trigger", (event: unknown) => {
      if (event !== "emg_spike" && event !== "eye_blink") return;
      triggerBiosignalEvent(io!, event);
    });

    // ── Command execution ────────────────────────────────────────────────
    socket.on("command:execute", (data: unknown) => {
      if (!data || typeof data !== "object") return;
      const { command, action, target } = data as {
        command?: unknown;
        action?: unknown;
        target?: unknown;
      };
      if (typeof command !== "string" || typeof action !== "string") return;
      const safeTarget = typeof target === "string" ? target : "";

      const entry = appendLog(
        "success",
        "command",
        `Command executed: "${command}" → ${action}(${safeTarget})`,
        action,
      );
      io!.emit("logs:append", entry);
      io!.emit("logs:summary", getLogsSummary());
    });

    socket.on("disconnect", (reason) => {
      logger.info({ socketId: socket.id, reason }, "WebSocket client disconnected");
    });
  });

  startBiosignalSim(io);

  return io;
}

/**
 * Broadcast a new log entry + updated summary to all clients.
 * Called from REST route handlers (e.g. AI endpoint).
 */
export function broadcastLogAppend(entry: object): void {
  if (!io) return;
  io.emit("logs:append", entry);
  io.emit("logs:summary", getLogsSummary());
}

/**
 * Broadcast a full logs snapshot (e.g. after clear or retention update).
 */
export function broadcastLogsSnapshot(): void {
  if (!io) return;
  io.emit("logs:snapshot", getLogs().slice(-50));
  io.emit("logs:summary", getLogsSummary());
}
