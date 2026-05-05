import { Router, type IRouter } from "express";
import { GetBiosignalStatusResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/biosignal/status", async (req, res): Promise<void> => {
  req.log.info("Fetching biosignal status");

  const heartRate = Math.floor(Math.random() * 30) + 60;
  const signalStrength = Math.round((Math.random() * 0.3 + 0.7) * 100) / 100;

  const response = GetBiosignalStatusResponse.parse({
    status: "connected",
    signalStrength,
    heartRate,
    lastUpdated: new Date().toISOString(),
  });
  res.json(response);
});

export default router;
