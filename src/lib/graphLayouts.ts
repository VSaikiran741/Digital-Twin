import type { ComponentType, GraphEdge, GraphNode } from "@/types";

export type GraphViewMode =
  | "architecture"
  | "network"
  | "radial"
  | "domains"
  | "neighborhood";

export const LANE_ORDER: ComponentType[] = [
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
  "TYPE",
  "MODULE",
];

const BACKBONE_TYPES = new Set<ComponentType>([
  "ROUTE",
  "PAGE",
  "API_SERVICE",
  "CONTROLLER",
  "SERVICE",
  "REPOSITORY",
  "ENTITY",
  "DATABASE",
  "CLIENT",
]);

export interface DomainGroupMeta {
  id: string;
  label: string;
  repoHint: "frontend" | "backend" | "shared";
  types: ComponentType[];
}

export const DOMAIN_GROUPS: DomainGroupMeta[] = [
  { id: "ui-pages", label: "Pages & routing", repoHint: "frontend", types: ["ROUTE", "PAGE"] },
  { id: "ui-components", label: "UI components & state", repoHint: "frontend", types: ["COMPONENT", "STORE", "TYPE"] },
  { id: "api-bridge", label: "API client & gateway", repoHint: "shared", types: ["API_SERVICE", "CLIENT"] },
  { id: "controllers", label: "Backend controllers & config", repoHint: "backend", types: ["CONTROLLER", "CONFIG"] },
  { id: "services", label: "Business services & DTOs", repoHint: "backend", types: ["SERVICE", "DTO", "MODULE"] },
  { id: "persistence", label: "Repositories & persistence", repoHint: "backend", types: ["REPOSITORY", "ENTITY", "DATABASE"] },
];

export function filterBackboneNodes(nodes: GraphNode[]): GraphNode[] {
  const matched = nodes.filter((n) => BACKBONE_TYPES.has(n.data.componentType));
  return matched.length > 0 ? matched : nodes;
}

/** Existing hierarchical top-to-bottom architecture layout (preserved as default mode). */
export function layoutArchitecture(nodes: GraphNode[]): Map<string, { x: number; y: number }> {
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
    const width = 224;
    lane.forEach((node, i) => {
      positions.set(node.id, {
        x: (i - (lane.length - 1) / 2) * width,
        y: laneIdx * 164,
      });
    });
  });
  return positions;
}

/** Deterministic Fruchterman-Reingold force-directed layout for circular Network mode. */
export function layoutForceNetwork(
  nodes: GraphNode[],
  edges: GraphEdge[]
): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  if (nodes.length === 0) return positions;

  const sorted = [...nodes].sort((a, b) => a.id.localeCompare(b.id));
  const idxMap = new Map(sorted.map((n, i) => [n.id, i]));
  const N = sorted.length;
  const radius = Math.max(260, Math.sqrt(N) * 110);

  const pos = sorted.map((_, i) => {
    const angle = (2 * Math.PI * i) / N;
    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
    };
  });

  const k = Math.max(130, Math.sqrt((radius * radius * 3.4) / Math.max(N, 1)));
  const iterations = 130;

  for (let iter = 0; iter < iterations; iter++) {
    const disp = Array.from({ length: N }, () => ({ x: 0, y: 0 }));

    // Repulsive forces between all node pairs
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const dx = pos[i].x - pos[j].x;
        const dy = pos[i].y - pos[j].y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const force = (k * k) / dist;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        disp[i].x += fx;
        disp[i].y += fy;
        disp[j].x -= fx;
        disp[j].y -= fy;
      }
    }

    // Attractive forces along active edges
    for (const e of edges) {
      const si = idxMap.get(e.source);
      const ti = idxMap.get(e.target);
      if (si === undefined || ti === undefined || si === ti) continue;
      const dx = pos[si].x - pos[ti].x;
      const dy = pos[si].y - pos[ti].y;
      const dist = Math.hypot(dx, dy) || 0.01;
      const force = (dist * dist) / (k * 1.1);
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      disp[si].x -= fx;
      disp[si].y -= fy;
      disp[ti].x += fx;
      disp[ti].y += fy;
    }

    // Mild gravity keeping isolated components centered
    for (let i = 0; i < N; i++) {
      disp[i].x -= pos[i].x * 0.04;
      disp[i].y -= pos[i].y * 0.04;
    }

    const temp = radius * 0.14 * (1 - iter / iterations) + 4;
    for (let i = 0; i < N; i++) {
      const d = Math.hypot(disp[i].x, disp[i].y) || 0.01;
      const step = Math.min(d, temp);
      pos[i].x += (disp[i].x / d) * step;
      pos[i].y += (disp[i].y / d) * step;
    }
  }

  sorted.forEach((n, i) => {
    positions.set(n.id, { x: Math.round(pos[i].x), y: Math.round(pos[i].y) });
  });
  return positions;
}

/** Pick default focal component (explicit selection else highest total degree). */
export function pickFocalNodeId(nodes: GraphNode[], edges: GraphEdge[], selectedId?: string | null): string | null {
  if (selectedId && nodes.some((n) => n.id === selectedId)) return selectedId;
  if (nodes.length === 0) return null;
  const degree = new Map<string, number>();
  for (const e of edges) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }
  return [...nodes].sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0) || a.id.localeCompare(b.id))[0].id;
}

