export interface CommandResult {
  action: string;
  target: string;
  response: string;
  /** Human-readable label shown in the UI */
  label: string;
  /** Site key (e.g. "youtube") when the command opened a known site */
  siteName?: string;
}

export interface CommandContext {
  /** Last known site opened, e.g. "youtube" — used for context-aware search */
  lastSite?: string | null;
}

// ---------------------------------------------------------------------------
// Alias groups — any phrase in a group triggers the same command
// ---------------------------------------------------------------------------
type CommandRule = {
  patterns: RegExp[];
  handler: (lower: string, ctx: CommandContext) => CommandResult;
};

// Sites we know how to open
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

// Site-specific search URL templates ({q} replaced by encoded query)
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

function buildSearchUrl(query: string, site: string | null | undefined): { url: string; siteName: string } {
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

const RULES: CommandRule[] = [
  // ── Navigation ──────────────────────────────────────────────────────────
  {
    patterns: [/\bgo\s+back\b/, /\bback\b/, /\bprevious\s+page\b/],
    handler: () => ({
      action: "navigate",
      target: "back",
      label: "Go Back",
      response: "Navigating back.",
    }),
  },
  {
    patterns: [/\bgo\s+forward\b/, /\bforward\b/, /\bnext\s+page\b/],
    handler: () => ({
      action: "navigate",
      target: "forward",
      label: "Go Forward",
      response: "Navigating forward.",
    }),
  },
  {
    patterns: [/\brefresh\b/, /\breload\b/, /\brefresh\s+page\b/],
    handler: () => ({
      action: "navigate",
      target: "refresh",
      label: "Refresh Page",
      response: "Refreshing the page.",
    }),
  },
  {
    patterns: [/\bnew\s+tab\b/, /\bopen\s+new\s+tab\b/],
    handler: () => ({
      action: "tab",
      target: "new",
      label: "New Tab",
      response: "Opening a new tab.",
    }),
  },
  {
    patterns: [/\bclose\s+tab\b/],
    handler: () => ({
      action: "tab",
      target: "close",
      label: "Close Tab",
      response: "Closing the current tab.",
    }),
  },

  // ── Scroll ───────────────────────────────────────────────────────────────
  {
    patterns: [/\bscroll\s+to\s+top\b/, /\bjump\s+to\s+top\b/, /\btop\s+of\s+(?:the\s+)?page\b/],
    handler: () => ({
      action: "scroll",
      target: "top",
      label: "Scroll to Top",
      response: "Scrolling to top.",
    }),
  },
  {
    patterns: [/\bscroll\s+to\s+bottom\b/, /\bjump\s+to\s+bottom\b/, /\bbottom\s+of\s+(?:the\s+)?page\b/],
    handler: () => ({
      action: "scroll",
      target: "bottom",
      label: "Scroll to Bottom",
      response: "Scrolling to bottom.",
    }),
  },
  {
    patterns: [/\bscroll\s+down\b/, /\bpage\s+down\b/, /\bmove\s+down\b/, /\bgo\s+down\b/],
    handler: () => ({
      action: "scroll",
      target: "down",
      label: "Scroll Down",
      response: "Scrolling down.",
    }),
  },
  {
    patterns: [/\bscroll\s+up\b/, /\bpage\s+up\b/, /\bmove\s+up\b/, /\bgo\s+up\b/],
    handler: () => ({
      action: "scroll",
      target: "up",
      label: "Scroll Up",
      response: "Scrolling up.",
    }),
  },

  // ── Text / clipboard ──────────────────────────────────────────────────────
  {
    patterns: [/\bselect\s+all\b/, /\bhighlight\s+all\b/],
    handler: () => ({
      action: "selectAll",
      target: "document",
      label: "Select All",
      response: "Selecting all.",
    }),
  },
  {
    patterns: [/\bcopy\b/],
    handler: () => ({
      action: "copy",
      target: "selection",
      label: "Copy",
      response: "Copying selection.",
    }),
  },
  {
    patterns: [/\bpaste\b/],
    handler: () => ({
      action: "paste",
      target: "cursor",
      label: "Paste",
      response: "Paste dispatched.",
    }),
  },
  {
    patterns: [/\bclick\b/, /\bpress\b/, /\btap\b/],
    handler: () => ({
      action: "click",
      target: "focused",
      label: "Click",
      response: "Click dispatched.",
    }),
  },

  // ── Zoom ─────────────────────────────────────────────────────────────────
  {
    patterns: [/\bzoom\s+in\b/, /\bmake\s+(?:it\s+)?bigger\b/, /\bincrease\s+zoom\b/],
    handler: () => ({
      action: "zoom",
      target: "in",
      label: "Zoom In",
      response: "Zooming in.",
    }),
  },
  {
    patterns: [/\bzoom\s+out\b/, /\bmake\s+(?:it\s+)?smaller\b/, /\bdecrease\s+zoom\b/],
    handler: () => ({
      action: "zoom",
      target: "out",
      label: "Zoom Out",
      response: "Zooming out.",
    }),
  },
  {
    patterns: [/\breset\s+zoom\b/, /\bdefault\s+zoom\b/],
    handler: () => ({
      action: "zoom",
      target: "reset",
      label: "Reset Zoom",
      response: "Resetting zoom.",
    }),
  },
  {
    patterns: [/\bfull\s*screen\b/, /\bfullscreen\b/, /\bmaximize\b/],
    handler: () => ({
      action: "fullscreen",
      target: "toggle",
      label: "Toggle Fullscreen",
      response: "Toggling fullscreen.",
    }),
  },

  // ── Play on Spotify / YouTube ─────────────────────────────────────────────
  // MUST be before the generic /\bplay\b/ rule — otherwise "play X on youtube"
  // matches the generic play rule first and never reaches this handler.
  {
    patterns: [
      /\bplay\s+(.+?)\s+on\s+spotify\b/,
      /\bplay\s+(.+?)\s+on\s+youtube\b/,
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
      };
    },
  },

  // ── Media ────────────────────────────────────────────────────────────────
  {
    patterns: [/\bvolume\s+up\b/, /\blouder\b/, /\bincrease\s+volume\b/, /\bturn\s+(?:it\s+)?up\b/],
    handler: () => ({
      action: "media",
      target: "volume_up",
      label: "Volume Up",
      response: "Increasing volume.",
    }),
  },
  {
    patterns: [/\bvolume\s+down\b/, /\bquieter\b/, /\bdecrease\s+volume\b/, /\bturn\s+(?:it\s+)?down\b/],
    handler: () => ({
      action: "media",
      target: "volume_down",
      label: "Volume Down",
      response: "Decreasing volume.",
    }),
  },
  {
    patterns: [/\bunmute\b/],
    handler: () => ({
      action: "media",
      target: "unmute",
      label: "Unmute",
      response: "Unmuting audio.",
    }),
  },
  {
    patterns: [/\bmute\b/, /\bsilence\b/],
    handler: () => ({
      action: "media",
      target: "mute",
      label: "Mute",
      response: "Muting audio.",
    }),
  },
  {
    patterns: [/\bplay\b/, /\bresume\b/],
    handler: () => ({
      action: "media",
      target: "play",
      label: "Play",
      response: "Playing media.",
    }),
  },
  {
    patterns: [/\bpause\b/, /\bfreeze\b/],
    handler: () => ({
      action: "media",
      target: "pause",
      label: "Pause",
      response: "Pausing media.",
    }),
  },

  // ── Time & info (India / IST) ──────────────────────────────────────────────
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
        hour: "2-digit", minute: "2-digit", second: "2-digit",
        timeZone: "Asia/Kolkata", hour12: true,
      });
      return { action: "info", target: "time", label: "What Time (IST)", response: `Current time in India (IST): ${t}.` };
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
        weekday: "long", year: "numeric", month: "long", day: "numeric",
        timeZone: "Asia/Kolkata",
      });
      return { action: "info", target: "date", label: "What Date", response: `Today in India is ${d}.` };
    },
  },
  {
    patterns: [
      /\bcurrency\s+of\s+india\b/,
      /\bindian\s+currency\b/,
      /\bwhat\s+is\s+(?:the\s+)?(?:currency|money)\s+(?:used\s+)?in\s+india\b/,
    ],
    handler: () => ({
      action: "info", target: "currency",
      label: "Indian Currency",
      response: "The currency of India is the Indian Rupee (₹), currency code INR.",
    }),
  },
  {
    patterns: [
      /\bdollar\s+to\s+rupees?\b/,
      /\busd\s+to\s+inr\b/,
      /\b1\s+dollar\b/,
      /\bone\s+dollar\b/,
    ],
    handler: () => ({
      action: "info", target: "exchange_rate",
      label: "USD to INR",
      response: "1 US Dollar is approximately ₹83–85 Indian Rupees. For the live rate, check Google Finance or your bank.",
    }),
  },
  {
    patterns: [
      /\bcapital\s+of\s+india\b/,
      /\bwhat\s+is\s+(?:the\s+)?capital\s+of\s+india\b/,
    ],
    handler: () => ({
      action: "info", target: "capital",
      label: "Capital of India",
      response: "The capital of India is New Delhi.",
    }),
  },
  {
    patterns: [
      /\bpopulation\s+of\s+india\b/,
      /\bhow\s+many\s+people\s+(?:are\s+(?:there\s+)?)?in\s+india\b/,
    ],
    handler: () => ({
      action: "info", target: "population",
      label: "India Population",
      response: "India's population is approximately 1.44 billion, making it the most populous country in the world.",
    }),
  },

  // ── Dashboard-specific ────────────────────────────────────────────────────
  {
    patterns: [/\bclear\s+log[s]?\b/, /\breset\s+log[s]?\b/, /\bwipe\s+log[s]?\b/],
    handler: () => ({
      action: "dashboard",
      target: "clear_logs",
      label: "Clear Logs",
      response: "Clearing activity logs.",
    }),
  },
  {
    patterns: [/\bshow\s+setting[s]?\b/, /\bopen\s+setting[s]?\b/],
    handler: () => ({
      action: "dashboard",
      target: "show_settings",
      label: "Show Settings",
      response: "Showing settings panel.",
    }),
  },
  {
    patterns: [/\btoggle\s+sim(?:ulation)?\b/, /\bstart\s+sim(?:ulation)?\b/, /\bstop\s+sim(?:ulation)?\b/],
    handler: () => ({
      action: "dashboard",
      target: "toggle_sim",
      label: "Toggle Simulation",
      response: "Toggling biosignal simulation.",
    }),
  },
  {
    patterns: [/\btoggle\s+voice\b/, /\benable\s+voice\b/, /\bdisable\s+voice\b/],
    handler: () => ({
      action: "dashboard",
      target: "toggle_voice",
      label: "Toggle Voice",
      response: "Toggling voice system.",
    }),
  },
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
    }),
  },

  // ── Context-aware search: "search in <site>" ─────────────────────────────
  // Must come BEFORE generic search and BEFORE generic site opens
  {
    patterns: [
      /\bsearch\s+(?:for\s+)?(.+?)\s+(?:in|on)\s+(youtube|amazon|flipkart|reddit|github|twitter|netflix|spotify|linkedin|stackoverflow|wikipedia|google|maps|news)\b/,
      /\blook\s+(?:up|for)\s+(.+?)\s+(?:in|on)\s+(youtube|amazon|flipkart|reddit|github|twitter)\b/,
    ],
    handler: (lower) => {
      const m =
        lower.match(/\bsearch\s+(?:for\s+)?(.+?)\s+(?:in|on)\s+(\w+)\b/) ??
        lower.match(/\blook\s+(?:up|for)\s+(.+?)\s+(?:in|on)\s+(\w+)\b/);
      const query = m?.[1]?.trim() ?? lower;
      const site = m?.[2]?.trim() ?? null;
      const { url, siteName } = buildSearchUrl(query, site);
      return {
        action: "open",
        target: url,
        siteName: site ?? undefined,
        label: `Search ${siteName}: ${query}`,
        response: `Searching ${siteName} for "${query}".`,
      };
    },
  },

  // ── Generic search (uses lastSite context if available) ──────────────────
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
      const contextNote = effectiveSite && effectiveSite !== "google"
        ? ` (in ${siteName} — your current context)`
        : "";
      return {
        action: "open",
        target: url,
        siteName: effectiveSite ?? undefined,
        label: `Search${contextNote}: ${query}`,
        response: `Searching ${siteName} for "${query}".`,
      };
    },
  },

  // ── Navigate to a place / directions ────────────────────────────────────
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
        label: `Navigate to ${place}`,
        response: `Opening directions to "${place}".`,
      };
    },
  },

  // ── Weather ──────────────────────────────────────────────────────────────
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
      };
    },
  },

  // ── Named site opens ──────────────────────────────────────────────────────
  {
    patterns: Object.keys(SITE_MAP).map((k) => new RegExp(`\\b(?:open\\s+)?${k}\\b`)),
    handler: (lower) => {
      const matched = Object.keys(SITE_MAP).find((k) =>
        new RegExp(`\\b(?:open\\s+)?${k}\\b`).test(lower),
      );
      const site = matched ?? "google";
      return {
        action: "open",
        target: SITE_MAP[site],
        label: `Open ${site.charAt(0).toUpperCase() + site.slice(1)}`,
        response: `Opening ${site}.`,
        siteName: site,
      };
    },
  },

  // ── Generic "open <url/word>" ──────────────────────────────────────────
  {
    patterns: [/\bopen\s+(.+)/],
    handler: (lower) => {
      const m = lower.match(/\bopen\s+(.+)/);
      const raw = m?.[1]?.trim() ?? lower;
      const target = raw.includes(".")
        ? `https://${raw}`
        : `https://${raw}.com`;
      return {
        action: "open",
        target,
        label: `Open ${raw}`,
        response: `Opening ${raw}.`,
      };
    },
  },
];

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
export function processCommand(transcript: string, context: CommandContext = {}): CommandResult {
  const lower = transcript.toLowerCase().trim();

  for (const rule of RULES) {
    for (const pattern of rule.patterns) {
      if (pattern.test(lower)) {
        return rule.handler(lower, context);
      }
    }
  }

  return {
    action: "unknown",
    target: transcript,
    label: "Unknown Command",
    response: `Command not recognized: "${transcript}".`,
  };
}

