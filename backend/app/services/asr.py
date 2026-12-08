import asyncio
import io
from faster_whisper import WhisperModel
from app.config import settings


class KotobaASR:
    """Local Japanese ASR backed by kotoba-tech/kotoba-whisper-v2.0-faster."""

    def __init__(self, eager_load: bool = False) -> None:
        self._model: WhisperModel | None = None
        if eager_load:
            self._ensure_loaded()

    def _ensure_loaded(self) -> WhisperModel:
        if self._model is None:
            self._model = WhisperModel(
                settings.asr_model_id,
                device=settings.asr_device,
                compute_type=settings.asr_compute_type,
            )
        return self._model

    def _transcribe_sync(self, audio_bytes: bytes) -> str:
        model = self._ensure_loaded()
        segments, _ = model.transcribe(
            io.BytesIO(audio_bytes),
            language="ja",
            chunk_length=15,
            condition_on_previous_text=False,
            vad_filter=True,
        )
        return "".join(seg.text for seg in segments).strip()

    async def transcribe(self, audio_bytes: bytes) -> str:
        return await asyncio.to_thread(self._transcribe_sync, audio_bytes)
