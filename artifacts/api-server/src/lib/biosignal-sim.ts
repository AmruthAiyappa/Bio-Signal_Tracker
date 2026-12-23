import type { Server as SocketIOServer } from "socket.io";
import { appendLog, getLogsSummary, settings } from "./store.js";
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

function emitLog(
  io: SocketIOServer,
  level: "info" | "warning" | "error" | "success",
  message: string,
): void {
  const entry = appendLog(level, "biosignal", message);
  io.emit("logs:append", entry);
  io.emit("logs:summary", getLogsSummary());
}

function nextFrame(io: SocketIOServer): BiosignalFrame {
  // Drift heart rate slowly within realistic resting bounds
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
    emitLog(io, "warning", "EMG spike detected — transient artifact filtered.");
  }

  if (eyeBlink && tickCount % 6 === 0) {
    emitLog(io, "info", `Eye blink event detected. HR: ${heartRate} BPM.`);
  }

  if (signalStrength < 0.7 && tickCount % 10 === 0) {
    emitLog(
      io,
      "warning",
      `Signal degradation detected — strength at ${Math.round(signalStrength * 100)}%.`,
    );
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

export function triggerBiosignalEvent(
  io: SocketIOServer,
  event: "emg_spike" | "eye_blink",
): BiosignalFrame {
  const frame: BiosignalFrame = {
    status: settings.biosignalSimEnabled ? "connected" : "waiting",
    signalStrength: Math.round(signalStrength * 100) / 100,
    heartRate,
    emgSpike: event === "emg_spike",
    eyeBlink: event === "eye_blink",
    lastUpdated: new Date().toISOString(),
  };

  if (event === "emg_spike") {
    emitLog(io, "success", "Manual EMG spike triggered → HCI action pulse.");
  } else {
    emitLog(io, "success", "Manual eye blink triggered → HCI select/confirm pulse.");
  }

  io.emit("biosignal:update", frame);
  return frame;
}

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

    const frame = nextFrame(io);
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
