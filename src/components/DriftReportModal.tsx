"use client";

import { CheckCircle2, ShieldAlert, X } from "lucide-react";
import type { DriftViolation } from "@/types";

interface Props {
  violations: DriftViolation[] | null;
  loading: boolean;
  onClose: () => void;
}

const SEVERITY_STYLE: Record<string, string> = {
  HIGH: "bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/30",
  MEDIUM: "bg-[#EAB308]/10 text-[#EAB308] border-[#EAB308]/30",
  LOW: "bg-[#60A5FA]/10 text-[#60A5FA] border-[#60A5FA]/30",
};

export default function DriftReportModal({ violations, loading, onClose }: Props) {
  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6" onClick={onClose}>
      <div
        className="w-full max-w-3xl bg-[#151E2E] border border-[#263449] rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#182235] border-b border-[#263449]">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-md bg-[#151E2E] border border-[#263449] flex items-center justify-center">
              <ShieldAlert size={15} className="text-[#EAB308]" />
            </span>
            <div>
              <h2 className="text-xs font-semibold text-[#E5E7EB]">Architecture Drift Report</h2>
              <p className="text-[10px] text-[#64748B] font-mono">layer rules · cycle detection · API-boundary checks</p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#94A3B8] hover:text-[#E5E7EB] transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto scrollbar-thin p-5">
          {loading ? (
            <div className="flex items-center justify-center py-12 gap-2.5 text-xs text-[#94A3B8]">
              <span className="w-4 h-4 border-2 border-[#EAB308] border-t-transparent rounded-full animate-spin" />
              Analyzing the graph for architecture drift…
            </div>
          ) : !violations || violations.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <CheckCircle2 size={36} className="text-[#22C55E] mb-2" />
              <p className="text-xs text-[#E5E7EB] font-medium">No drift detected. Architecture is compliant.</p>
              <p className="text-[11px] text-[#64748B] mt-1">All layered-architecture rules pass against current graph definitions.</p>
            </div>
          ) : (
            <div className="border border-[#263449] rounded-md overflow-hidden bg-[#0B1120]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-[#64748B] bg-[#182235] border-b border-[#263449]">
                    <th className="py-2 px-3 font-medium">Severity</th>
                    <th className="py-2 px-3 font-medium">Rule</th>
                    <th className="py-2 px-3 font-medium">Description</th>
                    <th className="py-2 px-3 font-medium">Location</th>
                  </tr>
                </thead>
                <tbody>
                  {violations.map((v, i) => (
                    <tr key={i} className="border-b border-[#263449]/70 hover:bg-[#151E2E] align-top transition-colors">
                      <td className="py-2.5 px-3">
                        <span className={`inline-block text-[9px] font-mono font-bold px-2 py-0.5 rounded border ${SEVERITY_STYLE[v.severity]}`}>
                          {v.severity}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#E5E7EB] whitespace-nowrap">{v.rule}</td>
                      <td className="py-2.5 px-3 text-xs text-[#94A3B8] leading-relaxed">{v.description}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#38BDF8] whitespace-nowrap">{v.file}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-[#182235] border-t border-[#263449] flex justify-end">
          <button
            onClick={onClose}
            className="text-xs font-medium px-3.5 py-1.5 rounded-md bg-[#151E2E] border border-[#263449] text-[#E5E7EB] hover:bg-[#182235] hover:border-[#334155] transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
