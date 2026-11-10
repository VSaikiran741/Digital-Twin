import { sql } from "drizzle-orm";
import { db } from "@/db";
import { components as componentsTable, edges as edgesTable, scanRuns } from "@/db/schema";
import type {
  BlastRadiusResult,
  Component,
  DriftViolation,
  GraphEdge,
  GraphEdgeDef,
  GraphNode,
  ComponentType,
} from "@/types";

/* ------------------------------------------------------------------ */
/* Schema bootstrap (idempotent — keeps the platform self-healing)     */
/* ------------------------------------------------------------------ */

let schemaReady = false;
let useMemoryStore = false;

const memComponents: StoredComponent[] = [];
const memEdges: StoredEdge[] = [];
const memScanRuns: { finishedAt: Date; componentCount: number; edgeCount: number; durationMs: number; changedFiles: string[] }[] = [];

export async function ensureSchema(): Promise<void> {
  if (schemaReady) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS cc_components (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL,
        repo TEXT NOT NULL,
        file TEXT NOT NULL,
        start_line INTEGER NOT NULL DEFAULT 1,
        end_line INTEGER NOT NULL DEFAULT 1,
        summary TEXT NOT NULL DEFAULT '',
        payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
        is_active BOOLEAN NOT NULL DEFAULT true
      );
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS cc_edges (
        id SERIAL PRIMARY KEY,
        source TEXT NOT NULL,
        target TEXT NOT NULL,
        type TEXT NOT NULL,
        protocol TEXT NOT NULL DEFAULT '',
        first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
        is_active BOOLEAN NOT NULL DEFAULT true
      );
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS cc_scan_runs (
        id SERIAL PRIMARY KEY,
        finished_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        component_count INTEGER NOT NULL DEFAULT 0,
        edge_count INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        changed_files JSONB NOT NULL DEFAULT '[]'::jsonb
      );
    `);
  } catch (err) {
    console.warn("PostgreSQL not accessible, switching store to in-memory mode.");
    useMemoryStore = true;
  }
  schemaReady = true;
}

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

export async function persistGraph(
  components: Component[],
  edgeDefs: GraphEdgeDef[],
  durationMs: number,
  changedFiles: string[] = []
): Promise<void> {
  await ensureSchema();
  if (useMemoryStore) {
    memComponents.length = 0;
    memEdges.length = 0;
    const seenNames = new Set<string>();
    for (const c of components) {
      if (!c.name || seenNames.has(c.name)) continue;
      seenNames.add(c.name);
      memComponents.push({
        name: c.name,
        type: c.type,
        repo: c.repo,
        file: c.file,
        startLine: c.startLine,
        endLine: c.endLine,
        summary: c.summary ?? "",
        payload: {
          endpoints: c.endpoints ?? [],
          apiCalls: c.apiCalls ?? [],
          injects: c.injects ?? [],
          imports: c.imports ?? [],
          stateUsage: c.stateUsage ?? [],
          tableName: c.tableName ?? undefined,
          children: c.children ?? [],
          references: c.references ?? [],
        },
        firstSeen: new Date(),
      });
    }
    const seenEdges = new Set<string>();
    for (const e of edgeDefs) {
      const key = `${e.source}|${e.type}|${e.target}|${e.protocol}`;
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);
      memEdges.push({
        source: e.source,
        target: e.target,
        type: e.type,
        protocol: e.protocol,
        firstSeen: new Date(),
      });
    }
    memScanRuns.push({
      finishedAt: new Date(),
      componentCount: seenNames.size,
      edgeCount: seenEdges.size,
      durationMs,
      changedFiles,
    });
    return;
  }

  try {
    await db.delete(edgesTable);
    await db.delete(componentsTable);

    const seenNames = new Set<string>();
    for (const c of components) {
      if (!c.name || seenNames.has(c.name)) continue;
      seenNames.add(c.name);
      await db.insert(componentsTable).values({
        name: c.name,
        type: c.type,
        repo: c.repo,
        file: c.file,
        startLine: c.startLine,
        endLine: c.endLine,
        summary: c.summary ?? "",
        payload: {
          endpoints: c.endpoints ?? [],
          apiCalls: c.apiCalls ?? [],
          injects: c.injects ?? [],
          imports: c.imports ?? [],
          stateUsage: c.stateUsage ?? [],
          tableName: c.tableName ?? null,
          children: c.children ?? [],
          references: c.references ?? [],
        } as Record<string, unknown>,
      });
    }

    const seenEdges = new Set<string>();
    for (const e of edgeDefs) {
      const key = `${e.source}|${e.type}|${e.target}|${e.protocol}`;
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);
      await db.insert(edgesTable).values({
        source: e.source,
        target: e.target,
        type: e.type,
        protocol: e.protocol,
      });
    }

    await db.insert(scanRuns).values({
      componentCount: seenNames.size,
      edgeCount: seenEdges.size,
      durationMs,
      changedFiles,
    });
  } catch (err) {
    console.warn("PostgreSQL operation failed, using in-memory store.");
    useMemoryStore = true;
    return persistGraph(components, edgeDefs, durationMs, changedFiles);
  }
}

/* ------------------------------------------------------------------ */
/* Reads                                                               */
/* ------------------------------------------------------------------ */

export interface StoredComponent {
  name: string;
  type: ComponentType;
  repo: string;
  file: string;
  startLine: number;
  endLine: number;
  summary: string;
  payload: {
    endpoints?: { method: string; path: string; requestType?: string; responseType?: string; handler?: string }[];
    apiCalls?: { method: string; url: string; function?: string }[];
    injects?: string[];
    imports?: string[];
    stateUsage?: string[];
    tableName?: string;
    children?: string[];
    references?: string[];
    [k: string]: unknown;
  };
  firstSeen: Date;
}

export interface StoredEdge {
  source: string;
  target: string;
  type: string;
  protocol: string;
  firstSeen: Date;
}

export async function loadComponents(): Promise<StoredComponent[]> {
  await ensureSchema();
  if (useMemoryStore) return memComponents;
  try {
    const rows = await db.select().from(componentsTable);
    return rows
      .filter((r: any) => r.isActive)
      .map((r: any) => ({
        name: r.name,
        type: r.type as ComponentType,
        repo: r.repo,
        file: r.file,
        startLine: r.startLine,
        endLine: r.endLine,
        summary: r.summary,
        payload: (r.payload ?? {}) as StoredComponent["payload"],
        firstSeen: r.firstSeen,
      }));
  } catch {
    useMemoryStore = true;
    return memComponents;
  }
}

export async function loadEdges(): Promise<StoredEdge[]> {
  await ensureSchema();
  if (useMemoryStore) return memEdges;
  try {
    const rows = await db.select().from(edgesTable);
    return rows
      .filter((r: any) => r.isActive)
      .map((r: any) => ({
        source: r.source,
        target: r.target,
        type: r.type,
        protocol: r.protocol,
        firstSeen: r.firstSeen,
      }));
  } catch {
    useMemoryStore = true;
    return memEdges;
  }
}

export async function getCounts(): Promise<{ components: number; edges: number }> {
  await ensureSchema();
  if (useMemoryStore) {
    return { components: memComponents.length, edges: memEdges.length };
  }
  try {
    const comps = await db.select().from(componentsTable);
    const eds = await db.select().from(edgesTable);
    return {
      components: comps.filter((c: any) => c.isActive).length,
      edges: eds.filter((e: any) => e.isActive).length,
    };
  } catch {
    useMemoryStore = true;
    return { components: memComponents.length, edges: memEdges.length };
  }
}

export async function getLastSync(): Promise<string | null> {
  await ensureSchema();
  if (useMemoryStore) {
    if (memScanRuns.length === 0) return null;
    const last = memScanRuns.reduce((a: any, b: any) => (a.finishedAt > b.finishedAt ? a : b));
    return last.finishedAt.toISOString();
  }
  try {
    const rows = await db.select().from(scanRuns);
    if (rows.length === 0) return null;
    const last = rows.reduce((a: any, b: any) => (a.finishedAt > b.finishedAt ? a : b));
    return last.finishedAt.toISOString();
  } catch {
    useMemoryStore = true;
    if (memScanRuns.length === 0) return null;
    const last = memScanRuns.reduce((a: any, b: any) => (a.finishedAt > b.finishedAt ? a : b));
    return last.finishedAt.toISOString();
  }
}

/* ------------------------------------------------------------------ */
/* Graph formatting for the frontend                                   */
/* ------------------------------------------------------------------ */

export function toGraphNodes(comps: StoredComponent[]): GraphNode[] {
  return comps.map((c) => ({
    id: c.name,
    label: c.name.replace(/@(frontend|backend)$/, ""),
    type: "ccNode",
    data: {
      repo: c.repo,
      file: c.file,
      startLine: c.startLine,
      endLine: c.endLine,
      componentType: c.type,
      summary: c.summary,
      endpoints: c.payload.endpoints,
      apiCalls: c.payload.apiCalls,
      tableName: c.payload.tableName,
      firstSeen: c.firstSeen.toISOString(),
    },
  }));
}

export function toGraphEdges(eds: StoredEdge[]): GraphEdge[] {
  return eds.map((e, i) => ({
    id: `e-${i}`,
    source: e.source,
    target: e.target,
    label: e.type === "CALLS_REMOTE" ? e.protocol : e.type,
    type: e.type,
    data: { protocol: e.protocol },
  }));
}

export async function getFullGraph(): Promise<{ nodes: GraphNode[]; edges: GraphEdge[] }> {
  const [comps, eds] = await Promise.all([loadComponents(), loadEdges()]);
  const active = new Set(comps.map((c) => c.name));
  return {
    nodes: toGraphNodes(comps),
    edges: toGraphEdges(eds.filter((e) => active.has(e.source) && active.has(e.target))),
  };
}

/* ------------------------------------------------------------------ */
/* Blast radius (reverse BFS over the dependency graph)                */
/* ------------------------------------------------------------------ */

export async function getBlastRadius(componentName: string, maxDepth = 3): Promise<BlastRadiusResult> {
  const eds = await loadEdges();
  const inbound = new Map<string, string[]>();
  for (const e of eds) {
    if (!inbound.has(e.target)) inbound.set(e.target, []);
    inbound.get(e.target)!.push(e.source);
  }
  const depthOf = new Map<string, number>();
  const queue: string[] = [componentName];
  depthOf.set(componentName, 0);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const d = depthOf.get(cur)!;
    if (d >= maxDepth) continue;
    for (const src of inbound.get(cur) ?? []) {
      if (!depthOf.has(src)) {
        depthOf.set(src, d + 1);
        queue.push(src);
      }
    }
  }
  depthOf.delete(componentName);
  const result: BlastRadiusResult = { high: [], medium: [], low: [] };
  for (const [name, depth] of depthOf) {
    if (depth === 1) result.high.push(name);
    else if (depth === 2) result.medium.push(name);
    else result.low.push(name);
  }
  result.high.sort();
  result.medium.sort();
  result.low.sort();
  return result;
}

/* ------------------------------------------------------------------ */
/* Subgraph extraction                                                 */
/* ------------------------------------------------------------------ */

export async function getSubgraph(names: string[]): Promise<{ nodes: GraphNode[]; edges: GraphEdge[] }> {
  const [comps, eds] = await Promise.all([loadComponents(), loadEdges()]);
  const wanted = new Set(names);
  // expand to direct neighbors
  for (const e of eds) {
    if (wanted.has(e.source)) wanted.add(e.target);
    if (wanted.has(e.target)) wanted.add(e.source);
  }
  const sub = comps.filter((c) => wanted.has(c.name));
  const subEdges = eds.filter((e) => wanted.has(e.source) && wanted.has(e.target));
  return { nodes: toGraphNodes(sub), edges: toGraphEdges(subEdges) };
}

/* ------------------------------------------------------------------ */
/* Architecture drift detection                                        */
/* ------------------------------------------------------------------ */

export async function getDriftViolations(): Promise<DriftViolation[]> {
  const [comps, eds] = await Promise.all([loadComponents(), loadEdges()]);
  const byName = new Map(comps.map((c) => [c.name, c]));
  const violations: DriftViolation[] = [];

  // Rule 1: CONTROLLER injecting a REPOSITORY directly (should go via SERVICE)
  for (const c of comps.filter((x) => x.type === "CONTROLLER")) {
    for (const e of eds.filter((x) => x.source === c.name && x.type === "INJECTS")) {
      const target = byName.get(e.target);
      if (target && target.type === "REPOSITORY") {
        violations.push({
          rule: "LAYER_VIOLATION",
          description: `Controller "${c.name}" injects repository "${target.name}" directly — persistence access should flow through a @Service layer.`,
          file: `${c.file}:${c.startLine}`,
          severity: "HIGH",
        });
      }
    }
  }

  // Rule 2: SERVICE -> SERVICE cycles
  const services = comps.filter((c) => c.type === "SERVICE").map((c) => c.name);
  const serviceSet = new Set(services);
  const serviceEdges = eds.filter(
    (e) => e.type === "INJECTS" && serviceSet.has(e.source) && serviceSet.has(e.target)
  );
  const adj = new Map<string, string[]>();
  for (const e of serviceEdges) {
    if (!adj.has(e.source)) adj.set(e.source, []);
    adj.get(e.source)!.push(e.target);
  }
  const reported = new Set<string>();
  for (const s of services) {
    // DFS from s to detect a path back to s
    const stack: { node: string; path: string[] }[] = [{ node: s, path: [s] }];
    const visited = new Set<string>();
    while (stack.length > 0) {
      const { node, path } = stack.pop()!;
      if (visited.has(node)) continue;
      visited.add(node);
      for (const nxt of adj.get(node) ?? []) {
        if (nxt === s) {
          const cycle = [...path, s].join(" → ");
          const cycleKey = [...path].sort().join("+");
          if (!reported.has(cycleKey)) {
            reported.add(cycleKey);
            const file = byName.get(s)?.file ?? "";
            violations.push({
              rule: "CIRCULAR_DEPENDENCY",
              description: `Circular service dependency detected: ${cycle}. Break the cycle with an event or interface abstraction.`,
              file: `${file}:${byName.get(s)?.startLine ?? 1}`,
              severity: "MEDIUM",
            });
          }
        } else if (!path.includes(nxt)) {
          stack.push({ node: nxt, path: [...path, nxt] });
        }
      }
    }
  }

  // Rule 3: frontend component bypassing the API service layer
  for (const c of comps.filter((x) => x.repo === "frontend")) {
    const directRemote = eds.some((e) => e.source === c.name && e.type === "CALLS_REMOTE");
    if (directRemote && c.type !== "API_SERVICE") {
      violations.push({
        rule: "API_LAYER_BYPASS",
        description: `Frontend ${c.type.toLowerCase()} "${c.name}" issues raw HTTP calls directly instead of delegating to the agent API service module.`,
        file: `${c.file}:${c.startLine}`,
        severity: "MEDIUM",
      });
    }
  }

  const rank: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return violations
    .sort((a, b) => rank[a.severity] - rank[b.severity])
    .map((v) => ({ ...v, description: v.description.replace(/@(frontend|backend)\b/g, "") }));
}
