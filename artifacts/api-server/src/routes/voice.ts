import { Router, type IRouter } from "express";
import { GetVoiceStatusResponse } from "@workspace/api-zod";

const router: IRouter = Router();

let voiceState: "idle" | "listening" | "processing" | "error" = "idle";

router.get("/voice/status", async (req, res): Promise<void> => {
  req.log.info("Fetching voice status");
  const response = GetVoiceStatusResponse.parse({
    status: voiceState,
    description:
      voiceState === "idle"
        ? "Voice system is ready and waiting for input."
        : voiceState === "listening"
          ? "Actively listening for biosignal-triggered voice commands."
          : voiceState === "processing"
            ? "Processing voice command..."
            : "Voice system encountered an error.",
    lastUpdated: new Date().toISOString(),
  });
  res.json(response);
});

export default router;
