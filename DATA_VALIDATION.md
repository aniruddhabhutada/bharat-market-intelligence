# Data Validation & AI Grounding Policy

## 1. Market Data Validation (`backend/app/data_engine/validator.py`)
- **Geometric OHLC Sanity (`validate_ohlc`):** Rejects/flags candles where `High < max(Open, Close, Low)`, `Low > min(Open, Close, High)`, or `Volume < 0`.
- **Abnormal Price Shift Guard (`check_price_jump`):** Flags single-day changes ≥ 20% for corporate split/bonus review.
- **Market Calendar & Holiday Guard (`IndianMarketCalendar`):** Validates trading sessions in `Asia/Kolkata` against weekends and NSE holiday schedules; marks closed sessions as `HISTORICAL_CLOSED` / `LAST AVAILABLE` rather than live.

## 2. Fundamental & Earnings Validation
- **Denominator Guards (`safe_div`, `_pct_change`):** Zero, missing, or negative base denominators yield `None` (`N/A`) rather than `ZeroDivisionError` or misleading sign-flipped percentages.
- **Data Coverage Threshold:** Stock DNA refuses to generate a misleading dimension score when fewer than 40% of weighted metrics are verified (`status: "UNAVAILABLE"`).
- **Consolidated vs Standalone Separation:** Stored and queried independently so reporting bases never mix silently.
- **Reporting Period Compatibility (`compare_stocks`):** Explicitly warns users whenever compared equities cover different fiscal quarters or distinct industry sectors.

## 3. AI Validation & Prompt-Injection Defense (`backend/app/ai/validator.py`)
- **Untrusted Document Sanitization (`sanitize_untrusted_text`):** Neutralizes script tags and instruction-override phrases inside news articles and PDF filings.
- **Structured JSON Validation (`parse_json_payload`):** Rejects empty or malformed completions.
- **Citation Verification (`validate_grounded_response`):** Strips any `cited_source_ids` not present in the retrieved `sources_registry`.
- **Prohibited Advisory Filter:** Strips automatic `"BUY NOW"` / `"STRONG BUY"` / `"GUARANTEED RETURN"` phrasing.
- **Numerical Cross-Check:** Verifies `₹` figures cited by the model against the input evidence snapshot, assigning `VERIFIED`, `PARTIALLY_VERIFIED`, or `UNAVAILABLE`.
