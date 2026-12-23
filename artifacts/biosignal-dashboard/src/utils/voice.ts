import { normalizeTranscript } from "@workspace/command-engine";

export { normalizeTranscript };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecognition = any;

let recognition: AnyRecognition | null = null;
let isListening = false;
let onResultCallback: ((transcript: string, confidence: number | null) => void) | null = null;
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

  r.continuous = true;
  r.interimResults = false;
  r.maxAlternatives = 5;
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
      let bestScore = -1;
      let rawConfidence: number | null = null;

      for (let alt = 0; alt < result.length; alt++) {
        const { transcript, confidence } = result[alt];
        const hasRealConfidence = typeof confidence === "number" && confidence > 0;
        const effective = hasRealConfidence ? confidence : 0.5;
        if (effective > bestScore) {
          bestScore = effective;
          bestTranscript = transcript;
          rawConfidence = hasRealConfidence ? confidence : null;
        }
      }

      const normalized = normalizeTranscript(bestTranscript);
      if (normalized.length < 2) continue;

      if (onResultCallback) onResultCallback(normalized, rawConfidence);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  r.onerror = (event: any) => {
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      isListening = false;
      if (onStateChangeCallback) onStateChangeCallback("error");
      return;
    }

    const delay = event.error === "no-speech" || event.error === "audio-capture" ? 200 : 400;
    if (isListening && !restartGuard) {
      restartGuard = true;
      setTimeout(() => {
        restartGuard = false;
        if (isListening) {
          try {
            r.start();
          } catch {
            /* already running */
          }
        }
      }, delay);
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
      }, 100);
    } else if (!isListening) {
      if (onStateChangeCallback) onStateChangeCallback("idle");
    }
  };

  return r;
}

export function startListening(
  onResult: (transcript: string, confidence: number | null) => void,
  onStateChange: (state: string) => void,
): void {
  if (!isSupported() || isListening) return;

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
    try {
      recognition.stop();
    } catch {
      /* already stopped */
    }
    recognition = null;
  }
  if (onStateChangeCallback) onStateChangeCallback("idle");
}

export function getIsListening(): boolean {
  return isListening;
}

/** Speak a concise response aloud via the browser SpeechSynthesis API. */
export function speakText(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const clean = text.trim();
  if (!clean) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.rate = 1.05;
    utter.pitch = 1.0;
    utter.volume = 0.9;
    window.speechSynthesis.speak(utter);
  } catch {
    // Non-fatal
  }
}
