import base64
import json
from fastapi import APIRouter, HTTPException, Request, WebSocket, WebSocketDisconnect
from pydantic import BaseModel
from app.config import settings
from app.db import database as db

router = APIRouter(tags=["roleplay"])


def _get_opening_hint_chips(unit_id: str | None, scenario_id: str) -> list[dict]:
    if not settings.roadmap_file_path.exists():
        return []
    try:
        roadmap = json.loads(settings.roadmap_file_path.read_text(encoding="utf-8"))
        for unit in roadmap.get("units", []):
            if unit_id and unit.get("id") != unit_id:
                continue
            for node in unit.get("nodes", []):
                if node.get("type") == "roleplay" and (
                    node.get("scenario_id") == scenario_id or unit_id
                ):
                    chips = node.get("opening_hint_chips", [])
                    if chips:
                        return chips
    except Exception:
        return []
    return []


class SetProviderRequest(BaseModel):
    provider: str


@router.get("/api/llm/provider")
async def get_llm_provider(request: Request):
    return request.app.state.llm.status()


@router.post("/api/llm/provider")
async def set_llm_provider(req: SetProviderRequest, request: Request):
    llm = request.app.state.llm
    try:
        llm.set_provider(req.provider)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return llm.status()


@router.websocket("/ws/roleplay/{session_id}")
async def roleplay_ws(
    ws: WebSocket,
    session_id: str,
    provider: str | None = None,
    guided_mode: bool = False,
    unit_id: str | None = None,
    max_turns: int | None = None,
):
    await ws.accept()

    session = await db.get_session(session_id)
    if not session:
        await ws.send_json({"type": "error", "message": "Session not found"})
        await ws.close(code=4004)
        return

    scenario_row = await db.get_scenario(session["scenario_id"])
    if not scenario_row:
        await ws.send_json({"type": "error", "message": "Scenario not found"})
        await ws.close(code=4004)
        return

    spec = scenario_row["spec"]
    speaker_id = scenario_row["voicevox_speaker_id"]
    audio_speed = float(session.get("audio_speed") or 0.95)
    nlp = ws.app.state.nlp
    tts = ws.app.state.tts
    asr = ws.app.state.asr
    llm = ws.app.state.llm

    session_provider: str | None = None
    if provider is not None:
        try:
            session_provider = llm.normalize_provider(provider)
        except ValueError as exc:
            await ws.send_json({"type": "error", "message": str(exc)})
            await ws.close(code=4003)
            return

    existing_turns = await db.get_session_turns(session_id)
    history = [{"speaker": t["speaker"], "text_ja": t["text_ja"]} for t in existing_turns]
    next_turn_index = len(existing_turns)

    # Emit opening AI turn automatically if session is brand new
    if not existing_turns and spec.get("ai_persona", {}).get("opening_line_ja"):
        opening_ja = spec["ai_persona"]["opening_line_ja"]
        opening_en = spec["ai_persona"].get("opening_line_en", "")
        opening_tokens = nlp.analyze(opening_ja)
        audio_b64 = ""
        audio_rel = None
        accent_phrases: list[dict] = []
        try:
            synth = await tts.synthesize(
                text=opening_ja,
                speaker_id=speaker_id,
                speed_scale=audio_speed,
            )
            audio_b64 = base64.b64encode(synth.wav_bytes).decode("ascii")
            audio_rel = synth.relative_path
            accent_phrases = synth.accent_phrases
        except Exception as exc:
            await ws.send_json(
                {"type": "warning", "message": f"VOICEVOX unavailable for opening audio: {exc}"}
            )

        turn_id = await db.add_turn(
            session_id=session_id,
            turn_index=next_turn_index,
            speaker="ai",
            text_ja=opening_ja,
            text_en=opening_en,
            tokens=opening_tokens,
            accent_phrases=accent_phrases,
            audio_path=audio_rel,
        )
        next_turn_index += 1
        history.append({"speaker": "ai", "text_ja": opening_ja})

        opening_hint_chips = (
            _get_opening_hint_chips(unit_id, session["scenario_id"])
            if guided_mode
            else []
        )

        await ws.send_json(
            {
                "type": "opening_turn",
                "turn_id": turn_id,
                "ai": {
                    "text_ja": opening_ja,
                    "text_en": opening_en,
                    "tokens": opening_tokens,
                    "accent_phrases": accent_phrases,
                    "audio_base64": audio_b64,
                    "audio_path": audio_rel,
                    "hint_chips": opening_hint_chips,
                },
            }
        )

    total_errors = 0
    user_turns_done = sum(1 for t in existing_turns if t["speaker"] == "user")
    effective_max_turns = int(
        max_turns if max_turns is not None else spec.get("ai_persona", {}).get("max_turns", 6)
    )

    try:
        while True:
            audio_bytes = await ws.receive_bytes()

            # 1. Local Japanese ASR
            try:
                user_text_ja = await asr.transcribe(audio_bytes)
            except Exception as exc:
                await ws.send_json({"type": "error", "message": f"ASR failed: {exc}"})
                continue

            if not user_text_ja:
                await ws.send_json({"type": "empty_transcript"})
                continue

            user_tokens = nlp.analyze(user_text_ja)

            # 2. Fetch top 5 active mistakes from SQLite for mistake-injection
            active_mistakes = await db.get_active_mistakes(limit=5)
            mistake_hints = [
                f"[{m['category']}] {m['error_pattern']} ({m['explanation_en']})"
                for m in active_mistakes
            ]

            # 3. Structured LLM Tutor + Grammar Diff
            try:
                tutor_out = await llm.respond(
                    scenario=spec,
                    history=history,
                    user_text_ja=user_text_ja,
                    recent_mistakes=mistake_hints,
                    provider=session_provider,
                    guided_mode=guided_mode,
                    unit_id=unit_id,
                )
            except Exception as exc:
                await ws.send_json({"type": "error", "message": f"LLM failed: {exc}"})
                continue

            corrections_dicts = [c.model_dump() for c in tutor_out.corrections]
            total_errors += len(corrections_dicts)

            user_turn_id = await db.add_turn(
                session_id=session_id,
                turn_index=next_turn_index,
                speaker="user",
                text_ja=user_text_ja,
                tokens=user_tokens,
                corrections=corrections_dicts,
                natural_alt_ja=tutor_out.natural_alternative_ja,
            )
            next_turn_index += 1
            user_turns_done += 1

            for c in tutor_out.corrections:
                await db.log_mistake(
                    session_id=session_id,
                    category=c.category,
                    original_segment=c.original_segment,
                    corrected_segment=c.corrected_segment,
                    user_utterance=user_text_ja,
                    explanation_en=c.explanation_en,
                )

            # 4. Annotate & synthesize AI reply
            ai_tokens = nlp.analyze(tutor_out.reply_ja)
            ai_audio_b64 = ""
            ai_audio_rel = None
            ai_accent_phrases: list[dict] = []
            try:
                synth = await tts.synthesize(
                    text=tutor_out.reply_ja,
                    speaker_id=speaker_id,
                    speed_scale=audio_speed,
                )
                ai_audio_b64 = base64.b64encode(synth.wav_bytes).decode("ascii")
                ai_audio_rel = synth.relative_path
                ai_accent_phrases = synth.accent_phrases
            except Exception as exc:
                await ws.send_json(
                    {"type": "warning", "message": f"VOICEVOX synthesis error: {exc}"}
                )

            ai_turn_id = await db.add_turn(
                session_id=session_id,
                turn_index=next_turn_index,
                speaker="ai",
                text_ja=tutor_out.reply_ja,
                text_en=tutor_out.reply_en,
                tokens=ai_tokens,
                accent_phrases=ai_accent_phrases,
                audio_path=ai_audio_rel,
            )
            next_turn_index += 1

            history.append({"speaker": "user", "text_ja": user_text_ja})
            history.append({"speaker": "ai", "text_ja": tutor_out.reply_ja})

            # 5. Evaluate mastery gate if all objectives met or max turns reached
            objectives = spec.get("user_objectives", [])
            all_done = len(objectives) > 0 and len(tutor_out.completed_objectives) >= len(objectives)
            session_complete = all_done or user_turns_done >= effective_max_turns
            newly_unlocked: list[str] = []
            passed_gate = False
            score = None

            if session_complete:
                obj_ratio = (
                    min(1.0, len(tutor_out.completed_objectives) / len(objectives))
                    if objectives
                    else 1.0
                )
                error_penalty = min(0.5, total_errors * 0.1)
                score = round(max(0.0, obj_ratio * (1.0 - error_penalty)), 2)
                passed_gate = obj_ratio >= 0.7 and total_errors <= 2
                newly_unlocked = await db.finish_session(
                    session_id=session_id,
                    overall_score=score,
                    passed_gate=passed_gate,
                )

            await ws.send_json(
                {
                    "type": "turn_result",
                    "user_turn_id": user_turn_id,
                    "ai_turn_id": ai_turn_id,
                    "user": {
                        "text_ja": user_text_ja,
                        "tokens": user_tokens,
                        "corrections": corrections_dicts,
                        "natural_alternative_ja": tutor_out.natural_alternative_ja,
                    },
                    "ai": {
                        "text_ja": tutor_out.reply_ja,
                        "text_en": tutor_out.reply_en,
                        "tokens": ai_tokens,
                        "accent_phrases": ai_accent_phrases,
                        "audio_base64": ai_audio_b64,
                        "audio_path": ai_audio_rel,
                        "hint_chips": [c.model_dump() for c in tutor_out.hint_chips],
                    },
                    "completed_objectives": tutor_out.completed_objectives,
                    "session_complete": session_complete,
                    "passed_gate": passed_gate,
                    "score": score,
                    "newly_unlocked": newly_unlocked,
                }
            )
    except WebSocketDisconnect:
        return
