"""
USP Feature 1: Market Story Engine (v2.0)
Transforms verified Indian market, sector, institutional, macro, and news data into
validated daily narratives across PRE_MARKET, INTRADAY, and EOD modes, plus historical comparisons.
"""

from datetime import datetime, date, timedelta
from typing import Any, Dict, List, Optional
import pandas as pd

from ..core.calendar import IndianMarketCalendar
from ..core.utils import sanitize_json
from ..data_engine.provider_manager import provider_mgr
from ..data_engine.validator import DataValidator
from ..analysis.sector_analyzer import SectorAnalyzer
from ..analysis.fii_dii_analyzer import FIIDIIAnalyzer
from ..db.sqlite_db import (
    save_data_snapshot,
    save_market_story,
    get_market_story,
    list_market_stories,
)
from ..ai.groq_client import groq_client
from ..ai.prompt_templates import PROMPT_VERSIONS, build_market_story_messages
from ..ai.validator import sanitize_untrusted_text

BENCHMARK_STOCKS = [
    ("RELIANCE", "Energy", 9.2),
    ("HDFCBANK", "Banking", 11.4),
    ("ICICIBANK", "Banking", 8.1),
    ("INFY", "Information Technology", 5.8),
    ("TCS", "Information Technology", 4.1),
    ("BHARTIARTL", "Telecom", 4.0),
    ("LT", "Infrastructure", 4.2),
    ("SBIN", "Banking", 3.1),
    ("ITC", "FMCG", 4.1),
    ("HINDUNILVR", "FMCG", 2.3),
]


