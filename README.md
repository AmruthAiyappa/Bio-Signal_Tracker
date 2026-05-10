# Biosignal Driven Human Computer Interface

A full-stack, real-time research platform demonstrating how biological signals (EEG, EMG, eye tracking) and voice recognition can drive computer interactions — the foundation for assistive technology, neuroscience tooling, and next-generation HCI.

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Browser Client                        │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐  │
│  │  React+Vite  │  │  React Query │  │  Socket.IO    │  │
│  │  Dashboard   │  │  REST hooks  │  │  Client       │  │
│  └──────┬───────┘  └──────┬───────┘  └───────┬───────┘  │
└─────────┼─────────────────┼──────────────────┼──────────┘
          │                 │ HTTP              │ WS
          ▼                 ▼                  ▼
┌─────────────────────────────────────────────────────────┐
│               Shared Reverse Proxy (:80)                 │
│         Routes: /api → api-server, / → dashboard        │
└──────────────────────┬──────────────────────────────────┘
                       │
          ┌────────────┴────────────┐
          │      api-server         │
          │  Express 5 + Socket.IO  │
          │  ┌──────────────────┐   │
          │  │  REST Routes     │   │
          │  │  /api/voice      │   │
          │  │  /api/biosignal  │   │
          │  │  /api/logs       │   │
          │  │  /api/ai/process │   │
          │  │  /api/settings   │   │
          │  └──────────────────┘   │
          │  ┌──────────────────┐   │
          │  │  Biosignal Sim   │   │
          │  │  Engine (1Hz)    │   │
          │  └──────────────────┘   │
          │  ┌──────────────────┐   │
          │  │  In-Memory Store │   │
          │  │  Logs / Settings │   │
          │  └──────────────────┘   │
          └─────────────────────────┘
```

### Signal Flow

```
Biosignal Sim Engine (1s tick)
        │
        ├─── heartRate drift ──────────────────┐
        ├─── signalStrength drift ─────────────┤
        ├─── EMG spike (~8% frames) ───────────┤──► Socket.IO broadcast
        └─── Eye blink (~5% frames) ───────────┘    (biosignal:update)
                                                          │
                                                          ▼
                                               Browser: BPM sparkline
                                               Signal strength bar
                                               Spike / blink indicators
                                               Waveform animation

Microphone (Web Speech API)
        │
        ├─── noise strip (filler words)
        ├─── phonetic corrections (20+ rules)
        ├─── confidence threshold filter
        ├─── best-of-3 alternative selection
        │
        ├─► commandProcessor.ts (local match)
        │         │
        │         └─► executeCommand() → DOM action
        │
        └─► POST /api/ai/process
                  │
                  ├─► normalize + parse command
                  ├─► appendLog (command source)
                  ├─► Socket.IO broadcast
                  └─► return { action, target, confidence, response }
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Monorepo | pnpm workspaces |
| Runtime | Node.js 24 |
| Language | TypeScript 5.9 (strict) |
| Backend | Express 5 |
| Real-time | Socket.IO |
| Database | PostgreSQL + Drizzle ORM (ready) |
| Validation | Zod (via Orval codegen from OpenAPI) |
| Frontend | React 18 + Vite |
| Styling | Tailwind CSS v4 + shadcn/ui |
| Animations | Framer Motion |
| Charts | Recharts |
| API hooks | Orval-generated React Query hooks |
| Bundler | esbuild (server), Vite (client) |
| Logging | pino (structured JSON) |

---

## Quick Start

### Prerequisites
- Node.js 24+
- pnpm 10+
- PostgreSQL (optional — in-memory store used by default)

### Install
```bash
pnpm install
```

### Run (development)
```bash
# Terminal 1 — API server
pnpm --filter @workspace/api-server run dev

# Terminal 2 — Frontend dashboard
pnpm --filter @workspace/biosignal-dashboard run dev
```

Both are managed as Replit workflows and start automatically in the workspace.

### Typecheck
```bash
pnpm run typecheck
```

