import type { Component, SemanticHit } from "@/types";
import { loadComponents, type StoredComponent } from "./store";

/**
 * Hybrid VectorStore — combines sparse TF-IDF cosine retrieval with a
 * deterministic 128-dimensional dense semantic projection (character 3-grams
 * + camelCase tokens). When PostgreSQL + pgvector is enabled, dense vectors
 * are also persisted to `cc_embeddings` and queried natively.
 */

export const DENSE_DIM = 128;

export function generateSummary(c: Component): string {
  const calls = (c.apiCalls ?? []).map((a) => `${a.method} ${a.url}`).join(", ");
  const eps = (c.endpoints ?? []).map((e) => `${e.method} ${e.path}`).join(", ");
  const children = (c.children ?? []).join(", ");
  const injects = (c.injects ?? []).join(", ");
  const slice = (c.stateUsage ?? [])
    .filter((u) => u.startsWith("state."))
    .map((u) => u.slice(6))
    .join(", ");

  switch (c.type) {
    case "PAGE":
      return `React page component ${c.name} in ${c.file} that renders ${children || "page sections"}${slice ? `, reads redux state ${slice}` : ""} and delegates API calls through the agent service`;
    case "COMPONENT":
      return `React component ${c.name} in ${c.file}${children ? ` rendering ${children}` : ""}${calls ? ` making direct HTTP calls ${calls}` : ""}${slice ? ` reading redux state ${slice}` : ""}`;
    case "ROUTE":
      return `React router module ${c.name} in ${c.file} wiring routes to pages ${(c.imports ?? []).join(", ")} and reading global app state`;
    case "API_SERVICE":
      return `API service module ${c.name} in ${c.file} that makes HTTP calls: ${calls}`;
    case "STORE":
      return `Redux state module ${c.name} in ${c.file} managing slices ${(c.imports ?? []).join(", ") || c.name}`;
    case "CONTROLLER":
      return `REST controller ${c.name} in ${c.file} exposing endpoints: ${eps}${injects ? `, injecting ${injects}` : ""}`;
    case "SERVICE":
      return `Backend service ${c.name} in ${c.file} that injects ${injects || "no collaborators"} and implements business logic`;
    case "REPOSITORY":
      return `Data repository ${c.name} in ${c.file} mapping to entity ${c.name.replace(/Repository$|Mapper$/, "")}`;
    case "ENTITY":
      return `Persistence entity ${c.name} in ${c.file} mapped to table ${c.tableName ?? c.name}`;
    case "DTO":
      return `Data transfer object ${c.name} in ${c.file} carrying API request/response payloads`;
    case "CONFIG":
      return `Configuration class ${c.name} in ${c.file}`;
    case "DATABASE":
      return c.summary ?? `Database ${c.name} persisting tables for the backend`;
    default:
      return `${c.type} module ${c.name} in ${c.file}`;
  }
}

const STOP = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "for", "on", "with",
  "is", "are", "that", "this", "it", "via", "through", "how", "does",
  "what", "which", "all", "if", "work", "show", "me", "from", "by",
]);

export function tokenize(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^\w]+/)
    .map((t) => t.toLowerCase())
    .filter((t) => t.length > 1 && !STOP.has(t) && !/^\d+$/.test(t));
}

