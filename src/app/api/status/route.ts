import { NextResponse } from "next/server";
import { ensureReady, getPipelineState, repoCount } from "@/lib/pipeline";
import { getCounts, getStorageMode } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureReady();
    const counts = await getCounts();
    const state = getPipelineState();
    return NextResponse.json({
      status: state.lastError ? "degraded" : "running",
      repos: repoCount(),
      components: counts.components,
      edges: counts.edges,
      lastSync: state.lastSync,
      watcherActive: state.watcherActive,
      error: state.lastError,
      storageMode: getStorageMode(),
      llmMode: process.env.GEMINI_API_KEY ? "gemini-graph-rag" : "grounded-synthesizer",
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        repos: repoCount(),
        components: 0,
        edges: 0,
        lastSync: null,
        watcherActive: false,
        error: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
