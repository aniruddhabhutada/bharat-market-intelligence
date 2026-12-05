# Groq AI Integration Guide — Bharat Market Intelligence v2.0

## Overview
Bharat Market Intelligence uses **Groq Cloud** via its OpenAI-compatible REST endpoint (`https://api.groq.com/openai/v1`) as the primary server-side AI narrative & synthesis engine across all four intelligence modules.

## Environment Variables (Server-Side Only)
Configure in `.env` locally, Render Dashboard environment variables, or Netlify server-side environment variables:

| Variable | Default / Example | Description |
| :--- | :--- | :--- |
| `GROQ_API_KEY` | *(required secret, never commit)* | Groq Cloud API key from [console.groq.com](https://console.groq.com/keys) |
| `GROQ_BASE_URL` | `https://api.groq.com/openai/v1` | Official OpenAI-compatible Groq REST base URL |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | Default active model (`llama-3.1-8b-instant` also supported) |
| `GROQ_TIMEOUT_SECONDS` | `25` | HTTP timeout per completion request |
| `GROQ_MAX_RETRIES` | `3` | Retry count for HTTP `429` and transient `5xx` errors |
| `GROQ_MIN_REQUEST_INTERVAL_SEC` | `1.2` | Thread-safe request spacing to respect RPM/TPM budgets |
| `DEFAULT_AI_PROVIDER` | `groq` | Primary provider (`groq`, `rule_based`, `gemini`, `ollama`) |

## Security Architecture
- **No Browser Key Exposure:** `GROQ_API_KEY` is never read in client components and never prefixed with `NEXT_PUBLIC_`.
- **Two Server-Side Execution Paths:**
  1. **FastAPI Backend (`backend/app/ai/groq_client.py`):** Handles all 4 research engines, request queueing, caching, and output validation.
  2. **Next.js Server Route (`frontend/src/app/api/groq/route.ts`):** Runs as a Netlify server function when Netlify environment variables hold `GROQ_API_KEY`.
- **Secret Redaction:** `redact_secrets()` masks `gsk_*` keys and Bearer headers from all error telemetry before storing `last_error`.
- **Startup Validation:** `validate_startup_configuration()` runs at startup in `backend/app/core/config.py` and verifies URL scheme, timezone (`Asia/Kolkata`), model name, and key presence.

## Rate-Limit Management & Caching
- **Sequential Request Queue (`threading.Lock`):** Prevents concurrent burst requests from exhausting free-tier RPM/TPM ceilings.
- **Persistent SQLite Cache (`ai_response_cache`):** Keyed by SHA-256 hash of `(task_type, model_id, prompt_version, messages)` so identical Market Stories, Stock DNA assessments, and Earnings reports reuse cached completions.
- **Exponential Backoff & HTTP 429:** Honors `Retry-After` headers and tracks `x-ratelimit-remaining-requests` and `x-ratelimit-remaining-tokens`.
- **Non-Retryable Errors:** `401`/`403` (`AUTH_ERROR`) and `404` (`MODEL_UNAVAILABLE`) fail immediately without wasting retries.

## Health Check & Model Selection
- `GET /api/ai/health?probe=false`: Returns `connection_status`, `selected_model`, `last_successful_request`, `last_error`, `rate_limit_status`, and `token_usage`.
- `GET /api/ai/models`: Queries `GET /openai/v1/models` when configured or returns curated production defaults.
- `POST /api/ai/config`: Updates active `GROQ_MODEL` or `DEFAULT_AI_PROVIDER` dynamically.

## Honest Degradation Guarantee
If `GROQ_API_KEY` is missing, rate-limited, or unreachable, the platform NEVER fabricates a successful AI report. It displays:
> `"AI explanation temporarily unavailable. Verified financial data is still accessible."`
while continuing to serve all exchange prices, financial ratios, Stock DNA scores, and Earnings tables.
