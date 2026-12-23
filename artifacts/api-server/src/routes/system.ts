import { Router, type IRouter } from "express";
import {
  executeSystemAction,
  isLocalControlEnabled,
  SYSTEM_APPS,
  SYSTEM_FOLDERS,
} from "../lib/system-control.js";
import { appendLog } from "../lib/store.js";
import { broadcastLogAppend } from "../lib/socketio.js";

const router: IRouter = Router();

router.get("/system/capabilities", (_req, res) => {
  res.json({
    enabled: isLocalControlEnabled(),
    platform: process.platform,
    apps: SYSTEM_APPS,
    folders: SYSTEM_FOLDERS,
  });
});

router.post("/system/execute", async (req, res): Promise<void> => {
  const body = req.body as { action?: unknown; target?: unknown };
  if (typeof body?.action !== "string" || typeof body?.target !== "string") {
    res.status(400).json({ error: "Both action and target strings are required." });
    return;
  }

  const result = await executeSystemAction(body.action, body.target);
  const entry = appendLog(
    result.ok ? "success" : "warning",
    "command",
    `SYS ${body.action}(${body.target}) → ${result.message}`,
    body.action,
  );
  broadcastLogAppend(entry);

  res.status(result.ok ? 200 : 400).json(result);
});

export default router;
