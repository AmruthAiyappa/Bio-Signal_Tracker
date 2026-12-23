import { Router, type IRouter } from "express";
import {
  ProcessAiCommandBody,
  ProcessAiCommandResponse,
} from "@workspace/api-zod";
import {
  parseCommand,
  isSafeHttpUrl,
  type CommandResult,
} from "@workspace/command-engine";
import { appendLog } from "../lib/store.js";
import { broadcastLogAppend } from "../lib/socketio.js";
import { executeSystemAction, isLocalControlEnabled } from "../lib/system-control.js";
import { openai } from "@workspace/integrations-openai-ai-server";

const router: IRouter = Router();

const ALLOWED_ACTIONS = new Set([
  "navigate",
  "tab",
  "scroll",
  "selectAll",
  "copy",
  "paste",
  "click",
  "zoom",
  "fullscreen",
  "media",
  "open",
  "info",
  "dashboard",
  "system",
  "voice",
  "unknown",
]);

const OPENAI_SYSTEM_PROMPT = `You are a precise voice command parser for a biosignal-driven Human-Computer Interface system.
Parse the user's spoken command and return ONLY a valid JSON object — no markdown, no explanation, no code fences.

Required JSON fields:
- "action": one of "navigate"|"tab"|"scroll"|"selectAll"|"copy"|"paste"|"click"|"zoom"|"fullscreen"|"media"|"open"|"info"|"dashboard"|"system"|"voice"|"unknown"
- "target": the specific target (examples below)
- "response": a short natural-language confirmation sentence

Action/target pairs:
- navigate: "back" | "forward" | "refresh"
- tab: "new" | "close"
- scroll: "up" | "down" | "top" | "bottom"
- zoom: "in" | "out" | "reset"
- fullscreen: "toggle"
- media: "play" | "pause" | "mute" | "unmute" | "volume_up" | "volume_down" | "next_track" | "prev_track" | "stop_media"
- open: full https:// URL (e.g. "https://netflix.com", "https://google.com/search?q=cats")
- system: "app:<notepad|calculator|paint|explorer|task manager|settings|terminal|powershell|cmd|vscode|chrome|edge|spotify|discord|word|excel|powerpoint|snip>" | "folder:<downloads|documents|desktop|pictures|videos|music|home>" | "brightness_up" | "brightness_down" | "brightness:<10-100>" | "type:<text>" | "key:<enter|escape|space|backspace|delete|tab|copy|paste|cut|select_all|undo|redo|save|find|switch_window|close_window|minimize_window|maximize_window|show_desktop>" | "screenshot" | "lock" | "sleep" | "shutdown" | "restart" | "cancel_shutdown" | "battery" | "cpu" | "ram" | "disk"
- info: topic string; put the answer in "response"
- dashboard: "clear_logs" | "show_settings" | "toggle_sim" | "toggle_voice"
- voice: "idle" (stop listening / go idle)
- unknown: raw command text

Return ONLY the JSON object.`;

async function llmFallback(raw: string): Promise<CommandResult> {
  if (!openai) {
    return {
      action: "unknown",
      target: raw,
      label: "Unknown Command",
      response: `Command not recognized: "${raw}". (Set OPENAI_API_KEY to enable LLM fallback.)`,
      confidence: 0.2,
    };
  }

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-5-mini",
      max_completion_tokens: 256,
      messages: [
        { role: "system", content: OPENAI_SYSTEM_PROMPT },
        { role: "user", content: raw },
      ],
    });
    const text = completion.choices[0]?.message?.content?.trim() ?? "";
    const clean = text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
    const parsed = JSON.parse(clean) as {
      action?: unknown;
      target?: unknown;
      response?: unknown;
    };

    const action = typeof parsed.action === "string" ? parsed.action : "unknown";
    const target = typeof parsed.target === "string" ? parsed.target : raw;
    const response =
      typeof parsed.response === "string"
        ? parsed.response
        : `Command processed: "${raw}".`;

    if (!ALLOWED_ACTIONS.has(action)) {
      return {
        action: "unknown",
        target: raw,
        label: "Unknown Command",
        response: `Could not safely map command: "${raw}".`,
        confidence: 0.2,
      };
    }

    if (action === "open" && !isSafeHttpUrl(target)) {
      return {
        action: "unknown",
        target: raw,
        label: "Unsafe URL Blocked",
        response: `Blocked unsafe or invalid URL returned for: "${raw}".`,
        confidence: 0.2,
      };
    }

    return {
      action,
      target,
      label: `AI: ${action}`,
      response,
      confidence: action === "unknown" ? 0.25 : 0.78,
    };
  } catch {
    return {
      action: "unknown",
      target: raw,
      label: "Unknown Command",
      response: `Could not understand: "${raw}".`,
      confidence: 0.2,
    };
  }
}

router.post("/ai/process", async (req, res): Promise<void> => {
  const parsed = ProcessAiCommandBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { command, context } = parsed.data;
  const lastSite =
    context && context !== "dashboard" ? context.toLowerCase() : null;

  let mapping = parseCommand(command, { lastSite });
  let source = "rule";

  if (mapping.action === "unknown") {
    req.log.info({ command }, "Rule match failed — trying LLM fallback");
    mapping = await llmFallback(command);
    source = openai ? "llm" : "rule";
  }

  // Execute real OS-level laptop commands locally when enabled
  let finalResponse = mapping.response;
  let logLevel: "success" | "warning" = mapping.action === "unknown" ? "warning" : "success";
  const shouldExecuteLocally =
    isLocalControlEnabled() &&
    (mapping.action === "system" ||
      (mapping.action === "media" &&
        (mapping.target.startsWith("volume:") ||
          ["volume_get", "volume_up", "volume_down", "mute", "unmute", "play", "pause", "next_track", "prev_track", "stop_media"].includes(mapping.target))));

  if (shouldExecuteLocally) {
    const sysResult = await executeSystemAction(mapping.action, mapping.target);
    finalResponse = sysResult.message;
    logLevel = sysResult.ok ? "success" : "warning";
  }

  const entry = appendLog(
    logLevel,
    "command",
    `CMD [${source}] "${command}" → ${mapping.action}(${mapping.target}) — ${finalResponse}`,
    mapping.action,
  );
  broadcastLogAppend(entry);

  req.log.info(
    {
      command,
      source,
      action: mapping.action,
      target: mapping.target,
      confidence: mapping.confidence,
    },
    "Command processed",
  );

  res.json(
    ProcessAiCommandResponse.parse({
      action: mapping.action,
      target: mapping.target,
      confidence: Math.round(mapping.confidence * 100) / 100,
      response: finalResponse,
      rawCommand: command,
    }),
  );
});

export default router;
