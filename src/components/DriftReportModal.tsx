"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Loader2, ShieldAlert, Wrench, X } from "lucide-react";
import type { DriftViolation } from "@/types";

interface Props {
  violations: DriftViolation[] | null;
  loading: boolean;
  onClose: () => void;
}

const SEVERITY_STYLE: Record<string, string> = {
  HIGH: "bg-[#E5484D]/10 text-[#E5484D] border-[#E5484D]/25",
  MEDIUM: "bg-[#E0A94F]/10 text-[#E0A94F] border-[#E0A94F]/25",
  LOW: "bg-[#38BDF8]/10 text-[#38BDF8] border-[#38BDF8]/25",
};

type CategoryFilter = "ALL" | "ARCHITECTURE" | "SYNTAX" | "CONTRACT" | "LOGIC";

export default function DriftReportModal({ violations, loading, onClose }: Props) {
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [expandedPatch, setExpandedPatch] = useState<number | null>(null);

  const counts = useMemo(() => {
    const map: Record<CategoryFilter, number> = { ALL: 0, ARCHITECTURE: 0, SYNTAX: 0, CONTRACT: 0, LOGIC: 0 };
    for (const v of violations ?? []) {
      map.ALL++;
      const cat = (v.category ?? "ARCHITECTURE") as CategoryFilter;
      if (cat in map) map[cat]++;
    }
    return map;
  }, [violations]);

  const filtered = useMemo(() => {
    if (!violations) return [];
    if (category === "ALL") return violations;
    return violations.filter((v) => (v.category ?? "ARCHITECTURE") === category);
  }, [violations, category]);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 sm:p-6" onClick={onClose}>
      <div
        className="w-full max-w-4xl bg-[#111214] border border-white/[0.1] rounded-[6px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 bg-[#161719] border-b border-white/[0.08] gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#19191B] border border-white/[0.08] flex items-center justify-center shrink-0">
              <ShieldAlert size={16} strokeWidth={1.5} className="text-[#A1A1A6]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-medium text-[#EDEDED]">Architecture & contract diagnostics</h2>
              <p className="text-xs text-[#85858B] truncate">
                Layer rules, AST syntax checks, broken API contracts, DTO mismatches, and refactor patches
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close drift report"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#EDEDED] hover:bg-[#2A2A2D] transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#38BDF8]"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {!loading && violations && violations.length > 0 && (
          <div className="px-6 py-2.5 bg-[#141415] border-b border-white/[0.08] flex flex-wrap items-center gap-2">
            {(
              [
                ["ALL", "All"],
                ["ARCHITECTURE", "Architecture"],
                ["CONTRACT", "Contracts & DTOs"],
                ["SYNTAX", "Syntax"],
                ["LOGIC", "Logic"],
              ] as [CategoryFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setCategory(key);
                  setExpandedPatch(null);
                }}
                className={`h-7 px-2.5 rounded-[4px] text-xs font-medium border transition-colors duration-150 flex items-center gap-1.5 ${
                  category === key
                    ? "bg-[#10B981]/15 border-[#10B981]/40 text-[#34D399]"
                    : "bg-[#161719] border-white/[0.08] text-[#A1A1AA] hover:text-[#EDEDED]"
                }`}
              >
                <span>{label}</span>
                <span className="font-mono text-[11px] text-[#85858B] tabular-nums">{counts[key]}</span>
              </button>
            ))}
          </div>
        )}

        <div className="max-h-[60vh] overflow-y-auto scrollbar-thin p-6">
          {loading ? (
            <div className="flex items-center justify-center py-12 gap-3 text-xs text-[#A1A1A6]">
              <Loader2 size={16} strokeWidth={1.5} className="text-[#10B981] animate-spin" />
              <span>Analyzing architecture, syntax, and cross-stack contracts</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <CheckCircle2 size={32} strokeWidth={1.5} className="text-[#4CC38A] mb-3" />
              <p className="text-sm text-[#EDEDED] font-medium">No findings in this category</p>
              <p className="text-xs text-[#85858B] mt-1">All rules and cross-stack contracts in this view passed cleanly.</p>
            </div>
          ) : (
            <div className="border border-white/[0.08] rounded-xl overflow-hidden bg-[#141415] divide-y divide-white/[0.06]">
              {filtered.map((v, i) => {
                const isOpen = expandedPatch === i;
                return (
                  <div key={`${v.rule}-${v.file}-${i}`} className="hover:bg-[#19191B]/70 transition-colors duration-150">
                    <div className="px-4 py-3 grid grid-cols-1 md:grid-cols-[88px_170px_1fr_auto] gap-3 items-start text-xs">
                      <div>
                        <span
                          className={`inline-block text-[11px] font-mono font-medium px-2 py-0.5 rounded border ${SEVERITY_STYLE[v.severity]}`}
                        >
                          {v.severity}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono text-[#EDEDED] truncate">{v.rule}</div>
                        <div className="text-[11px] text-[#85858B] font-mono mt-0.5">
                          {v.category ?? "ARCHITECTURE"}
                        </div>
                      </div>
                      <div className="min-w-0 space-y-1">
                        <p className="text-[#A1A1A6] leading-5">{v.description}</p>
                        <div className="font-mono text-[11px] text-[#34D399] truncate">{v.file}</div>
                      </div>
                      <div className="flex items-center justify-end">
                        {v.fixPatch ? (
                          <button
                            type="button"
                            onClick={() => setExpandedPatch(isOpen ? null : i)}
                            className="h-7 px-2.5 rounded-md border border-white/[0.08] bg-[#232325] hover:bg-[#2A2A2D] text-[11px] font-medium text-[#EDEDED] flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Wrench size={14} strokeWidth={1.5} className="text-[#10B981]" />
                            <span>Preview fix</span>
                            {isOpen ? (
                              <ChevronDown size={14} strokeWidth={1.5} />
                            ) : (
                              <ChevronRight size={14} strokeWidth={1.5} />
                            )}
                          </button>
                        ) : null}
                      </div>
                    </div>
                    {isOpen && v.fixPatch && (
                      <div className="px-4 pb-4">
                        <div className="rounded-lg border border-white/[0.08] bg-[#0F0F10] overflow-hidden">
                          {v.fixTitle && (
                            <div className="px-3 py-2 border-b border-white/[0.08] bg-[#19191B] text-[11px] font-medium text-[#EDEDED]">
                              {v.fixTitle}
                            </div>
                          )}
                          <pre className="p-3 text-[11px] font-mono leading-5 overflow-x-auto text-[#A1A1A6]">
                            {v.fixPatch.split("\n").map((line, li) => {
                              const cls = line.startsWith("+")
                                ? "text-[#4CC38A] bg-[#4CC38A]/5 block"
                                : line.startsWith("-")
                                  ? "text-[#E5484D] bg-[#E5484D]/5 block"
                                  : "block";
                              return (
                                <span key={li} className={cls}>
                                  {line}
                                </span>
                              );
                            })}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-[#232325] border-t border-white/[0.08] flex items-center justify-between">
          <span className="text-xs text-[#85858B] font-mono tabular-nums">
            Showing {filtered.length} of {violations?.length ?? 0} findings
          </span>
          <button
            onClick={onClose}
            className="h-9 text-xs font-medium px-4 rounded-lg bg-[#19191B] border border-white/[0.08] text-[#EDEDED] hover:bg-[#2A2A2D] hover:border-white/[0.16] active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#38BDF8]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
