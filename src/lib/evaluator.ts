import fs from "fs";
import path from "path";
import type { EvaluationReport } from "@/types";
import { retrieve, scoreConfidence } from "./rag";
import { synthesizeAnswer } from "./synthesizer";

/**
 * Evaluator — runs the golden dataset end-to-end through the same
 * retrieve → synthesize → score pipeline as production chat queries,
 * then measures component recall against the expected components.
 */

interface GoldenEntry {
  id: string;
  split: "dev" | "heldout";
  question: string;
  expected_components: string[];
}

export async function evaluate(): Promise<EvaluationReport> {
  const goldenPath = path.join(process.cwd(), "golden_dataset.json");
  const entries = JSON.parse(fs.readFileSync(goldenPath, "utf8")) as GoldenEntry[];

  const details: EvaluationReport["details"] = [];

  for (const entry of entries) {
    const ctx = await retrieve(entry.question);
    const { answer } = await synthesizeAnswer(entry.question, ctx);
    const confidence = scoreConfidence(
      ctx.semanticChunks,
      ctx.graphNodes.length,
      ctx.agreementScore
    );

    const answerLower = answer.toLowerCase();
    const found = entry.expected_components.filter((n) =>
      answerLower.includes(n.toLowerCase())
    );
    const missed = entry.expected_components.filter(
      (n) => !answerLower.includes(n.toLowerCase())
    );
    const recall =
      entry.expected_components.length === 0
        ? 0
        : found.length / entry.expected_components.length;

    details.push({
      id: entry.id,
      split: entry.split,
      question: entry.question,
      recall: Math.round(recall * 100) / 100,
      confidence: confidence.score,
      found,
      missed,
    });
  }

  const summarize = (split: "dev" | "heldout") => {
    const rows = details.filter((d) => d.split === split);
    const avg = (xs: number[]) =>
      xs.length === 0 ? 0 : Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100;
    return {
      avg_recall: avg(rows.map((r) => r.recall)),
      avg_confidence: avg(rows.map((r) => r.confidence)),
      count: rows.length,
    };
  };

  return { dev: summarize("dev"), heldout: summarize("heldout"), details };
}
