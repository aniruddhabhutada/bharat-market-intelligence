"""
FastAPI routes for Bharat Market Intelligence v2.0 — Four Connected AI Research Engines & Groq AI Health.
"""

from fastapi import APIRouter, HTTPException, Query, UploadFile, File, Form
from pydantic import BaseModel, Field
from typing import Any, Dict, List, Optional

from ..core.config import settings, startup_validation_report
from ..ai.groq_client import groq_client
from ..engines.market_story import MarketStoryEngine
from ..engines.stock_dna import StockDNAEngine
from ..engines.earnings_intelligence import EarningsIntelligenceEngine, EarningsDocumentParser
from ..engines.research_copilot import AIResearchCopilot
from ..db.sqlite_db import get_earnings_reports

router = APIRouter(prefix="/api/ai", tags=["AI Intelligence Engines v2.0"])


class CopilotAskPayload(BaseModel):
    question: str = Field(..., min_length=2, max_length=600)
    symbol: Optional[str] = None
    conversation_id: Optional[str] = None
    audience_mode: str = "simple"
    force_refresh: bool = False


class AIConfigPayload(BaseModel):
    groq_model: Optional[str] = None
    default_ai_provider: Optional[str] = None


class MethodologyUpdatePayload(BaseModel):
    dimensions: Dict[str, Dict[str, float]]


# ----------------------------------------------------------------------
# 0. GROQ AI HEALTH, MODELS & CONFIGURATION (NEVER EXPOSES API KEYS)
# ----------------------------------------------------------------------
@router.get("/health")
def get_ai_health(probe: bool = Query(default=False)):
    return {
        "groq": groq_client.health_check(probe_remote=probe),
        "startup_validation": startup_validation_report,
    }


@router.get("/models")
def get_ai_models(refresh: bool = Query(default=False)):
    return groq_client.list_available_models(force_refresh=refresh)


@router.post("/config")
def update_ai_config(payload: AIConfigPayload):
    if payload.groq_model and payload.groq_model.strip():
        settings.GROQ_MODEL = payload.groq_model.strip()
    if payload.default_ai_provider and payload.default_ai_provider in ("groq", "rule_based", "gemini", "ollama"):
        settings.DEFAULT_AI_PROVIDER = payload.default_ai_provider
    return {
        "status": "UPDATED",
        "selected_model": settings.GROQ_MODEL,
        "default_ai_provider": settings.DEFAULT_AI_PROVIDER,
    }


# ----------------------------------------------------------------------
# 1. MARKET STORY ENGINE (/market-story)
# ----------------------------------------------------------------------
@router.get("/market-story")
def get_market_story(
    mode: str = Query(default="EOD", description="PRE_MARKET, INTRADAY, EOD"),
    audience: str = Query(default="simple", description="simple, advanced"),
    date: Optional[str] = Query(default=None, description="YYYY-MM-DD"),
    refresh: bool = Query(default=False),
):
    return MarketStoryEngine.generate_story(
        story_mode=mode,
        audience_mode=audience,
        trading_date=date,
        force_refresh=refresh,
    )


@router.get("/market-story/history")
def get_market_story_history(limit: int = Query(default=30, le=90)):
    return MarketStoryEngine.get_history(limit=limit)


@router.get("/market-story/compare")
def get_market_story_comparisons():
    return MarketStoryEngine.get_period_comparisons()


# ----------------------------------------------------------------------
# 2. STOCK DNA ENGINE
# ----------------------------------------------------------------------
@router.get("/stock-dna/methodology")
def get_dna_methodology():
    return StockDNAEngine.get_methodology()


@router.post("/stock-dna/methodology")
def update_dna_methodology(payload: MethodologyUpdatePayload):
    try:
        return StockDNAEngine.update_methodology(payload.dimensions)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/stock-dna/compare")
def compare_stock_dna(
    symbols: str = Query(..., description="Comma-separated NSE symbols, up to 5 (e.g. RELIANCE,TCS,HDFCBANK)"),
    audience: str = Query(default="simple"),
):
    sym_list = [s.strip() for s in symbols.split(",") if s.strip()]
    res = StockDNAEngine.compare_stocks(sym_list, audience_mode=audience)
    if "error" in res:
        raise HTTPException(status_code=400, detail=res["error"])
    return res


