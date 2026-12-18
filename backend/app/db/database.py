import json
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncIterator

import aiosqlite
from app.config import settings

SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


@asynccontextmanager
async def get_db() -> AsyncIterator[aiosqlite.Connection]:
    db = await aiosqlite.connect(settings.database_path)
    db.row_factory = aiosqlite.Row
    await db.execute("PRAGMA foreign_keys = ON;")
    try:
        yield db
    finally:
        await db.close()


async def init_db() -> None:
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    async with get_db() as db:
        await db.executescript(schema_sql)
        await db.commit()

        if settings.seed_file_path.exists():
            await _seed_scenarios_with_conn(db, settings.seed_file_path)


async def _seed_scenarios_with_conn(db: aiosqlite.Connection, seed_file: Path) -> int:
    scenarios = json.loads(seed_file.read_text(encoding="utf-8"))
    for item in scenarios:
        await db.execute(
            """
            INSERT INTO scenarios (
                id, stage, jlpt_level, category, title,
                register_target, voicevox_speaker_id,
                spec_json, unlock_requires, is_unlocked
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                stage = excluded.stage,
                jlpt_level = excluded.jlpt_level,
                category = excluded.category,
                title = excluded.title,
                register_target = excluded.register_target,
                voicevox_speaker_id = excluded.voicevox_speaker_id,
                spec_json = excluded.spec_json,
                unlock_requires = excluded.unlock_requires,
                is_unlocked = MAX(scenarios.is_unlocked, excluded.is_unlocked)
            """,
            (
                item["id"],
                item["stage"],
                item["jlpt_level"],
                item["category"],
                item["title"],
                item["register_target"],
                item["voicevox_speaker_id"],
                json.dumps(item, ensure_ascii=False),
                json.dumps(item.get("unlock_requires", []), ensure_ascii=False),
                int(item.get("is_unlocked", 0)),
            ),
        )
    await db.commit()
    return len(scenarios)


async def seed_scenarios(seed_file: Path | None = None) -> int:
    path = seed_file or settings.seed_file_path
    async with get_db() as db:
        return await _seed_scenarios_with_conn(db, path)


# ---- Scenarios ----

async def list_scenarios() -> list[dict[str, Any]]:
    async with get_db() as db:
        cursor = await db.execute(
            """
            SELECT
                s.id, s.stage, s.jlpt_level, s.category, s.title,
                s.register_target, s.voicevox_speaker_id,
                s.spec_json, s.unlock_requires, s.is_unlocked,
                MAX(sess.overall_score) AS best_score,
                MAX(sess.passed_gate) AS passed_gate,
                COUNT(sess.id) AS session_count
            FROM scenarios s
            LEFT JOIN sessions sess ON sess.scenario_id = s.id
            GROUP BY s.id
            ORDER BY s.stage ASC, s.id ASC
            """
        )
        rows = await cursor.fetchall()
        results = []
        for r in rows:
            spec = json.loads(r["spec_json"])
            results.append(
                {
                    "id": r["id"],
                    "stage": r["stage"],
                    "jlpt_level": r["jlpt_level"],
                    "category": r["category"],
                    "title": r["title"],
                    "register_target": r["register_target"],
                    "voicevox_speaker_id": r["voicevox_speaker_id"],
                    "unlock_requires": json.loads(r["unlock_requires"]),
                    "is_unlocked": bool(r["is_unlocked"]),
                    "best_score": r["best_score"],
                    "passed_gate": bool(r["passed_gate"] or 0),
                    "session_count": r["session_count"],
                    "spec": spec,
                }
            )
        return results


