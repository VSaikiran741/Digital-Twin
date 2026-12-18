"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Panel,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Edge,
  type NodeMouseHandler,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  ChevronDown,
  ChevronRight,
  Crosshair,
  Download,
  Filter,
  ImageDown,
  Layers,
  Loader2,
  Radar,
  X,
} from "lucide-react";
import NodeCard, { type CCNode, type CCNodeData } from "./NodeCard";
import TimeSlider from "./TimeSlider";
import { ALL_EDGE_TYPES, EDGE_STYLE, TYPE_THEME } from "./nodeTheme";
import {
  filterBackboneNodes,
  LANE_ORDER,
  layoutArchitecture,
  layoutDomains,
  layoutForceNetwork,
  layoutNeighborhood,
  layoutRadial,
  pickFocalNodeId,
  type GraphViewMode,
} from "@/lib/graphLayouts";
import type { BlastRadiusResult, ComponentType, GitCommitEntry, GraphEdge, GraphNode } from "@/types";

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
  selectedNodeId: string | null;
  focusRequest: { file: string; line: number; seq: number } | null;
  onSelectNode: (node: GraphNode | null) => void;
  onRequestBlast: (nodeName: string) => void;
  blastSelection: BlastSelection | null;
  onClearBlast: () => void;
  historySource?: "git" | "timeline";
  commits?: GitCommitEntry[];
  storageMode?: string;
}

const MODE_LABELS: { id: GraphViewMode; label: string }[] = [
  { id: "architecture", label: "Architecture" },
  { id: "network", label: "Network" },
  { id: "radial", label: "Radial" },
  { id: "domains", label: "Domains" },
  { id: "neighborhood", label: "Neighborhood" },
];

