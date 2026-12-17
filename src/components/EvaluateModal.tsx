"use client";

import { CheckCircle2, AlertTriangle, FlaskConical, X } from "lucide-react";
import type { EvaluationReport, StrategyBenchmark } from "@/types";

interface Props {
  report: EvaluationReport | null;
  onClose: () => void;
}

function SplitCard({
  title,
  data,
}: {
  title: string;
  data: {
    avg_recall: number;
    avg_precision?: number;
    avg_f1?: number;
    avg_confidence: number;
    citation_validity?: number;
    count: number;
  };
}) {
  const pct = Math.round(data.avg_recall * 100);
  const f1Pct = data.avg_f1 !== undefined ? Math.round(data.avg_f1 * 100) : null;
  const citPct = data.citation_validity !== undefined ? Math.round(data.citation_validity * 100) : null;
  const confPct = Math.round(data.avg_confidence * 100);

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#141415] p-4">
      <div className="text-xs text-[#85858B] font-medium">{title}</div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-[28px] leading-none font-medium text-[#EDEDED] font-mono tabular-nums">
          {pct}%
        </span>
        <span className="text-xs text-[#A1A1A6]">component recall</span>
        {f1Pct !== null && (
          <span className="ml-auto text-xs font-mono text-[#34D399] tabular-nums">
            F1 {f1Pct}%
          </span>
        )}
      </div>
      <div className="mt-2 text-xs text-[#85858B] tabular-nums">
        Conf <span className="text-[#34D399] font-mono">{confPct}%</span>
        {citPct !== null ? ` · Citations ${citPct}%` : ""} across {data.count} queries
      </div>
      <div className="mt-3 h-1.5 rounded bg-[#232325] overflow-hidden">
        <div className="h-full bg-[#4CC38A]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function AblationRow({
  strategy,
  accent,
}: {
  strategy: StrategyBenchmark;
  accent: string;
}) {
  const recallPct = Math.round(strategy.avg_recall * 100);
  const confPct = Math.round(strategy.avg_confidence * 100);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-[#EDEDED] font-medium">{strategy.name}</span>
        <div className="flex items-center gap-3 font-mono tabular-nums text-[11px] text-[#A1A1A6]">
          <span>
            Recall <strong className="text-[#EDEDED]">{recallPct}%</strong>
          </span>
          {strategy.avg_f1 !== undefined && (
            <span>
              F1 <strong className="text-[#34D399]">{Math.round(strategy.avg_f1 * 100)}%</strong>
            </span>
          )}
          <span>
            Conf <strong className="text-[#34D399]">{confPct}%</strong>
          </span>
          <span className="text-[#85858B]">{strategy.avg_latency_ms}ms</span>
        </div>
      </div>
      <div className="h-2 rounded bg-[#232325] overflow-hidden">
        <div className={`h-full ${accent}`} style={{ width: `${recallPct}%` }} />
      </div>
    </div>
  );
}

export default function EvaluateModal({ report, onClose }: Props) {
  if (!report) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 sm:p-6" onClick={onClose}>
      <div
        className="w-full max-w-3xl bg-[#111214] border border-white/[0.1] rounded-[6px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 bg-[#161719] border-b border-white/[0.08] gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#19191B] border border-white/[0.08] flex items-center justify-center shrink-0">
              <FlaskConical size={16} strokeWidth={1.5} className="text-[#A1A1A6]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-medium text-[#EDEDED]">Golden dataset evaluation & ablation</h2>
              <p className="text-xs text-[#85858B] truncate">
                Component recall benchmark comparing Vector-only, Graph-only, and Hybrid Graph-RAG
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close evaluation benchmark"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#EDEDED] hover:bg-[#2A2A2D] transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#38BDF8]"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto scrollbar-thin p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SplitCard title="Dev split" data={report.dev} />
            <SplitCard title="Held-out split" data={report.heldout} />
          </div>

          {report.ablation && (
            <div className="rounded-xl border border-white/[0.08] bg-[#141415] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#85858B]">Controlled retrieval ablation benchmark</span>
                <span className="text-[11px] font-mono text-[#85858B] tabular-nums">
                  {report.ablation.graphRag.count} queries
                </span>
              </div>
              {report.ablation.sparseOnly && (
                <AblationRow strategy={report.ablation.sparseOnly} accent="bg-[#71717A]" />
              )}
              {report.ablation.denseOnly && (
                <AblationRow strategy={report.ablation.denseOnly} accent="bg-[#52525B]" />
              )}
              <AblationRow strategy={report.ablation.vectorOnly} accent="bg-[#85858B]" />
              <AblationRow strategy={report.ablation.graphOnly} accent="bg-[#E0A94F]" />
              {report.ablation.sparseGraph && (
                <AblationRow strategy={report.ablation.sparseGraph} accent="bg-[#3B82F6]" />
              )}
              {report.ablation.denseGraph && (
                <AblationRow strategy={report.ablation.denseGraph} accent="bg-[#0EA5E9]" />
              )}
              <AblationRow strategy={report.ablation.graphRag} accent="bg-[#10B981]" />
            </div>
          )}

          <div className="border border-white/[0.08] rounded-xl overflow-hidden bg-[#141415] divide-y divide-white/[0.06]">
            {report.details.map((d) => {
              const pass = d.recall >= 0.8;
              const warn = d.recall >= 0.5 && d.recall < 0.8;
              return (
                <div key={d.id} className="px-4 py-3 flex flex-col gap-1 hover:bg-[#19191B] transition-colors duration-150">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      {pass ? (
                        <CheckCircle2 size={16} strokeWidth={1.5} className="text-[#4CC38A] shrink-0" />
                      ) : warn ? (
                        <AlertTriangle size={16} strokeWidth={1.5} className="text-[#E0A94F] shrink-0" />
                      ) : (
                        <AlertTriangle size={16} strokeWidth={1.5} className="text-[#E5484D] shrink-0" />
                      )}
                      <span className="text-xs text-[#EDEDED] font-normal leading-5 truncate">{d.question}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-white/[0.08] text-[#A1A1A6] bg-[#232325]">
                        {d.split}
                      </span>
                      <span
                        className={`text-xs font-mono font-medium tabular-nums ${
                          pass ? "text-[#4CC38A]" : warn ? "text-[#E0A94F]" : "text-[#E5484D]"
                        }`}
                      >
                        {Math.round(d.recall * 100)}%
                      </span>
                    </div>
                  </div>
                  {d.missed.length > 0 && (
                    <div className="text-xs text-[#85858B] font-mono pl-6">
                      Missed: {d.missed.join(", ")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-6 py-4 bg-[#232325] border-t border-white/[0.08] flex justify-end">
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