async def get_scenario(scenario_id: str) -> dict[str, Any] | None:
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT * FROM scenarios WHERE id = ?", (scenario_id,)
        )
        row = await cursor.fetchone()
        if not row:
            return None
        return {
            "id": row["id"],
            "stage": row["stage"],
            "jlpt_level": row["jlpt_level"],
            "category": row["category"],
            "title": row["title"],
            "register_target": row["register_target"],
            "voicevox_speaker_id": row["voicevox_speaker_id"],
            "unlock_requires": json.loads(row["unlock_requires"]),
            "is_unlocked": bool(row["is_unlocked"]),
            "spec": json.loads(row["spec_json"]),
        }


async def set_scenario_unlocked(scenario_id: str, unlocked: bool = True) -> bool:
    async with get_db() as db:
        cursor = await db.execute(
            "UPDATE scenarios SET is_unlocked = ? WHERE id = ?",
            (1 if unlocked else 0, scenario_id),
        )
        await db.commit()
        return cursor.rowcount > 0


async def unlock_dependents(completed_scenario_id: str) -> list[str]:
    """Unlock scenarios whose prerequisites have all passed their mastery gate."""
    newly_unlocked: list[str] = []
    async with get_db() as db:
        passed_cursor = await db.execute(
            "SELECT DISTINCT scenario_id FROM sessions WHERE passed_gate = 1"
        )
        passed_ids = {r["scenario_id"] for r in await passed_cursor.fetchall()}
        passed_ids.add(completed_scenario_id)

        locked_cursor = await db.execute(
            "SELECT id, unlock_requires FROM scenarios WHERE is_unlocked = 0"
        )
        for row in await locked_cursor.fetchall():
            reqs = json.loads(row["unlock_requires"])
            if reqs and all(req in passed_ids for req in reqs):
                await db.execute(
                    "UPDATE scenarios SET is_unlocked = 1 WHERE id = ?",
                    (row["id"],),
                )
                newly_unlocked.append(row["id"])
        await db.commit()
    return newly_unlocked


# ---- Sessions & Turns ----

async def create_session(
    scenario_id: str,
    mode: str = "roleplay",
    scaffolding_level: str = "full",
    audio_speed: float = 0.95,
) -> dict[str, Any]:
    session_id = str(uuid.uuid4())
    now = utc_now_iso()
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO sessions (id, scenario_id, mode, scaffolding_level, audio_speed, started_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (session_id, scenario_id, mode, scaffolding_level, audio_speed, now),
        )
        await db.commit()
    return {
        "id": session_id,
        "scenario_id": scenario_id,
        "mode": mode,
        "scaffolding_level": scaffolding_level,
        "audio_speed": audio_speed,
        "turn_count": 0,
        "started_at": now,
    }


async def get_session(session_id: str) -> dict[str, Any] | None:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
        row = await cursor.fetchone()
        return dict(row) if row else None


async def finish_session(
    session_id: str,
    overall_score: float,
    passed_gate: bool,
) -> list[str]:
    async with get_db() as db:
        await db.execute(
            """
            UPDATE sessions
            SET overall_score = ?, passed_gate = ?, ended_at = ?
            WHERE id = ?
            """,
            (overall_score, 1 if passed_gate else 0, utc_now_iso(), session_id),
        )
        cursor = await db.execute(
            "SELECT scenario_id FROM sessions WHERE id = ?", (session_id,)
        )
        row = await cursor.fetchone()
        await db.commit()

    if passed_gate and row:
        return await unlock_dependents(row["scenario_id"])
    return []


