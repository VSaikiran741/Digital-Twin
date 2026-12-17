"use client";

import { Loader2, Lock, ShieldCheck, X } from "lucide-react";
import type { SecurityReport } from "@/types";

interface Props {
  open: boolean;
  loading: boolean;
  report: SecurityReport | null;
  onClose: () => void;
}

const RISK_STYLE: Record<string, string> = {
  HIGH: "bg-[#E5484D]/10 text-[#E5484D] border-[#E5484D]/25",
  MEDIUM: "bg-[#E0A94F]/10 text-[#E0A94F] border-[#E0A94F]/25",
  LOW: "bg-[#4CC38A]/10 text-[#4CC38A] border-[#4CC38A]/25",
};

export default function SecurityModal({ open, loading, report, onClose }: Props) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 sm:p-6" onClick={onClose}>
      <div
        className="w-full max-w-4xl bg-[#111214] border border-white/[0.1] rounded-[6px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 bg-[#161719] border-b border-white/[0.08] gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-7 h-7 rounded-[5px] bg-[#1D1F22] border border-white/[0.08] flex items-center justify-center shrink-0">
              <ShieldCheck size={15} strokeWidth={1.5} className="text-[#10B981]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-medium text-[#EDEDED]">Security & auth boundary audit</h2>
              <p className="text-xs text-[#85858B] truncate">
                Traces Spring SecurityConfig, NestJS guards, and FastAPI dependencies across REST routes
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close security report"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#EDEDED] hover:bg-[#2A2A2D] transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#38BDF8]"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto scrollbar-thin p-6 space-y-5">
          {loading ? (
            <div className="flex items-center justify-center py-12 gap-3 text-xs text-[#A1A1A6]">
              <Loader2 size={16} strokeWidth={1.5} className="text-[#10B981] animate-spin" />
              <span>Auditing security boundaries</span>
            </div>
          ) : !report ? (
            <div className="text-xs text-[#85858B] py-8 text-center">Security report unavailable.</div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-white/[0.08] bg-[#141415] p-3">
                  <div className="text-xs text-[#85858B]">Endpoints</div>
                  <div className="text-xl font-mono font-medium text-[#EDEDED] mt-1 tabular-nums">
                    {report.summary.totalEndpoints}
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#141415] p-3">
                  <div className="text-xs text-[#85858B]">Public routes</div>
                  <div className="text-xl font-mono font-medium text-[#E0A94F] mt-1 tabular-nums">
                    {report.summary.publicCount}
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#141415] p-3">
                  <div className="text-xs text-[#85858B]">Protected</div>
                  <div className="text-xl font-mono font-medium text-[#4CC38A] mt-1 tabular-nums">
                    {report.summary.protectedCount}
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#141415] p-3">
                  <div className="text-xs text-[#85858B]">High-risk writes</div>
                  <div className="text-xl font-mono font-medium text-[#E5484D] mt-1 tabular-nums">
                    {report.summary.highRiskCount}
                  </div>
                </div>
              </div>

              {report.authFlow.length > 0 && (
                <div className="rounded-xl border border-white/[0.08] bg-[#141415] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#85858B]">
                    <Lock size={15} strokeWidth={1.5} className="text-[#10B981]" />
                    <span>Detected authentication token path</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#EDEDED]">
                    {report.authFlow.map((node, i) => (
                      <span key={`${node}-${i}`} className="flex items-center gap-2">
                        <span className="px-2 py-1 rounded bg-[#232325] border border-white/[0.08]">{node}</span>
                        {i < report.authFlow.length - 1 && <span className="text-[#85858B]">→</span>}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {report.rules.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#85858B]">
                    Security rules parsed ({report.configFiles.join(", ") || "inline guards"})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {report.rules.map((r, i) => (
                      <span
                        key={i}
                        className="text-[11px] font-mono px-2 py-1 rounded border border-white/[0.08] bg-[#141415] text-[#A1A1A6]"
                      >
                        <span className="text-[#EDEDED]">{r.pattern}</span> →{" "}
                        <span className={r.access === "permitAll" ? "text-[#E0A94F]" : "text-[#4CC38A]"}>
                          {r.access}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="border border-white/[0.08] rounded-xl overflow-x-auto bg-[#141415]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-xs text-[#85858B] bg-[#232325] border-b border-white/[0.08]">
                      <th className="py-3 px-4 font-medium">Exposure</th>
                      <th className="py-3 px-4 font-medium">Endpoint</th>
                      <th className="py-3 px-4 font-medium">Controller</th>
                      <th className="py-3 px-4 font-medium">Matched rule</th>
                      <th className="py-3 px-4 font-medium">Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {report.endpoints.map((ep, i) => (
                      <tr key={i} className="hover:bg-[#19191B] align-top transition-colors duration-150">
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block text-[11px] font-mono px-2 py-0.5 rounded border ${
                              ep.exposure === "PUBLIC"
                                ? "bg-[#E0A94F]/10 text-[#E0A94F] border-[#E0A94F]/25"
                                : "bg-[#4CC38A]/10 text-[#4CC38A] border-[#4CC38A]/25"
                            }`}
                          >
                            {ep.exposure}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#EDEDED] whitespace-nowrap">
                          {ep.method} {ep.path}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#34D399] whitespace-nowrap">
                          {ep.controller}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#A1A1A6]">
                          <div className="font-mono text-[#EDEDED]">{ep.matchedRule}</div>
                          <div className="text-[11px] text-[#85858B] mt-0.5">{ep.note}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-block text-[11px] font-mono px-2 py-0.5 rounded border ${RISK_STYLE[ep.risk]}`}>
                            {ep.risk}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-4 bg-[#232325] border-t border-white/[0.08] flex justify-end">
          <button
            onClick={onClose}
            className="h-9 text-xs font-medium px-4 rounded-lg bg-[#19191B] border border-white/[0.08] text-[#EDEDED] hover:bg-[#2A2A2D] hover:border-white/[0.16] transition-colors duration-150"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
