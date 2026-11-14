// Filler words and noise phrases stripped before command matching
const NOISE_WORDS = [
  "um", "uh", "er", "ah", "eh", "hmm", "hm",
  "please", "can you", "could you", "would you", "will you",
  "hey", "okay", "ok", "alright", "now", "just",
  "actually", "basically", "so", "well", "like",
  "jarvis", "system", "computer", "hello", "hi",
  "i want to", "i need to", "i want you to",
  "kindly", "please do",
];

// Common mis-recognitions → corrected forms for low volume, noise, and accents
const PHONETIC_CORRECTIONS: [RegExp, string][] = [
  // ── Media controls (Play / Pause / Resume) ────────────────────────────────
  [/\b(?:paws|pass|pose|post|polls|cause|paus|boss|pause\s+it)\b/gi, "pause"],
  [/\b(?:plai|playe|plei|lay|played|playing|start\s+playing)\b/gi, "play"],
  [/\b(?:unpause|resume\s+video|continue\s+video)\b/gi, "play"],
  [/\b(?:stop\s+video|halt\s+video)\b/gi, "pause"],

  // ── Spotify variations ───────────────────────────────────────────────────
  [/\b(?:spot\s*if\s*I|spotty|spot\s*eye|spot|potify|sportify|spodify|spot\s*a\s*file)\b/gi, "spotify"],

  // ── YouTube variations ───────────────────────────────────────────────────
  [/\b(?:u\s*tube|you\s*tube|yt|youtube\.com|you\s*two|you\s*to)\b/gi, "youtube"],

  // ── Open variations ───────────────────────────────────────────────────────
  [/\b(?:hoping|open\s+up|open\s+a|opening|launch|load)\b/gi, "open"],

  // ── Search variations ────────────────────────────────────────────────────
  [/\b(?:search\s+for|look\s+up|find\s+me|find|lookup)\b/gi, "search"],

  // ── "github" mis-hearings ────────────────────────────────────────────────
  [/\bget\s+her\b/gi, "github"],
  [/\bget\s+hub\b/gi, "github"],
  [/\bgit\s*her\b/gi, "github"],
  [/\bgit\s*herb\b/gi, "github"],
  [/\bget\s+help\b/gi, "github"],
  [/\bgit\s*hub\b/gi, "github"],

  // ── Click numbers (Spoken numbers & words) ───────────────────────────────
  [/\b(?:clik|klick|quick|select|choose|pick|tap)\s+one\b/gi, "click 1"],
  [/\b(?:clik|klick|quick|select|choose|pick|tap)\s+two\b/gi, "click 2"],
  [/\b(?:clik|klick|quick|select|choose|pick|tap)\s+three\b/gi, "click 3"],
  [/\b(?:clik|klick|quick|select|choose|pick|tap)\s+four\b/gi, "click 4"],
  [/\b(?:clik|klick|quick|select|choose|pick|tap)\s+five\b/gi, "click 5"],
  [/\b(?:clik|klick|quick|select|choose|pick|tap)\s+six\b/gi, "click 6"],
  [/\b(?:clik|klick|quick|select|choose|pick|tap)\s+seven\b/gi, "click 7"],
  [/\b(?:clik|klick|quick|select|choose|pick|tap)\s+eight\b/gi, "click 8"],
  [/\b(?:clik|klick|quick|select|choose|pick|tap)\s+nine\b/gi, "click 9"],
  [/\b(?:clik|klick|quick|select|choose|pick|tap)\s+ten\b/gi, "click 10"],
  [/\b(?:clik|klick|quick|select|choose|pick|tap)\s+(\d+)\b/gi, "click $1"],

  // ── "stop" controls ───────────────────────────────────────────────────────
  [/\btop\s+listen(?:ing)?\b/gi, "stop listening"],
  [/\btop\s+record(?:ing)?\b/gi, "stop listening"],
  [/\btop\s+voice\b/gi, "stop listening"],
  [/\bstop\s+listen\b/gi, "stop listening"],
  [/\bstop\s+record\b/gi, "stop listening"],
  [/\bgo\s+to\s+sleep\b/gi, "stop listening"],
  [/\bsleep\s+mode\b/gi, "stop listening"],

  // ── Scroll variations ────────────────────────────────────────────────────
  [/\b(?:scrol|scrawl|scrow|crawl|call|roll|skroll|scrolling)\s+(?:down|dawn|ton)\b/gi, "scroll down"],
  [/\b(?:scrol|scrawl|scrow|crawl|call|roll|skroll|scrolling)\s+(?:up|op|app)\b/gi, "scroll up"],
  [/\b(?:scrol|scrawl|scrow|crawl|call|roll|skroll|scrolling)\s+(?:top)\b/gi, "scroll top"],
  [/\b(?:scrol|scrawl|scrow|crawl|call|roll|skroll|scrolling)\s+(?:bottom)\b/gi, "scroll bottom"],
  [/\bpage\s+down\b/gi, "scroll down"],
  [/\bpage\s+up\b/gi, "scroll up"],
  [/\bgo\s+down\b/gi, "scroll down"],
  [/\bgo\s+up\b/gi, "scroll up"],
  [/\bscrawl\b/gi, "scroll"],
  [/\bscrow\b/gi, "scroll"],
  [/\bscrolling\b/gi, "scroll"],

  // ── Zoom ─────────────────────────────────────────────────────────────────
  [/\broom\s+in\b/gi, "zoom in"],
  [/\broom\s+out\b/gi, "zoom out"],
  [/\bzoo\s+mean\b/gi, "zoom in"],
  [/\bzoo\s+mine\b/gi, "zoom in"],
  [/\bdo\s+mean\b/gi, "zoom in"],
  [/\bhuman\b/gi, "zoom in"],
  [/\bzoo\s+mouth\b/gi, "zoom out"],
  [/\bzoo\s+mood\b/gi, "zoom out"],
  [/\bdo\s+mouth\b/gi, "zoom out"],

  // ── Tab controls ─────────────────────────────────────────────────────────
  [/\bclaws\s+tab\b/gi, "close tab"],
  [/\bclosed\s+standard\b/gi, "close tab"],
  [/\bmutab\b/gi, "new tab"],
  [/\bneotab\b/gi, "new tab"],
  [/\bmute\s+tab\b/gi, "new tab"],
  [/\brefresh\s+tab\b/gi, "refresh"],
  [/\breload\s+tab\b/gi, "refresh"],

  // ── Sites ────────────────────────────────────────────────────────────────
  [/\bwiki\b/gi, "wikipedia"],
  [/\bgee\s*mail\b/gi, "gmail"],
  [/\bchat\s*g\s*p\s*t\b/gi, "chatgpt"],
  [/\bchat\s*gpt\b/gi, "chatgpt"],
  [/\bopen\s*ai\b/gi, "chatgpt"],
  [/\bnet\s*flix\b/gi, "netflix"],
  [/\bred\s*dit\b/gi, "reddit"],
  [/\bex\.com\b/gi, "twitter"],
  [/\blinked\s*in\b/gi, "linkedin"],
  [/\bstack\s*over\s*flow\b/gi, "stackoverflow"],
  [/\bstack\s*overflow\b/gi, "stackoverflow"],

  // ── Navigation / controls ─────────────────────────────────────────────────
  [/\b(?:increase|raise|turn\s+up|boost|louder|vol\s*up|sound\s+up)\s+(?:the\s+)?volume\b/gi, "volume up"],
  [/\b(?:decrease|lower|turn\s+down|reduce|quieter|vol\s*down|sound\s+down)\s+(?:the\s+)?volume\b/gi, "volume down"],
  [/\bmake\s+it\s+louder\b/gi, "volume up"],
  [/\bmake\s+it\s+quieter\b/gi, "volume down"],
  [/\bvolume\s+high\b/gi, "volume up"],
  [/\bvolume\s+low\b/gi, "volume down"],
  [/\bvol(?:ume)?\s+up\b/gi, "volume up"],
  [/\bvol(?:ume)?\s+down\b/gi, "volume down"],
  [/\bwall\s+you\b/gi, "volume up"],
  [/\blouder\b/gi, "volume up"],
  [/\bquieter\b/gi, "volume down"],
  [/\b(?:take|capture|grab)\s+(?:a\s+)?(?:screen\s*shot|screen|snapshot)\b/gi, "take screenshot"],
  [/\bscreen\s+shot\b/gi, "screenshot"],
  [/\bsnap\s*shot\b/gi, "screenshot"],
  [/\b(?:enter|exit|go|make\s+(?:it\s+)?)\s*fullscreen\b/gi, "fullscreen"],
  [/\bfull\s*-?\s*screen\b/gi, "fullscreen"],
  [/\bun\s*-?\s*mute\b/gi, "unmute"],
  [/\bnew\s+tab\b/gi, "new tab"],
  [/\bclose\s+tab\b/gi, "close tab"],
  [/\breload\b/gi, "refresh"],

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
  let text = raw.toLowerCase().replace(/[.,/#!$%^&*;:{}=\-_`~()?]/g, " ").trim();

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
let shouldBeListening = false;
let isActivelyRecognizing = false;
let onResultCallback: ((transcript: string, alternatives?: string[]) => void) | null = null;
let onStateChangeCallback: ((state: string) => void) | null = null;
let watchdogInterval: any = null;
let restartTimeout: any = null;
let isSpeakingTTS = false;
let ttsSafetyTimeout: any = null;
let lastSpokenJarvisResponse = "";

export function setTTSActive(speaking: boolean, text?: string): void {
  isSpeakingTTS = speaking;
  if (text) {
    lastSpokenJarvisResponse = text.toLowerCase().trim();
  }
  if (ttsSafetyTimeout) {
    clearTimeout(ttsSafetyTimeout);
    ttsSafetyTimeout = null;
  }
  if (speaking) {
    const maxDuration = Math.min(6000, Math.max(1500, (text?.length ?? 50) * 75));
    ttsSafetyTimeout = setTimeout(() => {
      isSpeakingTTS = false;
    }, maxDuration);
  }
}

export function isSupported(): boolean {
  return typeof window !== "undefined" && ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);
}

function teardownRecognition(): void {
  if (recognition) {
    try {
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.abort();
    } catch {}
    recognition = null;
  }
  isActivelyRecognizing = false;
}

function launchRecognition(): void {
  if (!shouldBeListening) return;

  teardownRecognition();

  const w = window as any;
  const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!SR) return;

  try {
    const r = new SR();
    // Use continuous = false: Chrome finalizes individual phrases in 200ms instead of buffering 30s!
    r.continuous = false;
    r.interimResults = false;
    r.maxAlternatives = 5;
    r.lang = "en-US";

    r.onstart = () => {
      isActivelyRecognizing = true;
      if (onStateChangeCallback) onStateChangeCallback("listening");
    };

    r.onresult = (event: any) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result.isFinal) continue;

        const allCandidates: string[] = [];
        let bestTranscript = "";
        let bestConfidence = -1;

        for (let alt = 0; alt < result.length; alt++) {
          const { transcript, confidence } = result[alt];
          const norm = normalizeTranscript(transcript);
          if (norm.length >= 2 && !allCandidates.includes(norm)) {
            allCandidates.push(norm);
          }

          const effective = typeof confidence === "number" && confidence > 0 ? confidence : 0.5;
          if (effective > bestConfidence) {
            bestConfidence = effective;
            bestTranscript = transcript;
          }
        }

        const normalizedBest = normalizeTranscript(bestTranscript);
        if (normalizedBest.length < 2 && allCandidates.length === 0) continue;

        // Prevent self-echo if microphone captures JARVIS's own synthesized voice
        if (isSpeakingTTS && lastSpokenJarvisResponse) {
          const lowerNorm = normalizedBest.toLowerCase();
          if (lastSpokenJarvisResponse.includes(lowerNorm) || lowerNorm.includes(lastSpokenJarvisResponse)) {
            continue;
          }
        }

        if (onResultCallback) {
          onResultCallback(normalizedBest, allCandidates);
        }
      }
    };

    r.onerror = (event: any) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        shouldBeListening = false;
        teardownRecognition();
        if (onStateChangeCallback) onStateChangeCallback("error");
        return;
      }
      isActivelyRecognizing = false;
      if (shouldBeListening) {
        clearTimeout(restartTimeout);
        restartTimeout = setTimeout(() => {
          if (shouldBeListening) launchRecognition();
        }, 30);
      }
    };

    r.onend = () => {
      isActivelyRecognizing = false;
      // Instant 10ms re-arm loop guarantees infinite continuous listening with instant phrase recognition!
      if (shouldBeListening) {
        clearTimeout(restartTimeout);
        restartTimeout = setTimeout(() => {
          if (shouldBeListening) launchRecognition();
        }, 10);
      } else {
        if (onStateChangeCallback) onStateChangeCallback("idle");
      }
    };

    recognition = r;
    r.start();
  } catch {
    isActivelyRecognizing = false;
    if (shouldBeListening) {
      clearTimeout(restartTimeout);
      restartTimeout = setTimeout(() => {
        if (shouldBeListening) launchRecognition();
      }, 50);
    }
  }
}