### Regenerate API hooks (after changing openapi.yaml)
```bash
pnpm --filter @workspace/api-spec run codegen
```

---

## Project Structure

```
biosignal-hci/
├── artifacts/
│   ├── api-server/
│   │   ├── src/
│   │   │   ├── app.ts              # Express app, middleware
│   │   │   ├── index.ts            # HTTP server + Socket.IO init
│   │   │   ├── lib/
│   │   │   │   ├── logger.ts       # pino singleton
│   │   │   │   ├── store.ts        # In-memory log/settings/voice state
│   │   │   │   ├── biosignal-sim.ts# 1Hz simulation engine
│   │   │   │   └── socketio.ts     # Socket.IO server, event handlers
│   │   │   └── routes/
│   │   │       ├── health.ts       # GET /api/healthz
│   │   │       ├── voice.ts        # GET /api/voice/status
│   │   │       ├── biosignal.ts    # GET /api/biosignal/status
│   │   │       ├── logs.ts         # GET/DELETE /api/logs, GET /api/logs/summary
│   │   │       ├── ai.ts           # POST /api/ai/process
│   │   │       └── settings.ts     # GET/PATCH /api/settings
│   │   └── build.mjs               # esbuild config
│   │
│   └── biosignal-dashboard/
│       └── src/
│           ├── App.tsx             # Root — dark mode, routing
│           ├── index.css           # Tailwind + CSS variables
│           ├── pages/
│           │   └── dashboard.tsx   # Main dashboard
│           ├── hooks/
│           │   └── useSocket.ts    # Socket.IO client hook
│           └── utils/
│               ├── voice.ts        # Web Speech API + noise reduction
│               └── commandProcessor.ts # Command matching + execution
│
└── lib/
    ├── api-spec/
    │   └── openapi.yaml            # API contract (source of truth)
    ├── api-client-react/           # Generated React Query hooks
    ├── api-zod/                    # Generated Zod validators
    └── db/                         # PostgreSQL + Drizzle ORM
```

---

## API Reference

