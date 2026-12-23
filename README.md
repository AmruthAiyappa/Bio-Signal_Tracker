# Biosignal-Driven Human-Computer Interface (HCI)

A full-stack, real-time HCI control platform combining **synthetic multi-channel biosignals (EEG, EMG, ECG)**, **voice recognition + typed commands**, **spoken TTS responses**, and **safe allowlisted Windows OS control**.

Runs completely locally on Windows (and Linux/macOS for web/API) with **zero required external services** — PostgreSQL and OpenAI are both optional and lazy-loaded.

---

## Key Features

- **60fps Multi-Channel Biosignal Oscilloscope** — Live HTML5 `<canvas>` trace showing **EEG α/β** (with eye-blink artifact), **EMG** (bursts on spike), and **ECG** (P-QRS-T cardiac waveform synced to live BPM).
- **Interactive Biosignal → HCI Triggers** — Manual **`Trigger EMG`** and **`Trigger Blink`** controls emit real Socket.IO events that drive scroll/focus pulses when **Bio-Trigger Mode** is enabled.
- **Bidirectional Voice Assistant** — Chrome/Edge Web Speech API + typed command input (works in any browser) + **live Web Audio API microphone waveform visualizer** + **spoken Voice Reply (TTS)** toggle.
- **Safe Local Windows Laptop Control** — Allowlisted OS automation via `artifacts/api-server/src/lib/system-control.ts` and Windows Core Audio (`artifacts/api-server/src/utils/audio.ps1`):
  - Exact master volume (`set volume to 50`, `volume level`, explicit `mute`/`unmute`)
  - Screen brightness (`brightness up/down`, `set brightness to 70`)
  - App & folder launcher (`open calculator`, `open notepad`, `open vs code`, `open downloads`, etc.)
  - Dictation & shortcuts (`type hello world`, `press enter`, `undo`, `redo`, `save file`, `switch window`, `show desktop`)
  - Screen capture & power (`take screenshot`, `lock screen`, `sleep laptop`, 60s safety-delayed `shutdown`/`restart`, `cancel shutdown`)
  - Live hardware readouts (`battery status`, `cpu usage`, `ram usage`, `disk space`)
- **Unified `@workspace/command-engine`** — Single source of truth for normalization, phonetic corrections, URL protocol safety (`isSafeHttpUrl`), context-aware search (`lastSite`), and deterministic confidence scoring — shared by both client and server with unit tests.
- **High-Craft Motion UI** — Custom Framer Motion primitives (`SquashSwitch`, `HoldToConfirmButton`, `MagneticButton`, `GlidingTabBar`, `SkeletonHandoff`, `ProgressMorphButton`, `OriginAwarePopover`, `ExpandableSearch`, and `LiquidHeart` signal gauge).
- **Real-Time Activity Telemetry** — Socket.IO streaming logs with single-pass summaries, source tab filtering (`All / Bio / Voice / Cmd / Sys`), live expandable search, CSV export, and hold-to-clear safety.

---

## Architecture

```
Browser (React + Vite + Tailwind + Framer Motion)
  ├── BioOscilloscope (60fps Canvas: EEG / EMG / ECG)
  ├── MicVisualizer (Web Audio API AnalyserNode)
  ├── Voice + Typed Input + SpeechSynthesis (TTS)
  └── @workspace/command-engine (instant local matching)
           │
           ├── HTTP (/api/*) + Socket.IO (/api/socket.io)
           ▼
API Server (Express 5 + Socket.IO + pino)
  ├── Biosignal Sim Engine (1Hz + manual trigger events)
  ├── In-Memory Store (optional PostgreSQL via Drizzle)
  ├── AI Command Route (/api/ai/process + optional OpenAI fallback)
  └── System Control Engine (/api/system/execute + Core Audio audio.ps1)
```

---

## Quick Start (Local — Windows / macOS / Linux)

### Prerequisites
- Node.js 22+
- `pnpm` 10+ (or run via `npx -y pnpm@10`)

### Install
```powershell
npx -y pnpm@10 install
```

### Run Locally (2 Terminals)
```powershell
# Terminal 1 — API server (http://localhost:8080)
npx -y pnpm@10 run dev:api

# Terminal 2 — Dashboard (http://localhost:5173)
npx -y pnpm@10 run dev:web
```

Open **http://localhost:5173** in Chrome or Edge (for microphone input; typed commands work in every browser).

### Test, Typecheck & Build
```powershell
npx -y pnpm@10 run test
npx -y pnpm@10 run typecheck
npx -y pnpm@10 run build:api
npx -y pnpm@10 run build:web
```

---

## Optional Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` (API) / `5173` (web) | Server port |
| `BASE_PATH` | `/` | Dashboard base path |
| `API_PROXY_TARGET` | `http://localhost:8080` | Vite dev proxy target |
| `LOCAL_CONTROL_ENABLED` | `true` | Set `false` to disable local OS actions |
| `DATABASE_URL` | *(unset — in-memory)* | Enables PostgreSQL activity log persistence |
| `OPENAI_API_KEY` | *(unset — rules-only)* | Enables optional LLM fallback for unmatched phrases |

---

## Project Structure

```
Bio-Signal-Tracker/
├── artifacts/
│   ├── api-server/
│   │   └── src/
│   │       ├── app.ts, index.ts          # Express 5 + HTTP + graceful shutdown
│   │       ├── lib/
│   │       │   ├── biosignal-sim.ts      # 1Hz sim + manual EMG/blink triggers
│   │       │   ├── socketio.ts           # Real-time event hub
│   │       │   ├── store.ts              # In-memory store + optional Postgres
│   │       │   └── system-control.ts     # Allowlisted Windows OS automation
│   │       ├── routes/                   # health, voice, biosignal, logs, settings, ai, system
│   │       └── utils/audio.ps1           # Windows Core Audio exact volume control
│   └── biosignal-dashboard/
│       └── src/
│           ├── components/
│           │   ├── bio-oscilloscope.tsx  # 60fps EEG / EMG / ECG canvas
│           │   ├── mic-visualizer.tsx    # Live Web Audio API mic bars
│           │   └── motion-primitives.tsx # 9 reusable micro-interaction components
│           ├── hooks/useSocket.ts        # Socket.IO singleton hook
│           ├── pages/dashboard.tsx       # Main control dashboard
│           └── utils/                    # voice.ts (SR + TTS), commandProcessor.ts
└── lib/
    ├── api-spec/                         # OpenAPI contract
    ├── api-client-react/                 # Generated React Query hooks
    ├── api-zod/                          # Generated Zod schemas
    ├── command-engine/                   # Shared parser, normalizer, URL guard & unit tests
    ├── db/                               # Optional Drizzle PostgreSQL schema/client
    └── integrations-openai-ai-server/    # Optional lazy OpenAI client
```

---

## License

MIT
