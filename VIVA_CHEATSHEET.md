# Viva & Demo Cheat-Sheet — Biosignal-Driven HCI

## 30-Second Elevator Pitch
> This project is a real-time, full-stack **Biosignal + Voice Human-Computer Interface** running locally on Windows. It pairs a **60fps multi-channel EEG/EMG/ECG oscilloscope** and interactive biosignal triggers with **bidirectional voice control** (Web Speech API + live mic visualizer + TTS replies) and **allowlisted OS-level automation** via Node.js and Windows Core Audio — with zero required external APIs or cloud dependencies.

---

## 2-Minute Live Demo Flow
1. **Live Telemetry:** Point out `WS` green indicator, `Sys Online`, live **BPM**, **Signal %**, **Liquid Heart** gauge, and the **60fps EEG / EMG / ECG oscilloscope**.
2. **Biosignal → HCI Link:** Click **`Trigger EMG`** (watch EMG channel burst + scroll pulse + log entry) and **`Trigger Blink`** (watch EEG blink artifact + confirm pulse).
3. **Full-Laptop Voice Control:** Run or speak:
   - `volume level` → reads real Windows master volume %
   - `set volume to 40` → adjusts real master volume
   - `battery status` / `cpu usage` / `ram usage` / `disk space` → live hardware stats
   - `open calculator` / `open notepad` / `take screenshot` → real OS action
   - `type hello world` → verbatim dictation (preserves noise words like `"hello"`)
4. **Safety & Craft:** Show **`Hold to Clear`** (release early to drain back), **`Export Logs (CSV)`** morphing progress bar, **`All / Bio / Voice / Cmd / Sys`** gliding tab pill, expandable log search, and **`Quick`** origin-aware command menu.
5. **Engineering Rigor:** Run `npx -y pnpm@10 run test` → **16/16 unit tests passing**.

---

## Honest Feature Breakdown (Native vs. Simulated vs. Browser-Gated)
| Layer | Status | Details |
|---|---|---|
| **Windows OS control** | Native & real | Apps, folders, exact Core Audio volume, brightness, screenshots, lock/sleep, delayed shutdown, hardware stats (`cpu`/`ram`/`disk`/`battery`). |
| **Voice input / TTS / Mic visualizer** | Native browser APIs | Chrome/Edge Web Speech API + Web Audio API `AnalyserNode` + `SpeechSynthesis`. Typed input works in all browsers. |
| **Command parser & safety** | Real & tested | Shared `@workspace/command-engine` with 16 unit tests, `isSafeHttpUrl()` guard, and allowlisted OS execution. |
| **EEG / EMG / ECG signals** | Simulated | 1Hz Socket.IO stream + manual trigger events feeding a 60fps canvas oscilloscope. Swappable for OpenBCI/Muse/MediaPipe by emitting the same `BiosignalFrame` JSON. |
| **Browser-restricted actions** | Limited by browser | `close tab` only closes app-opened tabs; `open <site>` may show a one-time `TAP TO OPEN` card due to popup blockers. |
| **Static info commands** | Static fallback | `dollar to rupees`, `population of India`, etc. return approximate text (no external finance API). |

---

## Likely Evaluator Questions & Concise Answers

**Q: Why is the backend allowlisted instead of running raw shell commands from voice?**
> Arbitrary shell execution from speech-to-text is a major security risk (a misheard phrase could run a destructive command). Every OS action maps to a strict typed allowlist (`APP_ALLOWLIST`, `FOLDER_ALLOWLIST`, `SPECIAL_KEYS`), and `shutdown`/`restart` include a 60-second safety delay with `cancel shutdown`.

**Q: How would you connect real EEG/EMG hardware?**
> Replace `artifacts/api-server/src/lib/biosignal-sim.ts` with a device driver (e.g., OpenBCI, Muse LSL, or webcam MediaPipe blink detection) that emits the exact same `BiosignalFrame` shape over Socket.IO. No frontend changes are needed.

**Q: Why does the command engine live in a shared package (`lib/command-engine`)?**
> To prevent client/server drift. Both the React dashboard and Express API import the exact same normalization, phonetic corrections, URL validation, and rule definitions — and we test them once with Node's native test runner.

**Q: What happens if PostgreSQL or OpenAI isn't configured?**
> Both clients are lazy-loaded and nullable. Without `DATABASE_URL`, logs stay in a bounded in-memory ring buffer (`settings.logRetentionCount`, 10–500). Without `OPENAI_API_KEY`, the server runs deterministically on the rule engine.
