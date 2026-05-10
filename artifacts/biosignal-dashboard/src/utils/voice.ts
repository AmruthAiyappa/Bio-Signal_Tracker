// Filler words and noise phrases stripped before command matching
const NOISE_WORDS = [
  "um", "uh", "er", "ah", "eh", "hmm", "hm",
  "please", "can you", "could you", "would you", "will you",
  "hey", "okay", "ok", "alright", "now", "just",
  "actually", "basically", "so", "well", "like",
  "system", "computer", "hello", "hi",
  "i want to", "i need to", "i want you to",
  "kindly", "please do",
];

// Accept nearly everything — Chrome/Indian English often returns 0 confidence
const CONFIDENCE_THRESHOLD = 0.0;

// Common mis-recognitions → corrected forms.
// Ordered most-specific first so broader patterns don't shadow narrower ones.
const PHONETIC_CORRECTIONS: [RegExp, string][] = [
  // ── "github" mis-hearings (very common without en-IN) ───────────────────
  [/\bget\s+her\b/gi, "github"],
  [/\bget\s+hub\b/gi, "github"],
  [/\bgit\s*her\b/gi, "github"],
  [/\bgit\s*herb\b/gi, "github"],
  [/\bget\s+help\b/gi, "github"],   // another common mis-hear
  [/\bgit\s*hub\b/gi, "github"],

  // ── "stop" prefix dropped (leading sibilant issue) ───────────────────────
  [/\btop\s+listen(?:ing)?\b/gi, "stop listening"],
  [/\btop\s+record(?:ing)?\b/gi, "stop listening"],
  [/\btop\s+voice\b/gi, "stop voice"],

  // ── Scroll ───────────────────────────────────────────────────────────────
  [/\bscrawl\b/gi, "scroll"],
  [/\bscrow\b/gi, "scroll"],

  // ── Sites ────────────────────────────────────────────────────────────────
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
  [/\bstack\s*over\s*flow\b/gi, "stackoverflow"],
  [/\bstack\s*overflow\b/gi, "stackoverflow"],

  // ── Navigation / controls ─────────────────────────────────────────────────
  [/\bfull\s*-?\s*screen\b/gi, "fullscreen"],
  [/\bvol(?:ume)?\s+up\b/gi, "volume up"],
  [/\bvol(?:ume)?\s+down\b/gi, "volume down"],
  [/\bun\s*-?\s*mute\b/gi, "unmute"],
  [/\bnew\s+tab\b/gi, "new tab"],
  [/\bclose\s+tab\b/gi, "close tab"],
  [/\breload\b/gi, "refresh"],
  [/\bstop\s+record(?:ing)?\b/gi, "stop listening"],

  // ── Time / date ───────────────────────────────────────────────────────────
  [/\bwhat(?:'s| is)\s+(?:the\s+)?time\b/gi, "what time"],
  [/\bwhat(?:'s| is)\s+(?:the\s+)?date\b/gi, "what date"],
  [/\bwhat(?:'s| is)\s+today(?:'s)?\s+date\b/gi, "what date"],
  [/\btell\s+me\s+(?:the\s+)?time\b/gi, "what time"],
  [/\btell\s+me\s+(?:the\s+)?date\b/gi, "what date"],
  [/\bcurrent\s+time\b/gi, "what time"],
  [/\btoday(?:'s)?\s+date\b/gi, "what date"],

  // ── Currency / India ──────────────────────────────────────────────────────
  [/\bdollar\s+(?:to|in)\s+rupees?\b/gi, "dollar to rupees"],
  [/\busd\s+to\s+inr\b/gi, "dollar to rupees"],
];

export function normalizeTranscript(raw: string): string {
  let text = raw.toLowerCase().trim();

  // Apply phonetic corrections first
  for (const [pattern, replacement] of PHONETIC_CORRECTIONS) {
    text = text.replace(pattern, replacement);
  }

  // Strip noise words as isolated tokens
  for (const word of NOISE_WORDS) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`, "gi");
    text = text.replace(re, " ");
  }

  // Collapse multiple spaces
  return text.replace(/\s+/g, " ").trim();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecognition = any;

let recognition: AnyRecognition | null = null;
let isListening = false;
let onResultCallback: ((transcript: string) => void) | null = null;
let onStateChangeCallback: ((state: string) => void) | null = null;
let restartGuard = false;

export function isSupported(): boolean {
  return "SpeechRecognition" in window || "webkitSpeechRecognition" in window;
}

function buildRecognition(): AnyRecognition {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  const r = new SR();

  r.continuous = true;       // keep listening across utterances
  r.interimResults = false;  // only process final results
  r.maxAlternatives = 5;     // more alternatives = better chance of correct match
  r.lang = "en-US";          // en-US has better acoustic model for proper nouns

  r.onstart = () => {
    isListening = true;
    restartGuard = false;
    if (onStateChangeCallback) onStateChangeCallback("listening");
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  r.onresult = (event: any) => {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (!result.isFinal) continue;

      // Pick the alternative with highest effective confidence
      let bestTranscript = "";
      let bestConfidence = -1;

      for (let alt = 0; alt < result.length; alt++) {
        const { transcript, confidence } = result[alt];
        // Chrome on Indian locale often returns 0 — still use it
        const effective = typeof confidence === "number" && confidence > 0 ? confidence : 0.5;
        if (effective > bestConfidence) {
          bestConfidence = effective;
          bestTranscript = transcript;
        }
      }

      const normalized = normalizeTranscript(bestTranscript);
      if (normalized.length < 2) continue;

      if (onResultCallback) onResultCallback(normalized);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  r.onerror = (event: any) => {
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      isListening = false;
      if (onStateChangeCallback) onStateChangeCallback("error");
      return;
    }
    // "no-speech" is normal during silence — just restart
    if (event.error === "no-speech" || event.error === "audio-capture") {
      if (isListening && !restartGuard) {
        restartGuard = true;
        setTimeout(() => {
          restartGuard = false;
          if (isListening) {
            try { r.start(); } catch { /* already running */ }
          }
        }, 200);
      }
      return;
    }
    // Other transient errors — silent restart
    if (isListening && !restartGuard) {
      restartGuard = true;
      setTimeout(() => {
        restartGuard = false;
        if (isListening) {
          try { r.start(); } catch { /* already running */ }
        }
      }, 400);
    }
  };

  r.onend = () => {
    // Auto-restart while the user hasn't explicitly stopped
    if (isListening && !restartGuard) {
      restartGuard = true;
      setTimeout(() => {
        if (isListening) {
          restartGuard = false;
          try {
            r.start();
          } catch {
            isListening = false;
            if (onStateChangeCallback) onStateChangeCallback("idle");
          }
        }
      }, 100);
    } else if (!isListening) {
      if (onStateChangeCallback) onStateChangeCallback("idle");
    }
  };

  return r;
}

export function startListening(
  onResult: (transcript: string) => void,
  onStateChange: (state: string) => void,
): void {
  if (!isSupported()) return;
  if (isListening) return;

  onResultCallback = onResult;
  onStateChangeCallback = onStateChange;

  recognition = buildRecognition();
  isListening = true;

  try {
    recognition.start();
  } catch {
    isListening = false;
  }
}

export function stopListening(): void {
  isListening = false;
  restartGuard = false;
  if (recognition) {
    try { recognition.stop(); } catch { /* already stopped */ }
    recognition = null;
  }
  if (onStateChangeCallback) onStateChangeCallback("idle");
}

export function getIsListening(): boolean {
  return isListening;
}
