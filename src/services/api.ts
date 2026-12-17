import type {
  BlastRadiusResult,
  ChatResponse,
  DriftViolation,
  EvaluationReport,
  GitCommitEntry,
  GraphEdge,
  GraphNode,
  SecurityReport,
  StatusResponse,
} from "@/types";
import type { RepoConfig } from "@/lib/manifest";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    ...init,
  });
  if (!res.ok) {
    let message = `Request failed: ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      /* keep default message */
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export function getStatus(): Promise<StatusResponse & { error?: string | null }> {
  return request("/status");
}

export function triggerScan(): Promise<{ status: string; components: number; edges: number; durationMs: number }> {
  return request("/scan", { method: "POST", body: "{}" });
}

export function getGraph(): Promise<{ nodes: GraphNode[]; edges: GraphEdge[] }> {
  return request("/graph");
}

export function sendChat(question: string): Promise<ChatResponse> {
  return request("/chat", { method: "POST", body: JSON.stringify({ question }) });
}

export function getBlastRadius(
  component: string,
  depth = 3,
  action: "modify" | "rename_endpoint" | "remove" = "modify"
): Promise<BlastRadiusResult> {
  return request("/blast-radius", {
    method: "POST",
    body: JSON.stringify({ component, max_depth: depth, action }),
  });
}

export async function getDrift(): Promise<DriftViolation[]> {
  const res = await request<{ violations: DriftViolation[] }>("/drift");
  return res.violations;
}

export function getEvaluation(): Promise<EvaluationReport> {
  return request("/evaluate");
}

export interface SourceResponse {
  repo: string;
  language: string;
  file: string;
  start: number;
  end: number;
  totalLines: number;
  truncated: boolean;
  content: string;
}

export function getSourceCode(
  repo: string,
  file: string,
  start?: number,
  end?: number
): Promise<SourceResponse> {
  const params = new URLSearchParams();
  if (repo) params.set("repo", repo);
  params.set("file", file);
  if (start !== undefined) params.set("start", String(start));
  if (end !== undefined) params.set("end", String(end));
  return request(`/source?${params.toString()}`);
}

export function getHistory(): Promise<{ source: "git" | "timeline"; commits: GitCommitEntry[] }> {
  return request("/history");
}

export function getSecurityReport(): Promise<SecurityReport> {
  return request("/security");
}

export function getRepos(): Promise<{ repositories: RepoConfig[] }> {
  return request("/repos");
}

export function importRepo(payload: {
  url: string;
  role?: "frontend" | "backend";
  language?: RepoConfig["language"];
  replaceAll?: boolean;
}): Promise<{
  status: string;
  imported: RepoConfig;
  repositories: RepoConfig[];
  components: number;
  edges: number;
  durationMs: number;
}> {
  return request("/repos", {
    method: "POST",
    body: JSON.stringify({ action: "import", ...payload }),
  });
}

export function resetRepos(): Promise<{
  status: string;
  repositories: RepoConfig[];
  components: number;
  edges: number;
  durationMs: number;
}> {
  return request("/repos", {
    method: "POST",
    body: JSON.stringify({ action: "reset" }),
  });
}
