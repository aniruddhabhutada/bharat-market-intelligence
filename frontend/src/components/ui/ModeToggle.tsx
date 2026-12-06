"use client";

import React from "react";
import { BookOpen, BarChart2 } from "lucide-react";
import { useExperienceMode } from "@/context/ExperienceModeContext";

/**
 * ModeToggle — Syncliq-inspired segmented pill switching between "Simple View" and "Advanced View".
 */
export const ModeToggle: React.FC = () => {
  const { setMode, isBeginner } = useExperienceMode();

  return (
    <div
      role="group"
      aria-label="Experience Mode Toggle"
      className="inline-flex items-center rounded-full border border-[#E6EAF2] dark:border-[#1E2C45] bg-[#F1F5F9] dark:bg-[#090E1A] p-0.5 text-xs"
    >
      <button
        type="button"
        onClick={() => setMode("beginner")}
        aria-pressed={isBeginner}
        className={`flex items-center space-x-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
          isBeginner
            ? "bg-white dark:bg-[#17233B] text-[#0F172A] dark:text-[#F8FAFC] shadow-[0_1px_2px_rgba(15,23,42,0.08)]"
            : "text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
        }`}
      >
        <BookOpen className={`h-3.5 w-3.5 ${isBeginner ? "text-[#2668FF] dark:text-[#4D84FF]" : ""}`} />
        <span>Simple</span>
      </button>

      <button
        type="button"
        onClick={() => setMode("advanced")}
        aria-pressed={!isBeginner}
        className={`flex items-center space-x-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
          !isBeginner
            ? "bg-white dark:bg-[#17233B] text-[#0F172A] dark:text-[#F8FAFC] shadow-[0_1px_2px_rgba(15,23,42,0.08)]"
            : "text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
        }`}
      >
        <BarChart2 className={`h-3.5 w-3.5 ${!isBeginner ? "text-[#2668FF] dark:text-[#4D84FF]" : ""}`} />
        <span>Advanced</span>
      </button>
    </div>
  );
};

export default ModeToggle;
