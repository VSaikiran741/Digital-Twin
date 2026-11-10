"use client";

import { useState } from "react";
import {
  BrainCircuit,
  RefreshCw,
  ShieldAlert,
  Crosshair,
  FlaskConical,
  Eye,
  EyeOff,
} from "lucide-react";
import type { StatusResponse } from "@/types";

interface Props {
  status: (StatusResponse & { error?: string | null }) | null;
  scanning: boolean;
  blastMode: boolean;
  onToggleBlastMode: (v: boolean) => void;
  onRescan: () => void;
  onOpenDrift: () => void;
  onEvaluate: () => void;
  evaluating: boolean;
  highlightActive: boolean;
  onClearHighlight: () => void;
}

export default function Navbar({
  status,
  scanning,
  blastMode,
  onToggleBlastMode,
  onRescan,
  onOpenDrift,
  onEvaluate,
  evaluating,
  highlightActive,
  onClearHighlight,
}: Props) {
  const [hovered, setHovered] = useState<string | null>(null);
  const ok = status && status.status === "running";

  const btnClass =
    "flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border border-[#263449] bg-[#151E2E] text-[#94A3B8] hover:text-[#E5E7EB] hover:bg-[#182235] hover:border-[#334155] transition-colors disabled:opacity-50";

  return (
    <header className="h-13 shrink-0 bg-[#0B1120] border-b border-[#263449] px-4 flex items-center justify-between gap-4 z-30 relative select-none">
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-7 h-7 rounded-md bg-[#151E2E] border border-[#263449] flex items-center justify-center">
          <BrainCircuit size={15} className="text-[#22C7D6]" />
        </span>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#E5E7EB] tracking-tight flex items-center gap-1.5">
            <span>CodeContext <span className="text-[#22C7D6]">AI</span></span>
            <span className="text-[10px] font-mono px-1 py-0.2 rounded bg-[#151E2E] border border-[#263449] text-[#64748B]">v2</span>
          </div>
          <div className="text-[10px] text-[#64748B] truncate font-mono">
            {status ? `${status.components} components · ${status.edges} edges` : "connecting…"}
          </div>
        </div>

        <span
          className={`ml-2 hidden sm:flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md border ${
            ok
              ? "bg-[#22C55E]/10 border-[#22C55E]/30 text-[#22C55E]"
              : "bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]"
          }`}
          title={status?.error ?? (ok ? "File watcher active on both repositories" : "Pipeline degraded")}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${ok ? "bg-[#22C55E]" : "bg-[#EF4444]"}`} />
          {ok ? `Watching ${status.repos} repos` : "Degraded"}
        </span>
      </div>

      <div className="flex items-center gap-2">
        {highlightActive && (
          <button onClick={onClearHighlight} className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border border-[#22C7D6]/40 bg-[#22C7D6]/10 text-[#22C7D6] hover:bg-[#22C7D6]/20 transition-colors">
            <EyeOff size={13} />
            Clear evidence
          </button>
        )}
        <button
          onClick={onRescan}
          disabled={scanning}
          onMouseEnter={() => setHovered("rescan")}
          onMouseLeave={() => setHovered(null)}
          className={btnClass}
        >
          <RefreshCw size={13} className={scanning ? "animate-spin" : hovered === "rescan" ? "rotate-90 transition-transform" : "transition-transform"} />
          {scanning ? "Scanning…" : "Rescan"}
        </button>
        <button
          onClick={onOpenDrift}
          className={btnClass}
        >
          <ShieldAlert size={13} className="text-[#EAB308]" />
          Drift Report
        </button>
        <button
          onClick={() => onToggleBlastMode(!blastMode)}
          className={`${btnClass} ${
            blastMode
              ? "!bg-[#EF4444]/10 !border-[#EF4444]/50 !text-[#EF4444]"
              : ""
          }`}
        >
          <Crosshair size={13} className={blastMode ? "text-[#EF4444]" : ""} />
          {blastMode ? "Exit Blast Mode" : "Blast Radius Mode"}
        </button>
        <button
          onClick={onEvaluate}
          disabled={evaluating}
          className={btnClass}
        >
          {evaluating ? (
            <span className="w-3 h-3 border-2 border-[#22C55E] border-t-transparent rounded-full animate-spin" />
          ) : (
            <FlaskConical size={13} className="text-[#22C55E]" />
          )}
          {evaluating ? "Evaluating…" : "Evaluate"}
        </button>
        {!highlightActive && (
          <span className="hidden xl:flex items-center gap-1 text-[10px] text-[#64748B] font-mono pl-1">
            <Eye size={11} /> grounded citations
          </span>
        )}
      </div>
    </header>
  );
}
