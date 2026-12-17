import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import manifest, { resolveRepoPath, type RepoConfig } from "./manifest";
import type { GitCommitEntry } from "@/types";

function readRepoGitLog(repo: RepoConfig, limit = 30): GitCommitEntry[] {
  const root = resolveRepoPath(repo);
  if (!fs.existsSync(path.join(root, ".git"))) return [];

  try {
    const raw = execFileSync(
      "git",
      [
        "-C",
        root,
        "log",
        `--max-count=${limit}`,
        "--reverse",
        "--date=iso-strict",
        "--pretty=format:@@COMMIT@@%H|%h|%aI|%an|%s",
        "--name-only",
      ],
      { encoding: "utf8", timeout: 5000 }
    );

    const commits: GitCommitEntry[] = [];
    const chunks = raw.split("@@COMMIT@@").filter((c) => c.trim().length > 0);
    for (const chunk of chunks) {
      const lines = chunk.split(/\r?\n/);
      const header = lines[0]?.split("|");
      if (!header || header.length < 5) continue;
      const [hash, shortHash, date, author, ...msgParts] = header;
      const files = lines
        .slice(1)
        .map((f) => f.trim().replace(/\\/g, "/"))
        .filter((f) => f.length > 0 && /\.(js|jsx|ts|tsx|java|py)$/.test(f));
      commits.push({
        hash,
        shortHash,
        date,
        author,
        message: msgParts.join("|"),
        repo: repo.name,
        files,
      });
    }
    return commits;
  } catch {
    return [];
  }
}

/**
 * Collect git commit history across all monitored repositories.
 * Returns empty array + `source: "timeline"` when repos have no `.git` history
 * (such as the static sample-repos directories), so the UI can fall back smoothly.
 */
export function getCommitHistory(limitPerRepo = 25): {
  source: "git" | "timeline";
  commits: GitCommitEntry[];
} {
  const all: GitCommitEntry[] = [];
  for (const repo of manifest.repositories) {
    all.push(...readRepoGitLog(repo, limitPerRepo));
  }
  all.sort((a, b) => a.date.localeCompare(b.date));
  return {
    source: all.length > 0 ? "git" : "timeline",
    commits: all,
  };
}
