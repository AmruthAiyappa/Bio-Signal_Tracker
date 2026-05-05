import { Router, type IRouter } from "express";
import { GetVoiceStatusResponse } from "@workspace/api-zod";
import { getVoiceState } from "../lib/store.js";

const router: IRouter = Router();

const descriptions: Record<string, string> = {
  idle: "Voice system is ready and waiting for input.",
  listening: "Actively listening for biosignal-triggered voice commands.",
  processing: "Processing voice command...",
  error: "Voice system encountered an error.",
};

router.get("/voice/status", async (req, res): Promise<void> => {
  req.log.info("Fetching voice status");
  const status = getVoiceState();
  res.json(
    GetVoiceStatusResponse.parse({
      status,
      description: descriptions[status] ?? `Status: ${status}`,
      lastUpdated: new Date().toISOString(),
    }),
  );
});

export default router;
