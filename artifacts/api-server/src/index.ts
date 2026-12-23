import { createServer } from "http";
import app from "./app.js";
import { logger } from "./lib/logger.js";
import { initSocketIO } from "./lib/socketio.js";
import { initLogsFromDB } from "./lib/store.js";
import { stopBiosignalSim } from "./lib/biosignal-sim.js";

const rawPort = process.env["PORT"] ?? "8080";
const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const httpServer = createServer(app);
initSocketIO(httpServer);

// Seed in-memory log store from PostgreSQL when DATABASE_URL is configured (non-blocking)
initLogsFromDB().catch((err) => {
  logger.warn({ err }, "Database log seeding skipped");
});

httpServer.listen(port, () => {
  logger.info({ port }, "Server listening");
});

httpServer.on("error", (err) => {
  logger.error({ err }, "Server error");
  process.exit(1);
});

function shutdown(signal: string): void {
  logger.info({ signal }, "Shutting down gracefully");
  stopBiosignalSim();
  httpServer.close(() => {
    process.exit(0);
  });
  // Force-exit if open sockets stall shutdown
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
