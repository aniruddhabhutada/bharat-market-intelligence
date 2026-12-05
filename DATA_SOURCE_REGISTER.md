# Data Source Register — Bharat Market Intelligence v2.0

| Source ID | Provider / Origin | Data Categories | Granularity / Latency | Storage Layer |
| :--- | :--- | :--- | :--- | :--- |
| `NSE_OFFICIAL` | National Stock Exchange of India public API (`/api/allIndices`, `/api/quote-equity`, `/api/fiidiiTradeReact`) | Indian indices, equity quotes, delivery %, FII/DII cash market flows | Live during 09:15–15:30 IST / EOD after close | In-memory TTL cache + DuckDB (`fii_dii_cash`) |
| `YAHOO_SECONDARY` | Yahoo Finance (`yfinance`) | Historical OHLCV, `.NS` equity fundamentals, quarterly & annual income statements, balance sheet, cash flow, global macro (`CL=F`, `GC=F`, `INR=X`, `^TNX`) | Daily EOD / 15-min delayed | DuckDB (`daily_ohlcv`) + SQLite (`data_snapshots`, `earnings_reports`) |
| `RSS_NEWS` | Economic Times Markets, LiveMint Markets, Business Standard Markets, RBI/NSE announcements | Curated market headlines, corporate filings, macro announcements | Polled every 5 minutes | SQLite (`data_snapshots`, `market_stories`) |
| `PDF_FILINGS` | User / Exchange uploaded NSE/BSE quarterly result PDFs parsed via `pypdf` | Extracted revenue, EBITDA, PAT, EPS, debt, page references | On-demand upload (`POST /api/ai/earnings/{symbol}/parse-pdf`) | SQLite (`research_documents`, `earnings_reports`) |
| `DUCKDB_STORAGE` | Local analytical columnar store (`data/historical/markets.duckdb`) | Multi-year daily OHLCV, FII/DII history | Local analytical query | DuckDB |
| `SQLITE_RESEARCH_MEMORY` | Local relational store (`data/market_intel.db`) | Companies, Data Snapshots, Market Stories, Stock DNA, Earnings Reports, Research Docs, Copilot History, AI Cache, Watchlists, Portfolio | Persistent transactional | SQLite |
