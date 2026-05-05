import { Router, type IRouter } from "express";
import { GetLogsResponse, GetLogsSummaryResponse } from "@workspace/api-zod";

const router: IRouter = Router();

const seedLogs = [
  {
    id: "log-1",
    timestamp: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    level: "success" as const,
    source: "biosignal" as const,
    message: "Biosignal stream connected — electrode impedance nominal.",
  },
  {
    id: "log-2",
    timestamp: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
    level: "info" as const,
    source: "system" as const,
    message: "HCI session initialized. Signal sampling at 256 Hz.",
  },
  {
    id: "log-3",
    timestamp: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
    level: "info" as const,
    source: "voice" as const,
    message: "Voice recognition model loaded successfully.",
  },
  {
    id: "log-4",
    timestamp: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    level: "warning" as const,
    source: "biosignal" as const,
    message: "Muscle artifact detected in EMG channel 3 — filtering applied.",
  },
  {
    id: "log-5",
    timestamp: new Date(Date.now() - 1 * 60 * 1000).toISOString(),
    level: "info" as const,
    source: "voice" as const,
    message: "Idle state — awaiting biosignal-triggered activation.",
  },
  {
    id: "log-6",
    timestamp: new Date(Date.now() - 30 * 1000).toISOString(),
    level: "success" as const,
    source: "system" as const,
    message: "Adaptive baseline calibration complete.",
  },
  {
    id: "log-7",
    timestamp: new Date(Date.now() - 10 * 1000).toISOString(),
    level: "info" as const,
    source: "biosignal" as const,
    message: "Heart rate: 72 BPM — within normal range.",
  },
];

router.get("/logs", async (req, res): Promise<void> => {
  req.log.info("Fetching activity logs");
  const response = GetLogsResponse.parse(seedLogs);
  res.json(response);
});

router.get("/logs/summary", async (req, res): Promise<void> => {
  req.log.info("Fetching logs summary");

  const byLevel = {
    info: seedLogs.filter((l) => l.level === "info").length,
    warning: seedLogs.filter((l) => l.level === "warning").length,
    error: seedLogs.filter((l) => l.level === "error").length,
    success: seedLogs.filter((l) => l.level === "success").length,
  };

  const bySource = {
    voice: seedLogs.filter((l) => l.source === "voice").length,
    biosignal: seedLogs.filter((l) => l.source === "biosignal").length,
    system: seedLogs.filter((l) => l.source === "system").length,
  };

  const response = GetLogsSummaryResponse.parse({
    total: seedLogs.length,
    byLevel,
    bySource,
  });
  res.json(response);
});

export default router;