async def add_turn(
    session_id: str,
    turn_index: int,
    speaker: str,
    text_ja: str,
    text_en: str | None = None,
    tokens: list[dict] | None = None,
    accent_phrases: list[dict] | None = None,
    corrections: list[dict] | None = None,
    natural_alt_ja: str | None = None,
    audio_path: str | None = None,
) -> int:
    async with get_db() as db:
        cursor = await db.execute(
            """
            INSERT INTO turns (
                session_id, turn_index, speaker, text_ja, text_en,
                tokens_json, accent_phrases_json, corrections_json,
                natural_alt_ja, audio_path
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                session_id,
                turn_index,
                speaker,
                text_ja,
                text_en,
                json.dumps(tokens or [], ensure_ascii=False),
                json.dumps(accent_phrases, ensure_ascii=False) if accent_phrases is not None else None,
                json.dumps(corrections, ensure_ascii=False) if corrections is not None else None,
                natural_alt_ja,
                audio_path,
            ),
        )
        turn_id = cursor.lastrowid
        if speaker == "user":
            await db.execute(
                "UPDATE sessions SET turn_count = turn_count + 1 WHERE id = ?",
                (session_id,),
            )
        await db.commit()
        return int(turn_id)


async def get_session_turns(session_id: str) -> list[dict[str, Any]]:
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT * FROM turns WHERE session_id = ? ORDER BY turn_index ASC, id ASC",
            (session_id,),
        )
        rows = await cursor.fetchall()
        turns = []
        for r in rows:
            turns.append(
                {
                    "id": r["id"],
                    "turn_index": r["turn_index"],
                    "speaker": r["speaker"],
                    "text_ja": r["text_ja"],
                    "text_en": r["text_en"],
                    "tokens": json.loads(r["tokens_json"] or "[]"),
                    "accent_phrases": json.loads(r["accent_phrases_json"]) if r["accent_phrases_json"] else None,
                    "corrections": json.loads(r["corrections_json"]) if r["corrections_json"] else [],
                    "natural_alt_ja": r["natural_alt_ja"],
                    "audio_path": r["audio_path"],
                }
            )
        return turns


# ---- Mistakes Log ----

async def log_mistake(
    session_id: str,
    category: str,
    original_segment: str,
    corrected_segment: str,
    user_utterance: str,
    explanation_en: str,
) -> None:
    pattern = f"{original_segment} -> {corrected_segment}"
    now = utc_now_iso()
    async with get_db() as db:
        cursor = await db.execute(
            """
            SELECT id, times_seen FROM mistakes_log
            WHERE category = ? AND error_pattern = ? AND resolved = 0
            LIMIT 1
            """,
            (category, pattern),
        )
        existing = await cursor.fetchone()
        if existing:
            await db.execute(
                """
                UPDATE mistakes_log
                SET times_seen = times_seen + 1,
                    user_utterance = ?,
                    last_seen_at = ?
                WHERE id = ?
                """,
                (user_utterance, now, existing["id"]),
            )
        else:
            await db.execute(
                """
                INSERT INTO mistakes_log (
                    session_id, category, error_pattern,
                    user_utterance, corrected_utterance, explanation_en, last_seen_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    session_id,
                    category,
                    pattern,
                    user_utterance,
                    corrected_segment,
                    explanation_en,
                    now,
                ),
            )
        await db.commit()


async def get_active_mistakes(limit: int = 5) -> list[dict[str, Any]]:
    async with get_db() as db:
        cursor = await db.execute(
            """
            SELECT id, category, error_pattern, user_utterance,
                   corrected_utterance, explanation_en, times_seen, last_seen_at
            FROM mistakes_log
            WHERE resolved = 0
            ORDER BY times_seen DESC, last_seen_at DESC
            LIMIT ?
            """,
            (limit,),
        )
        return [dict(r) for r in await cursor.fetchall()]


async def resolve_mistake(mistake_id: int) -> bool:
    async with get_db() as db:
        cursor = await db.execute(
            "UPDATE mistakes_log SET resolved = 1 WHERE id = ?",
            (mistake_id,),
        )
        await db.commit()
        return cursor.rowcount > 0


# ---- SRS Cards (FSRS-7 state sync) ----

def _format_srs_row(row: aiosqlite.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "source_turn_id": row["source_turn_id"],
        "target_word": row["target_word"],
        "reading_hira": row["reading_hira"],
        "pitch_pattern": row["pitch_pattern"],
        "meaning_en": row["meaning_en"],
        "sentence_ja": row["sentence_ja"],
        "sentence_en": row["sentence_en"],
        "audio_path": row["audio_path"],
        "due": row["due"],
        "fsrs_state": json.loads(row["fsrs_state_json"] or "{}"),
        "reps": row["reps"],
        "lapses": row["lapses"],
        "state": row["state"],
        "last_review": row["last_review"],
    }


