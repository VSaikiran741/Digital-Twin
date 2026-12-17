"use client";

import {
  Crosshair,
  FlaskConical,
  FolderGit2,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { StatusResponse } from "@/types";

interface Props {
  status: (StatusResponse & { error?: string | null }) | null;
  scanning: boolean;
  blastMode: boolean;
  onToggleBlastMode: (v: boolean) => void;
  onRescan: () => void;
  onOpenRepos: () => void;
  onOpenDrift: () => void;
  onOpenSecurity: () => void;
  onEvaluate: () => void;
  evaluating: boolean;
  leftOpen: boolean;
  onToggleLeft: () => void;
  rightOpen: boolean;
  onToggleRight: () => void;
  mobilePane: "left" | "graph" | "right";
  onChangeMobilePane: (pane: "left" | "graph" | "right") => void;
}

export default function Navbar({
  status,
  scanning,
  blastMode,
  onToggleBlastMode,
  onRescan,
  onOpenRepos,
  onOpenDrift,
  onOpenSecurity,
  onEvaluate,
  evaluating,
  leftOpen,
  onToggleLeft,
  rightOpen,
  onToggleRight,
  mobilePane,
  onChangeMobilePane,
}: Props) {
  const ok = status && status.status === "running";

  const btnClass =
    "h-7 flex items-center gap-1.5 text-[11.5px] font-medium px-2.5 rounded-[5px] border border-white/[0.08] bg-[#161719] text-[#EDEDED] hover:bg-[#1D1F22] hover:border-white/[0.16] active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-150 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981]";

  return (
    <header className="h-11 shrink-0 bg-[#111214] border-b border-white/[0.08] px-3 flex items-center justify-between gap-2 z-30 relative select-none">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleLeft}
          title={leftOpen ? "Collapse left sidebar" : "Expand left sidebar"}
          className="hidden lg:flex w-7 h-7 items-center justify-center rounded-[5px] text-[#A1A1AA] hover:text-[#EDEDED] hover:bg-[#1D1F22] border border-transparent hover:border-white/[0.08] transition-colors duration-150"
          aria-label={leftOpen ? "Collapse left sidebar" : "Expand left sidebar"}
        >
          {leftOpen ? (
            <PanelLeftClose size={15} strokeWidth={1.5} />
          ) : (
            <PanelLeftOpen size={15} strokeWidth={1.5} />
          )}
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <span className="w-4 h-4 rounded-[4px] bg-[#10B981] shrink-0" aria-hidden="true" />
          <span className="text-[12.5px] font-semibold tracking-tight text-[#EDEDED] truncate">
            CodeContext AI
          </span>
        </div>

        <span
          className="hidden sm:flex items-center gap-1.5 text-[11px] font-normal text-[#A1A1AA] pl-1"
          title={
            status?.error ??
            (ok
              ? `Storage: ${status.storageMode ?? "memory"} | Reasoner: ${status.llmMode ?? "grounded-synthesizer"}`
              : "Pipeline degraded")
          }
        >
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${ok ? "bg-[#10B981]" : "bg-[#EF4444]"}`} />
          <span className="truncate">
            {ok ? `Watching ${status.repos} repos` : "Connecting"}
          </span>
        </span>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-thin">
        {/* Responsive mobile/tablet workspace switcher */}
        <div className="flex lg:hidden items-center bg-[#0B0B0C] border border-white/[0.08] rounded-[5px] p-0.5 mr-1">
          {(["left", "graph", "right"] as const).map((pane) => (
            <button
              key={pane}
              type="button"
              onClick={() => onChangeMobilePane(pane)}
              className={`h-6 px-2 rounded-[4px] text-[11px] font-medium capitalize transition-colors duration-150 ${
                mobilePane === pane ? "bg-[#10B981]/15 text-[#34D399]" : "text-[#71717A] hover:text-[#EDEDED]"
              }`}
            >
              {pane === "left" ? "Files" : pane === "graph" ? "Graph" : "Inspect"}
            </button>
          ))}
        </div>

        <button onClick={onOpenRepos} className={btnClass} title="Connect GitHub repository">
          <FolderGit2 size={14} strokeWidth={1.5} className="text-[#34D399]" />
          <span className="hidden md:inline">Repos</span>
        </button>

        <button onClick={onRescan} disabled={scanning} className={btnClass}>
          {scanning ? (
            <Loader2 size={14} strokeWidth={1.5} className="text-[#A1A1AA] animate-spin" />
          ) : (
            <RefreshCw size={14} strokeWidth={1.5} className="text-[#A1A1AA]" />
          )}
          <span className="hidden md:inline">{scanning ? "Scanning" : "Rescan"}</span>
        </button>

        <button onClick={onOpenDrift} className={btnClass} title="Open diagnostics and refactor fixes">
          <ShieldAlert size={14} strokeWidth={1.5} className="text-[#A1A1AA]" />
          <span className="hidden md:inline">Diagnostics</span>
        </button>

        <button onClick={onOpenSecurity} className={btnClass} title="Security & auth boundary audit">
          <ShieldCheck size={14} strokeWidth={1.5} className="text-[#A1A1AA]" />
          <span className="hidden md:inline">Security</span>
        </button>

        <button
          onClick={() => onToggleBlastMode(!blastMode)}
          className={`${btnClass} ${
            blastMode ? "!bg-[#EF4444]/15 !border-[#EF4444]/40 !text-[#EDEDED]" : ""
          }`}
        >
          <Crosshair
            size={14}
            strokeWidth={1.5}
            className={blastMode ? "text-[#EF4444]" : "text-[#A1A1AA]"}
          />
          <span className="hidden md:inline">{blastMode ? "Exit blast" : "Blast radius"}</span>
        </button>

        <button onClick={onEvaluate} disabled={evaluating} className={btnClass}>
          {evaluating ? (
            <Loader2 size={14} strokeWidth={1.5} className="text-[#A1A1AA] animate-spin" />
          ) : (
            <FlaskConical size={14} strokeWidth={1.5} className="text-[#A1A1AA]" />
          )}
          <span className="hidden md:inline">{evaluating ? "Evaluating" : "Evaluate"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleRight}
          title={rightOpen ? "Collapse right sidebar" : "Expand right sidebar"}
          className="hidden lg:flex w-7 h-7 items-center justify-center rounded-[5px] text-[#A1A1AA] hover:text-[#EDEDED] hover:bg-[#1D1F22] border border-transparent hover:border-white/[0.08] transition-colors duration-150 ml-0.5"
          aria-label={rightOpen ? "Collapse right sidebar" : "Expand right sidebar"}
        >
          {rightOpen ? (
            <PanelRightClose size={15} strokeWidth={1.5} />
          ) : (
            <PanelRightOpen size={15} strokeWidth={1.5} />
          )}
        </button>
      </div>
    </header>
  );
}
