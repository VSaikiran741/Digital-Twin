import { sql } from "drizzle-orm";
import { db } from "@/db";
import { components as componentsTable, edges as edgesTable, scanRuns } from "@/db/schema";
import { evaluateDiagnostics } from "./diagnostics";
import { computeDenseVector } from "./vector";
import type {
  BlastImpactItem,
  BlastRadiusResult,
  Component,
  ComponentType,
  DriftViolation,
  GraphEdge,
  GraphEdgeDef,
  GraphNode,
  SyntaxDiagnostic,
} from "@/types";

/* ------------------------------------------------------------------ */
/* Schema bootstrap (idempotent — self-healing Postgres + pgvector)    */
/* ------------------------------------------------------------------ */

let schemaReady = false;
let useMemoryStore = false;
let pgVectorReady = false;

const memComponents: StoredComponent[] = [];
const memEdges: StoredEdge[] = [];
const memScanRuns: {
  finishedAt: Date;
  componentCount: number;
  edgeCount: number;
  durationMs: number;
  changedFiles: string[];
}[] = [];

export function getStorageMode(): "postgres" | "postgres+pgvector" | "memory" {
  if (useMemoryStore) return "memory";
  return pgVectorReady ? "postgres+pgvector" : "postgres";
}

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

    try {
      await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector;`);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS cc_embeddings (
          component_name TEXT PRIMARY KEY,
          embedding vector(128) NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
      `);
      pgVectorReady = true;
    } catch {
      pgVectorReady = false;
    }
  } catch {
    console.warn("PostgreSQL not accessible, switching store to in-memory mode.");
    useMemoryStore = true;
  }
  schemaReady = true;
}

function buildPayload(c: Component, nullTableName = false): StoredComponent["payload"] {
  return {
    endpoints: c.endpoints ?? [],
    apiCalls: c.apiCalls ?? [],
    injects: c.injects ?? [],
    imports: c.imports ?? [],
    stateUsage: c.stateUsage ?? [],
    tableName: nullTableName ? ((c.tableName ?? null) as unknown as undefined) : c.tableName ?? undefined,
    children: c.children ?? [],
    references: c.references ?? [],
    fields: c.fields ?? [],
    payloadKeys: c.payloadKeys ?? [],
    syntaxDiagnostics: c.syntaxDiagnostics ?? [],
    logicWarnings: c.logicWarnings ?? [],
    securityAnnotations: c.securityAnnotations ?? [],
  };
}

