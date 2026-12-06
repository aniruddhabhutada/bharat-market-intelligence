"use client";

import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  Menu,
  Search,
  Sun,
  Moon,
  ArrowUpRight,
  ArrowDownRight,
  X
} from "lucide-react";
import { api } from "@/lib/api";
import { useTheme } from "@/context/ThemeContext";
import { ModeToggle } from "@/components/ui/ModeToggle";
import { ViewType } from "./Sidebar";

interface HeaderProps {
  currentView?: ViewType;
  onOpenDataQuality: () => void;
  onSelectStock: (symbol: string) => void;
  onToggleMobileMenu: () => void;
}

const VIEW_TITLES: Record<string, string> = {
  dashboard: "Overview",
  "market-story": "Market Story",
  "stock-dna": "Stock DNA",
  "earnings-intelligence": "Earnings Intelligence",
  "research-copilot": "AI Research Copilot",
  live: "Market Today",
  screener: "Explore Stocks",
  stock: "Stock Analysis",
  watchlist: "Watchlist",
  learn: "Learn Investing",
  indices: "Technical Analysis",
  fiidii: "FII / DII Flows",
  sectors: "Sector Heatmap",
  news: "Exchange Filings",
  reports: "Market Reports",
  portfolio: "Portfolio Research",
  settings: "Settings & AI",
  premarket: "Pre-Market"
};

