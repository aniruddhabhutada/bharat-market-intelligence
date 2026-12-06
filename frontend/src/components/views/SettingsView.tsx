"use client";

import React, { useEffect, useState } from "react";
import { Settings, Cpu, Clock, History, Play, CheckCircle, RefreshCw, BarChart, Sun, Moon, Palette, Globe, CheckCircle2, AlertCircle, Heart } from "lucide-react";
import { api, getApiBase, DEFAULT_CLOUD_API } from "@/lib/api";
import { useTheme } from "@/context/ThemeContext";

export const SettingsView: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const [settingsData, setSettingsData] = useState<any>(null);
  const [jobHistory, setJobHistory] = useState<any[]>([]);
  const [aiProvider, setAiProvider] = useState("groq");
  const [groqModel, setGroqModel] = useState("llama-3.3-70b-versatile");
  const [availableModels, setAvailableModels] = useState<any[]>([]);
  const [aiHealth, setAiHealth] = useState<any>(null);
  const [netlifyGroqStatus, setNetlifyGroqStatus] = useState<any>(null);
  const [probingAi, setProbingAi] = useState(false);
  const [geminiKey, setGeminiKey] = useState("");
  const [saveStatus, setSaveStatus] = useState("");

  // Backend connection state
  const [apiUrl, setApiUrl] = useState("");
  const [apiTestStatus, setApiTestStatus] = useState<"IDLE" | "TESTING" | "SUCCESS" | "ERROR">("IDLE");
  const [apiLatency, setApiLatency] = useState<number | null>(null);

  // Backtest state
  const [btSymbol, setBtSymbol] = useState("RELIANCE");
  const [btStrategy, setBtStrategy] = useState("EMA_CROSSOVER");
  const [btCapital, setBtCapital] = useState("100000");
  const [btResult, setBtResult] = useState<any>(null);
  const [btLoading, setBtLoading] = useState(false);

  const checkNetlifyGroq = async (probe = false) => {
    try {
      const r = await fetch(`/api/groq${probe ? "?probe=true" : ""}`);
      if (r.ok) {
        setNetlifyGroqStatus(await r.json());
      }
    } catch {
      setNetlifyGroqStatus(null);
    }
  };

  const handleProbeAiConnection = async () => {
    setProbingAi(true);
    try {
      const [hRes, mRes] = await Promise.allSettled([
        api.getAiHealth(true),
        api.getAiModels(true)
      ]);
      if (hRes.status === "fulfilled") setAiHealth(hRes.value.groq);
      if (mRes.status === "fulfilled") setAvailableModels(mRes.value.models || []);
      await checkNetlifyGroq(true);
    } finally {
      setProbingAi(false);
    }
  };

  const loadSettingsAndJobs = async () => {
    try {
      const [sRes, jRes, hRes, mRes] = await Promise.allSettled([
        api.getSettings(),
        api.getJobHistory(),
        api.getAiHealth(false),
        api.getAiModels(false)
      ]);
      if (sRes.status === "fulfilled") {
        setSettingsData(sRes.value);
        setAiProvider(sRes.value.default_ai_provider || "groq");
        if (sRes.value.groq_model) setGroqModel(sRes.value.groq_model);
      }
      if (jRes.status === "fulfilled") setJobHistory(jRes.value);
      if (hRes.status === "fulfilled") setAiHealth(hRes.value.groq);
      if (mRes.status === "fulfilled") setAvailableModels(mRes.value.models || []);
      await checkNetlifyGroq();
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadSettingsAndJobs();
    setApiUrl(getApiBase());
  }, []);

  const handleTestApi = async () => {
    setApiTestStatus("TESTING");
    const start = performance.now();
    try {
      const target = apiUrl.replace(/\/+$/, "");
      const res = await fetch(`${target}/health`, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        setApiLatency(Math.round(performance.now() - start));
        setApiTestStatus("SUCCESS");
      } else {
        setApiTestStatus("ERROR");
      }
    } catch (e) {
      setApiTestStatus("ERROR");
    }
  };

  const handleSaveApiUrl = () => {
    if (apiUrl) {
      localStorage.setItem("bmi_api_url", apiUrl.trim());
      window.location.reload();
    }
  };

  const handleResetApiUrl = () => {
    localStorage.removeItem("bmi_api_url");
    setApiUrl(DEFAULT_CLOUD_API);
    window.location.reload();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveStatus("Saving...");
    try {
      await api.updateSettings({
        default_ai_provider: aiProvider,
        groq_model: groqModel,
        gemini_api_key: geminiKey
      });
      setSaveStatus("Settings saved successfully.");
      setTimeout(() => setSaveStatus(""), 3000);
      loadSettingsAndJobs();
    } catch (e) {
      setSaveStatus("Failed to save settings.");
    }
  };

  const handleRunBacktest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBtLoading(true);
    try {
      const res = await api.runBacktest({
        symbol: btSymbol.trim().toUpperCase(),
        strategy: btStrategy,
        initial_capital: parseFloat(btCapital),
        days: 300
      });
      setBtResult(res);
    } catch (e) {
      console.error(e);
    } finally {
      setBtLoading(false);
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-7 max-w-[1320px] mx-auto">
      {/* Header */}
      <div className="syncliq-card p-5 sm:p-6 flex items-start space-x-3.5">
        <div className="h-10 w-10 rounded-xl bg-[#F3F6FF] dark:bg-[#16233E] border border-[#DCE6FF] dark:border-[#274072] text-[#2668FF] dark:text-[#4D84FF] flex items-center justify-center shrink-0">
          <Settings className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-[-0.025em]">
            Platform Settings &amp; Quantitative Lab
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] mt-0.5">
            Verify Groq AI connectivity, backend data bridge health, display mode, and run Indian market strategy backtests.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Col: Connection, Appearance, AI & Scheduling Settings */}
        <div className="space-y-4">
          {/* Backend Data Engine & Cloud API Connection */}
          <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-4 shadow-sm">
            <div className="flex items-center space-x-2 border-b border-[#E5EAF2] dark:border-[#1F2E47] pb-2 mb-3">
              <Globe className="h-4 w-4 text-[#14866D] dark:text-emerald-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#172B4D] dark:text-[#F4F6FB]">
                Backend Data Engine & Cloud API Connection
              </h3>
            </div>
            <p className="text-xs text-[#667085] dark:text-[#97A3B6] mb-3">
              Live Indian market data (NSE/BSE quotes, DuckDB time-series, and technical indicators) are fetched from this FastAPI endpoint.
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[#667085] dark:text-[#97A3B6] font-semibold">Active Backend URL</label>
                <div className="flex space-x-2 mt-1">
                  <input
                    type="text"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    placeholder="https://bharat-market-intelligence.onrender.com/api"
                    className="flex-1 rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2 text-[#172B4D] dark:text-[#F4F6FB] font-mono text-[11px] focus:outline-none focus:border-[#315EFB]"
                  />
                  <button
                    type="button"
                    onClick={handleTestApi}
                    className="rounded-xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-[#F5F7FB] dark:bg-[#1A2844] px-3.5 py-1.5 text-xs font-semibold text-[#172B4D] dark:text-[#F4F6FB] hover:bg-gray-100 dark:hover:bg-[#253858] transition"
                  >
                    {apiTestStatus === "TESTING" ? "Testing..." : "Test"}
                  </button>
                </div>
              </div>

              {apiTestStatus === "SUCCESS" && (
                <div className="flex items-center space-x-1.5 text-[#14866D] dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Connected! Backend is healthy and responding ({apiLatency}ms).</span>
                </div>
              )}

              {apiTestStatus === "ERROR" && (
                <div className="flex items-center space-x-1.5 text-amber-600 dark:text-amber-400 font-medium">
                  <AlertCircle className="h-3.5 w-3.5" />
                  <span>Backend not responding. Render may be waking up (wait 30s) or check URL.</span>
                </div>
              )}

              <div className="flex space-x-2 pt-1">
                <button
                  type="button"
                  onClick={handleSaveApiUrl}
                  className="rounded-xl bg-[#315EFB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-600 transition shadow-sm"
                >
                  Save & Apply
                </button>
                <button
                  type="button"
                  onClick={handleResetApiUrl}
                  className="rounded-xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-[#F5F7FB] dark:bg-[#0B111E] px-3.5 py-1.5 text-xs text-[#667085] dark:text-[#97A3B6] hover:text-[#172B4D] dark:hover:text-[#F4F6FB] transition"
                >
                  Reset to Default Cloud
                </button>
              </div>
            </div>
          </div>

          {/* Appearance & Theme Selector */}
          <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-4 shadow-sm">
            <div className="flex items-center space-x-2 border-b border-[#E5EAF2] dark:border-[#1F2E47] pb-2 mb-3">
              <Palette className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#172B4D] dark:text-[#F4F6FB]">
                Workstation Display Theme
              </h3>
            </div>
            <p className="text-xs text-[#667085] dark:text-[#97A3B6] mb-3">
              Choose your visual mode. High-contrast Light Mode is ideal for daylight, while Dark Mode provides the institutional terminal experience.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`flex flex-col items-center justify-center rounded-xl border p-3 text-xs font-semibold transition ${
                  theme === "dark"
                    ? "border-[#315EFB] bg-blue-950/40 text-[#4D74FB] ring-1 ring-[#315EFB]"
                    : "border-[#E5EAF2] dark:border-[#1F2E47] bg-[#F5F7FB] dark:bg-[#0B111E] text-[#667085] dark:text-[#97A3B6] hover:border-gray-300 dark:hover:border-gray-700"
                }`}
              >
                <Moon className="h-5 w-5 mb-1.5 text-[#315EFB] dark:text-[#4D74FB]" />
                <span>Dark Terminal</span>
                <span className="text-[10px] text-[#667085] dark:text-[#6C7A8E] font-normal mt-0.5">Obsidian Navy</span>
              </button>

              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`flex flex-col items-center justify-center rounded-xl border p-3 text-xs font-semibold transition ${
                  theme === "light"
                    ? "border-[#315EFB] bg-[#EEF3FC] text-[#315EFB] ring-1 ring-[#315EFB]"
                    : "border-[#E5EAF2] dark:border-[#1F2E47] bg-[#F5F7FB] dark:bg-[#0B111E] text-[#667085] dark:text-[#97A3B6] hover:border-gray-300 dark:hover:border-gray-700"
                }`}
              >
                <Sun className="h-5 w-5 mb-1.5 text-amber-500" />
                <span>Light Executive</span>
                <span className="text-[10px] text-[#667085] dark:text-[#6C7A8E] font-normal mt-0.5">Fintech White (Default)</span>
              </button>
            </div>
          </div>

          {/* AI Settings Box */}
          <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-4 shadow-sm">
            <div className="flex items-center space-x-2 border-b border-[#E5EAF2] dark:border-[#1F2E47] pb-2 mb-3">
              <Cpu className="h-4 w-4 text-[#315EFB] dark:text-[#4D74FB]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#172B4D] dark:text-[#F4F6FB]">
                Interchangeable AI Research Provider
              </h3>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-3 text-xs">
              <div>
                <label className="text-[#667085] dark:text-[#97A3B6] font-semibold">Active AI Engine</label>
                <select
                  value={aiProvider}
                  onChange={(e) => setAiProvider(e.target.value)}
                  className="w-full mt-1 rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2 text-[#172B4D] dark:text-[#F4F6FB] focus:outline-none focus:border-[#315EFB]"
                >
                  <option value="groq">Groq Cloud Research Engine (Server-Side OpenAI-Compatible API)</option>
                  <option value="rule_based">Rule-Based Deterministic Analyst (100% Offline, Zero API Key)</option>
                  <option value="gemini">Google Gemini Free-Tier (User API Key)</option>
                  <option value="ollama">Local Ollama LLM (Offline llama3.2)</option>
                </select>
                <p className="text-[10px] text-[#667085] dark:text-[#6C7A8E] mt-1">
                  * API keys are strictly server-side environment variables (`GROQ_API_KEY`) and are never exposed to browser clients.
                </p>
              </div>

              {aiProvider === "groq" && (
                <div className="space-y-2.5">
                  <div>
                    <label className="text-[#667085] dark:text-[#97A3B6] font-semibold">Groq Active Model</label>
                    <select
                      value={groqModel}
                      onChange={(e) => setGroqModel(e.target.value)}
                      className="w-full mt-1 rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2 text-[#172B4D] dark:text-[#F4F6FB] focus:outline-none focus:border-[#315EFB]"
                    >
                      {(availableModels.length > 0
                        ? availableModels
                        : [
                            { id: "llama-3.3-70b-versatile", label: "llama-3.3-70b-versatile (Recommended)" },
                            { id: "llama-3.1-8b-instant", label: "llama-3.1-8b-instant (Ultra-Fast)" }
                          ]
                      ).map((m: any) => (
                        <option key={m.id} value={m.id}>
                          {m.label || m.id}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(aiHealth || netlifyGroqStatus) && (
                    <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-3 space-y-1.5 text-[11px] font-mono">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-sans font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                          Groq Connection &amp; Diagnostics
                        </span>
                        <div className="flex items-center space-x-2">
                          <span
                            className={`font-bold ${
                              aiHealth?.connection_status === "CONNECTED" || netlifyGroqStatus?.status === "READY"
                                ? "text-[#14866D]"
                                : "text-amber-600"
                            }`}
                          >
                            {aiHealth?.connection_status || netlifyGroqStatus?.status || "UNCONFIGURED"}
                          </span>
                          <button
                            type="button"
                            onClick={handleProbeAiConnection}
                            disabled={probingAi}
                            className="font-sans rounded-lg border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] px-2 py-0.5 text-[10px] font-semibold text-[#315EFB] hover:border-[#315EFB] transition disabled:opacity-50"
                          >
                            {probingAi ? "Verifying..." : "Verify Connection"}
                          </button>
                        </div>
                      </div>
                      {aiHealth && (
                        <>
                          <div className="text-[#667085]">Backend Model: {aiHealth.selected_model}</div>
                          <div className="text-[#667085]">Backend Base URL: {aiHealth.base_url}</div>
                          <div className="text-[#667085]">Backend Key Configured: {aiHealth.has_api_key ? "YES (Secured Server-Side)" : "NO"}</div>
                          <div className="text-[#667085]">
                            Rate Limits: Req Left {aiHealth.rate_limit_status?.remaining_requests ?? "N/A"} | Tokens Left {aiHealth.rate_limit_status?.remaining_tokens ?? "N/A"}
                          </div>
                          <div className="text-[#667085]">
                            Tokens Used: {aiHealth.token_usage?.total_tokens ?? 0} | Cache Hits: {aiHealth.token_usage?.cache_hits ?? 0}
                          </div>
                          {aiHealth.last_successful_request && (
                            <div className="text-[#14866D]">Last Success: {String(aiHealth.last_successful_request).slice(0, 19)}</div>
                          )}
                          {aiHealth.last_error && (
                            <div className="text-[#D94B50]">Last Error: {aiHealth.last_error}</div>
                          )}
                        </>
                      )}
                      {netlifyGroqStatus && (
                        <div className="border-t border-[#E5EAF2] dark:border-[#1F2E47] pt-1.5 mt-1.5 text-[#667085]">
                          Netlify Server Route (/api/groq):{" "}
                          <strong className={netlifyGroqStatus.has_api_key ? "text-[#14866D]" : "text-amber-600"}>
                            {netlifyGroqStatus.status} ({netlifyGroqStatus.selected_model})
                          </strong>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {aiProvider === "gemini" && (
                <div>
                  <label className="text-[#667085] dark:text-[#97A3B6] font-semibold">Google Gemini API Key (Optional)</label>
                  <input
                    type="password"
                    placeholder="Enter your free-tier Gemini API key..."
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    className="w-full mt-1 rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2 text-[#172B4D] dark:text-[#F4F6FB] focus:outline-none focus:border-[#315EFB] font-mono"
                  />
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                {saveStatus && (
                  <span className="text-xs font-semibold text-[#14866D] dark:text-emerald-400">{saveStatus}</span>
                )}
                <button
                  type="submit"
                  className="rounded-xl bg-[#315EFB] px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-600 transition ml-auto shadow-sm"
                >
                  Save Configuration
                </button>
              </div>
            </form>
          </div>

          {/* Scheduled Cycles & Timings */}
          <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-4 shadow-sm">
            <div className="flex items-center space-x-2 border-b border-[#E5EAF2] dark:border-[#1F2E47] pb-2 mb-3">
              <Clock className="h-4 w-4 text-[#14866D] dark:text-emerald-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#172B4D] dark:text-[#F4F6FB]">
                Automated Indian Market Schedule (Asia/Kolkata)
              </h3>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-2.5 border border-[#E5EAF2] dark:border-[#1F2E47]">
                <span className="text-[#172B4D] dark:text-[#F4F6FB] font-medium">Morning Pre-Market Cycle</span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">08:30 IST</span>
              </div>
              <div className="flex justify-between items-center rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-2.5 border border-[#E5EAF2] dark:border-[#1F2E47]">
                <span className="text-[#172B4D] dark:text-[#F4F6FB] font-medium">Intraday Monitoring Window</span>
                <span className="font-mono font-bold text-[#14866D] dark:text-emerald-400">09:15 - 15:30 IST (Every 15m)</span>
              </div>
              <div className="flex justify-between items-center rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-2.5 border border-[#E5EAF2] dark:border-[#1F2E47]">
                <span className="text-[#172B4D] dark:text-[#F4F6FB] font-medium">Evening Post-Market Research</span>
                <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">15:45 - 21:00 IST</span>
              </div>
              <div className="flex justify-between items-center rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-2.5 border border-[#E5EAF2] dark:border-[#1F2E47]">
                <span className="text-[#172B4D] dark:text-[#F4F6FB] font-medium">Daily Screener Auto-Scan</span>
                <span className="font-mono font-bold text-[#315EFB] dark:text-[#4D74FB]">18:00 IST</span>
              </div>
            </div>
          </div>

          {/* Job History */}
          <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-4 shadow-sm">
            <div className="flex items-center space-x-2 border-b border-[#E5EAF2] dark:border-[#1F2E47] pb-2 mb-3">
              <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#172B4D] dark:text-[#F4F6FB]">
                Recent Scheduled Job Runs
              </h3>
            </div>

            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {jobHistory.length === 0 ? (
                <p className="text-xs text-[#667085] dark:text-[#97A3B6] italic">No job history recorded yet.</p>
              ) : (
                jobHistory.map((j) => (
                  <div
                    key={j.id}
                    className="flex items-center justify-between rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-2 text-xs border border-[#E5EAF2] dark:border-[#1F2E47]"
                  >
                    <div>
                      <span className="font-semibold text-[#172B4D] dark:text-[#F4F6FB]">{j.job_name}</span>
                      <p className="text-[10px] text-[#667085] dark:text-[#6C7A8E]">{j.run_time}</p>
                    </div>
                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        j.status === "SUCCESS"
                          ? "bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60"
                          : j.status === "SKIPPED"
                          ? "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700"
                          : "bg-red-50 dark:bg-red-950/80 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/60"
                      }`}
                    >
                      {j.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Col: Quantitative Strategy Backtesting Simulator */}
        <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-4 shadow-sm space-y-4">
          <div className="flex items-center space-x-2 border-b border-[#E5EAF2] dark:border-[#1F2E47] pb-2">
            <BarChart className="h-4 w-4 text-[#14866D] dark:text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#172B4D] dark:text-[#F4F6FB]">
              Indian Equity Strategy Backtesting Simulator
            </h3>
          </div>

          <form onSubmit={handleRunBacktest} className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-[#667085] dark:text-[#97A3B6] font-semibold">Stock Symbol</label>
              <input
                type="text"
                value={btSymbol}
                onChange={(e) => setBtSymbol(e.target.value)}
                className="w-full mt-1 rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2 text-[#172B4D] dark:text-[#F4F6FB] font-mono focus:outline-none focus:border-[#315EFB]"
              />
            </div>
            <div>
              <label className="text-[#667085] dark:text-[#97A3B6] font-semibold">Strategy Model</label>
              <select
                value={btStrategy}
                onChange={(e) => setBtStrategy(e.target.value)}
                className="w-full mt-1 rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2 text-[#172B4D] dark:text-[#F4F6FB] focus:outline-none focus:border-[#315EFB]"
              >
                <option value="EMA_CROSSOVER">EMA 9 / 20 Crossover</option>
                <option value="RSI_MOMENTUM">RSI 14 Momentum Shift</option>
                <option value="SUPERTREND_TREND">Supertrend (10, 3) Trend Follow</option>
              </select>
            </div>
            <div>
              <label className="text-[#667085] dark:text-[#97A3B6] font-semibold">Initial Capital (₹)</label>
              <input
                type="number"
                value={btCapital}
                onChange={(e) => setBtCapital(e.target.value)}
                className="w-full mt-1 rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2 text-[#172B4D] dark:text-[#F4F6FB] font-mono focus:outline-none focus:border-[#315EFB]"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={btLoading}
                className="w-full flex items-center justify-center space-x-1.5 rounded-xl bg-[#14866D] hover:bg-emerald-600 p-2 text-xs font-semibold text-white transition shadow-sm"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{btLoading ? "Simulating..." : "Execute Simulation"}</span>
              </button>
            </div>
          </form>

          {/* Backtest Results */}
          {btResult && (
            <div className="space-y-3 border-t border-[#E5EAF2] dark:border-[#1F2E47] pt-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2">
                  <span className="text-[10px] text-[#667085] dark:text-[#97A3B6]">Net Return</span>
                  <p
                    className={`font-mono font-bold mt-0.5 ${
                      btResult.net_return_pct >= 0 ? "text-[#14866D] dark:text-emerald-400" : "text-[#D94B50] dark:text-red-400"
                    }`}
                  >
                    {btResult.net_return_pct > 0 ? "+" : ""}{btResult.net_return_pct}%
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2">
                  <span className="text-[10px] text-[#667085] dark:text-[#97A3B6]">Win Rate</span>
                  <p className="font-mono font-bold text-[#172B4D] dark:text-[#F4F6FB] mt-0.5">{btResult.win_rate_pct}%</p>
                </div>
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2">
                  <span className="text-[10px] text-[#667085] dark:text-[#97A3B6]">Profit Factor</span>
                  <p className="font-mono font-bold text-[#315EFB] dark:text-[#4D74FB] mt-0.5">{btResult.profit_factor}</p>
                </div>
                <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] border border-[#E5EAF2] dark:border-[#1F2E47] p-2">
                  <span className="text-[10px] text-[#667085] dark:text-[#97A3B6]">Max Drawdown</span>
                  <p className="font-mono font-bold text-[#D94B50] dark:text-red-400 mt-0.5">-{btResult.max_drawdown_pct}%</p>
                </div>
              </div>

              {/* Statutory Indian Cost Modeling Note */}
              <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#0B111E] p-2.5 text-[10px] text-[#667085] dark:text-[#97A3B6] border border-[#E5EAF2] dark:border-[#1F2E47] space-y-1">
                <p className="font-bold text-[#172B4D] dark:text-[#F4F6FB]">
                  Indian Cost Modeling Applied: ₹40 Brokerage + 0.1% STT + NSE Turnover + Stamp Duty + 18% GST + Slippage
                </p>
                <p className="text-[#667085] dark:text-[#6C7A8E]">
                  Sample round-trip friction cost on 40 shares: ₹{btResult.cost_breakdown_sample?.total_friction_cost}
                </p>
              </div>

              {/* Recent Trade History */}
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#667085] dark:text-[#97A3B6] mb-1.5">
                  Executed Simulated Trades ({btResult.total_trades} Total)
                </h4>
                <div className="max-h-48 overflow-y-auto rounded-xl border border-[#E5EAF2] dark:border-[#1F2E47]">
                  <table className="w-full text-left text-[11px] font-mono">
                    <thead className="bg-[#F5F7FB] dark:bg-[#0B111E] text-[#667085] dark:text-[#97A3B6] border-b border-[#E5EAF2] dark:border-[#1F2E47]">
                      <tr>
                        <th className="p-2">Entry Date</th>
                        <th className="p-2">Exit Date</th>
                        <th className="p-2 text-right">Entry</th>
                        <th className="p-2 text-right">Exit</th>
                        <th className="p-2 text-right">Net P&L (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5EAF2] dark:divide-[#1F2E47]">
                      {(btResult.trades || []).slice(-6).map((t: any, idx: number) => {
                        const win = t.net_pnl > 0;
                        return (
                          <tr key={idx} className="hover:bg-[#F5F7FB] dark:hover:bg-[#1A2844] transition">
                            <td className="p-2 text-[#667085] dark:text-[#97A3B6]">{t.entry_date}</td>
                            <td className="p-2 text-[#667085] dark:text-[#97A3B6]">{t.exit_date}</td>
                            <td className="p-2 text-right text-[#172B4D] dark:text-[#F4F6FB]">₹{t.entry_price}</td>
                            <td className="p-2 text-right text-[#172B4D] dark:text-[#F4F6FB]">₹{t.exit_price}</td>
                            <td
                              className={`p-2 text-right font-bold ${
                                win ? "text-[#14866D] dark:text-emerald-400" : "text-[#D94B50] dark:text-red-400"
                              }`}
                            >
                              {win ? "+" : ""}₹{t.net_pnl}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* About Project & Author Card */}
      <div className="rounded-2xl border border-[#E5EAF2] dark:border-[#1F2E47] bg-white dark:bg-[#131C2E] p-5 shadow-sm text-center">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#172B4D] dark:text-[#F4F6FB]">
          Bharat Market Intelligence
        </h3>
        <p className="text-xs text-[#667085] dark:text-[#97A3B6] mt-1.5 flex items-center justify-center space-x-1">
          <span>Architected, Engineered &amp; Developed with</span>
          <Heart className="h-3.5 w-3.5 text-red-500 fill-current inline mx-0.5" />
          <span>by</span>
          <strong className="text-[#315EFB] dark:text-[#4D74FB] font-semibold">Aniruddha Bhutada</strong>
        </p>
        <p className="text-[11px] text-[#667085] dark:text-[#6C7A8E] mt-1">
          Open-Source Institutional Equity Research Platform • NSE &amp; BSE India
        </p>
      </div>
    </div>
  );
};