function fnvHash(str: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * Project text into a unit-normalized 128-d dense vector using signed feature
 * hashing over tokens and character 3-grams (captures morphological overlap
 * like `authorize`/`auth` and `article`/`articles` alongside TF-IDF).
 */
export function computeDenseVector(text: string): number[] {
  const vec = new Float64Array(DENSE_DIM);
  const tokens = tokenize(text);

  for (const tok of tokens) {
    const idx = fnvHash(tok, 2166136261) % DENSE_DIM;
    const sign = (fnvHash(tok, 3735928559) & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 2.0;

    if (tok.length >= 3) {
      for (let i = 0; i <= tok.length - 3; i++) {
        const gram = tok.slice(i, i + 3);
        const gIdx = fnvHash(gram, 2654435761) % DENSE_DIM;
        const gSign = (fnvHash(gram, 1597334677) & 1) === 0 ? 1 : -1;
        vec[gIdx] += gSign * 0.45;
      }
    }
  }

  let normSq = 0;
  for (let i = 0; i < DENSE_DIM; i++) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq) || 1;
  const out = new Array<number>(DENSE_DIM);
  for (let i = 0; i < DENSE_DIM; i++) {
    out[i] = Math.round((vec[i] / norm) * 100000) / 100000;
  }
  return out;
}

export function cosineDense(a: number[], b: number[]): number {
  let dot = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return Math.max(0, dot);
}

function docText(hit: { name: string; type: string; file: string; summary: string }): string {
  return `${hit.name} ${hit.name} ${hit.type} ${hit.file} ${hit.summary}`;
}

interface IndexedDoc {
  name: string;
  file: string;
  repo: string;
  type: string;
  startLine: number;
  endLine: number;
  summary: string;
  vector: Map<string, number>;
  norm: number;
  dense: number[];
}

export class VectorStore {
  private docs: IndexedDoc[] = [];
  private idf = new Map<string, number>();
  private builtAt: Date | null = null;

  get size(): number {
    return this.docs.length;
  }

  get lastBuilt(): Date | null {
    return this.builtAt;
  }

  getDenseEntries(): { name: string; vector: number[] }[] {
    return this.docs.map((d) => ({ name: d.name, vector: d.dense }));
  }

  buildFromComponents(components: Component[]): void {
    const docs = components.map((c) => ({
      name: c.name,
      type: c.type,
      file: c.file,
      repo: c.repo,
      startLine: c.startLine,
      endLine: c.endLine,
      summary: c.summary ?? generateSummary(c),
    }));
    this.rebuild(docs);
  }

  async buildFromStore(): Promise<void> {
    const stored: StoredComponent[] = await loadComponents();
    this.rebuild(
      stored.map((c) => ({
        name: c.name,
        type: c.type,
        file: c.file,
        repo: c.repo,
        startLine: c.startLine,
        endLine: c.endLine,
        summary: c.summary,
      }))
    );
  }

  private rebuild(
    docs: {
      name: string;
      file: string;
      repo: string;
      type: string;
      startLine: number;
      endLine: number;
      summary: string;
    }[]
  ): void {
    const tfMaps = docs.map((d) => {
      const tokens = tokenize(docText(d));
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      return tf;
    });

    const df = new Map<string, number>();
    for (const tf of tfMaps) {
      for (const term of tf.keys()) df.set(term, (df.get(term) ?? 0) + 1);
    }

    const n = Math.max(docs.length, 1);
    this.idf = new Map([...df.entries()].map(([term, k]) => [term, Math.log(1 + n / k)]));

    this.docs = docs.map((d, i) => {
      const tf = tfMaps[i];
      const vector = new Map<string, number>();
      let normSq = 0;
      for (const [term, freq] of tf) {
        const weight = (1 + Math.log(freq)) * (this.idf.get(term) ?? 0);
        vector.set(term, weight);
        normSq += weight * weight;
      }
      const dense = computeDenseVector(docText(d));
      return { ...d, vector, norm: Math.sqrt(normSq) || 1, dense };
    });
    this.builtAt = new Date();
  }

  search(
    query: string,
    topK = 8,
    weights: { sparseWeight?: number; denseWeight?: number } = {}
  ): SemanticHit[] {
    const wSparse = weights.sparseWeight ?? 0.65;
    const wDense = weights.denseWeight ?? 0.35;
    const qTokens = tokenize(query);
    const qVec = new Map<string, number>();
    for (const t of qTokens) {
      const idf = this.idf.get(t) ?? 0;
      if (idf === 0) continue;
      qVec.set(t, (qVec.get(t) ?? 0) + idf);
    }
    let qNormSq = 0;
    for (const w of qVec.values()) qNormSq += w * w;
    const qNorm = Math.sqrt(qNormSq) || 1;
    const qDense = computeDenseVector(query);

    const hits: SemanticHit[] = [];
    for (const doc of this.docs) {
      let dot = 0;
      for (const [term, qWeight] of qVec) {
        const dWeight = doc.vector.get(term);
        if (dWeight !== undefined) dot += qWeight * dWeight;
      }
      const tfidfScore = dot / (qNorm * doc.norm);
      const denseScore = cosineDense(qDense, doc.dense);
      let score = 0;
      if (wDense === 0) {
        score = tfidfScore;
      } else if (wSparse === 0) {
        score = denseScore;
      } else {
        score =
          tfidfScore > 0
            ? wSparse * tfidfScore + wDense * denseScore
            : denseScore > 0.3
              ? denseScore * wDense
              : 0;
      }

      if (score > 0.04) {
        hits.push({
          name: doc.name,
          file: doc.file,
          repo: doc.repo,
          type: doc.type,
          startLine: doc.startLine,
          endLine: doc.endLine,
          summary: doc.summary,
          score: Math.round(score * 1000) / 1000,
        });
      }
    }
    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, topK);
  }
}

const globalForVector = globalThis as typeof globalThis & { __ccaiVectorStore?: VectorStore };

export function getVectorStore(): VectorStore {
  if (!globalForVector.__ccaiVectorStore) {
    globalForVector.__ccaiVectorStore = new VectorStore();
  }
  return globalForVector.__ccaiVectorStore;
}
