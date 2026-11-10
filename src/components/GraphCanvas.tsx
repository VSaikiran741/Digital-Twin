"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  Panel,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Edge,
  type NodeMouseHandler,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ArrowDownLeft, ArrowUpRight, Crosshair, Database, FileCode2, Filter, Globe, Radar, X } from "lucide-react";
import NodeCard, { type CCNode, type CCNodeData } from "./NodeCard";
import TimeSlider from "./TimeSlider";
import { ALL_EDGE_TYPES, EDGE_STYLE, TYPE_THEME } from "./nodeTheme";
import type { BlastRadiusResult, ComponentType, GraphEdge, GraphNode } from "@/types";

const LANE_ORDER: ComponentType[] = [
  "ROUTE",
  "PAGE",
  "COMPONENT",
  "STORE",
  "API_SERVICE",
  "CLIENT",
  "CONFIG",
  "CONTROLLER",
  "SERVICE",
  "REPOSITORY",
  "DTO",
  "ENTITY",
  "DATABASE",
];

const nodeTypes = { ccNode: NodeCard };

interface BlastSelection {
  component: string;
  result: BlastRadiusResult;
}

interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  blastMode: boolean;
  loading: boolean;
  highlightNodes: string[];
  focusRequest: { file: string; line: number; seq: number } | null;
  onNodeClick?: (node: GraphNode) => void;
  onRequestBlast: (nodeName: string) => void;
  blastSelection: BlastSelection | null;
  onClearBlast: () => void;
}

