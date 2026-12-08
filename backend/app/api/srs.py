import base64
from typing import Any
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from app.config import settings
from app.db import database as db

router = APIRouter(prefix="/api/srs", tags=["srs"])


class CreateCardRequest(BaseModel):
    source_turn_id: int | None = None
    target_word: str
    reading_hira: str = ""
    pitch_pattern: str | None = None
    meaning_en: str = ""
    sentence_ja: str
    sentence_en: str = ""
    audio_path: str | None = None
    due: str | None = None
    fsrs_state: dict[str, Any] = Field(default_factory=dict)


class ReviewCardRequest(BaseModel):
    due: str
    fsrs_state: dict[str, Any]
    reps: int = 0
    lapses: int = 0
    state: int = 0
    last_review: str


def _attach_audio(card: dict[str, Any]) -> dict[str, Any]:
    audio_b64 = None
    if card.get("audio_path"):
        p = settings.audio_cache_dir / card["audio_path"]
        if p.exists():
            audio_b64 = base64.b64encode(p.read_bytes()).decode("ascii")
    return {**card, "audio_base64": audio_b64}


@router.get("/cards")
async def get_cards(due_only: bool = False):
    cards = await db.list_srs_cards(due_only=due_only)
    return {"cards": [_attach_audio(c) for c in cards], "count": len(cards)}


@router.post("/cards")
async def create_card(req: CreateCardRequest, request: Request):
    audio_path = req.audio_path
    if not audio_path and req.sentence_ja:
        try:
            synth = await request.app.state.tts.synthesize(
                text=req.sentence_ja,
                speed_scale=0.95,
            )
            audio_path = synth.relative_path
        except Exception:
            audio_path = None

    card = await db.create_srs_card({**req.model_dump(), "audio_path": audio_path})
    return {"card": _attach_audio(card)}


@router.patch("/cards/{card_id}/review")
async def review_card(card_id: str, req: ReviewCardRequest):
    updated = await db.update_srs_card_review(
        card_id=card_id,
        due=req.due,
        fsrs_state=req.fsrs_state,
        reps=req.reps,
        lapses=req.lapses,
        state=req.state,
        last_review=req.last_review,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="SRS card not found")
    return {"card": _attach_audio(updated)}


@router.delete("/cards/{card_id}")
async def remove_card(card_id: str):
    ok = await db.delete_srs_card(card_id)
    if not ok:
        raise HTTPException(status_code=404, detail="SRS card not found")
    return {"deleted": True, "id": card_id}
