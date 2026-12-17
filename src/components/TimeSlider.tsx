"use client";

import { GitCommitHorizontal, History, Maximize2, Minus, Plus } from "lucide-react";
import type { GitCommitEntry } from "@/types";

interface Props {
  total: number;
  value: number; // 5..100
  onChange: (value: number) => void;
  visible: number;
  historySource?: "git" | "timeline";
  commits?: GitCommitEntry[];
  zoom?: number;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onFitView?: () => void;
  scanning?: boolean;
  storageMode?: string;
}

export default function TimeSlider({
  total,
  value,
  onChange,
  visible,
  historySource = "timeline",
  commits = [],
  zoom = 1,
  onZoomIn,
  onZoomOut,
  onFitView,
  scanning = false,
  storageMode,
}: Props) {
  const hasGitCommits = historySource === "git" && commits.length > 0;
  const activeIdx = hasGitCommits
    ? Math.min(commits.length - 1, Math.max(0, Math.round(((value - 5) / 95) * (commits.length - 1))))
    : -1;
  const activeCommit = activeIdx >= 0 ? commits[activeIdx] : null;

  return (
    <div className="w-full h-9 bg-[#111214] border-t border-white/[0.08] px-3 flex items-center gap-3 select-none">
      <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#34D399] shrink-0">
        {hasGitCommits ? (
          <GitCommitHorizontal size={14} strokeWidth={1.5} />
        ) : (
          <History size={14} strokeWidth={1.5} />
        )}
        <span className="hidden sm:inline">{hasGitCommits ? "Git replay" : "Git replay"}</span>
      </span>

      <span className="hidden md:inline text-[11px] text-[#71717A] font-mono shrink-0">
        {hasGitCommits ? commits[0]?.shortHash : "Start"}
      </span>

      <input
        type="range"
        min={5}
        max={100}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981] rounded"
        aria-label={hasGitCommits ? "Replay architecture across git commits" : "Reveal components over sync history"}
      />

      {activeCommit ? (
        <span
          className="hidden xl:inline-block max-w-[200px] truncate text-[11px] font-mono text-[#A1A1AA] shrink-0"
          title={`${activeCommit.shortHash} (${activeCommit.author}) ${activeCommit.message}`}
        >
          <span className="text-[#34D399]">{activeCommit.shortHash}</span>{" "}
          <span>{activeCommit.message}</span>
        </span>
      ) : (
        <span className="hidden md:inline text-[11px] text-[#71717A] font-mono shrink-0">Latest</span>
      )}

      <span className="text-[11px] text-[#EDEDED] font-mono shrink-0 tabular-nums">
        {visible}/{total} nodes
      </span>

      <div className="hidden sm:flex items-center gap-1 border-l border-white/[0.08] pl-2.5 shrink-0">
        <button
          type="button"
          onClick={onZoomOut}
          title="Zoom out"
          aria-label="Zoom out"
          className="w-6 h-6 flex items-center justify-center rounded-[4px] text-[#A1A1AA] hover:text-[#EDEDED] hover:bg-[#1D1F22] transition-colors duration-100"
        >
          <Minus size={12} strokeWidth={1.5} />
        </button>
        <span className="w-10 text-center text-[11px] font-mono text-[#A1A1AA] tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={onZoomIn}
          title="Zoom in"
          aria-label="Zoom in"
          className="w-6 h-6 flex items-center justify-center rounded-[4px] text-[#A1A1AA] hover:text-[#EDEDED] hover:bg-[#1D1F22] transition-colors duration-100"
        >
          <Plus size={12} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={onFitView}
          title="Fit graph to view"
          aria-label="Fit view"
          className="h-6 px-1.5 flex items-center gap-1 rounded-[4px] text-[11px] font-mono text-[#A1A1AA] hover:text-[#EDEDED] hover:bg-[#1D1F22] transition-colors duration-100"
        >
          <Maximize2 size={11} strokeWidth={1.5} />
          <span className="hidden lg:inline">Fit</span>
        </button>
      </div>

      <div className="hidden md:flex items-center gap-1.5 border-l border-white/[0.08] pl-2.5 text-[11px] font-mono text-[#71717A] shrink-0">
        <span
          className={`w-1.5 h-1.5 rounded-full ${scanning ? "bg-[#EAB308]" : "bg-[#10B981]"}`}
        />
        <span>{scanning ? "Scanning" : storageMode ?? "Ready"}</span>
      </div>
    </div>
  );
}
