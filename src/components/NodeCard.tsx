"use client";

import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { TYPE_THEME } from "./nodeTheme";
import type { ComponentType } from "@/types";

export type CCNodeData = {
  label: string;
  repo: string;
  file: string;
  startLine: number;
  endLine: number;
  componentType: ComponentType;
  tableName?: string;
  dimmed?: boolean;
  blastTier?: "selected" | "high" | "medium" | "low" | null;
  highlighted?: boolean;
  [key: string]: unknown;
};

export type CCNode = Node<CCNodeData, "ccNode">;

const TIER_RING: Record<string, string> = {
  selected: "0 0 0 2px #EF4444",
  high: "0 0 0 1.5px #EF4444",
  medium: "0 0 0 1.5px #EAB308",
  low: "0 0 0 1.5px #F97316",
};

export default function NodeCard({ data }: NodeProps<CCNode>) {
  const theme = TYPE_THEME[data.componentType] ?? TYPE_THEME.MODULE;
  const Icon = theme.icon;

  const boxShadow =
    data.blastTier && data.blastTier !== null
      ? TIER_RING[data.blastTier]
      : data.highlighted
        ? theme.halo
        : undefined;

  return (
    <div
      className={`group relative bg-[#151E2E] rounded-md border border-[#263449] border-l-4 ${theme.border} min-w-[170px] max-w-[220px] px-3 py-2 transition-all duration-200 ${
        data.dimmed ? "opacity-25" : "opacity-100"
      }`}
      style={{ boxShadow }}
      title={`${data.repo}/${data.file}:${data.startLine}-${data.endLine}`}
    >
      <Handle type="target" position={Position.Top} className="!bg-[#64748B] !w-2 !h-2 !border-[#151E2E]" />
      <div className="flex items-start gap-2">
        <span className={`mt-0.5 shrink-0 ${theme.fill}`}>
          <Icon size={14} strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-[#E5E7EB] leading-tight truncate">
            {data.label}
          </div>
          <div className="flex items-center gap-1 mt-1 flex-wrap">
            <span className={`text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border ${theme.chip}`}>
              {data.componentType}
            </span>
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#182235] text-[#94A3B8] border border-[#263449]">
              {data.repo}
            </span>
            {data.tableName ? (
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#22C55E]/10 text-[#22C55E] border border-[#22C55E]/30">
                {data.tableName}
              </span>
            ) : null}
          </div>
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!bg-[#64748B] !w-2 !h-2 !border-[#151E2E]" />
    </div>
  );
}
