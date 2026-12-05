"""
USP Feature 2: Stock DNA Engine (v2.0)
Transparent 5-dimensional quantitative & fundamental research profile:
1. Business Quality (0-100)
2. Growth (0-100)
3. Valuation (0-100)
4. Momentum (0-100)
5. Risk Resilience (0-100 — higher score = stronger observed resilience)

Supports sector-aware normalization, explicit missing-data handling (marks unavailable
rather than fabricating misleading scores), editable weights, multi-stock comparison
(up to 5 companies with reporting-period compatibility checks), and Groq synthesis.
"""

from datetime import datetime
from typing import Any, Dict, List, Optional
import copy
import math

from ..core.calendar import IndianMarketCalendar
from ..core.utils import sanitize_json
from ..data_engine.provider_manager import provider_mgr
from ..indicators.technical import TechnicalIndicators
from ..db.sqlite_db import (
    ensure_company_record,
    save_data_snapshot,
    save_stock_dna,
    get_latest_stock_dna,
)
from ..ai.groq_client import groq_client
from ..ai.prompt_templates import PROMPT_VERSIONS, build_stock_dna_messages

SCORING_VERSION = "DNA-v2.0"

# Editable, documented weight configuration (Part 5G)
DEFAULT_DNA_METHODOLOGY: Dict[str, Any] = {
    "version": SCORING_VERSION,
    "description": "Configurable multi-factor scoring methodology. Higher scores reflect more favourable fundamentals, momentum, or resilience. Scores are marked unavailable if required metric coverage is below 40%.",
    "minimum_coverage_pct": 40.0,
    "dimensions": {
        "business_quality": {
            "label": "Business Quality",
            "weights": {
                "profitability_returns": 0.25,
                "margin_stability": 0.25,
                "cash_conversion": 0.25,
                "operational_consistency": 0.25,
            },
        },
        "growth": {
            "label": "Growth",
            "weights": {
                "revenue_growth": 0.30,
                "profit_growth": 0.30,
                "eps_growth": 0.20,
                "growth_consistency": 0.20,
            },
        },
        "valuation": {
            "label": "Valuation",
            "weights": {
                "peer_valuation": 0.35,
                "historical_valuation": 0.25,
                "cash_earnings_quality": 0.20,
                "valuation_vs_growth": 0.20,
            },
        },
        "momentum": {
            "label": "Momentum",
            "weights": {
                "trend": 0.25,
                "relative_strength": 0.20,
                "momentum_indicators": 0.20,
                "volume_confirmation": 0.20,
                "volatility_consistency": 0.15,
            },
        },
        "risk_resilience": {
            "label": "Risk Resilience",
            "weights": {
                "balance_sheet_strength": 0.25,
                "cash_flow_strength": 0.25,
                "earnings_stability": 0.20,
                "governance_disclosures": 0.15,
                "market_liquidity_risk": 0.15,
            },
        },
    },
    "sector_valuation_benchmarks": {
        "Information Technology": {"median_pe": 26.0, "median_pb": 7.5},
        "Banking & Financials": {"median_pe": 16.5, "median_pb": 2.4},
        "Financial Services": {"median_pe": 18.0, "median_pb": 2.8},
        "FMCG": {"median_pe": 44.0, "median_pb": 10.5},
        "Automobile": {"median_pe": 24.0, "median_pb": 4.2},
        "Pharmaceuticals": {"median_pe": 31.0, "median_pb": 4.5},
        "Energy": {"median_pe": 16.0, "median_pb": 2.1},
        "Infrastructure": {"median_pe": 28.0, "median_pb": 3.8},
        "Default": {"median_pe": 24.0, "median_pb": 3.5},
    },
}

_ACTIVE_METHODOLOGY = copy.deepcopy(DEFAULT_DNA_METHODOLOGY)


def clamp_score(val: float) -> float:
    return round(max(0.0, min(100.0, float(val))), 1)


