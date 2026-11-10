export type ComponentType =
  | "PAGE"
  | "COMPONENT"
  | "ROUTE"
  | "API_SERVICE"
  | "STORE"
  | "TYPE"
  | "CONTROLLER"
  | "SERVICE"
  | "REPOSITORY"
  | "ENTITY"
  | "CONFIG"
  | "DTO"
  | "CLIENT"
  | "DATABASE"
  | "MODULE";

export interface Endpoint {
  method: string;
  path: string;
  requestType?: string;
  responseType?: string;
  handler?: string;
}

export interface ApiCall {
  method: string;
  url: string;
  function?: string;
}

export interface Component {
  name: string;
  type: ComponentType;
  repo: string;
  file: string;
  startLine: number;
  endLine: number;
  endpoints?: Endpoint[];
  apiCalls?: ApiCall[];
  injects?: string[];
  imports?: string[];
  stateUsage?: string[];
  tableName?: string;
  children?: string[];
  references?: string[];
  summary?: string;
}

export interface GraphEdgeDef {
  source: string;
  target: string;
  type: string;
  protocol: string;
}

export interface GraphNode {
  id: string;
  label: string;
  type: string;
  data: {
    repo: string;
    file: string;
    startLine: number;
    endLine: number;
    componentType: ComponentType;
    summary: string;
    endpoints?: Endpoint[];
    apiCalls?: ApiCall[];
    tableName?: string;
    firstSeen?: string;
  };
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  type: string;
  data: { protocol: string };
}

export interface Citation {
  file: string;
  line: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  confidence?: number;
  confidenceLabel?: string;
  subgraph?: { nodes: string[]; edges: string[] };
}

export interface BlastRadiusResult {
  high: string[];
  medium: string[];
  low: string[];
}

export interface DriftViolation {
  rule: string;
  description: string;
  file: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
}

export interface StatusResponse {
  status: string;
  repos: number;
  components: number;
  edges: number;
  lastSync: string | null;
  watcherActive: boolean;
}

export interface EvaluationReport {
  dev: { avg_recall: number; avg_confidence: number; count: number };
  heldout: { avg_recall: number; avg_confidence: number; count: number };
  details: {
    id: string;
    split: string;
    question: string;
    recall: number;
    confidence: number;
    found: string[];
    missed: string[];
  }[];
}

export interface SemanticHit {
  name: string;
  file: string;
  repo: string;
  type: string;
  startLine: number;
  endLine: number;
  summary: string;
  score: number;
}

export interface RagContext {
  semanticChunks: SemanticHit[];
  graphNodes: { name: string; type: string; file: string; startLine: number; endLine: number; summary: string }[];
  graphEdges: { source: string; target: string; type: string; protocol: string }[];
  agreementScore: number;
}

export interface ChatResponse {
  answer: string;
  citations: Citation[];
  confidence: number;
  confidenceLabel: string;
  subgraph: { nodes: string[]; edges: string[] };
}
