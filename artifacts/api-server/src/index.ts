import { createServer } from "http";
import app from "./app.js";
import { logger } from "./lib/logger.js";
import { initSocketIO } from "./lib/socketio.js";

process.env.NODE_ENV = process.env.NODE_ENV || "development";

const rawPort = process.env["PORT"];
let port = 5000;

if (rawPort) {
  const parsed = Number(rawPort);
  if (!Number.isNaN(parsed) && parsed > 0) {
    port = parsed;
  } else {
    logger.warn(`Invalid PORT value "${rawPort}". Falling back to default port 5000.`);
  }
} else {
  logger.info("PORT environment variable not provided. Using default port 5000.");
}

const httpServer = createServer(app);
initSocketIO(httpServer);

// Seed in-memory log store from the database (non-blocking)
import("./lib/store.js").then(({ initLogsFromDB }) => {
  initLogsFromDB().catch(() => null);
}).catch(() => null);

httpServer.listen(port, () => {
  logger.info({ port }, "Server listening");
});

httpServer.on("error", (err) => {
  logger.error({ err }, "Server error");
  process.exit(1);
});