export function startListening(
  onResult: (transcript: string, alternatives?: string[]) => void,
  onStateChange: (state: string) => void,
): void {
  if (!isSupported()) return;

  onResultCallback = onResult;
  onStateChangeCallback = onStateChange;
  shouldBeListening = true;

  try {
    localStorage.setItem("jarvis_always_listening", "true");
  } catch {}

  launchRecognition();

  // Watchdog supervisor: ensures recognition is ALWAYS active while listening
  if (watchdogInterval) clearInterval(watchdogInterval);
  watchdogInterval = setInterval(() => {
    if (shouldBeListening && !isActivelyRecognizing) {
      launchRecognition();
    }
  }, 400);
}

export function stopListening(): void {
  shouldBeListening = false;
  try {
    localStorage.setItem("jarvis_always_listening", "false");
  } catch {}

  if (watchdogInterval) {
    clearInterval(watchdogInterval);
    watchdogInterval = null;
  }
  if (restartTimeout) {
    clearTimeout(restartTimeout);
    restartTimeout = null;
  }
  if (ttsSafetyTimeout) {
    clearTimeout(ttsSafetyTimeout);
    ttsSafetyTimeout = null;
  }
  isSpeakingTTS = false;
  teardownRecognition();
  if (onStateChangeCallback) onStateChangeCallback("idle");
}

export function getIsListening(): boolean {
  return shouldBeListening;
}
