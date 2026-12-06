"use client";

import React, { useEffect, useState } from "react";
import { Dna, Search, RefreshCw, Plus, X, AlertTriangle, ArrowRight } from "lucide-react";
import { api } from "@/lib/api";
import { useExperienceMode } from "@/context/ExperienceModeContext";
import { StockDNASection } from "@/components/ui/StockDNASection";

interface StockDnaViewProps {
  initialSymbol?: string;
  onSelectStock?: (symbol: string) => void;
  onOpenEarnings?: (symbol: string) => void;
  onAskCopilot?: (symbol: string, question?: string) => void;
}

export const StockDnaView: React.FC<StockDnaViewProps> = ({
  initialSymbol = "RELIANCE",
  onSelectStock,
  onOpenEarnings,
  onAskCopilot
}) => {
  const { isBeginner } = useExperienceMode();
  const audience = isBeginner ? "simple" : "advanced";

  const [symbol, setSymbol] = useState(initialSymbol);
  const [searchInput, setSearchInput] = useState("");
  const [dna, setDna] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  // Multi-company comparison (up to 5 companies)
  const [compareSymbols, setCompareSymbols] = useState<string[]>(["RELIANCE", "TCS", "HDFCBANK"]);
  const [newCompareSym, setNewCompareSym] = useState("");
  const [comparison, setComparison] = useState<any>(null);
  const [compareLoading, setCompareLoading] = useState(false);

  const loadDna = async (target: string, refresh = false) => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await api.getStockDna(target, audience, true, refresh);
      setDna(res);
      setSymbol(target);
    } catch (e: any) {
      setErrorMsg(e.message || `Failed to load Stock DNA for ${target}`);
    } finally {
      setLoading(false);
    }
  };

  const runComparison = async (syms: string[]) => {
    if (syms.length === 0) return;
    setCompareLoading(true);
    try {
      const res = await api.compareStockDna(syms, audience);
      setComparison(res);
    } catch (e) {
      console.error(e);
    } finally {
      setCompareLoading(false);
    }
  };

  useEffect(() => {
    loadDna(symbol, false);
    runComparison(compareSymbols);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audience]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      loadDna(searchInput.trim().toUpperCase(), false);
      setSearchInput("");
    }
  };

  const handleAddCompare = (e: React.FormEvent) => {
    e.preventDefault();
    const cs = newCompareSym.trim().toUpperCase();
    if (cs && !compareSymbols.includes(cs) && compareSymbols.length < 5) {
      const updated = [...compareSymbols, cs];
      setCompareSymbols(updated);
      setNewCompareSym("");
      runComparison(updated);
    }
  };

  const handleRemoveCompare = (sym: string) => {
    const updated = compareSymbols.filter((s) => s !== sym);
    setCompareSymbols(updated);
    if (updated.length > 0) runComparison(updated);
  };

  return (
    <div className="space-y-6 p-4 sm:p-7 max-w-[1320px] mx-auto">
      {/* Page Header */}
      <div className="syncliq-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start space-x-3.5">
          <div className="h-10 w-10 rounded-xl bg-[#F3F6FF] dark:bg-[#16233E] border border-[#DCE6FF] dark:border-[#274072] text-[#2668FF] dark:text-[#4D84FF] flex items-center justify-center shrink-0">
            <Dna className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-[-0.025em]">
              Stock DNA &amp; Peer Comparison
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] mt-0.5">
              Evaluate Business Quality, Growth, Valuation, Momentum, and Risk Resilience on a transparent 0–100 scale.
            </p>
          </div>
        </div>

        <form onSubmit={handleSearch} className="flex items-center space-x-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search NSE symbol (e.g. INFY)"
              className="pl-9 pr-4 py-2 rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#F8FAFC] dark:bg-[#090E1A] text-xs text-[#0F172A] dark:text-[#F8FAFC] w-52 focus:outline-none focus:border-[#2668FF]"
            />
          </div>
          <button
            type="submit"
            className="syncliq-btn-primary px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Analyse DNA
          </button>
          <button
            type="button"
            onClick={() => loadDna(symbol, true)}
            className="rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] p-2 text-[#475569] hover:text-[#2668FF] transition"
            title="Recalculate DNA"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </form>
      </div>

      {/* Quick Company Chips */}
      <div className="flex flex-wrap gap-2">
        {["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK", "SBIN", "BHARTIARTL", "LT", "ITC", "MARUTI"].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => loadDna(s, false)}
            className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
              symbol === s
                ? "bg-[#315EFB] text-white border-[#315EFB]"
                : "bg-white dark:bg-[#131C2E] text-[#172B4D] dark:text-[#F4F6FB] border-[#E5EAF2] dark:border-[#1F2E47] hover:border-[#315EFB]"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-[#D94B50]">
          {errorMsg}
        </div>
      )}

      {/* Primary Stock DNA Section */}
      <StockDNASection
        dna={dna}
        loading={loading}
        onOpenEarnings={onOpenEarnings}
        onAskCopilot={onAskCopilot}
      />

      {onSelectStock && dna && !dna.error && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onSelectStock(dna.symbol)}
            className="inline-flex items-center space-x-1.5 text-xs font-semibold text-[#315EFB] hover:underline"
          >
            <span>Open Full Research Dossier &amp; Charts for {dna.symbol}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Multi-Company Stock DNA Comparison (Up to 5 Companies) */}
      <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E5EAF2] dark:border-[#1F2E47] pb-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#172B4D] dark:text-[#F4F6FB]">
              Side-by-Side Stock DNA Comparison (Up to 5 Companies)
            </h2>
            <p className="text-xs text-[#667085] dark:text-[#97A3B6]">
              Compare financial strength, growth, sector-normalized valuation, momentum, and risk resilience side by side.
            </p>
          </div>

          <form onSubmit={handleAddCompare} className="flex items-center space-x-2">
            <input
              type="text"
              value={newCompareSym}
              onChange={(e) => setNewCompareSym(e.target.value)}
              placeholder="Add symbol (max 5)"
              className="rounded-xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-[#F5F7FB] dark:bg-[#0B111E] px-3 py-1.5 text-xs text-[#172B4D] dark:text-[#F4F6FB] w-36"
            />
            <button
              type="submit"
              disabled={compareSymbols.length >= 5 || compareLoading}
              className="inline-flex items-center space-x-1 rounded-xl bg-[#315EFB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </form>
        </div>

        {/* Selected Chips */}
        <div className="flex flex-wrap gap-2">
          {compareSymbols.map((sym) => (
            <span
              key={sym}
              className="inline-flex items-center space-x-1.5 rounded-full bg-[#EEF3FC] dark:bg-[#1A2844] border border-[#CAD9FB] dark:border-[#2A3F66] px-3 py-1 text-xs font-semibold text-[#315EFB] dark:text-[#4D74FB]"
            >
              <span>{sym}</span>
              {compareSymbols.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveCompare(sym)}
                  aria-label={`Remove ${sym}`}
                  className="hover:text-[#D94B50]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>

        {/* Reporting Period & Cross-Sector Compatibility Warnings */}
        {comparison?.warnings && comparison.warnings.length > 0 && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-1 text-xs text-amber-800 dark:text-amber-300">
            {comparison.warnings.map((w: string, i: number) => (
              <div key={i} className="flex items-start space-x-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {/* Comparison Table */}
        {compareLoading ? (
          <div className="py-8 text-center text-xs text-[#667085]">Running side-by-side DNA comparison...</div>
        ) : comparison?.comparisons ? (
          <div className="overflow-x-auto rounded-xl border border-[#E5EAF2] dark:border-[#1F2E47]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F7FB] dark:bg-[#0B111E] border-b border-[#E5EAF2] dark:border-[#1F2E47] text-[11px] uppercase font-bold text-[#667085] dark:text-[#97A3B6]">
                <tr>
                  <th className="p-3">Company</th>
                  <th className="p-3">Sector</th>
                  <th className="p-3 text-right">Quality</th>
                  <th className="p-3 text-right">Growth</th>
                  <th className="p-3 text-right">Valuation</th>
                  <th className="p-3 text-right">Momentum</th>
                  <th className="p-3 text-right">Resilience</th>
                  <th className="p-3 text-right">Composite</th>
                  <th className="p-3 text-right">Coverage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF2] dark:divide-[#1F2E47] font-mono">
                {comparison.comparisons.map((c: any) => {
                  const d = c.dimensions || {};
                  return (
                    <tr
                      key={c.symbol}
                      onClick={() => loadDna(c.symbol, false)}
                      className="hover:bg-[#F5F7FB] dark:hover:bg-[#19253C] cursor-pointer transition"
                    >
                      <td className="p-3 font-sans">
                        <div className="font-bold text-[#172B4D] dark:text-[#F4F6FB]">{c.symbol}</div>
                        <div className="text-[10px] text-[#667085] truncate max-w-[140px]">{c.reporting_period}</div>
                      </td>
                      <td className="p-3 font-sans text-[#667085] dark:text-[#97A3B6]">{c.sector}</td>
                      <td className="p-3 text-right font-bold">{d.business_quality?.score ?? "N/A"}</td>
                      <td className="p-3 text-right font-bold">{d.growth?.score ?? "N/A"}</td>
                      <td className="p-3 text-right font-bold">{d.valuation?.score ?? "N/A"}</td>
                      <td className="p-3 text-right font-bold">{d.momentum?.score ?? "N/A"}</td>
                      <td className="p-3 text-right font-bold">{d.risk_resilience?.score ?? "N/A"}</td>
                      <td className="p-3 text-right font-bold text-[#315EFB]">{c.overall_dna_score ?? "N/A"}</td>
                      <td className="p-3 text-right font-sans text-[11px]">{c.data_coverage?.status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </div>
  );
};
