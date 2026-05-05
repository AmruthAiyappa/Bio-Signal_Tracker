import type { Server as SocketIOServer } from "socket.io";
import { appendLog, settings } from "./store.js";
import { logger } from "./logger.js";

export interface BiosignalFrame {
  status: "connected" | "waiting" | "disconnected" | "error";
  signalStrength: number;
  heartRate: number;
  emgSpike: boolean;
  eyeBlink: boolean;
  lastUpdated: string;
}

let heartRate = 72;
let signalStrength = 0.95;
let tickCount = 0;

function nextFrame(): BiosignalFrame {
  // Drift heart rate slowly
  heartRate += (Math.random() - 0.5) * 2;
  heartRate = Math.max(55, Math.min(110, Math.round(heartRate)));

  // Drift signal strength
  signalStrength += (Math.random() - 0.5) * 0.04;
  signalStrength = Math.max(0.6, Math.min(1.0, signalStrength));

  // Random spike ~8% of frames
  const emgSpike = Math.random() < 0.08;

  // Eye blink ~5% of frames
  const eyeBlink = Math.random() < 0.05;

  tickCount++;

  if (emgSpike && tickCount % 4 === 0) {
    appendLog("warning", "biosignal", "EMG spike detected — transient artifact filtered.");
  }

  if (eyeBlink && tickCount % 6 === 0) {
    appendLog("info", "biosignal", `Eye blink event detected. HR: ${heartRate} BPM.`);
  }

  if (signalStrength < 0.7 && tickCount % 10 === 0) {
    appendLog("warning", "biosignal", `Signal degradation detected — strength at ${Math.round(signalStrength * 100)}%.`);
  }

  return {
    status: "connected",
    signalStrength: Math.round(signalStrength * 100) / 100,
    heartRate,
    emgSpike,
    eyeBlink,
    lastUpdated: new Date().toISOString(),
  };
}

let intervalHandle: ReturnType<typeof setInterval> | null = null;

export function startBiosignalSim(io: SocketIOServer): void {
  if (intervalHandle) return;

  intervalHandle = setInterval(() => {
    if (!settings.biosignalSimEnabled) {
      io.emit("biosignal:update", {
        status: "waiting",
        signalStrength: 0,
        heartRate: 0,
        emgSpike: false,
        eyeBlink: false,
        lastUpdated: new Date().toISOString(),
      } satisfies BiosignalFrame);
      return;
    }

    const frame = nextFrame();
    io.emit("biosignal:update", frame);
  }, 1000);

  logger.info("Biosignal simulation started");
}

export function stopBiosignalSim(): void {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
    logger.info("Biosignal simulation stopped");
  }
}

export function getCurrentFrame(): BiosignalFrame {
  return {
    status: settings.biosignalSimEnabled ? "connected" : "waiting",
    signalStrength: Math.round(signalStrength * 100) / 100,
    heartRate,
    emgSpike: false,
    eyeBlink: false,
    lastUpdated: new Date().toISOString(),
  };
}
