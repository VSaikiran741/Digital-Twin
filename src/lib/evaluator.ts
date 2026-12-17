import fs from "fs";
import path from "path";
import type { EvaluationReport, StrategyBenchmark } from "@/types";
import { retrieve, retrieveWithMode, scoreConfidence, type RetrievalMode, type RetrievalOptions } from "./rag";
import { synthesizeAnswer } from "./synthesizer";
import { loadComponents } from "./store";

/**
 * Evaluator — runs the golden dataset end-to-end through the production
 * retrieve → synthesize → score pipeline AND runs a controlled 7-way retrieval
 * ablation + weight/hop sensitivity sweep with Precision, Recall, F1,
 * citation validity, and 95% bootstrap confidence intervals.
 */

export interface GoldenEntry {
  id: string;
  split: "dev" | "heldout";
  difficulty?: string;
  question: string;
  expected_components: string[];
}

const CITATION_RE = /\[([^\][\n]+?):(\d+)\]/g;
const round2 = (v: number) => Math.round(v * 100) / 100;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** Deterministic paired/percentile bootstrap 95% confidence interval (B=1000, LCG PRNG). */
export function bootstrapCI95(values: number[], B = 1000): [number, number] {
  if (values.length === 0) return [0, 0];
  if (values.length === 1) return [round3(values[0]), round3(values[0])];
  let seed = 42;
  const nextRand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const means: number[] = [];
  const n = values.length;
  for (let b = 0; b < B; b++) {
    let s = 0;
    for (let i = 0; i < n; i++) {
      s += values[Math.floor(nextRand() * n)];
    }
    means.push(s / n);
  }
  means.sort((a, b) => a - b);
  return [round3(means[Math.floor(0.025 * B)]), round3(means[Math.floor(0.975 * B)])];
}

export function computeSetMetrics(expected: string[], predicted: string[]) {
  const clean = (n: string) => n.replace(/@(frontend|backend)$/, "").toLowerCase();
  const expSet = new Set(expected.map(clean));
  const predSet = new Set(predicted.map(clean));
  let tp = 0;
  for (const e of expSet) {
    if (predSet.has(e)) tp++;
  }
  const precision = predSet.size === 0 ? 0 : tp / predSet.size;
  const recall = expSet.size === 0 ? 0 : tp / expSet.size;
  const f1 = f1Score(precision, recall);
  return { precision, recall, f1, tp };
}

function f1Score(precision: number, recall: number): number {
  if (precision + recall === 0) return 0;
  return (2 * precision * recall) / (precision + recall);
}

export async function runStrategyAblation(
  entries: GoldenEntry[],
  mode: RetrievalMode,
  label: string,
  options: RetrievalOptions = {},
  topK = 8
): Promise<StrategyBenchmark> {
  const recalls: number[] = [];
  const precisions: number[] = [];
  const f1s: number[] = [];
  const seedPrecisions: number[] = [];
  const confidences: number[] = [];
  const latencies: number[] = [];

  for (const entry of entries) {
    const t0 = performance.now();
    const ctx = await retrieveWithMode(entry.question, mode, topK, options);
    latencies.push(performance.now() - t0);

    const expectedSet = new Set(entry.expected_components.map((x) => x.toLowerCase()));
    const retrievedNames = Array.from(
      new Set([
        ...ctx.graphNodes.map((n) => n.name.replace(/@(frontend|backend)$/, "").toLowerCase()),
        ...ctx.semanticChunks.map((c) => c.name.replace(/@(frontend|backend)$/, "").toLowerCase()),
      ])
    );
    const seedNames = Array.from(
      new Set(ctx.semanticChunks.map((c) => c.name.replace(/@(frontend|backend)$/, "").toLowerCase()))
    );

    const tp = retrievedNames.filter((n) => expectedSet.has(n)).length;
    const seedTp = seedNames.filter((n) => expectedSet.has(n)).length;
    const recall = expectedSet.size === 0 ? 0 : tp / expectedSet.size;
    const precision = retrievedNames.length === 0 ? 0 : tp / retrievedNames.length;
    const seedPrec = seedNames.length === 0 ? 0 : seedTp / seedNames.length;

    const conf = scoreConfidence(ctx.semanticChunks, ctx.graphNodes.length, ctx.agreementScore);

    recalls.push(recall);
    precisions.push(precision);
    f1s.push(f1Score(precision, recall));
    seedPrecisions.push(seedPrec);
    confidences.push(conf.score);
  }

  return {
    name: label,
    avg_recall: round2(mean(recalls)),
    avg_precision: round2(mean(precisions)),
    avg_f1: round2(mean(f1s)),
    seed_precision: round2(mean(seedPrecisions)),
    avg_confidence: round2(mean(confidences)),
    avg_latency_ms: round2(mean(latencies)),
    recall_ci95: bootstrapCI95(recalls),
    f1_ci95: bootstrapCI95(f1s),
    count: entries.length,
  };
}

