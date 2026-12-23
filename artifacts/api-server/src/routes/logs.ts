import { Router, type IRouter } from "express";
import {
  GetLogsResponse,
  GetLogsSummaryResponse,
  ClearLogsResponse,
} from "@workspace/api-zod";
import {
  getLogs,
  clearLogs as storeClearLogs,
  getLogsSummary,
} from "../lib/store.js";
import { broadcastLogsSnapshot } from "../lib/socketio.js";

const router: IRouter = Router();

router.get("/logs", async (req, res): Promise<void> => {
  req.log.info("Fetching activity logs");
  res.json(GetLogsResponse.parse(getLogs()));
});

router.delete("/logs", async (req, res): Promise<void> => {
  req.log.info("Clearing activity logs");
  const cleared = storeClearLogs();
  broadcastLogsSnapshot();
  res.json(ClearLogsResponse.parse({ cleared }));
});

router.get("/logs/summary", async (req, res): Promise<void> => {
  req.log.info("Fetching logs summary");
  res.json(GetLogsSummaryResponse.parse(getLogsSummary()));
});

export default router;
