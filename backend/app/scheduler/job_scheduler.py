import logging
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger
import pytz

from ..core.calendar import IndianMarketCalendar
from ..core.config import settings
from ..reports.generator import DailyReportGenerator
from ..engines.market_story import MarketStoryEngine
from ..engines.stock_dna import StockDNAEngine
from ..engines.earnings_intelligence import EarningsIntelligenceEngine
from ..screener.scanner import scanner
from ..db.sqlite_db import log_job_run, get_market_story, get_recent_job_runs

logger = logging.getLogger(__name__)
IST = pytz.timezone(settings.TIMEZONE)

LIQUID_DNA_UNIVERSE = ["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK", "SBIN", "BHARTIARTL", "LT", "ITC", "MARUTI"]


class MarketJobScheduler:
    """Automates Market Story, Stock DNA, Earnings Detection, and Screener cycles in Asia/Kolkata."""

    def __init__(self):
        self.scheduler = BackgroundScheduler(timezone=IST)

    def start(self):
        # 1. Morning Pre-Market Cycle & Story (08:30 IST)
        self.scheduler.add_job(
            self.run_morning_cycle,
            CronTrigger(hour=8, minute=30, timezone=IST),
            id="job_morning_research",
            name="Morning Pre-Market Intelligence & Story",
            replace_existing=True
        )

        # 2. Intraday Monitor & Story Update (Every 15 minutes during 09:15 - 15:30 IST)
        self.scheduler.add_job(
            self.run_intraday_cycle,
            IntervalTrigger(minutes=settings.INTRADAY_POLL_INTERVAL_MINUTES, timezone=IST),
            id="job_intraday_monitor",
            name="Intraday Market Observation & Story Monitor",
            replace_existing=True
        )

        # 3. Evening Post-Market Cycle & EOD Story (15:45 IST)
        self.scheduler.add_job(
            self.run_evening_cycle,
            CronTrigger(hour=15, minute=45, timezone=IST),
            id="job_evening_research",
            name="Evening Post-Market EOD Story & Dossier",
            replace_existing=True
        )

        # 4. Daily Screener & Stock DNA Refresh (18:00 IST)
        self.scheduler.add_job(
            self.run_screener_and_dna_cycle,
            CronTrigger(hour=18, minute=0, timezone=IST),
            id="job_screener_dna_scan",
            name="Daily Screener & Liquid Stock DNA Update",
            replace_existing=True
        )

        # 5. Earnings Announcements Scanner (18:30 IST)
        self.scheduler.add_job(
            self.run_earnings_scan_cycle,
            CronTrigger(hour=18, minute=30, timezone=IST),
            id="job_earnings_scan",
            name="Earnings Filing Detection & Processing",
            replace_existing=True
        )

        self._audit_missed_runs()
        self.scheduler.start()
        logger.info("MarketJobScheduler v2.0 initialized and started in Asia/Kolkata timezone.")

    def _audit_missed_runs(self):
        """Honesty check: records if scheduled market runs were missed while offline."""
        try:
            now_ist = IndianMarketCalendar.now_ist()
            today = now_ist.date()
            if not IndianMarketCalendar.is_trading_day(today):
                return
            today_str = today.strftime("%Y-%m-%d")
            recent = get_recent_job_runs(limit=15)
            has_today_eod = get_market_story(today_str, "EOD") is not None
            if now_ist.hour >= 16 and not has_today_eod:
                already_logged = any(
                    r["job_id"] == "job_evening_research" and str(r["run_time"]).startswith(today_str) and r["status"] == "MISSED"
                    for r in recent
                )
                if not already_logged:
                    log_job_run(
                        "job_evening_research",
                        "Evening Post-Market EOD Story",
                        "MISSED",
                        f"Application was offline at 15:45 IST on {today_str}; evening story run was missed.",
                    )
        except Exception:
            pass

    def run_morning_cycle(self):
        today = IndianMarketCalendar.now_ist().date()
        if not IndianMarketCalendar.is_trading_day(today):
            log_job_run("job_morning_research", "Morning Pre-Market Story", "SKIPPED", f"Market closed today ({today}).")
            return
        try:
            DailyReportGenerator.generate_morning_report()
            MarketStoryEngine.generate_story(story_mode="PRE_MARKET", audience_mode="simple")
            log_job_run("job_morning_research", "Morning Pre-Market Story", "SUCCESS", "Generated morning briefing and Pre-Market Story.")
        except Exception as e:
            log_job_run("job_morning_research", "Morning Pre-Market Story", "FAILED", str(e))

    def run_intraday_cycle(self):
        m_stat = IndianMarketCalendar.get_market_status()
        if not m_stat["is_open"]:
            return
        try:
            DailyReportGenerator.generate_intraday_report()
            MarketStoryEngine.generate_story(story_mode="INTRADAY", audience_mode="simple", force_refresh=True)
            log_job_run("job_intraday_monitor", "Intraday Story Monitor", "SUCCESS", "Completed intraday observation & story refresh.")
        except Exception as e:
            log_job_run("job_intraday_monitor", "Intraday Story Monitor", "FAILED", str(e))

    def run_evening_cycle(self):
        today = IndianMarketCalendar.now_ist().date()
        if not IndianMarketCalendar.is_trading_day(today):
            log_job_run("job_evening_research", "Evening Post-Market EOD Story", "SKIPPED", f"Market closed today ({today}).")
            return
        try:
            DailyReportGenerator.generate_evening_report()
            MarketStoryEngine.generate_story(story_mode="EOD", audience_mode="simple", force_refresh=True)
            log_job_run("job_evening_research", "Evening Post-Market EOD Story", "SUCCESS", "Generated final EOD Market Story & dossier.")
        except Exception as e:
            log_job_run("job_evening_research", "Evening Post-Market EOD Story", "FAILED", str(e))

    def run_screener_and_dna_cycle(self):
        today = IndianMarketCalendar.now_ist().date()
        if not IndianMarketCalendar.is_trading_day(today):
            log_job_run("job_screener_dna_scan", "Daily Screener & Stock DNA", "SKIPPED", f"Market closed today ({today}).")
            return
        try:
            scanner.run_scan(scan_type="MOMENTUM", universe="NIFTY 50")
            for sym in LIQUID_DNA_UNIVERSE[:5]:
                StockDNAEngine.compute_stock_dna(sym, audience_mode="simple", include_ai=False)
            log_job_run("job_screener_dna_scan", "Daily Screener & Stock DNA", "SUCCESS", "Completed screener scan and Stock DNA daily calculations.")
        except Exception as e:
            log_job_run("job_screener_dna_scan", "Daily Screener & Stock DNA", "FAILED", str(e))

    def run_earnings_scan_cycle(self):
        try:
            dash = EarningsIntelligenceEngine.get_dashboard()
            count = len(dash.get("detected_earnings_filings", []))
            log_job_run("job_earnings_scan", "Earnings Detection Scan", "SUCCESS", f"Scanned feeds; {count} earnings-related filings detected.")
        except Exception as e:
            log_job_run("job_earnings_scan", "Earnings Detection Scan", "FAILED", str(e))


market_scheduler = MarketJobScheduler()
