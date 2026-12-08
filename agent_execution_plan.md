# AGENT_PLAN.md — Nihongo Dojo Execution Specification

## 1. Core Objective

Build **Nihongo Dojo**, a speaking-first Japanese learning web application designed to take a complete beginner from **Zero → JLPT N3/N2 Business Japanese (*Keigo*) and Japanese job interviews**.

* **Primary Goal:** Personal daily speaking tool first, open-source engineering portfolio project second (no SaaS multi-tenancy, auth, or billing overhead in Phase 1).
* **Hybrid Local/Cloud Stack:** Run daily drills at **$0/mo** using local **VOICEVOX Engine** (GPU `nvidia-latest` with CPU fallback; TTS + mora pitch metadata), local **`kotoba-whisper-v2.0-faster`** (Japanese ASR), local **`fugashi` + UniDic** (tokenization, Furigana, dictionary pitch accent), and dual free-tier structured JSON LLM providers (**Gemini** `gemini-2.5-flash` or **Groq** `llama-3.3-70b-versatile`, switchable live via UI/API). Support optional low-budget cloud live audio (Gemini Live / Realtime API) in Phase 2+ behind thin provider interfaces.
* **Three-Phase Rollout:**
  * **Phase 1 (Core MVP — Pre-N5 to N5):** Guided shadowing drills with Furigana & pitch contours, scripted push-to-talk roleplay with live grammar/naturalness diffs, recurring `mistakes_log` prompt injection, and one-click **FSRS-7** (`ts-fsrs` v6) card mining persisted in SQLite.
  * **Phase 2 (Fluency Engine — N4):** Real-time streaming voice chat with VAD barge-in (strict 5-minute session cap), deterministic $F_0$ pitch-contour comparison against reference TTS, and 8 N4 workplace/daily scenarios.
  * **Phase 3 (Workplace & Hiring — N3 to N2):** Keigo Register Grader (*Teineigo / Sonkeigo / Kenjougo*) with Peer/Manager/Client persona toggles, 8 N3 scenarios, and a multi-round Mock Japanese Job Interviewer with STAR rubric across 6 N2 scenarios.

---

## 2. Relevant File Paths & Architecture Boundaries

### Monorepo Layout

```text
nihongo-dojo/
├── docker-compose.yml                  # VOICEVOX Engine GPU container (port 50021; CPU fallback commented)
├── setup.sh                            # One-command env & dependency bootstrap
├── .env.example                        # Root backend/provider config template
├── .gitignore                          # Excludes .env, *.db*, audio_cache/*.wav, .venv, node_modules
├── data/
│   ├── nihongo_dojo.db                 # SQLite DB (WAL mode; auto-created on FastAPI boot)
│   ├── audio_cache/                    # SHA-256 cached WAV files from VOICEVOX
│   └── scenarios/
│       └── stage_0_1_seed.json         # 4 Pre-N5 drills + 8 N5 scenarios
├── backend/
│   ├── pyproject.toml                  # uv-managed Python 3.11+ dependencies
│   └── app/
│       ├── main.py                     # FastAPI app, lifespan init/seeding, CORS, healthcheck
│       ├── config.py                   # pydantic-settings (ASR/TTS/LLM toggles & paths)
│       ├── db/
│       │   ├── schema.sql              # Portable SQLite/Postgres DDL (6 tables)
│       │   ├── database.py             # Async aiosqlite CRUD, mastery gate, unlocking
│       │   └── seed.py                 # Idempotent JSON scenario upserter
│       ├── services/
│       │   ├── asr.py                  # kotoba-whisper-v2.0-faster (lazy-loaded, PyAV WebM/Opus)
│       │   ├── tts.py                  # VOICEVOX /audio_query + /synthesis + WAV disk cache
│       │   ├── nlp.py                  # fugashi + UniDic tokenizer, Furigana & aType accent
│       │   └── llm.py                  # Dual Gemini / Groq structured JSON tutor + mistakes_log injection
│       └── api/
│           ├── scenarios.py            # GET /api/scenarios, POST /unlock, POST /sessions, GET /mistakes
│           ├── shadowing.py            # POST /api/shadowing/synthesize (SQLite + disk cached)
│           ├── roleplay.py             # WS /ws/roleplay/{session_id} & GET/POST /api/llm/provider
│           └── srs.py                  # GET/POST/PATCH/DELETE /api/srs/cards (FSRS-7 sync)
└── frontend/
    ├── package.json                    # Next.js, TypeScript, Tailwind, ts-fsrs (^6.0.0), lucide-react
    ├── .env.local.example              # NEXT_PUBLIC_API_URL & NEXT_PUBLIC_WS_URL
    └── src/
        ├── types/dojo.ts               # Shared API/WebSocket TypeScript contracts
        ├── lib/
        │   ├── api.ts                  # Typed REST client for FastAPI endpoints
        │   └── fsrs.ts                 # ts-fsrs v6 DefaultScheduler (FSRS-7) wrapper
        ├── components/
        │   ├── Navbar.tsx              # Navigation, live VOICEVOX health dot, LLM switch, due SRS badge
        │   ├── LlmProviderSwitch.tsx   # Live Gemini / Groq provider toggle synced across pages
        │   ├── RubyTranscript.tsx      # <ruby> Furigana renderer + VOICEVOX PitchContour plotter
        │   └── AudioRecorder.tsx       # MediaRecorder (WebM/Opus) with Spacebar push-to-talk
        └── app/
            ├── page.tsx                # Scenario dashboard, unlock controls, recurring mistakes
            ├── shadowing/page.tsx      # Speed (0.8x/1.0x/1.15x), loop, pitch overlay, click-to-mine
            ├── roleplay/page.tsx       # Persisted WS session, auto-play opener, grammar diffs
            └── review/page.tsx         # Speaking-first FSRS-7 review deck backed by SQLite
```

