// Filler words and noise phrases stripped before command matching
const NOISE_WORDS = [
  "um", "uh", "er", "ah", "eh", "hmm", "hm",
  "please", "can you", "could you", "would you",
  "hey", "okay", "ok", "alright", "now", "just",
  "actually", "basically", "so", "well", "like",
  "system", "computer", "hello",
];

// Minimum confidence score to accept a result (0–1)
const CONFIDENCE_THRESHOLD = 0.35;

// Common mis-recognitions → corrected forms
const PHONETIC_CORRECTIONS: [RegExp, string][] = [
  [/\bscrawl\b/gi, "scroll"],
  [/\bscrow\b/gi, "scroll"],
  [/\byoutube\b/gi, "youtube"],
  [/\bu tube\b/gi, "youtube"],
  [/\bgithubs?\b/gi, "github"],
  [/\bgit hub\b/gi, "github"],
  [/\bwikipedias?\b/gi, "wikipedia"],
  [/\bwiki\b/gi, "wikipedia"],
  [/\bgoogles?\b/gi, "google"],
  [/\bgmail\b/gi, "gmail"],
  [/\bgee mail\b/gi, "gmail"],
  [/\bchat g p t\b/gi, "chatgpt"],
  [/\bchat gpt\b/gi, "chatgpt"],
  [/\bnet flix\b/gi, "netflix"],
  [/\bspot ify\b/gi, "spotify"],
  [/\bred dit\b/gi, "reddit"],
  [/\btwitter\b/gi, "twitter"],
  [/\bex\.com\b/gi, "twitter"],
  [/\bfull screen\b/gi, "fullscreen"],
  [/\bfull-screen\b/gi, "fullscreen"],
  [/\bvol(?:ume)?\s+up\b/gi, "volume up"],
  [/\bvol(?:ume)?\s+down\b/gi, "volume down"],
  [/\bmute\b/gi, "mute"],
  [/\bun-?mute\b/gi, "unmute"],
  [/\bgo\s+back\b/gi, "go back"],
  [/\bgo\s+forward\b/gi, "go forward"],
  [/\bnew\s+tab\b/gi, "new tab"],
  [/\bclose\s+tab\b/gi, "close tab"],
  [/\brefresh\b/gi, "refresh"],
  [/\breload\b/gi, "refresh"],
  [/\bclear\s+log[s]?\b/gi, "clear logs"],
  [/\bshow\s+setting[s]?\b/gi, "show settings"],
  [/\bwhat(?:'s| is)\s+the\s+time\b/gi, "what time"],
  [/\bwhat(?:'s| is)\s+the\s+date\b/gi, "what date"],
  [/\bstop\s+listen(?:ing)?\b/gi, "stop listening"],
  [/\bstop\s+record(?:ing)?\b/gi, "stop listening"],
];

export function normalizeTranscript(raw: string): string {
  let text = raw.toLowerCase().trim();

  // Apply phonetic corrections first
  for (const [pattern, replacement] of PHONETIC_CORRECTIONS) {
    text = text.replace(pattern, replacement);
  }

  // Strip noise words as isolated tokens
  for (const word of NOISE_WORDS) {
    const re = new RegExp(`(?:^|\\s)${word}(?:\\s|$)`, "gi");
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

  r.continuous = true;      // keep listening across utterances
  r.interimResults = false; // only process final results
  r.maxAlternatives = 3;    // get up to 3 alternatives to pick best
  r.lang = "en-US";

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

      let bestTranscript = "";
      let bestConfidence = 0;

      for (let alt = 0; alt < result.length; alt++) {
        const { transcript, confidence } = result[alt];
        // Chrome often reports 0 — treat 0 as acceptable (no penalty)
        const effective = confidence === 0 ? 0.6 : confidence;
        if (effective > bestConfidence) {
          bestConfidence = effective;
          bestTranscript = transcript;
        }
      }

      if (bestConfidence < CONFIDENCE_THRESHOLD && bestConfidence !== 0) continue;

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
    // Transient network/abort errors — attempt silent restart
    if (isListening && !restartGuard) {
      restartGuard = true;
      setTimeout(() => {
        if (isListening) {
          try { r.start(); } catch { /* already started */ }
        }
      }, 300);
    }
  };

  r.onend = () => {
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
      }, 150);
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
    recognition.stop();
    recognition = null;
  }
  if (onStateChangeCallback) onStateChangeCallback("idle");
}
