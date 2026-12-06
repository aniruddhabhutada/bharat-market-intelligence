"use client";

import React, { useEffect, useState } from "react";
import {
  Landmark,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  ArrowRight,
  ChevronRight,
  BookOpen,
  Search,
  Laptop,
  Car,
  Pill,
  Zap,
  ShoppingCart,
  Heart,
  Newspaper,
  Dna,
  FileSpreadsheet,
  Bot,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Sparkles,
  CheckCircle2,
  LucideIcon
} from "lucide-react";
import { api } from "@/lib/api";
import { FinancialChart } from "../charts/FinancialChart";
import { useExperienceMode } from "@/context/ExperienceModeContext";
import { ExplainThis } from "@/components/ui/ExplainThis";

interface DashboardViewProps {
  onSelectStock: (symbol: string) => void;
  onNavigate: (view: any) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onSelectStock, onNavigate }) => {
  const { isBeginner } = useExperienceMode();

  const [indices, setIndices] = useState<any[]>([]);
  const [fiiDii, setFiiDii] = useState<any>(null);
  const [chartData, setChartData] = useState<any[]>([]);
  const [selectedChartSym, setSelectedChartSym] = useState("RELIANCE");
  const [news, setNews] = useState<any[]>([]);
  const [marketStory, setMarketStory] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const [idxRes, fdRes, chartRes, newsRes, storyRes] = await Promise.allSettled([
        api.getIndices(),
        api.getFiiDii(5),
        api.getChart("RELIANCE", 60),
        api.getNews(4),
        api.getMarketStory("EOD", isBeginner ? "simple" : "advanced")
      ]);

      if (idxRes.status === "fulfilled") setIndices(idxRes.value);
      if (fdRes.status === "fulfilled") setFiiDii(fdRes.value);
      if (chartRes.status === "fulfilled") setChartData(chartRes.value.candles || []);
      if (newsRes.status === "fulfilled") setNews(newsRes.value || []);
      if (storyRes.status === "fulfilled") setMarketStory(storyRes.value);
    } catch (e) {
      console.error("Dashboard data load error:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChartChange = async (sym: string) => {
    setSelectedChartSym(sym);
    try {
      const res = await api.getChart(sym, 60);
      setChartData(res.candles || []);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      onSelectStock(searchQuery.trim().toUpperCase());
    }
  };

  const nifty = indices.find((i) => i.symbol === "NIFTY" || i.name?.includes("NIFTY 50"));
  const bankNifty = indices.find((i) => i.symbol === "BANKNIFTY" || i.name?.includes("BANK"));
  const sensex = indices.find((i) => i.symbol === "SENSEX");
  const vix = indices.find((i) => i.symbol === "INDIAVIX" || i.name?.includes("VIX"));

  const benchmarkCards = [
    {
      term: "NIFTY 50",
      label: "NIFTY 50",
      exchange: "NSE Spot",
      data: nifty,
      defaultVal: 25144.3,
      defaultChg: -155.05,
      defaultPct: -0.61
    },
    {
      term: "BANK NIFTY",
      label: "BANK NIFTY",
      exchange: "NSE Spot",
      data: bankNifty,
      defaultVal: 61034.1,
      defaultChg: -484.4,
      defaultPct: -0.79
    },
    {
      term: "SENSEX",
      label: "BSE SENSEX",
      exchange: "BSE Spot",
      data: sensex,
      defaultVal: 81592.45,
      defaultChg: -318.55,
      defaultPct: -0.39
    },
    {
      term: "INDIA VIX",
      label: "INDIA VIX",
      exchange: "Volatility",
      data: vix,
      defaultVal: 15.5,
      defaultChg: -1.12,
      defaultPct: -6.74,
      isVix: true
    }
  ];

  const featuredOpportunities = [
    {
      symbol: "RELIANCE",
      name: "Reliance Industries",
      sector: "Energy & Retail",
      price: 1339.7,
      pct: "+0.72%",
      isUp: true,
      tag: "Large-Cap Core",
      avatar: "RE",
      thesis: "Stable retail operating cash flows and steady telecom ARPU expansion.",
      risk: "Refining margin compression and capex intensity."
    },
    {
      symbol: "TCS",
      name: "Tata Consultancy Services",
      sector: "IT Services",
      price: 4150.0,
      pct: "+1.15%",
      isUp: true,
      tag: "ROCE 48%",
      avatar: "TC",
      thesis: "Zero net debt, high payout ratio, and resilient cloud migration pipeline.",
      risk: "Global enterprise discretionary IT spend deferrals."
    },
    {
      symbol: "HDFCBANK",
      name: "HDFC Bank Limited",
      sector: "Banking & Finance",
      price: 1760.0,
      pct: "-0.38%",
      isUp: false,
      tag: "Credit Benchmark",
      avatar: "HD",
      thesis: "Broad deposit franchise growth and corporate loan book recovery.",
      risk: "Net interest margin pressure during deposit competition."
    }
  ];

  const friendlySectors: { name: string; icon: LucideIcon; change: string; isUp: boolean; desc: string }[] = [
    { name: "Banking", icon: Landmark, change: "+0.64%", isUp: true, desc: "Private & PSU lenders" },
    { name: "IT Services", icon: Laptop, change: "+1.12%", isUp: true, desc: "Software exporters" },
    { name: "Automobiles", icon: Car, change: "+0.45%", isUp: true, desc: "OEMs & EV mobility" },
    { name: "Pharma", icon: Pill, change: "-0.28%", isUp: false, desc: "Formulations & care" },
    { name: "Energy", icon: Zap, change: "+0.31%", isUp: true, desc: "Oil, power & grid" },
    { name: "FMCG", icon: ShoppingCart, change: "-0.15%", isUp: false, desc: "Consumer staples" }
  ];

  return (
    <div className="w-full">
      {/* ═══════════════════════════════════════════════════════════════════
          1. SYNCLIQ CENTERED HERO SECTION
      ═══════════════════════════════════════════════════════════════════ */}
      <section className="relative overflow-hidden pt-12 pb-10 sm:pt-16 sm:pb-14 px-4 sm:px-6 lg:px-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-[340px] w-[720px] rounded-full bg-[#2668FF]/10 blur-3xl dark:bg-[#4D84FF]/15"
        />

        <div className="relative mx-auto max-w-4xl text-center">
          {/* Announcement Pill */}
          <button
            type="button"
            onClick={() => onNavigate("market-story")}
            className="inline-flex items-center space-x-2 rounded-full border border-[#DCE6FF] dark:border-[#274072] bg-white dark:bg-[#121B2E] px-3 py-1 text-xs font-medium text-[#475569] dark:text-[#94A3B8] shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-[#2668FF] transition cursor-pointer"
          >
            <span className="rounded-full bg-[#2668FF] px-2 py-0.5 text-[10px] font-bold text-white">
              New
            </span>
            <span>AI Intelligence 2.0 is live across NSE &amp; BSE</span>
            <ArrowRight className="h-3 w-3 text-[#2668FF]" />
          </button>

          {/* Editorial Hero Title */}
          <h1 className="mt-6 text-4xl sm:text-5xl lg:text-[62px] font-bold tracking-[-0.035em] text-[#0F172A] dark:text-[#F8FAFC] leading-[1.08]">
            Run your Indian equity research from one calm dashboard.
          </h1>

          {/* Subtitle */}
          <p className="mt-5 mx-auto max-w-2xl text-base sm:text-[18px] text-[#475569] dark:text-[#94A3B8] leading-relaxed font-normal">
            Bharat Market Intelligence connects verified NSE/BSE prices, 5-dimension Stock DNA profiles, quarterly filings and evidence-backed AI narratives in one place.
          </p>

          {/* Dual Centered CTA Row */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate("market-story")}
              className="syncliq-btn-primary inline-flex items-center space-x-2 px-6 py-3 text-sm font-semibold cursor-pointer"
            >
              <span>Read Today&apos;s Market Story</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate("research-copilot")}
              className="inline-flex items-center space-x-2 rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] px-6 py-3 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-[#DCE6FF] hover:text-[#2668FF] transition cursor-pointer"
            >
              <Bot className="h-4 w-4 text-[#2668FF]" />
              <span>Ask Research Copilot</span>
            </button>
          </div>

          {/* Search Pill Bar */}
          <form onSubmit={handleSearchSubmit} className="mt-7 mx-auto max-w-lg">
            <div className="relative flex items-center rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] p-1.5 shadow-[0_2px_6px_rgba(15,23,42,0.04),0_12px_24px_-8px_rgba(15,23,42,0.06)] focus-within:border-[#2668FF]">
              <Search className="ml-3.5 h-4 w-4 text-[#94A3B8] shrink-0" />
              <input
                type="text"
                placeholder="Search any NSE stock (e.g. RELIANCE, TCS, HDFCBANK)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 bg-transparent px-3 py-1.5 text-xs sm:text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none border-0!"
              />
              <button
                type="submit"
                className="rounded-full bg-[#0F172A] dark:bg-[#2668FF] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B] transition cursor-pointer shrink-0"
              >
                Analyse
              </button>
            </div>
          </form>

          {/* Trust & Quick Tickers Subtext */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span className="inline-flex items-center space-x-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
              <span>Verified Exchange Data</span>
            </span>
            <span>·</span>
            <span>Simple &amp; Advanced Views</span>
            <span>·</span>
            <div className="inline-flex items-center space-x-1.5">
              <span>Quick jump:</span>
              {["RELIANCE", "TCS", "HDFCBANK", "INFY"].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => onSelectStock(sym)}
                  className="font-mono font-semibold text-[#2668FF] hover:underline cursor-pointer"
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ═════════════════════════════════════════════════════════════════
            2. SYNCLIQ FLOATING PRODUCT SHOWCASE WINDOW (LIVE DATA!)
        ═════════════════════════════════════════════════════════════════ */}
        <div className="relative mx-auto mt-10 max-w-[1160px] rounded-[24px] border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] p-3 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.05),0_12px_24px_-8px_rgba(15,23,42,0.10),0_40px_72px_-32px_rgba(38,104,255,0.28)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Showcase Mini Workspace Sidebar Preview */}
            <div className="hidden lg:flex lg:col-span-3 flex-col justify-between rounded-2xl bg-[#FAFAFA] dark:bg-[#090E1A] border border-[#E6EAF2] dark:border-[#1E2C45] p-4">
              <div className="space-y-4">
                <div className="flex items-center space-x-2 px-2">
                  <div className="h-6 w-6 rounded-lg bg-[#2668FF] text-white flex items-center justify-center text-xs font-bold">
                    भ
                  </div>
                  <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Research Desk
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">
                    AI Modules
                  </div>
                  {[
                    { id: "market-story", label: "Market Story", icon: Newspaper, badge: "Live" },
                    { id: "stock-dna", label: "Stock DNA", icon: Dna },
                    { id: "earnings-intelligence", label: "Earnings Intel", icon: FileSpreadsheet },
                    { id: "research-copilot", label: "AI Copilot", icon: Bot },
                    { id: "screener", label: "Stock Screener", icon: SlidersHorizontal },
                    { id: "fiidii", label: "FII / DII Flows", icon: TrendingUp },
                  ].map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onNavigate(item.id)}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition cursor-pointer ${
                          idx === 0
                            ? "bg-[#F3F6FF] dark:bg-[#16233E] text-[#2668FF] font-semibold"
                            : "text-[#475569] dark:text-[#94A3B8] hover:bg-white dark:hover:bg-[#121B2E] hover:text-[#0F172A]"
                        }`}
                      >
                        <span className="flex items-center space-x-2">
                          <Icon className="h-3.5 w-3.5" />
                          <span>{item.label}</span>
                        </span>
                        {item.badge && (
                          <span className="rounded-full bg-[#2668FF] px-1.5 py-0.5 text-[9px] text-white font-semibold">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#121B2E] border border-[#E6EAF2] dark:border-[#1E2C45] p-3 space-y-2">
                <div className="text-[11px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  Full Institutional Terminal
                </div>
                <p className="text-[10.5px] text-[#64748B] leading-snug">
                  Access all 16 sector maps, technical indicators &amp; watchlists.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate("live")}
                  className="w-full rounded-full bg-[#0F172A] dark:bg-[#2668FF] py-1.5 text-[11px] font-semibold text-white hover:bg-[#1E293B] transition cursor-pointer"
                >
                  Launch Workspace
                </button>
              </div>
            </div>

            {/* Right Interactive Live Dashboard Canvas */}
            <div className="lg:col-span-9 space-y-4">
              {/* Top Greeting & Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <div>
                  <div className="text-[11px] text-[#94A3B8] font-medium">
                    NSE &amp; BSE Live Session
                  </div>
                  <h2 className="text-base sm:text-lg font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                    Indian Market Overview
                  </h2>
                </div>

                <div className="flex items-center space-x-2">
                  <div className="inline-flex rounded-full bg-[#F8FAFC] dark:bg-[#090E1A] p-0.5 border border-[#E6EAF2] dark:border-[#1E2C45]">
                    {["RELIANCE", "TCS", "HDFCBANK", "NIFTY"].map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => handleChartChange(sym)}
                        className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition cursor-pointer ${
                          selectedChartSym === sym
                            ? "bg-white dark:bg-[#17233B] text-[#2668FF] shadow-xs"
                            : "text-[#64748B] hover:text-[#0F172A]"
                        }`}
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={loadData}
                    disabled={loading}
                    className="rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] p-1.5 text-[#64748B] hover:text-[#2668FF] transition cursor-pointer"
                    title="Refresh live data"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#2668FF]" : ""}`} />
                  </button>
                </div>
              </div>

              {/* 4 Live Index KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {benchmarkCards.map((card, i) => {
                  const val = card.data?.price || card.defaultVal;
                  const chg = card.data?.change !== undefined ? card.data.change : card.defaultChg;
                  const pct = card.data?.pct_change !== undefined ? card.data.pct_change : card.defaultPct;
                  const isPos = chg >= 0;

                  return (
                    <div
                      key={i}
                      onClick={() => onNavigate("indices")}
                      className="rounded-2xl border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#FAFAFA] dark:bg-[#0F1627] p-3.5 hover:bg-white dark:hover:bg-[#17233B] hover:border-[#DCE6FF] transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        <span className="font-medium">{card.label}</span>
                        <span
                          className={`font-mono font-semibold text-[10.5px] px-1.5 py-0.5 rounded-full ${
                            card.isVix
                              ? isPos ? "bg-[#FFFBEB] text-[#B45309]" : "bg-[#F0FDF4] text-[#16A34A]"
                              : isPos ? "bg-[#F0FDF4] text-[#16A34A]" : "bg-[#FEF2F2] text-[#DC2626]"
                          }`}
                        >
                          {pct > 0 ? `+${pct.toFixed(2)}` : pct.toFixed(2)}%
                        </span>
                      </div>
                      <div className="mt-2 font-mono text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums tracking-[-0.02em]">
                        {val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#94A3B8]">{card.exchange}</div>
                    </div>
                  );
                })}
              </div>

              {/* Chart + Right Summary Feed */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-8 rounded-2xl border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#FAFAFA]/60 dark:bg-[#0F1627] p-3.5">
                  <div className="flex items-center justify-between mb-2 px-1">
                    <div>
                      <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {selectedChartSym} Price Action (60D)
                      </span>
                      <span className="ml-2 text-[10.5px] text-[#94A3B8]">
                        Candlestick &amp; Volume
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectStock(selectedChartSym)}
                      className="text-[11px] font-semibold text-[#2668FF] hover:underline cursor-pointer"
                    >
                      Open Dossier &rarr;
                    </button>
                  </div>
                  <FinancialChart symbol={selectedChartSym} candles={chartData} height={240} />
                </div>

                {/* Right Mini Feed: Institutional & Stock DNA */}
                <div className="md:col-span-4 space-y-3">
                  <div className="rounded-2xl border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#FAFAFA] dark:bg-[#0F1627] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        Institutional Activity
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate("fiidii")}
                        className="text-[10.5px] font-semibold text-[#2668FF] hover:underline cursor-pointer"
                      >
                        Ledger
                      </button>
                    </div>
                    {fiiDii?.latest_session ? (
                      <div className="space-y-1.5 text-xs font-mono">
                        <div className="flex items-center justify-between rounded-xl bg-white dark:bg-[#121B2E] px-3 py-2 border border-[#E6EAF2] dark:border-[#1E2C45]">
                          <span className="text-[#64748B]">FII Net</span>
                          <span className={`font-bold ${fiiDii.latest_session.fii_net >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"}`}>
                            {fiiDii.latest_session.fii_net > 0 ? "+" : ""}₹{fiiDii.latest_session.fii_net.toLocaleString()} Cr
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-xl bg-white dark:bg-[#121B2E] px-3 py-2 border border-[#E6EAF2] dark:border-[#1E2C45]">
                          <span className="text-[#64748B]">DII Net</span>
                          <span className={`font-bold ${fiiDii.latest_session.dii_net >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"}`}>
                            {fiiDii.latest_session.dii_net > 0 ? "+" : ""}₹{fiiDii.latest_session.dii_net.toLocaleString()} Cr
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#94A3B8]">Syncing daily FII/DII cash flows...</p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#FAFAFA] dark:bg-[#0F1627] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        Stock DNA Snapshots
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate("stock-dna")}
                        className="text-[10.5px] font-semibold text-[#2668FF] hover:underline cursor-pointer"
                      >
                        Compare
                      </button>
                    </div>
                    <div className="space-y-2 text-[11px]">
                      {[
                        { s: "TCS", score: 84, tone: "bg-[#16A34A]" },
                        { s: "RELIANCE", score: 78, tone: "bg-[#2668FF]" },
                        { s: "HDFCBANK", score: 74, tone: "bg-[#2668FF]" }
                      ].map((row) => (
                        <div
                          key={row.s}
                          onClick={() => onSelectStock(row.s)}
                          className="cursor-pointer group"
                        >
                          <div className="flex justify-between font-mono font-medium mb-1">
                            <span className="text-[#0F172A] dark:text-[#F8FAFC] group-hover:text-[#2668FF]">{row.s}</span>
                            <span className="text-[#475569] dark:text-[#94A3B8]">{row.score}/100</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#E6EAF2] dark:bg-[#1E2C45] overflow-hidden">
                            <div className={`h-full rounded-full ${row.tone}`} style={{ width: `${row.score}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          3. TRUSTED MARKET INFRASTRUCTURE STRIP
      ═══════════════════════════════════════════════════════════════════ */}
      <section className="border-y border-[#E6EAF2] dark:border-[#1E2C45] bg-white/70 dark:bg-[#121B2E]/50 py-6 px-4">
        <div className="mx-auto max-w-[1160px] text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#94A3B8]">
            Verified Data Foundation Across Indian Capital Markets
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-10 gap-y-3 text-sm font-semibold text-[#475569] dark:text-[#94A3B8]">
            <span>NSE India Spot</span>
            <span>BSE Sensex</span>
            <span>SEBI Corporate Filings</span>
            <span>Quarterly 10-Q Results</span>
            <span>NIFTY 500 Universe</span>
            <span>Groq Llama 3.3 AI</span>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          4. FOUR CONNECTED AI INTELLIGENCE ENGINES (SYNCLIQ BENTO)
      ═══════════════════════════════════════════════════════════════════ */}
      <section className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8 py-14 space-y-10">
        <div className="text-center max-w-2xl mx-auto">
          <span className="inline-block rounded-full bg-[#F3F6FF] dark:bg-[#16233E] border border-[#DCE6FF] dark:border-[#274072] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#2668FF] dark:text-[#4D84FF]">
            AI Intelligence Suite
          </span>
          <h2 className="mt-3 text-2xl sm:text-4xl font-bold tracking-[-0.03em] text-[#0F172A] dark:text-[#F8FAFC]">
            Everything you need to analyse companies without spreadsheets.
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-[#475569] dark:text-[#94A3B8]">
            Four integrated research engines anchored strictly to verified financial calculations and exchange filings.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Market Story */}
          <div
            onClick={() => onNavigate("market-story")}
            className="syncliq-card syncliq-card-hover p-6 sm:p-7 cursor-pointer flex flex-col justify-between space-y-5"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="h-10 w-10 rounded-xl bg-[#F3F6FF] dark:bg-[#16233E] text-[#2668FF] flex items-center justify-center border border-[#DCE6FF]">
                  <Newspaper className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-[#F8FAFC] dark:bg-[#0F1627] border border-[#E6EAF2] dark:border-[#1E2C45] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B]">
                  Pre-Market · Intraday · EOD
                </span>
              </div>
              <h3 className="text-lg font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                Market Story Engine
              </h3>
              <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
                {marketStory?.headline ||
                  "Clear daily explanations of why NIFTY, SENSEX, sectors and key stocks moved — separating confirmed catalysts from market noise."}
              </p>
            </div>
            <div className="rounded-2xl bg-[#FAFAFA] dark:bg-[#0F1627] border border-[#E6EAF2] dark:border-[#1E2C45] p-3.5 text-xs text-[#475569] dark:text-[#94A3B8]">
              <span className="font-semibold text-[#2668FF]">Live Summary: </span>
              {marketStory?.sections?.market_in_one_minute ||
                "Click to view verified benchmark deltas, market breadth and institutional cash flows."}
            </div>
          </div>

          {/* Card 2: Stock DNA */}
          <div
            onClick={() => onNavigate("stock-dna")}
            className="syncliq-card syncliq-card-hover p-6 sm:p-7 cursor-pointer flex flex-col justify-between space-y-5"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="h-10 w-10 rounded-xl bg-[#F3F6FF] dark:bg-[#16233E] text-[#2668FF] flex items-center justify-center border border-[#DCE6FF]">
                  <Dna className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-[#F8FAFC] dark:bg-[#0F1627] border border-[#E6EAF2] dark:border-[#1E2C45] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B]">
                  5-Axis Profile · 0–100 Scale
                </span>
              </div>
              <h3 className="text-lg font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                Stock DNA &amp; Peer Comparison
              </h3>
              <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
                Compare up to 5 Indian stocks across Business Quality, Growth, Valuation, Momentum and Risk Resilience side by side.
              </p>
            </div>
            <div className="rounded-2xl bg-[#FAFAFA] dark:bg-[#0F1627] border border-[#E6EAF2] dark:border-[#1E2C45] p-3.5 grid grid-cols-5 gap-2 text-center text-[10.5px]">
              {[
                { k: "Quality", v: 86 },
                { k: "Growth", v: 74 },
                { k: "Value", v: 68 },
                { k: "Trend", v: 79 },
                { k: "Safety", v: 88 }
              ].map((m) => (
                <div key={m.k} className="rounded-xl bg-white dark:bg-[#121B2E] p-2 border border-[#E6EAF2] dark:border-[#1E2C45]">
                  <div className="font-mono font-bold text-[#2668FF]">{m.v}</div>
                  <div className="text-[#64748B] truncate mt-0.5">{m.k}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Card 3: Earnings Intelligence */}
          <div
            onClick={() => onNavigate("earnings-intelligence")}
            className="syncliq-card syncliq-card-hover p-6 sm:p-7 cursor-pointer flex flex-col justify-between space-y-5"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="h-10 w-10 rounded-xl bg-[#F3F6FF] dark:bg-[#16233E] text-[#2668FF] flex items-center justify-center border border-[#DCE6FF]">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-[#F8FAFC] dark:bg-[#0F1627] border border-[#E6EAF2] dark:border-[#1E2C45] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B]">
                  Consolidated &amp; PDF Upload
                </span>
              </div>
              <h3 className="text-lg font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                Earnings Intelligence
              </h3>
              <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
                Track quarterly revenue, net margins, EPS trends YoY/QoQ or upload a quarterly result PDF for instant automated extraction.
              </p>
            </div>
            <div className="rounded-2xl bg-[#FAFAFA] dark:bg-[#0F1627] border border-[#E6EAF2] dark:border-[#1E2C45] p-3.5 flex items-center justify-between text-xs font-mono">
              <span className="text-[#475569] dark:text-[#94A3B8]">Quarterly Filings Check</span>
              <span className="rounded-full bg-[#F0FDF4] text-[#16A34A] px-2.5 py-0.5 font-semibold">
                YoY &amp; QoQ Verified
              </span>
            </div>
          </div>

          {/* Card 4: AI Research Copilot */}
          <div
            onClick={() => onNavigate("research-copilot")}
            className="syncliq-card syncliq-card-hover p-6 sm:p-7 cursor-pointer flex flex-col justify-between space-y-5"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="h-10 w-10 rounded-xl bg-[#F3F6FF] dark:bg-[#16233E] text-[#2668FF] flex items-center justify-center border border-[#DCE6FF]">
                  <Bot className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-[#F8FAFC] dark:bg-[#0F1627] border border-[#E6EAF2] dark:border-[#1E2C45] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B]">
                  RAG + Citation Sources
                </span>
              </div>
              <h3 className="text-lg font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                AI Research Copilot
              </h3>
              <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
                Ask plain-English questions about profitability, debt, cash flows or risks — every number grounded in verified company data.
              </p>
            </div>
            <div className="rounded-2xl bg-[#FAFAFA] dark:bg-[#0F1627] border border-[#E6EAF2] dark:border-[#1E2C45] p-3.5 text-xs text-[#0F172A] dark:text-[#F8FAFC]">
              &ldquo;Is TCS generating free cash flow relative to net profit?&rdquo; &rarr;
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          5. SECTOR LEADERS + CURATED RESEARCH STOCKS
      ═══════════════════════════════════════════════════════════════════ */}
      <section className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8 py-6 space-y-10">
        {/* Sectors */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                Sector Rotation
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8]">
                Industry groups moving across Indian exchanges today
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("sectors")}
              className="text-xs font-semibold text-[#2668FF] hover:underline flex items-center space-x-1 cursor-pointer"
            >
              <span>All 16 Sectors</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {friendlySectors.map((sec, idx) => {
              const Icon = sec.icon;
              return (
                <div
                  key={idx}
                  onClick={() => onNavigate("sectors")}
                  className="syncliq-card syncliq-card-hover p-4 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-8 w-8 rounded-xl bg-[#F3F6FF] dark:bg-[#16233E] flex items-center justify-center text-[#2668FF]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span
                      className={`text-[11px] font-semibold font-mono px-2 py-0.5 rounded-full ${
                        sec.isUp ? "bg-[#F0FDF4] text-[#16A34A]" : "bg-[#FEF2F2] text-[#DC2626]"
                      }`}
                    >
                      {sec.change}
                    </span>
                  </div>
                  <h3 className="font-semibold text-sm text-[#0F172A] dark:text-[#F8FAFC] mt-3">
                    {sec.name}
                  </h3>
                  <p className="text-[11px] text-[#94A3B8] line-clamp-1 mt-0.5">{sec.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Curated Stocks */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                Featured Equity Dossiers
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8]">
                Educational company research profiles — not investment advice
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("screener")}
              className="text-xs font-semibold text-[#2668FF] hover:underline flex items-center space-x-1 cursor-pointer"
            >
              <span>Run Screener</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {featuredOpportunities.map((opp, idx) => (
              <div
                key={idx}
                className="syncliq-card syncliq-card-hover p-5 flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="h-10 w-10 rounded-xl bg-[#F3F6FF] dark:bg-[#16233E] text-[#2668FF] border border-[#DCE6FF] flex items-center justify-center font-bold text-xs">
                        {opp.avatar}
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-[#0F172A] dark:text-[#F8FAFC]">
                          {opp.symbol}
                        </h3>
                        <p className="text-xs text-[#475569] dark:text-[#94A3B8]">{opp.name}</p>
                      </div>
                    </div>
                    <span className="text-[10.5px] font-medium px-2.5 py-0.5 rounded-full bg-[#F3F6FF] dark:bg-[#16233E] text-[#2668FF]">
                      {opp.tag}
                    </span>
                  </div>

                  <div className="mt-4 flex items-baseline justify-between">
                    <span className="text-xl font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                      ₹{opp.price.toFixed(2)}
                    </span>
                    <span
                      className={`text-xs font-semibold font-mono px-2.5 py-0.5 rounded-full ${
                        opp.isUp ? "bg-[#F0FDF4] text-[#16A34A]" : "bg-[#FEF2F2] text-[#DC2626]"
                      }`}
                    >
                      {opp.pct}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2 text-xs">
                    <div className="rounded-xl bg-[#FAFAFA] dark:bg-[#0F1627] p-3 border border-[#E6EAF2] dark:border-[#1E2C45]">
                      <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">Thesis: </span>
                      <span className="text-[#475569] dark:text-[#94A3B8]">{opp.thesis}</span>
                    </div>
                    <div className="rounded-xl bg-[#FFFBEB] dark:bg-amber-950/20 p-3 border border-[#FDE68A]/70 text-[#B45309] dark:text-amber-300">
                      <span className="font-semibold">Risk: </span>
                      <span>{opp.risk}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E6EAF2] dark:border-[#1E2C45] flex items-center justify-between">
                  <span className="text-[11px] text-[#94A3B8]">{opp.sector}</span>
                  <button
                    type="button"
                    onClick={() => onSelectStock(opp.symbol)}
                    className="syncliq-btn-primary px-4 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    View Dossier &rarr;
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          6. EXCHANGE FILINGS & LEARNING METRICS STRIP
      ═══════════════════════════════════════════════════════════════════ */}
      <section className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="syncliq-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E6EAF2] dark:border-[#1E2C45] pb-3.5">
            <div>
              <h2 className="text-base font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                Important Market Filings &amp; Wires
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Official corporate announcements and macroeconomic headlines
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("news")}
              className="text-xs font-semibold text-[#2668FF] hover:underline cursor-pointer"
            >
              All Filings &rarr;
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {news.length === 0 ? (
              <p className="text-xs text-[#94A3B8] py-4">Fetching verified exchange disclosures...</p>
            ) : (
              news.map((item, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#FAFAFA] dark:bg-[#0F1627] p-4 space-y-2 hover:border-[#DCE6FF] hover:bg-white transition"
                >
                  <div className="flex items-center justify-between text-[10.5px] text-[#94A3B8]">
                    <span className="font-semibold bg-white dark:bg-[#121B2E] px-2.5 py-0.5 rounded-full border border-[#E6EAF2] text-[#0F172A] dark:text-[#F8FAFC]">
                      {item.source || "Official Wire"}
                    </span>
                    <span>{item.category || "Economy"}</span>
                  </div>
                  <h4 className="font-semibold text-sm text-[#0F172A] dark:text-[#F8FAFC] line-clamp-2">
                    {item.title}
                  </h4>
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8] line-clamp-2 leading-relaxed">
                    {item.summary}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Key Investing Concepts */}
        <div className="rounded-3xl border border-[#DCE6FF] dark:border-[#1E2C45] bg-[#F3F6FF]/65 dark:bg-[#121B2E] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <BookOpen className="h-5 w-5 text-[#2668FF]" />
              <h2 className="text-base font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                Plain-English Glossary
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("learn")}
              className="text-xs font-semibold text-[#2668FF] hover:underline cursor-pointer"
            >
              Knowledge Base &rarr;
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { term: "NIFTY 50", label: "NIFTY 50", desc: "Top 50 NSE leaders" },
              { term: "PE Ratio", label: "P/E Ratio", desc: "Price per ₹1 profit" },
              { term: "ROCE", label: "ROCE", desc: "Capital efficiency" },
              { term: "Market Cap", label: "Market Cap", desc: "Total equity value" },
              { term: "RSI", label: "RSI Momentum", desc: "Trend strength index" },
              { term: "FII", label: "FII & DII", desc: "Institutional capital" }
            ].map((item, idx) => (
              <div
                key={idx}
                className="rounded-2xl bg-white dark:bg-[#0F1627] border border-[#E6EAF2] dark:border-[#1E2C45] p-3.5 text-center flex flex-col justify-between"
              >
                <div>
                  <h4 className="font-semibold text-xs text-[#0F172A] dark:text-[#F8FAFC]">{item.label}</h4>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5 leading-snug">{item.desc}</p>
                </div>
                <div className="mt-2.5 pt-2 border-t border-[#E6EAF2] dark:border-[#1E2C45] flex justify-center">
                  <ExplainThis term={item.term} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          7. BOTTOM CTA BANNER & SYNCLIQ FOOTER
      ═══════════════════════════════════════════════════════════════════ */}
      <section className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8 pt-4 pb-12">
        <div className="syncliq-hero-surface p-8 sm:p-12 text-center relative">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-56 w-[460px] rounded-full bg-[#2668FF]/10 blur-3xl"
          />
          <div className="relative max-w-xl mx-auto space-y-4">
            <span className="inline-flex items-center space-x-1.5 rounded-full bg-[#F3F6FF] dark:bg-[#16233E] px-3 py-1 text-[11px] font-semibold text-[#2668FF]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Ready to explore?</span>
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#0F172A] dark:text-[#F8FAFC]">
              Research Indian equities with verified clarity.
            </h2>
            <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
              Switch seamlessly between Simple View plain-English guidance and Advanced View quantitative analytics.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate("live")}
                className="syncliq-btn-primary px-6 py-2.5 text-sm font-semibold cursor-pointer"
              >
                Launch Full Terminal
              </button>
              <button
                type="button"
                onClick={() => onNavigate("settings")}
                className="rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] px-6 py-2.5 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#DCE6FF] transition cursor-pointer"
              >
                Check AI &amp; API Settings
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="mt-12 border-t border-[#E6EAF2] dark:border-[#1E2C45] pt-8 grid grid-cols-2 sm:grid-cols-4 gap-6 text-xs">
          <div className="col-span-2 sm:col-span-1 space-y-2">
            <div className="flex items-center space-x-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2668FF] font-bold text-white text-xs">
                भ
              </div>
              <span className="font-bold text-sm text-[#0F172A] dark:text-[#F8FAFC]">
                Bharat Market
              </span>
            </div>
            <p className="text-[#64748B] leading-relaxed">
              Independent Indian Equity Research &amp; AI Intelligence for NSE &amp; BSE.
            </p>
            <p className="flex items-center space-x-1 text-[#94A3B8]">
              <span>By</span>
              <Heart className="h-3 w-3 text-[#DC2626] fill-current inline" />
              <strong className="text-[#0F172A] dark:text-[#F8FAFC]">Aniruddha Bhutada</strong>
            </p>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">AI Intelligence</div>
            <div className="flex flex-col space-y-1.5 text-[#64748B]">
              <button type="button" onClick={() => onNavigate("market-story")} className="text-left hover:text-[#2668FF] cursor-pointer">Market Story Engine</button>
              <button type="button" onClick={() => onNavigate("stock-dna")} className="text-left hover:text-[#2668FF] cursor-pointer">Stock DNA Profiler</button>
              <button type="button" onClick={() => onNavigate("earnings-intelligence")} className="text-left hover:text-[#2668FF] cursor-pointer">Earnings Intelligence</button>
              <button type="button" onClick={() => onNavigate("research-copilot")} className="text-left hover:text-[#2668FF] cursor-pointer">AI Research Copilot</button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">Markets &amp; Data</div>
            <div className="flex flex-col space-y-1.5 text-[#64748B]">
              <button type="button" onClick={() => onNavigate("live")} className="text-left hover:text-[#2668FF] cursor-pointer">Live Market Terminal</button>
              <button type="button" onClick={() => onNavigate("screener")} className="text-left hover:text-[#2668FF] cursor-pointer">Stock Screener</button>
              <button type="button" onClick={() => onNavigate("sectors")} className="text-left hover:text-[#2668FF] cursor-pointer">Sector Heatmap</button>
              <button type="button" onClick={() => onNavigate("fiidii")} className="text-left hover:text-[#2668FF] cursor-pointer">FII / DII Cash Ledger</button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">Platform</div>
            <div className="flex flex-col space-y-1.5 text-[#64748B]">
              <button type="button" onClick={() => onNavigate("portfolio")} className="text-left hover:text-[#2668FF] cursor-pointer">Portfolio Research</button>
              <button type="button" onClick={() => onNavigate("reports")} className="text-left hover:text-[#2668FF] cursor-pointer">Market Reports</button>
              <button type="button" onClick={() => onNavigate("learn")} className="text-left hover:text-[#2668FF] cursor-pointer">Beginner Guide</button>
              <button type="button" onClick={() => onNavigate("settings")} className="text-left hover:text-[#2668FF] cursor-pointer">Settings &amp; Groq AI</button>
            </div>
          </div>
        </footer>
      </section>
    </div>
  );
};
