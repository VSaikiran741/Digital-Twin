import type {
  BlastRadiusResult,
  ChatResponse,
  DriftViolation,
  EvaluationReport,
  GraphEdge,
  GraphNode,
  StatusResponse,
} from "@/types";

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

export function getBlastRadius(component: string, depth = 3): Promise<BlastRadiusResult> {
  return request("/blast-radius", {
    method: "POST",
    body: JSON.stringify({ component, max_depth: depth }),
  });
}

export async function getDrift(): Promise<DriftViolation[]> {
  const res = await request<{ violations: DriftViolation[] }>("/drift");
  return res.violations;
}

export function getEvaluation(): Promise<EvaluationReport> {
  return request("/evaluate");
}