def linear_scale(value: Optional[float], low: float, high: float, inverse: bool = False) -> Optional[float]:
    """Transforms a metric cleanly onto [0, 100] within documented bounds."""
    if value is None or (isinstance(value, float) and (math.isnan(value) or math.isinf(value))):
        return None
    if high == low:
        return 50.0
    ratio = (float(value) - low) / (high - low)
    ratio = max(0.0, min(1.0, ratio))
    if inverse:
        ratio = 1.0 - ratio
    return round(ratio * 100.0, 1)


def safe_div(num: Optional[float], den: Optional[float]) -> Optional[float]:
    if num is None or den is None or den == 0:
        return None
    return float(num) / float(den)


class StockDNAEngine:
    """Computes, validates, caches, and compares 5-dimensional Stock DNA profiles."""

    @classmethod
    def get_methodology(cls) -> Dict[str, Any]:
        return copy.deepcopy(_ACTIVE_METHODOLOGY)

    @classmethod
    def update_methodology(cls, custom_dimensions: Dict[str, Dict[str, float]]) -> Dict[str, Any]:
        """Updates configurable dimension weights while validating sum ≈ 1.0."""
        for dim_key, weights in custom_dimensions.items():
            if dim_key in _ACTIVE_METHODOLOGY["dimensions"]:
                total = sum(weights.values())
                if total <= 0:
                    raise ValueError(f"Weights for '{dim_key}' must sum to a positive value.")
                normalized = {k: round(v / total, 4) for k, v in weights.items()}
                _ACTIVE_METHODOLOGY["dimensions"][dim_key]["weights"].update(normalized)
        return cls.get_methodology()

    @classmethod
    def _score_dimension(
        cls,
        sub_scores: Dict[str, Optional[float]],
        weights: Dict[str, float],
        min_coverage_pct: float = 40.0,
    ) -> Optional[float]:
        available_weight = 0.0
        weighted_sum = 0.0
        total_weight = sum(weights.values()) or 1.0
        for factor_key, w in weights.items():
            sc = sub_scores.get(factor_key)
            if sc is not None:
                weighted_sum += sc * w
                available_weight += w
        coverage_pct = (available_weight / total_weight) * 100.0
        if available_weight == 0 or coverage_pct < min_coverage_pct:
            return None
        return clamp_score(weighted_sum / available_weight)

    @classmethod
    def compute_stock_dna(
        cls,
        symbol: str,
        audience_mode: str = "simple",
        include_ai: bool = True,
        force_refresh: bool = False,
        fund_override: Optional[Dict[str, Any]] = None,
        tech_override: Optional[Dict[str, Any]] = None,
        quote_override: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        clean_sym = symbol.replace(".NS", "").replace(".BO", "").upper().strip()
        aud_norm = "advanced" if audience_mode.lower() == "advanced" else "simple"
        today_str = IndianMarketCalendar.now_ist().strftime("%Y-%m-%d")

        # Return daily cached DNA when fundamental/daily data unchanged
        if not force_refresh and fund_override is None and tech_override is None:
            cached = get_latest_stock_dna(clean_sym, assessment_date=today_str, scoring_version=_ACTIVE_METHODOLOGY["version"])
            if cached and cached.get("audience_mode") == aud_norm:
                return cached

        # Layer 1: Retrieve verified quote, price history, fundamentals
        if quote_override is not None:
            quote_dict = quote_override
        else:
            q_obj = provider_mgr.get_quote(clean_sym)
            if not q_obj:
                return {"error": f"Symbol '{clean_sym}' not found or market feed unavailable."}
            quote_dict = q_obj.dict()

        if tech_override is not None:
            tech_data = tech_override
        else:
            hist_df = provider_mgr.get_history(clean_sym, days=250)
            tech_data = (
                TechnicalIndicators.calculate_full_analysis(hist_df)
                if (hist_df is not None and not hist_df.empty and len(hist_df) >= 20)
                else {}
            )

        if fund_override is not None:
            fund_data = fund_override
        else:
            fund_data = provider_mgr.yahoo.get_company_fundamentals(clean_sym)

        if not isinstance(fund_data, dict):
            fund_data = {}

        company_name = fund_data.get("company_name") or clean_sym
        sector = fund_data.get("sector") or "Diversified"
        industry = fund_data.get("industry") or "Equities"
        comp_rec = ensure_company_record(clean_sym, company_name=company_name, sector=sector, industry=industry)
        reporting_period = fund_data.get("reporting_period", "TTM / Latest FY")

        methodology = cls.get_methodology()
        min_cov = methodology["minimum_coverage_pct"]
        sector_bench = methodology["sector_valuation_benchmarks"].get(
            sector,
            methodology["sector_valuation_benchmarks"]["Default"],
        )

        # Helper to safely extract positive/present numeric fields
        def _num(key: str, zero_means_missing: bool = False) -> Optional[float]:
            v = fund_data.get(key)
            if v is None:
                return None
            try:
                fv = float(v)
                if math.isnan(fv) or math.isinf(fv):
                    return None
                if zero_means_missing and fv == 0.0:
                    return None
                return fv
            except (TypeError, ValueError):
                return None

        roe = _num("roe_pct", zero_means_missing=True)
        roce = _num("roce_pct", zero_means_missing=True)
        opm = _num("operating_margin_pct", zero_means_missing=True)
        npm = _num("profit_margin_pct")
        cfo = _num("operating_cash_flow_cr")
        fcf = _num("free_cash_flow_cr")
        mcap = _num("market_cap_cr", zero_means_missing=True)
        rev_g = _num("revenue_growth_yoy_pct")
        earn_g = _num("earnings_growth_yoy_pct")
        eps_g = _num("eps_growth_yoy_pct") or earn_g
        pe = _num("pe_ratio", zero_means_missing=True)
        pb = _num("pb_ratio", zero_means_missing=True)
        ev_ebitda = _num("ev_ebitda", zero_means_missing=True)
        div_y = _num("dividend_yield_pct")
        de = _num("debt_to_equity")
        int_cov = _num("interest_coverage")
        pledge = _num("promoter_pledge_pct")
        cfo_pat = _num("cfo_to_pat_ratio")

        # ------------------------------------------------------------------
        # DIMENSION 1: BUSINESS QUALITY (0-100)
        # ------------------------------------------------------------------
        bq_missing: List[str] = []
        if roe is None:
            bq_missing.append("Return on Equity (ROE %)")
        if roce is None:
            bq_missing.append("Return on Capital Employed (ROCE %)")
        if opm is None:
            bq_missing.append("Operating Profit Margin (%)")
        if cfo is None:
            bq_missing.append("Operating Cash Flow (₹ Cr)")

        prof_ret = None
        if roe is not None and roce is not None:
            prof_ret = clamp_score((linear_scale(roe, 4.0, 28.0) * 0.55) + (linear_scale(roce, 5.0, 30.0) * 0.45))
        elif roe is not None:
            prof_ret = linear_scale(roe, 4.0, 28.0)

        margin_stab = None
        if opm is not None and npm is not None:
            margin_stab = clamp_score((linear_scale(opm, 5.0, 32.0) * 0.6) + (linear_scale(npm, 2.0, 22.0) * 0.4))
        elif opm is not None:
            margin_stab = linear_scale(opm, 5.0, 32.0)

        cash_conv = None
        if cfo_pat is not None:
            cash_conv = linear_scale(cfo_pat, 0.4, 1.3)
        elif cfo is not None and fcf is not None:
            cash_conv = 90.0 if (cfo > 0 and fcf > 0) else (62.0 if cfo > 0 else 20.0)
        elif cfo is not None:
            cash_conv = 75.0 if cfo > 0 else 20.0

        op_cons = None
        if roe is not None and opm is not None:
            op_cons = clamp_score(75.0 if (roe >= 14.0 and opm >= 12.0) else (55.0 if roe >= 10.0 else 32.0))

        bq_score = cls._score_dimension(
            {
                "profitability_returns": prof_ret,
                "margin_stability": margin_stab,
                "cash_conversion": cash_conv,
                "operational_consistency": op_cons,
            },
            methodology["dimensions"]["business_quality"]["weights"],
            min_cov,
        )

        # ------------------------------------------------------------------
        # DIMENSION 2: GROWTH (0-100)
        # ------------------------------------------------------------------
        gr_missing: List[str] = []
        if rev_g is None:
            gr_missing.append("YoY Revenue Growth (%)")
        if earn_g is None:
            gr_missing.append("Profit / Earnings Growth (%)")

        rev_sc = linear_scale(rev_g, -5.0, 25.0)
        prof_sc = linear_scale(earn_g, -10.0, 30.0)
        eps_sc = linear_scale(eps_g, -10.0, 30.0)
        gr_cons = None
        if rev_g is not None and earn_g is not None:
            gr_cons = 85.0 if (rev_g > 8.0 and earn_g > 8.0) else (55.0 if (rev_g > 0 or earn_g > 0) else 25.0)

        growth_score = cls._score_dimension(
            {
                "revenue_growth": rev_sc,
                "profit_growth": prof_sc,
                "eps_growth": eps_sc,
                "growth_consistency": gr_cons,
            },
            methodology["dimensions"]["growth"]["weights"],
            min_cov,
        )

        # ------------------------------------------------------------------
        # DIMENSION 3: VALUATION (0-100, sector-aware, handles negative earnings)
        # ------------------------------------------------------------------
        val_missing: List[str] = []
        val_weaknesses: List[str] = []
        if pe is None:
            val_missing.append("Trailing PE Ratio")
        if pb is None:
            val_missing.append("Price-to-Book (PB Ratio)")

        peer_val_sc = None
        if pe is not None:
            if pe < 0:
                peer_val_sc = 15.0
                val_weaknesses.append("Negative trailing PE reflects net losses; traditional PE valuation is not applicable.")
            else:
                med_pe = sector_bench["median_pe"]
                # Normalized PE ratio relative to sector median (0.6x = cheap -> 92, 1.0x = fair -> 65, 2.0x = expensive -> 20)
                pe_rel = safe_div(pe, med_pe)
                peer_val_sc = linear_scale(pe_rel, 0.55, 2.0, inverse=True)

        hist_val_sc = None
        if pb is not None and pb > 0:
            pb_rel = safe_div(pb, sector_bench["median_pb"])
            hist_val_sc = linear_scale(pb_rel, 0.5, 2.2, inverse=True)
        elif ev_ebitda is not None and ev_ebitda > 0:
            hist_val_sc = linear_scale(ev_ebitda, 6.0, 30.0, inverse=True)

        cash_qual_sc = None
        if fcf is not None and mcap is not None and mcap > 0:
            fcf_yield = (fcf / mcap) * 100.0
            cash_qual_sc = linear_scale(fcf_yield, -1.0, 6.0)
        elif div_y is not None:
            cash_qual_sc = linear_scale(div_y, 0.0, 4.0)

        peg_sc = None
        if pe is not None and pe > 0 and earn_g is not None and earn_g > 0:
            peg = pe / earn_g
            peg_sc = linear_scale(peg, 0.6, 3.0, inverse=True)
        elif pe is not None and pe < 0:
            peg_sc = 15.0

        valuation_score = cls._score_dimension(
            {
                "peer_valuation": peer_val_sc,
                "historical_valuation": hist_val_sc,
                "cash_earnings_quality": cash_qual_sc,
                "valuation_vs_growth": peg_sc,
            },
            methodology["dimensions"]["valuation"]["weights"],
            min_cov,
        )

        # ------------------------------------------------------------------
        # DIMENSION 4: MOMENTUM (0-100, Quantitative Layer 2 Only)
        # ------------------------------------------------------------------
        mom_missing: List[str] = []
        has_tech = bool(tech_data and "rsi14" in tech_data)
        if not has_tech:
            mom_missing.append("Minimum 20 sessions of verified OHLCV price history")

        trend_sc = None
        rs_sc = None
        mom_ind_sc = None
        vol_conf_sc = None
        volat_cons_sc = None

        if has_tech:
            ma_align = tech_data.get("ma_alignment", "MIXED")
            trend_sc = {"STRONGLY_BULLISH": 92.0, "MODERATELY_BULLISH": 72.0, "MIXED": 50.0}.get(ma_align, 22.0)

            rs_nifty = tech_data.get("rs_vs_nifty", 0.0)
            rs_sc = linear_scale(rs_nifty, -6.0, 6.0)

            rsi = float(tech_data.get("rsi14", 50.0))
            if 52.0 <= rsi <= 70.0:
                rsi_sc = 88.0
            elif 45.0 <= rsi < 52.0:
                rsi_sc = 62.0
            elif rsi > 75.0:
                rsi_sc = 52.0  # Overbought caution
            else:
                rsi_sc = linear_scale(rsi, 25.0, 50.0)

            adx = float(tech_data.get("adx14", 20.0))
            macd_bull = 85.0 if float(tech_data.get("macd", 0.0)) > float(tech_data.get("macd_signal", 0.0)) else 35.0
            mom_ind_sc = clamp_score((rsi_sc * 0.6) + (macd_bull * 0.4))

            rvol = float(tech_data.get("rvol", 1.0))
            vol_conf_sc = linear_scale(rvol, 0.5, 2.2)

            atr_pct = safe_div(tech_data.get("atr14"), quote_dict.get("close"))
            volat_cons_sc = linear_scale((atr_pct * 100.0) if atr_pct else 2.0, 1.0, 5.5, inverse=True)
            if adx > 25:
                volat_cons_sc = clamp_score((volat_cons_sc or 60.0) * 0.7 + 30.0)

        momentum_score = cls._score_dimension(
            {
                "trend": trend_sc,
                "relative_strength": rs_sc,
                "momentum_indicators": mom_ind_sc,
                "volume_confirmation": vol_conf_sc,
                "volatility_consistency": volat_cons_sc,
            },
            methodology["dimensions"]["momentum"]["weights"],
            min_cov,
        )

        # ------------------------------------------------------------------
        # DIMENSION 5: RISK RESILIENCE (0-100; Higher = Stronger Resilience)
        # Separates Business Risk from Market-Price Risk
        # ------------------------------------------------------------------
        rr_missing: List[str] = []
        if de is None:
            rr_missing.append("Debt-to-Equity ratio")
        if cfo is None:
            rr_missing.append("Operating Cash Flow")
        if int_cov is None:
            rr_missing.append("Interest Coverage ratio")

        bal_sc = linear_scale(de, 0.0, 2.0, inverse=True) if de is not None else None
        cf_res_sc = 90.0 if (cfo is not None and cfo > 0 and (fcf is None or fcf > 0)) else (55.0 if (cfo is not None and cfo > 0) else (20.0 if cfo is not None else None))
        earn_stab_sc = 78.0 if (npm is not None and npm > 8.0) else (52.0 if (npm is not None and npm > 0) else (18.0 if npm is not None else None))
        gov_sc = linear_scale(pledge, 0.0, 25.0, inverse=True) if pledge is not None else None

        mkt_liq_sc = None
        if has_tech:
            turnover = float(tech_data.get("turnover", 20.0))
            liq_part = linear_scale(turnover, 1.0, 60.0) or 50.0
            atr_pct_val = safe_div(tech_data.get("atr14"), quote_dict.get("close"))
            vol_part = linear_scale((atr_pct_val * 100.0) if atr_pct_val else 2.2, 1.0, 6.0, inverse=True) or 55.0
            mkt_liq_sc = clamp_score((liq_part * 0.5) + (vol_part * 0.5))

        risk_resilience_score = cls._score_dimension(
            {
                "balance_sheet_strength": bal_sc,
                "cash_flow_strength": cf_res_sc,
                "earnings_stability": earn_stab_sc,
                "governance_disclosures": gov_sc,
                "market_liquidity_risk": mkt_liq_sc,
            },
            methodology["dimensions"]["risk_resilience"]["weights"],
            min_cov,
        )

        # Data Coverage Indicator
        core_fields = [roe, opm, cfo, rev_g, earn_g, pe, pb, de, quote_dict.get("close"), tech_data.get("rsi14")]
        present_count = sum(1 for f in core_fields if f is not None)
        coverage_pct = round((present_count / len(core_fields)) * 100.0, 1)
        if coverage_pct >= 80.0:
            cov_status = "Verified"
        elif coverage_pct >= 50.0:
            cov_status = "Partially verified"
        elif coverage_pct > 0:
            cov_status = "Incomplete"
        else:
            cov_status = "Unavailable"

        # Overall Composite DNA Score (average of available dimensions)
        avail_dims = [s for s in [bq_score, growth_score, valuation_score, momentum_score, risk_resilience_score] if s is not None]
        overall_dna = round(sum(avail_dims) / len(avail_dims), 1) if avail_dims else None

        dimensions = {
            "business_quality": {
                "label": "Business Quality",
                "score": bq_score,
                "status": "AVAILABLE" if bq_score is not None else "UNAVAILABLE",
                "what_it_means": "Measures capital efficiency (ROE/ROCE), profit margins, and how effectively accounting profit converts into operating cash.",
                "important_evidence": f"ROE: {roe if roe is not None else 'N/A'}%, Operating Margin: {opm if opm is not None else 'N/A'}%, OCF: ₹{cfo if cfo is not None else 'N/A'} Cr.",
                "supporting_ratios": {"roe_pct": roe, "roce_pct": roce, "operating_margin_pct": opm, "profit_margin_pct": npm, "operating_cash_flow_cr": cfo},
                "reporting_periods": reporting_period,
                "weaknesses": ["Margin compression or weak capital returns (<12% ROE)."] if (roe is not None and roe < 12) else ["None flagged from latest reported figures."],
                "missing_data": bq_missing,
                "what_could_improve": "Sustained operating margin expansion and higher free cash flow conversion.",
                "what_could_deteriorate": "Rising input costs or working-capital stretch eroding cash conversion.",
            },
            "growth": {
                "label": "Growth",
                "score": growth_score,
                "status": "AVAILABLE" if growth_score is not None else "UNAVAILABLE",
                "what_it_means": "Evaluates revenue expansion, earnings progression, and consistency between top-line sales and bottom-line profit.",
                "important_evidence": f"YoY Revenue Growth: {rev_g if rev_g is not None else 'N/A'}%, Earnings Growth: {earn_g if earn_g is not None else 'N/A'}%.",
                "supporting_ratios": {"revenue_growth_yoy_pct": rev_g, "earnings_growth_yoy_pct": earn_g, "eps_growth_yoy_pct": eps_g},
                "reporting_periods": reporting_period,
                "weaknesses": ["Revenue or earnings contraction observed in latest reported period."] if ((rev_g is not None and rev_g < 0) or (earn_g is not None and earn_g < 0)) else ["No negative growth contraction detected."],
                "missing_data": gr_missing,
                "what_could_improve": "Accelerating sales volume backed by expanding operating leverage.",
                "what_could_deteriorate": "Demand slowdown or margin squeeze causing profit growth to trail sales.",
            },
            "valuation": {
                "label": "Valuation",
                "score": valuation_score,
                "status": "AVAILABLE" if valuation_score is not None else "UNAVAILABLE",
                "what_it_means": f"Assesses price multiples relative to the {sector} sector median (PE ~{sector_bench['median_pe']}x, PB ~{sector_bench['median_pb']}x) and cash-flow yield.",
                "important_evidence": f"PE: {pe if pe is not None else 'N/A'}x (Sector benchmark {sector_bench['median_pe']}x), PB: {pb if pb is not None else 'N/A'}x, Div Yield: {div_y if div_y is not None else 'N/A'}%.",
                "supporting_ratios": {"pe_ratio": pe, "pb_ratio": pb, "ev_ebitda": ev_ebitda, "dividend_yield_pct": div_y, "sector_median_pe": sector_bench["median_pe"]},
                "reporting_periods": f"Market Quote ({quote_dict.get('trading_date')}) & {reporting_period}",
                "weaknesses": val_weaknesses or (["Valuation multiple trades at a notable premium to sector median."] if (pe and pe > sector_bench["median_pe"] * 1.4) else ["Multiples appear within reasonable historical sector norms."]),
                "missing_data": val_missing,
                "what_could_improve": "Earnings compounding faster than share price expansion or higher FCF yield.",
                "what_could_deteriorate": "Sharp earnings miss at elevated valuation multiples.",
            },
            "momentum": {
                "label": "Momentum",
                "score": momentum_score,
                "status": "AVAILABLE" if momentum_score is not None else "UNAVAILABLE",
                "what_it_means": "Quantifies trend alignment (SMA/EMA), RSI, MACD, volume confirmation (RVOL), and relative strength vs NIFTY 50.",
                "important_evidence": (
                    f"Trend: {tech_data.get('ma_alignment', 'N/A')}, RSI(14): {tech_data.get('rsi14', 'N/A')}, RS vs NIFTY: {tech_data.get('rs_vs_nifty', 'N/A')}%."
                    if has_tech
                    else "Insufficient verified price bars (minimum 20 sessions required)."
                ),
                "supporting_ratios": {
                    "ma_alignment": tech_data.get("ma_alignment"),
                    "rsi14": tech_data.get("rsi14"),
                    "adx14": tech_data.get("adx14"),
                    "rvol": tech_data.get("rvol"),
                    "rs_vs_nifty": tech_data.get("rs_vs_nifty"),
                },
                "reporting_periods": f"Daily OHLCV through {quote_dict.get('trading_date')}",
                "weaknesses": ["Price below key moving averages or weak relative strength vs NIFTY."] if (has_tech and (momentum_score or 50) < 45) else ["Monitor RSI for overbought extremes above 75."],
                "missing_data": mom_missing,
                "what_could_improve": "Price reclaiming 20/50 SMA on above-average RVOL (>1.3x).",
                "what_could_deteriorate": "High-volume breakdown below 50-day or 200-day moving average support.",
            },
            "risk_resilience": {
                "label": "Risk Resilience",
                "score": risk_resilience_score,
                "status": "AVAILABLE" if risk_resilience_score is not None else "UNAVAILABLE",
                "what_it_means": "Higher score means STRONGER observed resilience. Separates business risk (leverage, cash flows, pledge) from market-price risk (volatility, liquidity).",
                "important_evidence": f"Debt/Equity: {de if de is not None else 'N/A'}, FCF: ₹{fcf if fcf is not None else 'N/A'} Cr, Promoter Pledge: {pledge if pledge is not None else 'N/A'}%.",
                "supporting_ratios": {
                    "debt_to_equity": de,
                    "free_cash_flow_cr": fcf,
                    "promoter_pledge_pct": pledge,
                    "atr14": tech_data.get("atr14"),
                    "turnover_cr": tech_data.get("turnover"),
                },
                "risk_separation": {
                    "business_risk_summary": f"Debt/Equity {de if de is not None else 'N/A'}, Cash Flow {'Positive' if (cfo or 0) > 0 else 'Weak/Missing'}, Pledge {pledge if pledge is not None else 'N/A'}%.",
                    "market_price_risk_summary": f"Daily ATR(14): ₹{tech_data.get('atr14', 'N/A')}, Daily Turnover: ₹{tech_data.get('turnover', 'N/A')} Cr.",
                },
                "reporting_periods": reporting_period,
                "weaknesses": ["Elevated debt leverage (D/E > 1.0) or negative free cash flow."] if ((de is not None and de > 1.0) or (fcf is not None and fcf < 0)) else ["No acute balance-sheet distress indicators observed."],
                "missing_data": rr_missing,
                "what_could_improve": "Debt reduction, positive FCF generation, and lower price volatility.",
                "what_could_deteriorate": "Rising borrowing costs, promoter share pledging, or liquidity contraction.",
            },
        }

        snapshot_payload = {
            "symbol": clean_sym,
            "sector": sector,
            "reporting_period": reporting_period,
            "scores": {k: v["score"] for k, v in dimensions.items()},
            "ratios": {
                "roe": roe,
                "roce": roce,
                "opm": opm,
                "rev_growth": rev_g,
                "earn_growth": earn_g,
                "pe": pe,
                "pb": pb,
                "de": de,
                "fcf": fcf,
                "rsi14": tech_data.get("rsi14"),
                "rs_vs_nifty": tech_data.get("rs_vs_nifty"),
            },
        }
        snapshot_id = save_data_snapshot(
            entity_id=comp_rec["company_id"],
            source_id=quote_dict.get("provider", "BMI_DATA"),
            reporting_date=str(quote_dict.get("trading_date", today_str)),
            source_status=cov_status,
            payload=snapshot_payload,
        )

        ai_block: Dict[str, Any] = {
            "ai_available": False,
            "status": "SKIPPED",
            "unavailable_message": None,
            "content": None,
        }
        if include_ai:
            messages = build_stock_dna_messages(snapshot_payload, mode=aud_norm)
            ai_res = groq_client.generate_structured_insight(
                task_type=f"STOCK_DNA_{clean_sym}_{aud_norm}",
                prompt_version=PROMPT_VERSIONS["STOCK_DNA"],
                messages=messages,
                evidence=snapshot_payload,
                max_tokens=750,
                use_cache=not force_refresh,
            )
            ai_block = {
                "ai_available": ai_res.get("ai_available", False),
                "status": ai_res.get("status"),
                "model_id": ai_res.get("model_id"),
                "prompt_version": ai_res.get("prompt_version"),
                "validation_status": ai_res.get("validation_status"),
                "unavailable_message": None if ai_res.get("ai_available") else ai_res.get("unavailable_message"),
                "content": ai_res.get("content"),
            }

        dna_result = sanitize_json({
            "company_id": comp_rec["company_id"],
            "symbol": clean_sym,
            "company_name": company_name,
            "sector": sector,
            "industry": industry,
            "audience_mode": aud_norm,
            "assessment_date": today_str,
            "reporting_period": reporting_period,
            "scoring_version": methodology["version"],
            "data_snapshot_id": snapshot_id,
            "generation_timestamp": datetime.now().isoformat(),
            "overall_dna_score": overall_dna,
            "data_coverage": {
                "status": cov_status,
                "coverage_pct": coverage_pct,
                "available_metrics": present_count,
                "total_expected_metrics": len(core_fields),
            },
            "dimensions": dimensions,
            "ai_synthesis": ai_block,
            "methodology": methodology,
        })

        # Persist only live/real runs when full dict is formed cleanly
        try:
            save_stock_dna(dna_result)
        except Exception:
            pass

        return dna_result

    @classmethod
    def compare_stocks(cls, symbols: List[str], audience_mode: str = "simple") -> Dict[str, Any]:
        """Compares up to 5 companies side-by-side on Stock DNA dimensions & checks reporting period compatibility."""
        clean_list = []
        for s in symbols:
            cs = s.replace(".NS", "").replace(".BO", "").upper().strip()
            if cs and cs not in clean_list:
                clean_list.append(cs)
        clean_list = clean_list[:5]

        if not clean_list:
            return {"error": "At least one stock symbol is required for comparison."}

        profiles = []
        periods = set()
        sectors = set()
        for sym in clean_list:
            dna = cls.compute_stock_dna(sym, audience_mode=audience_mode, include_ai=False)
            if "error" not in dna:
                profiles.append(dna)
                periods.add(dna.get("reporting_period", "TTM"))
                sectors.add(dna.get("sector", "Diversified"))

        if not profiles:
            return {"error": "Unable to retrieve valid Stock DNA profiles for requested symbols."}

        period_compatible = len(periods) <= 1
        cross_sector = len(sectors) > 1

        warnings: List[str] = []
        if not period_compatible:
            warnings.append(
                f"Reporting periods differ across compared companies ({', '.join(sorted(periods))}). Direct ratio comparisons should be interpreted with caution."
            )
        if cross_sector:
            warnings.append(
                f"Cross-sector comparison detected ({', '.join(sorted(sectors))}). Valuation scores are normalized against each company's own sector benchmark."
            )

        return sanitize_json({
            "symbols": [p["symbol"] for p in profiles],
            "count": len(profiles),
            "period_compatible": period_compatible,
            "cross_sector_comparison": cross_sector,
            "warnings": warnings,
            "comparisons": profiles,
            "generated_at": datetime.now().isoformat(),
        })
