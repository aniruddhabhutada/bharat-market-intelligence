# Stock DNA Scoring Methodology (`DNA-v2.0`)

Implemented in `backend/app/engines/stock_dna.py` (`StockDNAEngine`).

## Five Independent Dimensions (0–100 Scale)
Every metric is normalized linearly onto `[0, 100]` using `linear_scale()` with explicit minimum coverage enforcement (`minimum_coverage_pct = 40%`). If essential inputs are missing, a dimension is marked `UNAVAILABLE` (`score: null`) rather than fabricated.

### 1. Business Quality (`business_quality`)
- **25% Profitability & Returns:** ROE (4%–28%) & ROCE (5%–30%)
- **25% Margin Stability:** Operating Margin (5%–32%) & Net Profit Margin (2%–22%)
- **25% Cash Conversion:** CFO/PAT ratio (0.4x–1.3x) or positive OCF & FCF check
- **25% Operational Consistency:** Sustained ROE ≥ 14% and OPM ≥ 12%

### 2. Growth (`growth`)
- **30% Revenue Growth:** YoY Revenue Growth (-5% to 25%)
- **30% Profit Growth:** YoY Earnings Growth (-10% to 30%)
- **20% EPS Growth:** Diluted EPS YoY Growth (-10% to 30%)
- **20% Growth Consistency:** Alignment between revenue and earnings expansion

### 3. Valuation (`valuation`) — Sector-Normalized
- **35% Peer Valuation:** Trailing PE divided by Sector Median PE (e.g. IT `26.0x`, Banking `16.5x`, FMCG `44.0x`, Energy `16.0x`, Default `24.0x`). Negative earnings receive a low score (`15.0`) with an explicit warning note.
- **25% Historical / Book Multiple:** Price-to-Book vs Sector Median PB or EV/EBITDA
- **20% Cash & Earnings Quality:** Free Cash Flow Yield (`FCF / Market Cap`) or Dividend Yield
- **20% Valuation vs Growth:** PEG-adjusted growth reasonableness

### 4. Momentum (`momentum`) — Quantitative Layer 2 Only
Calculated strictly from verified DuckDB/Yahoo OHLCV history (requires ≥ 20 sessions):
- **25% Trend:** SMA/EMA alignment (`STRONGLY_BULLISH = 92`, `MODERATELY_BULLISH = 72`, `MIXED = 50`, `BEARISH = 22`)
- **20% Relative Strength:** Stock RS vs NIFTY 50 (-6% to +6%)
- **20% Momentum Indicators:** RSI(14) sweet spot (52–70) + MACD > Signal confirmation
- **20% Volume Confirmation:** Relative Volume RVOL (0.5x–2.2x)
- **15% Volatility-Adjusted Consistency:** ATR% and ADX(14) trend strength

### 5. Risk Resilience (`risk_resilience`)
**Polarity:** Higher score = **stronger** observed business and market-price resilience.
- **25% Balance Sheet Strength:** Debt/Equity inverse scale (0.0 to 2.0)
- **25% Cash Flow Strength:** Positive Operating & Free Cash Flow generation
- **20% Earnings Stability:** Positive net margin stability
- **15% Governance Disclosures:** Promoter share pledge inverse scale (0% to 25%)
- **15% Market & Liquidity Risk:** Daily turnover & ATR% price stability (separated explicitly from business risk in output).

## Multi-Company Comparison Guardrails
`StockDNAEngine.compare_stocks()` supports up to **5 companies** side-by-side and explicitly warns whenever `reporting_period` differs (`period_compatible: false`) or industries differ (`cross_sector_comparison: true`).
