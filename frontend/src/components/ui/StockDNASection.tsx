"use client";

import React, { useState } from "react";
import {
  Dna,
  ShieldCheck,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  FileSpreadsheet,
  Bot,
  Info
} from "lucide-react";
import { useExperienceMode } from "@/context/ExperienceModeContext";

interface StockDNASectionProps {
  dna: any;
  loading?: boolean;
  onOpenEarnings?: (symbol: string) => void;
  onAskCopilot?: (symbol: string, question?: string) => void;
}

const DIMENSION_ORDER = [
  "business_quality",
  "growth",
  "valuation",
  "momentum",
  "risk_resilience"
];

export const StockDNASection: React.FC<StockDNASectionProps> = ({
  dna,
  loading = false,
  onOpenEarnings,
  onAskCopilot
}) => {
  const { isBeginner } = useExperienceMode();
  const [expandedDim, setExpandedDim] = useState<string | null>(null);
  const [showMethodology, setShowMethodology] = useState(false);

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-6 text-center text-xs text-[#667085]">
        Calculating 5-dimension Stock DNA profile...
      </div>
    );
  }

  if (!dna || dna.error) {
    return null;
  }

  const dims = dna.dimensions || {};
  const coverage = dna.data_coverage || {};
  const aiSynth = dna.ai_synthesis || {};
  const aiContent = aiSynth.content || {};

  // Build SVG Radar Chart polygon coordinates (center 130, 130; radius 90)
  const cx = 130;
  const cy = 130;
  const maxR = 88;
  const radarPoints = DIMENSION_ORDER.map((k, idx) => {
    const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / DIMENSION_ORDER.length;
    const rawScore = dims[k]?.score;
    const val = rawScore !== null && rawScore !== undefined ? rawScore : 0;
    const r = (val / 100) * maxR;
    return {
      key: k,
      label: dims[k]?.label || k,
      score: rawScore,
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
      lx: cx + (maxR + 24) * Math.cos(angle),
      ly: cy + (maxR + 20) * Math.sin(angle),
    };
  });

  const polygonStr = radarPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  const scoreColor = (score: number | null | undefined) => {
    if (score === null || score === undefined) return "text-[#667085]";
    if (score >= 70) return "text-[#14866D] dark:text-emerald-400";
    if (score >= 45) return "text-[#315EFB] dark:text-[#4D74FB]";
    return "text-[#D94B50] dark:text-red-400";
  };

  const barBgColor = (score: number | null | undefined) => {
    if (score === null || score === undefined) return "bg-gray-300 dark:bg-gray-700";
    if (score >= 70) return "bg-[#14866D]";
    if (score >= 45) return "bg-[#315EFB]";
    return "bg-[#D94B50]";
  };

  return (
    <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 sm:p-6 shadow-sm space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E5EAF2] dark:border-[#1F2E47] pb-4">
        <div className="flex items-start space-x-3">
          <div className="h-9 w-9 rounded-xl bg-[#EEF3FC] dark:bg-[#1A2844] text-[#315EFB] dark:text-[#4D74FB] flex items-center justify-center shrink-0">
            <Dna className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-[#172B4D] dark:text-[#F4F6FB] tracking-tight">
                Stock DNA Profile: {dna.symbol}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#E8F7F3] dark:bg-emerald-950/60 text-[#14866D] dark:text-emerald-400 border border-[#B3E3D7] dark:border-emerald-800/60">
                <ShieldCheck className="h-3 w-3" />
                <span>DATA COVERAGE: {coverage.status} ({coverage.coverage_pct}%)</span>
              </span>
            </div>
            <p className="text-xs text-[#667085] dark:text-[#97A3B6] mt-0.5">
              5-dimension quantitative &amp; fundamental profile • Scoring Version {dna.scoring_version} • {dna.reporting_period}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          {dna.overall_dna_score !== null && dna.overall_dna_score !== undefined && (
            <div className="rounded-xl bg-[#EEF3FC] dark:bg-[#1A2844] border border-[#CAD9FB] dark:border-[#2A3F66] px-3.5 py-2 text-center">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#315EFB] dark:text-[#4D74FB]">
                Composite DNA
              </div>
              <div className="font-mono text-lg font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                {dna.overall_dna_score}/100
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Layout: Radar Chart + 5 Horizontal Score Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* SVG Radar Visual */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center bg-[#F5F7FB] dark:bg-[#0B111E] rounded-2xl p-4 border border-[#E5EAF2] dark:border-[#1F2E47]">
          <svg viewBox="0 0 260 260" className="w-full max-w-[260px] h-auto select-none">
            {[0.25, 0.5, 0.75, 1.0].map((lvl) => {
              const ringPts = DIMENSION_ORDER.map((_, idx) => {
                const a = (-Math.PI / 2) + (idx * 2 * Math.PI) / DIMENSION_ORDER.length;
                return `${(cx + maxR * lvl * Math.cos(a)).toFixed(1)},${(cy + maxR * lvl * Math.sin(a)).toFixed(1)}`;
              }).join(" ");
              return (
                <polygon
                  key={lvl}
                  points={ringPts}
                  fill="none"
                  stroke="#E5EAF2"
                  className="stroke-[#E5EAF2] dark:stroke-[#1F2E47]"
                  strokeWidth="1"
                />
              );
            })}

            {DIMENSION_ORDER.map((_, idx) => {
              const a = (-Math.PI / 2) + (idx * 2 * Math.PI) / DIMENSION_ORDER.length;
              return (
                <line
                  key={idx}
                  x1={cx}
                  y1={cy}
                  x2={cx + maxR * Math.cos(a)}
                  y2={cy + maxR * Math.sin(a)}
                  stroke="#E5EAF2"
                  className="stroke-[#E5EAF2] dark:stroke-[#1F2E47]"
                  strokeWidth="1"
                />
              );
            })}

            <polygon
              points={polygonStr}
              fill="rgba(49, 94, 251, 0.22)"
              stroke="#315EFB"
              strokeWidth="2"
            />

            {radarPoints.map((pt) => (
              <g key={pt.key}>
                <circle cx={pt.x} cy={pt.y} r="3.5" fill="#315EFB" />
                <text
                  x={pt.lx}
                  y={pt.ly}
                  fontSize="8.5"
                  fontWeight="700"
                  textAnchor="middle"
                  className="fill-[#172B4D] dark:fill-[#F4F6FB]"
                >
                  {pt.label.split(" ")[0]}
                </text>
              </g>
            ))}
          </svg>
          <p className="text-[11px] text-[#667085] dark:text-[#97A3B6] text-center mt-1">
            Higher Risk Resilience score indicates stronger observed financial &amp; liquidity resilience.
          </p>
        </div>

        {/* 5 Dimension Score Cards with Expandable Evidence */}
        <div className="lg:col-span-7 space-y-2.5">
          {DIMENSION_ORDER.map((dimKey) => {
            const dim = dims[dimKey];
            if (!dim) return null;
            const isOpen = expandedDim === dimKey || !isBeginner;
            const sc = dim.score;

            return (
              <div
                key={dimKey}
                className="rounded-xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-[#F5F7FB] dark:bg-[#0B111E] p-3.5 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                        {dim.label}
                      </span>
                      <span className={`font-mono text-xs font-bold ${scoreColor(sc)}`}>
                        {sc !== null && sc !== undefined ? `${sc}/100` : "Unavailable"}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white dark:bg-[#131C2E] overflow-hidden border border-[#E5EAF2] dark:border-[#1F2E47]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barBgColor(sc)}`}
                        style={{ width: `${sc !== null && sc !== undefined ? sc : 0}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedDim(expandedDim === dimKey ? null : dimKey)}
                    className="p-1.5 rounded-lg text-[#667085] hover:text-[#315EFB] transition"
                    aria-label={`Toggle details for ${dim.label}`}
                  >
                    {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                </div>

                {/* Plain-English meaning always shown */}
                <p className="text-[11px] text-[#667085] dark:text-[#97A3B6] mt-2 leading-relaxed">
                  {dim.what_it_means}
                </p>

                {isOpen && (
                  <div className="mt-3 pt-2.5 border-t border-[#E5EAF2] dark:border-[#1F2E47] space-y-1.5 text-[11px]">
                    <div className="text-[#172B4D] dark:text-[#CBD5E1]">
                      <strong>Evidence:</strong> {dim.important_evidence}
                    </div>
                    <div className="text-[#667085] dark:text-[#97A3B6]">
                      <strong>Reporting Period:</strong> {dim.reporting_periods}
                    </div>
                    {dim.risk_separation && (
                      <div className="rounded-lg bg-white dark:bg-[#131C2E] p-2 border border-[#E5EAF2] dark:border-[#1F2E47] space-y-0.5">
                        <div><strong>Business Risk:</strong> {dim.risk_separation.business_risk_summary}</div>
                        <div><strong>Market-Price Risk:</strong> {dim.risk_separation.market_price_risk_summary}</div>
                      </div>
                    )}
                    {dim.missing_data && dim.missing_data.length > 0 && (
                      <div className="text-amber-700 dark:text-amber-400">
                        <strong>Missing Data:</strong> {dim.missing_data.join(", ")}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <div className="text-[#14866D] dark:text-emerald-400">
                        <strong>What could improve:</strong> {dim.what_could_improve}
                      </div>
                      <div className="text-[#D94B50] dark:text-red-400">
                        <strong>What could deteriorate:</strong> {dim.what_could_deteriorate}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* AI DNA Synthesis Notice / Card */}
      {aiSynth.ai_available && aiContent.dna_summary ? (
        <div className="rounded-xl border border-[#CAD9FB] dark:border-[#2A3F66] bg-[#EEF3FC] dark:bg-[#1A2844] p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#315EFB] dark:text-[#4D74FB]">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Stock DNA Interpretation ({aiSynth.model_id})</span>
            </span>
            <span className="font-mono text-[10px]">{aiSynth.validation_status}</span>
          </div>
          <p className="text-xs sm:text-sm text-[#172B4D] dark:text-[#F4F6FB] leading-relaxed">
            {aiContent.dna_summary}
          </p>
          {aiContent.data_gaps_note && (
            <p className="text-[11px] text-[#667085] dark:text-[#97A3B6]">
              <strong>Data Gaps:</strong> {aiContent.data_gaps_note}
            </p>
          )}
        </div>
      ) : aiSynth.unavailable_message ? (
        <div className="rounded-xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-[#F5F7FB] dark:bg-[#0B111E] p-3 flex items-center space-x-2 text-xs text-[#667085] dark:text-[#97A3B6]">
          <AlertTriangle className="h-4 w-4 text-[#315EFB] shrink-0" />
          <span>{aiSynth.unavailable_message}</span>
        </div>
      ) : null}

      {/* Connected Navigation Links & Methodology Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF2] dark:border-[#1F2E47] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {onOpenEarnings && (
            <button
              type="button"
              onClick={() => onOpenEarnings(dna.symbol)}
              className="inline-flex items-center space-x-1.5 rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] px-3 py-1.5 text-xs font-semibold text-[#172B4D] dark:text-[#F4F6FB] hover:border-[#315EFB] hover:text-[#315EFB] transition"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#315EFB]" />
              <span>Read Latest Earnings Analysis</span>
            </button>
          )}
          {onAskCopilot && (
            <button
              type="button"
              onClick={() => onAskCopilot(dna.symbol, `Explain the Stock DNA strengths and financial risks of ${dna.symbol}`)}
              className="inline-flex items-center space-x-1.5 rounded-xl bg-[#EEF3FC] dark:bg-[#1A2844] border border-[#CAD9FB] dark:border-[#2A3F66] px-3 py-1.5 text-xs font-semibold text-[#315EFB] dark:text-[#4D74FB] hover:bg-blue-100 transition"
            >
              <Bot className="h-3.5 w-3.5" />
              <span>Ask AI Copilot about {dna.symbol}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowMethodology((m) => !m)}
          className="inline-flex items-center space-x-1 text-xs text-[#667085] hover:text-[#315EFB] font-medium"
        >
          <Info className="h-3.5 w-3.5" />
          <span>{showMethodology ? "Hide Scoring Methodology" : "View Scoring Methodology"}</span>
        </button>
      </div>

      {showMethodology && dna.methodology && (
        <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-4 text-xs space-y-2">
          <div className="font-bold text-[#172B4D] dark:text-[#F4F6FB]">
            Configurable Scoring Methodology ({dna.methodology.version})
          </div>
          <p className="text-[#667085] dark:text-[#97A3B6]">{dna.methodology.description}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
            {Object.entries(dna.methodology.dimensions || {}).map(([k, val]: [string, any]) => (
              <div key={k} className="rounded-lg bg-white dark:bg-[#131C2E] p-2.5 border border-[#E5EAF2] dark:border-[#1F2E47]">
                <div className="font-bold text-[#172B4D] dark:text-[#F4F6FB] mb-1">{val.label}</div>
                {Object.entries(val.weights || {}).map(([wk, wv]: [string, any]) => (
                  <div key={wk} className="flex justify-between text-[11px] text-[#667085] dark:text-[#97A3B6]">
                    <span>{wk.replace(/_/g, " ")}</span>
                    <span className="font-mono font-semibold">{Math.round(wv * 100)}%</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
