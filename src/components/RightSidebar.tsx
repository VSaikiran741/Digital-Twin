"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Loader2,
  MessageSquare,
  SearchCode,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import ChatPanel from "./ChatPanel";
import { TYPE_THEME } from "./nodeTheme";
import { getSourceCode, type SourceResponse } from "@/services/api";
import type {
  BlastRadiusResult,
  ChatMessage,
  DriftViolation,
  GraphEdge,
  GraphNode,
  SecurityReport,
} from "@/types";

interface Props {
  activeTab: "inspector" | "chat";
  onChangeTab: (tab: "inspector" | "chat") => void;
  selectedNode: GraphNode | null;
  nodes: GraphNode[];
  edges: GraphEdge[];
  blastResult: BlastRadiusResult | null;
  blastLoading: boolean;
  onChangeBlastAction: (action: "modify" | "rename_endpoint" | "remove") => void;
  violations: DriftViolation[] | null;
  securityReport: SecurityReport | null;
  highlightLine?: number | null;
  onSelectNode: (node: GraphNode) => void;
  messages: ChatMessage[];
  setMessages: (fn: (prev: ChatMessage[]) => ChatMessage[]) => void;
  onCitationClick: (file: string, line: number) => void;
  onViewSubgraph: (nodes: string[]) => void;
}

function Section({
  title,
  badge,
  defaultOpen = false,
  children,
}: {
  title: string;
  badge?: string | number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-white/[0.08] rounded-[5px] bg-[#161719] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full h-8 px-2.5 flex items-center justify-between text-left text-[11.5px] font-medium text-[#EDEDED] hover:bg-[#1D1F22] transition-colors duration-100"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {open ? (
            <ChevronDown size={13} strokeWidth={1.5} className="text-[#71717A] shrink-0" />
          ) : (
            <ChevronRight size={13} strokeWidth={1.5} className="text-[#71717A] shrink-0" />
          )}
          <span className="truncate">{title}</span>
        </span>
        {badge !== undefined && (
          <span className="text-[10.5px] font-mono tabular-nums text-[#71717A] shrink-0">
            {badge}
          </span>
        )}
      </button>
      {open && <div className="border-t border-white/[0.08] p-2.5 bg-[#111214]">{children}</div>}
    </div>
  );
}

const RISK_COLORS: Record<string, string> = {
  CRITICAL: "text-[#EF4444]",
  HIGH: "text-[#EF4444]",
  MEDIUM: "text-[#EAB308]",
  LOW: "text-[#10B981]",
};

