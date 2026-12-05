from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging

from .core.config import settings, startup_validation_report
from .db.sqlite_db import init_sqlite_db
from .scheduler.job_scheduler import market_scheduler
from .api.routes_market import router as market_router
from .api.routes_institutional import router as institutional_router
from .api.routes_research import router as research_router
from .api.routes_reports import router as reports_router
from .api.routes_user import router as user_router
from .api.routes_system import router as system_router
from .api.routes_ai_engines import router as ai_engines_router

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("bharat_market_intelligence")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup actions
    logger.info("Initializing SQLite Shared Research Memory tables...")
    init_sqlite_db()

    logger.info(
        f"Configuration validated | env={startup_validation_report['environment']} "
        f"| tz={startup_validation_report['timezone']} "
        f"| groq_configured={startup_validation_report['groq_configured']} "
        f"| model={startup_validation_report['groq_model']}"
    )

    logger.info("Starting Indian Market Research APScheduler...")
    try:
        market_scheduler.start()
    except Exception as e:
        logger.warning(f"Scheduler start note: {e}")

    logger.info("Bharat Market Intelligence v2.0 Backend is online.")
    yield
    logger.info("Shutting down Bharat Market Intelligence Backend...")


app = FastAPI(
    title="Bharat Market Intelligence API",
    description="Indian Stock Market Equity Research, Quantitative Analytics & Connected AI Intelligence Platform (v2.0)",
    version="2.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register route modules
app.include_router(market_router)
app.include_router(institutional_router)
app.include_router(research_router)
app.include_router(reports_router)
app.include_router(user_router)
app.include_router(system_router)
app.include_router(ai_engines_router)


@app.get("/")
def root():
    return {
        "platform": "Bharat Market Intelligence",
        "status": "ONLINE",
        "version": "2.0.0",
        "timezone": settings.TIMEZONE,
        "ai_engines": ["Market Story", "Stock DNA", "Earnings Intelligence", "AI Research Copilot"],
        "docs": "/docs"
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "HEALTHY",
        "version": "2.0.0",
        "service": "Bharat Market Intelligence API",
        "storage": "ONLINE",
        "data_engine": "ACTIVE",
        "groq_configured": startup_validation_report["groq_configured"],
        "groq_model": settings.GROQ_MODEL,
    }
