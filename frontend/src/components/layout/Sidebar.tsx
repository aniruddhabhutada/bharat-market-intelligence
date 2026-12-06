"use client";

import React, { useState } from "react";
import {
  Home,
  ChartNoAxesCombined,
  Search,
  Bookmark,
  GraduationCap,
  BarChart3,
  SlidersHorizontal,
  ChartLine,
  Scale,
  PieChart,
  TrendingUp,
  FileText,
  Wallet,
  BookmarkCheck,
  Settings,
  CircleHelp,
  ChevronDown,
  ChevronUp,
  Newspaper,
  Dna,
  FileSpreadsheet,
  Bot,
  LucideIcon
} from "lucide-react";
import { useExperienceMode } from "@/context/ExperienceModeContext";

export type ViewType =
  | "dashboard"
  | "market-story"
  | "stock-dna"
  | "earnings-intelligence"
  | "research-copilot"
  | "premarket"
  | "live"
  | "indices"
  | "fiidii"
  | "sectors"
  | "screener"
  | "stock"
  | "news"
  | "watchlist"
  | "portfolio"
  | "reports"
  | "settings"
  | "learn";

interface SidebarProps {
  currentView: ViewType;
  onSelectView: (view: ViewType) => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onOpenHelp?: () => void;
}

interface NavItem {
  id: ViewType;
  label: string;
  icon: LucideIcon;
  badge?: string;
}

/* ─── MENU Section ───────────────────────────────────────────────────────── */
const MAIN_NAV: NavItem[] = [
  { id: "dashboard", label: "Overview",       icon: Home },
  { id: "live",      label: "Market Today",   icon: ChartNoAxesCombined },
  { id: "screener",  label: "Explore Stocks", icon: Search },
  { id: "watchlist", label: "Watchlist",      icon: Bookmark },
  { id: "learn",     label: "Learn Guide",    icon: GraduationCap },
];

/* ─── AI INTELLIGENCE Section ────────────────────────────────────────────── */
const AI_INTELLIGENCE_NAV: NavItem[] = [
  { id: "market-story",          label: "Market Story",          icon: Newspaper, badge: "AI" },
  { id: "stock-dna",             label: "Stock DNA",             icon: Dna },
  { id: "earnings-intelligence", label: "Earnings Intelligence", icon: FileSpreadsheet },
  { id: "research-copilot",      label: "Research Copilot",      icon: Bot, badge: "Ask" },
];

/* ─── RESEARCH Section ───────────────────────────────────────────────────── */
const RESEARCH_NAV: NavItem[] = [
  { id: "stock",    label: "Stock Analysis",     icon: BarChart3 },
  { id: "screener", label: "Stock Screener",     icon: SlidersHorizontal },
  { id: "indices",  label: "Technical Charts",   icon: ChartLine },
  { id: "stock",    label: "Fundamentals",       icon: Scale },
  { id: "sectors",  label: "Sector Heatmap",     icon: PieChart },
  { id: "fiidii",   label: "FII / DII Flows",    icon: TrendingUp },
  { id: "reports",  label: "Market Reports",     icon: FileText },
];

/* ─── WORKSPACE Section ──────────────────────────────────────────────────── */
const PERSONAL_NAV: NavItem[] = [
  { id: "portfolio", label: "Portfolio Research", icon: Wallet },
  { id: "news",      label: "Exchange Filings",   icon: BookmarkCheck },
  { id: "settings",  label: "Settings & AI",      icon: Settings },
];

interface NavButtonProps {
  icon: LucideIcon;
  label: string;
  badge?: string;
  isActive: boolean;
  onClick: () => void;
}

