import os
import logging
from pathlib import Path
from pydantic_settings import BaseSettings
from typing import List, Dict, Any

logger = logging.getLogger("bharat_market_intelligence.config")
BASE_DIR = Path(__file__).resolve().parent.parent.parent.parent


class Settings(BaseSettings):
    API_HOST: str = "127.0.0.1"
    API_PORT: int = 8000
    FRONTEND_PORT: int = 3000
    ENVIRONMENT: str = "development"

    # Paths
    BASE_PATH: Path = BASE_DIR
    DATA_DIR: Path = BASE_DIR / "data"
    DB_PATH: Path = BASE_DIR / "data" / "market_intel.db"
    DUCKDB_PATH: Path = BASE_DIR / "data" / "historical" / "markets.duckdb"
    REPORTS_DIR: Path = BASE_DIR / "data" / "reports"
    CACHE_DIR: Path = BASE_DIR / "data" / "cache"

    # Timezone & Scheduling
    TIMEZONE: str = "Asia/Kolkata"
    MORNING_SCHEDULE_TIME: str = "08:30"
    INTRADAY_POLL_INTERVAL_MINUTES: int = 15
    EVENING_SCHEDULE_TIME: str = "15:45"
    SCREENER_SCHEDULE_TIME: str = "18:00"

    # Primary AI Engine — Groq (Server-Side Only)
    DEFAULT_AI_PROVIDER: str = "groq"  # groq, rule_based, gemini, ollama
    GROQ_API_KEY: str = ""
    GROQ_BASE_URL: str = "https://api.groq.com/openai/v1"
    GROQ_MODEL: str = "llama-3.3-70b-versatile"
    GROQ_TIMEOUT_SECONDS: int = 25
    GROQ_MAX_RETRIES: int = 3
    GROQ_MIN_REQUEST_INTERVAL_SEC: float = 1.2

    # Secondary AI Engines
    GEMINI_API_KEY: str = ""
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "llama3.2:latest"

    # Quality & Provider settings
    NSE_REQUEST_TIMEOUT_SECONDS: int = 10
    CACHE_TTL_INTRADAY_SECONDS: int = 30
    CACHE_TTL_EOD_HOURS: int = 24
    DATA_QUALITY_STRICT_MODE: bool = True
    MAX_PARALLEL_DOWNLOADS: int = 3

    # CORS
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "*"
    ]

    model_config = {
        "env_file": [str(BASE_DIR / ".env"), str(BASE_DIR / "backend" / ".env")],
        "env_file_encoding": "utf-8",
        "extra": "allow"
    }


def validate_startup_configuration(cfg: Settings) -> Dict[str, Any]:
    """
    Validates configuration at startup without ever logging or exposing API secrets.
    Returns a safe diagnostic dictionary.
    """
    issues: List[str] = []

    if not cfg.GROQ_BASE_URL.startswith("https://"):
        issues.append("GROQ_BASE_URL should use HTTPS (expected https://api.groq.com/openai/v1).")

    if not cfg.GROQ_MODEL or not cfg.GROQ_MODEL.strip():
        issues.append("GROQ_MODEL is empty; fallback default llama-3.3-70b-versatile recommended.")

    has_groq_key = bool(cfg.GROQ_API_KEY and cfg.GROQ_API_KEY.strip() and cfg.GROQ_API_KEY != "your_groq_api_key_here")
    if not has_groq_key:
        logger.warning("GROQ_API_KEY is not configured. AI narrative endpoints will operate in safe fallback/unavailable notice mode while quantitative data remains active.")

    if cfg.TIMEZONE != "Asia/Kolkata":
        issues.append(f"TIMEZONE is set to {cfg.TIMEZONE}; Indian market workflows require Asia/Kolkata.")

    return {
        "valid": len(issues) == 0,
        "environment": cfg.ENVIRONMENT,
        "timezone": cfg.TIMEZONE,
        "ai_provider": cfg.DEFAULT_AI_PROVIDER,
        "groq_configured": has_groq_key,
        "groq_base_url": cfg.GROQ_BASE_URL,
        "groq_model": cfg.GROQ_MODEL,
        "issues": issues,
    }


settings = Settings()

# Ensure directories exist
settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
(settings.DATA_DIR / "historical").mkdir(parents=True, exist_ok=True)
settings.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
settings.CACHE_DIR.mkdir(parents=True, exist_ok=True)

startup_validation_report = validate_startup_configuration(settings)
