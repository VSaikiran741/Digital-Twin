"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, FileCode2, Folder, Search } from "lucide-react";
import type { DriftViolation, GraphEdge, GraphNode, SecurityReport } from "@/types";
import type { RepoConfig } from "@/lib/manifest";

interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  repos: RepoConfig[];
  violations: DriftViolation[] | null;
  securityReport: SecurityReport | null;
  selectedNodeId: string | null;
  onSelectNode: (node: GraphNode) => void;
}

interface TreeDir {
  name: string;
  fullPath: string;
  dirs: Map<string, TreeDir>;
  files: { name: string; node: GraphNode }[];
}

function buildTree(nodes: GraphNode[]): TreeDir[] {
  const byRepo = new Map<string, TreeDir>();
  for (const n of nodes) {
    const repo = n.data.repo || "workspace";
    if (!byRepo.has(repo)) {
      byRepo.set(repo, { name: repo, fullPath: repo, dirs: new Map(), files: [] });
    }
    const root = byRepo.get(repo)!;
    const parts = n.data.file.split("/").filter(Boolean);
    let cur = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i];
      if (!cur.dirs.has(seg)) {
        cur.dirs.set(seg, {
          name: seg,
          fullPath: `${cur.fullPath}/${seg}`,
          dirs: new Map(),
          files: [],
        });
      }
      cur = cur.dirs.get(seg)!;
    }
    const fileName = parts[parts.length - 1] ?? n.label;
    if (!cur.files.some((f) => f.node.id === n.id)) {
      cur.files.push({ name: fileName, node: n });
    }
  }
  return Array.from(byRepo.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function DirNode({
  dir,
  depth,
  query,
  expanded,
  onToggleDir,
  selectedNodeId,
  onSelectNode,
}: {
  dir: TreeDir;
  depth: number;
  query: string;
  expanded: Set<string>;
  onToggleDir: (path: string) => void;
  selectedNodeId: string | null;
  onSelectNode: (node: GraphNode) => void;
}) {
  const dirs = Array.from(dir.dirs.values()).sort((a, b) => a.name.localeCompare(b.name));
  const files = [...dir.files].sort((a, b) => a.name.localeCompare(b.name));
  const isOpen = query.length > 0 || expanded.has(dir.fullPath);

  return (
    <div>
      <button
        type="button"
        onClick={() => onToggleDir(dir.fullPath)}
        style={{ paddingLeft: `${8 + depth * 12}px` }}
        className="w-full h-6 flex items-center gap-1.5 pr-2 text-left text-[11.5px] text-[#A1A1AA] hover:text-[#EDEDED] hover:bg-[#1D1F22] rounded-[4px] transition-colors duration-100"
      >
        {isOpen ? (
          <ChevronDown size={12} strokeWidth={1.5} className="text-[#71717A] shrink-0" />
        ) : (
          <ChevronRight size={12} strokeWidth={1.5} className="text-[#71717A] shrink-0" />
        )}
        <Folder size={12} strokeWidth={1.5} className="text-[#71717A] shrink-0" />
        <span className="truncate font-mono">{dir.name}</span>
      </button>

      {isOpen && (
        <div>
          {dirs.map((sub) => (
            <DirNode
              key={sub.fullPath}
              dir={sub}
              depth={depth + 1}
              query={query}
              expanded={expanded}
              onToggleDir={onToggleDir}
              selectedNodeId={selectedNodeId}
              onSelectNode={onSelectNode}
            />
          ))}
          {files.map(({ name, node }) => {
            const active = selectedNodeId === node.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => onSelectNode(node)}
                style={{ paddingLeft: `${20 + depth * 12}px` }}
                title={`${node.data.repo}/${node.data.file}`}
                className={`w-full h-6 flex items-center gap-1.5 pr-2 text-left text-[11.5px] rounded-[4px] transition-colors duration-100 ${
                  active
                    ? "bg-[#10B981]/15 text-[#34D399] font-medium"
                    : "text-[#A1A1AA] hover:text-[#EDEDED] hover:bg-[#1D1F22]"
                }`}
              >
                <FileCode2
                  size={12}
                  strokeWidth={1.5}
                  className={active ? "text-[#34D399] shrink-0" : "text-[#71717A] shrink-0"}
                />
                <span className="truncate font-mono">{name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function LeftSidebar({
  nodes,
  edges,
  repos,
  violations,
  securityReport,
  selectedNodeId,
  onSelectNode,
}: Props) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const init = new Set<string>(["frontend", "backend", "frontend/src", "backend/src"]);
    return init;
  });

  const endpointCount = useMemo(() => {
    if (securityReport) return securityReport.summary.totalEndpoints;
    return nodes.reduce((sum, n) => sum + (n.data.endpoints?.length ?? 0), 0);
  }, [nodes, securityReport]);

  const diagSummary = useMemo(() => {
    const list = violations ?? [];
    return {
      total: list.length,
      high: list.filter((v) => v.severity === "HIGH").length,
      medium: list.filter((v) => v.severity === "MEDIUM").length,
      low: list.filter((v) => v.severity === "LOW").length,
    };
  }, [violations]);

  /**
   * Real deterministic health score derived solely from scanned diagnostics & security findings.
   * Only shown when diagnostics/security data has loaded cleanly.
   */
  const healthScore = useMemo(() => {
    if (!violations) return null;
    const highRiskAuth = securityReport?.summary.highRiskCount ?? 0;
    const penalty = diagSummary.high * 10 + diagSummary.medium * 3 + diagSummary.low + highRiskAuth;
    return Math.max(0, Math.min(100, 100 - penalty));
  }, [violations, diagSummary, securityReport]);

  const languageBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of nodes) {
      const ext = n.data.file.split(".").pop()?.toLowerCase() ?? "";
      const lang =
        ext === "java"
          ? "Java"
          : ext === "ts" || ext === "tsx"
            ? "TypeScript"
            : ext === "py"
              ? "Python"
              : ext === "js" || ext === "jsx"
                ? "JavaScript"
                : n.data.componentType === "DATABASE"
                  ? null
                  : "Other";
      if (!lang) continue;
      counts.set(lang, (counts.get(lang) ?? 0) + 1);
    }
    const total = Array.from(counts.values()).reduce((a, b) => a + b, 0) || 1;
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count, pct: Math.round((count / total) * 100) }))
      .sort((a, b) => b.count - a.count);
  }, [nodes]);

  const filteredNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return nodes;
    return nodes.filter(
      (n) =>
        n.label.toLowerCase().includes(q) ||
        n.data.file.toLowerCase().includes(q) ||
        n.data.repo.toLowerCase().includes(q)
    );
  }, [nodes, search]);

  const tree = useMemo(() => buildTree(filteredNodes), [filteredNodes]);

  const toggleDir = (dirPath: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) next.delete(dirPath);
      else next.add(dirPath);
      return next;
    });
  };

  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const scoreOffset =
    healthScore !== null ? circumference - (healthScore / 100) * circumference : circumference;

  return (
    <aside className="h-full w-full bg-[#111214] border-r border-white/[0.08] flex flex-col overflow-hidden select-none">
      {/* Repository Health & Metrics */}
      <div className="p-3 border-b border-white/[0.08] space-y-3 shrink-0">
        <div className="text-[11px] font-medium text-[#A1A1AA]">Repository health</div>

        <div className="flex items-center gap-3">
          <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
            <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
              <circle
                cx="28"
                cy="28"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="4"
              />
              <circle
                cx="28"
                cy="28"
                r={radius}
                fill="none"
                stroke={
                  healthScore === null
                    ? "#71717A"
                    : healthScore >= 75
                      ? "#10B981"
                      : healthScore >= 50
                        ? "#EAB308"
                        : "#EF4444"
                }
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={scoreOffset}
              />
            </svg>
            <span className="absolute text-sm font-mono font-medium text-[#EDEDED] tabular-nums">
              {healthScore ?? "—"}
            </span>
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-[#EDEDED]">Health index</div>
            <div className="text-[11px] text-[#71717A] leading-4 mt-0.5 tabular-nums">
              {violations
                ? `${diagSummary.high} high · ${diagSummary.medium} med · ${securityReport?.summary.highRiskCount ?? 0} auth risk`
                : "Scanning diagnostics"}
            </div>
          </div>
        </div>

        {/* Compact 2x2 Metrics */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-[5px] border border-white/[0.08] bg-[#161719] px-2.5 py-2">
            <div className="text-base font-mono font-medium text-[#34D399] tabular-nums leading-tight">
              {nodes.length}
            </div>
            <div className="text-[11px] text-[#A1A1AA] mt-0.5">Components</div>
          </div>
          <div className="rounded-[5px] border border-white/[0.08] bg-[#161719] px-2.5 py-2">
            <div className="text-base font-mono font-medium text-[#34D399] tabular-nums leading-tight">
              {edges.length}
            </div>
            <div className="text-[11px] text-[#A1A1AA] mt-0.5">Edges</div>
          </div>
          <div className="rounded-[5px] border border-white/[0.08] bg-[#161719] px-2.5 py-2">
            <div className="text-base font-mono font-medium text-[#34D399] tabular-nums leading-tight">
              {repos.length}
            </div>
            <div className="text-[11px] text-[#A1A1AA] mt-0.5">Repositories</div>
          </div>
          <div className="rounded-[5px] border border-white/[0.08] bg-[#161719] px-2.5 py-2">
            <div className="text-base font-mono font-medium text-[#34D399] tabular-nums leading-tight">
              {endpointCount}
            </div>
            <div className="text-[11px] text-[#A1A1AA] mt-0.5">Endpoints</div>
          </div>
        </div>

        {/* Language distribution */}
        {languageBreakdown.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[#71717A]">
              <span>Languages</span>
              <span className="font-mono tabular-nums">{diagSummary.total} findings</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {languageBreakdown.map((l) => (
                <span
                  key={l.name}
                  className="text-[10.5px] font-mono px-1.5 py-0.5 rounded-[4px] bg-[#161719] border border-white/[0.08] text-[#A1A1AA] tabular-nums"
                >
                  {l.name} {l.pct}%
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* File Explorer */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="px-3 pt-3 pb-2 space-y-2 shrink-0">
          <div className="text-[11px] font-medium text-[#A1A1AA]">File explorer</div>
          <div className="flex items-center gap-1.5 h-7 px-2 rounded-[5px] bg-[#0B0B0C] border border-white/[0.08] focus-within:border-[#10B981]/60 transition-colors duration-150">
            <Search size={13} strokeWidth={1.5} className="text-[#71717A] shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search files"
              className="w-full bg-transparent text-[11.5px] text-[#EDEDED] placeholder-[#71717A] outline-none"
              aria-label="Search repository files"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin px-2 pb-3 space-y-0.5">
          {tree.length === 0 ? (
            <div className="text-[11.5px] text-[#71717A] px-2 py-4">No matching files</div>
          ) : (
            tree.map((repoDir) => (
              <DirNode
                key={repoDir.fullPath}
                dir={repoDir}
                depth={0}
                query={search.trim()}
                expanded={expanded}
                onToggleDir={toggleDir}
                selectedNodeId={selectedNodeId}
                onSelectNode={onSelectNode}
              />
            ))
          )}
        </div>
      </div>
    </aside>
  );
}