const NavButton: React.FC<NavButtonProps> = ({
  icon: Icon,
  label,
  badge,
  isActive,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left transition-all group ${
      isActive
        ? "bg-[#F3F6FF] dark:bg-[#16233E] text-[#2668FF] dark:text-[#4D84FF] font-semibold shadow-[inset_0_0_0_1px_rgba(38,104,255,0.14)]"
        : "text-[#475569] dark:text-[#94A3B8] hover:bg-[#F8FAFC] dark:hover:bg-[#17233B] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]"
    }`}
  >
    <div className="flex items-center space-x-2.5 min-w-0">
      <Icon
        className={`h-4 w-4 shrink-0 transition-colors ${
          isActive
            ? "text-[#2668FF] dark:text-[#4D84FF]"
            : "text-[#94A3B8] group-hover:text-[#0F172A] dark:group-hover:text-[#F8FAFC]"
        }`}
      />
      <span className="truncate text-[13.5px] tracking-[-0.01em]">{label}</span>
    </div>
    {badge && (
      <span
        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
          isActive
            ? "bg-[#2668FF] text-white"
            : "bg-[#F3F6FF] dark:bg-[#1E2C45] text-[#2668FF] dark:text-[#4D84FF]"
        }`}
      >
        {badge}
      </span>
    )}
  </button>
);

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onSelectView,
  isOpenMobile,
  onCloseMobile,
  onOpenHelp,
}) => {
  const { isBeginner } = useExperienceMode();
  const [researchOpen, setResearchOpen] = useState(!isBeginner);

  const handleSelect = (view: ViewType) => {
    onSelectView(view);
    onCloseMobile();
  };

  return (
    <>
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-[#0F172A]/35 backdrop-blur-xs md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] transition-transform duration-200 ease-in-out md:static md:translate-x-0 ${
          isOpenMobile ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-15 items-center justify-between px-4 border-b border-[#E6EAF2]/80 dark:border-[#1E2C45]">
          <button
            type="button"
            onClick={() => handleSelect("dashboard")}
            className="flex items-center space-x-2.5 text-left group"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#2668FF] to-[#1D51CC] font-bold text-white text-sm shadow-[0_4px_12px_-2px_rgba(38,104,255,0.4)]">
              भ
            </div>
            <div className="flex flex-col leading-tight">
              <span className="text-[13.5px] font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                Bharat Market
              </span>
              <span className="text-[10.5px] font-medium text-[#94A3B8]">
                Intelligence 2.0
              </span>
            </div>
          </button>
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5 no-scrollbar">
          {/* MENU */}
          <div>
            <div className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">
              Menu
            </div>
            <div className="space-y-0.5">
              {MAIN_NAV.map((item) => (
                <NavButton
                  key={item.id}
                  icon={item.icon}
                  label={item.label}
                  isActive={currentView === item.id}
                  onClick={() => handleSelect(item.id)}
                />
              ))}
            </div>
          </div>

          {/* AI INTELLIGENCE */}
          <div>
            <div className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#2668FF] dark:text-[#4D84FF]">
              AI Intelligence
            </div>
            <div className="space-y-0.5">
              {AI_INTELLIGENCE_NAV.map((item) => (
                <NavButton
                  key={item.id}
                  icon={item.icon}
                  label={item.label}
                  badge={item.badge}
                  isActive={currentView === item.id}
                  onClick={() => handleSelect(item.id)}
                />
              ))}
            </div>
          </div>

          {/* RESEARCH */}
          <div>
            <button
              type="button"
              onClick={() => setResearchOpen((o) => !o)}
              className="w-full flex items-center justify-between px-3 py-1 rounded-lg text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8] hover:text-[#475569] dark:hover:text-[#F8FAFC] transition-colors"
            >
              <span>Research Tools</span>
              {researchOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {researchOpen && (
              <div className="mt-1 space-y-0.5">
                {RESEARCH_NAV.map((item, idx) => (
                  <NavButton
                    key={`${item.id}-${idx}`}
                    icon={item.icon}
                    label={item.label}
                    isActive={currentView === item.id}
                    onClick={() => handleSelect(item.id)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* WORKSPACE */}
          <div>
            <div className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">
              Workspace
            </div>
            <div className="space-y-0.5">
              {PERSONAL_NAV.map((item) => (
                <NavButton
                  key={item.id}
                  icon={item.icon}
                  label={item.label}
                  isActive={currentView === item.id}
                  onClick={() => handleSelect(item.id)}
                />
              ))}

              <button
                type="button"
                onClick={() => {
                  if (onOpenHelp) onOpenHelp();
                  else handleSelect("learn");
                }}
                className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl text-left transition-all text-[#475569] dark:text-[#94A3B8] hover:bg-[#F8FAFC] dark:hover:bg-[#17233B] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] group"
              >
                <CircleHelp className="h-4 w-4 text-[#94A3B8] group-hover:text-[#0F172A] dark:group-hover:text-[#F8FAFC]" />
                <span className="truncate text-[13.5px] tracking-[-0.01em]">Data Sources &amp; Help</span>
              </button>
            </div>
          </div>
        </nav>

        {/* Quiet Workspace Status Footer */}
        <div className="border-t border-[#E6EAF2]/80 dark:border-[#1E2C45] px-4 py-3 flex items-center justify-between text-[11px] text-[#94A3B8]">
          <span className="truncate font-medium text-[#475569] dark:text-[#94A3B8]">
            Aniruddha Bhutada
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              isBeginner
                ? "bg-[#F0FDF4] text-[#16A34A] dark:bg-emerald-950/50 dark:text-emerald-400"
                : "bg-[#F3F6FF] text-[#2668FF] dark:bg-[#16233E] dark:text-[#4D84FF]"
            }`}
          >
            {isBeginner ? "Simple" : "Pro"}
          </span>
        </div>
      </aside>
    </>
  );
};
