import fs from "fs";
import path from "path";

/**
 * CodeContext AI v2 — system manifest.
 * Declares monitored repositories (defaulting to sample-repos, overridable
 * dynamically via the GitHub URL importer) plus pipeline constants.
 */
export interface RepoConfig {
  name: string;
  path: string;
  language: "javascript" | "typescript" | "java" | "python";
  type: "frontend" | "backend";
  remoteUrl?: string;
}

export interface Manifest {
  systemName: string;
  repositories: RepoConfig[];
  excludePatterns: string[];
  excludeFilePatterns: RegExp[];
  maxScanDepth: number;
  maxFilesPerRepo: number;
  maxFileBytes: number;
  embeddingModelName: string;
  llmModelName: string;
}

const DEFAULT_REPOSITORIES: RepoConfig[] = [
  {
    name: "frontend",
    path: "sample-repos/react-redux-realworld-example-app",
    language: "javascript",
    type: "frontend",
  },
  {
    name: "backend",
    path: "sample-repos/spring-boot-realworld-example-app",
    language: "java",
    type: "backend",
  },
];

const RUNTIME_CONFIG_FILE = path.join(process.cwd(), ".codecontext-repos.json");

function loadInitialRepos(): RepoConfig[] {
  try {
    if (fs.existsSync(RUNTIME_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RUNTIME_CONFIG_FILE, "utf8")) as RepoConfig[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    /* fall back to defaults */
  }
  return DEFAULT_REPOSITORIES.map((r) => ({ ...r }));
}

const manifest: Manifest = {
  systemName: "RealWorld",
  repositories: loadInitialRepos(),
  excludePatterns: [
    "node_modules",
    "target",
    "build",
    "dist",
    "out",
    ".next",
    ".nuxt",
    ".cache",
    ".git",
    ".mvn",
    ".gradle",
    ".idea",
    ".vscode",
    ".github",
    "coverage",
    "__pycache__",
    ".venv",
    "venv",
    "vendor",
    "test",
    "tests",
    "__tests__",
    "__mocks__",
    "e2e",
    "cypress",
    "playwright",
    "docs",
    "storybook-static",
  ],
  excludeFilePatterns: [
    /\.(test|spec|stories|story|min|bundle|chunk)\.[jt]sx?$/i,
    /\.d\.ts$/i,
    /(Test|Tests|Spec|IT)\.java$/,
    /(^test_.*|_test)\.py$/i,
  ],
  maxScanDepth: 12,
  maxFilesPerRepo: 400,
  maxFileBytes: 256 * 1024,
  embeddingModelName: "hybrid-tfidf-dense-128d",
  llmModelName: "codecontext-grounded-synthesizer",
};

function saveRuntimeRepos(): void {
  try {
    fs.writeFileSync(
      RUNTIME_CONFIG_FILE,
      JSON.stringify(manifest.repositories, null, 2),
      "utf8"
    );
  } catch {
    /* non-fatal in read-only environments */
  }
}

export function getDefaultRepositories(): RepoConfig[] {
  return DEFAULT_REPOSITORIES.map((r) => ({ ...r }));
}

export function getRepositories(): RepoConfig[] {
  return manifest.repositories.map((r) => ({ ...r }));
}

export function setRepositories(repos: RepoConfig[]): void {
  manifest.repositories = repos.map((r) => ({ ...r }));
  saveRuntimeRepos();
}

export function addOrReplaceRepository(repo: RepoConfig): void {
  const filtered = manifest.repositories.filter(
    (r) => r.name !== repo.name && r.path !== repo.path
  );
  filtered.push({ ...repo });
  manifest.repositories = filtered;
  saveRuntimeRepos();
}

export function resetRepositories(): void {
  manifest.repositories = getDefaultRepositories();
  try {
    if (fs.existsSync(RUNTIME_CONFIG_FILE)) fs.unlinkSync(RUNTIME_CONFIG_FILE);
  } catch {
    /* ignore */
  }
}

export function resolveRepoPath(repo: RepoConfig): string {
  return path.isAbsolute(repo.path)
    ? repo.path
    : path.join(process.cwd(), repo.path);
}

export default manifest;
