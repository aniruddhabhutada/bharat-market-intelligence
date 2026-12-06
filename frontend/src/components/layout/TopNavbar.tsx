"use client";

import React, { useState } from "react";
import { Search, Sun, Moon, Menu, X, ArrowRight } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { ModeToggle } from "@/components/ui/ModeToggle";
import { ViewType } from "./Sidebar";

interface TopNavbarProps {
  currentView: ViewType;
  onNavigate: (view: ViewType) => void;
  onSelectStock: (symbol: string) => void;
}

const NAV_LINKS: { id: ViewType; label: string }[] = [
  { id: "market-story", label: "Market Story" },
  { id: "stock-dna", label: "Stock DNA" },
  { id: "earnings-intelligence", label: "Earnings" },
  { id: "research-copilot", label: "AI Copilot" },
  { id: "screener", label: "Screener" },
  { id: "learn", label: "Learn" },
];

export const TopNavbar: React.FC<TopNavbarProps> = ({
  currentView,
  onNavigate,
  onSelectStock,
}) => {
  const { theme, toggleTheme } = useTheme();
  const [searchTerm, setSearchTerm] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      onSelectStock(searchTerm.trim().toUpperCase());
      setSearchTerm("");
      setMobileOpen(false);
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#E6EAF2]/90 dark:border-[#1E2C45] bg-[#FAFAFA]/85 dark:bg-[#090E1A]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate("dashboard")}
          className="flex items-center space-x-2.5 text-left group cursor-pointer"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#2668FF] to-[#1D51CC] font-bold text-white text-sm shadow-[0_4px_12px_-2px_rgba(38,104,255,0.45)]">
            भ
          </div>
          <div className="flex items-baseline space-x-1.5">
            <span className="text-[15px] font-bold tracking-[-0.025em] text-[#0F172A] dark:text-[#F8FAFC]">
              Bharat Market
            </span>
            <span className="hidden sm:inline text-xs font-medium text-[#94A3B8]">
              Intelligence
            </span>
          </div>
        </button>

        {/* Center Navigation Links (Syncliq Clean Horizontal Row) */}
        <nav className="hidden lg:flex items-center space-x-1">
          {NAV_LINKS.map((item) => {
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`px-3.5 py-1.5 rounded-full text-[13.5px] font-medium transition cursor-pointer ${
                  active
                    ? "bg-[#F3F6FF] dark:bg-[#16233E] text-[#2668FF] dark:text-[#4D84FF]"
                    : "text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9]/70 dark:hover:bg-[#16233E]/60"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center space-x-2.5">
          {/* Compact Search Pill on Desktop */}
          <form onSubmit={handleSearch} className="hidden xl:block relative w-44">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search ticker..."
              className="w-full rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] py-1.5 pl-8 pr-3 text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:border-[#2668FF] focus:outline-none"
            />
          </form>

          <div className="hidden sm:block">
            <ModeToggle />
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] text-[#475569] hover:border-[#DCE6FF] hover:text-[#2668FF] transition cursor-pointer"
            aria-label="Toggle Theme"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-[#2668FF]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate("live")}
            className="hidden sm:inline-flex items-center space-x-1.5 syncliq-btn-primary px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <span>Open Terminal</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] text-[#475569] lg:hidden"
            aria-label="Menu"
          >
            {mobileOpen ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="border-t border-[#E6EAF2] dark:border-[#1E2C45] bg-white dark:bg-[#121B2E] px-4 py-4 space-y-3 lg:hidden">
          <form onSubmit={handleSearch} className="relative">
            <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-[#94A3B8]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search NSE symbol (RELIANCE, TCS)..."
              className="w-full rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#F8FAFC] dark:bg-[#090E1A] py-2 pl-9 pr-4 text-xs text-[#0F172A] dark:text-[#F8FAFC]"
            />
          </form>
          <div className="grid grid-cols-2 gap-2">
            {NAV_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
                className="rounded-xl border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#FAFAFA] dark:bg-[#0F1627] px-3 py-2 text-left text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#E6EAF2] dark:border-[#1E2C45]">
            <ModeToggle />
            <button
              type="button"
              onClick={() => {
                onNavigate("live");
                setMobileOpen(false);
              }}
              className="syncliq-btn-primary px-4 py-1.5 text-xs font-semibold"
            >
              Open Terminal
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