export function executeCommand(result: CommandResult): void {
  switch (result.action) {
    case "navigate":
      if (result.target === "back") history.back();
      else if (result.target === "forward") history.forward();
      else if (result.target === "refresh") location.reload();
      break;
    case "tab":
      // "new" is handled by the dashboard URLLaunchCard (user must click — popup blockers
      // treat programmatic anchor clicks identically to window.open inside iframes).
      if (result.target === "close") window.close();
      break;
    case "scroll":
      if (result.target === "top") window.scrollTo({ top: 0, behavior: "smooth" });
      else if (result.target === "bottom") window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
      else window.scrollBy({ top: result.target === "down" ? 400 : -400, behavior: "smooth" });
      break;
    case "click":
      (document.activeElement as HTMLElement)?.click?.();
      break;
    case "selectAll":
      document.execCommand("selectAll");
      break;
    case "copy":
      document.execCommand("copy");
      break;
    case "paste":
      document.execCommand("paste");
      break;
    case "zoom": {
      const el = document.documentElement;
      const cur = parseFloat((el as HTMLElement & { style: CSSStyleDeclaration & { zoom?: string } }).style.zoom || "1");
      const snap = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
      const idx = snap.findIndex((v) => v >= cur - 0.01);
      let nxt = 1;
      if (result.target === "in") nxt = snap[Math.min((idx < 0 ? snap.length - 1 : idx) + 1, snap.length - 1)] ?? 1.1;
      else if (result.target === "out") nxt = snap[Math.max((idx < 0 ? 0 : idx) - 1, 0)] ?? 0.9;
      (el as HTMLElement & { style: CSSStyleDeclaration & { zoom?: string } }).style.zoom = String(nxt);
      break;
    }
    case "fullscreen":
      if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => null);
      else document.exitFullscreen().catch(() => null);
      break;
    case "media": {
      const video = document.querySelector("video") as HTMLVideoElement | null;
      const audio = document.querySelector("audio") as HTMLAudioElement | null;
      const media = video ?? audio;
      if (result.target === "play") media?.play();
      else if (result.target === "pause") media?.pause();
      else if (result.target === "mute" && media) media.muted = true;
      else if (result.target === "unmute" && media) media.muted = false;
      else if (result.target === "volume_up" && media) media.volume = Math.min(1, media.volume + 0.1);
      else if (result.target === "volume_down" && media) media.volume = Math.max(0, media.volume - 0.1);
      break;
    }
    case "open":
      // URL opening is handled exclusively by the dashboard URLLaunchCard.
      // Programmatic clicks are blocked by popup blockers inside iframes;
      // the card requires a real user click which always works.
      break;
    case "info":
      // Response text is shown in the UI — no DOM action needed
      break;
    case "dashboard":
      // Handled by the dashboard component via the action string
      break;
    case "voice":
      // Handled by the dashboard component
      break;
    default:
      break;
  }
}

/** Returns a flat list of all supported command examples for the help panel */
export const COMMAND_EXAMPLES: string[] = [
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
  "search for [anything]",
  "open [any website]",
  "clear logs / show settings / toggle simulation / toggle voice",
  "stop listening / stop / stop mic",
];
