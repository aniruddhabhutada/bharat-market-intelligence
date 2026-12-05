# Market Story Engine Methodology

## Purpose
Implemented in `backend/app/engines/market_story.py` (`MarketStoryEngine`), the Market Story Engine explains **what happened** in Indian equities, **which factors coincided with the move**, and **what verified evidence supports the explanation**.

## Three Operating Modes
1. **PRE_MARKET:** Pre-open setup combining prior index close, global macro factors (Brent Crude, Gold, USD/INR, US 10Y Yield, DXY), and latest FII/DII flows.
2. **INTRADAY:** Active session story (09:15–15:30 IST). Automatically checks `IndianMarketCalendar.is_trading_day()` & `get_market_status()`; if markets are closed or on NSE holidays, refuses fake intraday conclusions and discloses `HISTORICAL_CLOSED` status.
3. **EOD (End of Day):** Completed session narrative saved to `market_stories` for historical lookup.

## 9-Step Pipeline
1. Collect index quotes (`NIFTY 50`, `BSE SENSEX`, `BANK NIFTY`, `INDIA VIX`), sector indices, FII/DII cash flows, macro feeds, heavyweight constituents, and RSS market news.
2. Validate OHLC geometry via `DataValidator.validate_ohlc()`, flag anomalies, and deduplicate news titles.
3. Compute index percentage changes, advance/decline breadth ratio, sector relative strength vs NIFTY, and estimated Nifty constituent impact.
4. Sanitize external news/announcements via `sanitize_untrusted_text()`.
5. Distinguish **Confirmed Events** (verified filings/news) from **Possible Contributing Factors** (non-causal alignment).
6. Store compact evidence payload into `data_snapshots`.
7. Send compact evidence to Groq using `MS-v2.0` prompt (`simple` or `advanced`).
8. Cross-check Groq output via `AIOutputValidator` against input numbers and allowed source IDs.
9. Save story to `market_stories` SQLite table and serve historical comparisons (`Today vs Yesterday`, `Current Week vs Previous Week`, `Current Month vs Previous Month`).
