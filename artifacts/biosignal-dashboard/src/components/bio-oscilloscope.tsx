import { useEffect, useRef } from "react";

export interface BioOscilloscopeProps {
  heartRate: number;
  signalStrength: number;
  emgSpike: boolean;
  eyeBlink: boolean;
  connected: boolean;
}

/**
 * 60fps multi-channel biomedical oscilloscope (EEG / EMG / ECG) rendered on Canvas.
 * Syncs ECG QRS pulses to live BPM and reacts immediately to EMG spikes & eye blinks.
 */
export function BioOscilloscope({
  heartRate,
  signalStrength,
  emgSpike,
  eyeBlink,
  connected,
}: BioOscilloscopeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({
    heartRate: 72,
    signalStrength: 0.95,
    emgEnergy: 0,
    blinkEnergy: 0,
    connected: true,
    ecgPhase: 0,
    t: 0,
  });

  useEffect(() => {
    stateRef.current.heartRate = heartRate > 0 ? heartRate : 72;
    stateRef.current.signalStrength = signalStrength;
    stateRef.current.connected = connected;
    if (emgSpike) stateRef.current.emgEnergy = 1.0;
    if (eyeBlink) stateRef.current.blinkEnergy = 1.0;
  }, [heartRate, signalStrength, emgSpike, eyeBlink, connected]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const samples = 220;
    const eeg = new Float32Array(samples);
    const emg = new Float32Array(samples);
    const ecg = new Float32Array(samples);
    let raf = 0;

    // Synthetic P-QRS-T cardiac waveform helper (phase in [0, 1))
    const qrsSample = (p: number): number => {
      if (p < 0.08) return 0.16 * Math.sin((p / 0.08) * Math.PI); // P wave
      if (p < 0.16) return 0;
      if (p < 0.19) return -0.22 * Math.sin(((p - 0.16) / 0.03) * Math.PI); // Q dip
      if (p < 0.23) return 1.0 * Math.sin(((p - 0.19) / 0.04) * Math.PI); // R peak
      if (p < 0.27) return -0.34 * Math.sin(((p - 0.23) / 0.04) * Math.PI); // S dip
      if (p < 0.44) return 0;
      if (p < 0.62) return 0.28 * Math.sin(((p - 0.44) / 0.18) * Math.PI); // T wave
      return 0;
    };

    const drawChannel = (
      data: Float32Array,
      yCenter: number,
      amp: number,
      color: string,
      label: string,
      width: number,
    ) => {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.10)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, yCenter);
      ctx.lineTo(width, yCenter);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.font = "600 9px monospace";
      ctx.fillText(label, 6, yCenter - amp + 2);

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (let i = 0; i < data.length; i++) {
        const x = (i / (data.length - 1)) * width;
        const y = yCenter - data[i] * amp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    const loop = () => {
      const s = stateRef.current;
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Shift ring buffers left by 1 sample
      eeg.copyWithin(0, 1);
      emg.copyWithin(0, 1);
      ecg.copyWithin(0, 1);

      s.t += 0.016;
      const beatsPerSec = s.heartRate / 60;
      s.ecgPhase = (s.ecgPhase + 0.016 * beatsPerSec) % 1;

      const noise = (1 - Math.min(1, s.signalStrength)) * 0.25 + 0.03;

      if (!s.connected) {
        eeg[samples - 1] = 0;
        emg[samples - 1] = 0;
        ecg[samples - 1] = 0;
      } else {
        // EEG: alpha (10 Hz-like) + beta + blink artifact
        eeg[samples - 1] =
          0.42 * Math.sin(s.t * 11) +
          0.24 * Math.sin(s.t * 23) +
          0.85 * s.blinkEnergy * Math.sin(s.t * 18) +
          (Math.random() - 0.5) * noise;

        // EMG: quiet baseline + sharp bursts when spiked
        emg[samples - 1] =
          (Math.random() - 0.5) * (0.12 + s.emgEnergy * 1.45) +
          s.emgEnergy * 0.45 * Math.sin(s.t * 55);

        // ECG: realistic P-QRS-T synced to live BPM
        ecg[samples - 1] = qrsSample(s.ecgPhase) + (Math.random() - 0.5) * noise * 0.5;
      }

      // Smoothly decay transient event energy
      s.emgEnergy *= 0.94;
      s.blinkEnergy *= 0.92;

      ctx.clearRect(0, 0, width, height);

      // Subtle oscilloscope grid
      ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx < width; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }

      const row = height / 3;
      drawChannel(eeg, row * 0.5, row * 0.34, "hsl(183, 100%, 50%)", "EEG α/β", width);
      drawChannel(emg, row * 1.5, row * 0.34, "hsl(45, 100%, 58%)", "EMG", width);
      drawChannel(ecg, row * 2.5, row * 0.36, "hsl(152, 100%, 50%)", "ECG", width);

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="relative w-full h-36 rounded-lg border border-border bg-background/90 overflow-hidden">
      <canvas ref={canvasRef} className="w-full h-full block" aria-label="Live EEG, EMG, and ECG oscilloscope" />
    </div>
  );
}
