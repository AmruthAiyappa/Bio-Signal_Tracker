import { Router, type IRouter } from "express";
import {
  GetSettingsResponse,
  UpdateSettingsBody,
  UpdateSettingsResponse,
} from "@workspace/api-zod";
import { settings, setLogRetentionCount } from "../lib/store.js";
import { broadcastLogsSnapshot } from "../lib/socketio.js";

const router: IRouter = Router();

router.get("/settings", async (req, res): Promise<void> => {
  req.log.info("Fetching settings");
  res.json(GetSettingsResponse.parse(settings));
});

router.patch("/settings", async (req, res): Promise<void> => {
  const parsed = UpdateSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  req.log.info("Updating settings");
  const { voiceEnabled, biosignalSimEnabled, logRetentionCount } = parsed.data;

  if (voiceEnabled !== undefined) {
    settings.voiceEnabled = voiceEnabled;
  }
  if (biosignalSimEnabled !== undefined) {
    settings.biosignalSimEnabled = biosignalSimEnabled;
  }
  if (logRetentionCount !== undefined) {
    setLogRetentionCount(logRetentionCount);
    broadcastLogsSnapshot();
  }

  res.json(UpdateSettingsResponse.parse(settings));
});

export default router;
