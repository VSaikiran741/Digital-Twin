import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { promisify } from "util";
import {
  addOrReplaceRepository,
  getRepositories,
  resetRepositories,
  type RepoConfig,
} from "./manifest";

const execFileAsync = promisify(execFile);
const REPOS_DIR = path.join(process.cwd(), ".repos");

const GITHUB_URL_RE =
  /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;

export function detectLanguageInDir(dir: string): RepoConfig["language"] {
  let py = 0;
  let ts = 0;
  let js = 0;
  let java = 0;
  let scanned = 0;

  const IGNORED = new Set([
    "node_modules",
    "target",
    "build",
    "dist",
    "out",
    ".next",
    ".mvn",
    ".gradle",
    "vendor",
    "__pycache__",
    "venv",
    ".venv",
    "coverage",
  ]);

  const queue: { d: string; depth: number }[] = [{ d: dir, depth: 0 }];
  let head = 0;
  while (head < queue.length && scanned < 600) {
    const { d, depth } = queue[head++];
    if (!fs.existsSync(d)) continue;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".") || IGNORED.has(entry.name)) continue;
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) {
        if (depth < 12) queue.push({ d: full, depth: depth + 1 });
      } else if (entry.name.endsWith(".py")) {
        py++;
        scanned++;
      } else if (/\.tsx?$/.test(entry.name)) {
        ts++;
        scanned++;
      } else if (/\.jsx?$/.test(entry.name)) {
        js++;
        scanned++;
      } else if (entry.name.endsWith(".java")) {
        java++;
        scanned++;
      }
    }
  }

  // Fallback markers when source files sit deeper or counts are tied
  if (java === 0 && py === 0 && ts === 0 && js === 0) {
    if (
      fs.existsSync(path.join(dir, "pom.xml")) ||
      fs.existsSync(path.join(dir, "build.gradle")) ||
      fs.existsSync(path.join(dir, "build.gradle.kts"))
    ) {
      return "java";
    }
    if (
      fs.existsSync(path.join(dir, "pyproject.toml")) ||
      fs.existsSync(path.join(dir, "requirements.txt"))
    ) {
      return "python";
    }
    if (fs.existsSync(path.join(dir, "tsconfig.json"))) return "typescript";
  }

  if (java >= py && java >= ts && java >= js && java > 0) return "java";
  if (py >= ts && py >= js && py > 0) return "python";
  if (ts >= js && ts > 0) return "typescript";
  return "javascript";
}

export function detectRoleInDir(dir: string, language: RepoConfig["language"]): "frontend" | "backend" {
  if (language === "java" || language === "python") return "backend";
  const pkgPath = path.join(dir, "package.json");
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
        dependencies?: Record<string, string>;
      };
      const deps = Object.keys(pkg.dependencies ?? {});
      if (deps.some((d) => d.startsWith("@nestjs/") || d === "express" || d === "fastify")) {
        return "backend";
      }
      if (deps.some((d) => d === "react" || d === "next" || d === "vue")) {
        return "frontend";
      }
    } catch {
      /* ignore */
    }
  }
  return "frontend";
}

export async function importGitHubRepo(input: {
  url: string;
  role?: "frontend" | "backend";
  language?: RepoConfig["language"];
  replaceAll?: boolean;
}): Promise<RepoConfig> {
  const match = GITHUB_URL_RE.exec(input.url.trim());
  if (!match) {
    throw new Error(
      "Please enter a valid public GitHub HTTPS URL (e.g. https://github.com/owner/repo)."
    );
  }

  const owner = match[1];
  const repoSlug = match[2];
  const safeName = `${owner}__${repoSlug}`.replace(/[^A-Za-z0-9_.-]/g, "_");
  const cloneUrl = `https://github.com/${owner}/${repoSlug}.git`;

  fs.mkdirSync(REPOS_DIR, { recursive: true });
  const targetDir = path.join(REPOS_DIR, safeName);

  const gitEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: "0",
    GCM_INTERACTIVE: "never",
  };

  if (fs.existsSync(targetDir)) {
    try {
      await execFileAsync("git", ["-C", targetDir, "pull", "--ff-only"], {
        timeout: 30000,
        env: gitEnv,
      });
    } catch {
      /* keep existing clone if pull fails */
    }
  } else {
    try {
      await execFileAsync(
        "git",
        ["clone", "--depth", "50", cloneUrl, targetDir],
        { timeout: 60000, env: gitEnv }
      );
    } catch (err) {
      try {
        fs.rmSync(targetDir, { recursive: true, force: true });
      } catch {
        /* ignore cleanup errors */
      }
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Could not clone ${cloneUrl}. Verify that the repository exists and is public. (${detail.split("\n")[0]})`
      );
    }
  }

  const language = input.language ?? detectLanguageInDir(targetDir);
  const role = input.role ?? detectRoleInDir(targetDir, language);

  const cfg: RepoConfig = {
    name: repoSlug,
    path: path.relative(process.cwd(), targetDir).replace(/\\/g, "/"),
    language,
    type: role,
    remoteUrl: cloneUrl,
  };

  if (input.replaceAll) {
    const existing = getRepositories().filter((r) => r.type !== role && !r.path.startsWith("sample-repos"));
    existing.push(cfg);
    const { setRepositories } = await import("./manifest");
    setRepositories(existing);
  } else {
    addOrReplaceRepository(cfg);
  }

  return cfg;
}

export function resetToSampleRepositories(): RepoConfig[] {
  resetRepositories();
  return getRepositories();
}
