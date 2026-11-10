"use client";

import { CheckCircle2, AlertTriangle, FlaskConical, X } from "lucide-react";
import type { EvaluationReport } from "@/types";

interface Props {
  report: EvaluationReport | null;
  onClose: () => void;
}

function SplitCard({ title, data }: { title: string; data: { avg_recall: number; avg_confidence: number; count: number } }) {
  const pct = Math.round(data.avg_recall * 100);
  const confPct = Math.round(data.avg_confidence * 100);

  return (
    <div className="flex-1 rounded-md border border-[#263449] bg-[#182235] p-3.5">
      <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-mono font-medium">{title}</div>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className="text-2xl font-bold text-[#22C55E] font-mono">{pct}%</span>
        <span className="text-xs text-[#94A3B8]">component recall</span>
      </div>
      <div className="mt-1 text-xs text-[#94A3B8]">
        avg confidence <span className="text-[#38BDF8] font-mono">{confPct}%</span> · {data.count} test queries
      </div>
      <div className="mt-2.5 h-1.5 rounded bg-[#263449] overflow-hidden">
        <div className="h-full bg-[#22C55E]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function EvaluateModal({ report, onClose }: Props) {
  if (!report) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6" onClick={onClose}>
      <div
        className="w-full max-w-3xl bg-[#151E2E] border border-[#263449] rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#182235] border-b border-[#263449]">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-md bg-[#22C55E]/10 border border-[#22C55E]/30 flex items-center justify-center">
              <FlaskConical size={15} className="text-[#22C55E]" />
            </span>
            <div>
              <h2 className="text-xs font-semibold text-[#E5E7EB]">Golden Dataset Evaluation Benchmark</h2>
              <p className="text-[10px] text-[#64748B] font-mono">component recall against expected architecture elements</p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#94A3B8] hover:text-[#E5E7EB] transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto scrollbar-thin p-5 space-y-4">
          <div className="flex gap-3">
            <SplitCard title="Dev split" data={report.dev} />
            <SplitCard title="Held-out split" data={report.heldout} />
          </div>

          <div className="border border-[#263449] rounded-md overflow-hidden bg-[#0B1120] divide-y divide-[#263449]">
            {report.details.map((d) => {
              const pass = d.recall >= 0.8;
              const warn = d.recall >= 0.5 && d.recall < 0.8;
              return (
                <div key={d.id} className="px-4 py-3 flex flex-col gap-1 hover:bg-[#151E2E] transition-colors">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      {pass ? (
                        <CheckCircle2 size={15} className="text-[#22C55E] shrink-0" />
                      ) : warn ? (
                        <AlertTriangle size={15} className="text-[#EAB308] shrink-0" />
                      ) : (
                        <AlertTriangle size={15} className="text-[#EF4444] shrink-0" />
                      )}
                      <span className="text-xs text-[#E5E7EB] font-medium leading-snug truncate">{d.question}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-[#263449] text-[#94A3B8] uppercase bg-[#182235]">
                        {d.split}
                      </span>
                      <span
                        className={`text-xs font-mono font-semibold ${
                          pass ? "text-[#22C55E]" : warn ? "text-[#EAB308]" : "text-[#EF4444]"
                        }`}
                      >
                        {Math.round(d.recall * 100)}%
                      </span>
                    </div>
                  </div>
                  {d.missed.length > 0 && (
                    <div className="text-[10px] text-[#64748B] font-mono pl-6">
                      missed elements: {d.missed.join(", ")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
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
