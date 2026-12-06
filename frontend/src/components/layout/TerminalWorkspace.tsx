"use client";

import React, { useState, useEffect } from "react";
import { Sidebar, ViewType } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { MobileNav } from "@/components/layout/MobileNav";
import { DashboardView } from "@/components/views/DashboardView";
import { MarketStoryView } from "@/components/views/MarketStoryView";
import { StockDnaView } from "@/components/views/StockDnaView";
import { EarningsIntelligenceView } from "@/components/views/EarningsIntelligenceView";
import { ResearchCopilotView } from "@/components/views/ResearchCopilotView";
import { LiveMarketView } from "@/components/views/LiveMarketView";
import { PremarketView } from "@/components/views/PremarketView";
import { IndicesView } from "@/components/views/IndicesView";
import { FiiDiiView } from "@/components/views/FiiDiiView";
import { SectorView } from "@/components/views/SectorView";
import { ScreenerView } from "@/components/views/ScreenerView";
import { StockResearchView } from "@/components/views/StockResearchView";
import { NewsView } from "@/components/views/NewsView";
import { WatchlistView } from "@/components/views/WatchlistView";
import { PortfolioView } from "@/components/views/PortfolioView";
import { ReportsView } from "@/components/views/ReportsView";
import { SettingsView } from "@/components/views/SettingsView";
import { LearnView } from "@/components/views/LearnView";
import { DataQualityModal } from "@/components/modals/DataQualityModal";

interface TerminalWorkspaceProps {
  initialView?: ViewType;
}

export const TerminalWorkspace: React.FC<TerminalWorkspaceProps> = ({
  initialView = "dashboard"
}) => {
  const [currentView, setCurrentView] = useState<ViewType>(initialView);
  const [selectedStock, setSelectedStock] = useState<string>("RELIANCE");
  const [copilotPrefillQuestion, setCopilotPrefillQuestion] = useState<string>("");
  const [isDataQualityOpen, setIsDataQualityOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const navigateView = (v: ViewType) => {
    setCurrentView(v);
    if (typeof window !== "undefined") {
      const routeMap: Partial<Record<ViewType, string>> = {
        dashboard: "/",
        "market-story": "/market-story",
        "stock-dna": "/stock-dna",
        "earnings-intelligence": "/earnings-intelligence",
        "research-copilot": "/research-copilot"
      };
      const targetUrl = routeMap[v] || "/";
      window.history.replaceState(null, "", targetUrl);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSelectStock = (symbol: string) => {
    setSelectedStock(symbol);
    navigateView("stock");
  };

  const handleOpenEarnings = (symbol: string) => {
    setSelectedStock(symbol);
    navigateView("earnings-intelligence");
  };

  const handleAskCopilot = (symbol: string, question?: string) => {
    setSelectedStock(symbol);
    setCopilotPrefillQuestion(question || "");
    navigateView("research-copilot");
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName)) {
        const searchEl = document.querySelector<HTMLInputElement>('header input[type="text"]');
        if (searchEl) {
          e.preventDefault();
          searchEl.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Syncliq Home Page Layout on "/" (full-bleed SaaS landing & live market preview, no cramped sidebar)
  if (currentView === "dashboard") {
    return (
      <div className="min-h-screen w-full overflow-y-auto syncliq-workspace-bg text-[#0F172A] dark:text-[#F8FAFC] transition-colors duration-200">
        <TopNavbar
          currentView={currentView}
          onNavigate={navigateView}
          onSelectStock={handleSelectStock}
        />

        <main className="pb-20 md:pb-8">
          <DashboardView
            onSelectStock={handleSelectStock}
            onNavigate={navigateView}
          />
        </main>

        <MobileNav
          currentView={currentView}
          onSelectView={navigateView}
          onOpenDrawer={() => setIsMobileDrawerOpen(true)}
        />

        <DataQualityModal
          isOpen={isDataQualityOpen}
          onClose={() => setIsDataQualityOpen(false)}
        />
      </div>
    );
  }

  // Calm Workspace Shell for Deep Research Tools & AI Engines
  return (
    <div className="flex h-screen w-screen overflow-hidden syncliq-workspace-bg text-[#0F172A] dark:text-[#F8FAFC] transition-colors duration-200">
      <Sidebar
        currentView={currentView}
        onSelectView={navigateView}
        isOpenMobile={isMobileDrawerOpen}
        onCloseMobile={() => setIsMobileDrawerOpen(false)}
        onOpenHelp={() => setIsDataQualityOpen(true)}
      />

      <div className="flex flex-1 flex-col overflow-hidden min-w-0">
        <Header
          currentView={currentView}
          onOpenDataQuality={() => setIsDataQualityOpen(true)}
          onSelectStock={handleSelectStock}
          onToggleMobileMenu={() => setIsMobileDrawerOpen(true)}
        />

        <main className="flex-1 overflow-y-auto pb-24 md:pb-8">
          {currentView === "market-story" && (
            <MarketStoryView
              onSelectStock={handleSelectStock}
              onNavigate={navigateView}
            />
          )}
          {currentView === "stock-dna" && (
            <StockDnaView
              initialSymbol={selectedStock}
              onSelectStock={handleSelectStock}
              onOpenEarnings={handleOpenEarnings}
              onAskCopilot={handleAskCopilot}
            />
          )}
          {currentView === "earnings-intelligence" && (
            <EarningsIntelligenceView
              initialSymbol={selectedStock}
              onSelectStock={handleSelectStock}
              onAskCopilot={handleAskCopilot}
            />
          )}
          {currentView === "research-copilot" && (
            <ResearchCopilotView
              initialSymbol={selectedStock}
              initialQuestion={copilotPrefillQuestion}
              onSelectStock={handleSelectStock}
            />
          )}
          {currentView === "premarket" && <PremarketView />}
          {currentView === "live" && (
            <LiveMarketView onSelectStock={handleSelectStock} />
          )}
          {currentView === "indices" && <IndicesView />}
          {currentView === "fiidii" && <FiiDiiView />}
          {currentView === "sectors" && <SectorView />}
          {currentView === "screener" && (
            <ScreenerView onSelectStock={handleSelectStock} />
          )}
          {currentView === "stock" && (
            <StockResearchView
              initialSymbol={selectedStock}
              onOpenEarnings={handleOpenEarnings}
              onAskCopilot={handleAskCopilot}
            />
          )}
          {currentView === "news" && <NewsView />}
          {currentView === "watchlist" && (
            <WatchlistView onSelectStock={handleSelectStock} />
          )}
          {currentView === "portfolio" && <PortfolioView />}
          {currentView === "reports" && <ReportsView />}
          {currentView === "settings" && <SettingsView />}
          {currentView === "learn" && <LearnView />}
        </main>

        <MobileNav
          currentView={currentView}
          onSelectView={navigateView}
          onOpenDrawer={() => setIsMobileDrawerOpen(true)}
        />
      </div>

      <DataQualityModal
        isOpen={isDataQualityOpen}
        onClose={() => setIsDataQualityOpen(false)}
      />
    </div>
  );
};
