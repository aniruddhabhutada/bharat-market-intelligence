"""
Server-side Groq Cloud AI Research Client (OpenAI-compatible REST API).
Implements request queueing, rate-limit backoff (HTTP 429), SQLite response caching,
model discovery, token usage tracking, secret redaction, and graceful degradation.
"""

import hashlib
import json
import logging
import threading
import time
from datetime import datetime
from typing import Any, Dict, List, Optional
import httpx

from ..core.config import settings
from ..db.sqlite_db import get_cached_ai_response, set_cached_ai_response
from .validator import AIOutputValidator, redact_secrets

logger = logging.getLogger("bharat_market_intelligence.groq")

DEFAULT_SUPPORTED_MODELS = [
    {"id": "openai/gpt-oss-120b", "label": "OpenAI GPT-OSS 120B (Recommended Research)"},
    {"id": "openai/gpt-oss-20b", "label": "OpenAI GPT-OSS 20B (Fast Research)"},
    {"id": "qwen/qwen3.8-27b", "label": "Qwen 3.8 27B (Alibaba Cloud)"},
    {"id": "llama-3.3-70b-versatile", "label": "Llama 3.3 70B Versatile"},
]

_NON_CHAT_TOKENS = ("whisper", "orpheus", "prompt-guard", "safeguard", "tts")