@router.get("/stock-dna/{symbol}")
def get_stock_dna(
    symbol: str,
    audience: str = Query(default="simple"),
    include_ai: bool = Query(default=True),
    refresh: bool = Query(default=False),
):
    res = StockDNAEngine.compute_stock_dna(
        symbol=symbol,
        audience_mode=audience,
        include_ai=include_ai,
        force_refresh=refresh,
    )
    if "error" in res:
        raise HTTPException(status_code=404, detail=res["error"])
    return res


# ----------------------------------------------------------------------
# 3. EARNINGS INTELLIGENCE ENGINE (/earnings-intelligence)
# ----------------------------------------------------------------------
@router.get("/earnings/dashboard")
def get_earnings_dashboard():
    return EarningsIntelligenceEngine.get_dashboard()


@router.get("/earnings/history")
def get_stored_earnings_history(
    symbol: Optional[str] = Query(default=None),
    statement_type: Optional[str] = Query(default=None),
    limit: int = Query(default=20, le=60),
):
    return get_earnings_reports(symbol=symbol, statement_type=statement_type, limit=limit)


@router.get("/earnings/{symbol}")
def get_company_earnings_analysis(
    symbol: str,
    statement_type: str = Query(default="CONSOLIDATED", description="CONSOLIDATED or STANDALONE"),
    audience: str = Query(default="simple"),
    refresh: bool = Query(default=False),
):
    return EarningsIntelligenceEngine.analyze_earnings(
        symbol=symbol,
        statement_type=statement_type,
        audience_mode=audience,
        force_refresh=refresh,
    )


@router.post("/earnings/{symbol}/parse-pdf")
async def parse_earnings_pdf(
    symbol: str,
    file: UploadFile = File(...),
    statement_type: str = Form("CONSOLIDATED"),
    audience: str = Form("simple"),
    management_notes: str = Form(""),
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only valid .pdf filing documents are accepted.")
    raw_bytes = await file.read()
    if len(raw_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="PDF file size exceeds 10MB security limit.")

    parsed_pdf = EarningsDocumentParser.extract_from_pdf_bytes(raw_bytes)
    if not parsed_pdf.get("valid"):
        raise HTTPException(status_code=422, detail=parsed_pdf.get("error", "Unable to extract text from PDF."))

    report = EarningsIntelligenceEngine.analyze_earnings(
        symbol=symbol,
        statement_type=statement_type,
        audience_mode=audience,
        extracted_pdf_data=parsed_pdf,
        management_notes=management_notes,
        force_refresh=True,
    )
    return {
        "pdf_extraction": {
            "page_count": parsed_pdf.get("page_count"),
            "extracted_metrics": parsed_pdf.get("extracted_metrics"),
            "page_references": parsed_pdf.get("page_references"),
        },
        "earnings_report": report,
    }


# ----------------------------------------------------------------------
# 4. AI RESEARCH COPILOT (/research-copilot)
# ----------------------------------------------------------------------
@router.post("/copilot/ask")
def ask_research_copilot(payload: CopilotAskPayload):
    res = AIResearchCopilot.ask(
        question=payload.question,
        symbol=payload.symbol,
        conversation_id=payload.conversation_id,
        audience_mode=payload.audience_mode,
        force_refresh=payload.force_refresh,
    )
    if "error" in res:
        raise HTTPException(status_code=400, detail=res["error"])
    return res


@router.get("/copilot/history")
def list_copilot_history(symbol: Optional[str] = Query(default=None), limit: int = Query(default=30, le=100)):
    return AIResearchCopilot.list_history(symbol=symbol, limit=limit)


@router.get("/copilot/thread/{conversation_id}")
def get_copilot_thread(conversation_id: str):
    return AIResearchCopilot.get_conversation_thread(conversation_id)


@router.delete("/copilot/history/{conversation_id}")
def delete_copilot_thread(conversation_id: str):
    deleted = AIResearchCopilot.delete_history_item(conversation_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation ID not found.")
    return {"status": "DELETED", "conversation_id": conversation_id}


@router.delete("/copilot/history")
def clear_copilot_history():
    AIResearchCopilot.clear_history()
    return {"status": "CLEARED"}
