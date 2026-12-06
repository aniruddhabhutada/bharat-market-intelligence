"use client";

import React, { useEffect, useState } from "react";
import {
  Newspaper,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Landmark,
  Layers,
  Clock,
  Sparkles,
  Bot
} from "lucide-react";
import { api } from "@/lib/api";
import { useExperienceMode } from "@/context/ExperienceModeContext";

interface MarketStoryViewProps {
  onSelectStock: (symbol: string) => void;
  onNavigate?: (view: any) => void;
}

export const MarketStoryView: React.FC<MarketStoryViewProps> = ({
  onSelectStock,
  onNavigate
}) => {
  const { isBeginner } = useExperienceMode();
  const [storyMode, setStoryMode] = useState<"PRE_MARKET" | "INTRADAY" | "EOD">("EOD");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [story, setStory] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [comparisons, setComparisons] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [showSources, setShowSources] = useState(false);

  const audience = isBeginner ? "simple" : "advanced";

  const loadStory = async (mode = storyMode, dateParam = selectedDate, forceRefresh = false) => {
    setLoading(true);
    setErrorMsg("");
    try {
      const [storyRes, histRes, compRes] = await Promise.allSettled([
        api.getMarketStory(mode, audience, dateParam || undefined, forceRefresh),
        api.getMarketStoryHistory(14),
        api.getMarketStoryCompare()
      ]);

      if (storyRes.status === "fulfilled") {
        setStory(storyRes.value);
      } else {
        setErrorMsg("Unable to connect to the Market Story backend engine. Ensure the FastAPI server is running.");
      }
      if (histRes.status === "fulfilled") setHistory(histRes.value || []);
      if (compRes.status === "fulfilled") setComparisons(compRes.value);
    } catch (e: any) {
      setErrorMsg(e.message || "Error loading Market Story.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStory(storyMode, selectedDate, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyMode, audience, selectedDate]);

  const metrics = story?.metrics_snapshot || {};
  const indices = metrics.indices || {};
  const breadth = metrics.market_breadth || {};
  const sections = story?.sections || {};
  const aiStatus = story?.ai_status || {};
  const sectorData = sections.which_sectors_led || {};
  const stockMoves = sections.important_stock_movements || {};
  const inst = sections.institutional_activity || {};
  const scenarios = sections.scenarios || {};

  const indexCards = [
    { key: "nifty_50", label: "NIFTY 50" },
    { key: "sensex", label: "BSE SENSEX" },
    { key: "bank_nifty", label: "BANK NIFTY" },
    { key: "india_vix", label: "INDIA VIX" }
  ];

  return (
    <div className="space-y-6 p-4 sm:p-7 max-w-[1320px] mx-auto">
      {/* Header & Controls */}
      <div className="syncliq-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start space-x-3.5">
          <div className="h-10 w-10 rounded-xl bg-[#F3F6FF] dark:bg-[#16233E] border border-[#DCE6FF] dark:border-[#274072] text-[#2668FF] dark:text-[#4D84FF] flex items-center justify-center shrink-0">
            <Newspaper className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-[-0.025em]">
                Market Story Engine
              </h1>
              {story?.data_quality && (
                <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#F0FDF4] dark:bg-emerald-950/60 text-[#16A34A] dark:text-emerald-400 border border-[#BBF7D0] dark:border-emerald-800/60">
                  <ShieldCheck className="h-3 w-3" />
                  <span>Verified: {story.data_quality}</span>
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] mt-0.5">
              Evidence-backed explanation of what happened in the Indian stock market, why sectors moved, and supporting filings.
            </p>
          </div>
        </div>

        {/* Mode Tabs & Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-[#F1F5F9] dark:bg-[#090E1A] p-1 border border-[#E6EAF2] dark:border-[#1E2C45]">
            {[
              { id: "PRE_MARKET", label: "Pre-Market" },
              { id: "INTRADAY", label: "Intraday" },
              { id: "EOD", label: "End of Day" }
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setStoryMode(m.id as any)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                  storyMode === m.id
                    ? "bg-white dark:bg-[#17233B] text-[#0F172A] dark:text-[#F8FAFC] shadow-[0_1px_2px_rgba(15,23,42,0.08)]"
                    : "text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            aria-label="Select historical trading date"
            className="rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#F8FAFC] dark:bg-[#090E1A] px-3.5 py-1.5 text-xs text-[#0F172A] dark:text-[#F8FAFC]"
          />

          <button
            type="button"
            onClick={() => loadStory(storyMode, selectedDate, true)}
            disabled={loading}
            className="syncliq-btn-primary inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-semibold disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh Story</span>
          </button>
        </div>
      </div>

      {/* Notices: AI Unavailable or Holiday/Market Closed Status */}
      {story?.intraday_unavailable_reason && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/30 p-3.5 flex items-start space-x-2.5 text-xs text-amber-800 dark:text-amber-300">
          <Clock className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <strong>Historical Session Notice:</strong> {story.intraday_unavailable_reason}
          </div>
        </div>
      )}

      {story && aiStatus.ai_available === false && (
        <div className="rounded-xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-[#EEF3FC] dark:bg-[#1A2844] p-3.5 flex items-start space-x-2.5 text-xs text-[#172B4D] dark:text-[#F4F6FB]">
          <AlertTriangle className="h-4 w-4 text-[#315EFB] shrink-0 mt-0.5" />
          <div>
            <strong>Notice:</strong> {aiStatus.unavailable_message || "AI explanation temporarily unavailable. Verified financial data is still accessible."}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="syncliq-card border-[#FDE68A] dark:border-amber-800/50 bg-[#FFFBEB] dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#92400E] dark:text-amber-300">
          <div className="flex items-start space-x-2.5">
            <AlertTriangle className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Market Story backend is waking up or temporarily unreachable</p>
              <p className="opacity-85 mt-0.5">{errorMsg} Cloud instances spin down during inactivity and usually respond within 30–50s.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadStory(storyMode, selectedDate, true)}
            className="rounded-full bg-[#0F172A] text-white px-4 py-1.5 font-semibold shrink-0 hover:bg-[#1E293B] transition cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      )}

      {loading && !story ? (
        <div className="flex flex-col items-center justify-center h-64 rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E]">
          <RefreshCw className="h-7 w-7 animate-spin text-[#315EFB]" />
          <p className="mt-3 text-xs font-medium text-[#667085] dark:text-[#97A3B6]">
            Assembling verified market evidence &amp; generating story...
          </p>
        </div>
      ) : story ? (
        <>
          {/* Section 1: Headline & Market In One Minute */}
          <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 sm:p-6 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#667085] dark:text-[#97A3B6]">
              <div className="flex items-center space-x-2">
                <span className="rounded-md bg-[#EEF3FC] dark:bg-[#1A2844] text-[#315EFB] dark:text-[#4D74FB] px-2 py-0.5 font-bold uppercase tracking-wider">
                  {story.story_mode} STORY • {story.trading_date}
                </span>
                {aiStatus.ai_available && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                    <Sparkles className="h-3 w-3 text-[#315EFB]" />
                    Model: {aiStatus.model_id}
                  </span>
                )}
              </div>
              <span className="font-mono text-[10px]">
                Snapshot: {story.data_snapshot_id} | Generated: {String(story.generation_timestamp).slice(0, 19).replace("T", " ")}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-[#172B4D] dark:text-[#F4F6FB] tracking-tight leading-snug">
              {story.headline}
            </h2>

            <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#315EFB] dark:text-[#4D74FB] mb-1">
                1. Market in One Minute
              </div>
              <p className="text-sm sm:text-base text-[#172B4D] dark:text-[#F4F6FB] leading-relaxed">
                {sections.market_in_one_minute}
              </p>
            </div>
          </div>

          {/* Index Cards & Breadth */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {indexCards.map(({ key, label }) => {
              const item = indices[key];
              if (!item) return null;
              const isPos = (item.pct_change || 0) >= 0;
              return (
                <div
                  key={key}
                  className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#667085] dark:text-[#97A3B6]">
                    <span>{label}</span>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#F5F7FB] dark:bg-[#0B111E]">
                      {item.status || "VERIFIED"}
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-lg font-bold text-[#172B4D] dark:text-[#F4F6FB] tabular-nums">
                    {Number(item.price).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  </div>
                  <div
                    className={`mt-1 inline-flex items-center gap-0.5 text-xs font-mono font-bold ${
                      isPos ? "text-[#14866D] dark:text-emerald-400" : "text-[#D94B50] dark:text-red-400"
                    }`}
                  >
                    {isPos ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                    <span>{isPos ? "+" : ""}{item.pct_change}%</span>
                  </div>
                </div>
              );
            })}

            {/* Market Breadth Card */}
            <div className="col-span-2 lg:col-span-1 rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-4 shadow-sm">
              <div className="text-[11px] font-semibold text-[#667085] dark:text-[#97A3B6]">
                Market Breadth (A/D)
              </div>
              <div className="mt-2 flex items-baseline justify-between font-mono">
                <span className="text-sm font-bold text-[#14866D] dark:text-emerald-400">
                  {breadth.advances ?? 0} Adv
                </span>
                <span className="text-sm font-bold text-[#D94B50] dark:text-red-400">
                  {breadth.declines ?? 0} Dec
                </span>
              </div>
              <div className="mt-2 text-xs text-[#667085] dark:text-[#97A3B6] font-mono">
                Ratio: <strong className="text-[#172B4D] dark:text-[#F4F6FB]">{breadth.advance_decline_ratio ?? "1.0"}</strong>
              </div>
            </div>
          </div>

          {/* Multi-Period Comparisons (Today vs Yesterday, Week vs Week, Month vs Month) */}
          {comparisons?.available && (
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-4 shadow-sm">
              <div className="flex items-center space-x-2 mb-3">
                <Calendar className="h-4 w-4 text-[#315EFB]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#172B4D] dark:text-[#F4F6FB]">
                  NIFTY 50 Historical Period Comparison
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-3 border border-[#E5EAF2] dark:border-[#1F2E47]">
                  <div className="text-[#667085] dark:text-[#97A3B6] font-medium">Today vs Yesterday</div>
                  <div className="mt-1 font-mono font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                    {comparisons.today_vs_yesterday.latest_change_pct > 0 ? "+" : ""}{comparisons.today_vs_yesterday.latest_change_pct}% vs {comparisons.today_vs_yesterday.prior_session_change_pct > 0 ? "+" : ""}{comparisons.today_vs_yesterday.prior_session_change_pct}%
                  </div>
                </div>
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-3 border border-[#E5EAF2] dark:border-[#1F2E47]">
                  <div className="text-[#667085] dark:text-[#97A3B6] font-medium">Current Week vs Prev Week (5D)</div>
                  <div className="mt-1 font-mono font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                    {comparisons.current_week_vs_previous_week.current_5d_return_pct > 0 ? "+" : ""}{comparisons.current_week_vs_previous_week.current_5d_return_pct}% vs {comparisons.current_week_vs_previous_week.previous_5d_return_pct > 0 ? "+" : ""}{comparisons.current_week_vs_previous_week.previous_5d_return_pct}%
                  </div>
                </div>
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-3 border border-[#E5EAF2] dark:border-[#1F2E47]">
                  <div className="text-[#667085] dark:text-[#97A3B6] font-medium">Current Month vs Prev Month (21D)</div>
                  <div className="mt-1 font-mono font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                    {comparisons.current_month_vs_previous_month.current_21d_return_pct > 0 ? "+" : ""}{comparisons.current_month_vs_previous_month.current_21d_return_pct}% vs {comparisons.current_month_vs_previous_month.previous_21d_return_pct > 0 ? "+" : ""}{comparisons.current_month_vs_previous_month.previous_21d_return_pct}%
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Sections 2 & 3: What Happened & Why Did Market Move */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-3">
              <h3 className="text-base font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                2. What Happened Today?
              </h3>
              <p className="text-sm text-[#172B4D] dark:text-[#CBD5E1] leading-relaxed">
                {sections.what_happened_today}
              </p>
              <div className="text-[11px] text-[#667085] dark:text-[#97A3B6] border-t border-[#E5EAF2] dark:border-[#1F2E47] pt-2">
                Breadth Note: {breadth.note}
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-3">
              <h3 className="text-base font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                3. Why Did the Market Move?
              </h3>
              <div className="space-y-2.5 text-xs">
                <div>
                  <span className="font-bold uppercase tracking-wider text-[#14866D] dark:text-emerald-400">
                    Confirmed Events &amp; Verified News
                  </span>
                  <ul className="mt-1 space-y-1 text-[#172B4D] dark:text-[#CBD5E1] list-disc pl-4">
                    {(sections.why_did_market_move?.confirmed_events || []).map((ev: string, idx: number) => (
                      <li key={idx}>{ev}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <span className="font-bold uppercase tracking-wider text-[#315EFB] dark:text-[#4D74FB]">
                    Possible Contributing Factors (Non-Causal Hypotheses)
                  </span>
                  <ul className="mt-1 space-y-1 text-[#667085] dark:text-[#97A3B6] list-disc pl-4">
                    {(sections.why_did_market_move?.possible_contributing_factors || []).map((f: string, idx: number) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Section 4 & 5: Sectors & Clickable Stock Movements -> Stock DNA */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Sector Performance */}
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-3">
              <h3 className="text-base font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                4. Which Sectors Led the Market?
              </h3>
              <p className="text-xs text-[#667085] dark:text-[#97A3B6]">
                {sectorData.narrative}
              </p>
              <div className="space-y-2 pt-1">
                {(sectorData.all_sectors || []).slice(0, 8).map((sec: any) => {
                  const pos = sec.daily_pct >= 0;
                  const barW = Math.min(100, Math.max(8, Math.abs(sec.daily_pct) * 28));
                  return (
                    <div key={sec.code} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[#172B4D] dark:text-[#F4F6FB]">{sec.sector}</span>
                        <span className={`font-mono font-bold ${pos ? "text-[#14866D]" : "text-[#D94B50]"}`}>
                          {pos ? "+" : ""}{sec.daily_pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#F5F7FB] dark:bg-[#0B111E] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${pos ? "bg-[#14866D]" : "bg-[#D94B50]"}`}
                          style={{ width: `${barW}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Important Stock Movements -> Direct Link to Stock DNA */}
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                  5. Important Stock Movements
                </h3>
                <span className="text-[11px] text-[#315EFB] font-medium">
                  Click any stock to view Stock DNA
                </span>
              </div>
              <p className="text-xs text-[#667085] dark:text-[#97A3B6]">
                {stockMoves.narrative}
              </p>
              <div className="divide-y divide-[#E5EAF2] dark:divide-[#1F2E47]">
                {(stockMoves.movers || []).map((m: any) => {
                  const pos = m.pct_change >= 0;
                  return (
                    <button
                      key={m.symbol}
                      type="button"
                      onClick={() => onSelectStock(m.symbol)}
                      className="w-full py-2.5 flex items-center justify-between text-left hover:bg-[#F5F7FB] dark:hover:bg-[#19253C] px-2 rounded-lg transition"
                    >
                      <div>
                        <div className="text-xs font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                          {m.symbol}{" "}
                          <span className="font-normal text-[11px] text-[#667085] dark:text-[#97A3B6]">
                            ({m.sector})
                          </span>
                        </div>
                        {!isBeginner && (
                          <div className="text-[10px] font-mono text-[#667085] dark:text-[#97A3B6]">
                            Est. Index Impact: {m.estimated_nifty_point_impact > 0 ? "+" : ""}{m.estimated_nifty_point_impact} pts | Vol: {Number(m.volume).toLocaleString()}
                          </div>
                        )}
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-xs font-bold text-[#172B4D] dark:text-[#F4F6FB]">₹{m.close}</div>
                        <div className={`text-[11px] font-bold ${pos ? "text-[#14866D]" : "text-[#D94B50]"}`}>
                          {pos ? "+" : ""}{m.pct_change}%
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sections 6, 7 & 8: Institutional Activity, Watch Next, Bullish/Bearish Scenarios */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* 6. Institutional Activity */}
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-3">
              <div className="flex items-center space-x-2">
                <Landmark className="h-4 w-4 text-[#315EFB]" />
                <h3 className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                  6. Institutional Activity (FII/DII)
                </h3>
              </div>
              <p className="text-xs text-[#667085] dark:text-[#97A3B6]">
                Reporting Date: <strong className="text-[#172B4D] dark:text-[#F4F6FB]">{inst.latest_session?.date}</strong>
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-3 border border-[#E5EAF2] dark:border-[#1F2E47]">
                  <div className="text-[10px] text-[#667085]">FII Net Flow</div>
                  <div className={`font-bold text-sm ${(inst.latest_session?.fii_net || 0) >= 0 ? "text-[#14866D]" : "text-[#D94B50]"}`}>
                    ₹{inst.latest_session?.fii_net} Cr
                  </div>
                </div>
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-3 border border-[#E5EAF2] dark:border-[#1F2E47]">
                  <div className="text-[10px] text-[#667085]">DII Net Flow</div>
                  <div className={`font-bold text-sm ${(inst.latest_session?.dii_net || 0) >= 0 ? "text-[#14866D]" : "text-[#D94B50]"}`}>
                    ₹{inst.latest_session?.dii_net} Cr
                  </div>
                </div>
              </div>
              <p className="text-xs text-[#172B4D] dark:text-[#CBD5E1]">{inst.narrative}</p>
            </div>

            {/* 7. What to Watch Next */}
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                7. What Should We Watch Next?
              </h3>
              <ul className="space-y-2 text-xs text-[#172B4D] dark:text-[#CBD5E1] list-disc pl-4">
                {(sections.what_to_watch_next || []).map((w: string, i: number) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate("research-copilot")}
                  className="mt-2 inline-flex items-center space-x-1.5 text-xs font-semibold text-[#315EFB] hover:underline"
                >
                  <Bot className="h-3.5 w-3.5" />
                  <span>Ask AI Copilot about today&apos;s market drivers</span>
                </button>
              )}
            </div>

            {/* 8. Bullish & Bearish Scenarios */}
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                8. Alternative Market Scenarios
              </h3>
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50 dark:bg-emerald-950/20 p-3 text-xs space-y-1">
                <div className="flex items-center space-x-1 font-bold text-[#14866D] dark:text-emerald-400">
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>Bullish Case Condition</span>
                </div>
                <p className="text-[#172B4D] dark:text-[#CBD5E1]">{scenarios.bullish?.condition}</p>
                <p className="text-[11px] text-[#667085] dark:text-[#97A3B6]">Invalidation: {scenarios.bullish?.invalidation}</p>
              </div>
              <div className="rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/20 p-3 text-xs space-y-1">
                <div className="flex items-center space-x-1 font-bold text-[#D94B50] dark:text-red-400">
                  <TrendingDown className="h-3.5 w-3.5" />
                  <span>Bearish Case Condition</span>
                </div>
                <p className="text-[#172B4D] dark:text-[#CBD5E1]">{scenarios.bearish?.condition}</p>
                <p className="text-[11px] text-[#667085] dark:text-[#97A3B6]">Invalidation: {scenarios.bearish?.invalidation}</p>
              </div>
            </div>
          </div>

          {/* Historical Stories Archive & Source References */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Historical Stories */}
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-3">
              <div className="flex items-center space-x-2">
                <Layers className="h-4 w-4 text-[#315EFB]" />
                <h3 className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                  Saved Historical Market Stories
                </h3>
              </div>
              {history.length === 0 ? (
                <p className="text-xs text-[#667085]">Daily market stories will accumulate here automatically.</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {history.map((h) => (
                    <button
                      key={h.story_id}
                      type="button"
                      onClick={() => {
                        setStoryMode(h.story_mode);
                        setSelectedDate(h.trading_date);
                      }}
                      className="w-full text-left rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-3 hover:border-[#315EFB] transition"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#667085]">
                        <span className="font-bold text-[#315EFB]">{h.story_mode} • {h.trading_date}</span>
                        <span>{h.validation_status}</span>
                      </div>
                      <div className="text-xs font-semibold text-[#172B4D] dark:text-[#F4F6FB] mt-1 line-clamp-1">
                        {h.headline}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Expandable Source References */}
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-3">
              <button
                type="button"
                onClick={() => setShowSources((s) => !s)}
                className="w-full flex items-center justify-between text-left"
              >
                <span className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                  Source References &amp; Verified Documents ({(story.source_references || []).length})
                </span>
                {showSources ? <ChevronUp className="h-4 w-4 text-[#667085]" /> : <ChevronDown className="h-4 w-4 text-[#667085]" />}
              </button>

              {(showSources || !isBeginner) && (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {(story.source_references || []).map((src: any, idx: number) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2.5 text-xs flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-[#172B4D] dark:text-[#F4F6FB]">{src.document_title}</div>
                        <div className="text-[11px] text-[#667085] dark:text-[#97A3B6]">
                          {src.source_name} • Date: {src.publication_date}
                        </div>
                      </div>
                      {src.url && (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#315EFB] hover:underline shrink-0 inline-flex items-center space-x-1"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
