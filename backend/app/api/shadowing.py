import base64
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from app.config import settings
from app.db import database as db
from app.services.tts import VoicevoxTTS

router = APIRouter(prefix="/api/shadowing", tags=["shadowing"])


class ShadowingRequest(BaseModel):
    text_ja: str
    speaker_id: int = 13
    speed_scale: float = 1.0


@router.post("/synthesize")
async def synthesize_shadowing(req: ShadowingRequest, request: Request):
    nlp = request.app.state.nlp
    tts: VoicevoxTTS = request.app.state.tts
    cache_key = VoicevoxTTS.make_cache_key(req.text_ja, req.speaker_id, req.speed_scale)

    # 1. Fast path: hit SQLite metadata cache + WAV file on disk
    cached = await db.get_shadowing_cache(cache_key)
    if cached:
        wav_path = settings.audio_cache_dir / cached["audio_path"]
        if wav_path.exists():
            tokens = [nlp.enrich_token(dict(t)) for t in cached["tokens"]]
            return {
                "text_ja": req.text_ja,
                "tokens": tokens,
                "accent_phrases": cached["accent_phrases"],
                "audio_base64": base64.b64encode(wav_path.read_bytes()).decode("ascii"),
                "cached": True,
            }

    # 2. Compute fugashi tokens + VOICEVOX audio and persist cache
    tokens = nlp.analyze(req.text_ja)
    try:
        synth = await tts.synthesize(
            text=req.text_ja,
            speaker_id=req.speaker_id,
            speed_scale=req.speed_scale,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"VOICEVOX synthesis failed (is Docker running on {settings.voicevox_base_url}?): {exc}",
        ) from exc

    await db.save_shadowing_cache(
        cache_key=synth.cache_key,
        text_ja=req.text_ja,
        speaker_id=req.speaker_id,
        speed_scale=req.speed_scale,
        audio_path=synth.relative_path,
        tokens=tokens,
        accent_phrases=synth.accent_phrases,
    )

    return {
        "text_ja": req.text_ja,
        "tokens": tokens,
        "accent_phrases": synth.accent_phrases,
        "audio_base64": base64.b64encode(synth.wav_bytes).decode("ascii"),
        "cached": False,
    }