### Strict Architecture Boundaries & Invariants

1. **Frontend (`frontend/`)** owns UI state, `<ruby>` rendering, high/low pitch visualization, browser microphone capture (`audio/webm;codecs=opus`), and client-side `ts-fsrs` interval previewing. It **must never** call Gemini, Groq, VOICEVOX, or SQLite directly.
2. **Backend (`backend/`)** owns all AI inference, Japanese NLP, audio caching, and persistence.
   * **Deterministic Pitch & Furigana Rule:** Never ask an LLM to judge spoken pitch accent or generate Furigana. Always use `fugashi` (UniDic `aType` + `kana`) for dictionary-form SRS cards and VOICEVOX `/audio_query` (`accent_phrases`) for sentence-level shadowing overlays.
   * **VRAM & Boot Safety:** VOICEVOX runs via Docker (`voicevox/voicevox_engine:nvidia-latest`, with `cpu-ubuntu20.04-latest` documented as CPU fallback in `docker-compose.yml`), while `kotoba-whisper-v2.0-faster` uses `int8_float16`. Default `ASR_EAGER_LOAD=false` so FastAPI boots immediately and loads Whisper on the first mic turn.
   * **Persistence Portability:** Keep `schema.sql` portable (`TEXT` for JSON and ISO-8601 timestamps) so migrating from SQLite WAL to PostgreSQL requires only swapping the connection string and `TEXT` -> `JSONB`.
   * **Live Audio Cost Guardrail (Phase 2+):** Cap any end-to-end streaming audio session (Gemini Live / Realtime) at **5 minutes** to prevent quadratic audio-context token growth.

---

## 3. Ordered Step-by-Step Implementation Checklist

### Phase 1: Core MVP (Pre-N5 → N5)

- [x] **Step 1 — Infrastructure & Schema:** Create `docker-compose.yml` (VOICEVOX on `50021`), `.env.example`, `.gitignore`, and `backend/app/db/schema.sql` (`scenarios`, `sessions`, `turns`, `mistakes_log`, `srs_cards`, `shadowing_cache`).
- [x] **Step 2 — Core Backend Services:** Implement `config.py`, `services/nlp.py` (`fugashi` + UniDic), `services/tts.py` (VOICEVOX + SHA-256 WAV cache), `services/asr.py` (`kotoba-whisper-v2.0-faster` with `condition_on_previous_text=False`, `vad_filter=True`), and `services/llm.py` (Dual Gemini/Groq structured JSON `RoleplayTurnOutput` + live provider switch).
- [x] **Step 3 — Curriculum Seed Data:** Author `data/scenarios/stage_0_1_seed.json` (4 Stage 0 drills + 8 Stage 1 N5 scenarios with `opening_line_ja`, `shadowing_seed_lines`, `user_objectives`, and `grading_rubric`) and `backend/app/db/seed.py`.
- [x] **Step 4 — Async Persistence & REST/WS API:** Implement `db/database.py` (`aiosqlite` WAL mode, auto-init/seed on boot) and wire `api/scenarios.py`, `api/shadowing.py`, `api/roleplay.py` (opener synthesis, top-5 `mistakes_log` injection, mastery gate `>=70%` objectives & `<=2` errors, auto-unlocking), and `api/srs.py`.
- [x] **Step 5 — Wired Next.js Frontend:** Implement `types/dojo.ts`, `lib/api.ts`, `lib/fsrs.ts` (`ts-fsrs` v6 / `FSRS-7`), `Navbar.tsx`, `RubyTranscript.tsx` (`RubyTranscript` + `PitchContour`), `AudioRecorder.tsx`, and pages `/`, `/shadowing`, `/roleplay`, `/review`.
- [ ] **Step 6 — Local Environment Bootstrap & Git Push:** Run `./setup.sh`, set `GEMINI_API_KEY` and/or `GROQ_API_KEY` in `.env`, verify `.gitignore` excludes secrets/DB/WAVs, and commit/push initial commit to GitHub.
- [ ] **Step 7 — End-to-End Smoke Test:** Boot VOICEVOX Docker, FastAPI, and Next.js; verify green **VOICEVOX Ready** badge, shadowing audio + pitch rendering, mic roleplay + grammar diff, and SQLite FSRS-7 mining/review.

