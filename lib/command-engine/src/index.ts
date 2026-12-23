export interface CommandResult {
  action: string;
  target: string;
  response: string;
  /** Human-readable label shown in the UI */
  label: string;
  /** Site key (e.g. "youtube") when the command opened a known site */
  siteName?: string;
  /** Fixed deterministic confidence score for rule matches (0–1) */
  confidence: number;
}

export interface CommandContext {
  /** Last known site opened, e.g. "youtube" — used for context-aware search */
  lastSite?: string | null;
}

// ---------------------------------------------------------------------------
// Noise reduction & phonetic normalization (single source of truth)
// ---------------------------------------------------------------------------
export const NOISE_WORDS: readonly string[] = [
  "um", "uh", "er", "ah", "eh", "hmm", "hm",
  "please", "can you", "could you", "would you", "will you",
  "hey", "okay", "ok", "alright", "now", "just",
  "actually", "basically", "so", "well", "like",
  "computer", "hello", "hi",
  "i want to", "i need to", "i want you to",
  "kindly", "please do",
];

// Ordered most-specific first so broader patterns don't shadow narrower ones.
export const PHONETIC_CORRECTIONS: ReadonlyArray<readonly [RegExp, string]> = [
  // "github" mis-hearings
  [/\bget\s+her\b/gi, "github"],
  [/\bget\s+hub\b/gi, "github"],
  [/\bgit\s*her\b/gi, "github"],
  [/\bgit\s*herb\b/gi, "github"],
  [/\bget\s+help\b/gi, "github"],
  [/\bgit\s*hub\b/gi, "github"],

  // "stop" prefix dropped (leading sibilant issue)
  [/\btop\s+listen(?:ing)?\b/gi, "stop listening"],
  [/\btop\s+record(?:ing)?\b/gi, "stop listening"],
  [/\btop\s+voice\b/gi, "stop voice"],
  [/\bstop\s+record(?:ing)?\b/gi, "stop listening"],

  // Scroll
  [/\bscrawl\b/gi, "scroll"],
  [/\bscrow\b/gi, "scroll"],

  // Sites
  [/\bu\s*tube\b/gi, "youtube"],
  [/\byou\s*tube\b/gi, "youtube"],
  [/\bwiki\b/gi, "wikipedia"],
  [/\bgee\s*mail\b/gi, "gmail"],
  [/\bchat\s*g\s*p\s*t\b/gi, "chatgpt"],
  [/\bchat\s*gpt\b/gi, "chatgpt"],
  [/\bopen\s*ai\b/gi, "chatgpt"],
  [/\bnet\s*flix\b/gi, "netflix"],
  [/\bspot\s*ify\b/gi, "spotify"],
  [/\bred\s*dit\b/gi, "reddit"],
  [/\bex\.com\b/gi, "twitter"],
  [/\blinked\s*in\b/gi, "linkedin"],
  [/\bin\s*sta\s*gram\b/gi, "instagram"],
  [/\bin\s*sta\b/gi, "instagram"],
  [/\bstack\s*over\s*flow\b/gi, "stackoverflow"],
  [/\bstack\s*overflow\b/gi, "stackoverflow"],

  // Navigation / controls
  [/\bfull\s*-?\s*screen\b/gi, "fullscreen"],
  [/\bvol(?:ume)?\s+up\b/gi, "volume up"],
  [/\bvol(?:ume)?\s+down\b/gi, "volume down"],
  [/\bun\s*-?\s*mute\b/gi, "unmute"],
  [/\bnew\s+tab\b/gi, "new tab"],
  [/\bclose\s+tab\b/gi, "close tab"],
  [/\breload\b/gi, "refresh"],

  // Time / date
  [/\bwhat(?:'s| is)\s+today(?:'s)?\s+date\b/gi, "what date"],
  [/\bwhat(?:'s| is)\s+(?:the\s+)?time\b/gi, "what time"],
  [/\bwhat(?:'s| is)\s+(?:the\s+)?date\b/gi, "what date"],
  [/\btell\s+me\s+(?:the\s+)?time\b/gi, "what time"],
  [/\btell\s+me\s+(?:the\s+)?date\b/gi, "what date"],
  [/\bcurrent\s+time\b/gi, "what time"],
  [/\btoday(?:'s)?\s+date\b/gi, "what date"],

  // Currency / India
  [/\bdollar\s+(?:to|in)\s+rupees?\b/gi, "dollar to rupees"],
  [/\busd\s+to\s+inr\b/gi, "dollar to rupees"],
];

export function normalizeTranscript(raw: string): string {
  let text = raw.toLowerCase().trim();

  for (const [pattern, replacement] of PHONETIC_CORRECTIONS) {
    text = text.replace(pattern, replacement);
  }

  for (const word of NOISE_WORDS) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|\\s)${escaped}[,!?]*(?=\\s|$)`, "gi");
    text = text.replace(re, " ");
  }

  // Strip "system" as a wake word, but keep "system log(s)" intact
  text = text.replace(/(?:^|\s)system[,!?]*(?!\s+logs?\b)(?=\s|$)/gi, " ");

  return text.replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------
// Safe URL validation (guards generic "open <x>" and LLM-returned URLs)
// ---------------------------------------------------------------------------
export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Unified site maps
// ---------------------------------------------------------------------------
export const SITE_MAP: Readonly<Record<string, string>> = {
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
  paytm: "https://paytm.com",
  phonepe: "https://phonepe.com",
  notion: "https://notion.so",
  figma: "https://figma.com",
  canva: "https://canva.com",
  whatsapp: "https://web.whatsapp.com",
  telegram: "https://web.telegram.org",
  zoom: "https://zoom.us",
  meet: "https://meet.google.com",
  calendar: "https://calendar.google.com",
  photos: "https://photos.google.com",
};

export const SITE_SEARCH_MAP: Readonly<Record<string, string>> = {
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

export function buildSearchUrl(
  query: string,
  site: string | null | undefined,
): { url: string; siteName: string } {
  if (site && SITE_SEARCH_MAP[site]) {
    return {
      url: SITE_SEARCH_MAP[site].replace("{q}", encodeURIComponent(query)),
      siteName: site.charAt(0).toUpperCase() + site.slice(1),
    };
  }
  return {
    url: `https://google.com/search?q=${encodeURIComponent(query)}`,
    siteName: "Google",
  };
}

// ---------------------------------------------------------------------------
// Rule engine
// ---------------------------------------------------------------------------
type CommandRule = {
  patterns: RegExp[];
  handler: (lower: string, ctx: CommandContext) => CommandResult;
};

const KNOWN_SEARCH_SITES = Object.keys(SITE_SEARCH_MAP).join("|");
const KNOWN_SITE_KEYS = Object.keys(SITE_MAP);

const RULES: CommandRule[] = [
  // Stop listening — highest priority
  {
    patterns: [
      /\bstop\s+listen(?:ing)?\b/,
      /\bstop\s+voice\b/,
      /\bdeactivate\s+voice\b/,
      /\bgo\s+(?:to\s+)?idle\b/,
      /^\s*stop\s*$/,
      /\bstop\s+(?:the\s+)?mic(?:rophone)?\b/,
    ],
    handler: () => ({
      action: "voice",
      target: "idle",
      label: "Stop Listening",
      response: "Returning voice interface to idle.",
      confidence: 0.99,
    }),
  },

  // Navigation
  {
    patterns: [/\bgo\s+back\b/, /\bback\b/, /\bprevious\s+page\b/],
    handler: () => ({
      action: "navigate",
      target: "back",
      label: "Go Back",
      response: "Navigating back.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\bgo\s+forward\b/, /\bforward\b/, /\bnext\s+page\b/],
    handler: () => ({
      action: "navigate",
      target: "forward",
      label: "Go Forward",
      response: "Navigating forward.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\brefresh\b/, /\breload\b/, /\brefresh\s+page\b/],
    handler: () => ({
      action: "navigate",
      target: "refresh",
      label: "Refresh Page",
      response: "Refreshing the page.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bnew\s+tab\b/, /\bopen\s+new\s+tab\b/],
    handler: () => ({
      action: "tab",
      target: "new",
      label: "New Tab",
      response: "Opening a new tab.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\bclose\s+tab\b/],
    handler: () => ({
      action: "tab",
      target: "close",
      label: "Close Tab",
      response: "Close requested (browsers only allow closing tabs opened by this app).",
      confidence: 0.96,
    }),
  },

  // Scroll
  {
    patterns: [/\bscroll\s+to\s+top\b/, /\bjump\s+to\s+top\b/, /\btop\s+of\s+(?:the\s+)?page\b/],
    handler: () => ({
      action: "scroll",
      target: "top",
      label: "Scroll to Top",
      response: "Scrolling to top.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bscroll\s+to\s+bottom\b/, /\bjump\s+to\s+bottom\b/, /\bbottom\s+of\s+(?:the\s+)?page\b/],
    handler: () => ({
      action: "scroll",
      target: "bottom",
      label: "Scroll to Bottom",
      response: "Scrolling to bottom.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bscroll\s+down\b/, /\bpage\s+down\b/, /\bmove\s+down\b/, /\bgo\s+down\b/],
    handler: () => ({
      action: "scroll",
      target: "down",
      label: "Scroll Down",
      response: "Scrolling down.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\bscroll\s+up\b/, /\bpage\s+up\b/, /\bmove\s+up\b/, /\bgo\s+up\b/],
    handler: () => ({
      action: "scroll",
      target: "up",
      label: "Scroll Up",
      response: "Scrolling up.",
      confidence: 0.96,
    }),
  },

  // Text / click
  {
    patterns: [/\bselect\s+all\b/, /\bhighlight\s+all\b/],
    handler: () => ({
      action: "selectAll",
      target: "document",
      label: "Select All",
      response: "Selecting all text.",
      confidence: 0.95,
    }),
  },
  {
    patterns: [/\bcopy\b/],
    handler: () => ({
      action: "copy",
      target: "selection",
      label: "Copy",
      response: "Copying selection to clipboard.",
      confidence: 0.95,
    }),
  },
  {
    patterns: [/\bpaste\b/],
    handler: () => ({
      action: "paste",
      target: "cursor",
      label: "Paste",
      response: "Pasting from clipboard (requires user permission in modern browsers).",
      confidence: 0.9,
    }),
  },
  {
    patterns: [/\bclick\b/, /^\s*press\s*$/, /\bpress\s+(?:it|here|button)\b/, /\btap\b/],
    handler: () => ({
      action: "click",
      target: "focused",
      label: "Click",
      response: "Click dispatched to focused element.",
      confidence: 0.94,
    }),
  },

  // Zoom / fullscreen
  {
    patterns: [/\bzoom\s+in\b/, /\bmake\s+(?:it\s+)?bigger\b/, /\bincrease\s+zoom\b/],
    handler: () => ({
      action: "zoom",
      target: "in",
      label: "Zoom In",
      response: "Zooming in.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bzoom\s+out\b/, /\bmake\s+(?:it\s+)?smaller\b/, /\bdecrease\s+zoom\b/],
    handler: () => ({
      action: "zoom",
      target: "out",
      label: "Zoom Out",
      response: "Zooming out.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\breset\s+zoom\b/, /\bdefault\s+zoom\b/],
    handler: () => ({
      action: "zoom",
      target: "reset",
      label: "Reset Zoom",
      response: "Resetting zoom to 100%.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bfull\s*screen\b/, /\bfullscreen\b/, /\bmaximize\b/],
    handler: () => ({
      action: "fullscreen",
      target: "toggle",
      label: "Toggle Fullscreen",
      response: "Toggling fullscreen.",
      confidence: 0.96,
    }),
  },

  // Play on Spotify / YouTube — MUST precede generic /\bplay\b/
  {
    patterns: [
      /\bplay\s+(.+?)\s+on\s+(spotify|youtube)\b/,
      /\bplay\s+(.+?)\s+(?:song|music|video)\b/,
    ],
    handler: (lower) => {
      const m =
        lower.match(/\bplay\s+(.+?)\s+on\s+(spotify|youtube)\b/) ??
        lower.match(/\bplay\s+(.+?)\s+(?:song|music|video)\b/);
      const query = m?.[1]?.trim() ?? lower;
      const platform = m?.[2] ?? "youtube";
      const { url } = buildSearchUrl(query, platform);
      const platformName = platform.charAt(0).toUpperCase() + platform.slice(1);
      return {
        action: "open",
        target: url,
        label: `Play on ${platformName}: ${query}`,
        siteName: platform,
        response: `Playing "${query}" on ${platformName}.`,
        confidence: 0.94,
      };
    },
  },

  // Media (exact Core Audio volume + system-wide transport)
  {
    patterns: [/\bset\s+volume\s+(?:to\s+)?(\d{1,3})\s*%?\b/, /\bvolume\s+(?:to\s+)?(\d{1,3})\s*%?\b/],
    handler: (lower) => {
      const m = lower.match(/\bvolume\s+(?:to\s+)?(\d{1,3})\b/);
      const level = Math.max(0, Math.min(100, Number(m?.[1] ?? 50)));
      return {
        action: "media",
        target: `volume:${level}`,
        label: `Volume ${level}%`,
        response: `Setting system volume to ${level}%.`,
        confidence: 0.97,
      };
    },
  },
  {
    patterns: [/\bvolume\s+level\b/, /\bcurrent\s+volume\b/, /\bcheck\s+volume\b/],
    handler: () => ({
      action: "media",
      target: "volume_get",
      label: "Volume Level",
      response: "Checking system volume level.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\bvolume\s+up\b/, /\blouder\b/, /\bincrease\s+volume\b/, /\bturn\s+(?:it\s+)?up\b/],
    handler: () => ({
      action: "media",
      target: "volume_up",
      label: "Volume Up",
      response: "Increasing volume.",
      confidence: 0.95,
    }),
  },
  {
    patterns: [/\bvolume\s+down\b/, /\bquieter\b/, /\bdecrease\s+volume\b/, /\bturn\s+(?:it\s+)?down\b/],
    handler: () => ({
      action: "media",
      target: "volume_down",
      label: "Volume Down",
      response: "Decreasing volume.",
      confidence: 0.95,
    }),
  },
  {
    patterns: [/\bunmute\b/],
    handler: () => ({
      action: "media",
      target: "unmute",
      label: "Unmute",
      response: "Unmuting audio.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\bmute\b/, /\bsilence\b/],
    handler: () => ({
      action: "media",
      target: "mute",
      label: "Mute",
      response: "Muting audio.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\bplay\b/, /\bresume\b/],
    handler: () => ({
      action: "media",
      target: "play",
      label: "Play",
      response: "Playing media.",
      confidence: 0.92,
    }),
  },
  {
    patterns: [/\bpause\b/, /\bfreeze\b/],
    handler: () => ({
      action: "media",
      target: "pause",
      label: "Pause",
      response: "Pausing media.",
      confidence: 0.92,
    }),
  },

  // Time & info (India / IST)
  {
    patterns: [
      /\bwhat\s+time\b/,
      /\bcurrent\s+time\b/,
      /\btell\s+me\s+the\s+time\b/,
      /\btime\s+now\b/,
      /\bwhat\s+is\s+the\s+time\b/,
    ],
    handler: () => {
      const t = new Date().toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        timeZone: "Asia/Kolkata",
        hour12: true,
      });
      return {
        action: "info",
        target: "time",
        label: "What Time (IST)",
        response: `Current time in India (IST): ${t}.`,
        confidence: 0.98,
      };
    },
  },
  {
    patterns: [
      /\bwhat\s+(?:is\s+the\s+)?date\b/,
      /\btoday(?:'s)?\s+date\b/,
      /\btell\s+me\s+the\s+date\b/,
      /\bwhat(?:'s)?\s+today\b/,
    ],
    handler: () => {
      const d = new Date().toLocaleDateString("en-IN", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        timeZone: "Asia/Kolkata",
      });
      return {
        action: "info",
        target: "date",
        label: "What Date",
        response: `Today in India is ${d}.`,
        confidence: 0.98,
      };
    },
  },
  {
    patterns: [
      /\bcurrency\s+of\s+india\b/,
      /\bindian\s+currency\b/,
      /\bwhat\s+is\s+(?:the\s+)?(?:currency|money)\s+(?:used\s+)?in\s+india\b/,
    ],
    handler: () => ({
      action: "info",
      target: "currency",
      label: "Indian Currency",
      response: "The currency of India is the Indian Rupee (₹), currency code INR.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bdollar\s+to\s+rupees?\b/, /\busd\s+to\s+inr\b/, /\b1\s+dollar\b/, /\bone\s+dollar\b/],
    handler: () => ({
      action: "info",
      target: "exchange_rate",
      label: "USD to INR",
      response: "1 US Dollar is approximately ₹83–85 Indian Rupees. Check Google Finance for the live rate.",
      confidence: 0.94,
    }),
  },
  {
    patterns: [/\bcapital\s+of\s+india\b/, /\bwhat\s+is\s+(?:the\s+)?capital\s+of\s+india\b/],
    handler: () => ({
      action: "info",
      target: "capital",
      label: "Capital of India",
      response: "The capital of India is New Delhi.",
      confidence: 0.99,
    }),
  },
  {
    patterns: [
      /\bpopulation\s+of\s+india\b/,
      /\bhow\s+many\s+people\s+(?:are\s+(?:there\s+)?)?in\s+india\b/,
    ],
    handler: () => ({
      action: "info",
      target: "population",
      label: "India Population",
      response: "India's population is approximately 1.44 billion, making it the most populous country in the world.",
      confidence: 0.96,
    }),
  },

  // Dashboard-specific (fixed explicit enable/disable semantics + new HCI commands)
  {
    patterns: [/\bclear\s+logs?\b/, /\breset\s+logs?\b/, /\bwipe\s+logs?\b/],
    handler: () => ({
      action: "dashboard",
      target: "clear_logs",
      label: "Clear Logs",
      response: "Clearing activity logs.",
      confidence: 0.98,
    }),
  },
  {
    patterns: [/\bexport\s+logs?\b/, /\bdownload\s+logs?\b/, /\bsave\s+logs?\b/],
    handler: () => ({
      action: "dashboard",
      target: "export_logs",
      label: "Export Logs",
      response: "Exporting activity logs to CSV.",
      confidence: 0.98,
    }),
  },
  {
    patterns: [/\bshow\s+settings?\b/, /\bopen\s+settings?\b/],
    handler: () => ({
      action: "dashboard",
      target: "show_settings",
      label: "Show Settings",
      response: "Showing settings panel.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bshow\s+commands?\b/, /\blist\s+commands?\b/, /\bquick\s+commands?\b/, /^\s*help\s*$/],
    handler: () => ({
      action: "dashboard",
      target: "show_commands",
      label: "Show Commands",
      response: "Opening quick commands menu.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\breset\s+context\b/, /\bclear\s+context\b/],
    handler: () => ({
      action: "dashboard",
      target: "clear_context",
      label: "Reset Context",
      response: "Search context reset to Google.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\bstart\s+sim(?:ulation)?\b/, /\benable\s+sim(?:ulation)?\b/, /\bresume\s+sim(?:ulation)?\b/],
    handler: () => ({
      action: "dashboard",
      target: "start_sim",
      label: "Start Simulation",
      response: "Enabling biosignal simulation.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bstop\s+sim(?:ulation)?\b/, /\bdisable\s+sim(?:ulation)?\b/, /\bpause\s+sim(?:ulation)?\b/],
    handler: () => ({
      action: "dashboard",
      target: "stop_sim",
      label: "Stop Simulation",
      response: "Pausing biosignal simulation.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\btoggle\s+sim(?:ulation)?\b/],
    handler: () => ({
      action: "dashboard",
      target: "toggle_sim",
      label: "Toggle Simulation",
      response: "Toggling biosignal simulation.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\benable\s+voice\b/, /\bturn\s+on\s+voice\b/],
    handler: () => ({
      action: "dashboard",
      target: "enable_voice",
      label: "Enable Voice",
      response: "Enabling voice system.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bdisable\s+voice\b/, /\bturn\s+off\s+voice\b/],
    handler: () => ({
      action: "dashboard",
      target: "disable_voice",
      label: "Disable Voice",
      response: "Disabling voice system.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\btoggle\s+voice\b/],
    handler: () => ({
      action: "dashboard",
      target: "toggle_voice",
      label: "Toggle Voice",
      response: "Toggling voice system.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\btoggle\s+bio[-\s]?trigger\b/, /\benable\s+bio[-\s]?trigger\b/, /\bdisable\s+bio[-\s]?trigger\b/],
    handler: () => ({
      action: "dashboard",
      target: "toggle_bio_trigger",
      label: "Toggle Bio-Trigger Mode",
      response: "Toggling Bio-Trigger Mode.",
      confidence: 0.96,
    }),
  },
  // Live biosignal actions & telemetry readouts
  {
    patterns: [/\btrigger\s+emg\b/, /\bsimulate\s+emg\b/, /\bemg\s+spike\b/],
    handler: () => ({
      action: "dashboard",
      target: "trigger_emg",
      label: "Trigger EMG Spike",
      response: "Triggering manual EMG spike pulse.",
      confidence: 0.98,
    }),
  },
  {
    patterns: [/\btrigger\s+(?:eye\s+)?blink\b/, /\bsimulate\s+(?:eye\s+)?blink\b/, /\beye\s+blink\b/],
    handler: () => ({
      action: "dashboard",
      target: "trigger_blink",
      label: "Trigger Eye Blink",
      response: "Triggering manual eye blink pulse.",
      confidence: 0.98,
    }),
  },
  {
    patterns: [/\bheart\s+rate\b/, /\bcheck\s+bpm\b/, /\bmy\s+bpm\b/, /\bwhat(?:'s| is)\s+(?:my\s+)?bpm\b/],
    handler: () => ({
      action: "dashboard",
      target: "read_bpm",
      label: "Read Heart Rate",
      response: "Reading current heart rate from biosignal stream.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bsignal\s+strength\b/, /\bsignal\s+status\b/, /\bbiosignal\s+status\b/],
    handler: () => ({
      action: "dashboard",
      target: "read_signal",
      label: "Read Signal Strength",
      response: "Reading current biosignal strength.",
      confidence: 0.97,
    }),
  },
  // Telemetry log source filters
  {
    patterns: [/\bshow\s+all\s+logs?\b/, /\bfilter\s+all\b/, /\ball\s+logs?\b/],
    handler: () => ({
      action: "dashboard",
      target: "filter_all",
      label: "Show All Logs",
      response: "Showing all telemetry logs.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bfilter\s+biosignal\b/, /\bshow\s+biosignal\s+logs?\b/, /\bbiosignal\s+logs?\b/, /\bbio\s+logs?\b/],
    handler: () => ({
      action: "dashboard",
      target: "filter_biosignal",
      label: "Filter Biosignal Logs",
      response: "Filtering telemetry to biosignal events.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bfilter\s+voice\b/, /\bshow\s+voice\s+logs?\b/, /\bvoice\s+logs?\b/],
    handler: () => ({
      action: "dashboard",
      target: "filter_voice",
      label: "Filter Voice Logs",
      response: "Filtering telemetry to voice events.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bfilter\s+commands?\b/, /\bshow\s+command\s+logs?\b/, /\bcommand\s+logs?\b/],
    handler: () => ({
      action: "dashboard",
      target: "filter_command",
      label: "Filter Command Logs",
      response: "Filtering telemetry to command events.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bfilter\s+system\b/, /\bshow\s+system\s+logs?\b/, /\bsystem\s+logs?\b/, /\bsys\s+logs?\b/],
    handler: () => ({
      action: "dashboard",
      target: "filter_system",
      label: "Filter System Logs",
      response: "Filtering telemetry to system events.",
      confidence: 0.97,
    }),
  },

  // ── Laptop / OS-level controls (executed via local /api/system/execute) ──
  // Brightness
  {
    patterns: [/\bset\s+brightness\s+(?:to\s+)?(\d{1,3})\s*%?\b/, /\bbrightness\s+(?:to\s+)?(\d{1,3})\s*%?\b/],
    handler: (lower) => {
      const m = lower.match(/\bbrightness\s+(?:to\s+)?(\d{1,3})\b/);
      const level = Math.max(10, Math.min(100, Number(m?.[1] ?? 70)));
      return {
        action: "system",
        target: `brightness:${level}`,
        label: `Brightness ${level}%`,
        response: `Setting screen brightness to ${level}%.`,
        confidence: 0.96,
      };
    },
  },
  {
    patterns: [/\bbrightness\s+up\b/, /\bincrease\s+brightness\b/, /\bbrighter\b/],
    handler: () => ({
      action: "system",
      target: "brightness_up",
      label: "Brightness Up",
      response: "Increasing screen brightness.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\bbrightness\s+down\b/, /\bdecrease\s+brightness\b/, /\bdim\s+screen\b/, /\bdimmer\b/],
    handler: () => ({
      action: "system",
      target: "brightness_down",
      label: "Brightness Down",
      response: "Decreasing screen brightness.",
      confidence: 0.96,
    }),
  },
  // Power & security (shutdown/restart are safety-delayed 60s)
  {
    patterns: [/\bcancel\s+shutdown\b/, /\babort\s+shutdown\b/, /\bcancel\s+restart\b/, /\babort\s+restart\b/],
    handler: () => ({
      action: "system",
      target: "cancel_shutdown",
      label: "Cancel Shutdown",
      response: "Cancelling scheduled shutdown or restart.",
      confidence: 0.99,
    }),
  },
  {
    patterns: [/\block\s+(?:my\s+)?(?:screen|laptop|pc|computer)\b/, /^\s*lock\s*$/],
    handler: () => ({
      action: "system",
      target: "lock",
      label: "Lock Screen",
      response: "Locking your laptop.",
      confidence: 0.98,
    }),
  },
  {
    patterns: [/\bsleep\s+(?:laptop|pc|computer)\b/, /\bput\s+(?:laptop|pc|computer)\s+to\s+sleep\b/],
    handler: () => ({
      action: "system",
      target: "sleep",
      label: "Sleep Laptop",
      response: "Putting laptop to sleep.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\bshut\s*down\s+(?:laptop|pc|computer)\b/, /^\s*shutdown\s*$/],
    handler: () => ({
      action: "system",
      target: "shutdown",
      label: "Shutdown (60s)",
      response: "Scheduling shutdown in 60s (say 'cancel shutdown' to abort).",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\brestart\s+(?:laptop|pc|computer)\b/, /\breboot\s+(?:laptop|pc|computer)\b/],
    handler: () => ({
      action: "system",
      target: "restart",
      label: "Restart (60s)",
      response: "Scheduling restart in 60s (say 'cancel shutdown' to abort).",
      confidence: 0.96,
    }),
  },
  // Screenshot
  {
    patterns: [/\btake\s+(?:a\s+)?screenshot\b/, /\bscreenshot\b/, /\bcapture\s+screen\b/],
    handler: () => ({
      action: "system",
      target: "screenshot",
      label: "Take Screenshot",
      response: "Capturing full-screen screenshot.",
      confidence: 0.98,
    }),
  },
  // System status readouts
  {
    patterns: [/\bbattery(?:\s+(?:status|level|percentage))?\b/, /\bcharge\s+level\b/],
    handler: () => ({
      action: "system",
      target: "battery",
      label: "Battery Status",
      response: "Checking battery level.",
      confidence: 0.98,
    }),
  },
  {
    patterns: [/\bcpu(?:\s+usage)?\b/, /\bprocessor\s+usage\b/],
    handler: () => ({
      action: "system",
      target: "cpu",
      label: "CPU Usage",
      response: "Checking CPU usage.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bram(?:\s+usage)?\b/, /\bmemory\s+usage\b/],
    handler: () => ({
      action: "system",
      target: "ram",
      label: "RAM Usage",
      response: "Checking RAM usage.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bdisk\s+(?:space|usage)\b/, /\bstorage\s+(?:space|left)\b/],
    handler: () => ({
      action: "system",
      target: "disk",
      label: "Disk Space",
      response: "Checking free disk space.",
      confidence: 0.97,
    }),
  },
  // System-wide media transport
  {
    patterns: [/\bnext\s+(?:track|song)\b/, /\bskip\s+(?:track|song)\b/],
    handler: () => ({
      action: "media",
      target: "next_track",
      label: "Next Track",
      response: "Skipping to next track.",
      confidence: 0.97,
    }),
  },
  {
    patterns: [/\bprevious\s+(?:track|song)\b/, /\blast\s+(?:track|song)\b/],
    handler: () => ({
      action: "media",
      target: "prev_track",
      label: "Previous Track",
      response: "Returning to previous track.",
      confidence: 0.97,
    }),
  },
  // Window management
  {
    patterns: [/\bswitch\s+window\b/, /\balt\s+tab\b/, /\bnext\s+window\b/],
    handler: () => ({
      action: "system",
      target: "key:switch_window",
      label: "Switch Window",
      response: "Switching active window.",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\bclose\s+window\b/, /\bclose\s+app\b/, /\balt\s+f4\b/],
    handler: () => ({
      action: "system",
      target: "key:close_window",
      label: "Close Window",
      response: "Closing active window.",
      confidence: 0.95,
    }),
  },
  {
    patterns: [/\bminimize\s+window\b/, /\bminimize\b/],
    handler: () => ({
      action: "system",
      target: "key:minimize_window",
      label: "Minimize Window",
      response: "Minimizing active window.",
      confidence: 0.95,
    }),
  },
  {
    patterns: [/\bmaximize\s+window\b/],
    handler: () => ({
      action: "system",
      target: "key:maximize_window",
      label: "Maximize Window",
      response: "Maximizing active window.",
      confidence: 0.95,
    }),
  },
  {
    patterns: [/\bshow\s+desktop\b/, /\bgo\s+to\s+desktop\b/],
    handler: () => ({
      action: "system",
      target: "key:show_desktop",
      label: "Show Desktop",
      response: "Toggling desktop view.",
      confidence: 0.97,
    }),
  },
  // Dictation & keyboard shortcuts
  {
    patterns: [/\btype\s+(.+)/, /\bdictate\s+(.+)/, /\bwrite\s+(.+)/],
    handler: (lower) => {
      const m =
        lower.match(/\btype\s+(.+)/) ??
        lower.match(/\bdictate\s+(.+)/) ??
        lower.match(/\bwrite\s+(.+)/);
      const text = (m?.[1] ?? "").trim();
      return {
        action: "system",
        target: `type:${text}`,
        label: `Type: ${text}`,
        response: `Typing "${text}" into active window.`,
        confidence: 0.94,
      };
    },
  },
  {
    patterns: [/\bpress\s+(enter|escape|space|backspace|delete|tab|up|down|left|right|home|end)\b/],
    handler: (lower) => {
      const m = lower.match(/\bpress\s+(enter|escape|space|backspace|delete|tab|up|down|left|right|home|end)\b/);
      const key = m?.[1] ?? "enter";
      return {
        action: "system",
        target: `key:${key}`,
        label: `Press ${key}`,
        response: `Pressing ${key} key.`,
        confidence: 0.96,
      };
    },
  },
  {
    patterns: [/\bundo\b/],
    handler: () => ({
      action: "system",
      target: "key:undo",
      label: "Undo (Ctrl+Z)",
      response: "Sending Undo (Ctrl+Z).",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\bredo\b/],
    handler: () => ({
      action: "system",
      target: "key:redo",
      label: "Redo (Ctrl+Y)",
      response: "Sending Redo (Ctrl+Y).",
      confidence: 0.96,
    }),
  },
  {
    patterns: [/\bsave\s+(?:file|document|it)\b/, /^\s*save\s*$/],
    handler: () => ({
      action: "system",
      target: "key:save",
      label: "Save (Ctrl+S)",
      response: "Sending Save (Ctrl+S).",
      confidence: 0.96,
    }),
  },
  // Desktop folders (before generic open)
  {
    patterns: [/\bopen\s+(downloads|documents|desktop|pictures|videos|music)\b/],
    handler: (lower) => {
      const m = lower.match(/\bopen\s+(downloads|documents|desktop|pictures|videos|music)\b/);
      const folder = m?.[1] ?? "downloads";
      return {
        action: "system",
        target: `folder:${folder}`,
        label: `Open ${folder}`,
        response: `Opening ${folder} folder.`,
        confidence: 0.97,
      };
    },
  },
  // Desktop apps (before generic open)
  {
    patterns: [
      /\bopen\s+(notepad|calculator|calc|paint|file\s+explorer|explorer|task\s+manager|windows\s+settings|terminal|powershell|cmd|vs\s*code|vscode|chrome|edge|discord|word|excel|powerpoint|snipping\s+tool|snip)\b/,
      /\blaunch\s+(notepad|calculator|calc|paint|file\s+explorer|explorer|task\s+manager|terminal|powershell|cmd|vs\s*code|vscode|chrome|edge|discord|word|excel|powerpoint|spotify)\b/,
    ],
    handler: (lower) => {
      const m =
        lower.match(/\bopen\s+(notepad|calculator|calc|paint|file\s+explorer|explorer|task\s+manager|windows\s+settings|terminal|powershell|cmd|vs\s*code|vscode|chrome|edge|discord|word|excel|powerpoint|snipping\s+tool|snip)\b/) ??
        lower.match(/\blaunch\s+(notepad|calculator|calc|paint|file\s+explorer|explorer|task\s+manager|terminal|powershell|cmd|vs\s*code|vscode|chrome|edge|discord|word|excel|powerpoint|spotify)\b/);
      const rawApp = (m?.[1] ?? "notepad").replace(/\s+/g, " ").trim();
      const normalizedKey =
        rawApp === "calc"
          ? "calculator"
          : rawApp === "file explorer"
            ? "explorer"
            : rawApp === "windows settings"
              ? "settings"
              : rawApp === "vs code"
                ? "vscode"
                : rawApp === "snipping tool"
                  ? "snip"
                  : rawApp;
      return {
        action: "system",
        target: `app:${normalizedKey}`,
        label: `Launch ${normalizedKey}`,
        response: `Launching ${normalizedKey}.`,
        confidence: 0.97,
      };
    },
  },

  // Context-aware search: "search for X in <site>"
  {
    patterns: [
      new RegExp(`\\bsearch\\s+(?:for\\s+)?(.+?)\\s+(?:in|on)\\s+(${KNOWN_SEARCH_SITES})\\b`),
      new RegExp(`\\blook\\s+(?:up|for)\\s+(.+?)\\s+(?:in|on)\\s+(${KNOWN_SEARCH_SITES})\\b`),
    ],
    handler: (lower) => {
      const m =
        lower.match(new RegExp(`\\bsearch\\s+(?:for\\s+)?(.+?)\\s+(?:in|on)\\s+(${KNOWN_SEARCH_SITES})\\b`)) ??
        lower.match(new RegExp(`\\blook\\s+(?:up|for)\\s+(.+?)\\s+(?:in|on)\\s+(${KNOWN_SEARCH_SITES})\\b`));
      const query = m?.[1]?.trim() ?? lower;
      const site = m?.[2]?.trim() ?? null;
      const { url, siteName } = buildSearchUrl(query, site);
      return {
        action: "open",
        target: url,
        ...(site ? { siteName: site } : {}),
        label: `Search ${siteName}: ${query}`,
        response: `Searching ${siteName} for "${query}".`,
        confidence: 0.95,
      };
    },
  },

  // Generic search (uses lastSite context if available)
  {
    patterns: [
      /\bsearch\s+(?:for\s+)?(.+)/,
      /\blook\s+(?:up|for)\s+(.+)/,
      /\bfind\s+(?:me\s+)?(.+)/,
      /\bgoogle\s+(?:for\s+)?(.+)/,
    ],
    handler: (lower, ctx) => {
      const m =
        lower.match(/\bsearch\s+(?:for\s+)?(.+)/) ??
        lower.match(/\blook\s+(?:up|for)\s+(.+)/) ??
        lower.match(/\bfind\s+(?:me\s+)?(.+)/) ??
        lower.match(/\bgoogle\s+(?:for\s+)?(.+)/);
      const query = m?.[1]?.trim() ?? lower;
      const effectiveSite = ctx.lastSite ?? null;
      const { url, siteName } = buildSearchUrl(query, effectiveSite);
      const contextNote =
        effectiveSite && effectiveSite !== "google"
          ? ` (in ${siteName} — your current context)`
          : "";
      return {
        action: "open",
        target: url,
        ...(effectiveSite ? { siteName: effectiveSite } : {}),
        label: `Search${contextNote}: ${query}`,
        response: `Searching ${siteName} for "${query}".`,
        confidence: 0.91,
      };
    },
  },

  // Navigate to a place / directions
  {
    patterns: [
      /\bnavigate\s+to\s+(.+)/,
      /\bdirections?\s+to\s+(.+)/,
      /\bhow\s+to\s+get\s+to\s+(.+)/,
      /\bshow\s+me\s+(.+)\s+on\s+(?:the\s+)?map\b/,
    ],
    handler: (lower) => {
      const m =
        lower.match(/\bnavigate\s+to\s+(.+)/) ??
        lower.match(/\bdirections?\s+to\s+(.+)/) ??
        lower.match(/\bhow\s+to\s+get\s+to\s+(.+)/) ??
        lower.match(/\bshow\s+me\s+(.+)\s+on\s+(?:the\s+)?map\b/);
      const place = m?.[1]?.trim() ?? lower;
      return {
        action: "open",
        target: `https://maps.google.com/maps?q=${encodeURIComponent(place)}`,
        siteName: "maps",
        label: `Navigate to ${place}`,
        response: `Opening directions to "${place}".`,
        confidence: 0.94,
      };
    },
  },

  // Weather
  {
    patterns: [
      /\bweather\s+in\s+(.+)/,
      /\bweather\s+(?:for|at)\s+(.+)/,
      /\bwhat(?:'s| is)\s+the\s+weather\s+(?:in|at)\s+(.+)/,
    ],
    handler: (lower) => {
      const m =
        lower.match(/\bweather\s+in\s+(.+)/) ??
        lower.match(/\bweather\s+(?:for|at)\s+(.+)/) ??
        lower.match(/\bwhat(?:'s| is)\s+the\s+weather\s+(?:in|at)\s+(.+)/);
      const place = m?.[1]?.trim() ?? "india";
      return {
        action: "open",
        target: `https://google.com/search?q=weather+${encodeURIComponent(place)}`,
        label: `Weather in ${place}`,
        response: `Checking weather in "${place}".`,
        confidence: 0.94,
      };
    },
  },

  // Named site opens
  {
    patterns: KNOWN_SITE_KEYS.map((k) => new RegExp(`\\b(?:open\\s+)?${k}\\b`)),
    handler: (lower) => {
      const site =
        KNOWN_SITE_KEYS.find((k) => new RegExp(`\\b(?:open\\s+)?${k}\\b`).test(lower)) ??
        "google";
      return {
        action: "open",
        target: SITE_MAP[site],
        label: `Open ${site.charAt(0).toUpperCase() + site.slice(1)}`,
        response: `Opening ${site}.`,
        siteName: site,
        confidence: 0.95,
      };
    },
  },

  // Generic "open <domain/word>"
  {
    patterns: [/\bopen\s+(.+)/],
    handler: (lower) => {
      const m = lower.match(/\bopen\s+(.+)/);
      const raw = (m?.[1] ?? lower).trim();
      const cleaned = raw.replace(/\s+/g, "");
      const candidate = /^https?:\/\//i.test(cleaned)
        ? cleaned
        : cleaned.includes(".")
          ? `https://${cleaned}`
          : `https://${cleaned}.com`;

      if (!isSafeHttpUrl(candidate)) {
        return {
          action: "unknown",
          target: raw,
          label: "Invalid URL",
          response: `Blocked unsafe or invalid target: "${raw}".`,
          confidence: 0.2,
        };
      }

      return {
        action: "open",
        target: candidate,
        label: `Open ${raw}`,
        response: `Opening ${raw}.`,
        confidence: 0.85,
      };
    },
  },
];

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
export function parseCommand(
  transcript: string,
  context: CommandContext = {},
): CommandResult {
  const rawTrimmed = transcript.trim();

  // Preserve verbatim text for dictation commands before noise-word stripping
  const dictationMatch = rawTrimmed.match(/^(?:please\s+)?(?:type|dictate|write)\s+(.+)$/i);
  if (dictationMatch) {
    const text = dictationMatch[1].trim();
    if (text.length > 0) {
      return {
        action: "system",
        target: `type:${text}`,
        label: `Type: ${text}`,
        response: `Typing "${text}" into active window.`,
        confidence: 0.96,
      };
    }
  }

  const normalized = normalizeTranscript(transcript);

  if (!normalized) {
    return {
      action: "unknown",
      target: transcript,
      label: "Empty Command",
      response: "No command detected.",
      confidence: 0.0,
    };
  }

  for (const rule of RULES) {
    for (const pattern of rule.patterns) {
      if (pattern.test(normalized)) {
        return rule.handler(normalized, context);
      }
    }
  }

  return {
    action: "unknown",
    target: transcript,
    label: "Unknown Command",
    response: `Command not recognized: "${transcript}".`,
    confidence: 0.2,
  };
}

export const COMMAND_EXAMPLES: readonly string[] = [
  "go back / go forward / refresh",
  "new tab / close tab",
  "scroll down / scroll up / scroll to top / scroll to bottom",
  "click / select all / copy / paste",
  "zoom in / zoom out / reset zoom / fullscreen",
  "play / pause / mute / unmute / volume up / volume down",
  "what time → answers in IST (Indian Standard Time)",
  "what date → answers in India date format",
  "Indian currency / dollar to rupees",
  "capital of India / population of India",
  "open youtube / open github / open gmail / open chatgpt",
  "open netflix / open spotify / open whatsapp / open telegram",
  "open zomato / open swiggy / open flipkart / open paytm",
  "open notion / open figma / open canva / open zoom / open meet",
  "search for [anything] → uses current site context (e.g. YouTube, Amazon)",
  "search for [X] in youtube / search for [X] on amazon",
  "look up [X] / find me [X] / google for [X]",
  "navigate to [place] / directions to [place]",
  "weather in [city]",
  "play [song] on spotify / play [video] on youtube",
  "open [any website]",
  "clear logs / export logs / show settings / show commands / help",
  "start simulation / stop simulation / toggle simulation",
  "enable voice / disable voice / toggle voice / toggle bio-trigger",
  "trigger emg / trigger blink / heart rate / signal strength",
  "show all logs / bio logs / voice logs / command logs / system logs",
  "open notepad / open calculator / open vs code / open chrome / open terminal",
  "open downloads / open documents / open desktop / open pictures",
  "brightness up / brightness down / set brightness to 70",
  "next track / previous track / set volume to 50 / volume level / mute / unmute",
  "type [text] / press enter / undo / redo / save file",
  "switch window / minimize window / close window / show desktop",
  "take screenshot / lock screen / sleep laptop / cancel shutdown",
  "battery status / cpu usage / ram usage / disk space",
  "reset context",
  "stop listening / stop / stop mic",
];
