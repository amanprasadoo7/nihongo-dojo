import json
from typing import Literal
import httpx
from pydantic import BaseModel, Field, field_validator
from google import genai
from google.genai import types
from app.config import settings

LlmProvider = Literal["gemini", "groq"]
VALID_PROVIDERS: tuple[LlmProvider, ...] = ("gemini", "groq")
_PLACEHOLDER_KEYS = {"", "your_gemini_api_key_here", "your_groq_api_key_here"}


def _is_configured(api_key: str) -> bool:
    stripped = api_key.strip()
    return bool(stripped) and stripped not in _PLACEHOLDER_KEYS


def _strip_json_fences(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


class GrammarCorrection(BaseModel):
    category: str = Field(description="particle | conjugation | keigo | vocab")
    original_segment: str
    corrected_segment: str
    explanation_en: str


class HintChip(BaseModel):
    jp: str = Field(description="Short beginner Japanese reply phrase")
    romaji: str = Field(description="Hepburn romaji reading of jp")
    en: str = Field(description="Natural English meaning of jp")


class RoleplayTurnOutput(BaseModel):
    reply_ja: str = Field(
        description="Natural in-character Japanese reply matching scenario JLPT level and register"
    )
    reply_en: str = Field(description="Accurate English translation of reply_ja")
    corrections: list[GrammarCorrection] = Field(default_factory=list)
    natural_alternative_ja: str | None = Field(
        default=None,
        description="How a native speaker would phrase the user's utterance naturally, if improvable",
    )
    completed_objectives: list[str] = Field(
        default_factory=list,
        description="Exact strings from user_objectives satisfied so far in this conversation",
    )
    hint_chips: list[HintChip] = Field(
        default_factory=list,
        description="2-3 short suggested reply options for the learner's next turn when guided_mode is enabled",
    )

    @field_validator("corrections", "completed_objectives", "hint_chips", mode="before")
    @classmethod
    def _coerce_null_list(cls, value):
        return [] if value is None else value

    @field_validator("natural_alternative_ja", mode="before")
    @classmethod
    def _coerce_empty_alt(cls, value):
        if isinstance(value, str) and not value.strip():
            return None
        return value


_UNIT_VOCAB_CONSTRAINTS: dict[str, str] = {
    "unit_0": "Unit 0 survival phrases only: はい, いいえ, すみません, ありがとうございます, おねがいします.",
    "unit_1": "Unit 0–1 only: greetings (おはようございます, こんにちは, はじめまして, よろしくおねがいします) and [Name] です / わたしは〜です.",
    "unit_2": "Unit 0–2 only: greetings plus pointing & ordering (これ, それ, ください, ひとつ, コーヒー, おちゃ, みず, おねがいします).",
    "unit_3": "Unit 0–3 only: Units 0–2 plus simple questions (これはなんですか, いくらですか, どこですか, トイレ, わかりません).",
    "unit_4": "Unit 0–4 only: Units 0–3 plus basic polite verbs (たべます, のみます, いきます, します, 〜ません, まいあさ, きょう).",
}


class TutorLLM:
    def __init__(self) -> None:
        self.provider: LlmProvider = self.normalize_provider(settings.llm_provider)
        self._gemini_client = (
            genai.Client(api_key=settings.gemini_api_key)
            if _is_configured(settings.gemini_api_key)
            else None
        )
        self._groq_client = httpx.AsyncClient(
            base_url=settings.groq_base_url.rstrip("/"),
            timeout=45.0,
        )

    async def close(self) -> None:
        await self._groq_client.aclose()

    @staticmethod
    def normalize_provider(provider: str) -> LlmProvider:
        normalized = provider.strip().lower()
        if normalized not in VALID_PROVIDERS:
            raise ValueError(
                f"Unsupported LLM provider '{provider}'. Choose one of: {', '.join(VALID_PROVIDERS)}"
            )
        return normalized  # type: ignore[return-value]

    def set_provider(self, provider: str) -> LlmProvider:
        self.provider = self.normalize_provider(provider)
        return self.provider

    def status(self) -> dict:
        providers = {
            "gemini": {
                "configured": _is_configured(settings.gemini_api_key),
                "model": settings.gemini_model,
            },
            "groq": {
                "configured": _is_configured(settings.groq_api_key),
                "model": settings.groq_model,
            },
        }
        active = providers[self.provider]
        return {
            "provider": self.provider,
            "model": active["model"],
            "configured": active["configured"],
            "providers": providers,
        }

    @staticmethod
    def _build_prompt_parts(
        scenario: dict,
        history: list[dict],
        user_text_ja: str,
        recent_mistakes: list[str],
        guided_mode: bool = False,
        unit_id: str | None = None,
    ) -> tuple[str, str]:
        mistakes_block = "\n".join(f"- {m}" for m in recent_mistakes) or "None yet."
        guided_block = ""
        if guided_mode:
            vocab_scope = _UNIT_VOCAB_CONSTRAINTS.get(
                unit_id or "",
                "Absolute beginner Pre-N5 vocabulary and polite です/ます forms only.",
            )
            guided_block = f"""
Guided Absolute-Beginner Guardrails (ACTIVE):
- Vocabulary ceiling ({unit_id or 'beginner'}): {vocab_scope}
- Respond in EXACTLY 1 short, gentle beginner Japanese sentence using hiragana/katakana (avoid hard kanji) strictly within that vocabulary ceiling.
- Populate hint_chips with 2 to 3 suggested next replies ({{jp, romaji, en}}) tailored for an absolute beginner responding to your reply_ja."""

        system_instruction = f"""You are roleplaying in Japanese as: {scenario['ai_persona']['role']}.
Style: {scenario['ai_persona']['speaking_style']}.
Target JLPT level: {scenario['jlpt_level']}.
Target register: {scenario['register_target']}.
Target grammar patterns: {json.dumps(scenario.get('target_grammar', []), ensure_ascii=False)}.
User objectives: {json.dumps(scenario['user_objectives'], ensure_ascii=False)}.
Recent recurring user mistakes (subtly steer conversation to let the user practice these again):
{mistakes_block}
{guided_block}

Rules:
1. Keep reply_ja concise ({"1 short beginner sentence" if guided_mode else "1-2 natural Japanese sentences"}) matching the JLPT level and register.
2. Evaluate the user's latest Japanese utterance for particles, verb conjugation, vocabulary, and register.
3. Only include corrections for genuine errors or unnatural phrasing; do not invent errors if the Japanese is valid.
4. In completed_objectives, return the exact strings from user_objectives that the user has cumulatively achieved across the conversation so far.
5. {"Always return 2-3 helpful hint_chips for the user's next turn." if guided_mode else "Leave hint_chips as an empty list unless helpful."}"""

        transcript = "\n".join(
            f"{h['speaker'].upper()}: {h['text_ja']}" for h in history[-10:]
        )
        prompt = f"Conversation so far:\n{transcript}\nUSER: {user_text_ja}"
        return system_instruction, prompt

    async def respond(
        self,
        scenario: dict,
        history: list[dict],
        user_text_ja: str,
        recent_mistakes: list[str],
        provider: str | None = None,
        guided_mode: bool = False,
        unit_id: str | None = None,
    ) -> RoleplayTurnOutput:
        active_provider = (
            self.normalize_provider(provider) if provider is not None else self.provider
        )
        system_instruction, prompt = self._build_prompt_parts(
            scenario=scenario,
            history=history,
            user_text_ja=user_text_ja,
            recent_mistakes=recent_mistakes,
            guided_mode=guided_mode,
            unit_id=unit_id,
        )
        if active_provider == "groq":
            return await self._respond_groq(system_instruction, prompt)
        return await self._respond_gemini(system_instruction, prompt)

    async def _respond_gemini(
        self, system_instruction: str, prompt: str
    ) -> RoleplayTurnOutput:
        if self._gemini_client is None:
            raise RuntimeError("GEMINI_API_KEY is not configured in .env")

        response = await self._gemini_client.aio.models.generate_content(
            model=settings.gemini_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                response_mime_type="application/json",
                response_schema=RoleplayTurnOutput,
                temperature=0.4,
            ),
        )
        return RoleplayTurnOutput.model_validate_json(response.text)

    async def _respond_groq(
        self, system_instruction: str, prompt: str
    ) -> RoleplayTurnOutput:
        if not _is_configured(settings.groq_api_key):
            raise RuntimeError("GROQ_API_KEY is not configured in .env")

        schema_json = json.dumps(
            RoleplayTurnOutput.model_json_schema(), ensure_ascii=False
        )
        groq_system = (
            f"{system_instruction}\n\n"
            "You MUST respond with a single valid JSON object matching this JSON Schema "
            "(no markdown fences, no extra text):\n"
            f"{schema_json}"
        )

        resp = await self._groq_client.post(
            "/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.groq_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": settings.groq_model,
                "messages": [
                    {"role": "system", "content": groq_system},
                    {"role": "user", "content": prompt},
                ],
                "response_format": {"type": "json_object"},
                "temperature": 0.4,
            },
        )
        if resp.is_error:
            detail = resp.text
            try:
                err = resp.json().get("error")
                if isinstance(err, dict) and err.get("message"):
                    detail = err["message"]
            except ValueError:
                pass
            raise RuntimeError(f"Groq API error ({resp.status_code}): {detail}")

        data = resp.json()
        content = data["choices"][0]["message"]["content"]
        return RoleplayTurnOutput.model_validate_json(_strip_json_fences(content))
