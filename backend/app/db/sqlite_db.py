import sqlite3
import json
import hashlib
from datetime import datetime
from typing import List, Dict, Any, Optional
from ..core.config import settings

SEED_COMPANIES = [
    ("COMP_RELIANCE", "Reliance Industries Ltd", "RELIANCE", "500325", "Energy", "Oil & Gas / Telecom / Retail"),
    ("COMP_TCS", "Tata Consultancy Services Ltd", "TCS", "532540", "Information Technology", "IT Services & Consulting"),
    ("COMP_HDFCBANK", "HDFC Bank Ltd", "HDFCBANK", "500180", "Banking & Financials", "Private Sector Bank"),
    ("COMP_INFY", "Infosys Ltd", "INFY", "500209", "Information Technology", "IT Services & Consulting"),
    ("COMP_ICICIBANK", "ICICI Bank Ltd", "ICICIBANK", "532174", "Banking & Financials", "Private Sector Bank"),
    ("COMP_SBIN", "State Bank of India", "SBIN", "500112", "Banking & Financials", "Public Sector Bank"),
    ("COMP_BHARTIARTL", "Bharti Airtel Ltd", "BHARTIARTL", "532454", "Telecom", "Telecommunications"),
    ("COMP_LT", "Larsen & Toubro Ltd", "LT", "500510", "Infrastructure", "Engineering & Construction"),
    ("COMP_ITC", "ITC Ltd", "ITC", "500875", "FMCG", "Diversified Consumer Goods"),
    ("COMP_HINDUNILVR", "Hindustan Unilever Ltd", "HINDUNILVR", "500696", "FMCG", "Household & Personal Products"),
    ("COMP_MARUTI", "Maruti Suzuki India Ltd", "MARUTI", "532500", "Automobile", "Passenger Vehicles"),
    ("COMP_SUNPHARMA", "Sun Pharmaceutical Industries Ltd", "SUNPHARMA", "524715", "Pharmaceuticals", "Specialty & Generic Pharma"),
    ("COMP_TATAMOTORS", "Tata Motors Ltd", "TATAMOTORS", "500570", "Automobile", "Commercial & Passenger EV"),
    ("COMP_KOTAKBANK", "Kotak Mahindra Bank Ltd", "KOTAKBANK", "500247", "Banking & Financials", "Private Sector Bank"),
    ("COMP_BAJFINANCE", "Bajaj Finance Ltd", "BAJFINANCE", "500034", "Banking & Financials", "Non-Banking Financial Company"),
    ("COMP_HCLTECH", "HCL Technologies Ltd", "HCLTECH", "532281", "Information Technology", "IT Services & Engineering"),
    ("COMP_WIPRO", "Wipro Ltd", "WIPRO", "507685", "Information Technology", "IT Services & Consulting"),
    ("COMP_TITAN", "Titan Company Ltd", "TITAN", "500114", "Consumer Durables", "Jewellery & Watches"),
    ("COMP_NTPC", "NTPC Ltd", "NTPC", "532555", "Energy", "Power Generation"),
    ("COMP_AXISBANK", "Axis Bank Ltd", "AXISBANK", "532215", "Banking & Financials", "Private Sector Bank"),
]