async def list_srs_cards(due_only: bool = False) -> list[dict[str, Any]]:
    async with get_db() as db:
        if due_only:
            cursor = await db.execute(
                "SELECT * FROM srs_cards WHERE due <= ? ORDER BY due ASC",
                (utc_now_iso(),),
            )
        else:
            cursor = await db.execute("SELECT * FROM srs_cards ORDER BY due ASC")
        return [_format_srs_row(r) for r in await cursor.fetchall()]


async def get_srs_card(card_id: str) -> dict[str, Any] | None:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM srs_cards WHERE id = ?", (card_id,))
        row = await cursor.fetchone()
        return _format_srs_row(row) if row else None


async def create_srs_card(payload: dict[str, Any]) -> dict[str, Any]:
    card_id = payload.get("id") or str(uuid.uuid4())
    due = payload.get("due") or utc_now_iso()
    fsrs_state = payload.get("fsrs_state") or {}
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO srs_cards (
                id, source_turn_id, target_word, reading_hira, pitch_pattern,
                meaning_en, sentence_ja, sentence_en, audio_path,
                due, fsrs_state_json, reps, lapses, state, last_review
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                card_id,
                payload.get("source_turn_id"),
                payload["target_word"],
                payload.get("reading_hira", ""),
                payload.get("pitch_pattern"),
                payload.get("meaning_en", ""),
                payload["sentence_ja"],
                payload.get("sentence_en", ""),
                payload.get("audio_path"),
                due,
                json.dumps(fsrs_state, ensure_ascii=False),
                int(payload.get("reps", 0)),
                int(payload.get("lapses", 0)),
                int(payload.get("state", 0)),
                payload.get("last_review"),
            ),
        )
        await db.commit()
    return (await get_srs_card(card_id)) or {}


async def update_srs_card_review(
    card_id: str,
    due: str,
    fsrs_state: dict[str, Any],
    reps: int,
    lapses: int,
    state: int,
    last_review: str,
) -> dict[str, Any] | None:
    async with get_db() as db:
        cursor = await db.execute(
            """
            UPDATE srs_cards
            SET due = ?, fsrs_state_json = ?, reps = ?, lapses = ?, state = ?, last_review = ?
            WHERE id = ?
            """,
            (
                due,
                json.dumps(fsrs_state, ensure_ascii=False),
                reps,
                lapses,
                state,
                last_review,
                card_id,
            ),
        )
        await db.commit()
        if cursor.rowcount == 0:
            return None
    return await get_srs_card(card_id)


async def delete_srs_card(card_id: str) -> bool:
    async with get_db() as db:
        cursor = await db.execute("DELETE FROM srs_cards WHERE id = ?", (card_id,))
        await db.commit()
        return cursor.rowcount > 0


# ---- Shadowing Cache ----

async def get_shadowing_cache(cache_key: str) -> dict[str, Any] | None:
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT * FROM shadowing_cache WHERE cache_key = ?", (cache_key,)
        )
        row = await cursor.fetchone()
        if not row:
            return None
        return {
            "cache_key": row["cache_key"],
            "text_ja": row["text_ja"],
            "speaker_id": row["speaker_id"],
            "speed_scale": row["speed_scale"],
            "audio_path": row["audio_path"],
            "tokens": json.loads(row["tokens_json"]),
            "accent_phrases": json.loads(row["accent_phrases_json"]),
        }


