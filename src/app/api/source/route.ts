import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getRepositories, resolveRepoPath } from "@/lib/manifest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const repoParam = (req.nextUrl.searchParams.get("repo") ?? "").trim();
    let fileParam = (req.nextUrl.searchParams.get("file") ?? "").trim().replace(/\\/g, "/");
    const start = Math.max(1, Number(req.nextUrl.searchParams.get("start") ?? 1) || 1);
    const end = Math.max(start, Number(req.nextUrl.searchParams.get("end") ?? start) || start);

    if (!fileParam) {
      return NextResponse.json({ error: "file is required" }, { status: 400 });
    }

    const repos = getRepositories();
    const candidates = repoParam ? repos.filter((r) => r.name === repoParam) : repos;
    if (candidates.length === 0) {
      return NextResponse.json({ error: `Unknown repository: ${repoParam}` }, { status: 404 });
    }

    for (const repo of candidates) {
      const root = path.resolve(resolveRepoPath(repo));
      const cleaned = fileParam.startsWith(`${repo.name}/`)
        ? fileParam.slice(repo.name.length + 1)
        : fileParam;
      const full = path.resolve(root, cleaned);
      if (full !== root && !full.startsWith(root + path.sep)) {
        continue;
      }
      if (!fs.existsSync(full)) continue;
      const stat = fs.statSync(full);
      if (!stat.isFile()) continue;

      const raw = fs.readFileSync(full, "utf8");
      const lines = raw.split(/\r?\n/);
      const maxLines = 600;
      const truncated = lines.length > maxLines;
      const content = truncated ? lines.slice(0, maxLines).join("\n") : raw;

      return NextResponse.json({
        repo: repo.name,
        language: repo.language,
        file: cleaned,
        start,
        end: Math.min(end, lines.length),
        totalLines: lines.length,
        truncated,
        content,
      });
    }

    return NextResponse.json({ error: `Source file not found: ${fileParam}` }, { status: 404 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
