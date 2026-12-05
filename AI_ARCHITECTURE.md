# AI Architecture (4-Layer Design) — Bharat Market Intelligence v2.0

## Layered System Separation

Bharat Market Intelligence strictly separates **verified facts** and **quantitative calculations** from **LLM narrative generation**.

```
+-------------------------------------------------------------------+
| LAYER 4: USER EXPERIENCE (Next.js App Router + Tailwind v4 UI)    |
|  - Market Story (/market-story)                                   |
|  - Stock DNA (/stock-dna & Stock Analysis view)                   |
|  - Earnings Intelligence (/earnings-intelligence)                 |
|  - AI Research Copilot (/research-copilot & Contextual Panel)     |
|  - Simple View (default) | Advanced View                          |
+-------------------------------------------------------------------+
                                ^
                                | Verified JSON + Citations
+-------------------------------------------------------------------+
| LAYER 3: GROQ AI RESEARCH ENGINE (backend/app/ai/)                |
|  - GroqResearchClient (queueing, backoff, SQLite caching)         |
|  - Prompt Templates (MS-v2.0, DNA-v2.0, EI-v2.0, RC-v2.0)         |
|  - Prompt-Injection Sanitizer & AIOutputValidator                 |
+-------------------------------------------------------------------+
                                ^
                                | Compact Evidence Snapshot
+-------------------------------------------------------------------+
| LAYER 2: QUANTITATIVE RESEARCH ENGINE (backend/app/engines/,      |
|          backend/app/indicators/, backend/app/analysis/)          |
|  - Index returns, advance/decline breadth, sector relative str    |
|  - Stock DNA 5-dimension mathematical scoring & normalization     |
|  - Earnings YoY/QoQ/Margin growth & PDF figure extraction         |
|  - Technical Indicators (SMA, EMA, RSI, MACD, ADX, ATR, RVOL)     |
+-------------------------------------------------------------------+
                                ^
                                | Validated Exchange & Filing Data
+-------------------------------------------------------------------+
| LAYER 1: VERIFIED FINANCIAL DATA & SHARED RESEARCH MEMORY         |
|  - Providers: NSE Official, Yahoo Finance, RSS News, pypdf        |
|  - DuckDB: Daily OHLCV & FII/DII historical series                |
|  - SQLite: companies, data_snapshots, market_stories, stock_dna,  |
|            earnings_reports, research_documents, copilot_*        |
+-------------------------------------------------------------------+
```

## Shared Research Memory (`backend/app/db/sqlite_db.py`)
All four engines share canonical company IDs (`COMP_<SYMBOL>`), immutable `data_snapshots`, `research_documents`, `stock_dna`, `earnings_reports`, `market_stories`, and `copilot_conversations` / `copilot_messages`.

## Cross-Engine Contextual Links
1. **Market Story -> Stock DNA:** Clicking any stock mover opens its full dossier and Stock DNA profile.
2. **Stock DNA -> Earnings Intelligence:** One-click button loads the company's latest Consolidated/Standalone Earnings report.
3. **Earnings Intelligence -> AI Research Copilot:** One-click button launches Copilot with the company's latest quarter pre-loaded.
4. **AI Research Copilot -> Stock Analysis:** Every answer links back to the full equity profile & source documents.