async def save_shadowing_cache(
    cache_key: str,
    text_ja: str,
    speaker_id: int,
    speed_scale: float,
    audio_path: str,
    tokens: list[dict],
    accent_phrases: list[dict],
) -> None:
    async with get_db() as db:
        await db.execute(
            """
            INSERT OR REPLACE INTO shadowing_cache (
                cache_key, text_ja, speaker_id, speed_scale,
                audio_path, tokens_json, accent_phrases_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                cache_key,
                text_ja,
                speaker_id,
                speed_scale,
                audio_path,
                json.dumps(tokens, ensure_ascii=False),
                json.dumps(accent_phrases, ensure_ascii=False),
            ),
        )
        await db.commit()


# ---- Roadmap Progress ----

async def sync_roadmap_progress(units: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Ensure every roadmap node has a row in user_progress and return progress by node_id."""
    ordered_nodes: list[tuple[str, str]] = []
    for unit in units:
        for node in unit.get("nodes", []):
            ordered_nodes.append((node["id"], unit["id"]))

    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM user_progress")
        existing = {r["node_id"]: dict(r) for r in await cursor.fetchall()}

        inserted = False
        for idx, (node_id, unit_id) in enumerate(ordered_nodes):
            if node_id not in existing:
                initial_status = "available" if idx == 0 else "locked"
                await db.execute(
                    """
                    INSERT INTO user_progress (node_id, unit_id, status)
                    VALUES (?, ?, ?)
                    """,
                    (node_id, unit_id, initial_status),
                )
                inserted = True

        # Guarantee at least the first node is open if all are locked
        if ordered_nodes:
            cursor = await db.execute("SELECT * FROM user_progress")
            existing = {r["node_id"]: dict(r) for r in await cursor.fetchall()}
            has_open = any(
                row["status"] in ("available", "completed") for row in existing.values()
            )
            if not has_open:
                first_id = ordered_nodes[0][0]
                await db.execute(
                    "UPDATE user_progress SET status = 'available' WHERE node_id = ?",
                    (first_id,),
                )
                inserted = True

        if inserted:
            await db.commit()
            cursor = await db.execute("SELECT * FROM user_progress")
            existing = {r["node_id"]: dict(r) for r in await cursor.fetchall()}

    return existing


async def complete_roadmap_node(
    node_id: str,
    unit_id: str,
    next_node_id: str | None,
    words_spoken: int = 0,
) -> dict[str, Any]:
    now = utc_now_iso()
    newly_unlocked: str | None = None
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO user_progress (node_id, unit_id, status, completed_at, words_spoken)
            VALUES (?, ?, 'completed', ?, ?)
            ON CONFLICT(node_id) DO UPDATE SET
                status = 'completed',
                completed_at = COALESCE(user_progress.completed_at, excluded.completed_at),
                words_spoken = user_progress.words_spoken + excluded.words_spoken
            """,
            (node_id, unit_id, now, max(0, int(words_spoken))),
        )
        if next_node_id:
            cursor = await db.execute(
                "SELECT status FROM user_progress WHERE node_id = ?",
                (next_node_id,),
            )
            row = await cursor.fetchone()
            if row and row["status"] == "locked":
                await db.execute(
                    "UPDATE user_progress SET status = 'available' WHERE node_id = ?",
                    (next_node_id,),
                )
                newly_unlocked = next_node_id
        await db.commit()

        cursor = await db.execute(
            "SELECT COALESCE(SUM(words_spoken), 0) AS total_words FROM user_progress"
        )
        total_row = await cursor.fetchone()
        total_words = int(total_row["total_words"]) if total_row else 0

    return {
        "node_id": node_id,
        "status": "completed",
        "completed_at": now,
        "newly_unlocked_node_id": newly_unlocked,
        "total_words_spoken": total_words,
    }


async def upsert_roadmap_srs_card(payload: dict[str, Any]) -> dict[str, Any]:
    """Idempotently seed a roadmap SRS card without overwriting user review history."""
    card_id = payload["id"]
    existing = await get_srs_card(card_id)
    if existing:
        return existing
    return await create_srs_card(payload)
