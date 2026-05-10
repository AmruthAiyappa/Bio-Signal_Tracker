export interface CommandResult {
  action: string;
  target: string;
  response: string;
  /** Human-readable label shown in the UI */
  label: string;
}

// ---------------------------------------------------------------------------
// Alias groups — any phrase in a group triggers the same command
// ---------------------------------------------------------------------------
type CommandRule = {
  patterns: RegExp[];
  handler: (lower: string) => CommandResult;
};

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
};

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

  // ── Scrolling ────────────────────────────────────────────────────────────
  {
    patterns: [
      /\bscroll\s+down\b/,
      /\bpage\s+down\b/,
      /\bmove\s+down\b/,
      /\bgo\s+down\b/,
    ],
    handler: () => ({
      action: "scroll",
      target: "down",
      label: "Scroll Down",
      response: "Scrolling down.",
    }),
  },
  {
    patterns: [
      /\bscroll\s+up\b/,
      /\bpage\s+up\b/,
      /\bmove\s+up\b/,
      /\bgo\s+up\b/,
    ],
    handler: () => ({
      action: "scroll",
      target: "up",
      label: "Scroll Up",
      response: "Scrolling up.",
    }),
  },
  {
    patterns: [/\bscroll\s+to\s+top\b/, /\bgo\s+to\s+top\b/, /\bjump\s+to\s+top\b/, /\btop\s+of\s+page\b/],
    handler: () => ({
      action: "scroll",
      target: "top",
      label: "Scroll to Top",
      response: "Jumping to the top.",
    }),
  },
  {
    patterns: [/\bscroll\s+to\s+bottom\b/, /\bgo\s+to\s+bottom\b/, /\bjump\s+to\s+bottom\b/, /\bbottom\s+of\s+page\b/],
    handler: () => ({
      action: "scroll",
      target: "bottom",
      label: "Scroll to Bottom",
      response: "Jumping to the bottom.",
    }),
  },

  // ── Click & select ────────────────────────────────────────────────────────
  {
    patterns: [/\bclick\b/, /\bpress\b/, /\bselect\b/, /\btap\b/],
    handler: () => ({
      action: "click",
      target: "focused",
      label: "Click",
      response: "Click dispatched on focused element.",
    }),
  },
  {
    patterns: [/\bselect\s+all\b/, /\bhighlight\s+all\b/],
    handler: () => ({
      action: "selectAll",
      target: "document",
      label: "Select All",
      response: "Selecting all content.",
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

  // ── Zoom & display ────────────────────────────────────────────────────────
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
    patterns: [/\breset\s+zoom\b/, /\bdefault\s+zoom\b/, /\bzoom\s+reset\b/],
    handler: () => ({
      action: "zoom",
      target: "reset",
      label: "Reset Zoom",
      response: "Resetting zoom to 100%.",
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

  // ── Media ─────────────────────────────────────────────────────────────────
  {
    patterns: [/\bplay\b/, /\bresume\b/],
    handler: () => ({
      action: "media",
      target: "play",
      label: "Play",
      response: "Resuming media.",
    }),
  },
  {
    patterns: [/\bpause\b/, /\bstop\s+(?:playing|music|video)\b/],
    handler: () => ({
      action: "media",
      target: "pause",
      label: "Pause",
      response: "Pausing media.",
    }),
  },
  {
    patterns: [/\bmute\b/, /\bsilence\b/, /\bturn\s+off\s+sound\b/],
    handler: () => ({
      action: "media",
      target: "mute",
      label: "Mute",
      response: "Muting audio.",
    }),
  },
  {
    patterns: [/\bunmute\b/, /\bturn\s+(?:on|up)\s+sound\b/],
    handler: () => ({
      action: "media",
      target: "unmute",
      label: "Unmute",
      response: "Unmuting audio.",
    }),
  },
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

  // ── Time & info ───────────────────────────────────────────────────────────
  {
    patterns: [/\bwhat\s+time\b/, /\bcurrent\s+time\b/, /\btell\s+me\s+the\s+time\b/],
    handler: () => {
      const t = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
      return { action: "info", target: "time", label: "What Time", response: `Current time: ${t}.` };
    },
  },
  {
    patterns: [/\bwhat\s+(?:is\s+the\s+)?date\b/, /\btoday(?:'s)?\s+date\b/, /\btell\s+me\s+the\s+date\b/],
    handler: () => {
      const d = new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
      return { action: "info", target: "date", label: "What Date", response: `Today is ${d}.` };
    },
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
      response: "Scrolling to settings panel.",
    }),
  },
  {
    patterns: [/\btoggle\s+(?:biosignal\s+)?sim(?:ulation)?\b/, /\btoggle\s+simulation\b/],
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
    ],
    handler: () => ({
      action: "voice",
      target: "idle",
      label: "Stop Listening",
      response: "Returning voice interface to idle.",
    }),
  },

  // ── Search ─────────────────────────────────────────────────────────────
  {
    patterns: [/\bsearch\s+(?:for\s+)?(.+)/],
    handler: (lower) => {
      const m = lower.match(/\bsearch\s+(?:for\s+)?(.+)/);
      const query = m?.[1]?.trim() ?? lower;
      return {
        action: "open",
        target: `https://google.com/search?q=${encodeURIComponent(query)}`,
        label: `Search: ${query}`,
        response: `Searching Google for "${query}".`,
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
export function processCommand(transcript: string): CommandResult {
  const lower = transcript.toLowerCase().trim();

  for (const rule of RULES) {
    for (const pattern of rule.patterns) {
      if (pattern.test(lower)) {
        return rule.handler(lower);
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
      if (result.target === "new") window.open("about:blank", "_blank");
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
    case "zoom":
      if (result.target === "in") document.body.style.zoom = String(Math.min(2, (parseFloat(document.body.style.zoom || "1")) + 0.1));
      else if (result.target === "out") document.body.style.zoom = String(Math.max(0.5, (parseFloat(document.body.style.zoom || "1")) - 0.1));
      else document.body.style.zoom = "1";
      break;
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
      window.open(result.target, "_blank", "noopener,noreferrer");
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
  "what time / what date",
  "open youtube / open github / open gmail / open chatgpt",
  "open netflix / open spotify / open wikipedia / open replit",
  "search for [anything]",
  "open [any website]",
  "clear logs / show settings / toggle simulation / toggle voice",
  "stop listening",
];
