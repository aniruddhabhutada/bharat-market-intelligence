# Earnings Intelligence Methodology

Implemented in `backend/app/engines/earnings_intelligence.py` (`EarningsIntelligenceEngine`, `EarningsDocumentParser`).

## Capabilities
1. **Statement Ingestion & Consolidation Normalization:**
   - Supports **CONSOLIDATED** (default) and **STANDALONE** views stored independently in `earnings_reports` (`UNIQUE(company_id, financial_period, statement_type)`).
   - Pulls multi-quarter (up to 12 quarters) and annual (up to 4 years) income statements, balance sheet debt/assets, and operating/free cash flow from verified financial feeds, normalized to **INR Crores (₹ Cr)**.
2. **PDF Filing Extraction (`EarningsDocumentParser`):**
   - Accepts NSE/BSE quarterly result PDFs via `POST /api/ai/earnings/{symbol}/parse-pdf`.
   - Extracts sanitized text page-by-page using `pypdf`, matches Revenue, EBITDA, PAT, EPS, and Debt figures, and records exact **page references** (`page_references`).
   - Rejects malformed/corrupted PDFs or scanned image PDFs without guessing missing figures.
3. **Quantitative Comparison Rules:**
   - **QoQ:** Latest quarter vs immediately preceding quarter.
   - **YoY:** Latest quarter vs matching quarter of prior fiscal year.
   - **Zero/Negative Denominator Safety:** `_pct_change()` returns `None` (`N/A`) when the base period is zero, missing, or negative so misleading percentages are never shown.
4. **Neutral 10-Section Research Format & Classification:**
   - Classifies results neutrally as: `Strong improvement`, `Moderate improvement`, `Mixed performance`, `Deteriorating performance`, or `Insufficient evidence`.
   - Never fabricates "beat/miss" verdicts without verified analyst-consensus feeds.
   - Produces all 10 sections (Results in One Minute, Revenue & Profit Comparison, Operating Performance, Segment Performance, Cash Flow & Balance Sheet, Management Commentary, Positive Developments, Negative Developments, Risks & Questions, Analyst Conclusion).
