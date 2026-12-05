"""
USP Feature 4: AI Research Copilot (v2.0)
Evidence-backed RAG assistant connecting Stock Quotes, Fundamentals, Stock DNA,
Earnings Intelligence, Research Documents, and Verified News feeds.
Includes company entity recognition, contextual follow-up memory, strict citation verification,
prompt-injection defense, and research conversation history management.
"""

import hashlib
import re
from datetime import datetime
from typing import Any, Dict, List, Optional

from ..core.utils import sanitize_json
from ..data_engine.provider_manager import provider_mgr
from ..indicators.technical import TechnicalIndicators
from ..db.sqlite_db import (
    ensure_company_record,
    save_data_snapshot,
    get_research_documents,
    get_earnings_reports,
    save_copilot_turn,
    get_copilot_conversations,
    get_copilot_messages,
    delete_copilot_conversation,
    clear_all_copilot_history,
)
from ..ai.groq_client import groq_client
from ..ai.prompt_templates import PROMPT_VERSIONS, build_copilot_messages
from ..ai.validator import sanitize_untrusted_text
from .stock_dna import StockDNAEngine

COMPANY_NAME_MAP: Dict[str, str] = {
    "RELIANCE": "RELIANCE",
    "RELIANCE INDUSTRIES": "RELIANCE",
    "TCS": "TCS",
    "TATA CONSULTANCY": "TCS",
    "HDFC BANK": "HDFCBANK",
    "HDFCBANK": "HDFCBANK",
    "HDFC": "HDFCBANK",
    "INFOSYS": "INFY",
    "INFY": "INFY",
    "ICICI BANK": "ICICIBANK",
    "ICICIBANK": "ICICIBANK",
    "ICICI": "ICICIBANK",
    "STATE BANK": "SBIN",
    "SBI": "SBIN",
    "SBIN": "SBIN",
    "BHARTI AIRTEL": "BHARTIARTL",
    "AIRTEL": "BHARTIARTL",
    "BHARTIARTL": "BHARTIARTL",
    "LARSEN": "LT",
    "L&T": "LT",
    "ITC": "ITC",
    "HINDUSTAN UNILEVER": "HINDUNILVR",
    "HUL": "HINDUNILVR",
    "HINDUNILVR": "HINDUNILVR",
    "MARUTI": "MARUTI",
    "MARUTI SUZUKI": "MARUTI",
    "SUN PHARMA": "SUNPHARMA",
    "SUNPHARMA": "SUNPHARMA",
    "TATA MOTORS": "TATAMOTORS",
    "TATAMOTORS": "TATAMOTORS",
    "KOTAK": "KOTAKBANK",
    "KOTAKBANK": "KOTAKBANK",
    "BAJAJ FINANCE": "BAJFINANCE",
    "BAJFINANCE": "BAJFINANCE",
    "HCL TECH": "HCLTECH",
    "HCLTECH": "HCLTECH",
    "WIPRO": "WIPRO",
    "TITAN": "TITAN",
    "NTPC": "NTPC",
    "AXIS BANK": "AXISBANK",
    "AXISBANK": "AXISBANK",
}


