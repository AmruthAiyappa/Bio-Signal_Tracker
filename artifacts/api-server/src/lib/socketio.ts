import { Server as SocketIOServer } from "socket.io";
import type { Server as HttpServer } from "http";
import { logger } from "./logger.js";
import {
  appendLog,
  getLogs,
  getVoiceState,
  setVoiceState,
} from "./store.js";
import { startBiosignalSim } from "./biosignal-sim.js";

let io: SocketIOServer | null = null;

export function getIO(): SocketIOServer {
  if (!io) throw new Error("Socket.IO not initialized");
  return io;
}

export function initSocketIO(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: { origin: "*", methods: ["GET", "POST"] },
    path: "/api/socket.io",
  });

  io.on("connection", (socket) => {
    logger.info({ socketId: socket.id }, "WebSocket client connected");

    socket.emit("voice:update", {
      status: getVoiceState(),
      description: "Voice system ready.",
      lastUpdated: new Date().toISOString(),
    });

    socket.emit("logs:snapshot", getLogs().slice(-50));

    socket.on("voice:setStatus", (status: string) => {
      const validStates = ["idle", "listening", "processing", "error"] as const;
      if (!validStates.includes(status as (typeof validStates)[number])) return;

      setVoiceState(status as (typeof validStates)[number]);

      const descriptions: Record<string, string> = {
        listening: "Voice recognition activated — awaiting command.",
        idle: "Voice system returned to idle state.",
        processing: "Processing voice command...",
        error: "Voice system encountered an error.",
      };

      const desc = descriptions[status] ?? `Voice state: ${status}.`;
      appendLog("info", "voice", desc);

      io!.emit("voice:update", {
        status,
        description: desc,
        lastUpdated: new Date().toISOString(),
      });
      io!.emit("logs:append", getLogs().slice(-1)[0]);
    });

    socket.on(
      "command:execute",
      (data: { command: string; action: string; target: string }) => {
        const entry = appendLog(
          "success",
          "command",
          `Command executed: "${data.command}" → ${data.action}(${data.target})`,
          data.action,
        );
        io!.emit("logs:append", entry);
      },
    );

    socket.on("disconnect", () => {
      logger.info({ socketId: socket.id }, "WebSocket client disconnected");
    });
  });

  startBiosignalSim(io);

  return io;
}

export function broadcastLogAppend(entry: object): void {
  if (io) io.emit("logs:append", entry);
}
