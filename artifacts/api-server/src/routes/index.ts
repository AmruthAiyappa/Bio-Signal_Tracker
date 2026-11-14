import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import voiceRouter from "./voice.js";
import biosignalRouter from "./biosignal.js";
import logsRouter from "./logs.js";
import aiRouter from "./ai.js";
import settingsRouter from "./settings.js";
import proxyRouter from "./proxy.js";
import systemRouter from "./system.js";
import youtubeRouter from "./youtube.js";
import spotifyRouter from "./spotify.js";
import searchRouter from "./search.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(voiceRouter);
router.use(biosignalRouter);
router.use(logsRouter);
router.use(aiRouter);
router.use(settingsRouter);
router.use(proxyRouter);
router.use(systemRouter);
router.use(youtubeRouter);
router.use(spotifyRouter);
router.use(searchRouter);

export default router;
