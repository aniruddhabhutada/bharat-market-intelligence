"""
USP Feature 3: Earnings Intelligence Engine (v2.0)
Detects quarterly/annual filings, extracts & validates financial metrics from
financial statements and PDFs (with page references), computes verified YoY / QoQ / Annual
comparisons, and generates 10-section Groq research reports with neutral classifications.
"""

import io
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
import math
import yfinance as yf
from pypdf import PdfReader

from ..core.calendar import IndianMarketCalendar
from ..core.utils import sanitize_json
from ..data_engine.provider_manager import provider_mgr
from ..db.sqlite_db import (
    ensure_company_record,
    save_data_snapshot,
    save_research_document,
    save_earnings_report,
    get_earnings_reports,
)
from ..ai.groq_client import groq_client
from ..ai.prompt_templates import PROMPT_VERSIONS, build_earnings_messages
from ..ai.validator import sanitize_untrusted_text

VALID_CLASSIFICATIONS = {
    "Strong improvement",
    "Moderate improvement",
    "Mixed performance",
    "Deteriorating performance",
    "Insufficient evidence",
}


def _pct_change(current: Optional[float], prior: Optional[float]) -> Optional[float]:
    if current is None or prior is None or prior == 0:
        return None
    if math.isnan(current) or math.isnan(prior):
        return None
    # Use abs(prior) in denominator only if prior > 0; if prior <= 0, percentage change is misleading -> None
    if prior < 0:
        return None
    return round(((current - prior) / prior) * 100.0, 2)


def _margin(part: Optional[float], total: Optional[float]) -> Optional[float]:
    if part is None or total is None or total <= 0:
        return None
    return round((part / total) * 100.0, 2)


class EarningsDocumentParser:
    """Extracts structured financial metrics & page references from PDF filings."""

    METRIC_PATTERNS = {
        "revenue_cr": [
            r"(?:total\s+income|revenue\s+from\s+operations|net\s+sales)[^\d\n\-]{0,30}([\d,]+(?:\.\d+)?)",
        ],
        "ebitda_cr": [
            r"(?:ebitda|operating\s+profit\s+before\s+depreciation)[^\d\n\-]{0,30}([\d,]+(?:\.\d+)?)",
        ],
        "pat_cr": [
            r"(?:profit\s+after\s+tax|net\s+profit(?:\s+for\s+the\s+period)?)[^\d\n\-]{0,30}([\d,]+(?:\.\d+)?)",
        ],
        "eps": [
            r"(?:basic\s+eps|diluted\s+eps|earnings\s+per\s+share)[^\d\n\-]{0,30}([\d,]+(?:\.\d+)?)",
        ],
        "debt_cr": [
            r"(?:total\s+debt|borrowings)[^\d\n\-]{0,30}([\d,]+(?:\.\d+)?)",
        ],
    }

    @classmethod
    def extract_from_pdf_bytes(cls, pdf_bytes: bytes) -> Dict[str, Any]:
        """Extracts text per page using pypdf and matches validated numeric metrics with page numbers."""
        if not pdf_bytes:
            return {"valid": False, "error": "Empty PDF payload.", "extracted_metrics": {}, "page_references": [], "extracted_text": ""}

        try:
            reader = PdfReader(io.BytesIO(pdf_bytes))
        except Exception as e:
            return {"valid": False, "error": f"Invalid or unreadable PDF document: {e}", "extracted_metrics": {}, "page_references": [], "extracted_text": ""}

        page_texts: List[Dict[str, Any]] = []
        extracted_metrics: Dict[str, Optional[float]] = {}
        page_references: List[Dict[str, Any]] = []

        for idx, page in enumerate(reader.pages[:25]):
            raw_txt = page.extract_text() or ""
            clean_txt = sanitize_untrusted_text(raw_txt, max_len=5000)
            if clean_txt:
                page_texts.append({"page": idx + 1, "text": clean_txt})
                for metric_key, patterns in cls.METRIC_PATTERNS.items():
                    if metric_key in extracted_metrics:
                        continue
                    for pat in patterns:
                        m = re.search(pat, clean_txt, re.IGNORECASE)
                        if m:
                            try:
                                val = float(m.group(1).replace(",", ""))
                                extracted_metrics[metric_key] = round(val, 2)
                                page_references.append({"metric": metric_key, "page": idx + 1, "matched_snippet": clean_txt[max(0, m.start() - 25):min(len(clean_txt), m.end() + 25)]})
                                break
                            except ValueError:
                                continue

        full_text = "\n".join(f"[Page {p['page']}] {p['text']}" for p in page_texts)
        return {
            "valid": len(page_texts) > 0,
            "page_count": len(reader.pages),
            "extracted_metrics": extracted_metrics,
            "page_references": page_references,
            "extracted_text": full_text[:18000],
            "error": None if page_texts else "PDF contains no extractable text (possibly scanned image without OCR).",
        }


