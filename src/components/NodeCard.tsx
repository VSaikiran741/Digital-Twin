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
  diagnosticCount?: number;
  dimmed?: boolean;
  circular?: boolean;
  ringLabel?: string;
  blastTier?: "selected" | "high" | "medium" | "low" | null;
  highlighted?: boolean;
  [key: string]: unknown;
};

export type CCNode = Node<CCNodeData, "ccNode">;

const TIER_RING: Record<string, string> = {
  selected: "0 0 0 2px #10B981",
  high: "0 0 0 1.5px #EF4444",
  medium: "0 0 0 1.5px #EAB308",
  low: "0 0 0 1.5px #F59E0B",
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

  if (data.circular) {
    return (
      <div
        className={`group flex flex-col items-center gap-1 select-none transition-opacity duration-150 ${
          data.dimmed ? "opacity-25" : "opacity-100"
        }`}
        title={`${data.repo}/${data.file}:${data.startLine}-${data.endLine}`}
      >
        <div
          className={`relative w-12 h-12 rounded-full bg-[#161719] border border-white/[0.12] flex items-center justify-center transition-colors duration-150 hover:bg-[#1D1F22] hover:border-[#10B981]/50`}
          style={{ boxShadow }}
        >
          <Handle type="target" position={Position.Top} className="!bg-[#71717A] !w-1.5 !h-1.5 !border-[#161719]" />
          <Icon size={16} strokeWidth={1.5} className="text-[#EDEDED]" />
          <span className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${theme.dot}`} />
          {data.diagnosticCount && data.diagnosticCount > 0 ? (
            <span className="absolute -bottom-1 -right-1 text-[9px] font-mono tabular-nums px-1 rounded-full bg-[#161719] text-[#EAB308] border border-[#EAB308]/40">
              {data.diagnosticCount}
            </span>
          ) : null}
          <Handle type="source" position={Position.Bottom} className="!bg-[#71717A] !w-1.5 !h-1.5 !border-[#161719]" />
        </div>
        <div className="px-1.5 py-0.5 rounded bg-[#111214]/90 border border-white/[0.06] text-[10px] font-medium text-[#EDEDED] max-w-[116px] truncate">
          {data.label}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`group relative bg-[#161719] rounded-[5px] border border-white/[0.09] border-l-[3px] ${theme.accentLine} min-w-[168px] max-w-[210px] px-2.5 py-2 transition-[opacity,border-color,background-color] duration-150 hover:bg-[#1D1F22] hover:border-white/[0.18] ${
        data.dimmed ? "opacity-25" : "opacity-100"
      }`}
      style={{ boxShadow }}
      title={`${data.repo}/${data.file}:${data.startLine}-${data.endLine}`}
    >
      <Handle type="target" position={Position.Top} className="!bg-[#71717A] !w-1.5 !h-1.5 !border-[#161719]" />
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${theme.dot}`} />
            <span className="text-[10px] font-mono tracking-wide text-[#A1A1AA] truncate">
              {theme.label}
            </span>
          </div>
          {data.ringLabel ? (
            <span className="text-[9px] font-mono px-1 rounded bg-[#10B981]/10 text-[#34D399] border border-[#10B981]/25 shrink-0">
              {data.ringLabel}
            </span>
          ) : null}
        </div>
        <div className="text-[12.5px] font-medium text-[#EDEDED] leading-tight truncate mt-1">
          {data.label}
        </div>
        <div className="flex items-center gap-1 mt-1.5 flex-wrap">
          <span className="text-[10px] font-mono px-1 py-0.5 rounded-[3px] bg-[#111214] text-[#71717A] border border-white/[0.06]">
            {data.repo}
          </span>
          {data.tableName ? (
            <span className="text-[10px] font-mono px-1 py-0.5 rounded-[3px] bg-[#10B981]/10 text-[#34D399] border border-[#10B981]/20">
              {data.tableName}
            </span>
          ) : null}
          {data.diagnosticCount && data.diagnosticCount > 0 ? (
            <span
              className="text-[10px] font-mono tabular-nums px-1 py-0.5 rounded-[3px] bg-[#EAB308]/10 text-[#EAB308] border border-[#EAB308]/25"
              title={`${data.diagnosticCount} diagnostic finding(s)`}
            >
              {data.diagnosticCount} warn
            </span>
          ) : null}
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!bg-[#71717A] !w-1.5 !h-1.5 !border-[#161719]" />
    </div>
  );
}