### Phase 2: Fluency Engine (N4)

- [ ] **Step 8 — Streaming Voice Chat:** Add WebSocket VAD barge-in and an optional cloud live-audio provider (`Gemini Live` / `Realtime`) with a hard 5-minute session timer.
- [ ] **Step 9 — Visual $F_0$ Pitch-Accent Analyzer:** Extract user fundamental frequency ($F_0$) deterministically from recorded audio and overlay it against VOICEVOX reference mora pitch contours in `RubyTranscript.tsx`.
- [ ] **Step 10 — Stage 2 (N4) Curriculum Pack:** Author `data/scenarios/stage_2_seed.json` (8 modules: apartment viewing, phone support, casual lunch, bug report, peer code review, delay Ho-Ren-So, recruiter screen, 2-min project pitch) and upsert via `seed.py`.

### Phase 3: Workplace & Hiring Mastery (N3 → N2)

- [ ] **Step 11 — Stage 3 Keigo Grader & N3 Pack:** Add Persona Toggle (`Peer` / `Manager` / `Client`), Pydantic Keigo register grading schema (*Teineigo / Sonkeigo / Kenjougo*), and `data/scenarios/stage_3_seed.json` (8 workplace modules).
- [ ] **Step 12 — Stage 4 Mock Interviewer & N2 Pack:** Add multi-round Mock Interview mode with dynamic follow-up probing, STAR-method + register scorecard, and `data/scenarios/stage_4_seed.json` (6 hiring modules).

---

## 4. Explicit Validation & Testing Commands

Run all commands from the `nihongo-dojo/` repository root unless noted.

### 4.1 Environment & Infrastructure Checks
```bash
# 1. Verify required runtimes (Node 24+ required for ts-fsrs v6)
docker --version && uv --version && node -v

# 2. Bootstrap env files and dependencies
chmod +x setup.sh && ./setup.sh

# 3. Start VOICEVOX Engine and verify port 50021
docker compose up -d
curl -sf http://localhost:50021/version && echo " -> VOICEVOX OK"
```

### 4.2 Database & Backend Validation
```bash
# 1. Verify Python syntax across all backend modules
uv --directory backend run python -m compileall -q app

# 2. Initialize & seed SQLite DB explicitly (also runs automatically on FastAPI startup)
uv --directory backend run python -m app.db.seed
uv --directory backend run python -c "import sqlite3; c=sqlite3.connect('../data/nihongo_dojo.db'); print(c.execute('SELECT stage, COUNT(*) FROM scenarios GROUP BY stage ORDER BY stage').fetchall())"
# Expected output: [(0, 4), (1, 8)] (equivalent to sqlite3 CLI: 0|4 and 1|8)

# 3. Start FastAPI server
uv --directory backend run uvicorn app.main:app --reload --port 8000
```

### 4.3 Backend API Smoke Tests (in a second terminal)
```bash
# 1. Health check (confirms VOICEVOX connectivity)
curl -sf http://localhost:8000/health | jq .

# 2. List seeded scenarios
curl -sf http://localhost:8000/api/scenarios | jq 'length, .[0].id'

# 3. Test fugashi + VOICEVOX shadowing pipeline & WAV caching
curl -sf -X POST http://localhost:8000/api/shadowing/synthesize \
  -H "Content-Type: application/json" \
  -d '{"text_ja":"昨日はログイン画面を作りました。","speed_scale":0.85}' \
  | jq '{tokens: (.tokens | length), accent_phrases: (.accent_phrases | length), has_audio: (.audio_base64 | length > 100)}'

# 4. Verify SRS endpoint responds cleanly
curl -sf http://localhost:8000/api/srs/cards | jq 'length'
```

### 4.4 Frontend Typecheck, Build & E2E Smoke Verification
```bash
# 1. TypeScript typecheck & production build validation
cd frontend
npx tsc --noEmit
npm run build

# 2. Launch dev server
npm run dev
```

**Manual 4-Point E2E Verification (`http://localhost:3000`):**
1. **Dashboard (`/`):** Top-right status dot is green (**VOICEVOX Ready**); all 12 Stage 0–1 scenarios render.
2. **Shadowing (`/shadowing`):** Play line 1 of *Mora Timing & Pitch Minimal Pairs* at `0.8x`; confirm WAV audio plays, `<ruby>` Furigana toggles cleanly, and pitch-drop markers render.
3. **Roleplay (`/roleplay`):** Open *Simple Daily Standup*; confirm Tanaka-san's Japanese greeting auto-plays, press `Space` to record/send a Japanese turn, confirm transcript + grammar diff render, and click a word to mine it.
4. **FSRS Review (`/review`):** Confirm the mined card appears in the due queue, replay its audio, reveal pitch metadata, and submit a rating (`Good`)—reload the page to verify SQLite persistence.