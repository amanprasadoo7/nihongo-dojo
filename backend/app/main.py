from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import roadmap, roleplay, scenarios, shadowing, srs
from app.config import settings
from app.db.database import init_db
from app.services.asr import KotobaASR
from app.services.llm import TutorLLM
from app.services.nlp import JapaneseNLP
from app.services.tts import VoicevoxTTS


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    app.state.nlp = JapaneseNLP()
    app.state.tts = VoicevoxTTS()
    app.state.asr = KotobaASR(eager_load=settings.asr_eager_load)
    app.state.llm = TutorLLM()
    yield
    await app.state.tts.close()
    await app.state.llm.close()


app = FastAPI(title="Nihongo Dojo API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.cors_origin, "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(scenarios.router)
app.include_router(roadmap.router)
app.include_router(shadowing.router)
app.include_router(srs.router)
app.include_router(roleplay.router)


@app.get("/health")
async def health():
    voicevox_ok = await app.state.tts.is_healthy()
    llm_status = app.state.llm.status()
    return {
        "status": "ok",
        "voicevox_online": voicevox_ok,
        "gemini_configured": llm_status["providers"]["gemini"]["configured"],
        "groq_configured": llm_status["providers"]["groq"]["configured"],
        "llm_provider": llm_status["provider"],
        "llm_model": llm_status["model"],
        "llm_configured": llm_status["configured"],
        "providers": llm_status["providers"],
        "asr_model": settings.asr_model_id,
    }