function dedupeGraphRecords(components: Component[], edgeDefs: GraphEdgeDef[]) {
  const seenNames = new Set<string>();
  const uniqueComponents: Component[] = [];
  for (const c of components) {
    if (!c.name || seenNames.has(c.name)) continue;
    seenNames.add(c.name);
    uniqueComponents.push(c);
  }

  const seenEdges = new Set<string>();
  const uniqueEdges: GraphEdgeDef[] = [];
  for (const e of edgeDefs) {
    const key = `${e.source}|${e.type}|${e.target}|${e.protocol}`;
    if (seenEdges.has(key)) continue;
    seenEdges.add(key);
    uniqueEdges.push(e);
  }
  return { uniqueComponents, uniqueEdges };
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
  const { uniqueComponents, uniqueEdges } = dedupeGraphRecords(components, edgeDefs);

  if (useMemoryStore) {
    memComponents.length = 0;
    memEdges.length = 0;
    const now = new Date();
    for (const c of uniqueComponents) {
      memComponents.push({
        name: c.name,
        type: c.type,
        repo: c.repo,
        file: c.file,
        startLine: c.startLine,
        endLine: c.endLine,
        summary: c.summary ?? "",
        payload: buildPayload(c, false),
        firstSeen: now,
      });
    }
    for (const e of uniqueEdges) {
      memEdges.push({
        source: e.source,
        target: e.target,
        type: e.type,
        protocol: e.protocol,
        firstSeen: now,
      });
    }
    memScanRuns.push({
      finishedAt: now,
      componentCount: uniqueComponents.length,
      edgeCount: uniqueEdges.length,
      durationMs,
      changedFiles,
    });
    return;
  }

  try {
    await db.delete(edgesTable);
    await db.delete(componentsTable);

    const BATCH = 100;
    for (let i = 0; i < uniqueComponents.length; i += BATCH) {
      await db.insert(componentsTable).values(
        uniqueComponents.slice(i, i + BATCH).map((c) => ({
          name: c.name,
          type: c.type,
          repo: c.repo,
          file: c.file,
          startLine: c.startLine,
          endLine: c.endLine,
          summary: c.summary ?? "",
          payload: buildPayload(c, true) as Record<string, unknown>,
        }))
      );
    }

    for (let i = 0; i < uniqueEdges.length; i += BATCH) {
      await db.insert(edgesTable).values(
        uniqueEdges.slice(i, i + BATCH).map((e) => ({
          source: e.source,
          target: e.target,
          type: e.type,
          protocol: e.protocol,
        }))
      );
    }

    if (pgVectorReady) {
      try {
        await db.execute(sql`DELETE FROM cc_embeddings;`);
        for (const c of uniqueComponents) {
          const doc = `${c.name} ${c.name} ${c.type} ${c.file} ${c.summary ?? ""}`;
          const vecLiteral = `[${computeDenseVector(doc).join(",")}]`;
          await db.execute(
            sql`INSERT INTO cc_embeddings (component_name, embedding) VALUES (${c.name}, ${vecLiteral}::vector) ON CONFLICT (component_name) DO UPDATE SET embedding = EXCLUDED.embedding, updated_at = now();`
          );
        }
      } catch {
        pgVectorReady = false;
      }
    }

    await db.insert(scanRuns).values({
      componentCount: uniqueComponents.length,
      edgeCount: uniqueEdges.length,
      durationMs,
      changedFiles,
    });
  } catch {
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
    apiCalls?: { method: string; url: string; function?: string; line?: number; payloadKeys?: string[] }[];
    injects?: string[];
    imports?: string[];
    stateUsage?: string[];
    tableName?: string;
    children?: string[];
    references?: string[];
    fields?: string[];
    payloadKeys?: string[];
    syntaxDiagnostics?: SyntaxDiagnostic[];
    logicWarnings?: { line: number; rule: string; message: string }[];
    securityAnnotations?: string[];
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
      diagnosticCount:
        (c.payload.syntaxDiagnostics?.length ?? 0) + (c.payload.logicWarnings?.length ?? 0),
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
/* Weighted Blast Radius & What-If Simulator (Reverse BFS)             */
/* ------------------------------------------------------------------ */

const EDGE_RISK_WEIGHT: Record<string, number> = {
  CALLS_REMOTE: 1.0,
  PERSISTS_TO: 0.95,
  INJECTS: 0.85,
  MAPS_TO: 0.85,
  CALLS_API: 0.75,
  WRITES_STATE: 0.7,
  RENDERS: 0.6,
  BELONGS_TO: 0.6,
  READS_STATE: 0.5,
  USES: 0.4,
};

export function computeBlastRadiusFromGraph(
  comps: StoredComponent[],
  eds: StoredEdge[],
  componentName: string,
  maxDepth = 3,
  action: "modify" | "rename_endpoint" | "remove" = "modify"
): BlastRadiusResult {
  const compMap = new Map(comps.map((c) => [c.name, c]));
  const inbound = new Map<string, StoredEdge[]>();
  for (const e of eds) {
    if (!inbound.has(e.target)) inbound.set(e.target, []);
    inbound.get(e.target)!.push(e);
  }

  const visited = new Map<string, { depth: number; weight: number; edgeType: string }>();
  const queue: string[] = [componentName];
  visited.set(componentName, { depth: 0, weight: 1, edgeType: "ROOT" });

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const info = visited.get(cur)!;
    if (info.depth >= maxDepth) continue;
    for (const edge of inbound.get(cur) ?? []) {
      const edgeWeight = EDGE_RISK_WEIGHT[edge.type] ?? 0.5;
      const decayedWeight = Math.round(edgeWeight * Math.pow(0.72, info.depth) * 100) / 100;
      const prev = visited.get(edge.source);
      if (!prev) {
        visited.set(edge.source, {
          depth: info.depth + 1,
          weight: decayedWeight,
          edgeType: edge.type,
        });
        queue.push(edge.source);
      } else if (decayedWeight > prev.weight) {
        prev.weight = decayedWeight;
      }
    }
  }
  visited.delete(componentName);

  const result: BlastRadiusResult = { high: [], medium: [], low: [] };
  const weightedItems: BlastImpactItem[] = [];
  let weightedSum = 0;

  for (const [name, info] of visited) {
    if (info.depth === 1) result.high.push(name);
    else if (info.depth === 2) result.medium.push(name);
    else result.low.push(name);

    weightedSum += info.weight;
    weightedItems.push({
      name,
      depth: info.depth,
      weight: info.weight,
      edgeType: info.edgeType,
      file: compMap.get(name)?.file,
    });
  }

  result.high.sort();
  result.medium.sort();
  result.low.sort();
  weightedItems.sort((a, b) => b.weight - a.weight || a.depth - b.depth);

  const actionMultiplier = action === "remove" ? 1.35 : action === "rename_endpoint" ? 1.2 : 1.0;
  const rawScore = Math.min(100, Math.round(weightedSum * 11 * actionMultiplier));
  const riskLevel: BlastRadiusResult["riskLevel"] =
    rawScore >= 75 ? "CRITICAL" : rawScore >= 45 ? "HIGH" : rawScore >= 20 ? "MEDIUM" : "LOW";

  const focal = compMap.get(componentName);
  const brokenEndpoints: string[] = [];
  for (const e of eds) {
    if (e.target === componentName && e.type === "CALLS_REMOTE") {
      brokenEndpoints.push(`${e.source.replace(/@(frontend|backend)$/, "")} → ${e.protocol}`);
    }
  }
  for (const ep of focal?.payload.endpoints ?? []) {
    if (action !== "modify") {
      const label = `${ep.method} ${ep.path}`;
      if (!brokenEndpoints.some((b) => b.includes(label))) brokenEndpoints.push(label);
    }
  }

  const checklist: string[] = [];
  if (result.high.length > 0) {
    checklist.push(
      `Verify direct callers (${result.high.map((n) => n.replace(/@(frontend|backend)$/, "")).slice(0, 5).join(", ")})`
    );
  }
  if (brokenEndpoints.length > 0) {
    checklist.push(`Re-test ${brokenEndpoints.length} HTTP contract(s) bridging frontend and backend`);
  }
  if (result.medium.length > 0) {
    checklist.push(`Smoke-test ${result.medium.length} second-order UI pages/services`);
  }
  if (checklist.length === 0) {
    checklist.push("No upstream dependents affected — local unit verification is sufficient.");
  }

  return {
    ...result,
    riskScore: rawScore,
    riskLevel,
    weightedItems: weightedItems.slice(0, 20),
    simulation: {
      action,
      brokenEndpoints,
      checklist,
    },
  };
}

export async function getBlastRadius(
  componentName: string,
  maxDepth = 3,
  action: "modify" | "rename_endpoint" | "remove" = "modify"
): Promise<BlastRadiusResult> {
  const [comps, eds] = await Promise.all([loadComponents(), loadEdges()]);
  return computeBlastRadiusFromGraph(comps, eds, componentName, maxDepth, action);
}

/* ------------------------------------------------------------------ */
/* Subgraph extraction                                                 */
/* ------------------------------------------------------------------ */

export async function getSubgraph(names: string[]): Promise<{ nodes: GraphNode[]; edges: GraphEdge[] }> {
  const [comps, eds] = await Promise.all([loadComponents(), loadEdges()]);
  const wanted = new Set(names);
  for (const e of eds) {
    if (wanted.has(e.source)) wanted.add(e.target);
    if (wanted.has(e.target)) wanted.add(e.source);
  }
  const sub = comps.filter((c) => wanted.has(c.name));
  const subEdges = eds.filter((e) => wanted.has(e.source) && wanted.has(e.target));
  return { nodes: toGraphNodes(sub), edges: toGraphEdges(subEdges) };
}

/* ------------------------------------------------------------------ */
/* Architecture drift, syntax & contract diagnostics                   */
/* ------------------------------------------------------------------ */

export async function getDriftViolations(): Promise<DriftViolation[]> {
  const [comps, eds] = await Promise.all([loadComponents(), loadEdges()]);
  return evaluateDiagnostics(comps, eds);
}