export async function runSensitivitySweep(entries: GoldenEntry[]): Promise<{
  weights: { sparseWeight: number; denseWeight: number; recall: number; precision: number; f1: number; seedPrecision: number }[];
  hops: { hops: number; recall: number; precision: number; f1: number; avgLatencyMs: number }[];
}> {
  const weightGrid: [number, number][] = [
    [1.0, 0.0],
    [0.8, 0.2],
    [0.65, 0.35],
    [0.5, 0.5],
    [0.35, 0.65],
    [0.0, 1.0],
  ];

  const weights = [];
  for (const [sparseWeight, denseWeight] of weightGrid) {
    const res = await runStrategyAblation(
      entries,
      "graphRag",
      `w=(${sparseWeight},${denseWeight})`,
      { sparseWeight, denseWeight, hops: 2 }
    );
    weights.push({
      sparseWeight,
      denseWeight,
      recall: res.avg_recall,
      precision: res.avg_precision ?? 0,
      f1: res.avg_f1 ?? 0,
      seedPrecision: res.seed_precision ?? 0,
    });
  }

  const hops = [];
  for (const h of [1, 2, 3]) {
    const res = await runStrategyAblation(entries, "graphRag", `hops=${h}`, { hops: h });
    hops.push({
      hops: h,
      recall: res.avg_recall,
      precision: res.avg_precision ?? 0,
      f1: res.avg_f1 ?? 0,
      avgLatencyMs: res.avg_latency_ms,
    });
  }

  return { weights, hops };
}

export function loadGoldenDataset(): GoldenEntry[] {
  const goldenPath = path.join(process.cwd(), "golden_dataset.json");
  return JSON.parse(fs.readFileSync(goldenPath, "utf8")) as GoldenEntry[];
}

export async function evaluate(): Promise<EvaluationReport> {
  const entries = loadGoldenDataset();
  const components = await loadComponents();
  const fileSet = new Map(components.map((c) => [c.file.replace(/\\/g, "/"), c]));

  const details: EvaluationReport["details"] = [];

  for (const entry of entries) {
    const t0 = performance.now();
    const ctx = await retrieve(entry.question);
    const { answer, mentioned } = await synthesizeAnswer(entry.question, ctx, { allowLlm: false });
    const latencyMs = round2(performance.now() - t0);
    const confidence = scoreConfidence(ctx.semanticChunks, ctx.graphNodes.length, ctx.agreementScore);

    const answerLower = answer.toLowerCase();
    const found = entry.expected_components.filter((n) => answerLower.includes(n.toLowerCase()));
    const missed = entry.expected_components.filter((n) => !answerLower.includes(n.toLowerCase()));
    const recall = entry.expected_components.length === 0 ? 0 : found.length / entry.expected_components.length;

    const mentionedClean = Array.from(
      new Set(mentioned.map((m) => m.replace(/@(frontend|backend)$/, "").toLowerCase()))
    );
    const expectedSet = new Set(entry.expected_components.map((x) => x.toLowerCase()));
    const tp = mentionedClean.filter((m) => expectedSet.has(m)).length;
    const precision = mentionedClean.length === 0 ? recall : tp / mentionedClean.length;
    const f1 = f1Score(precision, recall);

    const citMatches = [...answer.matchAll(CITATION_RE)];
    let validCits = 0;
    for (const cm of citMatches) {
      const f = cm[1].replace(/\\/g, "/");
      const ln = Number(cm[2]);
      const comp = fileSet.get(f);
      if (comp && ln >= 1 && ln <= comp.endLine + 5) validCits++;
    }
    const citationValidity = citMatches.length === 0 ? 1 : validCits / citMatches.length;

    details.push({
      id: entry.id,
      split: entry.split,
      difficulty: entry.difficulty,
      question: entry.question,
      recall: round2(recall),
      precision: round2(precision),
      f1: round2(f1),
      citationValidity: round2(citationValidity),
      latencyMs,
      confidence: confidence.score,
      found,
      missed,
    });
  }

  const summarize = (split: "dev" | "heldout") => {
    const rows = details.filter((d) => d.split === split);
    return {
      avg_recall: round2(mean(rows.map((r) => r.recall))),
      avg_precision: round2(mean(rows.map((r) => r.precision ?? 0))),
      avg_f1: round2(mean(rows.map((r) => r.f1 ?? 0))),
      avg_confidence: round2(mean(rows.map((r) => r.confidence))),
      citation_validity: round2(mean(rows.map((r) => r.citationValidity ?? 1))),
      recall_ci95: bootstrapCI95(rows.map((r) => r.recall)),
      avg_e2e_ms: round2(mean(rows.map((r) => r.latencyMs ?? 0))),
      count: rows.length,
    };
  };

  const [sparseOnly, denseOnly, vectorOnly, graphOnly, sparseGraph, denseGraph, graphRag] =
    await Promise.all([
      runStrategyAblation(entries, "sparseOnly", "Sparse TF-IDF only"),
      runStrategyAblation(entries, "denseOnly", "Dense 128-d only"),
      runStrategyAblation(entries, "vectorOnly", "Hybrid Vector-only (0.65/0.35)"),
      runStrategyAblation(entries, "graphOnly", "Graph-only traversal (literal seeds)"),
      runStrategyAblation(entries, "sparseGraph", "Sparse TF-IDF + 2-hop BFS"),
      runStrategyAblation(entries, "denseGraph", "Dense 128-d + 2-hop BFS"),
      runStrategyAblation(entries, "graphRag", "Hybrid Graph-RAG (0.65/0.35 + 2-hop)"),
    ]);

  return {
    dev: summarize("dev"),
    heldout: summarize("heldout"),
    ablation: {
      vectorOnly,
      graphOnly,
      graphRag,
      sparseOnly,
      denseOnly,
      sparseGraph,
      denseGraph,
    },
    details,
  };
}
