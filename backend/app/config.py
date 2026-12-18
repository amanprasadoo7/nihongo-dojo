from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), ".env"),
        extra="ignore",
    )

    database_path: Path = REPO_ROOT / "data" / "nihongo_dojo.db"
    audio_cache_dir: Path = REPO_ROOT / "data" / "audio_cache"
    seed_file_path: Path = REPO_ROOT / "data" / "scenarios" / "stage_0_1_seed.json"
    roadmap_file_path: Path = REPO_ROOT / "data" / "scenarios" / "roadmap.json"

    # ASR: kotoba-whisper-v2.0-faster (CTranslate2)
    asr_model_id: str = "kotoba-tech/kotoba-whisper-v2.0-faster"
    asr_device: str = "cuda"
    asr_compute_type: str = "int8_float16"
    asr_eager_load: bool = False  # Lazy-load on first mic turn so shadowing boots fast

    # TTS: Local VOICEVOX Engine
    voicevox_base_url: str = "http://localhost:50021"
    default_speaker_id: int = 13

    # LLM: Gemini or Groq structured output
    llm_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    groq_base_url: str = "https://api.groq.com/openai/v1"

    # CORS
    cors_origin: str = "http://localhost:3000"


settings = Settings()
settings.database_path.parent.mkdir(parents=True, exist_ok=True)
settings.audio_cache_dir.mkdir(parents=True, exist_ok=True)