export default function RightSidebar({
  activeTab,
  onChangeTab,
  selectedNode,
  nodes,
  edges,
  blastResult,
  blastLoading,
  onChangeBlastAction,
  violations,
  securityReport,
  highlightLine,
  onSelectNode,
  messages,
  setMessages,
  onCitationClick,
  onViewSubgraph,
}: Props) {
  const [sourceData, setSourceData] = useState<SourceResponse | null>(null);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const activeLineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selectedNode || selectedNode.data.componentType === "DATABASE") {
      setSourceData(null);
      setSourceError(null);
      return;
    }
    let cancelled = false;
    setSourceLoading(true);
    setSourceError(null);
    getSourceCode(
      selectedNode.data.repo,
      selectedNode.data.file,
      selectedNode.data.startLine,
      selectedNode.data.endLine
    )
      .then((res) => {
        if (!cancelled) setSourceData(res);
      })
      .catch((err) => {
        if (!cancelled) setSourceError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setSourceLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedNode]);

  useEffect(() => {
    if (highlightLine && sourceData && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [highlightLine, sourceData]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const incomingEdges = useMemo(
    () => (selectedNode ? edges.filter((e) => e.target === selectedNode.id) : []),
    [selectedNode, edges]
  );
  const outgoingEdges = useMemo(
    () => (selectedNode ? edges.filter((e) => e.source === selectedNode.id) : []),
    [selectedNode, edges]
  );

  const endpoints = useMemo(() => {
    if (!selectedNode) return [];
    if (selectedNode.data.endpoints && selectedNode.data.endpoints.length > 0) {
      return selectedNode.data.endpoints.map((e) => ({ method: e.method, path: e.path }));
    }
    const list: { method: string; path: string }[] = [];
    const regex = /(GET|POST|PUT|DELETE|PATCH)\s+([^\s,]+)/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(selectedNode.data.summary || "")) !== null) {
      list.push({ method: m[1], path: m[2] });
    }
    return list;
  }, [selectedNode]);

  const nodeSecurity = useMemo(() => {
    if (!selectedNode || !securityReport) return [];
    const base = selectedNode.id.replace(/@(frontend|backend)$/, "");
    return securityReport.endpoints.filter(
      (e) => e.controller === selectedNode.id || e.controller === base || e.callers.includes(base)
    );
  }, [selectedNode, securityReport]);

  const nodeDiagnostics = useMemo(() => {
    if (!selectedNode || !violations) return [];
    const base = selectedNode.id.replace(/@(frontend|backend)$/, "");
    return violations.filter(
      (v) => v.file.includes(selectedNode.data.file) || v.description.includes(`"${base}"`)
    );
  }, [selectedNode, violations]);

  const affectedPreview = useMemo(() => {
    if (!blastResult) return [];
    return [...blastResult.high, ...blastResult.medium].slice(0, 6);
  }, [blastResult]);

  const riskScore = blastResult?.riskScore ?? 0;
  const riskLevel = blastResult?.riskLevel ?? "LOW";
  const currentAction = blastResult?.simulation?.action ?? "modify";

  return (
    <aside className="h-full w-full bg-[#111214] border-l border-white/[0.08] flex flex-col overflow-hidden">
      {/* Mutually Exclusive Tab Header */}
      <div className="h-9 px-2 bg-[#111214] border-b border-white/[0.08] flex items-center gap-1 shrink-0 select-none">
        <button
          type="button"
          onClick={() => onChangeTab("inspector")}
          className={`flex-1 h-7 rounded-[4px] flex items-center justify-center gap-1.5 text-[11.5px] font-medium transition-colors duration-150 ${
            activeTab === "inspector"
              ? "bg-[#1D1F22] text-[#EDEDED] border border-white/[0.08]"
              : "text-[#71717A] hover:text-[#A1A1AA]"
          }`}
        >
          <SearchCode size={13} strokeWidth={1.5} className={activeTab === "inspector" ? "text-[#10B981]" : ""} />
          <span>Inspector</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeTab("chat")}
          className={`flex-1 h-7 rounded-[4px] flex items-center justify-center gap-1.5 text-[11.5px] font-medium transition-colors duration-150 ${
            activeTab === "chat"
              ? "bg-[#1D1F22] text-[#EDEDED] border border-white/[0.08]"
              : "text-[#71717A] hover:text-[#A1A1AA]"
          }`}
        >
          <MessageSquare size={13} strokeWidth={1.5} className={activeTab === "chat" ? "text-[#10B981]" : ""} />
          <span>AI chat</span>
        </button>
      </div>

      {activeTab === "chat" ? (
        <div className="flex-1 min-h-0">
          <ChatPanel
            messages={messages}
            setMessages={setMessages}
            onCitationClick={onCitationClick}
            onViewSubgraph={onViewSubgraph}
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto scrollbar-thin p-3 space-y-3">
          {!selectedNode ? (
            <div className="rounded-[5px] border border-white/[0.08] bg-[#161719] p-4 space-y-1.5 text-xs">
              <div className="font-medium text-[#EDEDED]">No component selected</div>
              <p className="text-[#71717A] leading-5">
                Click any node on the canvas or file in the explorer to inspect blast-radius risk, dependencies, endpoints, security rules, and source code.
              </p>
            </div>
          ) : (
            <>
              {/* Component Header */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#EDEDED] truncate">
                    {selectedNode.label}
                  </h2>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[4px] border border-white/[0.08] bg-[#161719] text-[#A1A1AA] shrink-0">
                    {(TYPE_THEME[selectedNode.data.componentType] ?? TYPE_THEME.MODULE).label}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[#71717A] truncate">
                  {selectedNode.data.repo}/{selectedNode.data.file}:{selectedNode.data.startLine}–{selectedNode.data.endLine}
                </div>
              </div>

              {/* Blast Radius Live Card */}
              <div className="rounded-[5px] border border-white/[0.08] bg-[#161719] p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#A1A1AA]">
                    <Crosshair size={13} strokeWidth={1.5} className="text-[#EF4444]" />
                    <span>Blast radius</span>
                  </span>
                  {blastLoading && <Loader2 size={13} className="animate-spin text-[#10B981]" />}
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-1 font-mono tabular-nums">
                    <span className="text-2xl font-medium text-[#EF4444]">{riskScore}</span>
                    <span className="text-xs text-[#71717A]">/100</span>
                  </div>
                  <span className={`text-[11px] font-mono font-medium ${RISK_COLORS[riskLevel]}`}>
                    {riskLevel} RISK
                  </span>
                </div>

                <div className="h-1.5 rounded bg-[#0B0B0C] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      riskScore >= 75
                        ? "bg-[#EF4444]"
                        : riskScore >= 45
                          ? "bg-[#EAB308]"
                          : "bg-[#10B981]"
                    }`}
                    style={{ width: `${riskScore}%` }}
                  />
                </div>

                <div className="flex items-center gap-1">
                  {(
                    [
                      ["modify", "Modify"],
                      ["rename_endpoint", "Rename"],
                      ["remove", "Delete"],
                    ] as ["modify" | "rename_endpoint" | "remove", string][]
                  ).map(([act, label]) => (
                    <button
                      key={act}
                      type="button"
                      onClick={() => onChangeBlastAction(act)}
                      className={`flex-1 h-6 rounded-[4px] text-[10.5px] font-medium border transition-colors duration-100 ${
                        currentAction === act
                          ? "bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EDEDED]"
                          : "bg-[#111214] border-white/[0.08] text-[#71717A] hover:text-[#EDEDED]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {affectedPreview.length > 0 && (
                  <div className="pt-1 space-y-1">
                    <div className="text-[11px] text-[#71717A]">
                      Affected components ({blastResult ? blastResult.high.length + blastResult.medium.length + blastResult.low.length : 0})
                    </div>
                    <div className="space-y-1">
                      {affectedPreview.map((name) => {
                        const target = nodeMap.get(name);
                        return (
                          <button
                            key={name}
                            type="button"
                            onClick={() => target && onSelectNode(target)}
                            className="w-full flex items-center justify-between text-left text-[11px] font-mono text-[#A1A1AA] hover:text-[#34D399] truncate"
                          >
                            <span className="truncate">□ {name.replace(/@(frontend|backend)$/, "")}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Collapsible Inspector Sections */}
              <div className="space-y-1.5">
                <Section
                  title="Dependencies"
                  badge={incomingEdges.length + outgoingEdges.length}
                  defaultOpen
                >
                  <div className="space-y-2.5 text-[11px]">
                    <div>
                      <div className="flex items-center gap-1 text-[#71717A] mb-1">
                        <ArrowUpRight size={12} strokeWidth={1.5} />
                        <span>Depends on ({outgoingEdges.length})</span>
                      </div>
                      {outgoingEdges.length === 0 ? (
                        <div className="text-[#71717A] pl-1">None</div>
                      ) : (
                        <div className="space-y-0.5 max-h-28 overflow-y-auto scrollbar-thin">
                          {outgoingEdges.map((e) => {
                            const tgt = nodeMap.get(e.target);
                            if (!tgt) return null;
                            return (
                              <button
                                key={e.id}
                                type="button"
                                onClick={() => onSelectNode(tgt)}
                                className="w-full h-6 px-1.5 rounded-[4px] flex items-center justify-between gap-2 hover:bg-[#1D1F22] text-left"
                              >
                                <span className="font-mono text-[#EDEDED] truncate">{tgt.label}</span>
                                <span className="font-mono text-[10px] text-[#71717A] shrink-0">{e.type}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-[#71717A] mb-1">
                        <ArrowDownLeft size={12} strokeWidth={1.5} />
                        <span>Used by ({incomingEdges.length})</span>
                      </div>
                      {incomingEdges.length === 0 ? (
                        <div className="text-[#71717A] pl-1">None</div>
                      ) : (
                        <div className="space-y-0.5 max-h-28 overflow-y-auto scrollbar-thin">
                          {incomingEdges.map((e) => {
                            const src = nodeMap.get(e.source);
                            if (!src) return null;
                            return (
                              <button
                                key={e.id}
                                type="button"
                                onClick={() => onSelectNode(src)}
                                className="w-full h-6 px-1.5 rounded-[4px] flex items-center justify-between gap-2 hover:bg-[#1D1F22] text-left"
                              >
                                <span className="font-mono text-[#EDEDED] truncate">{src.label}</span>
                                <span className="font-mono text-[10px] text-[#71717A] shrink-0">{e.type}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </Section>

                <Section title="HTTP endpoints" badge={endpoints.length}>
                  {endpoints.length === 0 ? (
                    <div className="text-[11px] text-[#71717A]">No HTTP endpoints extracted</div>
                  ) : (
                    <div className="space-y-1 max-h-36 overflow-y-auto scrollbar-thin">
                      {endpoints.map((ep, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 font-mono text-[11px] text-[#EDEDED]"
                        >
                          <span className="px-1 py-0.5 rounded-[3px] bg-[#1D1F22] text-[#34D399] text-[10px] shrink-0">
                            {ep.method}
                          </span>
                          <span className="truncate">{ep.path}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>

                <Section title="Security rules" badge={nodeSecurity.length}>
                  {nodeSecurity.length === 0 ? (
                    <div className="text-[11px] text-[#71717A]">No endpoint security bindings matched</div>
                  ) : (
                    <div className="space-y-1.5">
                      {nodeSecurity.map((s, idx) => (
                        <div key={idx} className="text-[11px] space-y-0.5 border-b border-white/[0.06] pb-1 last:border-b-0">
                          <div className="flex items-center justify-between gap-2 font-mono">
                            <span className="text-[#EDEDED] truncate">{s.method} {s.path}</span>
                            <span
                              className={`text-[10px] shrink-0 ${
                                s.exposure === "PUBLIC" ? "text-[#EAB308]" : "text-[#10B981]"
                              }`}
                            >
                              {s.exposure}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-[#71717A] flex items-center gap-1">
                            <ShieldCheck size={11} strokeWidth={1.5} />
                            <span className="truncate">{s.matchedRule}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>

                <Section title="Diagnostics" badge={nodeDiagnostics.length}>
                  {nodeDiagnostics.length === 0 ? (
                    <div className="text-[11px] text-[#71717A]">No active findings for this file</div>
                  ) : (
                    <div className="space-y-2">
                      {nodeDiagnostics.map((d, idx) => (
                        <div key={idx} className="text-[11px] space-y-1 border-b border-white/[0.06] pb-1.5 last:border-b-0">
                          <div className="flex items-center gap-1.5 font-mono">
                            <ShieldAlert
                              size={12}
                              className={d.severity === "HIGH" ? "text-[#EF4444]" : "text-[#EAB308]"}
                            />
                            <span className="text-[#EDEDED]">{d.rule}</span>
                          </div>
                          <p className="text-[#A1A1AA] leading-4">{d.description}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>

                <Section title="Source code" badge={`L${selectedNode.data.startLine}–${selectedNode.data.endLine}`}>
                  {sourceLoading ? (
                    <div className="flex items-center gap-2 py-4 text-[11px] text-[#A1A1AA]">
                      <Loader2 size={13} className="animate-spin text-[#10B981]" />
                      <span>Loading file</span>
                    </div>
                  ) : sourceError ? (
                    <div className="text-[11px] text-[#71717A]">{sourceError}</div>
                  ) : sourceData ? (
                    <div className="max-h-60 overflow-auto scrollbar-thin rounded-[4px] bg-[#0B0B0C] border border-white/[0.06] font-mono text-[10.5px] leading-5 py-1">
                      {sourceData.content.split("\n").map((line, i) => {
                        const lineNo = i + 1;
                        const target = highlightLine ?? selectedNode.data.startLine;
                        const isTarget = lineNo === target;
                        const inRange =
                          lineNo >= selectedNode.data.startLine &&
                          lineNo <= selectedNode.data.endLine;
                        return (
                          <div
                            key={lineNo}
                            ref={isTarget ? activeLineRef : undefined}
                            className={`flex px-1.5 ${
                              isTarget
                                ? "bg-[#10B981]/20 text-[#EDEDED]"
                                : inRange
                                  ? "bg-white/[0.02] text-[#EDEDED]"
                                  : "text-[#71717A]"
                            }`}
                          >
                            <span className="w-8 shrink-0 text-right pr-2 text-[#52525B] select-none tabular-nums">
                              {lineNo}
                            </span>
                            <span className="whitespace-pre">{line || " "}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#71717A]">Virtual node — no file source</div>
                  )}
                </Section>
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
