# AI Research Copilot — RAG & Citation Architecture

Implemented in `backend/app/engines/research_copilot.py` (`AIResearchCopilot`).

## 12-Step Retrieval & Grounding Pipeline
1. **Entity Resolution (`identify_symbols`):** Detects NSE tickers and Indian company aliases (`HDFC Bank -> HDFCBANK`, `State Bank -> SBIN`, `L&T -> LT`) from the user prompt, active Stock Analysis context, or prior conversation messages (`conversation_id`), supporting multi-company comparison queries (`"Compare it with HDFC Bank"`).
2. **Market Quote Retrieval:** Latest verified price, % change, trading date, and provider freshness status.
3. **Fundamental Ratio Retrieval:** PE, PB, ROE, ROCE, Debt/Equity, Operating & Free Cash Flows.
4. **Technical Indicator Retrieval:** Moving average alignment, RSI(14), RS vs NIFTY.
5. **Stock DNA Retrieval:** Loads latest 5-dimension DNA scores and data coverage badge.
6. **Earnings Intelligence Retrieval:** Loads latest stored quarterly statement comparisons and classification.
7. **Research Documents Ranking:** Queries `research_documents` for the symbol and ranks excerpts by keyword relevance (`_rank_text_relevance`).
8. **Verified News Retrieval:** Filters recent news articles matching company name or symbol with publication dates.
9. **Prompt Injection Defense (`sanitize_untrusted_text`):** Strips HTML/script payloads and instruction-override patterns from all external text prior to prompt assembly.
10. **Compact Prompt Execution:** Calls Groq (`RC-v2.0`) tailored to `simple` (beginner) or `advanced` (institutional) view.
11. **Citation & Numeric Verification (`AIOutputValidator`):** Strips unsupported citation IDs not present in the retrieved `sources_registry` and removes prohibited advisory BUY/SELL phrasing.
12. **Research History Persistence:** Saves conversation turns in `copilot_conversations` and `copilot_messages`, supporting reload, individual deletion (`DELETE /api/ai/copilot/history/{conversation_id}`), and full clear (`DELETE /api/ai/copilot/history`).

## Answer Format (7 Sections)
1. Simple Answer
2. Detailed Explanation
3. Verified Data Points (with reporting periods and `source_id`)
4. Why It Matters
5. Risks & Opposing Evidence
6. What to Monitor Next
7. Verified Sources & Reporting Periods
