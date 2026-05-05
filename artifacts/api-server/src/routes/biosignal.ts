import { Router, type IRouter } from "express";
import { GetBiosignalStatusResponse } from "@workspace/api-zod";
import { getCurrentFrame } from "../lib/biosignal-sim.js";

const router: IRouter = Router();

router.get("/biosignal/status", async (req, res): Promise<void> => {
  req.log.info("Fetching biosignal status");
  res.json(GetBiosignalStatusResponse.parse(getCurrentFrame()));
});

export default router;
