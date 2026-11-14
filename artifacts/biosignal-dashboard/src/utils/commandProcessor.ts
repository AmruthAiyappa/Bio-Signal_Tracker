export interface CommandResult {
  action: string;
  target: string;
  response: string;
  /** Human-readable label shown in the UI */
  label: string;
  /** Site key (e.g. "youtube") when the command opened a known site */
  siteName?: string;
  /** Optional parameter for accessibility inputs */
  param?: string;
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

export function getSafeIframeDoc(iframe?: HTMLIFrameElement | null): Document {
  if (!iframe) return document;
  try {
    return iframe.contentDocument || iframe.contentWindow?.document || document;
  } catch {
    return document;
  }
}

export function getSafeIframeWin(iframe?: HTMLIFrameElement | null): Window {
  if (!iframe) return window;
  try {
    return (iframe.contentWindow as Window) || window;
  } catch {
    return window;
  }
}

// Sites we know how to open
const SITE_MAP: Record<string, string> = {
  youtube: "internal:youtube",
  google: "https://www.google.com/webhp?igu=1",
  github: "https://github.com",
  gmail: "https://mail.google.com",
  wikipedia: "https://wikipedia.org",
  chatgpt: "https://chat.openai.com",
  netflix: "https://netflix.com",
  spotify: "internal:spotify",
  reddit: "https://reddit.com",
  twitter: "https://twitter.com",
  instagram: "https://instagram.com",
  linkedin: "https://linkedin.com",
  maps: "https://maps.google.com/maps?q=nearest+places&t=&z=14&ie=UTF8&iwloc=&output=embed",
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
  youtube: "internal:youtube?q={q}",
  spotify: "internal:spotify?q={q}",
  google: "internal:google?q={q}",
  amazon: "https://amazon.com/s?k={q}",
  flipkart: "https://flipkart.com/search?q={q}",
  reddit: "https://reddit.com/search/?q={q}",
  github: "https://github.com/search?q={q}",
  twitter: "https://twitter.com/search?q={q}",
  netflix: "https://netflix.com/search?q={q}",
  linkedin: "https://linkedin.com/search/results/all/?keywords={q}",
  stackoverflow: "https://stackoverflow.com/search?q={q}",
  wikipedia: "https://en.wikipedia.org/wiki/Special:Search?search={q}",
  maps: "https://maps.google.com/maps?q={q}&t=&z=14&ie=UTF8&iwloc=&output=embed",
  news: "https://news.google.com/search?q={q}",
};

function buildSearchUrl(query: string, site: string | null | undefined): { url: string; siteName: string } {
  if (site === "youtube") {
    return {
      url: `internal:youtube?q=${encodeURIComponent(query)}`,
      siteName: "YouTube",
    };
  }
  if (site === "spotify") {
    return {
      url: `internal:spotify?q=${encodeURIComponent(query)}`,
      siteName: "Spotify",
    };
  }
  if (site === "google" || !site) {
    return {
      url: `internal:google?q=${encodeURIComponent(query)}`,
      siteName: "Google",
    };
  }
  if (site && SITE_SEARCH_MAP[site]) {
    return {
      url: SITE_SEARCH_MAP[site].replace("{q}", encodeURIComponent(query)),
      siteName: site.charAt(0).toUpperCase() + site.slice(1),
    };
  }
  return {
    url: `internal:google?q=${encodeURIComponent(query)}`,
    siteName: "Google",
  };
}

const RULES: CommandRule[] = [
  // ── Disabled Accessibility Controls ──────────────────────────────────────────
  {
    patterns: [/\bshow\s+(?:clickable\s+)?(?:numbers|links|badges|overlay)\b/, /\bdisplay\s+(?:clickable\s+)?(?:numbers|links|badges|overlay)\b/],
    handler: () => ({
      action: "accessibility",
      target: "show_numbers",
      label: "Show Numbers Overlay",
      response: "Showing interactive link numbers, Sir.",
    }),
  },
  {
    patterns: [/\bhide\s+(?:clickable\s+)?(?:numbers|links|badges|overlay)\b/, /\bclear\s+(?:clickable\s+)?(?:numbers|links|badges|overlay)\b/, /\bremove\s+(?:clickable\s+)?(?:numbers|links|badges|overlay)\b/],
    handler: () => ({
      action: "accessibility",
      target: "hide_numbers",
      label: "Hide Numbers Overlay",
      response: "Hiding overlay numbers, Sir.",
    }),
  },
  {
    patterns: [
      /\b(?:click|select|press|choose|open|link|play|start|watch|listen\s+to)\s+(?:video\s+|song\s+|link\s+|item\s+|track\s+|number\s+|#)?(\d+)\b/,
      /\b(?:video|song|track|item|number)\s+(\d+)\b/,
      /\b(?:first|1st)\s+(?:video|song|track|item|link|result)\b/,
      /\b(?:second|2nd)\s+(?:video|song|track|item|link|result)\b/,
      /\b(?:third|3rd)\s+(?:video|song|track|item|link|result)\b/,
      /\b(?:fourth|4th)\s+(?:video|song|track|item|link|result)\b/,
      /\b(?:fifth|5th)\s+(?:video|song|track|item|link|result)\b/,
      /\b(?:sixth|6th)\s+(?:video|song|track|item|link|result)\b/,
      /\b(?:seventh|7th)\s+(?:video|song|track|item|link|result)\b/,
      /\b(?:eighth|8th)\s+(?:video|song|track|item|link|result)\b/,
      /\bplay\s+first\b/,
      /\bplay\s+second\b/,
      /\bplay\s+third\b/,
    ],
    handler: (lower) => {
      let num = "1";
      if (/\b(?:first|1st|play\s+first)\b/.test(lower)) num = "1";
      else if (/\b(?:second|2nd|play\s+second)\b/.test(lower)) num = "2";
      else if (/\b(?:third|3rd|play\s+third)\b/.test(lower)) num = "3";
      else if (/\b(?:fourth|4th)\b/.test(lower)) num = "4";
      else if (/\b(?:fifth|5th)\b/.test(lower)) num = "5";
      else if (/\b(?:sixth|6th)\b/.test(lower)) num = "6";
      else if (/\b(?:seventh|7th)\b/.test(lower)) num = "7";
      else if (/\b(?:eighth|8th)\b/.test(lower)) num = "8";
      else {
        const m = lower.match(/\b(?:click|select|press|choose|open|link|play|start|watch|listen\s+to|video|song|track|item|number|#)\s*(\d+)\b/);
        num = m?.[1] || "1";
      }
      return {
        action: "accessibility",
        target: "click_number",
        param: num,
        label: `Select Item ${num}`,
        response: `Playing item number ${num}, Sir.`,
      };
    },
  },
  {
    patterns: [/\b(?:type|write|insert|input)\s+(.+)\b/],
    handler: (lower) => {
      const m = lower.match(/\b(?:type|write|insert|input)\s+(.+)\b/);
      const text = m?.[1] || "";
      return {
        action: "accessibility",
        target: "type_text",
        param: text,
        label: `Type: ${text}`,
        response: `Typing "${text}" into the active field, Sir.`,
      };
    },
  },
  {
    patterns: [/\bpress\s+enter\b/, /\bhit\s+enter\b/],
    handler: () => ({
      action: "accessibility",
      target: "press_enter",
      label: "Press Enter Key",
      response: "Pressing Enter key, Sir.",
    }),
  },
  {
    patterns: [/\bpress\s+tab\b/, /\bhit\s+tab\b/],
    handler: () => ({
      action: "accessibility",
      target: "press_tab",
      label: "Press Tab Key",
      response: "Pressing Tab key, Sir.",
    }),
  },
  {
    patterns: [/\bpress\s+escape\b/, /\bhit\s+escape\b/],
    handler: () => ({
      action: "accessibility",
      target: "press_escape",
      label: "Press Escape Key",
      response: "Pressing Escape key, Sir.",
    }),
  },

  // ── Laptop System Controls (Jarvis Upgrade) ──────────────────────────────────
  {
    patterns: [/\b(?:close|exit|terminate|shutdown)\s+(notepad|calculator|paint|task\s+manager|explorer|command\s+prompt|cmd|terminal)\b/],
    handler: (lower) => {
      const match = lower.match(/\b(?:close|exit|terminate|shutdown)\s+(notepad|calculator|paint|task\s+manager|explorer|command\s+prompt|cmd|terminal)\b/);
      const app = match?.[1] || "";
      let target = "";
      let label = "";
      let response = "";
      if (app.includes("notepad")) {
        target = "close_notepad";
        label = "Close Notepad";
        response = "Closing Notepad, Sir.";
      } else if (app.includes("calculator")) {
        target = "close_calculator";
        label = "Close Calculator";
        response = "Terminating calculator process, Sir.";
      } else if (app.includes("paint")) {
        target = "close_paint";
        label = "Close Paint";
        response = "Closing MS Paint window, Sir.";
      } else if (app.includes("task")) {
        target = "close_taskmgr";
        label = "Close Task Manager";
        response = "Closing Task Manager, Sir.";
      } else {
        target = "close_cmd";
        label = "Close Terminal";
        response = "Closing terminal prompt, Sir.";
      }
      return { action: "system", target, label, response };
    },
  },
  {
    patterns: [/\b(?:check|query|how\s+is\s+the|status\s+of|what\s+is\s+the)\s+(?:cpu|processor|cpu\s+load|processor\s+load)\b/, /\bcpu\s+(?:load|usage|status|percentage)\b/],
    handler: () => ({
      action: "system",
      target: "query_cpu",
      label: "Check CPU Load",
      response: "Querying processor load, Sir.",
    }),
  },
  {
    patterns: [/\b(?:check|query|what\s+is\s+the)\s+(?:system\s+)?uptime\b/, /\buptime\s+check\b/],
    handler: () => ({
      action: "system",
      target: "query_uptime",
      label: "Check System Uptime",
      response: "Checking system boot runtime records, Sir.",
    }),
  },

  // ── Laptop System Controls (Jarvis Upgrade) ──────────────────────────────────
  {
    patterns: [
      /\b(?:raise|increase|turn\s+up|louder|boost|up)\s+(?:the\s+)?volume\b/,
      /\bvolume\s+up\b/,
      /\blouder\b/,
      /\bincrease\s+volume\b/,
      /\braise\s+volume\b/,
      /\bturn\s+(?:it\s+)?up\b/
    ],
    handler: () => ({
      action: "system",
      target: "volume_up",
      label: "System Volume Up",
      response: "Yes, Sir. Raising the volume.",
    }),
  },
  {
    patterns: [
      /\b(?:lower|decrease|turn\s+down|quieter|reduce|down)\s+(?:the\s+)?volume\b/,
      /\bvolume\s+down\b/,
      /\bquieter\b/,
      /\bdecrease\s+volume\b/,
      /\blower\s+volume\b/,
      /\bturn\s+(?:it\s+)?down\b/
    ],
    handler: () => ({
      action: "system",
      target: "volume_down",
      label: "System Volume Down",
      response: "Understood, Sir. Lowering the volume.",
    }),
  },
  {
    patterns: [/\bmute\b/, /\bunmute\b/, /\btoggle\s+mute\b/, /\bsilence\b/],
    handler: () => ({
      action: "system",
      target: "mute",
      label: "Mute Workstation",
      response: "Toggling system mute state, Sir.",
    }),
  },
  {
    patterns: [/\b(?:take|capture|grab)\s+(?:a\s+)?(?:screen\s*shot|screen|display)\b/, /\bscreen\s*shot\b/],
    handler: () => ({
      action: "system",
      target: "screenshot",
      label: "Capture Screenshot",
      response: "Capturing screenshot right away, Sir.",
    }),
  },
  {
    patterns: [/\b(?:raise|increase|turn\s+up|brighten)\s+(?:the\s+)?brightness\b/, /\bbrightness\s+up\b/, /\bbrighten\b/],
    handler: () => ({
      action: "system",
      target: "brightness_up",
      label: "Increase Brightness",
      response: "Yes, Sir. Raising display brightness.",
    }),
  },
  {
    patterns: [/\b(?:lower|decrease|turn\s+down|dim)\s+(?:the\s+)?brightness\b/, /\bbrightness\s+down\b/, /\bdim\b/],
    handler: () => ({
      action: "system",
      target: "brightness_down",
      label: "Decrease Brightness",
      response: "Of course, Sir. Dimming the display.",
    }),
  },
  {
    patterns: [/\block\s+(?:my\s+)?(?:laptop|screen|computer|workstation)\b/, /\bsecure\s+workstation\b/],
    handler: () => ({
      action: "system",
      target: "lock",
      label: "Secure Workstation",
      response: "Workstation secured, Sir. Locking display.",
    }),
  },
  {
    patterns: [/\bput\s+(?:my\s+)?(?:laptop|screen|computer)\s+to\s+sleep\b/, /\bgo\s+to\s+sleep\b/],
    handler: () => ({
      action: "system",
      target: "sleep",
      label: "Standby Mode",
      response: "Entering standby power state. Have a good evening, Sir.",
    }),
  },
  {
    patterns: [
      /\bopen\s+(notepad|calculator|paint|task\s+manager|explorer|command\s+prompt|cmd|terminal)\b/
    ],
    handler: (lower) => {
      const match = lower.match(/\bopen\s+(notepad|calculator|paint|task\s+manager|explorer|command\s+prompt|cmd|terminal)\b/);
      const app = match?.[1] || "";
      let target = "";
      let label = "";
      let response = "";
      if (app.includes("notepad")) {
        target = "open_notepad";
        label = "Launch Notepad";
        response = "Opening Notepad right away, Sir.";
      } else if (app.includes("calculator")) {
        target = "open_calculator";
        label = "Launch Calculator";
        response = "Understood. Initializing calculator program.";
      } else if (app.includes("paint")) {
        target = "open_paint";
        label = "Launch Paint";
        response = "Opening MS Paint, Sir.";
      } else if (app.includes("task")) {
        target = "open_taskmgr";
        label = "Launch Task Manager";
        response = "Opening Task Manager. Accessing process table, Sir.";
      } else if (app.includes("explorer")) {
        target = "open_explorer";
        label = "Launch File Explorer";
        response = "Opening File Explorer, Sir.";
      } else {
        target = "open_cmd";
        label = "Launch Terminal";
        response = "Opening command prompt terminal, Sir.";
      }
      return { action: "system", target, label, response };
    },
  },
  {
    patterns: [/\b(?:check|query|how\s+is\s+the|status\s+of|what\s+is\s+the)\s+battery\b/, /\bbattery\s+(?:level|status|percentage)\b/],
    handler: () => ({
      action: "system",
      target: "query_battery",
      label: "Check Battery Status",
      response: "Querying battery level, Sir.",
    }),
  },
  {
    patterns: [/\b(?:check|query|how\s+is\s+the|status\s+of|what\s+is\s+the)\s+(?:ram|memory|system\s+memory)\b/],
    handler: () => ({
      action: "system",
      target: "query_memory",
      label: "Check Memory Status",
      response: "Checking memory pool usage, Sir.",
    }),
  },

  // ── Navigation ──────────────────────────────────────────────────────────
  {
    patterns: [
      /\bgo\s+back\b/,
      /\bback\b/,
      /\bprevious\s+(?:page|tab)\b/,
      /\bback\s+page\b/,
    ],
    handler: () => ({
      action: "navigate",
      target: "back",
      label: "Go Back",
      response: "Navigating back, Sir.",
    }),
  },
  {
    patterns: [
      /\bgo\s+forward\b/,
      /\bforward\b/,
      /\bnext\s+(?:page|tab)\b/,
      /\bforward\s+page\b/,
    ],
    handler: () => ({
      action: "navigate",
      target: "forward",
      label: "Go Forward",
      response: "Navigating forward, Sir.",
    }),
  },
  {
    patterns: [
      /\brefresh\s+(?:tab|page)?\b/,
      /\breload\s+(?:tab|page)?\b/,
      /\brefresh\b/,
      /\breload\b/,
    ],
    handler: () => ({
      action: "navigate",
      target: "refresh",
      label: "Refresh Page",
      response: "Refreshing the active page, Sir.",
    }),
  },
  {
    patterns: [
      /\bnew\s+tab\b/,
      /\bopen\s+(?:new\s+)?tab\b/,
      /\bcreate\s+tab\b/,
    ],
    handler: () => ({
      action: "tab",
      target: "new",
      label: "New Tab",
      response: "Opening a new browsing tab, Sir.",
    }),
  },
  {
    patterns: [
      /\bclose\s+(?:tab|window)\b/,
      /\bexit\s+tab\b/,
    ],
    handler: () => ({
      action: "tab",
      target: "close",
      label: "Close Tab",
      response: "Closing the current tab, Sir.",
    }),
  },

  // ── Scroll ───────────────────────────────────────────────────────────────
  {
    patterns: [/\bscroll\s+to\s+top\b/, /\bjump\s+to\s+top\b/, /\btop\s+of\s+(?:the\s+)?page\b/, /^top$/],
    handler: () => ({
      action: "scroll",
      target: "top",
      label: "Scroll to Top",
      response: "Scrolling to top.",
    }),
  },
  {
    patterns: [/\bscroll\s+to\s+bottom\b/, /\bjump\s+to\s+bottom\b/, /\bbottom\s+of\s+(?:the\s+)?page\b/, /^bottom$/],
    handler: () => ({
      action: "scroll",
      target: "bottom",
      label: "Scroll to Bottom",
      response: "Scrolling to bottom.",
    }),
  },
  {
    patterns: [/\bscroll\s+down\b/, /\bpage\s+down\b/, /\bmove\s+down\b/, /\bgo\s+down\b/, /^down$/, /^scroll$/],
    handler: () => ({
      action: "scroll",
      target: "down",
      label: "Scroll Down",
      response: "Scrolling down.",
    }),
  },
  {
    patterns: [/\bscroll\s+up\b/, /\bpage\s+up\b/, /\bmove\s+up\b/, /\bgo\s+up\b/, /^up$/],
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

  // ── Search on Spotify ─────────────────────────────────────────────────────
  {
    patterns: [
      /\bsearch\s+(?:for\s+)?(.+?)\s+(?:in|on)\s+spotify\b/,
      /\bsearch\s+spotify\s+(?:for\s+)?(.+)\b/,
      /\blook\s+(?:up|for)\s+(.+?)\s+(?:in|on)\s+spotify\b/,
      /\bfind\s+(.+?)\s+on\s+spotify\b/,
    ],
    handler: (lower) => {
      const m =
        lower.match(/\bsearch\s+(?:for\s+)?(.+?)\s+(?:in|on)\s+spotify\b/) ??
        lower.match(/\bsearch\s+spotify\s+(?:for\s+)?(.+)\b/) ??
        lower.match(/\blook\s+(?:up|for)\s+(.+?)\s+(?:in|on)\s+spotify\b/) ??
        lower.match(/\bfind\s+(.+?)\s+on\s+spotify\b/);
      const query = m?.[1]?.trim() ?? "top hits";
      return {
        action: "open",
        target: `internal:spotify?q=${encodeURIComponent(query)}`,
        siteName: "spotify",
        label: `Search Spotify: ${query}`,
        response: `Searching Spotify for "${query}". You can select a track by number.`,
      };
    },
  },

  // ── Direct Play on Spotify ────────────────────────────────────────────────
  {
    patterns: [
      /\bplay\s+(.+?)\s+on\s+spotify\b/,
      /\bspotify\s+play\s+(.+)\b/,
      /\bplay\s+spotify\s+(.+)\b/,
    ],
    handler: (lower) => {
      const m =
        lower.match(/\bplay\s+(.+?)\s+on\s+spotify\b/) ??
        lower.match(/\bspotify\s+play\s+(.+)\b/) ??
        lower.match(/\bplay\s+spotify\s+(.+)\b/);
      const query = m?.[1]?.trim() ?? "top hits";
      return {
        action: "spotify_play",
        target: query,
        label: `Play Spotify: ${query}`,
        response: `Playing "${query}" on Spotify, Sir.`,
      };
    },
  },

  // ── Search on YouTube ─────────────────────────────────────────────────────
  {
    patterns: [
      /\bsearch\s+(?:for\s+)?(.+?)\s+(?:in|on)\s+youtube\b/,
      /\bsearch\s+youtube\s+(?:for\s+)?(.+)\b/,
      /\blook\s+(?:up|for)\s+(.+?)\s+(?:in|on)\s+youtube\b/,
      /\bfind\s+(.+?)\s+on\s+youtube\b/,
    ],
    handler: (lower) => {
      const m =
        lower.match(/\bsearch\s+(?:for\s+)?(.+?)\s+(?:in|on)\s+youtube\b/) ??
        lower.match(/\bsearch\s+youtube\s+(?:for\s+)?(.+)\b/) ??
        lower.match(/\blook\s+(?:up|for)\s+(.+?)\s+(?:in|on)\s+youtube\b/) ??
        lower.match(/\bfind\s+(.+?)\s+on\s+youtube\b/);
      const query = m?.[1]?.trim() ?? "trending";
      return {
        action: "open",
        target: `internal:youtube?q=${encodeURIComponent(query)}`,
        siteName: "youtube",
        label: `Search YouTube: ${query}`,
        response: `Searching YouTube for "${query}". You can pick a video by saying "click [number]".`,
      };
    },
  },

  // ── Direct Play on YouTube ────────────────────────────────────────────────
  {
    patterns: [
      /\bplay\s+(.+?)\s+on\s+youtube\b/,
      /\bplay\s+(.+?)\s+(?:song|music|video)\b/,
      /\bplay\s+song\s+(.+)\b/,
      /\bplay\s+video\s+(.+)\b/,
      /\bplay\s+(.+)\b/,
    ],
    handler: (lower) => {
      const m =
        lower.match(/\bplay\s+(.+?)\s+on\s+youtube\b/) ??
        lower.match(/\bplay\s+(.+?)\s+(?:song|music|video)\b/) ??
        lower.match(/\bplay\s+song\s+(.+)\b/) ??
        lower.match(/\bplay\s+video\s+(.+)\b/) ??
        lower.match(/\bplay\s+(.+)\b/);
      const query = m?.[1]?.trim() ?? lower;
      return {
        action: "youtube_play",
        target: query,
        label: `Play on YouTube: ${query}`,
        response: `Searching and playing "${query}" on YouTube, Sir.`,
      };
    },
  },

  // ── Media controls ────────────────────────────────────────────────────────
  {
    patterns: [/\bplay\b/, /\bresume\b/, /\bunpause\b/, /\bcontinue\s+video\b/, /\bplay\s+video\b/],
    handler: () => ({
      action: "media",
      target: "play",
      label: "Play Media",
      response: "Playing media.",
    }),
  },
  {
    patterns: [/\bpause\b/, /\bstop\s+video\b/],
    handler: () => ({
      action: "media",
      target: "pause",
      label: "Pause Media",
      response: "Pausing media.",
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

  // ── Generic search: defaults directly to Google Search ──────────────────
  {
    patterns: [
      /\bsearch\s+(?:for\s+)?(.+)/,
      /\blook\s+(?:up|for)\s+(.+)/,
      /\bfind\s+(?:me\s+)?(.+)/,
      /\bgoogle\s+(?:for\s+)?(.+)/,
    ],
    handler: (lower) => {
      const m =
        lower.match(/\bsearch\s+(?:for\s+)?(.+)/) ??
        lower.match(/\blook\s+(?:up|for)\s+(.+)/) ??
        lower.match(/\bfind\s+(?:me\s+)?(.+)/) ??
        lower.match(/\bgoogle\s+(?:for\s+)?(.+)/);
      const query = m?.[1]?.trim() ?? lower;
      const { url, siteName } = buildSearchUrl(query, "google");
      return {
        action: "open",
        target: url,
        siteName: "google",
        label: `Google Search: ${query}`,
        response: `Searching Google for "${query}", Sir.`,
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
        target: `https://maps.google.com/maps?q=${encodeURIComponent(place)}&t=&z=14&ie=UTF8&iwloc=&output=embed`,
        label: `Navigate to ${place}`,
        response: `Opening directions to "${place}", Sir.`,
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
export function processCommand(rawTranscript: string, context: CommandContext = {}): CommandResult {
  const transcript = rawTranscript.toLowerCase().replace(/[.,/#!$%^&*;:{}=\-_`~()?]/g, " ").replace(/\s+/g, " ").trim();
  const lower = transcript;
  const words = lower.split(" ").filter(Boolean);

  if (words.length === 0) {
    return {
      action: "unknown",
      target: "",
      label: "Empty Command",
      response: "Awaiting your command, Sir.",
    };
  }

  // ── High-Priority Substring Fast-Paths ──────────────────────────────────
  if (/\b(?:volume\s*up|louder|increase\s*volume|raise\s*volume|boost\s*volume|sound\s*up)\b/i.test(lower)) {
    return { action: "system", target: "volume_up", label: "Volume Up", response: "Yes, Sir. Raising the volume." };
  }
  if (/\b(?:volume\s*down|quieter|decrease\s*volume|lower\s*volume|reduce\s*volume|sound\s*down)\b/i.test(lower)) {
    return { action: "system", target: "volume_down", label: "Volume Down", response: "Understood. Lowering the volume." };
  }
  if (/\b(?:mute\s*(?:system|volume|sound)?|unmute\s*(?:system|volume|sound)?)\b/i.test(lower)) {
    return { action: "system", target: "mute", label: "Mute", response: "Toggling system mute state, Sir." };
  }
  if (/\b(?:take\s*(?:a\s*)?screenshot|capture\s*screen|screenshot|snap\s*shot)\b/i.test(lower)) {
    return { action: "system", target: "screenshot", label: "Take Screenshot", response: "Screenshot captured and saved to your Pictures folder, Sir." };
  }
  if (/\b(?:scroll\s*down|page\s*down|go\s*down)\b/i.test(lower)) {
    return { action: "scroll", target: "down", label: "Scroll Down", response: "Scrolling down." };
  }
  if (/\b(?:scroll\s*up|page\s*up|go\s*up)\b/i.test(lower)) {
    return { action: "scroll", target: "up", label: "Scroll Up", response: "Scrolling up." };
  }
  if (/\b(?:scroll\s*(?:to\s*)?top)\b/i.test(lower)) {
    return { action: "scroll", target: "top", label: "Scroll to Top", response: "Scrolling to top of page." };
  }
  if (/\b(?:scroll\s*(?:to\s*)?bottom)\b/i.test(lower)) {
    return { action: "scroll", target: "bottom", label: "Scroll to Bottom", response: "Scrolling to bottom of page." };
  }
  if (/\b(?:stop\s*listening|stop\s*voice|go\s*to\s*sleep|pause\s*listening)\b/i.test(lower)) {
    return { action: "voice", target: "idle", label: "Stop Listening", response: "Voice recognition stopped. Say 'Start' or click to resume." };
  }

  // 1. Try defined regex rules in priority order
  for (const rule of RULES) {
    for (const pattern of rule.patterns) {
      if (pattern.test(lower)) {
        return rule.handler(lower, context);
      }
    }
  }

  // 2. Fuzzy Token/Keyword overlap matching (Resilience to extra words/noise)
  // Stop listening / voice control
  if (words.includes("stop")) {
    if (words.includes("listening") || words.includes("voice") || words.includes("mic") || words.includes("record")) {
      return { action: "voice", target: "idle", label: "Stop Listening", response: "Stopping voice control." };
    }
  }

  // System actions (Fuzzy matches)
  if (words.includes("volume") || words.includes("sound") || words.includes("audio")) {
    if (words.includes("up") || words.includes("raise") || words.includes("increase") || words.includes("louder") || words.includes("boost") || words.includes("high")) {
      return { action: "system", target: "volume_up", label: "System Volume Up", response: "Yes, Sir. Raising the volume." };
    }
    if (words.includes("down") || words.includes("lower") || words.includes("decrease") || words.includes("quieter") || words.includes("reduce") || words.includes("low")) {
      return { action: "system", target: "volume_down", label: "System Volume Down", response: "Lowering system audio, Sir." };
    }
    if (words.includes("mute") || words.includes("unmute") || words.includes("silence")) {
      return { action: "system", target: "mute", label: "Mute Workstation", response: "Toggling system mute, Sir." };
    }
  }

  if (words.includes("screenshot") || (words.includes("capture") && (words.includes("screen") || words.includes("display")))) {
    return { action: "system", target: "screenshot", label: "Capture Screenshot", response: "Capturing screenshot right away, Sir." };
  }

  if (words.includes("brightness") || words.includes("light") || words.includes("screen")) {
    if (words.includes("up") || words.includes("raise") || words.includes("increase") || words.includes("brighten")) {
      return { action: "system", target: "brightness_up", label: "Increase Brightness", response: "Adjusting display brightness higher, Sir." };
    }
    if (words.includes("down") || words.includes("lower") || words.includes("decrease") || words.includes("dim")) {
      return { action: "system", target: "brightness_down", label: "Decrease Brightness", response: "Dimming the display, Sir." };
    }
  }

  if (words.includes("lock") || words.includes("secure")) {
    if (words.includes("laptop") || words.includes("computer") || words.includes("screen") || words.includes("workstation")) {
      return { action: "system", target: "lock", label: "Secure Workstation", response: "Workstation secured, Sir. Locking screen." };
    }
  }

  if (words.includes("sleep") || words.includes("standby")) {
    if (words.includes("laptop") || words.includes("computer") || words.includes("system") || words.includes("screen")) {
      return { action: "system", target: "sleep", label: "Standby Mode", response: "Entering standby power state. Have a good evening, Sir." };
    }
  }

  if (words.includes("battery")) {
    return { action: "system", target: "query_battery", label: "Check Battery Status", response: "Querying battery levels, Sir." };
  }

  if (words.includes("ram") || words.includes("memory")) {
    return { action: "system", target: "query_memory", label: "Check Memory Status", response: "Analyzing memory pool, Sir." };
  }

  if (words.includes("cpu") || words.includes("processor")) {
    return { action: "system", target: "query_cpu", label: "Check CPU Load", response: "Checking processor status, Sir." };
  }

  if (words.includes("uptime")) {
    return { action: "system", target: "query_uptime", label: "Check System Uptime", response: "Checking system boot runtime records, Sir." };
  }

  // Accessibility overlay fuzzy matches
  if (words.includes("numbers") || words.includes("badges") || words.includes("overlay") || words.includes("links")) {
    if (words.includes("show") || words.includes("display")) {
      return { action: "accessibility", target: "show_numbers", label: "Show Numbers Overlay", response: "Showing interactive link numbers, Sir." };
    }
    if (words.includes("hide") || words.includes("clear") || words.includes("remove")) {
      return { action: "accessibility", target: "hide_numbers", label: "Hide Numbers Overlay", response: "Hiding overlay numbers, Sir." };
    }
  }

  // Type / Key fuzzy matches
  const typeIdx = Math.max(words.indexOf("type"), words.indexOf("write"));
  if (typeIdx !== -1 && typeIdx < words.length - 1) {
    const text = words.slice(typeIdx + 1).join(" ");
    return { action: "accessibility", target: "type_text", param: text, label: `Type: ${text}`, response: `Typing "${text}" into focused input, Sir.` };
  }

  const clickIdx = Math.max(words.indexOf("click"), words.indexOf("select"), words.indexOf("press"), words.indexOf("choose"));
  if (clickIdx !== -1 && clickIdx < words.length - 1) {
    const next = words[clickIdx + 1];
    if (/^\d+$/.test(next)) {
      return { action: "accessibility", target: "click_number", param: next, label: `Click Link ${next}`, response: `Clicking element number ${next}, Sir.` };
    }
  }

  if (words.includes("press") || words.includes("hit")) {
    if (words.includes("enter")) return { action: "accessibility", target: "press_enter", label: "Press Enter Key", response: "Pressing Enter key, Sir." };
    if (words.includes("tab")) return { action: "accessibility", target: "press_tab", label: "Press Tab Key", response: "Pressing Tab key, Sir." };
    if (words.includes("escape") || words.includes("esc")) return { action: "accessibility", target: "press_escape", label: "Press Escape Key", response: "Pressing Escape key, Sir." };
  }

  // Scroll actions
  if (words.includes("scroll") || words.includes("page") || words.includes("move") || words.includes("go")) {
    if (words.includes("down")) return { action: "scroll", target: "down", label: "Scroll Down", response: "Scrolling down." };
    if (words.includes("up")) return { action: "scroll", target: "up", label: "Scroll Up", response: "Scrolling up." };
    if (words.includes("top")) return { action: "scroll", target: "top", label: "Scroll to Top", response: "Scrolling to top." };
    if (words.includes("bottom")) return { action: "scroll", target: "bottom", label: "Scroll to Bottom", response: "Scrolling to bottom." };
  }

  // Zoom actions
  if (words.includes("zoom") || words.includes("size") || words.includes("scale")) {
    if (words.includes("in") || words.includes("bigger") || words.includes("increase")) {
      return { action: "zoom", target: "in", label: "Zoom In", response: "Zooming in." };
    }
    if (words.includes("out") || words.includes("smaller") || words.includes("decrease")) {
      return { action: "zoom", target: "out", label: "Zoom Out", response: "Zooming out." };
    }
    if (words.includes("reset") || words.includes("default")) {
      return { action: "zoom", target: "reset", label: "Reset Zoom", response: "Resetting zoom." };
    }
  }

  // Tab control
  if (words.includes("tab")) {
    if (words.includes("close") || words.includes("shut")) {
      return { action: "tab", target: "close", label: "Close Tab", response: "Closing tab." };
    }
    if (words.includes("new") || words.includes("open")) {
      return { action: "tab", target: "new", label: "New Tab", response: "Opening a new tab." };
    }
  }

  // Navigation
  if (words.includes("back") || (words.includes("go") && words.includes("back"))) {
    return { action: "navigate", target: "back", label: "Go Back", response: "Navigating back." };
  }
  if (words.includes("forward") || (words.includes("go") && words.includes("forward"))) {
    return { action: "navigate", target: "forward", label: "Go Forward", response: "Navigating forward." };
  }
  if (words.includes("refresh") || words.includes("reload")) {
    return { action: "navigate", target: "refresh", label: "Refresh Page", response: "Refreshing page." };
  }

  // Dashboard settings
  if ((words.includes("export") || words.includes("download") || words.includes("save")) && (words.includes("log") || words.includes("logs") || words.includes("telemetry"))) {
    return { action: "dashboard", target: "export_logs", label: "Export Logs", response: "Exporting telemetry logs to file, Sir." };
  }
  if (words.includes("clear") && (words.includes("log") || words.includes("logs"))) {
    return { action: "dashboard", target: "clear_logs", label: "Clear Logs", response: "Clearing activity logs." };
  }
  if (words.includes("show") && (words.includes("settings") || words.includes("setting"))) {
    return { action: "dashboard", target: "show_settings", label: "Show Settings", response: "Showing settings panel." };
  }
  if (words.includes("toggle") || words.includes("start") || words.includes("stop")) {
    if (words.includes("sim") || words.includes("simulation")) {
      return { action: "dashboard", target: "toggle_sim", label: "Toggle Simulation", response: "Toggling simulation." };
    }
    if (words.includes("voice")) {
      return { action: "dashboard", target: "toggle_voice", label: "Toggle Voice", response: "Toggling voice system." };
    }
  }

  // Fuzzy Site Opens
  if (words.includes("open") || words.includes("go") || words.includes("visit")) {
    for (const site of Object.keys(SITE_MAP)) {
      if (words.includes(site)) {
        return {
          action: "open",
          target: SITE_MAP[site],
          label: `Open ${site.charAt(0).toUpperCase() + site.slice(1)}`,
          response: `Opening ${site}.`,
          siteName: site,
        };
      }
    }
    // Generic "open website.com"
    const openIdx = words.indexOf("open");
    if (openIdx !== -1 && openIdx < words.length - 1) {
      const raw = words.slice(openIdx + 1).join("");
      const target = raw.includes(".") ? `https://${raw}` : `https://${raw}.com`;
      return { action: "open", target, label: `Open ${raw}`, response: `Opening ${raw}.` };
    }
  }

  // Fuzzy Search
  if (words.includes("search") || words.includes("google") || words.includes("find") || words.includes("look")) {
    const triggerIdx = Math.max(words.indexOf("search"), words.indexOf("google"), words.indexOf("find"), words.indexOf("look"));
    if (triggerIdx !== -1 && triggerIdx < words.length - 1) {
      let queryWords = words.slice(triggerIdx + 1);
      if (queryWords[0] === "for" || queryWords[0] === "up") {
        queryWords = queryWords.slice(1);
      }
      const query = queryWords.join(" ");
      if (query.length > 0) {
        const effectiveSite = context.lastSite ?? null;
        const { url, siteName } = buildSearchUrl(query, effectiveSite);
        return {
          action: "open",
          target: url,
          siteName: effectiveSite ?? undefined,
          label: `Search ${siteName}: ${query}`,
          response: `Searching ${siteName} for "${query}".`,
        };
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

export function executeCommand(result: CommandResult, iframe?: HTMLIFrameElement | null): void {
  const targetWin = getSafeIframeWin(iframe);
  const targetDoc = getSafeIframeDoc(iframe);

  try {
    switch (result.action) {
      case "navigate":
        try {
          if (result.target === "back") targetWin.history.back();
          else if (result.target === "forward") targetWin.history.forward();
          else if (result.target === "refresh") targetWin.location.reload();
        } catch {
          if (result.target === "refresh" && iframe) {
            iframe.src = iframe.src;
          }
        }
        break;
      case "tab":
        if (result.target === "close") {
          try { if (!iframe) window.close(); } catch {}
        }
        break;
      case "scroll": {
        let scrolled = false;
        try {
          const win = iframe?.contentWindow;
          const doc = iframe?.contentDocument;
          if (win && doc) {
            if (result.target === "top") win.scrollTo({ top: 0, behavior: "smooth" });
            else if (result.target === "bottom") win.scrollTo({ top: doc.body.scrollHeight || 10000, behavior: "smooth" });
            else win.scrollBy({ top: result.target === "down" ? 450 : -450, behavior: "smooth" });
            scrolled = true;
          }
        } catch {
          scrolled = false;
        }
        if (!scrolled) {
          try {
            if (result.target === "top") window.scrollTo({ top: 0, behavior: "smooth" });
            else if (result.target === "bottom") window.scrollTo({ top: document.body.scrollHeight || 10000, behavior: "smooth" });
            else window.scrollBy({ top: result.target === "down" ? 450 : -450, behavior: "smooth" });
          } catch {}
        }
        break;
      }
      case "click":
        try {
          (targetDoc.activeElement as HTMLElement)?.click?.();
        } catch {}
        break;
      case "selectAll":
        try {
          targetDoc.execCommand("selectAll");
        } catch {}
        break;
      case "copy":
        try {
          targetDoc.execCommand("copy");
        } catch {}
        break;
      case "paste":
        try {
          targetDoc.execCommand("paste");
        } catch {}
        break;
      case "zoom": {
        try {
          const el = targetDoc.body || targetDoc.documentElement;
          if (el) {
            const cur = parseFloat((el.style as any).zoom || "1");
            const snap = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
            const idx = snap.findIndex((v) => v >= cur - 0.01);
            let nxt = 1;
            if (result.target === "in") nxt = snap[Math.min((idx < 0 ? snap.length - 1 : idx) + 1, snap.length - 1)] ?? 1.1;
            else if (result.target === "out") nxt = snap[Math.max((idx < 0 ? 0 : idx) - 1, 0)] ?? 0.9;
            (el.style as any).zoom = String(nxt);
          }
        } catch {}
        break;
      }
      case "fullscreen":
        try {
          const el = iframe ?? document.documentElement;
          if (!document.fullscreenElement) el.requestFullscreen().catch(() => null);
          else document.exitFullscreen().catch(() => null);
        } catch {}
        break;
      case "media": {
        try {
          const video = targetDoc.querySelector("video") as HTMLVideoElement | null;
          const audio = targetDoc.querySelector("audio") as HTMLAudioElement | null;
          const media = video ?? audio;
          if (media) {
            if (result.target === "play") media.play().catch(() => null);
            else if (result.target === "pause") media.pause();
          }
        } catch {}
        break;
      }
      default:
        break;
    }
  } catch {
    // Top-level safety catch guarantees executeCommand never throws
  }
}

/** Returns a flat list of all supported command examples for the help panel */
export const COMMAND_EXAMPLES: string[] = [
  // ── Master Volume & Hardware ──────────────────────────────────────────
  "volume up / volume down / louder / quieter",
  "increase volume / decrease volume / mute / unmute",
  
  // ── Screen Capture & Display ──────────────────────────────────────────
  "take screenshot / capture screen / snapshot",
  "fullscreen / maximize / default zoom / reset zoom",
  
  // ── Tab & Navigation Controls ─────────────────────────────────────────
  "go back / go forward / refresh tab / reload page",
  "new tab / close tab / open tab / exit tab",
  
  // ── Scrolling & Viewport ──────────────────────────────────────────────
  "scroll down / scroll up / page down / page up",
  "scroll to top / scroll to bottom / jump to top",
  "zoom in / zoom out / make it bigger / make it smaller",
  
  // ── YouTube & Spotify Hubs ────────────────────────────────────────────
  "open youtube / open spotify / open google / open amazon",
  "search [query] on youtube / search youtube for [query]",
  "search [query] on spotify / search spotify for [query]",
  "play [song] on spotify / play [video] on youtube",
  "play / pause / resume video / stop video",
  
  // ── Web Navigation & Searching ────────────────────────────────────────
  "open wikipedia / open github / open reddit / open chatgpt",
  "open netflix / open linkedin / open stackoverflow / open swiggy",
  "search for [query] / google for [query] / find [query]",
  "search [query] on amazon / search [query] on wikipedia",
  
  // ── Voice Accessibility & Numbers ─────────────────────────────────────
  "show numbers / click [number] / select [number] / hide numbers",
  "type [text] / press enter / press tab / press escape",
  
  // ── Windows System Apps ───────────────────────────────────────────────
  "open notepad / open calculator / open paint / open task manager",
  "close notepad / close calculator / close paint / close task manager",
  
  // ── Laptop Telemetry & Diagnostics ────────────────────────────────────
  "check cpu load / check system uptime / check battery status",
  "check memory status / query processor load",
  
  // ── System Utilities & Assistant ──────────────────────────────────────
  "what time / what date / dollar to rupees / stop listening",
];
