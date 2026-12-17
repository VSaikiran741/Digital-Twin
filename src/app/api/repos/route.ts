import { NextRequest, NextResponse } from "next/server";
import { getRepositories, type RepoConfig } from "@/lib/manifest";
import { importGitHubRepo, resetToSampleRepositories } from "@/lib/repoManager";
import { clearWatcherSnapshot, ensureReady, runScan } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    await ensureReady();
    return NextResponse.json({ repositories: getRepositories() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: "import" | "reset";
      url?: string;
      role?: "frontend" | "backend";
      language?: RepoConfig["language"];
      replaceAll?: boolean;
    };

    if (body.action === "reset") {
      const repositories = resetToSampleRepositories();
      clearWatcherSnapshot();
      const scan = await runScan();
      return NextResponse.json({
        status: "reset",
        repositories,
        components: scan.components,
        edges: scan.edges,
        durationMs: scan.durationMs,
      });
    }

    const url = (body.url ?? "").trim();
    if (!url) {
      return NextResponse.json({ error: "GitHub URL is required" }, { status: 400 });
    }

    const imported = await importGitHubRepo({
      url,
      role: body.role,
      language: body.language,
      replaceAll: body.replaceAll,
    });
    clearWatcherSnapshot();
    const scan = await runScan();

    return NextResponse.json({
      status: "imported",
      imported,
      repositories: getRepositories(),
      components: scan.components,
      edges: scan.edges,
      durationMs: scan.durationMs,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 400 }
    );
  }
}
