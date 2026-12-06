// API Client for Bharat Market Intelligence with Dynamic Cloud/Local Switching & Fallbacks
import { FALLBACK_DATA, generateFallbackChart, generateFallbackStock, generateFallbackScreener } from "./fallbackData";
import {
  bridgeMarketStory,
  bridgeStockDna,
  bridgeEarningsAnalysis,
  bridgeCopilotAsk,
} from "./v1AiBridge";

export const DEFAULT_CLOUD_API = "https://bharat-market-intelligence.onrender.com/api";

export function getApiBase(): string {
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem("bmi_api_url");
    if (saved && saved.trim()) {
      return saved.trim().replace(/\/+$/, "");
    }

    if (window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      return DEFAULT_CLOUD_API;
    }
  }

  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
  }

  return "http://127.0.0.1:8000/api";
}

export async function fetchJson(endpoint: string, options?: RequestInit) {
  const apiBase = getApiBase();
  try {
    const isFormData = typeof FormData !== "undefined" && options?.body instanceof FormData;
    const res = await fetch(`${apiBase}${endpoint}`, {
      ...options,
      headers: {
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...(options?.headers || {})
      }
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }
    return await res.json();
  } catch (error: any) {
    console.warn(`[BMI Fallback] Backend notice at ${apiBase}${endpoint}:`, error.message);

    // Do NOT intercept /ai/* in generic catch unless handled specifically below
    if (FALLBACK_DATA[endpoint]) {
      return FALLBACK_DATA[endpoint];
    }
    if (endpoint.startsWith("/chart/")) {
      const sym = endpoint.split("/chart/")[1]?.split("?")[0] || "RELIANCE";
      return generateFallbackChart(sym);
    }
    if (endpoint.startsWith("/stock/")) {
      const sym = endpoint.split("/stock/")[1] || "RELIANCE";
      return generateFallbackStock(sym);
    }
    if (endpoint.startsWith("/screener/run")) {
      return generateFallbackScreener("MOMENTUM", "NIFTY 50");
    }
    if (endpoint.startsWith("/quote/")) {
      const sym = endpoint.split("/quote/")[1] || "RELIANCE";
      const stock = generateFallbackStock(sym);
      return stock.quote;
    }
    if (endpoint.startsWith("/reports/generate/")) {
      return FALLBACK_DATA["/premarket"];
    }

    throw error;
  }
}

async function withAiFallback<T>(primaryCall: () => Promise<T>, fallbackCall: () => Promise<T>): Promise<T> {
  try {
    return await primaryCall();
  } catch {
    return await fallbackCall();
  }
}

export const api = {
  getMarketStatus: () => fetchJson("/market-status"),
  getIndices: () => fetchJson("/indices"),
  getQuote: (symbol: string) => fetchJson(`/quote/${symbol}`),
  getChart: (symbol: string, days = 120) => fetchJson(`/chart/${symbol}?days=${days}`),
  getPremarket: () => fetchJson("/premarket"),
  getFiiDii: (sessions = 30) => fetchJson(`/fii-dii?sessions=${sessions}`),
  getSectors: () => fetchJson("/sectors"),
  runScreener: (scanType = "MOMENTUM", universe = "NIFTY 50") =>
    fetchJson(`/screener/run?scan_type=${scanType}&universe=${encodeURIComponent(universe)}`),
  getStock: (symbol: string) => fetchJson(`/stock/${symbol}`),
  getStockResearch: (symbol: string) => fetchJson(`/stock/${symbol}`),
  getObservations: () => fetchJson("/observations"),
  getNews: (limit = 25) => fetchJson(`/news?limit=${limit}`),
  getReports: (reportType?: any) =>
    fetchJson(`/reports${reportType ? `?report_type=${reportType}` : ""}`),
  getReportById: (id: number) => fetchJson(`/reports/${id}`),
  triggerReport: (reportType: string) =>
    fetchJson(`/reports/generate/${reportType}`, { method: "POST" }),
  generateReport: (cycle: string) =>
    fetchJson(`/reports/generate/${cycle}`, { method: "POST" }),

  // Watchlists
  getWatchlists: () => fetchJson("/watchlists"),
  saveWatchlist: (name: string, symbols: string[]) =>
    fetchJson("/watchlists", {
      method: "POST",
      body: JSON.stringify({ name, symbols })
    }),
  deleteWatchlist: (name: string) =>
    fetchJson(`/watchlists/${name}`, { method: "DELETE" }),
  getWatchlist: () => fetchJson("/watchlists"),
  addToWatchlist: (symbol: string) =>
    fetchJson("/watchlists", {
      method: "POST",
      body: JSON.stringify({ symbol })
    }),
  removeFromWatchlist: (symbol: string) =>
    fetchJson(`/watchlists/${symbol}`, {
      method: "DELETE"
    }),

  // Portfolio
  getPortfolio: () => fetchJson("/portfolio"),
  addPortfolioPosition: (data: any) =>
    fetchJson("/portfolio", {
      method: "POST",
      body: JSON.stringify(data)
    }),
  deletePortfolioPosition: (id: number) =>
    fetchJson(`/portfolio/${id}`, { method: "DELETE" }),

  // Quantitative Lab
  runBacktest: (data: any) =>
    fetchJson("/backtest", {
      method: "POST",
      body: JSON.stringify(data)
    }),

  // System & Health
  getDataQuality: () => fetchJson("/system/data-quality"),
  getJobHistory: () => fetchJson("/system/jobs"),
  getSettings: () => fetchJson("/system/settings"),
  updateSettings: (data: any) =>
    fetchJson("/system/settings", {
      method: "POST",
      body: JSON.stringify(data)
    }),

  // ------------------------------------------------------------------
  // V2.0 FOUR CONNECTED AI RESEARCH ENGINES (FastAPI v2 + Netlify /api/groq Bridge)
  // ------------------------------------------------------------------
  getAiHealth: (probe = false) =>
    withAiFallback(
      () => fetchJson(`/ai/health?probe=${probe}`),
      async () => {
        const res = await fetch(`/api/groq?probe=${probe}`).then((r) => r.json()).catch(() => ({}));
        return {
          groq: {
            provider: "groq",
            connection_status: res.status === "CONNECTED" || res.status === "READY" ? "CONNECTED" : "UNCONFIGURED",
            has_api_key: Boolean(res.has_api_key),
            base_url: res.base_url || "https://api.groq.com/openai/v1",
            selected_model: res.selected_model || "llama-3.3-70b-versatile",
            last_error: "Render backend is still on v1.0; running via Netlify /api/groq server route.",
          },
        };
      }
    ),
  getAiModels: (refresh = false) =>
    withAiFallback(
      () => fetchJson(`/ai/models?refresh=${refresh}`),
      async () => {
        const res = await fetch(`/api/groq?probe=${refresh}`).then((r) => r.json()).catch(() => ({}));
        return {
          source: "netlify_groq",
          models: res.models || [
            { id: "llama-3.3-70b-versatile", label: "llama-3.3-70b-versatile" },
            { id: "llama-3.1-8b-instant", label: "llama-3.1-8b-instant" },
          ],
          selected_model: res.selected_model || "llama-3.3-70b-versatile",
        };
      }
    ),
  updateAiConfig: (data: { groq_model?: string; default_ai_provider?: string }) =>
    fetchJson("/ai/config", { method: "POST", body: JSON.stringify(data) }),

  // 1. Market Story Engine
  getMarketStory: (mode = "EOD", audience = "simple", date?: string, refresh = false) =>
    withAiFallback(
      () =>
        fetchJson(
          `/ai/market-story?mode=${encodeURIComponent(mode)}&audience=${encodeURIComponent(audience)}&refresh=${refresh}${
            date ? `&date=${encodeURIComponent(date)}` : ""
          }`
        ),
      () => bridgeMarketStory(fetchJson, mode, audience)
    ),
  getMarketStoryHistory: (limit = 30) =>
    withAiFallback(
      () => fetchJson(`/ai/market-story/history?limit=${limit}`),
      async () => []
    ),
  getMarketStoryCompare: () =>
    withAiFallback(
      () => fetchJson("/ai/market-story/compare"),
      async () => ({ available: false })
    ),

  // 2. Stock DNA Engine
  getStockDna: (symbol: string, audience = "simple", includeAi = true, refresh = false) =>
    withAiFallback(
      () => fetchJson(`/ai/stock-dna/${encodeURIComponent(symbol)}?audience=${audience}&include_ai=${includeAi}&refresh=${refresh}`),
      () => bridgeStockDna(fetchJson, symbol, audience, includeAi)
    ),
  compareStockDna: (symbols: string[], audience = "simple") =>
    withAiFallback(
      () => fetchJson(`/ai/stock-dna/compare?symbols=${encodeURIComponent(symbols.join(","))}&audience=${audience}`),
      async () => {
        const clean = symbols.slice(0, 5);
        const comparisons = await Promise.all(clean.map((s) => bridgeStockDna(fetchJson, s, audience, false)));
        return {
          symbols: clean,
          count: comparisons.length,
          period_compatible: true,
          cross_sector_comparison: new Set(comparisons.map((c) => c.sector)).size > 1,
          warnings: [],
          comparisons,
        };
      }
    ),
  getStockDnaMethodology: () => fetchJson("/ai/stock-dna/methodology"),

  // 3. Earnings Intelligence Engine
  getEarningsDashboard: () =>
    withAiFallback(
      () => fetchJson("/ai/earnings/dashboard"),
      async () => ({
        latest_announced_results: [],
        detected_earnings_filings: [],
        tracked_universe: ["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK", "SBIN", "BHARTIARTL", "LT", "ITC", "MARUTI"],
      })
    ),
  getEarningsAnalysis: (symbol: string, statementType = "CONSOLIDATED", audience = "simple", refresh = false) =>
    withAiFallback(
      () =>
        fetchJson(
          `/ai/earnings/${encodeURIComponent(symbol)}?statement_type=${statementType}&audience=${audience}&refresh=${refresh}`
        ),
      () => bridgeEarningsAnalysis(fetchJson, symbol, statementType, audience)
    ),
  getEarningsHistory: (symbol?: string, limit = 20) =>
    withAiFallback(
      () => fetchJson(`/ai/earnings/history?limit=${limit}${symbol ? `&symbol=${encodeURIComponent(symbol)}` : ""}`),
      async () => []
    ),
  uploadEarningsPdf: (symbol: string, formData: FormData) =>
    fetchJson(`/ai/earnings/${encodeURIComponent(symbol)}/parse-pdf`, {
      method: "POST",
      body: formData
    }),

  // 4. AI Research Copilot
  askCopilot: (payload: {
    question: string;
    symbol?: string;
    conversation_id?: string;
    audience_mode?: string;
    force_refresh?: boolean;
  }) =>
    withAiFallback(
      () =>
        fetchJson("/ai/copilot/ask", {
          method: "POST",
          body: JSON.stringify(payload)
        }),
      () => bridgeCopilotAsk(fetchJson, payload)
    ),
  getCopilotHistory: (symbol?: string, limit = 30) =>
    withAiFallback(
      () => fetchJson(`/ai/copilot/history?limit=${limit}${symbol ? `&symbol=${encodeURIComponent(symbol)}` : ""}`),
      async () => {
        try {
          const raw = localStorage.getItem("bmi_copilot_local_history");
          return raw ? JSON.parse(raw) : [];
        } catch {
          return [];
        }
      }
    ),
  getCopilotThread: (conversationId: string) =>
    withAiFallback(
      () => fetchJson(`/ai/copilot/thread/${encodeURIComponent(conversationId)}`),
      async () => {
        try {
          const raw = localStorage.getItem("bmi_copilot_local_history");
          const list: any[] = raw ? JSON.parse(raw) : [];
          const match = list.find((c) => c.conversation_id === conversationId);
          if (!match) return [];
          return [
            { role: "user", content: match.user_question },
            { role: "assistant", parsed_content: match.ai_response, source_references: match.source_references || [] },
          ];
        } catch {
          return [];
        }
      }
    ),
  deleteCopilotConversation: (conversationId: string) =>
    withAiFallback(
      () => fetchJson(`/ai/copilot/history/${encodeURIComponent(conversationId)}`, { method: "DELETE" }),
      async () => {
        try {
          const raw = localStorage.getItem("bmi_copilot_local_history");
          const list: any[] = raw ? JSON.parse(raw) : [];
          localStorage.setItem("bmi_copilot_local_history", JSON.stringify(list.filter((c) => c.conversation_id !== conversationId)));
        } catch {}
        return { status: "DELETED" };
      }
    ),
  clearCopilotHistory: () =>
    withAiFallback(
      () => fetchJson("/ai/copilot/history", { method: "DELETE" }),
      async () => {
        try {
          localStorage.removeItem("bmi_copilot_local_history");
        } catch {}
        return { status: "CLEARED" };
      }
    ),
};
