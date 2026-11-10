import { NextResponse } from "next/server";
import { ensureReady } from "@/lib/pipeline";
import { evaluate } from "@/lib/evaluator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function GET() {
  try {
    await ensureReady();
    const report = await evaluate();
    return NextResponse.json(report);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