def get_db_connection(db_path: Optional[str] = None):
    conn = sqlite3.connect(db_path or str(settings.DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_sqlite_db(db_path: Optional[str] = None):
    conn = get_db_connection(db_path)
    cursor = conn.cursor()

    # ------------------------------------------------------------------
    # LEGACY TABLES (Preserved intact for backward compatibility)
    # ------------------------------------------------------------------
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS watchlists (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        symbols TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS portfolio (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        symbol TEXT NOT NULL,
        exchange TEXT DEFAULT 'NSE',
        purchase_price REAL NOT NULL,
        quantity INTEGER NOT NULL,
        purchase_date DATE,
        sector TEXT,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        report_type TEXT NOT NULL,
        report_date DATE NOT NULL,
        title TEXT NOT NULL,
        summary TEXT,
        content_json TEXT NOT NULL,
        ai_provider TEXT DEFAULT 'rule_based',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS scheduled_jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id TEXT NOT NULL,
        job_name TEXT NOT NULL,
        run_time TIMESTAMP NOT NULL,
        status TEXT NOT NULL,
        message TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS data_quality_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        provider TEXT NOT NULL,
        symbol TEXT,
        issue_type TEXT NOT NULL,
        severity TEXT NOT NULL,
        details TEXT
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    # ------------------------------------------------------------------
    # V2.0 SHARED RESEARCH MEMORY TABLES (PART 8)
    # ------------------------------------------------------------------
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS companies (
        company_id TEXT PRIMARY KEY,
        company_name TEXT NOT NULL,
        nse_symbol TEXT UNIQUE NOT NULL,
        bse_code TEXT,
        sector TEXT,
        industry TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS data_snapshots (
        snapshot_id TEXT PRIMARY KEY,
        entity_id TEXT NOT NULL,
        source_id TEXT NOT NULL,
        reporting_date TEXT NOT NULL,
        retrieval_timestamp TEXT NOT NULL,
        source_status TEXT NOT NULL,
        data_payload TEXT NOT NULL
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS market_stories (
        story_id TEXT PRIMARY KEY,
        trading_date TEXT NOT NULL,
        story_mode TEXT NOT NULL DEFAULT 'EOD',
        summary TEXT NOT NULL,
        structured_story TEXT NOT NULL,
        data_snapshot_id TEXT,
        generation_timestamp TEXT NOT NULL,
        model_id TEXT NOT NULL,
        validation_status TEXT NOT NULL DEFAULT 'VERIFIED',
        UNIQUE(trading_date, story_mode)
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS stock_dna (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        company_id TEXT NOT NULL,
        nse_symbol TEXT NOT NULL,
        assessment_date TEXT NOT NULL,
        business_quality REAL,
        growth REAL,
        valuation REAL,
        momentum REAL,
        risk_resilience REAL,
        overall_dna_score REAL,
        data_coverage TEXT NOT NULL,
        scoring_version TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(company_id, assessment_date, scoring_version)
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS earnings_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        company_id TEXT NOT NULL,
        nse_symbol TEXT NOT NULL,
        financial_period TEXT NOT NULL,
        statement_type TEXT NOT NULL DEFAULT 'CONSOLIDATED',
        publication_timestamp TEXT NOT NULL,
        document_id TEXT,
        extracted_metrics TEXT NOT NULL,
        ai_analysis TEXT NOT NULL,
        source_references TEXT NOT NULL,
        validation_status TEXT NOT NULL DEFAULT 'VERIFIED',
        classification TEXT DEFAULT 'Mixed performance',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(company_id, financial_period, statement_type)
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS research_documents (
        document_id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        nse_symbol TEXT NOT NULL,
        document_type TEXT NOT NULL,
        document_title TEXT NOT NULL,
        source_url TEXT NOT NULL,
        publication_date TEXT NOT NULL,
        extracted_text TEXT NOT NULL,
        page_references TEXT NOT NULL,
        content_hash TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS copilot_conversations (
        conversation_id TEXT PRIMARY KEY,
        company_id TEXT,
        nse_symbol TEXT,
        user_question TEXT NOT NULL,
        ai_response TEXT NOT NULL,
        source_references TEXT NOT NULL,
        model_id TEXT NOT NULL,
        mode TEXT DEFAULT 'simple',
        data_snapshot_id TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS copilot_messages (
        message_id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        source_references TEXT,
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (conversation_id) REFERENCES copilot_conversations(conversation_id) ON DELETE CASCADE
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS ai_response_cache (
        cache_key TEXT PRIMARY KEY,
        task_type TEXT NOT NULL,
        model_id TEXT NOT NULL,
        prompt_version TEXT NOT NULL,
        response_json TEXT NOT NULL,
        token_usage_json TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    # Schema indexes for company, symbol, reporting period, source date
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_companies_symbol ON companies(nse_symbol);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_snapshots_entity_date ON data_snapshots(entity_id, reporting_date);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_market_stories_date ON market_stories(trading_date);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_stock_dna_symbol_date ON stock_dna(nse_symbol, assessment_date);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_earnings_symbol_period ON earnings_reports(nse_symbol, financial_period);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_docs_symbol_date ON research_documents(nse_symbol, publication_date);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_copilot_conv_symbol ON copilot_conversations(nse_symbol, created_at);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_copilot_msg_conv ON copilot_messages(conversation_id, timestamp);")

    # Seed default watchlists if empty
    cursor.execute("SELECT COUNT(*) FROM watchlists")
    if cursor.fetchone()[0] == 0:
        default_symbols = json.dumps([
            "RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK",
            "BHARTIARTL", "SBIN", "LICI", "ITC", "HINDUNILVR",
            "LT", "BAJFINANCE", "MARUTI", "SUNPHARMA", "TATAMOTORS"
        ])
        cursor.execute("INSERT INTO watchlists (name, symbols) VALUES (?, ?)", ("Nifty Core Leaders", default_symbols))
        bank_symbols = json.dumps(["HDFCBANK", "ICICIBANK", "SBIN", "KOTAKBANK", "AXISBANK", "INDUSINDBK"])
        cursor.execute("INSERT INTO watchlists (name, symbols) VALUES (?, ?)", ("Top Private & PSU Banks", bank_symbols))

    # Seed core companies idempotently
    for comp in SEED_COMPANIES:
        cursor.execute("""
        INSERT OR IGNORE INTO companies (company_id, company_name, nse_symbol, bse_code, sector, industry)
        VALUES (?, ?, ?, ?, ?, ?)
        """, comp)

    conn.commit()
    conn.close()


def ensure_company_record(symbol: str, company_name: Optional[str] = None, sector: Optional[str] = None, industry: Optional[str] = None, bse_code: Optional[str] = None) -> Dict[str, Any]:
    clean_sym = symbol.replace(".NS", "").replace(".BO", "").upper().strip()
    comp_id = f"COMP_{clean_sym}"
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM companies WHERE nse_symbol = ?", (clean_sym,)).fetchone()
    if row:
        res = dict(row)
        if company_name and res["company_name"] == clean_sym:
            conn.execute(
                "UPDATE companies SET company_name = ?, sector = COALESCE(?, sector), industry = COALESCE(?, industry), updated_at = CURRENT_TIMESTAMP WHERE company_id = ?",
                (company_name, sector, industry, res["company_id"])
            )
            conn.commit()
            res["company_name"] = company_name
        conn.close()
        return res
    conn.execute("""
    INSERT OR IGNORE INTO companies (company_id, company_name, nse_symbol, bse_code, sector, industry)
    VALUES (?, ?, ?, ?, ?, ?)
    """, (comp_id, company_name or clean_sym, clean_sym, bse_code or "", sector or "Diversified", industry or "Equities"))
    conn.commit()
    conn.close()
    return {
        "company_id": comp_id,
        "company_name": company_name or clean_sym,
        "nse_symbol": clean_sym,
        "bse_code": bse_code or "",
        "sector": sector or "Diversified",
        "industry": industry or "Equities"
    }


def save_data_snapshot(entity_id: str, source_id: str, reporting_date: str, source_status: str, payload: Dict[str, Any]) -> str:
    ts = datetime.now().isoformat()
    raw = json.dumps(payload, sort_keys=True, default=str)
    digest = hashlib.sha256(f"{entity_id}:{source_id}:{reporting_date}:{raw[:512]}".encode()).hexdigest()[:16]
    snapshot_id = f"SNAP_{entity_id}_{reporting_date}_{digest}"
    conn = get_db_connection()
    conn.execute("""
    INSERT OR REPLACE INTO data_snapshots (snapshot_id, entity_id, source_id, reporting_date, retrieval_timestamp, source_status, data_payload)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (snapshot_id, entity_id, source_id, reporting_date, ts, source_status, raw))
    conn.commit()
    conn.close()
    return snapshot_id


def get_data_snapshot(snapshot_id: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM data_snapshots WHERE snapshot_id = ?", (snapshot_id,)).fetchone()
    conn.close()
    if not row:
        return None
    d = dict(row)
    d["data_payload"] = json.loads(d["data_payload"])
    return d


# Market Stories CRUD
def save_market_story(trading_date: str, story_mode: str, summary: str, structured_story: Dict[str, Any], data_snapshot_id: str, model_id: str, validation_status: str) -> str:
    story_id = f"STORY_{trading_date}_{story_mode.upper()}"
    ts = datetime.now().isoformat()
    conn = get_db_connection()
    conn.execute("""
    INSERT OR REPLACE INTO market_stories
    (story_id, trading_date, story_mode, summary, structured_story, data_snapshot_id, generation_timestamp, model_id, validation_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (story_id, trading_date, story_mode.upper(), summary, json.dumps(structured_story, default=str), data_snapshot_id, ts, model_id, validation_status))
    conn.commit()
    conn.close()
    return story_id


def get_market_story(trading_date: str, story_mode: str = "EOD") -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    row = conn.execute(
        "SELECT * FROM market_stories WHERE trading_date = ? AND story_mode = ?",
        (trading_date, story_mode.upper())
    ).fetchone()
    conn.close()
    if not row:
        return None
    d = dict(row)
    d["structured_story"] = json.loads(d["structured_story"])
    return d


def list_market_stories(limit: int = 30) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    rows = conn.execute("SELECT * FROM market_stories ORDER BY trading_date DESC, generation_timestamp DESC LIMIT ?", (limit,)).fetchall()
    conn.close()
    out = []
    for r in rows:
        d = dict(r)
        d["structured_story"] = json.loads(d["structured_story"])
        out.append(d)
    return out


# Stock DNA CRUD
def save_stock_dna(dna: Dict[str, Any]):
    conn = get_db_connection()
    conn.execute("""
    INSERT OR REPLACE INTO stock_dna
    (company_id, nse_symbol, assessment_date, business_quality, growth, valuation, momentum, risk_resilience, overall_dna_score, data_coverage, scoring_version, payload_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        dna["company_id"],
        dna["symbol"],
        dna["assessment_date"],
        dna["dimensions"]["business_quality"]["score"],
        dna["dimensions"]["growth"]["score"],
        dna["dimensions"]["valuation"]["score"],
        dna["dimensions"]["momentum"]["score"],
        dna["dimensions"]["risk_resilience"]["score"],
        dna["overall_dna_score"],
        dna["data_coverage"]["status"],
        dna["scoring_version"],
        json.dumps(dna, default=str),
    ))
    conn.commit()
    conn.close()


def get_latest_stock_dna(symbol: str, assessment_date: Optional[str] = None, scoring_version: str = "DNA-v2.0") -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    if assessment_date:
        row = conn.execute(
            "SELECT * FROM stock_dna WHERE nse_symbol = ? AND assessment_date = ? AND scoring_version = ? ORDER BY id DESC LIMIT 1",
            (symbol.upper(), assessment_date, scoring_version)
        ).fetchone()
    else:
        row = conn.execute(
            "SELECT * FROM stock_dna WHERE nse_symbol = ? ORDER BY assessment_date DESC, id DESC LIMIT 1",
            (symbol.upper(),)
        ).fetchone()
    conn.close()
    if not row:
        return None
    return json.loads(row["payload_json"])


# Earnings Reports CRUD
def save_earnings_report(report: Dict[str, Any]):
    conn = get_db_connection()
    conn.execute("""
    INSERT OR REPLACE INTO earnings_reports
    (company_id, nse_symbol, financial_period, statement_type, publication_timestamp, document_id, extracted_metrics, ai_analysis, source_references, validation_status, classification)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        report["company_id"],
        report["symbol"],
        report["financial_period"],
        report.get("statement_type", "CONSOLIDATED"),
        report["publication_timestamp"],
        report.get("document_id"),
        json.dumps(report["metrics"], default=str),
        json.dumps(report["ai_analysis"], default=str),
        json.dumps(report["source_references"], default=str),
        report.get("validation_status", "VERIFIED"),
        report.get("classification", "Mixed performance"),
    ))
    conn.commit()
    conn.close()


def get_earnings_reports(symbol: Optional[str] = None, statement_type: Optional[str] = None, limit: int = 20) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    query = "SELECT * FROM earnings_reports"
    clauses = []
    params: List[Any] = []
    if symbol:
        clauses.append("nse_symbol = ?")
        params.append(symbol.upper())
    if statement_type:
        clauses.append("statement_type = ?")
        params.append(statement_type.upper())
    if clauses:
        query += " WHERE " + " AND ".join(clauses)
    query += " ORDER BY publication_timestamp DESC, id DESC LIMIT ?"
    params.append(limit)
    rows = conn.execute(query, tuple(params)).fetchall()
    conn.close()
    out = []
    for r in rows:
        d = dict(r)
        d["metrics"] = json.loads(d["extracted_metrics"])
        d["ai_analysis"] = json.loads(d["ai_analysis"])
        d["source_references"] = json.loads(d["source_references"])
        del d["extracted_metrics"]
        out.append(d)
    return out


# Research Documents CRUD
def save_research_document(doc: Dict[str, Any]) -> str:
    content_hash = hashlib.sha256(doc["extracted_text"].encode("utf-8", errors="ignore")).hexdigest()
    doc_id = doc.get("document_id") or f"DOC_{doc['nse_symbol']}_{content_hash[:12]}"
    conn = get_db_connection()
    conn.execute("""
    INSERT OR REPLACE INTO research_documents
    (document_id, company_id, nse_symbol, document_type, document_title, source_url, publication_date, extracted_text, page_references, content_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        doc_id,
        doc["company_id"],
        doc["nse_symbol"].upper(),
        doc["document_type"],
        doc["document_title"],
        doc["source_url"],
        doc["publication_date"],
        doc["extracted_text"],
        json.dumps(doc.get("page_references", []), default=str),
        content_hash,
    ))
    conn.commit()
    conn.close()
    return doc_id


def get_research_documents(symbol: Optional[str] = None, limit: int = 20) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    if symbol:
        rows = conn.execute(
            "SELECT * FROM research_documents WHERE nse_symbol = ? ORDER BY publication_date DESC LIMIT ?",
            (symbol.upper(), limit)
        ).fetchall()
    else:
        rows = conn.execute("SELECT * FROM research_documents ORDER BY publication_date DESC LIMIT ?", (limit,)).fetchall()
    conn.close()
    out = []
    for r in rows:
        d = dict(r)
        d["page_references"] = json.loads(d["page_references"])
        out.append(d)
    return out


# Copilot Conversations & Messages CRUD
def save_copilot_turn(
    conversation_id: str,
    company_id: Optional[str],
    nse_symbol: Optional[str],
    user_question: str,
    ai_response: Dict[str, Any],
    source_references: List[Dict[str, Any]],
    model_id: str,
    mode: str = "simple",
    data_snapshot_id: Optional[str] = None
):
    conn = get_db_connection()
    ts = datetime.now().isoformat()
    conn.execute("""
    INSERT OR REPLACE INTO copilot_conversations
    (conversation_id, company_id, nse_symbol, user_question, ai_response, source_references, model_id, mode, data_snapshot_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE((SELECT created_at FROM copilot_conversations WHERE conversation_id = ?), ?))
    """, (
        conversation_id,
        company_id,
        nse_symbol.upper() if nse_symbol else None,
        user_question,
        json.dumps(ai_response, default=str),
        json.dumps(source_references, default=str),
        model_id,
        mode,
        data_snapshot_id,
        conversation_id,
        ts,
    ))

    user_msg_id = f"MSG_{conversation_id}_U_{hashlib.sha256((user_question + ts).encode()).hexdigest()[:8]}"
    asst_msg_id = f"MSG_{conversation_id}_A_{hashlib.sha256((json.dumps(ai_response, default=str)[:120] + ts).encode()).hexdigest()[:8]}"
    conn.execute("""
    INSERT INTO copilot_messages (message_id, conversation_id, role, content, source_references, timestamp)
    VALUES (?, ?, 'user', ?, '[]', ?)
    """, (user_msg_id, conversation_id, user_question, ts))
    conn.execute("""
    INSERT INTO copilot_messages (message_id, conversation_id, role, content, source_references, timestamp)
    VALUES (?, ?, 'assistant', ?, ?, ?)
    """, (asst_msg_id, conversation_id, json.dumps(ai_response, default=str), json.dumps(source_references, default=str), ts))
    conn.commit()
    conn.close()


def get_copilot_conversations(symbol: Optional[str] = None, limit: int = 30) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    if symbol:
        rows = conn.execute(
            "SELECT * FROM copilot_conversations WHERE nse_symbol = ? ORDER BY created_at DESC LIMIT ?",
            (symbol.upper(), limit)
        ).fetchall()
    else:
        rows = conn.execute("SELECT * FROM copilot_conversations ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
    conn.close()
    out = []
    for r in rows:
        d = dict(r)
        d["ai_response"] = json.loads(d["ai_response"])
        d["source_references"] = json.loads(d["source_references"])
        out.append(d)
    return out


def get_copilot_messages(conversation_id: str) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    rows = conn.execute(
        "SELECT * FROM copilot_messages WHERE conversation_id = ? ORDER BY timestamp ASC",
        (conversation_id,)
    ).fetchall()
    conn.close()
    out = []
    for r in rows:
        d = dict(r)
        d["source_references"] = json.loads(d["source_references"] or "[]")
        try:
            d["parsed_content"] = json.loads(d["content"]) if d["role"] == "assistant" else d["content"]
        except Exception:
            d["parsed_content"] = d["content"]
        out.append(d)
    return out


def delete_copilot_conversation(conversation_id: str) -> bool:
    conn = get_db_connection()
    conn.execute("DELETE FROM copilot_messages WHERE conversation_id = ?", (conversation_id,))
    cur = conn.execute("DELETE FROM copilot_conversations WHERE conversation_id = ?", (conversation_id,))
    conn.commit()
    deleted = cur.rowcount > 0
    conn.close()
    return deleted


def clear_all_copilot_history():
    conn = get_db_connection()
    conn.execute("DELETE FROM copilot_messages")
    conn.execute("DELETE FROM copilot_conversations")
    conn.commit()
    conn.close()


# AI Response Cache CRUD
def get_cached_ai_response(cache_key: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM ai_response_cache WHERE cache_key = ?", (cache_key,)).fetchone()
    conn.close()
    if not row:
        return None
    return {
        "cache_key": row["cache_key"],
        "task_type": row["task_type"],
        "model_id": row["model_id"],
        "prompt_version": row["prompt_version"],
        "response": json.loads(row["response_json"]),
        "token_usage": json.loads(row["token_usage_json"] or "{}"),
        "created_at": row["created_at"],
    }


def set_cached_ai_response(cache_key: str, task_type: str, model_id: str, prompt_version: str, response: Dict[str, Any], token_usage: Optional[Dict[str, Any]] = None):
    conn = get_db_connection()
    conn.execute("""
    INSERT OR REPLACE INTO ai_response_cache (cache_key, task_type, model_id, prompt_version, response_json, token_usage_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    """, (cache_key, task_type, model_id, prompt_version, json.dumps(response, default=str), json.dumps(token_usage or {}, default=str)))
    conn.commit()
    conn.close()


# ------------------------------------------------------------------
# EXISTING CRUD FUNCTIONS (Preserved cleanly)
# ------------------------------------------------------------------
def get_all_watchlists() -> List[Dict[str, Any]]:
    conn = get_db_connection()
    rows = conn.execute("SELECT * FROM watchlists ORDER BY id ASC").fetchall()
    conn.close()
    return [{"id": r["id"], "name": r["name"], "symbols": json.loads(r["symbols"])} for r in rows]


def save_watchlist(name: str, symbols: List[str]) -> Dict[str, Any]:
    conn = get_db_connection()
    cursor = conn.cursor()
    symbols_json = json.dumps(symbols)
    cursor.execute("""
    INSERT INTO watchlists (name, symbols, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(name) DO UPDATE SET symbols=excluded.symbols, updated_at=CURRENT_TIMESTAMP
    """, (name, symbols_json))
    conn.commit()
    conn.close()
    return {"name": name, "symbols": symbols}


def delete_watchlist(name: str):
    conn = get_db_connection()
    conn.execute("DELETE FROM watchlists WHERE name = ?", (name,))
    conn.commit()
    conn.close()


def get_portfolio_positions() -> List[Dict[str, Any]]:
    conn = get_db_connection()
    rows = conn.execute("SELECT * FROM portfolio ORDER BY id DESC").fetchall()
    conn.close()
    return [dict(r) for r in rows]


def add_portfolio_position(symbol: str, purchase_price: float, quantity: int, sector: str = "", notes: str = "", purchase_date: str = ""):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    INSERT INTO portfolio (symbol, exchange, purchase_price, quantity, purchase_date, sector, notes)
    VALUES (?, 'NSE', ?, ?, ?, ?, ?)
    """, (symbol.upper(), purchase_price, quantity, purchase_date or datetime.now().strftime("%Y-%m-%d"), sector, notes))
    conn.commit()
    conn.close()


def delete_portfolio_position(position_id: int):
    conn = get_db_connection()
    conn.execute("DELETE FROM portfolio WHERE id = ?", (position_id,))
    conn.commit()
    conn.close()


def save_report(report_type: str, report_date: str, title: str, summary: str, content: Dict[str, Any], ai_provider: str = "rule_based"):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    INSERT INTO reports (report_type, report_date, title, summary, content_json, ai_provider)
    VALUES (?, ?, ?, ?, ?, ?)
    """, (report_type, report_date, title, summary, json.dumps(content, default=str), ai_provider))
    conn.commit()
    conn.close()


def get_reports(report_type: Optional[str] = None, limit: int = 30) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    if report_type:
        rows = conn.execute("SELECT * FROM reports WHERE report_type = ? ORDER BY id DESC LIMIT ?", (report_type, limit)).fetchall()
    else:
        rows = conn.execute("SELECT * FROM reports ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    conn.close()
    result = []
    for r in rows:
        item = dict(r)
        item["content"] = json.loads(item["content_json"])
        del item["content_json"]
        result.append(item)
    return result


def get_report_by_id(report_id: int) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
    conn.close()
    if not row:
        return None
    item = dict(row)
    item["content"] = json.loads(item["content_json"])
    del item["content_json"]
    return item


def log_data_quality_issue(provider: str, symbol: Optional[str], issue_type: str, severity: str, details: str):
    conn = get_db_connection()
    conn.execute("""
    INSERT INTO data_quality_logs (provider, symbol, issue_type, severity, details)
    VALUES (?, ?, ?, ?, ?)
    """, (provider, symbol, issue_type, severity, details))
    conn.commit()
    conn.close()


def get_data_quality_logs(limit: int = 50) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    rows = conn.execute("SELECT * FROM data_quality_logs ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def log_job_run(job_id: str, job_name: str, status: str, message: str = ""):
    conn = get_db_connection()
    conn.execute("""
    INSERT INTO scheduled_jobs (job_id, job_name, run_time, status, message)
    VALUES (?, ?, CURRENT_TIMESTAMP, ?, ?)
    """, (job_id, job_name, status, message))
    conn.commit()
    conn.close()


def get_recent_job_runs(limit: int = 20) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    rows = conn.execute("SELECT * FROM scheduled_jobs ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]