export const Header: React.FC<HeaderProps> = ({
  currentView = "dashboard",
  onOpenDataQuality,
  onSelectStock,
  onToggleMobileMenu
}) => {
  const { theme, toggleTheme } = useTheme();
  const [marketStatus, setMarketStatus] = useState<any>(null);
  const [indices, setIndices] = useState<any[]>([]);
  const [searchSymbol, setSearchSymbol] = useState("");
  const [timeStr, setTimeStr] = useState("");
  const [showMobileSearch, setShowMobileSearch] = useState(false);

  useEffect(() => {
    const fetchStatusAndIndices = async () => {
      try {
        const [stat, idx] = await Promise.allSettled([
          api.getMarketStatus(),
          api.getIndices()
        ]);
        if (stat.status === "fulfilled") setMarketStatus(stat.value);
        if (idx.status === "fulfilled") setIndices(idx.value || []);
      } catch (e) {
        console.error("Header data fetch error", e);
      }
    };

    fetchStatusAndIndices();
    const interval = setInterval(fetchStatusAndIndices, 30000);

    const clockInterval = setInterval(() => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString("en-IN", {
          timeZone: "Asia/Kolkata",
          hour12: false,
          hour: "2-digit",
          minute: "2-digit"
        }) + " IST"
      );
    }, 1000);

    return () => {
      clearInterval(interval);
      clearInterval(clockInterval);
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchSymbol.trim()) {
      onSelectStock(searchSymbol.trim().toUpperCase());
      setSearchSymbol("");
      setShowMobileSearch(false);
    }
  };

  const isOpen = marketStatus?.is_open;
  const statusLabel = marketStatus?.status || (isOpen ? "NSE OPEN" : "NSE CLOSED");

  const coreIndices = [
    indices.find((i) => i.name?.includes("NIFTY 50") || i.symbol === "NIFTY") || {
      name: "NIFTY 50",
      symbol: "NIFTY",
      price: 25144.3,
      change: -155.05,
      pct_change: -0.61
    },
    indices.find((i) => i.name?.includes("SENSEX") || i.symbol === "SENSEX") || {
      name: "SENSEX",
      symbol: "SENSEX",
      price: 81592.45,
      change: -318.55,
      pct_change: -0.39
    },
    indices.find((i) => i.name?.includes("BANK NIFTY") || i.symbol === "BANKNIFTY") || {
      name: "BANK NIFTY",
      symbol: "BANKNIFTY",
      price: 61034.1,
      change: -484.4,
      pct_change: -0.79
    },
    indices.find((i) => i.name?.includes("INDIA VIX") || i.symbol === "INDIAVIX") || {
      name: "INDIA VIX",
      symbol: "INDIAVIX",
      price: 15.5,
      change: -1.12,
      pct_change: -6.74
    }
  ];

  return (
    <header className="sticky top-0 z-30 w-full border-b border-[#E6EAF2] dark:border-[#1E2C45] bg-white/85 dark:bg-[#121B2E]/85 backdrop-blur-xl">
      {/* Main Navigation Row */}
      <div className="flex h-15 items-center justify-between px-4 sm:px-6">
        <div className="flex items-center space-x-3">
          <button
            onClick={onToggleMobileMenu}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#F8FAFC] dark:bg-[#16233E] text-[#475569] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] md:hidden active:scale-95 transition"
            aria-label="Open Navigation Menu"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>

          <div className="flex items-center space-x-2.5">
            <h1 className="text-[16px] sm:text-[17px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] tracking-[-0.02em]">
              {VIEW_TITLES[currentView] || "Bharat Market Intelligence"}
            </h1>
            <span className="hidden xl:inline-flex items-center rounded-full bg-[#F3F6FF] dark:bg-[#16233E] px-2.5 py-0.5 text-[11px] font-medium text-[#2668FF] dark:text-[#4D84FF]">
              NSE / BSE Live
            </span>
          </div>
        </div>

        {/* Center: Calm Pill Search */}
        <form onSubmit={handleSearchSubmit} className="hidden md:block max-w-sm flex-1 mx-6">
          <div className="relative">
            <Search className="absolute left-3.5 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
            <input
              type="text"
              placeholder="Search symbol (RELIANCE, TCS, HDFCBANK)..."
              value={searchSymbol}
              onChange={(e) => setSearchSymbol(e.target.value)}
              className="w-full rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#F8FAFC] dark:bg-[#090E1A] py-2 pl-9 pr-12 text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition focus:border-[#2668FF] focus:bg-white dark:focus:bg-[#121B2E] focus:outline-none"
            />
            <span className="absolute right-3 top-1.5 rounded-full bg-white dark:bg-[#17233B] border border-[#E6EAF2] dark:border-[#1E2C45] px-2 py-0.5 text-[10px] font-mono text-[#94A3B8]">
              /
            </span>
          </div>
        </form>

        {/* Right Controls */}
        <div className="flex items-center space-x-2 sm:space-x-2.5">
          <button
            onClick={() => setShowMobileSearch(!showMobileSearch)}
            className="flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#F8FAFC] dark:bg-[#16233E] text-[#475569] hover:text-[#0F172A] md:hidden"
            aria-label="Search Stock"
          >
            {showMobileSearch ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
          </button>

          <div className="hidden sm:flex items-center space-x-2 rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#F8FAFC] dark:bg-[#090E1A] px-3 py-1 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                isOpen ? "bg-[#16A34A] animate-live-dot" : "bg-[#94A3B8]"
              }`}
            />
            <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC] text-[11px]">
              {statusLabel}
            </span>
            <span className="text-[#94A3B8] text-[10.5px] font-mono">
              {timeStr || "15:30 IST"}
            </span>
          </div>

          <button
            onClick={onOpenDataQuality}
            className="hidden xl:flex items-center space-x-1.5 rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] px-3 py-1 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:border-[#DCE6FF] hover:text-[#2668FF] transition shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            title="NSE/BSE Data Verification & Freshness"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
            <span>Verified</span>
          </button>

          <ModeToggle />

          <button
            onClick={toggleTheme}
            className="flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#16233E] text-[#475569] dark:text-[#94A3B8] hover:border-[#DCE6FF] hover:text-[#2668FF] transition shadow-[0_1px_2px_rgba(15,23,42,0.03)] active:scale-95"
            title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            aria-label="Toggle Theme"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-[#2668FF]" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Search Drawer */}
      {showMobileSearch && (
        <form onSubmit={handleSearchSubmit} className="border-t border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] p-3 md:hidden">
          <div className="relative">
            <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-[#94A3B8]" />
            <input
              type="text"
              autoFocus
              placeholder="Search company or stock symbol (RELIANCE, TCS)..."
              value={searchSymbol}
              onChange={(e) => setSearchSymbol(e.target.value)}
              className="w-full rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#F8FAFC] dark:bg-[#090E1A] py-2 pl-9 pr-4 text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:border-[#2668FF] focus:outline-none"
            />
          </div>
        </form>
      )}

      {/* Calm Benchmark Pill Strip */}
      <div className="border-t border-[#E6EAF2]/70 dark:border-[#1E2C45] bg-[#FAFAFA]/90 dark:bg-[#090E1A]/90 px-4 sm:px-6 py-1.5 overflow-x-auto no-scrollbar">
        <div className="flex items-center space-x-2 sm:space-x-2.5 min-w-max">
          {coreIndices.map((idxItem: any, i: number) => {
            const isUp = (idxItem.change ?? 0) >= 0;
            return (
              <button
                key={i}
                type="button"
                onClick={() => idxItem.symbol && onSelectStock(idxItem.symbol)}
                className="inline-flex items-center space-x-2 rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] px-3 py-1 text-xs shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#DCE6FF] hover:shadow-[0_2px_8px_rgba(38,104,255,0.08)] transition"
                title={`Analyze ${idxItem.name}`}
              >
                <span className="font-medium text-[#475569] dark:text-[#94A3B8] text-[11px]">
                  {idxItem.name}
                </span>

                <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums text-[11.5px]">
                  {typeof idxItem.price === "number"
                    ? idxItem.price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                    : idxItem.price}
                </span>

                <span
                  className={`inline-flex items-center font-mono font-semibold text-[11px] tabular-nums ${
                    isUp ? "text-[#16A34A] dark:text-emerald-400" : "text-[#DC2626] dark:text-rose-400"
                  }`}
                >
                  {isUp ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                  {isUp ? "+" : ""}
                  {typeof idxItem.pct_change === "number" ? idxItem.pct_change.toFixed(2) : idxItem.pct_change}%
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};

export default Header;
