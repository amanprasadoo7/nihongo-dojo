import json
from typing import Any
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from app.config import settings
from app.db import database as db

router = APIRouter(prefix="/api", tags=["roadmap"])


def _load_roadmap() -> dict[str, Any]:
    if not settings.roadmap_file_path.exists():
        raise HTTPException(status_code=500, detail="roadmap.json not found")
    return json.loads(settings.roadmap_file_path.read_text(encoding="utf-8"))


def _flatten_nodes(units: list[dict[str, Any]]) -> list[dict[str, Any]]:
    ordered: list[dict[str, Any]] = []
    for unit in units:
        for node in unit.get("nodes", []):
            ordered.append(node)
    return ordered


class CompleteNodeRequest(BaseModel):
    words_spoken: int = 0


@router.get("/roadmap")
async def get_roadmap():
    roadmap = _load_roadmap()
    units = roadmap.get("units", [])
    progress_by_node = await db.sync_roadmap_progress(units)

    total_words_spoken = 0
    completed_nodes = 0
    total_nodes = 0
    next_node_id: str | None = None

    enriched_units = []
    for unit in units:
        unit_completed = 0
        enriched_nodes = []
        for node in unit.get("nodes", []):
            total_nodes += 1
            p = progress_by_node.get(node["id"], {})
            status = p.get("status", "locked")
            words_spoken = int(p.get("words_spoken", 0) or 0)
            total_words_spoken += words_spoken
            if status == "completed":
                completed_nodes += 1
                unit_completed += 1
            elif status == "available" and next_node_id is None:
                next_node_id = node["id"]

            enriched_nodes.append(
                {
                    **node,
                    "status": status,
                    "completed_at": p.get("completed_at"),
                    "words_spoken": words_spoken,
                }
            )

        enriched_units.append(
            {
                **unit,
                "nodes": enriched_nodes,
                "completed_count": unit_completed,
                "total_count": len(enriched_nodes),
            }
        )

    return {
        "title": roadmap.get("title", "Zen Path"),
        "units": enriched_units,
        "total_words_spoken": total_words_spoken,
        "completed_nodes": completed_nodes,
        "total_nodes": total_nodes,
        "next_node_id": next_node_id,
    }


@router.post("/roadmap/{node_id}/complete")
async def complete_node(node_id: str, req: CompleteNodeRequest):
    roadmap = _load_roadmap()
    units = roadmap.get("units", [])
    await db.sync_roadmap_progress(units)
    flat = _flatten_nodes(units)

    idx = next((i for i, n in enumerate(flat) if n["id"] == node_id), None)
    if idx is None:
        raise HTTPException(status_code=404, detail=f"Roadmap node '{node_id}' not found")

    current_node = flat[idx]
    next_node_id = flat[idx + 1]["id"] if idx + 1 < len(flat) else None

    result = await db.complete_roadmap_node(
        node_id=node_id,
        unit_id=current_node["unit_id"],
        next_node_id=next_node_id,
        words_spoken=req.words_spoken,
    )
    return result


@router.post("/roadmap/{node_id}/seed-srs")
async def seed_node_srs(node_id: str, request: Request):
    roadmap = _load_roadmap()
    flat = _flatten_nodes(roadmap.get("units", []))
    node = next((n for n in flat if n["id"] == node_id), None)
    if not node:
        raise HTTPException(status_code=404, detail=f"Roadmap node '{node_id}' not found")

    seed_cards = node.get("seed_cards", [])
    seeded: list[dict[str, Any]] = []
    tts = request.app.state.tts

    for item in seed_cards:
        audio_path = item.get("audio_path")
        if not audio_path and item.get("sentence_ja"):
            try:
                synth = await tts.synthesize(text=item["sentence_ja"], speed_scale=0.9)
                audio_path = synth.relative_path
            except Exception:
                audio_path = None

        card = await db.upsert_roadmap_srs_card(
            {
                "id": item["id"],
                "target_word": item["target_word"],
                "reading_hira": item.get("reading_hira", ""),
                "pitch_pattern": item.get("pitch_pattern"),
                "meaning_en": item.get("meaning_en", ""),
                "sentence_ja": item["sentence_ja"],
                "sentence_en": item.get("sentence_en", ""),
                "audio_path": audio_path,
            }
        )
        # Attach base64 audio if cached
        from app.api.srs import _attach_audio

        seeded.append(_attach_audio(card))

    return {"node_id": node_id, "cards": seeded}


@router.post("/asr/transcribe")
async def transcribe_audio_check(
    request: Request,
    expected_ja: str = "",
):
    audio_bytes = await request.body()
    if len(audio_bytes) < 400:
        raise HTTPException(status_code=400, detail="Audio clip too short")

    asr = request.app.state.asr
    nlp = request.app.state.nlp

    try:
        transcript_ja = await asr.transcribe(audio_bytes)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"ASR unavailable: {exc}") from exc

    tokens = nlp.analyze(transcript_ja) if transcript_ja else []
    romaji = " ".join(t["romaji"] for t in tokens if t.get("romaji")).strip()

    return {
        "transcript_ja": transcript_ja,
        "romaji": romaji,
        "tokens": tokens,
        "expected_ja": expected_ja,
    }