### REST

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/healthz` | Server health (`{ status: "ok" }`) |
| GET | `/api/voice/status` | Current voice state |
| GET | `/api/biosignal/status` | Current biosignal snapshot |
| GET | `/api/logs` | Full activity log history |
| DELETE | `/api/logs` | Clear all logs |
| GET | `/api/logs/summary` | Count breakdown by level/source |
| POST | `/api/ai/process` | Parse voice command, return structured result |
| GET | `/api/settings` | Current system settings |
| PATCH | `/api/settings` | Update settings |

### WebSocket Events (Socket.IO at `/api/socket.io`)

**Server → Client:**

| Event | Payload | Description |
|---|---|---|
| `biosignal:update` | `BiosignalFrame` | Live signal data (1Hz) |
| `voice:update` | `{ status, description, lastUpdated }` | Voice state change |
| `logs:append` | `LogEntry` | New single log entry |
| `logs:snapshot` | `LogEntry[]` | Last 50 entries (on connect or clear) |
| `logs:summary` | `LogsSummary` | Updated counts (on any log change) |

**Client → Server:**

| Event | Payload | Description |
|---|---|---|
| `voice:setStatus` | `"idle" \| "listening" \| "processing" \| "error"` | Change voice state |
| `command:execute` | `{ command, action, target }` | Log a command execution |

---

## Voice Commands

The voice system uses three layers:

1. **Noise reduction** — strips filler words, applies phonetic corrections
2. **Local matching** — instant regex-based command dispatch
3. **AI endpoint** — backend parsing with confidence scoring

### Available Commands

| Category | Example Phrases |
|---|---|
| Navigation | go back, go forward, refresh, reload |
| Tabs | new tab, close tab |
| Scroll | scroll down/up, scroll to top/bottom, page down/up |
| Interact | click, tap, select all, copy, paste |
| Zoom | zoom in/out, reset zoom, fullscreen, maximize |
| Media | play, pause, mute, unmute, volume up/down, louder, quieter |
| Info | what time, what date, today's date |
| Sites | open youtube/github/gmail/chatgpt/netflix/spotify/reddit/wikipedia/replit/... |
| Search | search for [anything] |
| Any site | open [word] → word.com |
| Dashboard | clear logs, show settings, toggle simulation, toggle voice |
| Voice control | stop listening, stop voice |

---

## Biosignal Simulation

The simulation engine (`biosignal-sim.ts`) generates realistic synthetic signals at 1Hz:

- **Heart rate** — drifts naturally ±1 BPM per tick, bounded 55–110 BPM
- **Signal strength** — drifts ±2% per tick, bounded 60–100%
- **EMG spikes** — ~8% probability per tick; auto-logged when triggered
- **Eye blinks** — ~5% probability per tick; auto-logged periodically

When `biosignalSimEnabled` is toggled off in settings, the engine continues ticking but emits a `waiting` status with zeroed values.

**To connect real hardware:** replace `biosignal-sim.ts` with a driver that reads from your device SDK (OpenBCI, Muse, NeuroSky, etc.) and emits the same `BiosignalFrame` shape to the Socket.IO server.

---

## Settings

| Setting | Default | Effect |
|---|---|---|
| `voiceEnabled` | `true` | Gates the Start Listening button |
| `biosignalSimEnabled` | `true` | Pauses/resumes simulation output |
| `logRetentionCount` | `100` | UI preference (server caps at 200) |

Settings are stored in memory and reset on server restart. To persist them, write to the PostgreSQL DB via the `db` package.

---

## Connecting Real Hardware

1. Install your device SDK as a dependency in `api-server`
2. Replace the contents of `src/lib/biosignal-sim.ts` with your device driver
3. Emit the same shape on every sample:
```typescript
io.emit("biosignal:update", {
  status: "connected",
  signalStrength: 0.95,
  heartRate: 72,
  emgSpike: false,
  eyeBlink: false,
  lastUpdated: new Date().toISOString(),
});
```
4. The dashboard will immediately start displaying real data — no other changes needed.

---

## Connecting a Real AI Model

Replace the command parser in `src/routes/ai.ts` with an LLM call:

```typescript
import Anthropic from "@anthropic-ai/sdk";
const client = new Anthropic();

router.post("/ai/process", async (req, res) => {
  const { command } = ProcessAiCommandBody.parse(req.body);
  const message = await client.messages.create({
    model: "claude-opus-4-5",
    max_tokens: 256,
    messages: [{ role: "user", content: `HCI command: "${command}". Return JSON: { action, target, response }` }]
  });
  // parse + respond
});
```

---

## Troubleshooting

| Issue | Cause | Fix |
|---|---|---|
| WS indicator shows disconnected | Socket.IO path mismatch | Ensure client uses `path: "/api/socket.io"` |
| Voice button disabled | `voiceEnabled: false` in settings | Toggle the Voice System switch |
| BPM shows `--` | Biosignal sim disabled or WS not connected | Check WS status, toggle sim on |
| "Browser does not support speech recognition" | Safari / Firefox | Use Chrome or Edge |
| Port already in use | Another process on the port | Kill the process or change PORT env var |
| Logs not updating in real time | WS disconnected | Check server logs for Socket.IO errors |

---

## Deployment

The project is configured for Replit deployment. Click **Publish** to deploy to a `.replit.app` domain.

For self-hosted deployment:

```bash
# Build
pnpm --filter @workspace/api-server run build
pnpm --filter @workspace/biosignal-dashboard run build

# Run
NODE_ENV=production PORT=8080 node artifacts/api-server/dist/index.mjs
# Serve artifacts/biosignal-dashboard/dist/public as static files
```

Set these environment variables in production:
- `PORT` — API server port (default 8080)
- `DATABASE_URL` — PostgreSQL connection string (if using DB persistence)
- `SESSION_SECRET` — Session encryption key
- `NODE_ENV=production`

---

## License

MIT
