from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional
from ..data_engine.provider_manager import provider_mgr
from ..db.sqlite_db import get_data_quality_logs, get_recent_job_runs
from ..core.config import settings
from ..ai.groq_client import groq_client

router = APIRouter(prefix="/api/system", tags=["System & Data Quality"])


class SettingsUpdatePayload(BaseModel):
    default_ai_provider: Optional[str] = None
    groq_model: Optional[str] = None
    gemini_api_key: Optional[str] = None
    intraday_poll_interval_minutes: Optional[int] = None


@router.get("/data-quality")
def get_data_quality_status():
    """Returns real-time data provider health, quote counts, and anomalies."""
    audit = provider_mgr.get_data_quality_audit()
    recent_logs = get_data_quality_logs(limit=20)
    return {
        "audit": audit.dict(),
        "recent_issues": recent_logs
    }


@router.get("/jobs")
def get_job_history():
    """Returns recent scheduled cycle runs."""
    return get_recent_job_runs(limit=20)


@router.get("/settings")
def get_app_settings():
    """Returns public runtime settings without ever returning secret API keys."""
    return {
        "environment": settings.ENVIRONMENT,
        "timezone": settings.TIMEZONE,
        "morning_schedule_time": settings.MORNING_SCHEDULE_TIME,
        "intraday_poll_interval_minutes": settings.INTRADAY_POLL_INTERVAL_MINUTES,
        "evening_schedule_time": settings.EVENING_SCHEDULE_TIME,
        "default_ai_provider": settings.DEFAULT_AI_PROVIDER,
        "groq_model": settings.GROQ_MODEL,
        "groq_base_url": settings.GROQ_BASE_URL,
        "has_groq_key": groq_client.is_configured(),
        "has_gemini_key": bool(settings.GEMINI_API_KEY),
        "ollama_base_url": settings.OLLAMA_BASE_URL,
        "ai_health": groq_client.health_check(),
    }


@router.post("/settings")
def update_app_settings(payload: SettingsUpdatePayload):
    if payload.default_ai_provider and payload.default_ai_provider in ("groq", "rule_based", "gemini", "ollama"):
        settings.DEFAULT_AI_PROVIDER = payload.default_ai_provider
    if payload.groq_model and payload.groq_model.strip():
        settings.GROQ_MODEL = payload.groq_model.strip()
    if payload.gemini_api_key is not None:
        settings.GEMINI_API_KEY = payload.gemini_api_key
    if payload.intraday_poll_interval_minutes:
        settings.INTRADAY_POLL_INTERVAL_MINUTES = payload.intraday_poll_interval_minutes
    return {"message": "Settings updated successfully."}
