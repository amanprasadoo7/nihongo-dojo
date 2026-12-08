from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.db import database as db

router = APIRouter(prefix="/api", tags=["scenarios"])


class CreateSessionRequest(BaseModel):
    scenario_id: str
    mode: str = "roleplay"
    scaffolding_level: str = "full"
    audio_speed: float = 0.95


class CompleteSessionRequest(BaseModel):
    overall_score: float = 0.85
    passed_gate: bool = True


@router.get("/scenarios")
async def get_scenarios():
    return {"scenarios": await db.list_scenarios()}


@router.get("/scenarios/{scenario_id}")
async def get_scenario_detail(scenario_id: str):
    scenario = await db.get_scenario(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail="Scenario not found")
    return scenario


@router.post("/scenarios/{scenario_id}/unlock")
async def unlock_scenario(scenario_id: str):
    updated = await db.set_scenario_unlocked(scenario_id, True)
    if not updated:
        raise HTTPException(status_code=404, detail="Scenario not found")
    return {"id": scenario_id, "is_unlocked": True}


@router.post("/sessions")
async def start_session(req: CreateSessionRequest):
    scenario = await db.get_scenario(req.scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail="Scenario not found")
    session = await db.create_session(
        scenario_id=req.scenario_id,
        mode=req.mode,
        scaffolding_level=req.scaffolding_level,
        audio_speed=req.audio_speed,
    )
    return {"session": session, "scenario": scenario}


@router.get("/sessions/{session_id}")
async def fetch_session(session_id: str):
    session = await db.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    turns = await db.get_session_turns(session_id)
    return {"session": session, "turns": turns}


@router.post("/sessions/{session_id}/complete")
async def complete_session(session_id: str, req: CompleteSessionRequest):
    session = await db.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    unlocked = await db.finish_session(
        session_id=session_id,
        overall_score=req.overall_score,
        passed_gate=req.passed_gate,
    )
    return {
        "session_id": session_id,
        "passed_gate": req.passed_gate,
        "newly_unlocked": unlocked,
    }


@router.get("/mistakes")
async def list_mistakes(limit: int = 10):
    return {"mistakes": await db.get_active_mistakes(limit=limit)}


@router.post("/mistakes/{mistake_id}/resolve")
async def resolve_mistake(mistake_id: int):
    ok = await db.resolve_mistake(mistake_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Mistake not found")
    return {"id": mistake_id, "resolved": True}