class MarketStoryEngine:
    """9-step verified Market Story pipeline powered by Layer 1, Layer 2, and Groq Layer 3."""

    @classmethod
    def generate_story(
        cls,
        story_mode: str = "EOD",
        audience_mode: str = "simple",
        trading_date: Optional[str] = None,
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        mode_norm = story_mode.upper().strip()
        if mode_norm not in ("PRE_MARKET", "INTRADAY", "EOD"):
            mode_norm = "EOD"

        aud_norm = "advanced" if audience_mode.lower() == "advanced" else "simple"
        now_ist = IndianMarketCalendar.now_ist()
        market_status = IndianMarketCalendar.get_market_status()
        last_trading = IndianMarketCalendar.get_last_trading_day(now_ist.date())
        target_date = trading_date or (
            now_ist.strftime("%Y-%m-%d")
            if IndianMarketCalendar.is_trading_day(now_ist.date())
            else last_trading.strftime("%Y-%m-%d")
        )

        # Return cached daily story for EOD / PRE_MARKET if already verified and not forced
        if not force_refresh and mode_norm in ("PRE_MARKET", "EOD"):
            existing = get_market_story(target_date, mode_norm)
            if existing and existing.get("structured_story", {}).get("audience_mode") == aud_norm:
                return existing["structured_story"]

        # Check holiday / market closure honesty for INTRADAY mode
        is_holiday, holiday_name = IndianMarketCalendar.is_holiday(now_ist.date())
        is_weekend = IndianMarketCalendar.is_weekend(now_ist.date())
        intraday_unavailable_reason = None
        if mode_norm == "INTRADAY" and not market_status.get("is_open", False):
            if is_holiday:
                intraday_unavailable_reason = f"NSE/BSE closed for holiday ({holiday_name}). Displaying last verified trading session ({last_trading}) instead of live intraday conclusions."
            elif is_weekend:
                intraday_unavailable_reason = f"Weekend market closure. Live intraday data is unavailable; displaying last verified trading session ({last_trading})."
            else:
                intraday_unavailable_reason = f"Indian cash markets are outside 09:15-15:30 IST trading hours ({market_status.get('status')}). Displaying last verified session ({last_trading})."

        # STEP 1 & 2: Collect & Validate Data
        indices = provider_mgr.get_indices()
        sector_report = SectorAnalyzer.get_sector_report()
        fii_dii = FIIDIIAnalyzer.get_institutional_flow_report(sessions=5)
        macros = provider_mgr.yahoo.get_macro_data()
        raw_news = provider_mgr.get_news(limit=20)

        # Extract core index metrics & validate
        def _find_idx(substr: str, sym: str):
            return next(
                (i for i in indices if i.symbol.upper() == sym or substr in i.name.upper()),
                None,
            )

        nifty = _find_idx("NIFTY 50", "NIFTY")
        sensex = _find_idx("SENSEX", "SENSEX")
        banknifty = _find_idx("BANK", "BANKNIFTY")
        vix = _find_idx("VIX", "INDIAVIX")

        # Validate index OHLC sanity & staleness
        data_quality_flags: List[str] = []
        for idx_obj in [nifty, sensex, banknifty]:
            if idx_obj:
                ok, notes = DataValidator.validate_ohlc(idx_obj.open, idx_obj.high, idx_obj.low, idx_obj.price, 1000)
                if not ok:
                    data_quality_flags.extend([f"{idx_obj.name}: {n}" for n in notes])

        # STEP 3: Quantitative Calculations (Breadth, Sector RS, Movers)
        adv = int(nifty.advances) if (nifty and nifty.advances is not None) else None
        dec = int(nifty.declines) if (nifty and nifty.declines is not None) else None
        unch = int(nifty.unchanged) if (nifty and nifty.unchanged is not None) else 0

        stock_movers = []
        derived_adv = 0
        derived_dec = 0
        for sym, sec, index_wt in BENCHMARK_STOCKS:
            q = provider_mgr.get_quote(sym)
            if q:
                if q.pct_change > 0:
                    derived_adv += 1
                elif q.pct_change < 0:
                    derived_dec += 1
                est_pts = round((q.pct_change / 100.0) * (nifty.price if nifty else 24200.0) * (index_wt / 100.0), 2)
                stock_movers.append({
                    "symbol": sym,
                    "sector": sec,
                    "close": round(q.close, 2),
                    "pct_change": round(q.pct_change, 2),
                    "volume": q.volume,
                    "index_weight_approx_pct": index_wt,
                    "estimated_nifty_point_impact": est_pts,
                    "provider": q.provider,
                    "trading_date": str(q.trading_date),
                })

        if adv is None or dec is None or (adv == 0 and dec == 0):
            adv = derived_adv
            dec = derived_dec
            breadth_note = "Derived from tracked NIFTY benchmark heavyweight constituents."
        else:
            breadth_note = "Reported directly by NSE allIndices constituent breadth."

        ad_ratio = round(adv / dec, 2) if dec > 0 else (float(adv) if adv > 0 else 1.0)
        sorted_movers = sorted(stock_movers, key=lambda x: x["pct_change"], reverse=True)
        top_contributors = [m for m in sorted_movers if m["pct_change"] >= 0][:4]
        top_detractors = [m for m in sorted(stock_movers, key=lambda x: x["pct_change"]) if m["pct_change"] < 0][:4]
        significant_moves = sorted(stock_movers, key=lambda x: abs(x["pct_change"]), reverse=True)[:6]

        # STEP 4: Deduplicate & sanitize news / corporate announcements
        seen_titles = set()
        verified_news: List[Dict[str, Any]] = []
        source_refs: List[Dict[str, Any]] = []
        for idx_n, art in enumerate(raw_news):
            norm_title = sanitize_untrusted_text(art.title, 180)
            key_lower = norm_title.lower()
            if not norm_title or key_lower in seen_titles:
                continue
            seen_titles.add(key_lower)
            src_id = f"NEWS_{idx_n + 1}"
            verified_news.append({
                "source_id": src_id,
                "title": norm_title,
                "source": sanitize_untrusted_text(art.source, 60),
                "category": art.category,
                "published_at": art.published_at.isoformat() if isinstance(art.published_at, datetime) else str(art.published_at),
                "relevant_symbols": art.relevant_symbols,
                "sentiment": art.sentiment,
                "confirmed_filing": art.confirmed_filing,
                "url": art.url,
            })
            source_refs.append({
                "source_id": src_id,
                "source_name": art.source,
                "document_title": norm_title,
                "publication_date": str(art.published_at)[:10],
                "url": art.url,
            })
            if len(verified_news) >= 10:
                break

        # Add exchange & institutional primary sources
        source_refs.extend([
            {
                "source_id": "NSE_INDICES",
                "source_name": nifty.provider if nifty else "NSE_OFFICIAL",
                "document_title": f"Indian Benchmark Indices ({target_date})",
                "publication_date": target_date,
                "url": "https://www.nseindia.com",
            },
            {
                "source_id": "NSE_FIIDII",
                "source_name": "NSE Cash Market Institutional Flows",
                "document_title": f"FII/DII Net Flows ({fii_dii['latest_session']['date']})",
                "publication_date": str(fii_dii["latest_session"]["date"]),
                "url": "https://www.nseindia.com/reports/fii-dii",
            },
        ])

        # STEP 5 & 6: Build Compact Research Evidence & Persist Snapshot
        sectors_list = sector_report.get("sectors", [])
        strongest_sectors = [
            {"sector": s["sector"], "daily_pct": s["daily_pct"], "rs_vs_nifty": s["relative_strength_vs_nifty"], "key_stocks": s["key_stocks"][:3]}
            for s in sectors_list[:3]
        ]
        weakest_sectors = [
            {"sector": s["sector"], "daily_pct": s["daily_pct"], "rs_vs_nifty": s["relative_strength_vs_nifty"], "key_stocks": s["key_stocks"][:3]}
            for s in sectors_list[-3:]
        ]

        compact_evidence = {
            "trading_date": target_date,
            "story_mode": mode_norm,
            "market_status": market_status.get("status", "CLOSED"),
            "intraday_unavailable_reason": intraday_unavailable_reason,
            "indices": {
                "nifty_50": {"price": nifty.price, "change": nifty.change, "pct_change": nifty.pct_change, "status": nifty.status} if nifty else None,
                "sensex": {"price": sensex.price, "change": sensex.change, "pct_change": sensex.pct_change, "status": sensex.status} if sensex else None,
                "bank_nifty": {"price": banknifty.price, "change": banknifty.change, "pct_change": banknifty.pct_change, "status": banknifty.status} if banknifty else None,
                "india_vix": {"price": vix.price, "change": vix.change, "pct_change": vix.pct_change, "status": vix.status} if vix else None,
            },
            "market_breadth": {
                "advances": adv,
                "declines": dec,
                "unchanged": unch,
                "advance_decline_ratio": ad_ratio,
                "note": breadth_note,
            },
            "sector_leadership": {
                "strongest": strongest_sectors,
                "weakest": weakest_sectors,
            },
            "top_contributors": top_contributors,
            "top_detractors": top_detractors,
            "significant_stock_moves": significant_moves,
            "fii_dii": fii_dii["latest_session"],
            "macro_context": {k: {"value": v.get("value"), "pct_change": v.get("pct_change")} for k, v in macros.items()},
            "verified_news": verified_news[:6],
        }

        snapshot_id = save_data_snapshot(
            entity_id=f"INDIA_MARKET_{mode_norm}",
            source_id="BMI_MULTI_PROVIDER",
            reporting_date=target_date,
            source_status="VERIFIED" if not data_quality_flags else "PARTIALLY_VERIFIED",
            payload=compact_evidence,
        )

        # STEP 7 & 8: Call Groq & Validate Against Evidence
        messages = build_market_story_messages(compact_evidence, mode=aud_norm)
        ai_res = groq_client.generate_structured_insight(
            task_type=f"MARKET_STORY_{mode_norm}_{aud_norm}",
            prompt_version=PROMPT_VERSIONS["MARKET_STORY"],
            messages=messages,
            evidence=compact_evidence,
            allowed_source_ids=[s["source_id"] for s in source_refs],
            max_tokens=1300,
            use_cache=not force_refresh,
        )

        # Build the 8-section structured report (AI fields only populated when Groq succeeds)
        ai_content = ai_res.get("content") or {}
        ai_available = bool(ai_res.get("ai_available") and ai_content)

        nifty_pct = nifty.pct_change if nifty else 0.0
        nifty_dir = "higher" if nifty_pct > 0.1 else ("lower" if nifty_pct < -0.1 else "flat")
        top_sec_names = ", ".join(s["sector"] for s in strongest_sectors[:2]) if strongest_sectors else "N/A"
        weak_sec_names = ", ".join(s["sector"] for s in weakest_sectors[:2]) if weakest_sectors else "N/A"

        factual_one_minute = (
            f"Indian benchmark NIFTY 50 closed {nifty_dir} at {nifty.price:,.2f} ({nifty_pct:+.2f}%) "
            f"for trading date {target_date}. Strongest sector rotation appeared in {top_sec_names}, while {weak_sec_names} lagged."
            if nifty
            else "Insufficient verified benchmark index data to summarize."
        )

        sections = {
            "market_in_one_minute": ai_content.get("market_in_one_minute") if ai_available else factual_one_minute,
            "what_happened_today": ai_content.get("what_happened_today") if ai_available else (
                f"NIFTY 50 recorded {nifty.pct_change:+.2f}% (breadth {adv} advances vs {dec} declines, A/D ratio {ad_ratio}). "
                f"BANK NIFTY moved {banknifty.pct_change:+.2f}% and BSE SENSEX moved {sensex.pct_change:+.2f}%."
                if (nifty and banknifty and sensex)
                else "Verified quantitative metrics available below."
            ),
            "why_did_market_move": ai_content.get("why_did_market_move") if ai_available else {
                "confirmed_events": [n["title"] for n in verified_news[:3]] or ["Insufficient verified corporate filings for confirmed causal attribution."],
                "possible_contributing_factors": [
                    f"Sector rotation led by {top_sec_names} while {weak_sec_names} trailed.",
                    f"Latest institutional cash data ({fii_dii['latest_session']['date']}): FII ₹{fii_dii['latest_session']['fii_net']} Cr vs DII ₹{fii_dii['latest_session']['dii_net']} Cr.",
                ],
            },
            "which_sectors_led": {
                "narrative": ai_content.get("sector_leadership_note") if ai_available else sector_report.get("rotation_commentary"),
                "strongest": strongest_sectors,
                "weakest": weakest_sectors,
                "all_sectors": sectors_list,
            },
            "important_stock_movements": {
                "narrative": ai_content.get("stock_movements_note") if ai_available else "Quantitative price & volume leaders from tracked NIFTY constituents.",
                "movers": significant_moves,
                "top_contributors": top_contributors,
                "top_detractors": top_detractors,
            },
            "institutional_activity": {
                "narrative": ai_content.get("institutional_activity_note") if ai_available else fii_dii.get("regime_description"),
                "latest_session": fii_dii["latest_session"],
                "rolling_5_session": fii_dii["rolling_5_session"],
                "regime": fii_dii["regime"],
            },
            "what_to_watch_next": ai_content.get("what_to_watch_next") if ai_available else [
                "Domestic CPI / RBI liquidity updates and upcoming quarterly corporate filings.",
                "Crude oil and USD/INR fluctuations alongside US 10Y bond yields.",
            ],
            "scenarios": {
                "bullish": ai_content.get("bullish_scenario") if ai_available else {
                    "condition": f"Sustained trade above NIFTY {round((nifty.price if nifty else 24200) * 1.005, 2):,.2f} backed by positive breadth (>1.2 A/D ratio).",
                    "invalidation": f"Breakdown below {(nifty.low if nifty else 24000):,.2f} with rising India VIX.",
                },
                "bearish": ai_content.get("bearish_scenario") if ai_available else {
                    "condition": f"Closing breach below {(nifty.low if nifty else 24000):,.2f} alongside persistent FII outflows.",
                    "invalidation": f"Reclaim of {(nifty.high if nifty else 24300):,.2f} led by Banking and IT heavyweights.",
                },
            },
        }

        headline = (
            ai_content.get("headline")
            if ai_available
            else f"Indian Market Story ({mode_norm}): NIFTY 50 {nifty_pct:+.2f}% on {target_date}"
        )

        # Data quality & validation badges
        data_quality_badge = "Verified"
        if intraday_unavailable_reason or data_quality_flags:
            data_quality_badge = "Partially verified"
        if not nifty:
            data_quality_badge = "Incomplete"

        structured_story = sanitize_json({
            "story_id": f"STORY_{target_date}_{mode_norm}",
            "trading_date": target_date,
            "story_mode": mode_norm,
            "audience_mode": aud_norm,
            "headline": headline,
            "data_status": "HISTORICAL_CLOSED" if intraday_unavailable_reason else ("LIVE" if market_status.get("is_open") else "EOD_VERIFIED"),
            "intraday_unavailable_reason": intraday_unavailable_reason,
            "data_quality": data_quality_badge,
            "data_quality_flags": data_quality_flags,
            "data_snapshot_id": snapshot_id,
            "generation_timestamp": datetime.now().isoformat(),
            "ai_status": {
                "ai_available": ai_available,
                "provider": ai_res.get("provider"),
                "model_id": ai_res.get("model_id"),
                "prompt_version": ai_res.get("prompt_version"),
                "validation_status": ai_res.get("validation_status"),
                "validation_notes": ai_res.get("validation_notes", []),
                "unavailable_message": None if ai_available else ai_res.get("unavailable_message"),
                "cached": ai_res.get("cached", False),
            },
            "metrics_snapshot": {
                "indices": compact_evidence["indices"],
                "market_breadth": compact_evidence["market_breadth"],
                "macro_context": compact_evidence["macro_context"],
            },
            "sections": sections,
            "verified_news": verified_news,
            "source_references": source_refs,
        })

        # STEP 9: Persist to SQLite Research Memory
        save_market_story(
            trading_date=target_date,
            story_mode=mode_norm,
            summary=sections["market_in_one_minute"],
            structured_story=structured_story,
            data_snapshot_id=snapshot_id,
            model_id=ai_res.get("model_id", "none"),
            validation_status=ai_res.get("validation_status", "VERIFIED"),
        )

        return structured_story

    @classmethod
    def get_history(cls, limit: int = 30) -> List[Dict[str, Any]]:
        stories = list_market_stories(limit=limit)
        return [
            {
                "story_id": s["story_id"],
                "trading_date": s["trading_date"],
                "story_mode": s["story_mode"],
                "summary": s["summary"],
                "model_id": s["model_id"],
                "validation_status": s["validation_status"],
                "generation_timestamp": s["generation_timestamp"],
                "headline": s["structured_story"].get("headline", s["summary"][:80]),
            }
            for s in stories
        ]

    @classmethod
    def get_period_comparisons(cls) -> Dict[str, Any]:
        """
        Compares NIFTY 50 performance:
        - Today vs Yesterday (Latest session vs prior session)
        - Current Week vs Previous Week (Last 5 sessions vs prior 5 sessions)
        - Current Month vs Previous Month (Last 21 sessions vs prior 21 sessions)
        """
        df = provider_mgr.get_history("^NSEI", days=90)
        if df.empty or len(df) < 5:
            return {
                "available": False,
                "message": "Insufficient historical index sessions to compute multi-period comparisons.",
            }

        df = df.sort_values("date").reset_index(drop=True)
        closes = df["close"].astype(float).tolist()
        dates = [str(d)[:10] for d in df["date"].tolist()]

        def _pct(new_val: float, old_val: float) -> float:
            return round(((new_val - old_val) / old_val) * 100.0, 2) if old_val else 0.0

        latest = closes[-1]
        prev_day = closes[-2] if len(closes) >= 2 else latest
        prev2_day = closes[-3] if len(closes) >= 3 else prev_day

        # Week windows (5 trading days each)
        cur_week_chg = _pct(closes[-1], closes[-6]) if len(closes) >= 6 else _pct(latest, closes[0])
        prev_week_chg = _pct(closes[-6], closes[-11]) if len(closes) >= 11 else 0.0

        # Month windows (21 trading days each)
        cur_month_chg = _pct(closes[-1], closes[-22]) if len(closes) >= 22 else _pct(latest, closes[0])
        prev_month_chg = _pct(closes[-22], closes[-43]) if len(closes) >= 43 else 0.0

        return {
            "available": True,
            "benchmark": "NIFTY 50",
            "latest_date": dates[-1],
            "today_vs_yesterday": {
                "latest_close": round(latest, 2),
                "latest_change_pct": _pct(latest, prev_day),
                "prior_session_change_pct": _pct(prev_day, prev2_day),
                "delta_pct_points": round(_pct(latest, prev_day) - _pct(prev_day, prev2_day), 2),
            },
            "current_week_vs_previous_week": {
                "current_5d_return_pct": cur_week_chg,
                "previous_5d_return_pct": prev_week_chg,
                "delta_pct_points": round(cur_week_chg - prev_week_chg, 2),
            },
            "current_month_vs_previous_month": {
                "current_21d_return_pct": cur_month_chg,
                "previous_21d_return_pct": prev_month_chg,
                "delta_pct_points": round(cur_month_chg - prev_month_chg, 2),
            },
        }