class AIResearchCopilot:
    """12-step Retrieval Augmented Generation Copilot for Indian Equities."""

    @classmethod
    def identify_symbols(
        cls,
        question: str,
        context_symbol: Optional[str] = None,
        conversation_id: Optional[str] = None,
    ) -> List[str]:
        """Identifies primary & comparison tickers from the question, active context, or prior conversation."""
        found: List[str] = []

        # 1. Start with active page context or conversation history if pronouns / comparison appear
        base_sym = context_symbol.replace(".NS", "").replace(".BO", "").upper().strip() if context_symbol else None
        if not base_sym and conversation_id:
            msgs = get_copilot_messages(conversation_id)
            convs = get_copilot_conversations(limit=30)
            matched_conv = next((c for c in convs if c["conversation_id"] == conversation_id), None)
            if matched_conv and matched_conv.get("nse_symbol"):
                base_sym = matched_conv["nse_symbol"]
            elif msgs:
                for m in reversed(msgs):
                    for k, v in COMPANY_NAME_MAP.items():
                        if k in m["content"].upper():
                            base_sym = v
                            break
                    if base_sym:
                        break

        q_upper = question.upper()
        # Sort aliases by length descending to match "HDFC BANK" before "HDFC"
        for alias in sorted(COMPANY_NAME_MAP.keys(), key=len, reverse=True):
            if re.search(r"(?<![A-Z0-9])" + re.escape(alias) + r"(?![A-Z0-9])", q_upper):
                sym = COMPANY_NAME_MAP[alias]
                if sym not in found:
                    found.append(sym)

        # Match explicit uppercase ticker tokens >= 2 chars if needed
        if not found:
            tokens = re.findall(r"\b[A-Z]{2,12}\b", question)
            for tok in tokens:
                if tok in COMPANY_NAME_MAP.values() and tok not in found:
                    found.append(tok)

        # Prepend base context symbol if question is contextual ("its profit", "compare it with X")
        pronoun_or_compare = any(
            p in question.lower()
            for p in ("its ", " it ", "this company", "compare", "latest result", "quarter", "financial", "risk", "debt", "cash", "revenue", "valuation")
        )
        if base_sym and (not found or pronoun_or_compare):
            if base_sym not in found:
                found.insert(0, base_sym)

        return found[:3]

    @classmethod
    def _rank_text_relevance(cls, question: str, doc_text: str) -> float:
        q_words = set(re.findall(r"[a-z0-9]{3,}", question.lower()))
        d_words = set(re.findall(r"[a-z0-9]{3,}", doc_text.lower()))
        if not q_words:
            return 0.5
        overlap = len(q_words.intersection(d_words))
        return round(overlap / len(q_words), 3)

    @classmethod
    def ask(
        cls,
        question: str,
        symbol: Optional[str] = None,
        conversation_id: Optional[str] = None,
        audience_mode: str = "simple",
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        clean_q = sanitize_untrusted_text(question, max_len=600)
        if not clean_q:
            return {"error": "Question cannot be empty."}

        aud_norm = "advanced" if audience_mode.lower() == "advanced" else "simple"
        conv_id = conversation_id or f"CONV_{datetime.now().strftime('%Y%m%d%H%M%S')}_{hashlib.sha256(clean_q.encode()).hexdigest()[:6]}"

        # STEP 1: Identify target companies
        target_symbols = cls.identify_symbols(clean_q, context_symbol=symbol, conversation_id=conv_id)
        if not target_symbols:
            return sanitize_json({
                "conversation_id": conv_id,
                "identified_symbols": [],
                "audience_mode": aud_norm,
                "ai_status": {"ai_available": False, "status": "INSUFFICIENT_ENTITY", "validation_status": "UNVERIFIED"},
                "answer": {
                    "simple_answer": "Please specify an Indian listed company or NSE ticker (for example: RELIANCE, TCS, HDFCBANK, INFY, SBIN) so I can retrieve its verified data.",
                    "detailed_explanation": "No NSE company identifier was detected in your prompt or active workspace context.",
                    "verified_data_points": [],
                    "why_it_matters": "Evidence-backed equity research requires binding every claim to an exchange-listed company's filings and verified market feed.",
                    "risks_and_opposing_evidence": [],
                    "what_to_monitor_next": ["Select a company in Stock Analysis or mention a company name in your question."],
                },
                "sources": [],
                "generated_at": datetime.now().isoformat(),
            })

        primary_sym = target_symbols[0]
        sources_registry: List[Dict[str, Any]] = []
        evidence_companies: List[Dict[str, Any]] = []
        primary_comp_id = f"COMP_{primary_sym}"

        # STEPS 2-9: Gather & Rank Evidence per identified company
        for sym in target_symbols:
            quote = provider_mgr.get_quote(sym)
            fund = provider_mgr.yahoo.get_company_fundamentals(sym)
            hist_df = provider_mgr.get_history(sym, days=120)
            tech = TechnicalIndicators.calculate_full_analysis(hist_df) if (hist_df is not None and not hist_df.empty and len(hist_df) >= 20) else {}
            dna = StockDNAEngine.compute_stock_dna(sym, audience_mode=aud_norm, include_ai=False)
            earnings = get_earnings_reports(symbol=sym, limit=2)
            docs = get_research_documents(symbol=sym, limit=5)

            comp_name = (fund or {}).get("company_name") or sym
            comp_rec = ensure_company_record(sym, company_name=comp_name, sector=(fund or {}).get("sector"))
            if sym == primary_sym:
                primary_comp_id = comp_rec["company_id"]

            # Source 1: Verified Market Quote & Fundamentals
            src_fund_id = f"SRC_{sym}_FUND"
            sources_registry.append({
                "source_id": src_fund_id,
                "source_name": quote.provider if quote else "YAHOO_SECONDARY",
                "document_title": f"{comp_name} ({sym}) Market Quote & Fundamental Ratios",
                "publication_date": str(quote.trading_date) if quote else datetime.now().strftime("%Y-%m-%d"),
                "reporting_period": "TTM / Latest Close",
                "url": quote.source_url if (quote and quote.source_url) else f"https://www.nseindia.com/get-quotes/equity?symbol={sym}",
                "page_reference": None,
            })

            # Source 2: Stock DNA Profile
            src_dna_id = f"SRC_{sym}_DNA"
            if "error" not in dna:
                sources_registry.append({
                    "source_id": src_dna_id,
                    "source_name": f"Bharat Market Intelligence ({dna.get('scoring_version')})",
                    "document_title": f"{sym} 5-Factor Stock DNA Quantitative Assessment",
                    "publication_date": dna.get("assessment_date"),
                    "reporting_period": dna.get("reporting_period"),
                    "url": f"/stock-dna?symbol={sym}",
                    "page_reference": "Dimensions 1-5",
                })

            # Source 3: Latest Earnings Intelligence Report
            latest_earn = earnings[0] if earnings else None
            src_earn_id = f"SRC_{sym}_EARNINGS"
            if latest_earn:
                sources_registry.append({
                    "source_id": src_earn_id,
                    "source_name": "Earnings Intelligence Store",
                    "document_title": f"{sym} {latest_earn.get('statement_type')} Results ({latest_earn.get('financial_period')})",
                    "publication_date": str(latest_earn.get("publication_timestamp", ""))[:10],
                    "reporting_period": latest_earn.get("financial_period"),
                    "url": (latest_earn.get("source_references") or [{}])[0].get("url", ""),
                    "page_reference": None,
                })

            # Source 4: Stored Research Documents (Ranked by relevance & sanitized)
            ranked_docs = []
            for d_idx, doc in enumerate(docs):
                rel = cls._rank_text_relevance(clean_q, doc.get("extracted_text", ""))
                s_id = f"SRC_{sym}_DOC_{d_idx + 1}"
                clean_excerpt = sanitize_untrusted_text(doc.get("extracted_text", ""), max_len=900)
                ranked_docs.append({
                    "score": rel,
                    "source_id": s_id,
                    "title": sanitize_untrusted_text(doc.get("document_title", ""), 140),
                    "date": doc.get("publication_date"),
                    "excerpt": clean_excerpt,
                    "url": doc.get("source_url", ""),
                    "page_references": doc.get("page_references", []),
                })
            ranked_docs.sort(key=lambda x: x["score"], reverse=True)
            for rd in ranked_docs[:2]:
                sources_registry.append({
                    "source_id": rd["source_id"],
                    "source_name": "Research Document Repository",
                    "document_title": rd["title"],
                    "publication_date": rd["date"],
                    "reporting_period": rd["date"],
                    "url": rd["url"],
                    "page_reference": rd["page_references"][0] if rd["page_references"] else None,
                })

            # Source 5: Relevant News Articles
            all_news = provider_mgr.get_news(limit=20)
            rel_news = [
                n for n in all_news
                if sym in (n.relevant_symbols or []) or sym.lower() in n.title.lower() or comp_name.split()[0].lower() in n.title.lower()
            ][:3]
            news_snippets = []
            for n_idx, n in enumerate(rel_news):
                ns_id = f"SRC_{sym}_NEWS_{n_idx + 1}"
                clean_t = sanitize_untrusted_text(n.title, 180)
                clean_s = sanitize_untrusted_text(n.summary, 300)
                news_snippets.append({"source_id": ns_id, "title": clean_t, "date": str(n.published_at)[:10], "summary": clean_s})
                sources_registry.append({
                    "source_id": ns_id,
                    "source_name": n.source,
                    "document_title": clean_t,
                    "publication_date": str(n.published_at)[:10],
                    "reporting_period": str(n.published_at)[:10],
                    "url": n.url,
                    "page_reference": None,
                })

            evidence_companies.append({
                "symbol": sym,
                "company_name": comp_name,
                "sector": (fund or {}).get("sector"),
                "description": sanitize_untrusted_text((fund or {}).get("description", ""), 650),
                "quote": {
                    "close": quote.close if quote else None,
                    "pct_change": quote.pct_change if quote else None,
                    "trading_date": str(quote.trading_date) if quote else None,
                    "status": quote.status if quote else "UNAVAILABLE",
                    "source_id": src_fund_id,
                },
                "fundamentals": {
                    "market_cap_cr": (fund or {}).get("market_cap_cr"),
                    "pe_ratio": (fund or {}).get("pe_ratio"),
                    "pb_ratio": (fund or {}).get("pb_ratio"),
                    "roe_pct": (fund or {}).get("roe_pct"),
                    "roce_pct": (fund or {}).get("roce_pct"),
                    "debt_to_equity": (fund or {}).get("debt_to_equity"),
                    "operating_margin_pct": (fund or {}).get("operating_margin_pct"),
                    "profit_margin_pct": (fund or {}).get("profit_margin_pct"),
                    "revenue_growth_yoy_pct": (fund or {}).get("revenue_growth_yoy_pct"),
                    "earnings_growth_yoy_pct": (fund or {}).get("earnings_growth_yoy_pct"),
                    "operating_cash_flow_cr": (fund or {}).get("operating_cash_flow_cr"),
                    "free_cash_flow_cr": (fund or {}).get("free_cash_flow_cr"),
                    "source_id": src_fund_id,
                },
                "technicals": {
                    "ma_alignment": tech.get("ma_alignment"),
                    "rsi14": tech.get("rsi14"),
                    "rs_vs_nifty": tech.get("rs_vs_nifty"),
                    "source_id": src_fund_id,
                },
                "stock_dna": {
                    "overall_dna_score": dna.get("overall_dna_score"),
                    "dimensions": {k: v.get("score") for k, v in (dna.get("dimensions") or {}).items()},
                    "data_coverage": (dna.get("data_coverage") or {}).get("status"),
                    "source_id": src_dna_id,
                } if "error" not in dna else None,
                "latest_earnings": {
                    "financial_period": latest_earn.get("financial_period"),
                    "classification": latest_earn.get("classification"),
                    "comparisons": (latest_earn.get("metrics") or {}).get("comparisons"),
                    "source_id": src_earn_id,
                } if latest_earn else None,
                "documents": ranked_docs[:2],
                "news": news_snippets,
            })

        # Prior conversation turns (compact) for follow-up continuity
        prior_msgs = get_copilot_messages(conv_id)[-4:]
        history_context = [
            {"role": m["role"], "content": m["content"][:250]}
            for m in prior_msgs
        ]

        retrieved_context = {
            "identified_symbols": target_symbols,
            "conversation_context": history_context,
            "companies": evidence_companies,
            "sources": sources_registry,
        }

        snapshot_id = save_data_snapshot(
            entity_id=primary_comp_id,
            source_id="COPILOT_RAG",
            reporting_date=datetime.now().strftime("%Y-%m-%d"),
            source_status="VERIFIED",
            payload=retrieved_context,
        )

        # STEP 10-12: Call Groq & Verify Citations
        messages = build_copilot_messages(clean_q, retrieved_context, mode=aud_norm)
        ai_res = groq_client.generate_structured_insight(
            task_type=f"COPILOT_{'_'.join(target_symbols)}_{aud_norm}",
            prompt_version=PROMPT_VERSIONS["RESEARCH_COPILOT"],
            messages=messages,
            evidence=retrieved_context,
            allowed_source_ids=[s["source_id"] for s in sources_registry],
            max_tokens=1200,
            use_cache=not force_refresh,
        )

        ai_content = ai_res.get("content") or {}
        ai_available = bool(ai_res.get("ai_available") and ai_content)

        # Build verified fallback data points even if Groq is unavailable
        primary_ev = evidence_companies[0]
        pf = primary_ev["fundamentals"]
        pq = primary_ev["quote"]
        pq_close = round(float(pq["close"]), 2) if pq.get("close") is not None else None
        pq_pct = round(float(pq["pct_change"]), 2) if pq.get("pct_change") is not None else None
        fallback_points = [
            {"label": "Latest Share Price", "value": f"₹{pq_close:.2f} ({pq_pct:+.2f}%)" if (pq_close is not None and pq_pct is not None) else "N/A", "period": str(pq.get("trading_date")), "source_id": pq.get("source_id")},
            {"label": "P/E Ratio", "value": f"{pf.get('pe_ratio')}x" if pf.get("pe_ratio") is not None else "N/A", "period": "TTM", "source_id": pf.get("source_id")},
            {"label": "Return on Equity (ROE)", "value": f"{pf.get('roe_pct')}%" if pf.get("roe_pct") is not None else "N/A", "period": "Latest FY", "source_id": pf.get("source_id")},
            {"label": "Debt to Equity", "value": f"{pf.get('debt_to_equity')}" if pf.get("debt_to_equity") is not None else "N/A", "period": "Latest Balance Sheet", "source_id": pf.get("source_id")},
            {"label": "Operating Cash Flow", "value": f"₹{pf.get('operating_cash_flow_cr')} Cr" if pf.get("operating_cash_flow_cr") is not None else "N/A", "period": "TTM", "source_id": pf.get("source_id")},
        ]

        if ai_available:
            answer_payload = {
                "simple_answer": ai_content.get("simple_answer", "Insufficient verified information to draw a conclusion."),
                "detailed_explanation": ai_content.get("detailed_explanation", ""),
                "verified_data_points": ai_content.get("verified_data_points") or fallback_points,
                "why_it_matters": ai_content.get("why_it_matters", ""),
                "risks_and_opposing_evidence": ai_content.get("risks_and_opposing_evidence") or [],
                "what_to_monitor_next": ai_content.get("what_to_monitor_next") or [],
            }
            cited_ids = set(ai_content.get("cited_source_ids") or [s["source_id"] for s in sources_registry[:3]])
        else:
            answer_payload = {
                "simple_answer": "AI explanation temporarily unavailable. Verified financial data is still accessible below.",
                "detailed_explanation": (
                    f"{primary_ev['company_name']} ({primary_sym}) currently trades at ₹{f'{pq_close:.2f}' if pq_close is not None else 'N/A'} "
                    f"with PE {pf.get('pe_ratio', 'N/A')}x, ROE {pf.get('roe_pct', 'N/A')}%, and Debt/Equity {pf.get('debt_to_equity', 'N/A')}. "
                    f"Stock DNA Composite Score: {(primary_ev.get('stock_dna') or {}).get('overall_dna_score', 'N/A')}/100."
                ),
                "verified_data_points": fallback_points,
                "why_it_matters": "Verified exchange metrics, Stock DNA ratios, and source documents remain fully accessible regardless of AI provider availability.",
                "risks_and_opposing_evidence": ["Check quarterly cash conversion, debt trends, and peer relative valuation before drawing conclusions."],
                "what_to_monitor_next": ["Next quarterly filing results and FII/DII institutional flows."],
            }
            cited_ids = {s["source_id"] for s in sources_registry}

        verified_sources = [s for s in sources_registry if s["source_id"] in cited_ids] or sources_registry[:3]

        # Save conversation turn into Research History
        save_copilot_turn(
            conversation_id=conv_id,
            company_id=primary_comp_id,
            nse_symbol=primary_sym,
            user_question=clean_q,
            ai_response=answer_payload,
            source_references=verified_sources,
            model_id=ai_res.get("model_id", "none"),
            mode=aud_norm,
            data_snapshot_id=snapshot_id,
        )

        return sanitize_json({
            "conversation_id": conv_id,
            "identified_symbols": target_symbols,
            "primary_symbol": primary_sym,
            "audience_mode": aud_norm,
            "data_snapshot_id": snapshot_id,
            "ai_status": {
                "ai_available": ai_available,
                "provider": ai_res.get("provider"),
                "model_id": ai_res.get("model_id"),
                "prompt_version": ai_res.get("prompt_version"),
                "validation_status": ai_res.get("validation_status"),
                "validation_notes": ai_res.get("validation_notes", []),
                "unavailable_message": None if ai_available else ai_res.get("unavailable_message"),
            },
            "answer": answer_payload,
            "sources": verified_sources,
            "generated_at": datetime.now().isoformat(),
        })

    @classmethod
    def list_history(cls, symbol: Optional[str] = None, limit: int = 30) -> List[Dict[str, Any]]:
        return get_copilot_conversations(symbol=symbol, limit=limit)

    @classmethod
    def get_conversation_thread(cls, conversation_id: str) -> List[Dict[str, Any]]:
        return get_copilot_messages(conversation_id)

    @classmethod
    def delete_history_item(cls, conversation_id: str) -> bool:
        return delete_copilot_conversation(conversation_id)

    @classmethod
    def clear_history(cls):
        clear_all_copilot_history()
