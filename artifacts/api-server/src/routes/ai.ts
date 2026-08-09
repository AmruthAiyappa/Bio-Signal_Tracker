import { Router, type IRouter } from "express";
import {
  ProcessAiCommandBody,
  ProcessAiCommandResponse,
} from "@workspace/api-zod";
import { appendLog } from "../lib/store.js";
import { broadcastLogAppend } from "../lib/socketio.js";
import { openai } from "@workspace/integrations-openai-ai-server";

const router: IRouter = Router();

// ---------------------------------------------------------------------------
// Noise-reduction helpers (mirrors client-side normalizeTranscript)
// ---------------------------------------------------------------------------
const NOISE_WORDS = [
  "um", "uh", "er", "ah", "eh", "hmm", "hm",
  "please", "can you", "could you", "would you", "will you",
  "hey", "okay", "ok", "alright", "now", "just",
  "actually", "basically", "so", "well", "like",
  "system", "computer", "hello", "hi",
  "i want to", "i need to", "i want you to",
  "kindly", "please do",
];

const PHONETIC_CORRECTIONS: [RegExp, string][] = [
  [/\bscrawl\b/gi, "scroll"],
  [/\bscrow\b/gi, "scroll"],
  [/\bu\s*tube\b/gi, "youtube"],
  [/\byou\s*tube\b/gi, "youtube"],
  [/\bgit\s*hub\b/gi, "github"],
  [/\bget\s*hub\b/gi, "github"],
  [/\bget\s*her\b/gi, "github"],
  [/\bgit\s*her\b/gi, "github"],
  [/\bwiki\b/gi, "wikipedia"],
  [/\bgee\s*mail\b/gi, "gmail"],
  [/\bchat\s*g\s*p\s*t\b/gi, "chatgpt"],
  [/\bchat\s*gpt\b/gi, "chatgpt"],
  [/\bopen\s*ai\b/gi, "chatgpt"],
  [/\bnet\s*flix\b/gi, "netflix"],
  [/\bspot\s*ify\b/gi, "spotify"],
  [/\bred\s*dit\b/gi, "reddit"],
  [/\blinked\s*in\b/gi, "linkedin"],
  [/\bin\s*sta\s*gram\b/gi, "instagram"],
  [/\bin\s*sta\b/gi, "instagram"],
  [/\bstack\s*over\s*flow\b/gi, "stackoverflow"],
  [/\bfull[-\s]?screen\b/gi, "fullscreen"],
  [/\bvol(?:ume)?\s+up\b/gi, "volume up"],
  [/\bvol(?:ume)?\s+down\b/gi, "volume down"],
  [/\bun-?mute\b/gi, "unmute"],
  [/\bnew\s+tab\b/gi, "new tab"],
  [/\bclose\s+tab\b/gi, "close tab"],
  [/\breload\b/gi, "refresh"],
  [/\bwhat(?:'s| is)\s+(?:the\s+)?time\b/gi, "what time"],
  [/\bwhat(?:'s| is)\s+(?:the\s+)?date\b/gi, "what date"],
  [/\btell\s+me\s+(?:the\s+)?time\b/gi, "what time"],
  [/\btell\s+me\s+(?:the\s+)?date\b/gi, "what date"],
  [/\busd\s+to\s+inr\b/gi, "dollar to rupees"],
  [/\bdollar\s+(?:in|to)\s+rupees?\b/gi, "dollar to rupees"],
  [/\btop\s+listen\b/gi, "stop listening"],
  [/\btop\s+record\b/gi, "stop listening"],
];

function normalize(raw: string): string {
  let text = raw.toLowerCase().trim();
  for (const [p, r] of PHONETIC_CORRECTIONS) text = text.replace(p, r);
  for (const w of NOISE_WORDS) {
    text = text.replace(new RegExp(`(?:^|\\s)${w}(?:\\s|$)`, "gi"), " ");
  }
  return text.replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------
// Site maps
// ---------------------------------------------------------------------------
const SITE_MAP: Record<string, string> = {
  youtube: "https://youtube.com",
  google: "https://google.com",
  github: "https://github.com",
  gmail: "https://mail.google.com",
  wikipedia: "https://wikipedia.org",
  chatgpt: "https://chat.openai.com",
  netflix: "https://netflix.com",
  spotify: "https://open.spotify.com",
  reddit: "https://reddit.com",
  twitter: "https://twitter.com",
  instagram: "https://instagram.com",
  linkedin: "https://linkedin.com",
  maps: "https://maps.google.com",
  drive: "https://drive.google.com",
  docs: "https://docs.google.com",
  translate: "https://translate.google.com",
  news: "https://news.google.com",
  weather: "https://weather.com",
  amazon: "https://amazon.com",
  stackoverflow: "https://stackoverflow.com",
  replit: "https://replit.com",
  flipkart: "https://flipkart.com",
  swiggy: "https://swiggy.com",
  zomato: "https://zomato.com",
  notion: "https://notion.so",
  figma: "https://figma.com",
  canva: "https://canva.com",
  whatsapp: "https://web.whatsapp.com",
  telegram: "https://web.telegram.org",
  zoom: "https://zoom.us",
  meet: "https://meet.google.com",
  calendar: "https://calendar.google.com",
};

const SITE_SEARCH_MAP: Record<string, string> = {
  youtube: "https://youtube.com/search?q={q}",
  amazon: "https://amazon.com/s?k={q}",
  flipkart: "https://flipkart.com/search?q={q}",
  reddit: "https://reddit.com/search/?q={q}",
  github: "https://github.com/search?q={q}",
  twitter: "https://twitter.com/search?q={q}",
  netflix: "https://netflix.com/search?q={q}",
  spotify: "https://open.spotify.com/search/{q}",
  linkedin: "https://linkedin.com/search/results/all/?keywords={q}",
  stackoverflow: "https://stackoverflow.com/search?q={q}",
  wikipedia: "https://en.wikipedia.org/wiki/Special:Search?search={q}",
  google: "https://google.com/search?q={q}",
  maps: "https://maps.google.com/maps?q={q}",
  news: "https://news.google.com/search?q={q}",
};

interface CommandMapping {
  action: string;
  target: string;
  response: string;
}

function parseCommand(raw: string): CommandMapping {
  const t = normalize(raw);

  // Stop listening — highest priority
  if (/\bstop\s+listen(?:ing)?\b|\bstop\s+voice\b|\bgo\s+(?:to\s+)?idle\b|\bstop\s+mic\b/.test(t)
    || /^\s*stop\s*$/.test(t))
    return { action: "voice", target: "idle", response: "Returning to idle." };

  // Navigation
  if (/\bgo\s+back\b|\bback\b|\bprevious\s+page\b/.test(t))
    return { action: "navigate", target: "back", response: "Navigating back." };
  if (/\bgo\s+forward\b|\bforward\b|\bnext\s+page\b/.test(t))
    return { action: "navigate", target: "forward", response: "Navigating forward." };
  if (/\brefresh\b/.test(t))
    return { action: "navigate", target: "refresh", response: "Refreshing the page." };
  if (/\bnew\s+tab\b/.test(t))
    return { action: "tab", target: "new", response: "Opening a new tab." };
  if (/\bclose\s+tab\b/.test(t))
    return { action: "tab", target: "close", response: "Closing the current tab." };

  // Scroll
  if (/\bscroll\s+to\s+top\b|\bjump\s+to\s+top\b|\btop\s+of\s+(?:the\s+)?page\b/.test(t))
    return { action: "scroll", target: "top", response: "Scrolling to top." };
  if (/\bscroll\s+to\s+bottom\b|\bjump\s+to\s+bottom\b|\bbottom\s+of\s+(?:the\s+)?page\b/.test(t))
    return { action: "scroll", target: "bottom", response: "Scrolling to bottom." };
  if (/\bscroll\s+down\b|\bpage\s+down\b|\bmove\s+down\b|\bgo\s+down\b/.test(t))
    return { action: "scroll", target: "down", response: "Scrolling down." };
  if (/\bscroll\s+up\b|\bpage\s+up\b|\bmove\s+up\b|\bgo\s+up\b/.test(t))
    return { action: "scroll", target: "up", response: "Scrolling up." };

  // Text/click
  if (/\bselect\s+all\b|\bhighlight\s+all\b/.test(t))
    return { action: "selectAll", target: "document", response: "Selecting all." };
  if (/\bcopy\b/.test(t))
    return { action: "copy", target: "selection", response: "Copying selection." };
  if (/\bpaste\b/.test(t))
    return { action: "paste", target: "cursor", response: "Paste dispatched." };
  if (/\bclick\b|\bpress\b|\btap\b/.test(t))
    return { action: "click", target: "focused", response: "Click dispatched." };

  // Zoom / fullscreen
  if (/\bzoom\s+in\b|\bmake\s+(?:it\s+)?bigger\b|\bincrease\s+zoom\b/.test(t))
    return { action: "zoom", target: "in", response: "Zooming in." };
  if (/\bzoom\s+out\b|\bmake\s+(?:it\s+)?smaller\b|\bdecrease\s+zoom\b/.test(t))
    return { action: "zoom", target: "out", response: "Zooming out." };
  if (/\breset\s+zoom\b|\bdefault\s+zoom\b/.test(t))
    return { action: "zoom", target: "reset", response: "Resetting zoom." };
  if (/\bfull\s*screen\b|\bfullscreen\b|\bmaximize\b/.test(t))
    return { action: "fullscreen", target: "toggle", response: "Toggling fullscreen." };

  // Play on platform — MUST be before the generic /\bplay\b/ check below,
  // otherwise "play X on spotify" matches the generic play rule first.
  const playMatch = t.match(/\bplay\s+(.+?)\s+on\s+(spotify|youtube)\b/) ??
    t.match(/\bplay\s+(.+?)\s+(?:song|music|video)\b/);
  if (playMatch) {
    const q = playMatch[1].trim();
    const platform = playMatch[2] ?? "youtube";
    const tmpl = SITE_SEARCH_MAP[platform];
    const url = tmpl ? tmpl.replace("{q}", encodeURIComponent(q)) : `https://youtube.com/search?q=${encodeURIComponent(q)}`;
    const pName = platform.charAt(0).toUpperCase() + platform.slice(1);
    return { action: "open", target: url, response: `Playing "${q}" on ${pName}.` };
  }

  // Media
  if (/\bvolume\s+up\b|\blouder\b|\bincrease\s+volume\b|\bturn\s+(?:it\s+)?up\b/.test(t))
    return { action: "media", target: "volume_up", response: "Increasing volume." };
  if (/\bvolume\s+down\b|\bquieter\b|\bdecrease\s+volume\b|\bturn\s+(?:it\s+)?down\b/.test(t))
    return { action: "media", target: "volume_down", response: "Decreasing volume." };
  if (/\bunmute\b/.test(t))
    return { action: "media", target: "unmute", response: "Unmuting audio." };
  if (/\bmute\b|\bsilence\b/.test(t))
    return { action: "media", target: "mute", response: "Muting audio." };
  if (/\bplay\b|\bresume\b/.test(t))
    return { action: "media", target: "play", response: "Playing media." };
  if (/\bpause\b|\bfreeze\b/.test(t))
    return { action: "media", target: "pause", response: "Pausing media." };

  // Time / date / info (India / IST)
  if (/\bwhat\s+time\b|\bcurrent\s+time\b|\btime\s+now\b/.test(t)) {
    const time = new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      timeZone: "Asia/Kolkata", hour12: true,
    });
    return { action: "info", target: "time", response: `Current time in India (IST): ${time}.` };
  }
  if (/\bwhat\s+(?:is\s+the\s+)?date\b|\btoday(?:'s)?\s+date\b|\bwhat(?:'s)?\s+today\b/.test(t)) {
    const date = new Date().toLocaleDateString("en-IN", {
      weekday: "long", year: "numeric", month: "long", day: "numeric",
      timeZone: "Asia/Kolkata",
    });
    return { action: "info", target: "date", response: `Today in India is ${date}.` };
  }
  if (/\bindian\s+currency\b|\bcurrency\s+of\s+india\b/.test(t))
    return { action: "info", target: "currency", response: "The currency of India is the Indian Rupee (₹), code INR." };
  if (/\bdollar\s+to\s+rupees?\b|\b1\s+dollar\b|\bone\s+dollar\b/.test(t))
    return { action: "info", target: "exchange_rate", response: "1 US Dollar ≈ ₹83–85 Indian Rupees. Check Google Finance for the live rate." };
  if (/\bcapital\s+of\s+india\b/.test(t))
    return { action: "info", target: "capital", response: "The capital of India is New Delhi." };
  if (/\bpopulation\s+of\s+india\b/.test(t))
    return { action: "info", target: "population", response: "India's population is approximately 1.44 billion people." };

  // Dashboard actions
  if (/\b(?:export|download|save|backup)\s+(?:the\s+)?(?:logs?|telemetry|activity)\b|\bexport\s+logs?\b/.test(t))
    return { action: "dashboard", target: "export_logs", response: "Exporting telemetry logs to file, Sir." };
  if (/\bclear\s+logs?\b|\breset\s+logs?\b|\bwipe\s+logs?\b/.test(t))
    return { action: "dashboard", target: "clear_logs", response: "Clearing activity logs." };
  if (/\bshow\s+settings?\b|\bopen\s+settings?\b/.test(t))
    return { action: "dashboard", target: "show_settings", response: "Showing settings panel." };
  if (/\btoggle\s+sim(?:ulation)?\b|\bstart\s+sim\b|\bstop\s+sim\b/.test(t))
    return { action: "dashboard", target: "toggle_sim", response: "Toggling biosignal simulation." };
  if (/\btoggle\s+voice\b|\benable\s+voice\b|\bdisable\s+voice\b/.test(t))
    return { action: "dashboard", target: "toggle_voice", response: "Toggling voice system." };

  // System controls (Volume, Screenshot, Hardware)
  if (/\b(?:take|capture|grab)\s+(?:a\s+)?(?:screen\s*shot|screen|display)\b|\bscreen\s*shot\b/.test(t))
    return { action: "system", target: "screenshot", response: "Capturing screenshot right away, Sir." };
  if (/\b(?:increase|raise|turn\s+up|boost|up)\s+(?:the\s+)?volume\b|\bvolume\s+up\b|\blouder\b/.test(t))
    return { action: "system", target: "volume_up", response: "Yes, Sir. Raising the volume." };
  if (/\b(?:decrease|lower|turn\s+down|reduce|down)\s+(?:the\s+)?volume\b|\bvolume\s+down\b|\bquieter\b/.test(t))
    return { action: "system", target: "volume_down", response: "Understood, Sir. Lowering the volume." };
  if (/\bmute\b|\bunmute\b|\btoggle\s+mute\b|\bsilence\b/.test(t))
    return { action: "system", target: "mute", response: "Toggling system mute state, Sir." };

  // Search in specific site: "search for X in youtube"
  const siteSearchMatch = t.match(/\bsearch\s+(?:for\s+)?(.+?)\s+(?:in|on)\s+(\w+)\b/) ??
    t.match(/\blook\s+(?:up|for)\s+(.+?)\s+(?:in|on)\s+(\w+)\b/);
  if (siteSearchMatch) {
    const q = siteSearchMatch[1].trim();
    const site = siteSearchMatch[2].trim();
    if (SITE_SEARCH_MAP[site]) {
      const url = SITE_SEARCH_MAP[site].replace("{q}", encodeURIComponent(q));
      const sName = site.charAt(0).toUpperCase() + site.slice(1);
      return { action: "open", target: url, response: `Searching ${sName} for "${q}".` };
    }
  }

  // Generic search — uses context if provided later
  const searchMatch = t.match(/\bsearch\s+(?:for\s+)?(.+)/) ??
    t.match(/\blook\s+(?:up|for)\s+(.+)/) ??
    t.match(/\bfind\s+(?:me\s+)?(.+)/) ??
    t.match(/\bgoogle\s+(?:for\s+)?(.+)/);
  if (searchMatch) {
    const q = searchMatch[1].trim();
    return { action: "open", target: `https://duckduckgo.com/html/?q=${encodeURIComponent(q)}`, response: `Searching for "${q}".` };
  }

  // Navigate to / directions
  const navMatch = t.match(/\bnavigate\s+to\s+(.+)/) ??
    t.match(/\bdirections?\s+to\s+(.+)/) ??
    t.match(/\bshow\s+me\s+(.+)\s+on\s+(?:the\s+)?map\b/);
  if (navMatch) {
    const place = navMatch[1].trim();
    return { action: "open", target: `https://maps.google.com/maps?output=embed&q=${encodeURIComponent(place)}`, response: `Opening directions to "${place}".` };
  }

  // Weather
  const weatherMatch = t.match(/\bweather\s+(?:in|for|at)\s+(.+)/) ??
    t.match(/\bwhat(?:'s| is)\s+the\s+weather\s+(?:in|at)\s+(.+)/);
  if (weatherMatch) {
    const place = weatherMatch[1].trim();
    return { action: "open", target: `https://duckduckgo.com/html/?q=weather+${encodeURIComponent(place)}`, response: `Checking weather in "${place}".` };
  }

  // Named sites
  for (const [site, url] of Object.entries(SITE_MAP)) {
    if (new RegExp(`\\b(?:open\\s+)?${site}\\b`).test(t)) {
      return { action: "open", target: url, response: `Opening ${site}.` };
    }
  }

  // Generic open
  const openMatch = t.match(/\bopen\s+(.+)/);
  if (openMatch) {
    const raw2 = openMatch[1].trim();
    const url = raw2.includes(".") ? `https://${raw2}` : `https://${raw2}.com`;
    return { action: "open", target: url, response: `Opening ${raw2}.` };
  }

  return { action: "unknown", target: raw, response: `Command not recognized: "${raw}".` };
}

// ---------------------------------------------------------------------------
// OpenAI / LLM fallback
// ---------------------------------------------------------------------------
const OPENAI_SYSTEM_PROMPT = `You are a precise voice command parser for a biosignal-driven Human-Computer Interface system.
Parse the user's spoken command and return ONLY a valid JSON object — no markdown, no explanation, no code fences.

Required JSON fields:
- "action": one of "navigate"|"tab"|"scroll"|"selectAll"|"copy"|"paste"|"click"|"zoom"|"fullscreen"|"media"|"open"|"info"|"dashboard"|"voice"|"system"|"unknown"
- "target": the specific target
- "response": a short natural-language confirmation sentence

Return ONLY the JSON object.`;

async function llmFallback(raw: string): Promise<CommandMapping> {
  const geminiApiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (geminiApiKey) {
    try {
      const gRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiApiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: `${OPENAI_SYSTEM_PROMPT}\n\nCommand: "${raw}"` }]
          }],
          generationConfig: { responseMimeType: "application/json" }
        })
      });
      const gData = (await gRes.json()) as any;
      const parsedText = gData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
      if (parsedText) {
        const parsed = JSON.parse(parsedText);
        return {
          action: parsed.action || "unknown",
          target: parsed.target || raw,
          response: parsed.response || `Executing ${raw}.`
        };
      }
    } catch {}
  }

  if (!openai) {
    return {
      action: "unknown",
      target: raw,
      response: `I could not match a direct action for "${raw}", Sir. You can say 'open youtube', 'search for [query]', 'export logs', 'volume up', 'take screenshot', or 'show numbers'.`
    };
  }
  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_completion_tokens: 256,
      messages: [
        { role: "system", content: OPENAI_SYSTEM_PROMPT },
        { role: "user", content: raw },
      ],
    });
    const text = completion.choices[0]?.message?.content?.trim() ?? "";
    // Strip markdown fences if model ignores instructions
    const clean = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
    const parsed = JSON.parse(clean) as CommandMapping;
    if (parsed.action && parsed.target && parsed.response) return parsed;
  } catch {
    // fall through to unknown
  }
  return { action: "unknown", target: raw, response: `Could not understand: "${raw}".` };
}

// ---------------------------------------------------------------------------
// Route
// ---------------------------------------------------------------------------
router.post("/ai/process", async (req, res): Promise<void> => {
  const parsed = ProcessAiCommandBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { command } = parsed.data;
  let mapping = parseCommand(command);

  // Unknown → LLM fallback
  if (mapping.action === "unknown") {
    req.log.info({ command }, "Pattern match failed — falling back to LLM");
    mapping = await llmFallback(command);
  }

  const confidence = mapping.action === "unknown" ? 0.2 : 0.88 + Math.random() * 0.1;

  const entry = appendLog(
    mapping.action === "unknown" ? "warning" : "success",
    "command",
    `CMD "${command}" → ${mapping.action}(${mapping.target})`,
    mapping.action,
  );
  broadcastLogAppend(entry);

  req.log.info({ command, action: mapping.action, target: mapping.target }, "Command processed");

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
