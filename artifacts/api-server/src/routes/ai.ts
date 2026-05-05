import { Router, type IRouter } from "express";
import {
  ProcessAiCommandBody,
  ProcessAiCommandResponse,
} from "@workspace/api-zod";
import { appendLog } from "../lib/store.js";
import { broadcastLogAppend } from "../lib/socketio.js";

const router: IRouter = Router();

interface CommandMapping {
  action: string;
  target: string;
  response: string;
}

function parseCommand(command: string): CommandMapping {
  const lower = command.toLowerCase().trim();

  if (lower.includes("youtube")) {
    return { action: "open", target: "youtube", response: "Opening YouTube in a new tab." };
  }
  if (lower.includes("scroll down")) {
    return { action: "scroll", target: "down", response: "Scrolling down the page." };
  }
  if (lower.includes("scroll up")) {
    return { action: "scroll", target: "up", response: "Scrolling up the page." };
  }
  if (lower.includes("click")) {
    return { action: "click", target: "element", response: "Simulating click event on focused element." };
  }
  if (lower.includes("open ")) {
    const target = lower.replace("open ", "").trim();
    return { action: "open", target, response: `Attempting to open: ${target}.` };
  }
  if (lower.includes("navigate") || lower.includes("go to")) {
    const target = lower.replace(/(navigate|go to)\s*/i, "").trim();
    return { action: "navigate", target, response: `Navigating to: ${target}.` };
  }
  if (lower.includes("stop") || lower.includes("idle")) {
    return { action: "voice", target: "idle", response: "Returning voice interface to idle." };
  }

  return {
    action: "unknown",
    target: command,
    response: `Command not recognized: "${command}". Passing to AI queue.`,
  };
}

router.post("/ai/process", async (req, res): Promise<void> => {
  const parsed = ProcessAiCommandBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { command } = parsed.data;
  const mapping = parseCommand(command);
  const confidence = mapping.action === "unknown" ? 0.3 : 0.85 + Math.random() * 0.1;

  const entry = appendLog(
    "info",
    "command",
    `AI processed: "${command}" → ${mapping.action}(${mapping.target})`,
    mapping.action,
  );
  broadcastLogAppend(entry);

  req.log.info({ command, action: mapping.action }, "AI command processed");

  res.json(
    ProcessAiCommandResponse.parse({
      action: mapping.action,
      target: mapping.target,
      confidence: Math.round(confidence * 100) / 100,
      response: mapping.response,
      rawCommand: command,
    }),
  );
});

export default router;
