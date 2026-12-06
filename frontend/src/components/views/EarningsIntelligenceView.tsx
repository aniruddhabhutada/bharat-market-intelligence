"use client";

import React, { useEffect, useState } from "react";
import {
  FileSpreadsheet,
  Search,
  RefreshCw,
  Upload,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Bot,
  ExternalLink,
  Calendar,
  TrendingUp
} from "lucide-react";
import { api } from "@/lib/api";
import { useExperienceMode } from "@/context/ExperienceModeContext";

interface EarningsIntelligenceViewProps {
  initialSymbol?: string;
  onAskCopilot?: (symbol: string, question?: string) => void;
  onSelectStock?: (symbol: string) => void;
}

export const EarningsIntelligenceView: React.FC<EarningsIntelligenceViewProps> = ({
  initialSymbol = "RELIANCE",
  onAskCopilot,
  onSelectStock
}) => {
  const { isBeginner } = useExperienceMode();
  const audience = isBeginner ? "simple" : "advanced";

  const [symbol, setSymbol] = useState(initialSymbol);
  const [searchInput, setSearchInput] = useState("");
  const [statementType, setStatementType] = useState<"CONSOLIDATED" | "STANDALONE">("CONSOLIDATED");
  const [report, setReport] = useState<any>(null);
  const [dashboard, setDashboard] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState("");
  const [mgmtNotes, setMgmtNotes] = useState("");

  const loadData = async (targetSym = symbol, stmt = statementType, refresh = false) => {
    setLoading(true);
    try {
      const [repRes, dashRes] = await Promise.allSettled([
        api.getEarningsAnalysis(targetSym, stmt, audience, refresh),
        api.getEarningsDashboard()
      ]);
      if (repRes.status === "fulfilled") {
        setReport(repRes.value);
        setSymbol(targetSym);
      }
      if (dashRes.status === "fulfilled") setDashboard(dashRes.value);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(symbol, statementType, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statementType, audience]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      loadData(searchInput.trim().toUpperCase(), statementType, false);
      setSearchInput("");
    }
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadMsg("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("statement_type", statementType);
      fd.append("audience", audience);
      fd.append("management_notes", mgmtNotes);
      const res = await api.uploadEarningsPdf(symbol, fd);
      if (res.earnings_report) {
        setReport(res.earnings_report);
        setUploadMsg(
          `Extracted ${Object.keys(res.pdf_extraction?.extracted_metrics || {}).length} figures from ${res.pdf_extraction?.page_count || 0} pages.`
        );
      }
    } catch (err: any) {
      setUploadMsg(err.message || "PDF parsing failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const comps = report?.metrics?.comparisons || {};
  const latestQ = report?.metrics?.latest_quarter || {};
  const sections = report?.sections || {};
  const aiStatus = report?.ai_status || {};
  const histQ = (report?.historical_quarters || []).slice().reverse();

  const fmtPct = (v: any) => {
    if (v === null || v === undefined) return "N/A";
    return `${v > 0 ? "+" : ""}${v}%`;
  };

  const fmtCr = (v: any) => {
    if (v === null || v === undefined) return "N/A";
    return `₹${Number(v).toLocaleString("en-IN")} Cr`;
  };

  const badgeTone = (cls: string) => {
    if (cls === "Strong improvement" || cls === "Moderate improvement") {
      return "bg-[#E8F7F3] dark:bg-emerald-950/60 text-[#14866D] dark:text-emerald-400 border-[#B3E3D7] dark:border-emerald-800/60";
    }
    if (cls === "Deteriorating performance") {
      return "bg-red-50 dark:bg-red-950/60 text-[#D94B50] dark:text-red-400 border-red-200 dark:border-red-800/60";
    }
    return "bg-[#EEF3FC] dark:bg-[#1A2844] text-[#315EFB] dark:text-[#4D74FB] border-[#CAD9FB] dark:border-[#2A3F66]";
  };

  return (
    <div className="space-y-6 p-4 sm:p-7 max-w-[1320px] mx-auto">
      {/* Header */}
      <div className="syncliq-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start space-x-3.5">
          <div className="h-10 w-10 rounded-xl bg-[#F3F6FF] dark:bg-[#16233E] border border-[#DCE6FF] dark:border-[#274072] text-[#2668FF] dark:text-[#4D84FF] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-[-0.025em]">
              Earnings Intelligence Engine
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] mt-0.5">
              Automated quarterly &amp; annual statement analysis, YoY/QoQ growth checks, and PDF filing extraction.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-[#F1F5F9] dark:bg-[#090E1A] p-1 border border-[#E6EAF2] dark:border-[#1E2C45]">
            {(["CONSOLIDATED", "STANDALONE"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setStatementType(t)}
                className={`px-3.5 py-1 rounded-full text-xs font-semibold transition ${
                  statementType === t
                    ? "bg-white dark:bg-[#17233B] text-[#0F172A] dark:text-[#F8FAFC] shadow-[0_1px_2px_rgba(15,23,42,0.08)]"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <form onSubmit={handleSearch} className="flex items-center space-x-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Company symbol (e.g. TCS)"
                className="pl-9 pr-4 py-2 rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#F8FAFC] dark:bg-[#090E1A] text-xs text-[#0F172A] dark:text-[#F8FAFC] w-48 focus:outline-none focus:border-[#2668FF]"
              />
            </div>
            <button
              type="submit"
              className="syncliq-btn-primary px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Analyse Results
            </button>
          </form>
        </div>
      </div>

      {/* Quick Tracked Universe */}
      <div className="flex flex-wrap gap-2">
        {(dashboard?.tracked_universe || ["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK", "SBIN", "ITC", "MARUTI"]).map((s: string) => (
          <button
            key={s}
            type="button"
            onClick={() => loadData(s, statementType, false)}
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

      {/* Notice if Groq AI is temporarily unavailable */}
      {report && aiStatus.ai_available === false && (
        <div className="rounded-xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-[#EEF3FC] dark:bg-[#1A2844] p-3.5 flex items-center space-x-2 text-xs text-[#172B4D] dark:text-[#F4F6FB]">
          <AlertTriangle className="h-4 w-4 text-[#315EFB] shrink-0" />
          <span>{aiStatus.unavailable_message || "AI explanation temporarily unavailable. Verified financial data is still accessible."}</span>
        </div>
      )}

      {loading && !report ? (
        <div className="flex flex-col items-center justify-center h-64 rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E]">
          <RefreshCw className="h-7 w-7 animate-spin text-[#315EFB]" />
          <p className="mt-3 text-xs text-[#667085]">Parsing exchange statements &amp; computing YoY/QoQ growth...</p>
        </div>
      ) : report ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main 10-Section Report (8 cols) */}
          <div className="lg:col-span-8 space-y-5">
            {/* Section 1: Company Banner + Results in One Minute */}
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#667085] dark:text-[#97A3B6]">
                    {report.company_name} • {report.statement_type} QUARTERLY RESULTS ANALYSIS
                  </div>
                  <h2 className="text-xl font-bold text-[#172B4D] dark:text-[#F4F6FB] mt-1">
                    {report.symbol} — {report.financial_period}
                  </h2>
                  <div className="text-[11px] text-[#667085] mt-1 font-mono">
                    Period Date: {String(report.publication_timestamp).slice(0, 10)} • Quality: {report.validation_status}
                  </div>
                </div>

                <span className={`rounded-full border px-3 py-1 text-xs font-bold ${badgeTone(report.classification)}`}>
                  {report.classification}
                </span>
              </div>

              <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#315EFB] mb-1">
                  Section 1: Results in One Minute
                </div>
                <p className="text-sm text-[#172B4D] dark:text-[#F4F6FB] leading-relaxed">
                  {sections.section_1_results_in_one_minute}
                </p>
              </div>

              {/* Action links */}
              <div className="flex flex-wrap gap-2">
                {onAskCopilot && (
                  <button
                    type="button"
                    onClick={() => onAskCopilot(report.symbol, `Explain ${report.symbol}'s latest ${report.financial_period} quarterly results and margin performance.`)}
                    className="inline-flex items-center space-x-1.5 rounded-xl bg-[#315EFB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-600 transition"
                  >
                    <Bot className="h-3.5 w-3.5" />
                    <span>Ask Copilot about these results</span>
                  </button>
                )}
                {onSelectStock && (
                  <button
                    type="button"
                    onClick={() => onSelectStock(report.symbol)}
                    className="inline-flex items-center space-x-1.5 rounded-xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#0B111E] px-3.5 py-2 text-xs font-semibold text-[#172B4D] dark:text-[#F4F6FB] hover:border-[#315EFB]"
                  >
                    <span>Open Stock DNA &amp; Full Dossier</span>
                  </button>
                )}
              </div>
            </div>

            {/* Section 2 & 3: Revenue, Profit & Operating Margins */}
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-4">
              <h3 className="text-base font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                Section 2 &amp; 3: Revenue, Profit Comparison (YoY / QoQ) &amp; Operating Margins
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-3 border border-[#E5EAF2] dark:border-[#1F2E47]">
                  <div className="text-[10px] font-sans text-[#667085]">Revenue</div>
                  <div className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB] mt-1">{fmtCr(latestQ.revenue_cr)}</div>
                  <div className="text-[11px] text-[#315EFB] mt-0.5">YoY: {fmtPct(comps.revenue_yoy_pct)} | QoQ: {fmtPct(comps.revenue_qoq_pct)}</div>
                </div>
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-3 border border-[#E5EAF2] dark:border-[#1F2E47]">
                  <div className="text-[10px] font-sans text-[#667085]">EBITDA</div>
                  <div className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB] mt-1">{fmtCr(latestQ.ebitda_cr)}</div>
                  <div className="text-[11px] text-[#315EFB] mt-0.5">Margin: {comps.ebitda_margin_pct ?? "N/A"}%</div>
                </div>
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-3 border border-[#E5EAF2] dark:border-[#1F2E47]">
                  <div className="text-[10px] font-sans text-[#667085]">Net Profit (PAT)</div>
                  <div className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB] mt-1">{fmtCr(latestQ.pat_cr)}</div>
                  <div className="text-[11px] text-[#14866D] mt-0.5">YoY: {fmtPct(comps.pat_yoy_pct)} | QoQ: {fmtPct(comps.pat_qoq_pct)}</div>
                </div>
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-3 border border-[#E5EAF2] dark:border-[#1F2E47]">
                  <div className="text-[10px] font-sans text-[#667085]">Diluted EPS</div>
                  <div className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB] mt-1">{latestQ.eps ? `₹${latestQ.eps}` : "N/A"}</div>
                  <div className="text-[11px] text-[#667085] mt-0.5">PAT Margin: {comps.pat_margin_pct ?? "N/A"}%</div>
                </div>
              </div>
              <p className="text-xs text-[#667085] dark:text-[#97A3B6]">
                {sections.section_3_operating_performance?.narrative}
              </p>
            </div>

            {/* Historical Multi-Quarter Chart (4-12 Quarters) */}
            {histQ.length > 0 && (
              <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-3">
                <div className="flex items-center space-x-2">
                  <TrendingUp className="h-4 w-4 text-[#315EFB]" />
                  <h3 className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                    Historical Quarterly Revenue &amp; PAT Progression ({histQ.length} Quarters)
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs font-mono">
                  {histQ.map((q: any, i: number) => (
                    <div
                      key={i}
                      className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2.5"
                    >
                      <div className="font-bold text-[#315EFB]">{q.period}</div>
                      <div className="text-[10px] text-[#667085]">{q.date}</div>
                      <div className="mt-1 text-[11px] text-[#172B4D] dark:text-[#F4F6FB]">
                        Rev: {q.revenue_cr ? `₹${Math.round(q.revenue_cr)}Cr` : "N/A"}
                      </div>
                      <div className="text-[11px] text-[#14866D]">
                        PAT: {q.pat_cr ? `₹${Math.round(q.pat_cr)}Cr` : "N/A"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Sections 4-10 Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-4 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#172B4D] dark:text-[#F4F6FB]">
                  Section 4: Segment Performance
                </h4>
                <p className="text-xs text-[#667085] dark:text-[#97A3B6]">{sections.section_4_segment_performance}</p>
              </div>

              <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-4 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#172B4D] dark:text-[#F4F6FB]">
                  Section 5: Cash Flow &amp; Balance Sheet
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  <div>OCF: <strong>{fmtCr(sections.section_5_cash_flow_and_balance_sheet?.operating_cash_flow_cr)}</strong></div>
                  <div>FCF: <strong>{fmtCr(sections.section_5_cash_flow_and_balance_sheet?.free_cash_flow_cr)}</strong></div>
                  <div>Debt: <strong>{fmtCr(sections.section_5_cash_flow_and_balance_sheet?.total_debt_cr)}</strong></div>
                  <div>Assets: <strong>{fmtCr(sections.section_5_cash_flow_and_balance_sheet?.total_assets_cr)}</strong></div>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50 dark:bg-emerald-950/20 p-4 space-y-1.5">
                <div className="flex items-center space-x-1.5 text-xs font-bold text-[#14866D]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Section 7: Positive Developments</span>
                </div>
                <ul className="text-xs text-[#172B4D] dark:text-[#CBD5E1] list-disc pl-4 space-y-1">
                  {(sections.section_7_positive_developments || []).map((p: string, i: number) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/20 p-4 space-y-1.5">
                <div className="flex items-center space-x-1.5 text-xs font-bold text-[#D94B50]">
                  <XCircle className="h-4 w-4" />
                  <span>Section 8: Negative Developments</span>
                </div>
                <ul className="text-xs text-[#172B4D] dark:text-[#CBD5E1] list-disc pl-4 space-y-1">
                  {(sections.section_8_negative_developments || []).map((n: string, i: number) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#172B4D] dark:text-[#F4F6FB]">
                Section 6, 9 &amp; 10: Management Commentary, Risks &amp; Analyst Conclusion
              </h4>
              <p className="text-xs text-[#667085] dark:text-[#97A3B6]">
                <strong>Management Notes:</strong> {sections.section_6_management_commentary}
              </p>
              <ul className="text-xs text-[#172B4D] dark:text-[#CBD5E1] list-disc pl-4 space-y-1">
                {(sections.section_9_key_risks_and_questions || []).map((r: string, i: number) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
              <div className="rounded-xl bg-[#EEF3FC] dark:bg-[#1A2844] p-3 text-xs text-[#172B4D] dark:text-[#F4F6FB]">
                <strong>Analyst Conclusion:</strong> {sections.section_10_ai_analyst_conclusion}
              </div>
            </div>
          </div>

          {/* Right Sidebar (4 cols): PDF Upload & Filings Dashboard */}
          <div className="lg:col-span-4 space-y-5">
            {/* PDF Filing Uploader */}
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-3">
              <div className="flex items-center space-x-2">
                <Upload className="h-4 w-4 text-[#315EFB]" />
                <h3 className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                  Upload NSE/BSE Results PDF ({symbol})
                </h3>
              </div>
              <p className="text-xs text-[#667085] dark:text-[#97A3B6]">
                Extract tables &amp; figures directly from exchange PDF filings with page references and run Groq earnings synthesis.
              </p>
              <textarea
                rows={2}
                value={mgmtNotes}
                onChange={(e) => setMgmtNotes(e.target.value)}
                placeholder="Optional management commentary or highlights..."
                className="w-full rounded-xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-[#F5F7FB] dark:bg-[#0B111E] p-2.5 text-xs text-[#172B4D] dark:text-[#F4F6FB]"
              />
              <label className="flex items-center justify-center space-x-2 rounded-xl border border-dashed border-[#315EFB] bg-[#EEF3FC] dark:bg-[#1A2844] p-3 text-xs font-semibold text-[#315EFB] cursor-pointer hover:bg-blue-100 transition">
                <Upload className="h-4 w-4" />
                <span>{uploading ? "Extracting PDF..." : "Choose Quarterly Result PDF"}</span>
                <input type="file" accept=".pdf" onChange={handlePdfUpload} className="hidden" disabled={uploading} />
              </label>
              {uploadMsg && (
                <div className="text-xs font-medium text-[#14866D]">{uploadMsg}</div>
              )}
            </div>

            {/* Detected Announcements & Latest Results */}
            <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-3">
              <div className="flex items-center space-x-2">
                <Calendar className="h-4 w-4 text-[#315EFB]" />
                <h3 className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                  Detected Earnings Announcements
                </h3>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {(dashboard?.detected_earnings_filings || []).length === 0 ? (
                  <p className="text-xs text-[#667085]">No new earnings filings detected in current RSS batch.</p>
                ) : (
                  (dashboard?.detected_earnings_filings || []).map((f: any, idx: number) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-3 text-xs space-y-1"
                    >
                      <div className="font-semibold text-[#172B4D] dark:text-[#F4F6FB] line-clamp-2">
                        {f.title}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-[#667085]">
                        <span>{f.source} • {f.published_at}</span>
                        {f.url && (
                          <a href={f.url} target="_blank" rel="noreferrer" className="text-[#315EFB] hover:underline">
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
