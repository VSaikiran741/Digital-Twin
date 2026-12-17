import { NextRequest, NextResponse } from "next/server";
import { ensureReady } from "@/lib/pipeline";
import { retrieve, scoreConfidence } from "@/lib/rag";
import { synthesizeAnswer } from "@/lib/synthesizer";
import { getSubgraph } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CITATION_RE = /\[([^\][\n]+?):(\d+)\]/g;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { question?: string };
    const question = (body.question ?? "").trim();
    if (!question) {
      return NextResponse.json({ error: "question is required" }, { status: 400 });
    }

    await ensureReady();

    // 1. dual retrieval (semantic + structural)
    const ctx = await retrieve(question);
    // 2. grounded answer generation
    const { answer, mentioned, mode } = await synthesizeAnswer(question, ctx);
    // 3. confidence scoring
    const confidence = scoreConfidence(
      ctx.semanticChunks,
      ctx.graphNodes.length,
      ctx.agreementScore
    );

    // 4. extract [file:line] citations from the answer
    const citations: { file: string; line: number }[] = [];
    const seen = new Set<string>();
    for (const m of answer.matchAll(CITATION_RE)) {
      const key = `${m[1]}:${m[2]}`;
      if (!seen.has(key)) {
        seen.add(key);
        citations.push({ file: m[1], line: Number(m[2]) });
      }
    }

    // 5. subgraph of the evidence actually used
    const focusNames = new Set<string>(mentioned);
    for (const chunk of ctx.semanticChunks.slice(0, 3)) focusNames.add(chunk.name);
    const sub = await getSubgraph([...focusNames]);

    return NextResponse.json({
      answer,
      citations,
      confidence: confidence.score,
      confidenceLabel: confidence.label,
      mode,
      subgraph: {
        nodes: sub.nodes.map((n) => n.id),
        edges: sub.edges.map((e) => `${e.source}->${e.target}`),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
