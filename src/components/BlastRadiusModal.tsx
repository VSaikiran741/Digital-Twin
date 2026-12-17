"use client";

import { useState } from "react";
import { Check, Copy, Crosshair, X } from "lucide-react";
import type { BlastRadiusResult } from "@/types";

interface Props {
  component: string | null;
  result: BlastRadiusResult | null;
  onChangeAction?: (action: "modify" | "rename_endpoint" | "remove") => void;
  onClose: () => void;
}

function Tier({
  title,
  tone,
  dot,
  names,
  empty,
}: {
  title: string;
  tone: string;
  dot: string;
  names: string[];
  empty: string;
}) {
  return (
    <div>
      <div className={`flex items-center gap-2 text-xs font-medium ${tone}`}>
        <span className={`w-2 h-2 rounded-full shrink-0 ${dot}`} />
        <span>{title}</span>
        <span className="text-[#85858B] font-mono tabular-nums">({names.length})</span>
      </div>
      <div className="mt-2 ml-4 border-l border-white/[0.08] pl-3 space-y-1 min-h-[20px]">
        {names.length === 0 ? (
          <div className="text-xs text-[#85858B]">{empty}</div>
        ) : (
          names.map((n) => (
            <div key={n} className="py-1 text-xs font-mono text-[#EDEDED]">
              {n}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

const fmt = (n: string) => n.replace(/@(frontend|backend)$/, "");

const RISK_STYLE: Record<string, string> = {
  CRITICAL: "bg-[#E5484D]/15 text-[#E5484D] border-[#E5484D]/40",
  HIGH: "bg-[#E5484D]/10 text-[#E5484D] border-[#E5484D]/25",
  MEDIUM: "bg-[#E0A94F]/10 text-[#E0A94F] border-[#E0A94F]/25",
  LOW: "bg-[#4CC38A]/10 text-[#4CC38A] border-[#4CC38A]/25",
};

export default function BlastRadiusModal({ component, result, onChangeAction, onClose }: Props) {
  const [copied, setCopied] = useState(false);
  if (!component || !result) return null;

  const total = result.high.length + result.medium.length + result.low.length;
  const riskScore = result.riskScore ?? 0;
  const riskLevel = result.riskLevel ?? "LOW";
  const currentAction = result.simulation?.action ?? "modify";

  const copyChecklist = async () => {
    const lines = result.simulation?.checklist ?? [];
    if (lines.length === 0) return;
    try {
      await navigator.clipboard.writeText(lines.map((l) => `- [ ] ${l}`).join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 sm:p-6" onClick={onClose}>
      <div
        className="w-full max-w-xl bg-[#111214] border border-white/[0.1] rounded-[6px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 bg-[#161719] border-b border-white/[0.08] gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#E5484D]/10 border border-[#E5484D]/25 flex items-center justify-center shrink-0">
              <Crosshair size={16} strokeWidth={1.5} className="text-[#E5484D]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-medium text-[#EDEDED] truncate">
                Blast radius & what-if simulator: <span className="text-[#34D399] font-mono">{fmt(component)}</span>
              </h2>
              <p className="text-xs text-[#85858B] truncate">
                Weighted reverse dependency traversal across CALLS_REMOTE, INJECTS, and USES edges
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close blast radius"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#EDEDED] hover:bg-[#2A2A2D] transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#38BDF8]"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="max-h-[64vh] overflow-y-auto scrollbar-thin p-6 space-y-5">
          {/* Risk Score + What-If Simulator Controls */}
          <div className="rounded-xl border border-white/[0.08] bg-[#141415] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[#85858B]">Change risk score</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-mono font-medium text-[#EDEDED] tabular-nums">{riskScore}</span>
                  <span className="text-xs font-mono text-[#85858B]">/ 100</span>
                </div>
              </div>
              <span className={`text-xs font-mono font-medium px-2.5 py-1 rounded border ${RISK_STYLE[riskLevel]}`}>
                {riskLevel} RISK
              </span>
            </div>
            <div className="h-1.5 rounded bg-[#232325] overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  riskScore >= 75
                    ? "bg-[#E5484D]"
                    : riskScore >= 45
                      ? "bg-[#E0A94F]"
                      : "bg-[#4CC38A]"
                }`}
                style={{ width: `${riskScore}%` }}
              />
            </div>

            {onChangeAction && (
              <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[#85858B]">What-if scenario:</span>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      ["modify", "Modify internals"],
                      ["rename_endpoint", "Rename route / DTO"],
                      ["remove", "Delete component"],
                    ] as ["modify" | "rename_endpoint" | "remove", string][]
                  ).map(([act, label]) => (
                    <button
                      key={act}
                      type="button"
                      onClick={() => onChangeAction(act)}
                      className={`h-7 px-2.5 rounded-md text-[11px] font-medium border transition-colors duration-150 ${
                        currentAction === act
                          ? "bg-[#E5484D]/15 border-[#E5484D]/40 text-[#EDEDED]"
                          : "bg-[#19191B] border-white/[0.08] text-[#A1A1A6] hover:text-[#EDEDED]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <Tier
              title="Direct impact · Depth 1"
              tone="text-[#E5484D]"
              dot="bg-[#E5484D]"
              names={result.high.map(fmt)}
              empty="No direct callers"
            />
            <Tier
              title="Indirect impact · Depth 2"
              tone="text-[#E0A94F]"
              dot="bg-[#E0A94F]"
              names={result.medium.map(fmt)}
              empty="No second-order dependents"
            />
            <Tier
              title="Transitive impact · Depth 3+"
              tone="text-[#E09F5A]"
              dot="bg-[#E09F5A]"
              names={result.low.map(fmt)}
              empty="No transitive dependents"
            />
          </div>

          {result.simulation && result.simulation.brokenEndpoints.length > 0 && (
            <div className="rounded-xl border border-[#E5484D]/25 bg-[#E5484D]/5 p-4 space-y-2">
              <div className="text-xs font-medium text-[#E5484D]">
                Cross-stack contracts at risk ({result.simulation.brokenEndpoints.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {result.simulation.brokenEndpoints.map((ep) => (
                  <span
                    key={ep}
                    className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#141415] border border-[#E5484D]/25 text-[#EDEDED]"
                  >
                    {ep}
                  </span>
                ))}
              </div>
            </div>
          )}

          {result.simulation && result.simulation.checklist.length > 0 && (
            <div className="rounded-xl border border-white/[0.08] bg-[#141415] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#85858B]">Pre-change verification checklist</span>
                <button
                  type="button"
                  onClick={copyChecklist}
                  className="h-7 px-2.5 rounded-md border border-white/[0.08] bg-[#19191B] hover:bg-[#232325] text-[11px] text-[#A1A1A6] hover:text-[#EDEDED] flex items-center gap-1.5"
                >
                  {copied ? <Check size={14} strokeWidth={1.5} className="text-[#4CC38A]" /> : <Copy size={14} strokeWidth={1.5} />}
                  <span>{copied ? "Copied" : "Copy checklist"}</span>
                </button>
              </div>
              <ul className="space-y-1.5 text-xs font-mono text-[#A1A1A6]">
                {result.simulation.checklist.map((item, i) => (
                  <li key={i} className="truncate">
                    • {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-[#232325] border-t border-white/[0.08] flex items-center justify-between gap-3">
          <span className="text-xs text-[#A1A1A6] tabular-nums">
            Total affected: <span className="text-[#EDEDED] font-mono font-medium">{total}</span> components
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