class GroqResearchClient:
    """Thread-safe server-side Groq client with caching, rate-limit management, and validation."""

    def __init__(self):
        self._lock = threading.Lock()
        self._last_request_ts: float = 0.0
        self._models_cache: tuple[float, List[Dict[str, Any]]] = (0.0, [])

        # Health & telemetry state (never holds raw API keys)
        self.last_successful_request: Optional[str] = None
        self.last_error: Optional[str] = None
        self.connection_status: str = "UNCONFIGURED"
        self.rate_limit_status: Dict[str, Any] = {
            "remaining_requests": None,
            "remaining_tokens": None,
            "reset_requests": None,
            "reset_tokens": None,
            "last_429_at": None,
        }
        self.token_usage: Dict[str, int] = {
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "total_tokens": 0,
            "total_requests": 0,
            "cache_hits": 0,
        }

    def is_configured(self) -> bool:
        key = (settings.GROQ_API_KEY or "").strip()
        return bool(key and key != "your_groq_api_key_here")

    def _headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {settings.GROQ_API_KEY.strip()}",
            "Content-Type": "application/json",
        }

    def _respect_request_spacing(self):
        """Enforces sequential spacing between live Groq requests to conserve RPM/TPM."""
        min_interval = max(0.0, float(settings.GROQ_MIN_REQUEST_INTERVAL_SEC))
        now = time.time()
        elapsed = now - self._last_request_ts
        if elapsed < min_interval:
            time.sleep(min_interval - elapsed)
        self._last_request_ts = time.time()

    @staticmethod
    def _build_cache_key(task_type: str, model: str, prompt_version: str, messages: List[Dict[str, str]]) -> str:
        serialized = json.dumps({"task": task_type, "model": model, "pv": prompt_version, "msgs": messages}, sort_keys=True)
        return hashlib.sha256(serialized.encode("utf-8")).hexdigest()

    def list_available_models(self, force_refresh: bool = False) -> Dict[str, Any]:
        """Queries Groq /models dynamically when configured; falls back to curated production list."""
        now = time.time()
        ts, cached = self._models_cache
        if cached and not force_refresh and (now - ts) < 3600:
            return {"source": "cache", "models": cached, "selected_model": settings.GROQ_MODEL}

        if not self.is_configured():
            return {
                "source": "curated_defaults",
                "models": DEFAULT_SUPPORTED_MODELS,
                "selected_model": settings.GROQ_MODEL,
            }

        url = f"{settings.GROQ_BASE_URL.rstrip('/')}/models"
        try:
            with httpx.Client(timeout=10.0) as client:
                resp = client.get(url, headers=self._headers())
            if resp.status_code == 200:
                raw_data = resp.json().get("data", [])
                models = [
                    {"id": m["id"], "label": f"{m['id']} ({m.get('owned_by', 'Groq')})", "active": m.get("active", True)}
                    for m in raw_data
                    if m.get("active", True) and not any(tok in m["id"].lower() for tok in _NON_CHAT_TOKENS)
                ]
                self.connection_status = "CONNECTED"
                self.last_error = None
                self.last_successful_request = self.last_successful_request or datetime.now().isoformat()
                if models:
                    self._models_cache = (now, models)
                    return {"source": "groq_api", "models": models, "selected_model": settings.GROQ_MODEL}
            elif resp.status_code in (401, 403):
                self.connection_status = "AUTH_ERROR"
                self.last_error = "Invalid or unauthorized Groq API credentials."
            else:
                self.connection_status = "DEGRADED"
                self.last_error = f"Groq /models returned HTTP {resp.status_code}."
        except Exception as e:
            self.last_error = redact_secrets(str(e), settings.GROQ_API_KEY)

        return {
            "source": "curated_defaults",
            "models": DEFAULT_SUPPORTED_MODELS,
            "selected_model": settings.GROQ_MODEL,
        }

    def generate_structured_insight(
        self,
        task_type: str,
        prompt_version: str,
        messages: List[Dict[str, str]],
        evidence: Dict[str, Any],
        allowed_source_ids: Optional[List[str]] = None,
        temperature: float = 0.15,
        max_tokens: int = 1200,
        use_cache: bool = True,
        model_override: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Executes a rate-limited, cached, validated Groq Chat Completion call.
        Returns a structured dictionary that NEVER fabricates a successful AI report on failure.
        """
        selected_model = (model_override or settings.GROQ_MODEL).strip()
        cache_key = self._build_cache_key(task_type, selected_model, prompt_version, messages)

        # 1. Check persistent SQLite cache first
        if use_cache:
            cached = get_cached_ai_response(cache_key)
            if cached:
                self.token_usage["cache_hits"] += 1
                resp_data = cached["response"]
                resp_data["cached"] = True
                return resp_data

        # 2. Verify API key presence without failing the platform
        if not self.is_configured():
            self.connection_status = "UNCONFIGURED"
            return self._unavailable_response(
                model=selected_model,
                prompt_version=prompt_version,
                reason="GROQ_API_KEY is not configured on the server.",
                status="UNAVAILABLE",
            )

        url = f"{settings.GROQ_BASE_URL.rstrip('/')}/chat/completions"
        payload = {
            "model": selected_model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "response_format": {"type": "json_object"},
        }

        max_retries = max(1, int(settings.GROQ_MAX_RETRIES))
        last_err_msg = ""

        # Serialized request queue to stay cleanly inside RPM/TPM budgets
        with self._lock:
            for attempt in range(max_retries):
                try:
                    self._respect_request_spacing()
                    with httpx.Client(timeout=float(settings.GROQ_TIMEOUT_SECONDS)) as client:
                        resp = client.post(url, headers=self._headers(), json=payload)

                    # Capture rate-limit headers when present
                    self._update_rate_limit_headers(resp.headers)

                    if resp.status_code == 200:
                        data = resp.json()
                        usage = data.get("usage", {})
                        self.token_usage["prompt_tokens"] += int(usage.get("prompt_tokens", 0))
                        self.token_usage["completion_tokens"] += int(usage.get("completion_tokens", 0))
                        self.token_usage["total_tokens"] += int(usage.get("total_tokens", 0))
                        self.token_usage["total_requests"] += 1

                        choices = data.get("choices", [])
                        raw_text = choices[0].get("message", {}).get("content", "") if choices else ""

                        ok, parsed, parse_err = AIOutputValidator.parse_json_payload(raw_text)
                        if not ok:
                            last_err_msg = parse_err
                            self.last_error = parse_err
                            logger.warning(f"Groq malformed/empty completion on attempt {attempt + 1}: {parse_err}")
                            continue

                        val_status, val_notes, clean_payload = AIOutputValidator.validate_grounded_response(
                            parsed=parsed,
                            evidence=evidence,
                            allowed_source_ids=allowed_source_ids,
                        )

                        self.last_successful_request = datetime.now().isoformat()
                        self.last_error = None
                        self.connection_status = "CONNECTED"

                        result = {
                            "ai_available": True,
                            "status": "OK",
                            "provider": "groq",
                            "model_id": data.get("model", selected_model),
                            "prompt_version": prompt_version,
                            "generation_timestamp": self.last_successful_request,
                            "validation_status": val_status,
                            "validation_notes": val_notes,
                            "token_usage": usage,
                            "cached": False,
                            "content": clean_payload,
                        }
                        if use_cache:
                            set_cached_ai_response(cache_key, task_type, result["model_id"], prompt_version, result, usage)
                        return result

                    elif resp.status_code == 401 or resp.status_code == 403:
                        self.connection_status = "AUTH_ERROR"
                        last_err_msg = "Invalid or unauthorized Groq API credentials."
                        self.last_error = last_err_msg
                        return self._unavailable_response(selected_model, prompt_version, last_err_msg, "AUTH_ERROR")

                    elif resp.status_code == 404:
                        # Automatically discover an active chat model from Groq /models if configured model is disabled on this project
                        avail = [
                            m["id"]
                            for m in self.list_available_models(force_refresh=True).get("models", [])
                            if m.get("id") and m["id"] != selected_model and not any(tok in m["id"].lower() for tok in _NON_CHAT_TOKENS)
                        ]
                        preferred = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b", "llama-3.3-70b-versatile"]
                        fallback_id = next((p for p in preferred if p in avail), avail[0] if avail else None)
                        if fallback_id and attempt < max_retries - 1:
                            logger.warning(f"Groq model '{selected_model}' unavailable (404); switching to verified active model '{fallback_id}'.")
                            selected_model = fallback_id
                            payload["model"] = fallback_id
                            continue
                        self.connection_status = "MODEL_UNAVAILABLE"
                        last_err_msg = f"Configured model '{selected_model}' is unavailable on this Groq account."
                        self.last_error = last_err_msg
                        return self._unavailable_response(selected_model, prompt_version, last_err_msg, "MODEL_UNAVAILABLE")

                    elif resp.status_code == 429:
                        self.connection_status = "RATE_LIMITED"
                        self.rate_limit_status["last_429_at"] = datetime.now().isoformat()
                        retry_after = resp.headers.get("retry-after")
                        wait_sec = min(4.0, float(retry_after)) if retry_after and retry_after.replace(".", "", 1).isdigit() else (1.0 * (2 ** attempt))
                        last_err_msg = "Groq rate limit exceeded (HTTP 429)."
                        self.last_error = last_err_msg
                        if attempt < max_retries - 1:
                            time.sleep(wait_sec)
                            continue
                        return self._unavailable_response(selected_model, prompt_version, last_err_msg, "RATE_LIMITED")

                    else:
                        last_err_msg = redact_secrets(f"Groq HTTP {resp.status_code}", settings.GROQ_API_KEY)
                        self.last_error = last_err_msg
                        self.connection_status = "DEGRADED"
                        if attempt < max_retries - 1:
                            time.sleep(0.8 * (2 ** attempt))
                            continue

                except httpx.TimeoutException:
                    last_err_msg = "Groq request timed out."
                    self.last_error = last_err_msg
                    self.connection_status = "DEGRADED"
                    if attempt < max_retries - 1:
                        time.sleep(0.5 * (attempt + 1))
                        continue
                except Exception as e:
                    last_err_msg = redact_secrets(f"Groq network/client error: {str(e)}", settings.GROQ_API_KEY)
                    self.last_error = last_err_msg
                    self.connection_status = "DEGRADED"
                    if attempt < max_retries - 1:
                        time.sleep(0.5 * (attempt + 1))
                        continue

        return self._unavailable_response(selected_model, prompt_version, last_err_msg or "Groq temporarily unavailable.", "UNAVAILABLE")

    def _update_rate_limit_headers(self, headers: Any):
        try:
            if "x-ratelimit-remaining-requests" in headers:
                self.rate_limit_status["remaining_requests"] = headers.get("x-ratelimit-remaining-requests")
            if "x-ratelimit-remaining-tokens" in headers:
                self.rate_limit_status["remaining_tokens"] = headers.get("x-ratelimit-remaining-tokens")
            if "x-ratelimit-reset-requests" in headers:
                self.rate_limit_status["reset_requests"] = headers.get("x-ratelimit-reset-requests")
            if "x-ratelimit-reset-tokens" in headers:
                self.rate_limit_status["reset_tokens"] = headers.get("x-ratelimit-reset-tokens")
        except Exception:
            pass

    @staticmethod
    def _unavailable_response(model: str, prompt_version: str, reason: str, status: str) -> Dict[str, Any]:
        return {
            "ai_available": False,
            "status": status,
            "provider": "groq",
            "model_id": model,
            "prompt_version": prompt_version,
            "generation_timestamp": datetime.now().isoformat(),
            "validation_status": "UNAVAILABLE",
            "validation_notes": [reason],
            "unavailable_message": "AI explanation temporarily unavailable. Verified financial data is still accessible.",
            "token_usage": {},
            "cached": False,
            "content": None,
        }

    def health_check(self, probe_remote: bool = False) -> Dict[str, Any]:
        """Returns comprehensive server-side Groq provider diagnostics without exposing any credentials."""
        configured = self.is_configured()
        status = self.connection_status
        if not configured:
            status = "UNCONFIGURED"
        elif probe_remote:
            models_info = self.list_available_models(force_refresh=True)
            if models_info.get("source") == "groq_api":
                status = "CONNECTED"
                self.connection_status = "CONNECTED"

        return {
            "provider": "groq",
            "connection_status": status,
            "has_api_key": configured,
            "base_url": settings.GROQ_BASE_URL,
            "selected_model": settings.GROQ_MODEL,
            "last_successful_request": self.last_successful_request,
            "last_error": self.last_error,
            "rate_limit_status": self.rate_limit_status,
            "token_usage": self.token_usage,
        }


groq_client = GroqResearchClient()
