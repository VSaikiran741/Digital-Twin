import { NextResponse } from "next/server";
import { ensureReady } from "@/lib/pipeline";
import { getDriftViolations } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureReady();
    const violations = await getDriftViolations();
    return NextResponse.json({ violations, count: violations.length });
  } catch (err) {
    return NextResponse.json(
      { violations: [], count: 0, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
