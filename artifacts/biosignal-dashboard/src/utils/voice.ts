let recognition: any = null;
let isListening = false;
let onResultCallback: ((transcript: string) => void) | null = null;
let onStateChangeCallback: ((state: string) => void) | null = null;

export function isSupported(): boolean {
  return "SpeechRecognition" in window || "webkitSpeechRecognition" in window;
}

export function startListening(
  onResult: (transcript: string) => void,
  onStateChange: (state: string) => void
): void {
  if (!isSupported()) return;
  if (isListening) return;

  onResultCallback = onResult;
  onStateChangeCallback = onStateChange;

  const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  
  if (!recognition) {
    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
      isListening = true;
      if (onStateChangeCallback) onStateChangeCallback("listening");
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      if (onResultCallback) onResultCallback(transcript);
    };

    recognition.onend = () => {
      if (isListening) {
        // Restart automatically if recognition ends but still meant to be listening
        try {
          recognition.start();
        } catch (e) {
          isListening = false;
          if (onStateChangeCallback) onStateChangeCallback("idle");
        }
      } else {
        if (onStateChangeCallback) onStateChangeCallback("idle");
      }
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error", event.error);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        isListening = false;
        if (onStateChangeCallback) onStateChangeCallback("idle");
      }
    };
  }

  isListening = true;
  try {
    recognition.start();
  } catch (e) {
    console.error("Could not start recognition", e);
  }
}

export function stopListening(): void {
  isListening = false;
  if (recognition) {
    recognition.stop();
  }
  if (onStateChangeCallback) onStateChangeCallback("idle");
}
