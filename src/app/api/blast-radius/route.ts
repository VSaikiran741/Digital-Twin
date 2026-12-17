import { NextRequest, NextResponse } from "next/server";
import { ensureReady } from "@/lib/pipeline";
import { getBlastRadius } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      component?: string;
      max_depth?: number;
      maxDepth?: number;
      action?: "modify" | "rename_endpoint" | "remove";
    };
    const component = (body.component ?? "").trim();
    if (!component) {
      return NextResponse.json({ error: "component is required" }, { status: 400 });
    }
    await ensureReady();
    const depth = body.max_depth ?? body.maxDepth ?? 3;
    const action = body.action === "rename_endpoint" || body.action === "remove" ? body.action : "modify";
    const result = await getBlastRadius(component, Math.min(Math.max(depth, 1), 5), action);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
