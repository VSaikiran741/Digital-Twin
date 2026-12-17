import { NextResponse } from "next/server";
import { ensureReady } from "@/lib/pipeline";
import { analyzeSecurityBoundaries } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureReady();
    const report = await analyzeSecurityBoundaries();
    return NextResponse.json(report);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
