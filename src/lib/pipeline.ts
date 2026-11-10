import fs from "fs";
import path from "path";
import manifest, { resolveRepoPath } from "./manifest";
import { scanAll } from "./scanner";
import { contractMatcher } from "./matcher";
import { ensureSchema, getCounts, getLastSync, persistGraph } from "./store";
import { generateSummary, getVectorStore } from "./vector";

/**
 * Pipeline — orchestrates the digital-twin sync loop:
 *
 *   scan (tree-sitter-style parsing)
 *     → contract matching (edge discovery)
 *       → graph persistence (Postgres)
 *         → embedding (TF-IDF vector index)
 *           → file watcher (debounced re-scan on change)
 */

interface PipelineState {
  ready: boolean;
  scanning: boolean;
  lastSync: string | null;
  watcherActive: boolean;
  lastError: string | null;
}

const state: PipelineState = {
  ready: false,
  scanning: false,
  lastSync: null,
  watcherActive: false,
  lastError: null,
};

export function getPipelineState(): PipelineState {
  return { ...state };
}

/* ---------------------------- scanning ------------------------------ */

export async function runScan(changedFiles: string[] = []): Promise<{ components: number; edges: number; durationMs: number }> {
  if (state.scanning) {
    return { components: 0, edges: 0, durationMs: 0 };
  }
  state.scanning = true;
  state.lastError = null;
  const started = Date.now();
  try {
    const components = scanAll();
    for (const c of components) c.summary = generateSummary(c);

    const edgeDefs = contractMatcher.discover(components);
    const durationMs = Date.now() - started;

    await persistGraph(components, edgeDefs, durationMs, changedFiles);
    getVectorStore().buildFromComponents(components);

    state.lastSync = new Date().toISOString();
    state.ready = true;
    startWatcher();
    refreshSnapshot();
    return { components: components.length, edges: edgeDefs.length, durationMs };
  } catch (err) {
    state.lastError = err instanceof Error ? err.message : String(err);
    throw err;
  } finally {
    state.scanning = false;
  }
}

/* ------------------------- watcher (polling) ------------------------ */

let snapshot = new Map<string, number>();
let watcherTimer: ReturnType<typeof setInterval> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let pendingChanges = new Set<string>();

function repoFiles(): string[] {
  const out: string[] = [];
  for (const repo of manifest.repositories) {
    const root = resolveRepoPath(repo);
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (manifest.excludePatterns.includes(e.name)) continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else if (/\.(js|jsx|ts|tsx|java)$/.test(e.name)) out.push(full);
      }
    };
    walk(root);
  }
  return out;
}

function refreshSnapshot(): void {
  snapshot = new Map();
  for (const f of repoFiles()) {
    try {
      snapshot.set(f, fs.statSync(f).mtimeMs);
    } catch {
      /* file disappeared mid-scan */
    }
  }
}

function pollChanges(): void {
  const current = new Map<string, number>();
  for (const f of repoFiles()) {
    try {
      current.set(f, fs.statSync(f).mtimeMs);
    } catch {
      /* ignore */
    }
  }
  const changed: string[] = [];
  for (const [f, mtime] of current) {
    if (snapshot.get(f) !== mtime) changed.push(f);
  }
  for (const f of snapshot.keys()) {
    if (!current.has(f)) changed.push(f);
  }
  snapshot = current;

  if (changed.length === 0) return;
  for (const f of changed) pendingChanges.add(f);

  // 1-second debounce — batched changeset emission
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    if (pendingChanges.size === 0 || state.scanning) return;
    const batch = [...pendingChanges].map((f) =>
      path.relative(process.cwd(), f).replace(/\\/g, "/")
    );
    pendingChanges = new Set();
    void runScan(batch).catch(() => undefined);
  }, 1000);
}

export function startWatcher(): void {
  if (watcherTimer) {
    state.watcherActive = true;
    return;
  }
  refreshSnapshot();
  watcherTimer = setInterval(pollChanges, 1500);
  state.watcherActive = true;
}

export function stopWatcher(): void {
  if (watcherTimer) clearInterval(watcherTimer);
  watcherTimer = null;
  state.watcherActive = false;
}

/* --------------------------- readiness ------------------------------ */

let initPromise: Promise<void> | null = null;

export async function ensureReady(): Promise<void> {
  if (state.ready) return;
  if (!initPromise) {
    initPromise = (async () => {
      await ensureSchema();
      const counts = await getCounts();
      if (counts.components === 0) {
        await runScan();
      } else {
        const vectorStore = getVectorStore();
        if (vectorStore.size === 0) await vectorStore.buildFromStore();
        state.lastSync = await getLastSync();
        state.ready = true;
        startWatcher();
      }
    })().catch((err) => {
      initPromise = null;
      state.lastError = err instanceof Error ? err.message : String(err);
      throw err;
    });
  }
  return initPromise;
}

export function repoCount(): number {
  return manifest.repositories.length;
}
