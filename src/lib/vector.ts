import type { Component, SemanticHit } from "@/types";
import { loadComponents, type StoredComponent } from "./store";

/**
 * VectorStore — embeds component summaries into a sparse TF-IDF vector
 * space and serves cosine-similarity semantic search. The index is kept
 * in-process and rebuilt on every scan (or lazily from Postgres on cold
 * start), which keeps retrieval deterministic and dependency-free.
 */

/* ---------------------------- summaries ---------------------------- */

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
      return `Spring Boot REST controller ${c.name} in ${c.file} exposing endpoints: ${eps}${injects ? `, injecting ${injects}` : ""}`;
    case "SERVICE":
      return `Spring Boot service ${c.name} in ${c.file} that injects ${injects || "no collaborators"} and implements business logic`;
    case "REPOSITORY":
      return `Spring Data repository ${c.name} in ${c.file} mapping to entity ${c.name.replace(/Repository$|Mapper$/, "")}`;
    case "ENTITY":
      return `JPA entity ${c.name} in ${c.file} mapped to table ${c.tableName ?? c.name}`;
    case "DTO":
      return `Data transfer object ${c.name} in ${c.file} carrying API request/response payloads`;
    case "CONFIG":
      return `Spring configuration class ${c.name} in ${c.file}`;
    case "DATABASE":
      return c.summary ?? `Database ${c.name} persisting tables for the backend`;
    default:
      return `${c.type} module ${c.name} in ${c.file}`;
  }
}

/* --------------------------- tokenization -------------------------- */

const STOP = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "for", "on", "with",
  "is", "are", "that", "this", "it", "via", "through", "how", "does",
  "what", "which", "all", "if", "work", "show", "me", "from", "by",
]);

export function tokenize(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2") // camelCase split
    .split(/[^\w]+/)
    .map((t) => t.toLowerCase())
    .filter((t) => t.length > 1 && !STOP.has(t) && !/^\d+$/.test(t));
}

function docText(hit: { name: string; type: string; file: string; summary: string }): string {
  return `${hit.name} ${hit.name} ${hit.type} ${hit.file} ${hit.summary}`;
}

/* ----------------------------- index ------------------------------- */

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

  /** Embed freshly scanned components. */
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

  /** Rebuild from rows loaded out of Postgres (cold start). */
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

  private rebuild(docs: { name: string; file: string; repo: string; type: string; startLine: number; endLine: number; summary: string }[]): void {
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
      return { ...d, vector, norm: Math.sqrt(normSq) || 1 };
    });
    this.builtAt = new Date();
  }

  search(query: string, topK = 8): SemanticHit[] {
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

    const hits: SemanticHit[] = [];
    for (const doc of this.docs) {
      let dot = 0;
      for (const [term, qWeight] of qVec) {
        const dWeight = doc.vector.get(term);
        if (dWeight !== undefined) dot += qWeight * dWeight;
      }
      const score = dot / (qNorm * doc.norm);
      if (score > 0) {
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

/* ------------------------- process singleton ------------------------ */

const globalForVector = globalThis as typeof globalThis & { __ccaiVectorStore?: VectorStore };

export function getVectorStore(): VectorStore {
  if (!globalForVector.__ccaiVectorStore) {
    globalForVector.__ccaiVectorStore = new VectorStore();
  }
  return globalForVector.__ccaiVectorStore;
}
