"use client";

import React, { useEffect, useState } from "react";
import {
  Bot,
  Send,
  Search,
  Trash2,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  History,
  ArrowRight,
  Plus
} from "lucide-react";
import { api } from "@/lib/api";
import { useExperienceMode } from "@/context/ExperienceModeContext";

interface ResearchCopilotViewProps {
  initialSymbol?: string;
  initialQuestion?: string;
  onSelectStock?: (symbol: string) => void;
}

const EXAMPLE_QUESTIONS = [
  "What does this company actually do?",
  "Is its revenue growing?",
  "Why did its profit change recently?",
  "Is its debt increasing?",
  "Is the company generating cash?",
  "Compare this company with its competitors.",
  "Explain its latest quarterly result.",
  "What are its biggest financial risks?",
  "What changed since the previous quarter?",
  "Summarise its Stock DNA profile."
];

export const ResearchCopilotView: React.FC<ResearchCopilotViewProps> = ({
  initialSymbol = "RELIANCE",
  initialQuestion = "",
  onSelectStock
}) => {
  const { isBeginner } = useExperienceMode();
  const audience = isBeginner ? "simple" : "advanced";

  const [contextSymbol, setContextSymbol] = useState(initialSymbol);
  const [questionInput, setQuestionInput] = useState(initialQuestion);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [turns, setTurns] = useState<any[]>([]);
  const [historyList, setHistoryList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const loadHistory = async () => {
    try {
      const h = await api.getCopilotHistory(undefined, 25);
      setHistoryList(h || []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleAsk = async (qText?: string) => {
    const q = (qText ?? questionInput).trim();
    if (!q || loading) return;

    setLoading(true);
    try {
      const res = await api.askCopilot({
        question: q,
        symbol: contextSymbol || undefined,
        conversation_id: conversationId,
        audience_mode: audience
      });

      if (res.conversation_id) {
        setConversationId(res.conversation_id);
      }
      setTurns((prev) => [...prev, { question: q, response: res }]);
      if (!qText) setQuestionInput("");
      loadHistory();
    } catch (e: any) {
      setTurns((prev) => [
        ...prev,
        {
          question: q,
          response: {
            ai_status: { ai_available: false, unavailable_message: "AI explanation temporarily unavailable. Verified financial data is still accessible." },
            answer: {
              simple_answer: e.message || "Unable to reach backend Copilot service.",
              detailed_explanation: "",
              verified_data_points: [],
              why_it_matters: "",
              risks_and_opposing_evidence: [],
              what_to_monitor_next: []
            },
            sources: []
          }
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleLoadConversation = async (conv: any) => {
    setConversationId(conv.conversation_id);
    if (conv.nse_symbol) setContextSymbol(conv.nse_symbol);
    try {
      const msgs = await api.getCopilotThread(conv.conversation_id);
      const paired: any[] = [];
      for (let i = 0; i < msgs.length; i += 2) {
        const u = msgs[i];
        const a = msgs[i + 1];
        if (u && a) {
          paired.push({
            question: u.content,
            response: {
              conversation_id: conv.conversation_id,
              primary_symbol: conv.nse_symbol,
              ai_status: { ai_available: true, model_id: conv.model_id },
              answer: a.parsed_content || {},
              sources: a.source_references || []
            }
          });
        }
      }
      setTurns(paired);
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await api.deleteCopilotConversation(id);
      if (conversationId === id) {
        setConversationId(undefined);
        setTurns([]);
      }
      loadHistory();
    } catch (e) {
      console.error(e);
    }
  };

  const handleCopyFinding = (idx: number, resp: any) => {
    const ans = resp.answer || {};
    const text = `${ans.simple_answer}\n\n${ans.detailed_explanation}\n\nSources: ${(resp.sources || []).map((s: any) => s.document_title).join("; ")}`;
    navigator.clipboard?.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  return (
    <div className="space-y-6 p-4 sm:p-7 max-w-[1320px] mx-auto">
      {/* Header */}
      <div className="syncliq-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start space-x-3.5">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#2668FF] to-[#1D51CC] text-white flex items-center justify-center shrink-0 shadow-[0_4px_12px_-2px_rgba(38,104,255,0.4)]">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-[-0.025em]">
              AI Equity Research Copilot
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] mt-0.5">
              Ask questions about companies, financial results, valuations and market developments. Get evidence-backed explanations.
            </p>
          </div>
        </div>

        {/* Context Company Selector */}
        <div className="flex items-center space-x-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={contextSymbol}
              onChange={(e) => setContextSymbol(e.target.value.toUpperCase())}
              placeholder="Context ticker (e.g. TCS)"
              className="pl-9 pr-4 py-2 rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#F8FAFC] dark:bg-[#090E1A] text-xs font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC] w-44 focus:outline-none focus:border-[#2668FF]"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setConversationId(undefined);
              setTurns([]);
            }}
            className="inline-flex items-center space-x-1.5 rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] px-4 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#DCE6FF] hover:text-[#2668FF] transition"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Thread</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Chat Workspace (8 cols) */}
        <div className="lg:col-span-8 space-y-4 pb-16 md:pb-4">
          {/* Example Suggestion Pills */}
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleAsk(q)}
                disabled={loading}
                className="rounded-full border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] px-3 py-1.5 text-[11px] font-medium text-[#172B4D] dark:text-[#F4F6FB] hover:border-[#315EFB] hover:text-[#315EFB] transition"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Conversation Thread */}
          <div className="space-y-4 min-h-[340px]">
            {turns.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-8 text-center space-y-2">
                <Bot className="h-8 w-8 text-[#315EFB] mx-auto" />
                <div className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                  Context Ready: {contextSymbol || "All NSE Equities"}
                </div>
                <p className="text-xs text-[#667085] dark:text-[#97A3B6] max-w-md mx-auto">
                  Select a prompt above or type your own research question below. Responses cite retrieved exchange filings, Stock DNA, and verified metrics.
                </p>
              </div>
            ) : (
              turns.map((t, idx) => {
                const resp = t.response || {};
                const ans = resp.answer || {};
                const aiStat = resp.ai_status || {};
                const sources = resp.sources || [];

                return (
                  <div key={idx} className="space-y-3">
                    {/* User Question Bubble */}
                    <div className="flex justify-end">
                      <div className="rounded-2xl rounded-br-xs bg-[#315EFB] text-white px-4 py-2.5 text-xs sm:text-sm max-w-[85%] shadow-xs">
                        {t.question}
                      </div>
                    </div>

                    {/* Structured Evidence-Backed Copilot Response */}
                    <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EAF2] dark:border-[#1F2E47] pb-2.5">
                        <div className="flex items-center space-x-2 text-[11px]">
                          <ShieldCheck className="h-4 w-4 text-[#14866D]" />
                          <span className="font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                            {resp.primary_symbol ? `${resp.primary_symbol} Research Answer` : "Copilot Response"}
                          </span>
                          {aiStat.model_id && (
                            <span className="font-mono text-[10px] text-[#667085]">• {aiStat.model_id}</span>
                          )}
                        </div>
                        <div className="flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={() => handleCopyFinding(idx, resp)}
                            className="inline-flex items-center space-x-1 text-[11px] text-[#667085] hover:text-[#315EFB]"
                          >
                            {copiedIdx === idx ? <Check className="h-3.5 w-3.5 text-[#14866D]" /> : <Copy className="h-3.5 w-3.5" />}
                            <span>{copiedIdx === idx ? "Copied" : "Copy"}</span>
                          </button>
                          {onSelectStock && resp.primary_symbol && (
                            <button
                              type="button"
                              onClick={() => onSelectStock(resp.primary_symbol)}
                              className="inline-flex items-center space-x-1 text-[11px] font-semibold text-[#315EFB] hover:underline"
                            >
                              <span>Open {resp.primary_symbol} Profile</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {aiStat.ai_available === false && aiStat.unavailable_message && (
                        <div className="rounded-xl bg-[#EEF3FC] dark:bg-[#1A2844] p-2.5 text-xs flex items-center space-x-2 text-[#172B4D] dark:text-[#F4F6FB]">
                          <AlertTriangle className="h-4 w-4 text-[#315EFB] shrink-0" />
                          <span>{aiStat.unavailable_message}</span>
                        </div>
                      )}

                      {/* 1. Simple Answer */}
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#315EFB]">1. Simple Answer</div>
                        <p className="text-sm text-[#172B4D] dark:text-[#F4F6FB] font-medium mt-1 leading-relaxed">
                          {ans.simple_answer}
                        </p>
                      </div>

                      {/* 2. Detailed Explanation */}
                      {ans.detailed_explanation && (
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">2. Detailed Explanation</div>
                          <p className="text-xs sm:text-sm text-[#172B4D] dark:text-[#CBD5E1] mt-1 leading-relaxed whitespace-pre-line">
                            {ans.detailed_explanation}
                          </p>
                        </div>
                      )}

                      {/* 3. Verified Data Points */}
                      {ans.verified_data_points && ans.verified_data_points.length > 0 && (
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#667085] mb-1.5">
                            3. Verified Data Points
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs">
                            {ans.verified_data_points.map((pt: any, pIdx: number) => (
                              <div
                                key={pIdx}
                                className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2.5"
                              >
                                <div className="text-[10px] font-sans text-[#667085]">{pt.label}</div>
                                <div className="font-bold text-[#172B4D] dark:text-[#F4F6FB] mt-0.5">{pt.value}</div>
                                <div className="text-[9px] text-[#667085]">{pt.period} • {pt.source_id}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 4, 5, 6: Why It Matters, Risks, Monitor Next */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        {ans.why_it_matters && (
                          <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-3 border border-[#E5EAF2] dark:border-[#1F2E47]">
                            <div className="font-bold text-[#172B4D] dark:text-[#F4F6FB] mb-1">4. Why It Matters</div>
                            <p className="text-[#667085] dark:text-[#97A3B6]">{ans.why_it_matters}</p>
                          </div>
                        )}
                        {ans.risks_and_opposing_evidence && ans.risks_and_opposing_evidence.length > 0 && (
                          <div className="rounded-xl bg-red-50/70 dark:bg-red-950/20 p-3 border border-red-200 dark:border-red-900/40">
                            <div className="font-bold text-[#D94B50] mb-1">5. Risks &amp; Opposing Evidence</div>
                            <ul className="list-disc pl-4 space-y-0.5 text-[#172B4D] dark:text-[#CBD5E1]">
                              {ans.risks_and_opposing_evidence.map((r: string, rIdx: number) => (
                                <li key={rIdx}>{r}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* 7. Sources & Reporting Periods */}
                      {sources.length > 0 && (
                        <div className="border-t border-[#E5EAF2] dark:border-[#1F2E47] pt-3">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#667085] mb-1.5">
                            7. Verified Sources &amp; Reporting Periods
                          </div>
                          <div className="space-y-1.5">
                            {sources.map((src: any, sIdx: number) => (
                              <div key={sIdx} className="flex items-center justify-between text-[11px] bg-[#F5F7FB] dark:bg-[#0B111E] px-2.5 py-1.5 rounded-lg">
                                <div>
                                  <span className="font-mono font-bold text-[#315EFB] mr-1.5">[{src.source_id}]</span>
                                  <span className="font-medium text-[#172B4D] dark:text-[#F4F6FB]">{src.document_title}</span>
                                  <span className="text-[#667085] ml-1.5">({src.source_name}, {src.reporting_period || src.publication_date})</span>
                                </div>
                                {src.url && (
                                  <a href={src.url} target="_blank" rel="noreferrer" className="text-[#315EFB] hover:underline ml-2">
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Ask Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk();
            }}
            className="sticky bottom-20 md:bottom-2 rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-2.5 shadow-md flex items-center space-x-2"
          >
            <input
              type="text"
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              placeholder={`Ask about ${contextSymbol || "any NSE company"} (e.g. Compare it with HDFC Bank)...`}
              className="flex-1 bg-transparent px-3 py-1.5 text-xs sm:text-sm text-[#172B4D] dark:text-[#F4F6FB] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !questionInput.trim()}
              className="inline-flex items-center space-x-1.5 rounded-xl bg-[#315EFB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-600 transition disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{loading ? "Analysing..." : "Ask"}</span>
            </button>
          </form>
        </div>

        {/* Saved Research History Sidebar (4 cols) */}
        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-[#E5EAF2] dark:border-[#1F2E47] pb-2.5">
              <div className="flex items-center space-x-2">
                <History className="h-4 w-4 text-[#315EFB]" />
                <h3 className="text-sm font-bold text-[#172B4D] dark:text-[#F4F6FB]">Research History</h3>
              </div>
              {historyList.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await api.clearCopilotHistory();
                    setHistoryList([]);
                    setTurns([]);
                  }}
                  className="text-[11px] text-[#D94B50] hover:underline font-medium"
                >
                  Clear All
                </button>
              )}
            </div>

            {historyList.length === 0 ? (
              <p className="text-xs text-[#667085] py-4 text-center">
                Your saved company research threads appear here.
              </p>
            ) : (
              <div className="space-y-2 max-h-[500px] overflow-y-auto">
                {historyList.map((h) => (
                  <div
                    key={h.conversation_id}
                    className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-3 flex items-start justify-between gap-2 hover:border-[#315EFB] transition"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadConversation(h)}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="text-[10px] font-mono font-bold text-[#315EFB]">
                        {h.nse_symbol || "MARKET"} • {String(h.created_at).slice(0, 10)}
                      </div>
                      <div className="text-xs font-semibold text-[#172B4D] dark:text-[#F4F6FB] line-clamp-2 mt-0.5">
                        {h.user_question}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteConversation(h.conversation_id)}
                      className="p-1 text-[#667085] hover:text-[#D94B50]"
                      title="Delete conversation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
