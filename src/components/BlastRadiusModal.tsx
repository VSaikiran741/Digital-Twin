"use client";

import { Bomb, X } from "lucide-react";
import type { BlastRadiusResult } from "@/types";

interface Props {
  component: string | null;
  result: BlastRadiusResult | null;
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
      <div className={`flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider ${tone}`}>
        <span className={`w-2 h-2 rounded-full ${dot}`} />
        {title}
        <span className="text-[#64748B] font-mono normal-case">({names.length})</span>
      </div>
      <div className="mt-2 ml-4 border-l border-[#263449] pl-3 space-y-1 min-h-[20px]">
        {names.length === 0 ? (
          <div className="text-[11px] text-[#64748B] italic">{empty}</div>
        ) : (
          names.map((n) => (
            <div key={n} className="text-xs font-mono text-[#E5E7EB] hover:text-[#38BDF8] transition-colors">
              {n}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

const fmt = (n: string) => n.replace(/@(frontend|backend)$/, "");

export default function BlastRadiusModal({ component, result, onClose }: Props) {
  if (!component || !result) return null;
  const total = result.high.length + result.medium.length + result.low.length;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-[#151E2E] border border-[#263449] rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#182235] border-b border-[#263449]">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-md bg-[#EF4444]/10 border border-[#EF4444]/30 flex items-center justify-center">
              <Bomb size={15} className="text-[#EF4444]" />
            </span>
            <div>
              <h2 className="text-xs font-semibold text-[#E5E7EB]">
                Blast Radius: <span className="text-[#38BDF8] font-mono">{fmt(component)}</span>
              </h2>
              <p className="text-[10px] text-[#64748B] font-mono">reverse dependency traversal · depth ≤ 3</p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#94A3B8] hover:text-[#E5E7EB] transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto scrollbar-thin p-5 space-y-4">
          <Tier
            title="Direct Impact · Depth 1"
            tone="text-[#EF4444]"
            dot="bg-[#EF4444]"
            names={result.high.map(fmt)}
            empty="No direct callers — nothing breaks immediately."
          />
          <Tier
            title="Indirect Impact · Depth 2"
            tone="text-[#EAB308]"
            dot="bg-[#EAB308]"
            names={result.medium.map(fmt)}
            empty="No second-order dependents."
          />
          <Tier
            title="Transitive Impact · Depth 3+"
            tone="text-[#F97316]"
            dot="bg-[#F97316]"
            names={result.low.map(fmt)}
            empty="No transitive dependents."
          />
        </div>

        <div className="px-5 py-3 bg-[#182235] border-t border-[#263449] flex items-center justify-between">
          <span className="text-[11px] text-[#94A3B8]">
            Total: <span className="text-[#EF4444] font-semibold font-mono">{total}</span> components affected
          </span>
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
