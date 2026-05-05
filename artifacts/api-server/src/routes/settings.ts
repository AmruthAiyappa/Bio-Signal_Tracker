import { Router, type IRouter } from "express";
import {
  GetSettingsResponse,
  UpdateSettingsResponse,
} from "@workspace/api-zod";
import { settings } from "../lib/store.js";

const router: IRouter = Router();

router.get("/settings", async (req, res): Promise<void> => {
  req.log.info("Fetching settings");
  res.json(GetSettingsResponse.parse(settings));
});

router.patch("/settings", async (req, res): Promise<void> => {
  req.log.info("Updating settings");

  const body = req.body as Record<string, unknown>;

  if (typeof body.voiceEnabled === "boolean") {
    settings.voiceEnabled = body.voiceEnabled;
  }
  if (typeof body.biosignalSimEnabled === "boolean") {
    settings.biosignalSimEnabled = body.biosignalSimEnabled;
  }
  if (typeof body.logRetentionCount === "number") {
    settings.logRetentionCount = Math.max(10, Math.min(500, body.logRetentionCount));
  }

  res.json(UpdateSettingsResponse.parse(settings));
});

export default router;
