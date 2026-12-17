import { NextResponse } from "next/server";
import { ensureReady } from "@/lib/pipeline";
import { getCommitHistory } from "@/lib/gitHistory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureReady();
    const history = getCommitHistory();
    return NextResponse.json(history);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
