import path from "path";

/**
 * CodeContext AI v2 — system manifest.
 * Mirrors backend/manifest.json: declares the monitored repositories of the
 * "RealWorld" distributed system plus pipeline constants.
 */
export interface RepoConfig {
  name: string;
  path: string;
  language: "javascript" | "java";
  type: "frontend" | "backend";
}

export interface Manifest {
  systemName: string;
  repositories: RepoConfig[];
  excludePatterns: string[];
  embeddingModelName: string;
  llmModelName: string;
}

const manifest: Manifest = {
  systemName: "RealWorld",
  repositories: [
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
  ],
  excludePatterns: ["node_modules", "target", "build", "dist", ".git", ".mvn"],
  embeddingModelName: "tfidf-code-embeddings-v1",
  llmModelName: "codecontext-grounded-synthesizer",
};

export function resolveRepoPath(repo: RepoConfig): string {
  return path.isAbsolute(repo.path)
    ? repo.path
    : path.join(process.cwd(), repo.path);
}

export default manifest;
