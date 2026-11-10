import type { RagContext, SemanticHit } from "@/types";
import { loadComponents, loadEdges } from "./store";
import { getVectorStore } from "./vector";

/**
 * GraphRAG — dual retrieval: semantic (TF-IDF vector search over component
 * summaries) fused with structural traversal of the architecture graph
 * (2-hop neighborhood expansion over Neo4j-style edges persisted in PG).
 */

export async function retrieve(question: string, topK = 8): Promise<RagContext> {
  const vectorStore = getVectorStore();
  if (vectorStore.size === 0) {
    await vectorStore.buildFromStore();
  }

  // Step 1: semantic retrieval
  const semanticChunks: SemanticHit[] = vectorStore.search(question, topK);
  const semanticNames = new Set(semanticChunks.map((c) => c.name));

  // Step 2: structural expansion — 2-hop neighborhood over the graph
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

  const neighborhood = new Set<string>(semanticNames);
  let frontier = [...semanticNames];
  for (let hop = 0; hop < 2; hop++) {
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

  // Step 3: agreement — fraction of semantic hits that are structurally
  // connected to at least one other candidate inside the neighborhood.
  let connected = 0;
  for (const name of semanticNames) {
    const linked = graphEdges.some((e) => e.source === name || e.target === name);
    if (linked) connected++;
  }
  const agreementScore =
    semanticChunks.length === 0 ? 0 : connected / semanticChunks.length;

  return { semanticChunks, graphNodes, graphEdges, agreementScore };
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
  // normalize the raw cosine average into the same 0..1 band as the
  // original 3-signal scoring (similarities on short code docs are
  // compressed); use sqrt expansion rather than inventing new signals
  const normalized = Math.min(Math.sqrt(Math.max(avgSimilarity, 0)), 1);
  const confidence = 0.4 * normalized + 0.3 * graphStrength + 0.3 * agreement;
  const rounded = Math.round(confidence * 100) / 100;
  if (confidence >= 0.7) return { score: rounded, label: "HIGH" };
  if (confidence >= 0.4) return { score: rounded, label: "MEDIUM" };
  return { score: rounded, label: "LOW" };
}
