import { NextResponse } from "next/server";
import { runScan, startWatcher } from "@/lib/pipeline";
import { getCounts } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST() {
  try {
    const result = await runScan();
    startWatcher();
    const counts = await getCounts();
    return NextResponse.json({
      status: "complete",
      components: counts.components,
      edges: counts.edges,
      durationMs: result.durationMs,
    });
  } catch (err) {
    return NextResponse.json(
      { status: "error", error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
