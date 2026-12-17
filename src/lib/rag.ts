import type { RagContext, SemanticHit } from "@/types";
import { loadComponents, loadEdges } from "./store";
import { getVectorStore, tokenize } from "./vector";

/**
 * GraphRAG — dual retrieval: hybrid semantic (TF-IDF + 128-d dense vector
 * search over component summaries) fused with 2-hop structural traversal
 * over the architecture graph.
 */

export type RetrievalMode =
  | "sparseOnly"
  | "denseOnly"
  | "vectorOnly"
  | "graphOnly"
  | "sparseGraph"
  | "denseGraph"
  | "graphRag";

export interface RetrievalOptions {
  hops?: number;
  sparseWeight?: number;
  denseWeight?: number;
}

export async function retrieveWithMode(
  question: string,
  mode: RetrievalMode = "graphRag",
  topK = 8,
  options: RetrievalOptions = {}
): Promise<RagContext> {
  const vectorStore = getVectorStore();
  if (vectorStore.size === 0) {
    await vectorStore.buildFromStore();
  }

  const [components, edges] = await Promise.all([loadComponents(), loadEdges()]);
  const adjacency = new Map<string, Set<string>>();
  const addLink = (a: string, b: string) => {
    if (!adjacency.has(a)) adjacency.set(a, new Set());
    adjacency.get(a)!.add(b);
  };
  for (const e of edges) {
    addLink(e.source, e.target);
    addLink(e.target, e.source);
  }

  let semanticChunks: SemanticHit[] = [];
  const seedNames = new Set<string>();

  if (mode === "graphOnly") {
    // graphOnly: literal keyword-to-component match without vector similarity ranking
    const tokens = new Set(tokenize(question));
    const literalHits = components.filter((c) => {
      const nameToks = tokenize(c.name);
      return nameToks.some((t) => tokens.has(t));
    });
    for (const c of literalHits.slice(0, topK)) {
      seedNames.add(c.name);
      semanticChunks.push({
        name: c.name,
        file: c.file,
        repo: c.repo,
        type: c.type,
        startLine: c.startLine,
        endLine: c.endLine,
        summary: c.summary,
        score: 0.35,
      });
    }
  } else {
    const weights =
      mode === "sparseOnly" || mode === "sparseGraph"
        ? { sparseWeight: 1, denseWeight: 0 }
        : mode === "denseOnly" || mode === "denseGraph"
          ? { sparseWeight: 0, denseWeight: 1 }
          : {
              sparseWeight: options.sparseWeight ?? 0.65,
              denseWeight: options.denseWeight ?? 0.35,
            };
    semanticChunks = vectorStore.search(question, topK, weights);
    for (const c of semanticChunks) seedNames.add(c.name);
  }

  const useGraph =
    mode === "graphOnly" ||
    mode === "sparseGraph" ||
    mode === "denseGraph" ||
    mode === "graphRag";
  const maxHops = options.hops ?? 2;

  const neighborhood = new Set<string>(seedNames);
  if (useGraph) {
    let frontier = [...seedNames];
    for (let hop = 0; hop < maxHops; hop++) {
      const next: string[] = [];
      for (const name of frontier) {
        for (const nb of adjacency.get(name) ?? []) {
          if (!neighborhood.has(nb)) {
            neighborhood.add(nb);
            next.push(nb);
          }
        }
      }
      frontier = next;
    }
  }

  const graphNodes = components
    .filter((c) => neighborhood.has(c.name))
    .map((c) => ({
      name: c.name,
      type: c.type,
      file: c.file,
      startLine: c.startLine,
      endLine: c.endLine,
      summary: c.summary,
    }));

  const graphEdges = edges
    .filter((e) => neighborhood.has(e.source) && neighborhood.has(e.target))
    .map((e) => ({ source: e.source, target: e.target, type: e.type, protocol: e.protocol }));

  let connected = 0;
  for (const name of seedNames) {
    if (graphEdges.some((e) => e.source === name || e.target === name)) connected++;
  }
  const agreementScore =
    semanticChunks.length === 0 ? 0 : connected / semanticChunks.length;

  return { semanticChunks, graphNodes, graphEdges, agreementScore };
}

export async function retrieve(question: string, topK = 8): Promise<RagContext> {
  return retrieveWithMode(question, "graphRag", topK);
}

/* ------------------------------------------------------------------ */
/* Confidence scoring (3-signal weighted blend)                        */
/* ------------------------------------------------------------------ */

export function scoreConfidence(
  semanticChunks: SemanticHit[],
  graphNodeCount: number,
  agreement: number
): { score: number; label: "HIGH" | "MEDIUM" | "LOW" } {
  const similarities = semanticChunks.slice(0, 5).map((c) => c.score);
  const avgSimilarity =
    similarities.length === 0
      ? 0
      : similarities.reduce((a, b) => a + b, 0) / similarities.length;
  const graphStrength = Math.min(graphNodeCount / 10, 1);
  const normalized = Math.min(Math.sqrt(Math.max(avgSimilarity, 0)), 1);
  const confidence = 0.4 * normalized + 0.3 * graphStrength + 0.3 * agreement;
  const rounded = Math.round(confidence * 100) / 100;
  if (confidence >= 0.7) return { score: rounded, label: "HIGH" };
  if (confidence >= 0.4) return { score: rounded, label: "MEDIUM" };
  return { score: rounded, label: "LOW" };
}
