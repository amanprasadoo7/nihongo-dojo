# Nihongo Dojo — Phase 1 (Zero → JLPT N3/N2 Business Japanese)

Speaking-first Japanese learning app built for local daily practice:
- **Shadowing Drills**: `fugashi` + UniDic Furigana & pitch accent + local **VOICEVOX** synthesis with speed control (`0.8x` / `1.0x` / `1.15x`).
- **Roleplay Tutor**: Push-to-talk WebSocket (`kotoba-whisper-v2.0-faster` → Gemini or Groq structured JSON grammar diff & mistake injection → VOICEVOX voice reply).
- **Speaking-First SRS**: One-click phrase/word mining synced to SQLite with **FSRS-7 (`ts-fsrs` v6)**.

## Prerequisites
- Docker (for VOICEVOX Engine)
- Python 3.11+ and `uv`
- Node.js 24+ (required by `ts-fsrs` v6)
- A free Gemini (`GEMINI_API_KEY`) or Groq (`GROQ_API_KEY`) API key (`LLM_PROVIDER=gemini` or `groq`, switchable live in the UI)

## Local Launch (5 Minutes)

### 1. Configure Environment
```bash
cp .env.example .env
# Edit .env and set GEMINI_API_KEY and/or GROQ_API_KEY + LLM_PROVIDER=gemini|groq (and ASR_DEVICE=cpu / ASR_COMPUTE_TYPE=int8 if not using CUDA)
cp frontend/.env.local.example frontend/.env.local
```

### 2. Start VOICEVOX Engine
```bash
docker compose up -d
curl -s http://localhost:50021/version
```

### 3. Install & Start FastAPI Backend
The backend auto-initializes SQLite (`data/nihongo_dojo.db`) and seeds the 12 Stage 0 & Stage 1 scenarios on startup.
```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload --port 8000
```
*(Optional: manually re-seed after editing `data/scenarios/stage_0_1_seed.json` via `uv run python -m app.db.seed`.)*

### 4. Install & Start Next.js Frontend
```bash
cd frontend
npm install
npm run dev
```

### 5. End-to-End Smoke Test
1. Open `http://localhost:3000` — verify the header status dot shows **VOICEVOX Ready** and all 12 Stage 0–1 scenarios appear.
2. Click **Shadow** on *Mora Timing & Pitch Minimal Pairs* — play a line at `0.8x` and confirm Furigana + pitch contours render.
3. Click **Roleplay** on *Simple Daily Standup* — verify Tanaka-san's opening line auto-plays, press `Space` to speak, check live grammar diffs, and click a word to mine it.
4. Open `/review` — speak the mined card aloud, reveal, and rate with FSRS-7 (`Again` / `Hard` / `Good` / `Easy`).

## Push to GitHub
```bash
git init
git add .
git commit -m "feat: Phase 1 MVP (FastAPI + VOICEVOX + fugashi + kotoba-whisper + Next.js FSRS-7)"
git branch -M main
git remote add origin https://github.com/<your-username>/nihongo-dojo.git
git push -u origin main
```