function CanvasInner({
  nodes,
  edges,
  blastMode,
  loading,
  highlightNodes,
  selectedNodeId,
  focusRequest,
  onSelectNode,
  onRequestBlast,
  blastSelection,
  onClearBlast,
  historySource = "timeline",
  commits = [],
  storageMode,
}: Props) {
  const [rfNodes, setRfNodes, onNodesChange] = useNodesState<CCNode>([]);
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const [viewMode, setViewMode] = useState<GraphViewMode>("architecture");
  const [backboneOnly, setBackboneOnly] = useState(false);
  const [hopDepth, setHopDepth] = useState<1 | 2 | 3>(2);
  const [collapsedDomains, setCollapsedDomains] = useState<Set<string>>(new Set());

  const [repoFilter, setRepoFilter] = useState<string>("all");
  const [layerFilters, setLayerFilters] = useState<Set<ComponentType>>(new Set(LANE_ORDER));
  const [edgeFilters, setEdgeFilters] = useState<Set<string>>(new Set(ALL_EDGE_TYPES));
  const [openMenu, setOpenMenu] = useState<"layers" | "edges" | null>(null);

  const [revealPct, setRevealPct] = useState(100);
  const [zoom, setZoom] = useState(0.85);
  const [flashNodes, setFlashNodes] = useState<Set<string>>(new Set());
  const rf = useReactFlow();
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewLayoutRef = useRef<{
    displayNodes: GraphNode[];
    positions: Map<string, { x: number; y: number }>;
  }>({ displayNodes: [], positions: new Map() });

  useEffect(() => {
    return () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
  }, []);

  const repoNames = useMemo(
    () => Array.from(new Set(nodes.map((n) => n.data.repo).filter(Boolean))).sort(),
    [nodes]
  );

  const chronology = useMemo(() => {
    if (historySource === "git" && commits.length > 0) {
      const fileFirstCommit = new Map<string, number>();
      commits.forEach((c, idx) => {
        for (const f of c.files) {
          if (!fileFirstCommit.has(f)) fileFirstCommit.set(f, idx);
        }
      });
      return [...nodes].sort((a, b) => {
        const ca = fileFirstCommit.get(a.data.file) ?? commits.length;
        const cb = fileFirstCommit.get(b.data.file) ?? commits.length;
        return ca === cb ? a.id.localeCompare(b.id) : ca - cb;
      });
    }
    return [...nodes].sort((a, b) => {
      const fa = a.data.firstSeen ?? "";
      const fb = b.data.firstSeen ?? "";
      return fa === fb ? a.id.localeCompare(b.id) : fa.localeCompare(fb);
    });
  }, [nodes, historySource, commits]);

  const baseFiltered = useMemo(() => {
    const cutoff = Math.max(1, Math.ceil((revealPct / 100) * chronology.length));
    const visibleIds = new Set(chronology.slice(0, cutoff).map((n) => n.id));
    let fNodes = nodes.filter(
      (n) => visibleIds.has(n.id) && layerFilters.has(n.data.componentType)
    );
    if (repoFilter !== "all") {
      fNodes = fNodes.filter((n) => n.data.repo === repoFilter || n.data.componentType === "DATABASE");
    }
    if (viewMode === "architecture" && backboneOnly) {
      fNodes = filterBackboneNodes(fNodes);
    }
    const fIds = new Set(fNodes.map((n) => n.id));
    const fEdges = edges.filter(
      (e) => fIds.has(e.source) && fIds.has(e.target) && edgeFilters.has(e.type)
    );
    return { nodes: fNodes, edges: fEdges };
  }, [nodes, edges, repoFilter, layerFilters, edgeFilters, chronology, revealPct, viewMode, backboneOnly]);

  const focalId = useMemo(
    () => pickFocalNodeId(baseFiltered.nodes, baseFiltered.edges, selectedNodeId),
    [baseFiltered.nodes, baseFiltered.edges, selectedNodeId]
  );

  const viewLayout = useMemo(() => {
    const { nodes: fNodes, edges: fEdges } = baseFiltered;
    let displayNodes = fNodes;
    let positions = new Map<string, { x: number; y: number }>();
    let hopMap: Map<string, number> | null = null;
    let domainSummaries: { id: string; label: string; total: number; collapsed: boolean }[] = [];

    if (viewMode === "network") {
      positions = layoutForceNetwork(fNodes, fEdges);
    } else if (viewMode === "radial") {
      const r = layoutRadial(fNodes, fEdges, focalId);
      positions = r.positions;
      hopMap = r.hopMap;
    } else if (viewMode === "domains") {
      const d = layoutDomains(fNodes, collapsedDomains);
      displayNodes = d.visibleNodes;
      positions = d.positions;
      domainSummaries = d.domainSummaries;
    } else if (viewMode === "neighborhood") {
      const n = layoutNeighborhood(fNodes, fEdges, focalId, hopDepth);
      displayNodes = n.visibleNodes;
      positions = n.positions;
      hopMap = n.hopMap;
    } else {
      positions = layoutArchitecture(fNodes);
    }

    const visIds = new Set(displayNodes.map((n) => n.id));
    const displayEdges = fEdges.filter((e) => visIds.has(e.source) && visIds.has(e.target));

    return { displayNodes, displayEdges, positions, hopMap, domainSummaries };
  }, [baseFiltered, viewMode, focalId, collapsedDomains, hopDepth]);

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
    const { displayNodes, displayEdges, positions, hopMap } = viewLayout;

    const rfNodeList: CCNode[] = displayNodes.map((n) => {
      const tier = blastMap.get(n.id) ?? null;
      const dimmed = blastMap.size > 0 && !tier;
      const isSelected = selectedNodeId === n.id;
      const dist = hopMap?.get(n.id);
      const ringLabel =
        hopMap && dist !== undefined
          ? dist === 0
            ? "Focus"
            : dist >= 99
              ? "Isolate"
              : `Hop ${dist}`
          : undefined;

      const data: CCNodeData = {
        label: n.label,
        repo: n.data.repo,
        file: n.data.file,
        startLine: n.data.startLine,
        endLine: n.data.endLine,
        componentType: n.data.componentType,
        tableName: n.data.tableName,
        diagnosticCount: n.data.diagnosticCount,
        circular: viewMode === "network",
        ringLabel,
        blastTier: tier,
        dimmed,
        highlighted: isSelected || highlightSet.has(n.id) || flashNodes.has(n.id),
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
    const hasFocus =
      Boolean(selectedNodeId) || highlightSet.size > 0 || blastMap.size > 0 || flashNodes.size > 0;

    const rfEdgeList: Edge[] = displayEdges.map((e) => {
      const style = EDGE_STYLE[e.type] ?? EDGE_STYLE.USES;
      const srcDim = nodeVisible.get(e.source)?.data.dimmed;
      const tgtDim = nodeVisible.get(e.target)?.data.dimmed;
      const connectedToSelected = selectedNodeId
        ? e.source === selectedNodeId || e.target === selectedNodeId
        : false;
      const connectedToBlast = blastMap.size > 0 && blastMap.has(e.source) && blastMap.has(e.target);
      const connectedToEvidence =
        highlightSet.size > 0 && highlightSet.has(e.source) && highlightSet.has(e.target);
      const connectedToFlash = flashNodes.has(e.source) || flashNodes.has(e.target);

      const isActiveEdge =
        connectedToSelected || connectedToBlast || connectedToEvidence || connectedToFlash;
      const stroke = connectedToBlast
        ? "#EF4444"
        : isActiveEdge
          ? style.activeStroke
          : style.stroke;

      const opacity = srcDim || tgtDim ? 0.08 : isActiveEdge ? 0.92 : hasFocus ? 0.25 : 0.55;

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: isActiveEdge ? e.label : undefined,
        animated: Boolean(connectedToSelected || connectedToBlast),
        style: {
          stroke,
          strokeWidth: isActiveEdge ? Math.max(style.width, 1.6) : style.width,
          strokeDasharray: style.dash,
          opacity,
        },
        labelStyle: { fill: "#EDEDED", fontSize: 10, fontFamily: "var(--font-mono, monospace)" },
        labelBgStyle: { fill: "#111214", fillOpacity: 0.95 },
        labelBgPadding: [5, 2] as [number, number],
        labelBgBorderRadius: 4,
      };
    });
    setRfEdges(rfEdgeList);
  }, [viewLayout, viewMode, blastMap, highlightSet, flashNodes, selectedNodeId, setRfNodes, setRfEdges]);

  useEffect(() => {
    const t = setTimeout(() => {
      rf.fitView({ duration: 280, padding: 0.14, maxZoom: 0.95 });
    }, 60);
    return () => clearTimeout(t);
  }, [viewMode, backboneOnly, hopDepth, repoFilter, rf]);

  const handleNodeClick: NodeMouseHandler = useCallback(
    (_evt, node) => {
      const graphNode = nodes.find((n) => n.id === node.id);
      if (!graphNode) return;
      onSelectNode(graphNode);
      if (blastMode) {
        onRequestBlast(node.id);
      }
    },
    [blastMode, nodes, onSelectNode, onRequestBlast]
  );

  useEffect(() => {
    viewLayoutRef.current = {
      displayNodes: viewLayout.displayNodes,
      positions: viewLayout.positions,
    };
  }, [viewLayout]);

  useEffect(() => {
    if (!focusRequest) return;
    const { displayNodes, positions } = viewLayoutRef.current;
    const target =
      displayNodes.find(
        (n) =>
          n.data.file === focusRequest.file &&
          focusRequest.line >= n.data.startLine &&
          focusRequest.line <= n.data.endLine
      ) ?? displayNodes.find((n) => n.data.file === focusRequest.file);
    if (!target) return;
    const pos = positions.get(target.id);
    if (pos) {
      rf.setCenter(pos.x + 90, pos.y + 40, {
        zoom: 1.2,
        duration: 400,
      });
    }
    setFlashNodes(new Set([target.id]));
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashNodes(new Set()), 2000);
  }, [focusRequest, rf]);

  useEffect(() => {
    if (highlightNodes.length === 0) return;
    const present = rfNodes.filter((n) => highlightSet.has(n.id));
    if (present.length === 0) return;
    const xs = present.map((n) => n.position.x);
    const ys = present.map((n) => n.position.y);
    const bounds = {
      x: Math.min(...xs) - 60,
      y: Math.min(...ys) - 40,
      width: Math.max(...xs) - Math.min(...xs) + 300,
      height: Math.max(...ys) - Math.min(...ys) + 200,
    };
    if (isFinite(bounds.width) && bounds.width > 0) {
      rf.fitBounds(bounds, { duration: 400, padding: 0.2 });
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

  const toggleLayerFilter = (type: ComponentType) => {
    setLayerFilters((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const toggleDomain = (domainId: string) => {
    setCollapsedDomains((prev) => {
      const next = new Set(prev);
      if (next.has(domainId)) next.delete(domainId);
      else next.add(domainId);
      return next;
    });
  };

  const exportMermaid = () => {
    const sanitize = (id: string) => id.replace(/[^A-Za-z0-9_]/g, "_");
    const lines = ["graph TD"];
    for (const n of viewLayout.displayNodes) {
      lines.push(`  ${sanitize(n.id)}["${n.label} (${n.data.componentType})"]`);
    }
    for (const e of viewLayout.displayEdges) {
      lines.push(`  ${sanitize(e.source)} -->|${e.type}| ${sanitize(e.target)}`);
    }
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `codecontext-${viewMode}.mmd`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPng = () => {
    if (viewLayout.displayNodes.length === 0) return;
    const nodeW = 190;
    const nodeH = 58;
    const coords = viewLayout.displayNodes.map((n) => ({
      node: n,
      pos: viewLayout.positions.get(n.id) ?? { x: 0, y: 0 },
    }));
    const minX = Math.min(...coords.map((c) => c.pos.x)) - 80;
    const minY = Math.min(...coords.map((c) => c.pos.y)) - 80;
    const maxX = Math.max(...coords.map((c) => c.pos.x + nodeW)) + 80;
    const maxY = Math.max(...coords.map((c) => c.pos.y + nodeH)) + 80;

    const width = Math.min(4096, Math.max(960, maxX - minX));
    const height = Math.min(4096, Math.max(640, maxY - minY));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#0B0B0C";
    ctx.fillRect(0, 0, width, height);

    const coordMap = new Map(
      coords.map((c) => [c.node.id, { x: c.pos.x - minX, y: c.pos.y - minY }])
    );

    ctx.lineWidth = 1.25;
    for (const e of viewLayout.displayEdges) {
      const s = coordMap.get(e.source);
      const t = coordMap.get(e.target);
      if (!s || !t) continue;
      ctx.strokeStyle = (EDGE_STYLE[e.type] ?? EDGE_STYLE.USES).stroke;
      ctx.beginPath();
      ctx.moveTo(s.x + nodeW / 2, s.y + nodeH);
      ctx.lineTo(t.x + nodeW / 2, t.y);
      ctx.stroke();
    }

    for (const { node } of coords) {
      const p = coordMap.get(node.id);
      if (!p) continue;
      ctx.fillStyle = "#161719";
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, nodeW, nodeH, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#EDEDED";
      ctx.font = "500 12px Inter, system-ui, sans-serif";
      ctx.fillText(node.label.slice(0, 22), p.x + 10, p.y + 24);

      ctx.fillStyle = "#71717A";
      ctx.font = "10px JetBrains Mono, monospace";
      ctx.fillText(`${node.data.componentType} · ${node.data.repo}`, p.x + 10, p.y + 44);
    }

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `codecontext-${viewMode}.png`;
      a.click();
      URL.revokeObjectURL(url);
    });
  };

  return (
    <div className={`relative w-full h-full flex flex-col bg-[#0B0B0C] ${blastMode ? "cursor-crosshair" : ""}`}>
      {/* Center Top Visualization Mode & Tool Strip */}
      <div className="px-3 py-2 bg-[#0F1012] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 z-20 shrink-0 select-none">
        <div className="flex flex-wrap items-center gap-1 bg-[#161719] border border-white/[0.08] rounded-[5px] p-0.5">
          {MODE_LABELS.map((m) => {
            const active = viewMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setViewMode(m.id);
                  setOpenMenu(null);
                }}
                className={`h-6 px-2.5 rounded-[4px] text-[11.5px] font-medium transition-colors duration-100 ${
                  active
                    ? "bg-[#10B981]/15 text-[#34D399] border border-[#10B981]/35"
                    : "text-[#A1A1AA] hover:text-[#EDEDED] border border-transparent"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Mode-specific secondary controls & graph actions */}
        <div className="flex flex-wrap items-center gap-1.5 relative">
          {viewMode === "architecture" && (
            <button
              type="button"
              onClick={() => setBackboneOnly((v) => !v)}
              title="Toggle Backbone view (core architecture layers only)"
              className={`h-7 px-2.5 rounded-[5px] text-[11px] font-medium border transition-colors duration-100 ${
                backboneOnly
                  ? "bg-[#10B981]/15 border-[#10B981]/40 text-[#34D399]"
                  : "bg-[#161719] border-white/[0.08] text-[#A1A1AA] hover:text-[#EDEDED]"
              }`}
            >
              Backbone
            </button>
          )}

          {viewMode === "neighborhood" && (
            <div className="flex items-center bg-[#161719] border border-white/[0.08] rounded-[5px] p-0.5">
              {([1, 2, 3] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHopDepth(h)}
                  className={`h-5 px-2 rounded-[3px] text-[11px] font-mono ${
                    hopDepth === h
                      ? "bg-[#10B981]/15 text-[#34D399]"
                      : "text-[#71717A] hover:text-[#EDEDED]"
                  }`}
                >
                  {h}-hop
                </button>
              ))}
            </div>
          )}

          <select
            value={repoFilter}
            onChange={(e) => setRepoFilter(e.target.value)}
            aria-label="Filter repository"
            className="h-7 bg-[#161719] border border-white/[0.08] text-[#EDEDED] text-[11px] rounded-[5px] px-2 outline-none focus:border-[#10B981]"
          >
            <option value="all">All repos</option>
            {repoNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === "layers" ? null : "layers"))}
            className={`h-7 flex items-center gap-1.5 text-[11px] font-medium px-2 rounded-[5px] border transition-colors duration-100 ${
              openMenu === "layers"
                ? "bg-[#10B981]/15 border-[#10B981]/40 text-[#34D399]"
                : "bg-[#161719] border-white/[0.08] text-[#A1A1AA] hover:text-[#EDEDED]"
            }`}
          >
            <Layers size={13} strokeWidth={1.5} />
            <span>Layers</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === "edges" ? null : "edges"))}
            className={`h-7 flex items-center gap-1.5 text-[11px] font-medium px-2 rounded-[5px] border transition-colors duration-100 ${
              openMenu === "edges"
                ? "bg-[#10B981]/15 border-[#10B981]/40 text-[#34D399]"
                : "bg-[#161719] border-white/[0.08] text-[#A1A1AA] hover:text-[#EDEDED]"
            }`}
          >
            <Filter size={13} strokeWidth={1.5} />
            <span>Edges</span>
          </button>

          <button
            type="button"
            onClick={exportMermaid}
            title="Export visible graph as Mermaid (.mmd)"
            className="h-7 flex items-center gap-1 text-[11px] font-medium px-2 rounded-[5px] border border-white/[0.08] bg-[#161719] text-[#A1A1AA] hover:text-[#EDEDED]"
          >
            <Download size={13} strokeWidth={1.5} />
            <span className="hidden xl:inline">Mermaid</span>
          </button>

          <button
            type="button"
            onClick={exportPng}
            title="Export visible graph as PNG"
            className="h-7 flex items-center gap-1 text-[11px] font-medium px-2 rounded-[5px] border border-white/[0.08] bg-[#161719] text-[#A1A1AA] hover:text-[#EDEDED]"
          >
            <ImageDown size={13} strokeWidth={1.5} />
            <span className="hidden xl:inline">PNG</span>
          </button>

          {/* Layers popover */}
          {openMenu === "layers" && (
            <div className="absolute right-0 top-9 z-40 bg-[#161719] border border-white/[0.1] rounded-[6px] p-2 w-52 max-h-72 overflow-y-auto scrollbar-thin shadow-2xl">
              <div className="flex items-center justify-between px-1 pb-1.5 mb-1 border-b border-white/[0.08] text-[11px] text-[#71717A]">
                <span>Component layers</span>
                <button
                  type="button"
                  onClick={() =>
                    setLayerFilters(
                      layerFilters.size === LANE_ORDER.length ? new Set() : new Set(LANE_ORDER)
                    )
                  }
                  className="text-[#34D399] hover:underline"
                >
                  {layerFilters.size === LANE_ORDER.length ? "None" : "All"}
                </button>
              </div>
              {LANE_ORDER.map((type) => {
                const theme = TYPE_THEME[type] ?? TYPE_THEME.MODULE;
                const active = layerFilters.has(type);
                return (
                  <label
                    key={type}
                    className="h-7 flex items-center gap-2 px-1.5 rounded-[4px] cursor-pointer hover:bg-[#1D1F22]"
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleLayerFilter(type)}
                      className="accent-[#10B981] w-3 h-3 rounded shrink-0"
                    />
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${theme.dot}`} />
                    <span className={`text-[11px] font-mono ${active ? "text-[#EDEDED]" : "text-[#71717A]"}`}>
                      {theme.label}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {/* Edges popover */}
          {openMenu === "edges" && (
            <div className="absolute right-0 top-9 z-40 bg-[#161719] border border-white/[0.1] rounded-[6px] p-2 w-52 max-h-72 overflow-y-auto scrollbar-thin shadow-2xl">
              {ALL_EDGE_TYPES.map((type) => {
                const style = EDGE_STYLE[type];
                const active = edgeFilters.has(type);
                return (
                  <label
                    key={type}
                    className="h-7 flex items-center gap-2 px-1.5 rounded-[4px] cursor-pointer hover:bg-[#1D1F22]"
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleEdgeFilter(type)}
                      className="accent-[#10B981] w-3 h-3 rounded shrink-0"
                    />
                    <span
                      className="w-3.5 border-t-2 shrink-0"
                      style={{
                        borderColor: active ? style.activeStroke : style.stroke,
                        borderTopStyle: style.dash ? "dashed" : "solid",
                      }}
                    />
                    <span className={`text-[11px] font-mono ${active ? "text-[#EDEDED]" : "text-[#71717A]"} truncate`}>
                      {type}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Main Interactive React Flow Viewport */}
      <div className="relative flex-1 min-h-0">
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={handleNodeClick}
          onPaneClick={() => setOpenMenu(null)}
          onMoveEnd={(_e, vp) => setZoom(vp.zoom)}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.14, maxZoom: 0.95 }}
          minZoom={0.1}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
          colorMode="dark"
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="rgba(255, 255, 255, 0.06)" />

          {/* Top-left subtle canvas breadcrumb */}
          <Panel position="top-left" className="!m-3 pointer-events-none">
            <div className="text-[11px] font-mono text-[#71717A] tabular-nums bg-[#0B0B0C]/80 px-2 py-1 rounded-[4px] border border-white/[0.06]">
              {viewMode === "architecture" && backboneOnly ? "BACKBONE VIEW" : viewMode.toUpperCase()}{" "}
              · {viewLayout.displayNodes.length} / {nodes.length} NODES
              {(viewMode === "radial" || viewMode === "neighborhood") && focalId
                ? ` · FOCUS: ${focalId.replace(/@(frontend|backend)$/, "")}`
                : ""}
            </div>
          </Panel>

          {/* Collapsible domain clusters bar in Domains mode */}
          {viewMode === "domains" && viewLayout.domainSummaries.length > 0 && (
            <Panel position="bottom-left" className="!m-3">
              <div className="flex flex-wrap gap-1.5 bg-[#111214]/95 border border-white/[0.08] rounded-[5px] p-1.5 max-w-xl">
                {viewLayout.domainSummaries.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleDomain(d.id)}
                    className={`h-6 px-2 rounded-[4px] flex items-center gap-1 text-[11px] font-mono border transition-colors ${
                      d.collapsed
                        ? "bg-[#161719] border-white/[0.08] text-[#71717A]"
                        : "bg-[#10B981]/10 border-[#10B981]/30 text-[#34D399]"
                    }`}
                  >
                    {d.collapsed ? <ChevronRight size={11} /> : <ChevronDown size={11} />}
                    <span>{d.label}</span>
                    <span className="opacity-70">({d.total})</span>
                  </button>
                ))}
              </div>
            </Panel>
          )}

          {/* Blast banner / clear button */}
          {(blastMode || blastSelection) && (
            <Panel position="top-center" className="!mt-3 flex items-center gap-2">
              {blastMode && (
                <div className="h-7 flex items-center gap-1.5 bg-[#161719] border border-[#EF4444]/40 text-[#EDEDED] text-[11px] font-medium px-2.5 rounded-[5px]">
                  <Crosshair size={13} strokeWidth={1.5} className="text-[#EF4444]" />
                  <span>Blast mode — select node</span>
                </div>
              )}
              {blastSelection && (
                <button
                  onClick={onClearBlast}
                  className="h-7 flex items-center gap-1.5 bg-[#161719] border border-white/[0.1] text-[#EDEDED] hover:bg-[#1D1F22] text-[11px] px-2.5 rounded-[5px]"
                >
                  <Radar size={13} strokeWidth={1.5} className="text-[#34D399]" />
                  <span>Focus: {blastSelection.component.replace(/@(frontend|backend)$/, "")}</span>
                  <X size={13} strokeWidth={1.5} className="text-[#71717A]" />
                </button>
              )}
            </Panel>
          )}
        </ReactFlow>

        {loading && (
          <div className="absolute inset-0 z-20 bg-[#0B0B0C]/80 flex items-center justify-center">
            <div className="flex items-center gap-2.5 bg-[#161719] border border-white/[0.1] rounded-[6px] px-4 py-2.5">
              <Loader2 size={15} strokeWidth={1.5} className="text-[#10B981] animate-spin" />
              <span className="text-xs text-[#EDEDED] font-medium">Building architecture graph</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom IDE Status & Git Replay Bar */}
      <TimeSlider
        total={nodes.length}
        value={revealPct}
        onChange={setRevealPct}
        visible={viewLayout.displayNodes.length}
        historySource={historySource}
        commits={commits}
        zoom={zoom}
        onZoomIn={() => {
          rf.zoomIn({ duration: 150 });
          setTimeout(() => setZoom(rf.getZoom()), 160);
        }}
        onZoomOut={() => {
          rf.zoomOut({ duration: 150 });
          setTimeout(() => setZoom(rf.getZoom()), 160);
        }}
        onFitView={() => {
          rf.fitView({ duration: 250, padding: 0.14 });
          setTimeout(() => setZoom(rf.getZoom()), 270);
        }}
        scanning={loading}
        storageMode={storageMode}
      />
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
