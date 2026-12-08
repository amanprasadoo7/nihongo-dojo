import hashlib
from dataclasses import dataclass
from pathlib import Path
import httpx
from app.config import settings


@dataclass
class SynthesisResult:
    cache_key: str
    audio_path: Path
    relative_path: str
    wav_bytes: bytes
    accent_phrases: list[dict]


class VoicevoxTTS:
    def __init__(self) -> None:
        self._base = settings.voicevox_base_url.rstrip("/")
        self._client = httpx.AsyncClient(timeout=30.0)

    async def close(self) -> None:
        await self._client.aclose()

    async def is_healthy(self) -> bool:
        try:
            resp = await self._client.get(f"{self._base}/version", timeout=2.0)
            return resp.status_code == 200
        except httpx.HTTPError:
            return False

    @staticmethod
    def make_cache_key(text: str, speaker_id: int, speed_scale: float) -> str:
        raw = f"{text}|{speaker_id}|{speed_scale:.2f}".encode("utf-8")
        return hashlib.sha256(raw).hexdigest()

    async def synthesize(
        self,
        text: str,
        speaker_id: int | None = None,
        speed_scale: float = 1.0,
    ) -> SynthesisResult:
        spk = speaker_id if speaker_id is not None else settings.default_speaker_id
        key = self.make_cache_key(text, spk, speed_scale)
        wav_path = settings.audio_cache_dir / f"{key}.wav"

        # 1. Request VOICEVOX /audio_query for mora pitch contours + speedScale
        q_resp = await self._client.post(
            f"{self._base}/audio_query",
            params={"text": text, "speaker": spk},
        )
        q_resp.raise_for_status()
        query_json = q_resp.json()
        query_json["speedScale"] = speed_scale

        accent_phrases = [
            {
                "accent": phrase["accent"],
                "moras": [
                    {
                        "text": m["text"],
                        "pitch": round(m["pitch"], 3),
                        "vowel_length": round(m["vowel_length"], 4),
                    }
                    for m in phrase["moras"]
                ],
                "is_interrogative": phrase.get("is_interrogative", False),
            }
            for phrase in query_json.get("accent_phrases", [])
        ]

        # 2. Reuse cached WAV if already synthesized
        if wav_path.exists():
            return SynthesisResult(
                cache_key=key,
                audio_path=wav_path,
                relative_path=wav_path.name,
                wav_bytes=wav_path.read_bytes(),
                accent_phrases=accent_phrases,
            )

        # 3. Synthesize WAV binary
        s_resp = await self._client.post(
            f"{self._base}/synthesis",
            params={"speaker": spk},
            json=query_json,
        )
        s_resp.raise_for_status()
        wav_path.write_bytes(s_resp.content)

        return SynthesisResult(
            cache_key=key,
            audio_path=wav_path,
            relative_path=wav_path.name,
            wav_bytes=s_resp.content,
            accent_phrases=accent_phrases,
        )
