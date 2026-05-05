import { Router, type IRouter } from "express";
import healthRouter from "./health";
import voiceRouter from "./voice";
import biosignalRouter from "./biosignal";
import logsRouter from "./logs";

const router: IRouter = Router();

router.use(healthRouter);
router.use(voiceRouter);
router.use(biosignalRouter);
router.use(logsRouter);

export default router;
