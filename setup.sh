#!/usr/bin/env bash
set -euo pipefail

echo "==> Checking prerequisites..."
command -v docker >/dev/null 2>&1 || { echo "Missing: docker"; exit 1; }
command -v uv >/dev/null 2>&1 || { echo "Missing: uv (https://docs.astral.sh/uv/)"; exit 1; }
command -v node >/dev/null 2>&1 || { echo "Missing: node (v24+ recommended for ts-fsrs v6)"; exit 1; }

echo "Docker: $(docker --version)"
echo "uv:     $(uv --version)"
echo "Node:   $(node --version)"

if [ ! -f .env ]; then
  cp .env.example .env
  echo "==> Created .env from .env.example (edit .env to add your GEMINI_API_KEY or GROQ_API_KEY)"
else
  echo "==> .env already exists, keeping existing file."
fi

if [ ! -f frontend/.env.local ]; then
  cp frontend/.env.local.example frontend/.env.local
  echo "==> Created frontend/.env.local"
fi

mkdir -p data/audio_cache

echo "==> Installing Python backend dependencies via uv..."
(cd backend && uv sync)

echo "==> Installing Next.js frontend dependencies via npm..."
(cd frontend && npm install)

echo ""
echo "Setup complete! Next steps:"
echo "  1. Add GEMINI_API_KEY and/or GROQ_API_KEY in .env (set LLM_PROVIDER=gemini|groq, and ASR_DEVICE=cpu / ASR_COMPUTE_TYPE=int8 if not using CUDA)"
echo "  2. Start VOICEVOX:  docker compose up -d"
echo "  3. Start Backend:   cd backend && uv run uvicorn app.main:app --reload --port 8000"
echo "  4. Start Frontend:  cd frontend && npm run dev"
echo "  5. Open:            http://localhost:3000"