function NodeDetailDrawer({
  detail,
  edges,
  nodes,
  onClose,
  onRequestBlast,
  onSelectNode,
}: {
  detail: GraphNode;
  edges: GraphEdge[];
  nodes: GraphNode[];
  onClose: () => void;
  onRequestBlast: (nodeName: string) => void;
  onSelectNode: (node: GraphNode) => void;
}) {
  const theme = TYPE_THEME[detail.data.componentType] ?? TYPE_THEME.MODULE;
  const Icon = theme.icon;

  const endpoints = useMemo(() => {
    if (detail.data.endpoints && detail.data.endpoints.length > 0) {
      return detail.data.endpoints.map((e) => ({ method: e.method, path: e.path }));
    }
    const summary = detail.data.summary || "";
    const list: { method: string; path: string }[] = [];
    const regex = /(GET|POST|PUT|DELETE|PATCH)\s+([^\s,]+)/g;
    let match;
    while ((match = regex.exec(summary)) !== null) {
      list.push({ method: match[1], path: match[2] });
    }
    return list;
  }, [detail]);

  const cleanSummary = useMemo(() => {
    if (!detail.data.summary) return null;
    const clean = detail.data.summary
      .replace(/makes HTTP calls:\s*(GET|POST|PUT|DELETE|PATCH)[\s\S]*/i, "")
      .trim();
    return clean || detail.data.summary;
  }, [detail]);

  const incomingEdges = useMemo(() => {
    return edges.filter((e) => e.target === detail.id);
  }, [detail, edges]);

  const outgoingEdges = useMemo(() => {
    return edges.filter((e) => e.source === detail.id);
  }, [detail, edges]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const getMethodBadge = (m: string) => {
    switch (m.toUpperCase()) {
      case "GET":
        return "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40";
      case "POST":
        return "bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/40";
      case "PUT":
        return "bg-[#EAB308]/15 text-[#EAB308] border-[#EAB308]/40";
      case "DELETE":
        return "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/40";
      default:
        return "bg-[#818CF8]/15 text-[#818CF8] border-[#818CF8]/40";
    }
  };

  return (
    <Panel position="top-left" className="!m-4 z-20">
      <div className="w-[390px] max-w-[92vw] bg-[#151E2E] border border-[#263449] rounded-lg shadow-2xl overflow-hidden text-xs flex flex-col max-h-[82vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#263449] bg-[#182235]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`w-8 h-8 rounded-md bg-[#151E2E] border border-[#263449] flex items-center justify-center shrink-0 ${theme.fill}`}>
              <Icon size={16} strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-bold text-sm text-[#E5E7EB] truncate">{detail.label}</h3>
                <span className={`text-[9px] font-mono font-semibold uppercase px-1.5 py-0.5 rounded border ${theme.chip}`}>
                  {detail.data.componentType}
                </span>
              </div>
              <div className="text-[10px] text-[#64748B] font-mono truncate">
                {detail.data.repo} repository
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-6 h-6 rounded-md flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#263449] transition-colors shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 space-y-4 overflow-y-auto scrollbar-thin flex-1">
          {/* File location card */}
          <div className="p-2.5 rounded-md bg-[#182235] border border-[#263449] flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <FileCode2 size={14} className="text-[#38BDF8] shrink-0" />
              <div className="min-w-0 font-mono text-[11px] text-[#E5E7EB] truncate">
                {detail.data.file}
              </div>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#151E2E] text-[#94A3B8] border border-[#263449] shrink-0">
              Lines {detail.data.startLine}–{detail.data.endLine}
            </span>
          </div>

          {/* Database table badge if present */}
          {detail.data.tableName && (
            <div className="flex items-center gap-2 p-2 rounded-md bg-[#22C55E]/10 border border-[#22C55E]/30 text-[#22C55E] text-xs font-mono">
              <Database size={14} />
              <span>Persists to DB Table: <strong className="font-bold">{detail.data.tableName}</strong></span>
            </div>
          )}

          {/* Description / Summary */}
          {cleanSummary && (
            <div className="space-y-1">
              <div className="text-[10px] font-mono font-semibold text-[#64748B] uppercase tracking-wider">
                Overview & Purpose
              </div>
              <p className="p-2.5 rounded-md bg-[#182235]/60 border border-[#263449] text-[#94A3B8] text-xs leading-relaxed">
                {cleanSummary}
              </p>
            </div>
          )}

          {/* Endpoints section */}
          {endpoints.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-semibold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5">
                  <Globe size={13} className="text-[#38BDF8]" />
                  Exposed API Endpoints ({endpoints.length})
                </span>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-thin pr-1">
                {endpoints.map((ep, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#182235] border border-[#263449] font-mono text-[11px]"
                  >
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${getMethodBadge(ep.method)}`}>
                      {ep.method}
                    </span>
                    <span className="text-[#E5E7EB] truncate">{ep.path}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Dependency Connections */}
          <div className="space-y-3 border-t border-[#263449] pt-3">
            {/* Outgoing: Calls / Uses */}
            <div>
              <div className="text-[10px] font-mono font-semibold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                <ArrowUpRight size={13} className="text-[#38BDF8]" />
                Outgoing Calls / Depends On ({outgoingEdges.length})
              </div>
              {outgoingEdges.length === 0 ? (
                <div className="text-[11px] text-[#64748B] italic pl-2">No outgoing component dependencies</div>
              ) : (
                <div className="space-y-1 max-h-32 overflow-y-auto scrollbar-thin">
                  {outgoingEdges.map((e) => {
                    const targetNode = nodeMap.get(e.target);
                    if (!targetNode) return null;
                    const tgtTheme = TYPE_THEME[targetNode.data.componentType] ?? TYPE_THEME.MODULE;
                    const TgtIcon = tgtTheme.icon;
                    return (
                      <button
                        key={e.id}
                        onClick={() => onSelectNode(targetNode)}
                        className="w-full flex items-center justify-between p-1.5 rounded hover:bg-[#182235] border border-transparent hover:border-[#263449] text-left transition-colors group"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <TgtIcon size={12} className={tgtTheme.fill} />
                          <span className="font-semibold text-xs text-[#E5E7EB] group-hover:text-[#38BDF8] truncate">
                            {targetNode.label}
                          </span>
                        </div>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#182235] text-[#94A3B8] border border-[#263449]">
                          {e.type}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Incoming: Called by / Used by */}
            <div>
              <div className="text-[10px] font-mono font-semibold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                <ArrowDownLeft size={13} className="text-[#22C55E]" />
                Incoming Invocations / Used By ({incomingEdges.length})
              </div>
              {incomingEdges.length === 0 ? (
                <div className="text-[11px] text-[#64748B] italic pl-2">No incoming component callers</div>
              ) : (
                <div className="space-y-1 max-h-32 overflow-y-auto scrollbar-thin">
                  {incomingEdges.map((e) => {
                    const srcNode = nodeMap.get(e.source);
                    if (!srcNode) return null;
                    const srcTheme = TYPE_THEME[srcNode.data.componentType] ?? TYPE_THEME.MODULE;
                    const SrcIcon = srcTheme.icon;
                    return (
                      <button
                        key={e.id}
                        onClick={() => onSelectNode(srcNode)}
                        className="w-full flex items-center justify-between p-1.5 rounded hover:bg-[#182235] border border-transparent hover:border-[#263449] text-left transition-colors group"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <SrcIcon size={12} className={srcTheme.fill} />
                          <span className="font-semibold text-xs text-[#E5E7EB] group-hover:text-[#22C55E] truncate">
                            {srcNode.label}
                          </span>
                        </div>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#182235] text-[#94A3B8] border border-[#263449]">
                          {e.type}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Action Bar */}
        <div className="p-3 bg-[#182235] border-t border-[#263449] flex items-center gap-2">
          <button
            onClick={() => onRequestBlast(detail.id)}
            className="flex-1 flex items-center justify-center gap-2 text-xs font-semibold text-[#EF4444] bg-[#EF4444]/10 hover:bg-[#EF4444]/20 border border-[#EF4444]/40 rounded-md py-2 transition-colors shadow-2xs"
          >
            <Crosshair size={14} />
            Trace Blast Radius
          </button>
        </div>
      </div>
    </Panel>
  );
}

function layoutNodes(nodes: GraphNode[]): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  const lanes = new Map<ComponentType, GraphNode[]>();
  for (const n of nodes) {
    const t = n.data.componentType;
    if (!lanes.has(t)) lanes.set(t, []);
    lanes.get(t)!.push(n);
  }
  LANE_ORDER.forEach((type, laneIdx) => {
    const lane = (lanes.get(type) ?? []).sort((a, b) =>
      a.data.repo === b.data.repo ? a.id.localeCompare(b.id) : a.data.repo.localeCompare(b.data.repo)
    );
    const width = 216;
    lane.forEach((node, i) => {
      positions.set(node.id, {
        x: (i - (lane.length - 1) / 2) * width,
        y: laneIdx * 172,
      });
    });
  });
  return positions;
}

function CanvasInner({
  nodes,
  edges,
  blastMode,
  loading,
  highlightNodes,
  focusRequest,
  onNodeClick,
  onRequestBlast,
  blastSelection,
  onClearBlast,
}: Props) {
  const [rfNodes, setRfNodes, onNodesChange] = useNodesState<CCNode>([]);
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [repoFilter, setRepoFilter] = useState<"all" | "frontend" | "backend">("all");
  const [edgeFilters, setEdgeFilters] = useState<Set<string>>(new Set(ALL_EDGE_TYPES));
  const [showFilters, setShowFilters] = useState(false);
  const [revealPct, setRevealPct] = useState(100);
  const [detail, setDetail] = useState<GraphNode | null>(null);
  const [flashNodes, setFlashNodes] = useState<Set<string>>(new Set());
  const rf = useReactFlow();
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const chronology = useMemo(
    () =>
      [...nodes].sort((a, b) => {
        const fa = a.data.firstSeen ?? "";
        const fb = b.data.firstSeen ?? "";
        return fa === fb ? a.id.localeCompare(b.id) : fa.localeCompare(fb);
      }),
    [nodes]
  );

  const filtered = useMemo(() => {
    const cutoff = Math.max(1, Math.ceil((revealPct / 100) * chronology.length));
    const visibleIds = new Set(chronology.slice(0, cutoff).map((n) => n.id));
    let fNodes = nodes.filter((n) => visibleIds.has(n.id));
    if (repoFilter !== "all") fNodes = fNodes.filter((n) => n.data.repo === repoFilter || n.data.componentType === "DATABASE");
    const fIds = new Set(fNodes.map((n) => n.id));
    const fEdges = edges.filter(
      (e) => fIds.has(e.source) && fIds.has(e.target) && edgeFilters.has(e.type)
    );
    return { nodes: fNodes, edges: fEdges, visibleCount: fNodes.length };
  }, [nodes, edges, repoFilter, edgeFilters, chronology, revealPct]);

  const positions = useMemo(() => layoutNodes(filtered.nodes), [filtered.nodes]);

  const blastMap = useMemo(() => {
    const map = new Map<string, "selected" | "high" | "medium" | "low">();
    if (blastSelection) {
      map.set(blastSelection.component, "selected");
      blastSelection.result.high.forEach((n) => map.set(n, "high"));
      blastSelection.result.medium.forEach((n) => map.set(n, "medium"));
      blastSelection.result.low.forEach((n) => map.set(n, "low"));
    }
    return map;
  }, [blastSelection]);

  const highlightSet = useMemo(() => new Set(highlightNodes), [highlightNodes]);

  useEffect(() => {
    const rfNodeList: CCNode[] = filtered.nodes.map((n) => {
      const tier = blastMap.get(n.id) ?? null;
      const dimmed = (blastMap.size > 0 && !tier);
      const data: CCNodeData = {
        label: n.label,
        repo: n.data.repo,
        file: n.data.file,
        startLine: n.data.startLine,
        endLine: n.data.endLine,
        componentType: n.data.componentType,
        tableName: n.data.tableName,
        blastTier: tier,
        dimmed,
        highlighted: highlightSet.has(n.id) || flashNodes.has(n.id),
      };
      return {
        id: n.id,
        type: "ccNode" as const,
        position: positions.get(n.id) ?? { x: 0, y: 0 },
        data,
      };
    });
    setRfNodes(rfNodeList);

    const nodeVisible = new Map(rfNodeList.map((n) => [n.id, n]));
    const rfEdgeList: Edge[] = filtered.edges.map((e) => {
      const style = EDGE_STYLE[e.type] ?? EDGE_STYLE.USES;
      const srcDim = nodeVisible.get(e.source)?.data.dimmed;
      const tgtDim = nodeVisible.get(e.target)?.data.dimmed;
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
        animated: style.animated ?? false,
        style: {
          stroke: style.stroke,
          strokeWidth: style.width,
          strokeDasharray: style.dash,
          opacity: srcDim || tgtDim ? 0.08 : 0.65,
        },
        labelStyle: { fill: "#94A3B8", fontSize: 10, fontFamily: "ui-monospace, monospace" },
        labelBgStyle: { fill: "#151E2E", fillOpacity: 0.9 },
        labelBgPadding: [4, 2] as [number, number],
        labelBgBorderRadius: 4,
      };
    });
    setRfEdges(rfEdgeList);
  }, [filtered, positions, blastMap, highlightSet, flashNodes, setRfNodes, setRfEdges]);

  const handleNodeClick: NodeMouseHandler = useCallback(
    (_evt, node) => {
      const graphNode = nodes.find((n) => n.id === node.id);
      if (!graphNode) return;
      if (blastMode) {
        onRequestBlast(node.id);
      } else {
        setDetail(graphNode);
        onNodeClick?.(graphNode);
      }
    },
    [blastMode, nodes, onNodeClick, onRequestBlast]
  );

  useEffect(() => {
    if (!focusRequest) return;
    const target = rfNodes.find(
      (n) =>
        n.data.file === focusRequest.file &&
        focusRequest.line >= n.data.startLine &&
        focusRequest.line <= n.data.endLine
    ) ?? rfNodes.find((n) => n.data.file === focusRequest.file);
    if (!target) return;
    rf.setCenter(target.position.x + 100, target.position.y + 42, {
      zoom: 1.35,
      duration: 500,
    });
    setFlashNodes(new Set([target.id]));
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashNodes(new Set()), 2000);
  }, [focusRequest, rf, rfNodes]);

  useEffect(() => {
    if (highlightNodes.length === 0) return;
    const present = rfNodes.filter((n) => highlightSet.has(n.id));
    if (present.length === 0) return;
    const xs = present.map((n) => n.position.x);
    const ys = present.map((n) => n.position.y);
    const bounds = {
      x: Math.min(...xs) - 60,
      y: Math.min(...ys) - 40,
      width: Math.max(...xs) - Math.min(...xs) + 320,
      height: Math.max(...ys) - Math.min(...ys) + 220,
    };
    if (isFinite(bounds.width) && bounds.width > 0) {
      rf.fitBounds(bounds, { duration: 500, padding: 0.2 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightNodes.join("|")]);

  const toggleEdgeFilter = (type: string) => {
    setEdgeFilters((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  return (
    <div className={`relative w-full h-full ${blastMode ? "cursor-crosshair" : ""}`}>
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={handleNodeClick}
        onPaneClick={() => setDetail(null)}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.12, maxZoom: 0.95 }}
        minZoom={0.1}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        colorMode="dark"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.2} color="#1E293B" />
        <Controls showInteractive={false} position="bottom-right" />

        {blastMode && (
          <Panel position="top-center">
            <div className="flex items-center gap-2 bg-[#EF4444]/10 border border-[#EF4444]/40 text-[#EF4444] text-xs font-medium px-3 py-1.5 rounded-md">
              <Crosshair size={13} />
              Blast-radius mode — click any component node to trace impact chain
            </div>
          </Panel>
        )}

        {blastSelection && (
          <Panel position="top-center">
            <button
              onClick={onClearBlast}
              className="mt-8 flex items-center gap-2 bg-[#151E2E] border border-[#263449] text-[#E5E7EB] hover:text-white text-xs px-3 py-1.5 rounded-md transition-colors"
            >
              <Radar size={13} className="text-[#38BDF8]" />
              Impact Focus: {blastSelection.component.replace(/@(frontend|backend)$/, "")}
              <X size={12} className="text-[#94A3B8]" />
            </button>
          </Panel>
        )}

        {/* Node detail panel */}
        {detail && !blastMode && (
          <NodeDetailDrawer
            detail={detail}
            edges={edges}
            nodes={nodes}
            onClose={() => setDetail(null)}
            onRequestBlast={onRequestBlast}
            onSelectNode={(node) => setDetail(node)}
          />
        )}

        {/* Filters */}
        <Panel position="top-right" className="!m-4">
          <div className="flex flex-col items-end gap-2">
            <div className="flex gap-2">
              <select
                value={repoFilter}
                onChange={(e) => setRepoFilter(e.target.value as typeof repoFilter)}
                className="bg-[#151E2E] border border-[#263449] text-[#E5E7EB] text-xs rounded-md px-2.5 py-1.5 outline-none focus:border-[#38BDF8]"
              >
                <option value="all">All repos</option>
                <option value="frontend">Frontend only</option>
                <option value="backend">Backend only</option>
              </select>
              <button
                onClick={() => setShowFilters((v) => !v)}
                className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md border transition-colors ${
                  showFilters
                    ? "bg-[#22C7D6]/10 border-[#22C7D6]/40 text-[#22C7D6]"
                    : "bg-[#151E2E] border-[#263449] text-[#94A3B8] hover:text-[#E5E7EB] hover:border-[#334155]"
                }`}
              >
                <Filter size={12} />
                Edges
              </button>
            </div>
            {showFilters && (
              <div className="bg-[#151E2E] border border-[#263449] rounded-md p-3 w-56 max-h-72 overflow-y-auto scrollbar-thin shadow-xl">
                {ALL_EDGE_TYPES.map((type) => {
                  const style = EDGE_STYLE[type];
                  const active = edgeFilters.has(type);
                  return (
                    <label key={type} className="flex items-center gap-2.5 py-1 cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleEdgeFilter(type)}
                        className="accent-[#22C7D6] w-3.5 h-3.5 rounded"
                      />
                      <span
                        className="w-5 border-t-2"
                        style={{ borderColor: style.stroke, borderTopStyle: style.dash ? "dashed" : "solid" }}
                      />
                      <span className={`text-[11px] font-mono ${active ? "text-[#E5E7EB]" : "text-[#64748B]"} group-hover:text-white`}>
                        {type}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </Panel>
      </ReactFlow>

      {loading && (
        <div className="absolute inset-0 z-20 bg-[#0B1120]/75 flex items-center justify-center">
          <div className="flex items-center gap-3 bg-[#151E2E] border border-[#263449] rounded-md px-4 py-3 shadow-lg">
            <span className="w-4 h-4 border-2 border-[#22C7D6] border-t-transparent rounded-full animate-spin" />
            <span className="text-xs text-[#E5E7EB] font-medium">Rebuilding graph & parsing AST definitions…</span>
          </div>
        </div>
      )}

      <div className="absolute bottom-0 left-0 right-0 z-10">
        <TimeSlider total={nodes.length} value={revealPct} onChange={setRevealPct} visible={filtered.visibleCount} />
      </div>
    </div>
  );
}

export default function GraphCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <CanvasInner {...props} />
    </ReactFlowProvider>
  );
}