export function computeHopDistances(
  nodes: GraphNode[],
  edges: GraphEdge[],
  centerId: string | null
): Map<string, number> {
  const dist = new Map<string, number>();
  if (!centerId) return dist;
  const adj = new Map<string, Set<string>>();
  for (const e of edges) {
    if (!adj.has(e.source)) adj.set(e.source, new Set());
    if (!adj.has(e.target)) adj.set(e.target, new Set());
    adj.get(e.source)!.add(e.target);
    adj.get(e.target)!.add(e.source);
  }
  const queue: string[] = [centerId];
  dist.set(centerId, 0);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const d = dist.get(cur)!;
    for (const nb of adj.get(cur) ?? []) {
      if (!dist.has(nb)) {
        dist.set(nb, d + 1);
        queue.push(nb);
      }
    }
  }
  for (const n of nodes) {
    if (!dist.has(n.id)) dist.set(n.id, 99);
  }
  return dist;
}

/** Radial ring layout grouped by shortest-path hop distance from centerId. */
export function layoutRadial(
  nodes: GraphNode[],
  edges: GraphEdge[],
  centerId: string | null
): { positions: Map<string, { x: number; y: number }>; hopMap: Map<string, number> } {
  const hopMap = computeHopDistances(nodes, edges, centerId);
  const positions = new Map<string, { x: number; y: number }>();
  const rings = new Map<number, GraphNode[]>();

  for (const n of nodes) {
    const d = Math.min(hopMap.get(n.id) ?? 4, 4);
    if (!rings.has(d)) rings.set(d, []);
    rings.get(d)!.push(n);
  }

  for (const [ringIdx, group] of rings) {
    group.sort((a, b) => a.id.localeCompare(b.id));
    if (ringIdx === 0 && group.length === 1) {
      positions.set(group[0].id, { x: -95, y: -42 });
      continue;
    }
    const r = Math.max(ringIdx * 240, group.length * 42);
    group.forEach((n, i) => {
      const angle = (2 * Math.PI * i) / group.length - Math.PI / 2;
      positions.set(n.id, {
        x: Math.round(Math.cos(angle) * r) - 95,
        y: Math.round(Math.sin(angle) * r) - 42,
      });
    });
  }

  return { positions, hopMap };
}

/** Domain cluster layout grouping nodes into 2-column feature clusters with collapse support. */
export function layoutDomains(
  nodes: GraphNode[],
  collapsedDomains: Set<string>
): {
  visibleNodes: GraphNode[];
  positions: Map<string, { x: number; y: number }>;
  domainSummaries: { id: string; label: string; total: number; collapsed: boolean }[];
} {
  const byDomain = new Map<string, GraphNode[]>();
  for (const g of DOMAIN_GROUPS) byDomain.set(g.id, []);

  for (const n of nodes) {
    const group =
      DOMAIN_GROUPS.find((g) => g.types.includes(n.data.componentType)) ??
      DOMAIN_GROUPS[DOMAIN_GROUPS.length - 1];
    byDomain.get(group.id)!.push(n);
  }

  const positions = new Map<string, { x: number; y: number }>();
  const visibleNodes: GraphNode[] = [];
  const domainSummaries: { id: string; label: string; total: number; collapsed: boolean }[] = [];

  let col = 0;
  let rowY = [0, 0];

  for (const group of DOMAIN_GROUPS) {
    const items = (byDomain.get(group.id) ?? []).sort((a, b) => a.id.localeCompare(b.id));
    if (items.length === 0) continue;
    const isCollapsed = collapsedDomains.has(group.id);
    domainSummaries.push({ id: group.id, label: group.label, total: items.length, collapsed: isCollapsed });

    if (isCollapsed) continue;
    const xBase = col * 680;
    const yBase = rowY[col];
    const perRow = 3;

    items.forEach((n, idx) => {
      visibleNodes.push(n);
      positions.set(n.id, {
        x: xBase + (idx % perRow) * 214,
        y: yBase + Math.floor(idx / perRow) * 116,
      });
    });

    const rows = Math.ceil(items.length / perRow);
    rowY[col] = yBase + rows * 116 + 110;
    col = rowY[0] <= rowY[1] ? 0 : 1;
  }

  return { visibleNodes, positions, domainSummaries };
}

/** Focused 1-hop / 2-hop / 3-hop neighborhood extraction + hierarchical arrangement. */
export function layoutNeighborhood(
  nodes: GraphNode[],
  edges: GraphEdge[],
  centerId: string | null,
  maxHops: 1 | 2 | 3
): {
  visibleNodes: GraphNode[];
  positions: Map<string, { x: number; y: number }>;
  hopMap: Map<string, number>;
} {
  const hopMap = computeHopDistances(nodes, edges, centerId);
  const visibleNodes = nodes.filter((n) => (hopMap.get(n.id) ?? 99) <= maxHops);
  const positions = layoutArchitecture(visibleNodes);
  return { visibleNodes, positions, hopMap };
}
