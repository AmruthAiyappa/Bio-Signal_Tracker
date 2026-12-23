import { useEffect, useRef } from "react";

export interface MicVisualizerProps {
  active: boolean;
  bars?: number;
}

/**
 * Live Web Audio API microphone waveform bar visualizer.
 * Activates getUserMedia + AnalyserNode when listening; falls back cleanly to
 * flat idle bars when inactive or when mic permission is unavailable.
 */
export function MicVisualizer({ active, bars = 18 }: MicVisualizerProps) {
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (!active || !navigator.mediaDevices?.getUserMedia) {
      for (const el of barRefs.current) {
        if (el) el.style.height = "12%";
      }
      return;
    }

    let cancelled = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(s);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (cancelled) return;
          analyser.getByteFrequencyData(data);
          for (let i = 0; i < bars; i++) {
            const idx = Math.min(data.length - 1, Math.floor((i / bars) * data.length));
            const pct = Math.max(12, Math.round((data[idx] / 255) * 100));
            const el = barRefs.current[i];
            if (el) el.style.height = `${pct}%`;
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      })
      .catch(() => {
        // Permission denied or no mic — keep gentle static fallback bars
      });

    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      audioCtx?.close().catch(() => null);
    };
  }, [active, bars]);

  return (
    <div
      className="flex h-7 w-full items-end justify-center gap-1 mt-2"
      aria-label={active ? "Live microphone audio level" : "Microphone idle"}
    >
      {Array.from({ length: bars }).map((_, i) => (
        <div
          key={i}
          ref={(el) => {
            barRefs.current[i] = el;
          }}
          className={`w-1 rounded-full transition-[height] duration-75 ${
            active ? "bg-primary shadow-[0_0_6px_hsl(var(--primary)/0.6)]" : "bg-muted-foreground/30"
          }`}
          style={{ height: "12%" }}
        />
      ))}
    </div>
  );
}