class EarningsIntelligenceEngine:
    """Computes QoQ/YoY/Annual financial comparisons and produces 10-section Earnings Reports."""

    @classmethod
    def _quarter_label(cls, dt_obj: Any) -> str:
        try:
            ts = datetime.fromisoformat(str(dt_obj)[:10])
            # Indian FY: Apr-Jun = Q1, Jul-Sep = Q2, Oct-Dec = Q3, Jan-Mar = Q4
            m, y = ts.month, ts.year
            if 4 <= m <= 6:
                return f"Q1FY{str(y + 1)[-2:]}"
            elif 7 <= m <= 9:
                return f"Q2FY{str(y + 1)[-2:]}"
            elif 10 <= m <= 12:
                return f"Q3FY{str(y + 1)[-2:]}"
            else:
                return f"Q4FY{str(y)[-2:]}"
        except Exception:
            return str(dt_obj)[:10]

    @classmethod
    def _fetch_statement_series(cls, symbol: str) -> Dict[str, Any]:
        """Fetches real quarterly & annual income statements via yfinance (normalized to INR Crores)."""
        clean_sym = symbol.replace(".NS", "").replace(".BO", "").upper().strip()
        yf_sym = f"{clean_sym}.NS"
        quarters: List[Dict[str, Any]] = []
        annuals: List[Dict[str, Any]] = []
        balance_sheet_snap: Dict[str, Optional[float]] = {"total_debt_cr": None, "total_assets_cr": None, "total_liabilities_cr": None}
        cashflow_snap: Dict[str, Optional[float]] = {"operating_cash_flow_cr": None, "free_cash_flow_cr": None}

        try:
            t = yf.Ticker(yf_sym)
            q_inc = getattr(t, "quarterly_income_stmt", None)
            if q_inc is not None and not q_inc.empty:
                for col in list(q_inc.columns)[:12]:
                    def _val(row_names: List[str]) -> Optional[float]:
                        for rn in row_names:
                            if rn in q_inc.index:
                                v = q_inc.loc[rn, col]
                                if v is not None and not (isinstance(v, float) and math.isnan(v)):
                                    return round(float(v) / 1e7, 2)  # INR Crores
                        return None

                    def _raw_val(row_names: List[str]) -> Optional[float]:
                        for rn in row_names:
                            if rn in q_inc.index:
                                v = q_inc.loc[rn, col]
                                if v is not None and not (isinstance(v, float) and math.isnan(v)):
                                    return round(float(v), 2)
                        return None

                    rev = _val(["Total Revenue", "Operating Revenue"])
                    ebitda = _val(["EBITDA", "Normalized EBITDA", "Operating Income"])
                    op_inc = _val(["Operating Income", "EBIT"])
                    pat = _val(["Net Income", "Net Income Common Stockholders"])
                    exp = _val(["Total Expenses", "Operating Expense"])
                    eps = _raw_val(["Diluted EPS", "Basic EPS"])

                    if rev is not None or pat is not None:
                        quarters.append({
                            "date": str(col)[:10],
                            "period": cls._quarter_label(col),
                            "revenue_cr": rev,
                            "expenses_cr": exp,
                            "operating_profit_cr": op_inc,
                            "ebitda_cr": ebitda,
                            "pat_cr": pat,
                            "eps": eps,
                        })

            a_inc = getattr(t, "income_stmt", None)
            if a_inc is not None and not a_inc.empty:
                for col in list(a_inc.columns)[:4]:
                    def _aval(row_names: List[str]) -> Optional[float]:
                        for rn in row_names:
                            if rn in a_inc.index:
                                v = a_inc.loc[rn, col]
                                if v is not None and not (isinstance(v, float) and math.isnan(v)):
                                    return round(float(v) / 1e7, 2)
                        return None
                    rev = _aval(["Total Revenue", "Operating Revenue"])
                    pat = _aval(["Net Income"])
                    ebitda = _aval(["EBITDA", "Operating Income"])
                    if rev is not None or pat is not None:
                        annuals.append({
                            "date": str(col)[:10],
                            "period": f"FY{str(col)[:4]}",
                            "revenue_cr": rev,
                            "ebitda_cr": ebitda,
                            "pat_cr": pat,
                        })

            bs = getattr(t, "balance_sheet", None)
            if bs is not None and not bs.empty:
                col0 = bs.columns[0]
                for key, names in [
                    ("total_debt_cr", ["Total Debt", "Long Term Debt"]),
                    ("total_assets_cr", ["Total Assets"]),
                    ("total_liabilities_cr", ["Total Liabilities Net Minority Interest", "Total Liab"]),
                ]:
                    for rn in names:
                        if rn in bs.index:
                            v = bs.loc[rn, col0]
                            if v is not None and not (isinstance(v, float) and math.isnan(v)):
                                balance_sheet_snap[key] = round(float(v) / 1e7, 2)
                                break

            cf = getattr(t, "cashflow", None)
            if cf is not None and not cf.empty:
                col0 = cf.columns[0]
                for key, names in [
                    ("operating_cash_flow_cr", ["Operating Cash Flow", "Cash Flow From Continuing Operating Activities"]),
                    ("free_cash_flow_cr", ["Free Cash Flow"]),
                ]:
                    for rn in names:
                        if rn in cf.index:
                            v = cf.loc[rn, col0]
                            if v is not None and not (isinstance(v, float) and math.isnan(v)):
                                cashflow_snap[key] = round(float(v) / 1e7, 2)
                                break
        except Exception:
            pass

        return {
            "quarters": quarters,
            "annuals": annuals,
            "balance_sheet": balance_sheet_snap,
            "cashflow": cashflow_snap,
            "source_url": f"https://finance.yahoo.com/quote/{yf_sym}/financials",
        }

    @classmethod
    def analyze_earnings(
        cls,
        symbol: str,
        statement_type: str = "CONSOLIDATED",
        audience_mode: str = "simple",
        quarters_override: Optional[List[Dict[str, Any]]] = None,
        annuals_override: Optional[List[Dict[str, Any]]] = None,
        extracted_pdf_data: Optional[Dict[str, Any]] = None,
        management_notes: Optional[str] = None,
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        clean_sym = symbol.replace(".NS", "").replace(".BO", "").upper().strip()
        stmt_type = "STANDALONE" if statement_type.upper() == "STANDALONE" else "CONSOLIDATED"
        aud_norm = "advanced" if audience_mode.lower() == "advanced" else "simple"

        fund_data = provider_mgr.yahoo.get_company_fundamentals(clean_sym) if quarters_override is None else {"company_name": clean_sym, "sector": "Diversified"}
        company_name = fund_data.get("company_name") or clean_sym
        comp_rec = ensure_company_record(clean_sym, company_name=company_name, sector=fund_data.get("sector"))

        if quarters_override is not None:
            stmt_bundle = {
                "quarters": quarters_override,
                "annuals": annuals_override or [],
                "balance_sheet": {"total_debt_cr": None, "total_assets_cr": None, "total_liabilities_cr": None},
                "cashflow": {
                    "operating_cash_flow_cr": fund_data.get("operating_cash_flow_cr"),
                    "free_cash_flow_cr": fund_data.get("free_cash_flow_cr"),
                },
                "source_url": f"https://www.nseindia.com/get-quotes/equity?symbol={clean_sym}",
            }
        else:
            stmt_bundle = cls._fetch_statement_series(clean_sym)

        quarters = sorted(stmt_bundle["quarters"], key=lambda x: str(x.get("date", "")), reverse=True)
        annuals = sorted(stmt_bundle["annuals"], key=lambda x: str(x.get("date", "")), reverse=True)

        # Merge verified PDF extracted values if supplied
        if extracted_pdf_data and extracted_pdf_data.get("valid") and extracted_pdf_data.get("extracted_metrics"):
            pm = extracted_pdf_data["extracted_metrics"]
            if not quarters:
                quarters = [{
                    "date": datetime.now().strftime("%Y-%m-%d"),
                    "period": cls._quarter_label(datetime.now()),
                    "revenue_cr": pm.get("revenue_cr"),
                    "ebitda_cr": pm.get("ebitda_cr"),
                    "pat_cr": pm.get("pat_cr"),
                    "eps": pm.get("eps"),
                }]
            else:
                for k in ("revenue_cr", "ebitda_cr", "pat_cr", "eps"):
                    if quarters[0].get(k) is None and pm.get(k) is not None:
                        quarters[0][k] = pm[k]

        latest_q = quarters[0] if quarters else {}
        prev_q = quarters[1] if len(quarters) >= 2 else {}
        # Same quarter last year = ~4 quarters back (match period prefix if possible)
        yoy_q = {}
        if latest_q and len(quarters) >= 4:
            q_prefix = str(latest_q.get("period", ""))[:2]
            yoy_q = next((q for q in quarters[3:] if str(q.get("period", "")).startswith(q_prefix)), quarters[4] if len(quarters) >= 5 else quarters[3])

        latest_period = latest_q.get("period") or "UNAVAILABLE"
        if not force_refresh and quarters_override is None and not extracted_pdf_data:
            existing = get_earnings_reports(symbol=clean_sym, statement_type=stmt_type, limit=1)
            if existing and existing[0]["financial_period"] == latest_period and existing[0]["ai_analysis"].get("audience_mode") == aud_norm:
                cached_rep = existing[0]
                return {
                    "symbol": clean_sym,
                    "company_id": comp_rec["company_id"],
                    "company_name": company_name,
                    "statement_type": stmt_type,
                    "financial_period": cached_rep["financial_period"],
                    "publication_timestamp": cached_rep["publication_timestamp"],
                    "classification": cached_rep["classification"],
                    "validation_status": cached_rep["validation_status"],
                    "metrics": cached_rep["metrics"],
                    "sections": cached_rep["ai_analysis"].get("sections", {}),
                    "ai_status": cached_rep["ai_analysis"].get("ai_status", {}),
                    "historical_quarters": quarters[:12],
                    "source_references": cached_rep["source_references"],
                }

        # Validate reporting period format
        valid_period = bool(latest_q and latest_period != "UNAVAILABLE")

        # Layer 2 Verified Calculations (QoQ, YoY, Annual YoY)
        rev_qoq = _pct_change(latest_q.get("revenue_cr"), prev_q.get("revenue_cr"))
        rev_yoy = _pct_change(latest_q.get("revenue_cr"), yoy_q.get("revenue_cr"))
        ebitda_qoq = _pct_change(latest_q.get("ebitda_cr"), prev_q.get("ebitda_cr"))
        ebitda_yoy = _pct_change(latest_q.get("ebitda_cr"), yoy_q.get("ebitda_cr"))
        pat_qoq = _pct_change(latest_q.get("pat_cr"), prev_q.get("pat_cr"))
        pat_yoy = _pct_change(latest_q.get("pat_cr"), yoy_q.get("pat_cr"))
        eps_qoq = _pct_change(latest_q.get("eps"), prev_q.get("eps"))
        eps_yoy = _pct_change(latest_q.get("eps"), yoy_q.get("eps"))

        ebitda_margin = _margin(latest_q.get("ebitda_cr"), latest_q.get("revenue_cr"))
        prev_ebitda_margin = _margin(yoy_q.get("ebitda_cr"), yoy_q.get("revenue_cr"))
        pat_margin = _margin(latest_q.get("pat_cr"), latest_q.get("revenue_cr"))
        prev_pat_margin = _margin(yoy_q.get("pat_cr"), yoy_q.get("revenue_cr"))

        ann_curr = annuals[0] if annuals else {}
        ann_prev = annuals[1] if len(annuals) >= 2 else {}
        ann_rev_yoy = _pct_change(ann_curr.get("revenue_cr"), ann_prev.get("revenue_cr"))
        ann_pat_yoy = _pct_change(ann_curr.get("pat_cr"), ann_prev.get("pat_cr"))

        metrics = {
            "latest_quarter": latest_q,
            "previous_quarter": prev_q,
            "same_quarter_last_year": yoy_q,
            "comparisons": {
                "revenue_qoq_pct": rev_qoq,
                "revenue_yoy_pct": rev_yoy,
                "ebitda_qoq_pct": ebitda_qoq,
                "ebitda_yoy_pct": ebitda_yoy,
                "pat_qoq_pct": pat_qoq,
                "pat_yoy_pct": pat_yoy,
                "eps_qoq_pct": eps_qoq,
                "eps_yoy_pct": eps_yoy,
                "ebitda_margin_pct": ebitda_margin,
                "yoy_ebitda_margin_pct": prev_ebitda_margin,
                "pat_margin_pct": pat_margin,
                "yoy_pat_margin_pct": prev_pat_margin,
                "annual_revenue_yoy_pct": ann_rev_yoy,
                "annual_pat_yoy_pct": ann_pat_yoy,
            },
            "balance_sheet": stmt_bundle["balance_sheet"],
            "cashflow": stmt_bundle["cashflow"],
        }

        # Deterministic neutral classification baseline
        if not valid_period or (latest_q.get("revenue_cr") is None and latest_q.get("pat_cr") is None):
            det_class = "Insufficient evidence"
        elif (rev_yoy or 0) > 10 and (pat_yoy or 0) > 12:
            det_class = "Strong improvement"
        elif (rev_yoy or 0) > 3 and (pat_yoy or 0) > 3:
            det_class = "Moderate improvement"
        elif (rev_yoy is not None and rev_yoy < -5) and (pat_yoy is not None and pat_yoy < -5):
            det_class = "Deteriorating performance"
        else:
            det_class = "Mixed performance"

        source_refs = [
            {
                "source_id": "EARNINGS_FILING_FEED",
                "source_name": "Exchange / Financial Statement Feed",
                "document_title": f"{company_name} ({clean_sym}) {stmt_type} Financial Statements - {latest_period}",
                "publication_date": str(latest_q.get("date", IndianMarketCalendar.now_ist().strftime("%Y-%m-%d"))),
                "reporting_period": latest_period,
                "url": stmt_bundle["source_url"],
                "page_references": extracted_pdf_data.get("page_references", []) if extracted_pdf_data else [],
            }
        ]

        # Save research document if extracted text available
        doc_id = None
        clean_mgmt = sanitize_untrusted_text(management_notes or "", 2500)
        if extracted_pdf_data and extracted_pdf_data.get("extracted_text"):
            doc_id = save_research_document({
                "company_id": comp_rec["company_id"],
                "nse_symbol": clean_sym,
                "document_type": "QUARTERLY_RESULT_PDF",
                "document_title": f"{company_name} {latest_period} Results Filing",
                "source_url": stmt_bundle["source_url"],
                "publication_date": str(latest_q.get("date", datetime.now().strftime("%Y-%m-%d"))),
                "extracted_text": extracted_pdf_data["extracted_text"],
                "page_references": extracted_pdf_data.get("page_references", []),
            })
        elif valid_period:
            summary_doc_text = (
                f"{company_name} ({clean_sym}) {stmt_type} financial period {latest_period}: "
                f"Revenue ₹{latest_q.get('revenue_cr')} Cr (YoY {rev_yoy}%, QoQ {rev_qoq}%), "
                f"EBITDA ₹{latest_q.get('ebitda_cr')} Cr (Margin {ebitda_margin}%), "
                f"PAT ₹{latest_q.get('pat_cr')} Cr (YoY {pat_yoy}%, QoQ {pat_qoq}%), EPS ₹{latest_q.get('eps')}. "
                f"Operating Cash Flow ₹{stmt_bundle['cashflow'].get('operating_cash_flow_cr')} Cr. {clean_mgmt}"
            )
            doc_id = save_research_document({
                "company_id": comp_rec["company_id"],
                "nse_symbol": clean_sym,
                "document_type": "EARNINGS_STATEMENT",
                "document_title": f"{company_name} {latest_period} Statement Metrics",
                "source_url": stmt_bundle["source_url"],
                "publication_date": str(latest_q.get("date", datetime.now().strftime("%Y-%m-%d"))),
                "extracted_text": summary_doc_text,
                "page_references": [],
            })

        compact_payload = {
            "symbol": clean_sym,
            "company_name": company_name,
            "statement_type": stmt_type,
            "financial_period": latest_period,
            "metrics": metrics,
            "management_notes": clean_mgmt,
            "deterministic_classification": det_class,
        }

        save_data_snapshot(
            entity_id=comp_rec["company_id"],
            source_id="EARNINGS_STATEMENT_PARSER",
            reporting_date=str(latest_q.get("date", datetime.now().strftime("%Y-%m-%d"))),
            source_status="VERIFIED" if valid_period else "INCOMPLETE",
            payload=compact_payload,
        )

        # Layer 3: Groq Interpretation
        messages = build_earnings_messages(compact_payload, mode=aud_norm)
        ai_res = groq_client.generate_structured_insight(
            task_type=f"EARNINGS_{clean_sym}_{latest_period}_{stmt_type}_{aud_norm}",
            prompt_version=PROMPT_VERSIONS["EARNINGS_INTELLIGENCE"],
            messages=messages,
            evidence=compact_payload,
            max_tokens=1100,
            use_cache=not force_refresh,
        )
        ai_content = ai_res.get("content") or {}
        ai_available = bool(ai_res.get("ai_available") and ai_content)

        final_class = ai_content.get("classification") if (ai_available and ai_content.get("classification") in VALID_CLASSIFICATIONS) else det_class

        # 10 Required Sections (Part 6E)
        sections = {
            "section_1_results_in_one_minute": ai_content.get("results_in_one_minute") if ai_available else (
                f"{company_name} reported {stmt_type.lower()} revenue of ₹{latest_q.get('revenue_cr', 'N/A')} Cr "
                f"and PAT of ₹{latest_q.get('pat_cr', 'N/A')} Cr for {latest_period} ({final_class})."
                if valid_period
                else "Insufficient verified financial statement entries to summarize quarterly results."
            ),
            "section_2_revenue_and_profit_comparison": {
                "latest_period": latest_period,
                "previous_period": prev_q.get("period", "N/A"),
                "yoy_period": yoy_q.get("period", "N/A"),
                "comparisons": metrics["comparisons"],
            },
            "section_3_operating_performance": {
                "ebitda_cr": latest_q.get("ebitda_cr"),
                "ebitda_margin_pct": ebitda_margin,
                "yoy_ebitda_margin_pct": prev_ebitda_margin,
                "pat_margin_pct": pat_margin,
                "narrative": ai_content.get("margin_and_cashflow_quality") if ai_available else (
                    f"Operating EBITDA margin stands at {ebitda_margin if ebitda_margin is not None else 'N/A'}% "
                    f"and net profit margin at {pat_margin if pat_margin is not None else 'N/A'}%."
                ),
            },
            "section_4_segment_performance": ai_content.get("segment_performance_note") if ai_available else "Segment breakdown requires full company investor presentation or exchange PDF filing.",
            "section_5_cash_flow_and_balance_sheet": {
                "operating_cash_flow_cr": stmt_bundle["cashflow"].get("operating_cash_flow_cr"),
                "free_cash_flow_cr": stmt_bundle["cashflow"].get("free_cash_flow_cr"),
                "total_debt_cr": stmt_bundle["balance_sheet"].get("total_debt_cr"),
                "total_assets_cr": stmt_bundle["balance_sheet"].get("total_assets_cr"),
            },
            "section_6_management_commentary": ai_content.get("management_commentary_summary") if ai_available else (clean_mgmt or "No management commentary transcript supplied for this period."),
            "section_7_positive_developments": ai_content.get("what_improved") if ai_available else (
                [f"YoY Revenue grew {rev_yoy:+.2f}%."] if (rev_yoy is not None and rev_yoy > 0) else []
            ),
            "section_8_negative_developments": ai_content.get("what_deteriorated") if ai_available else (
                [f"YoY PAT declined {pat_yoy:+.2f}%."] if (pat_yoy is not None and pat_yoy < 0) else []
            ),
            "section_9_key_risks_and_questions": ai_content.get("key_risks_and_questions") if ai_available else [
                "Verify operating cash conversion relative to reported net profit in full notes to accounts."
            ],
            "section_10_ai_analyst_conclusion": ai_content.get("analyst_conclusion") if ai_available else (
                "AI explanation temporarily unavailable. Verified financial data is still accessible above."
            ),
        }

        val_status = "VERIFIED" if valid_period else "INCOMPLETE"
        if not ai_available and valid_period:
            val_status = "PARTIALLY_VERIFIED"

        result_payload = sanitize_json({
            "symbol": clean_sym,
            "company_id": comp_rec["company_id"],
            "company_name": company_name,
            "statement_type": stmt_type,
            "audience_mode": aud_norm,
            "financial_period": latest_period,
            "publication_timestamp": str(latest_q.get("date", datetime.now().isoformat())),
            "document_id": doc_id,
            "classification": final_class,
            "validation_status": val_status,
            "metrics": metrics,
            "sections": sections,
            "historical_quarters": quarters[:12],
            "historical_annuals": annuals[:4],
            "source_references": source_refs,
            "ai_status": {
                "ai_available": ai_available,
                "provider": ai_res.get("provider"),
                "model_id": ai_res.get("model_id"),
                "prompt_version": ai_res.get("prompt_version"),
                "validation_status": ai_res.get("validation_status"),
                "unavailable_message": None if ai_available else ai_res.get("unavailable_message"),
            },
            "generated_at": datetime.now().isoformat(),
        })

        if valid_period:
            save_earnings_report({
                "company_id": comp_rec["company_id"],
                "symbol": clean_sym,
                "financial_period": latest_period,
                "statement_type": stmt_type,
                "publication_timestamp": result_payload["publication_timestamp"],
                "document_id": doc_id,
                "metrics": metrics,
                "ai_analysis": {
                    "audience_mode": aud_norm,
                    "sections": sections,
                    "ai_status": result_payload["ai_status"],
                },
                "source_references": source_refs,
                "validation_status": val_status,
                "classification": final_class,
            })

        return result_payload

    @classmethod
    def get_dashboard(cls) -> Dict[str, Any]:
        """Returns Earnings Intelligence Dashboard: stored reports, detected announcements, calendar."""
        stored = get_earnings_reports(limit=25)
        news_items = provider_mgr.get_news(limit=25)
        result_announcements = []
        for art in news_items:
            txt = f"{art.title} {art.summary}".lower()
            if any(k in txt for k in ("quarter", "q1", "q2", "q3", "q4", "result", "earnings", "profit", "revenue")):
                result_announcements.append({
                    "title": sanitize_untrusted_text(art.title, 180),
                    "source": art.source,
                    "published_at": str(art.published_at)[:16],
                    "symbols": art.relevant_symbols,
                    "url": art.url,
                    "sentiment": art.sentiment,
                })

        positive_obs = [r for r in stored if r.get("classification") in ("Strong improvement", "Moderate improvement")]
        negative_obs = [r for r in stored if r.get("classification") == "Deteriorating performance"]

        # Sector overview of stored reports
        sector_summary: Dict[str, int] = {}
        for r in stored:
            cls_label = r.get("classification", "Mixed performance")
            sector_summary[cls_label] = sector_summary.get(cls_label, 0) + 1

        return sanitize_json({
            "latest_announced_results": stored[:10],
            "detected_earnings_filings": result_announcements[:10],
            "positive_observations_count": len(positive_obs),
            "negative_observations_count": len(negative_obs),
            "classification_breakdown": sector_summary,
            "tracked_universe": ["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK", "SBIN", "BHARTIARTL", "LT", "ITC", "MARUTI"],
            "generated_at": datetime.now().isoformat(),
        })
