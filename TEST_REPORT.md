# Test Report — Bharat Market Intelligence v2.0

## Summary
- **Backend Test Suite:** `python -m pytest backend/tests/ -v`
  - **26 tests collected, 26 PASSED, 0 FAILED** (run duration: 13.91s)
  - Scope: `backend/tests/test_ai_engines.py` (19 tests covering Groq client, Market Story, Stock DNA, Earnings Intelligence, AI Research Copilot, FastAPI routes & security non-leakage) + `backend/tests/test_all.py` (7 baseline quantitative, calendar, DB, and indicator tests).
  - Note: Groq API HTTP requests in `test_ai_engines.py` were tested using `unittest.mock.patch` against synthetic mocked responses and dummy tokens (`gsk_test_dummy_*`) with zero live secret exposure.
- **Frontend Production Build:** `cd frontend; npm run build`
  - **Next.js 16.4.6 (Turbopack) + TypeScript check PASSED** (0 errors).
  - Verified routes built: `/`, `/market-story`, `/stock-dna`, `/earnings-intelligence`, `/research-copilot`, `/api/groq` (server-side dynamic route).

## Test Coverage Matrix

| Module | Verified Scenarios | Result |
| :--- | :--- | :--- |
| **Groq Integration** | Valid key + SQLite caching + rate-limit header capture, HTTP 401 no-retry & secret redaction, HTTP 404 unavailable model, timeout retries, HTTP 429 exponential backoff, HTTP 500, empty completion, network outage | PASSED (6/6) |
| **Market Story Engine** | Index return & date accuracy, duplicate news deduplication, NSE holiday intraday disclosure (`HISTORICAL_CLOSED`), missing sector fallback, corrupt OHLC flagging (`Partially verified`) | PASSED (2/2) |
| **Stock DNA Engine** | Zero denominator safety, `[0, 100]` scaling bounds, missing financials & OHLC marking dimensions `UNAVAILABLE`, negative PE handling & Risk Resilience higher-is-stronger polarity, cross-sector & reporting-period mismatch warnings | PASSED (4/4) |
| **Earnings Intelligence** | YoY & QoQ calculations, Consolidated vs Standalone DB isolation & duplicate idempotency, in-memory PDF extraction with page references via `pypdf` & `reportlab`, corrupted PDF rejection, missing financials -> `Insufficient evidence` | PASSED (3/3) |
| **AI Research Copilot** | Company alias identification & follow-up context (`"Compare it with HDFC Bank"`), HTML/prompt-injection sanitization, unsupported citation removal, Groq rate-limit/outage graceful fallback preserving verified data points | PASSED (3/3) |
| **FastAPI Routes & Security** | `/api/ai/health`, `/api/system/settings`, `/api/ai/models`, `/api/ai/stock-dna/methodology`, `/api/ai/copilot/history` status 200 & zero `GROQ_API_KEY` leakage | PASSED (1/1) |
| **Core Platform Regression** | SQLite init, NSE holiday calendar, OHLC geometric validation, circuit jump guard, SMA/RSI/MACD indicators, Indian brokerage/STT cost model, research scoring engine | PASSED (7/7) |
