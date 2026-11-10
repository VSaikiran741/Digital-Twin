import { NextResponse } from "next/server";
import { ensureReady } from "@/lib/pipeline";
import { getFullGraph } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureReady();
    const graph = await getFullGraph();
    return NextResponse.json(graph);
  } catch (err) {
    return NextResponse.json(
      { nodes: [], edges: [], error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
