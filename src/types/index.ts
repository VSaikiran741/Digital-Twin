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
  authRequired?: boolean;
}

export interface ApiCall {
  method: string;
  url: string;
  function?: string;
  line?: number;
  payloadKeys?: string[];
}

export interface SyntaxDiagnostic {
  file: string;
  line: number;
  column: number;
  message: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  language: string;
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
  fields?: string[];
  payloadKeys?: string[];
  syntaxDiagnostics?: SyntaxDiagnostic[];
  logicWarnings?: { line: number; rule: string; message: string }[];
  securityAnnotations?: string[];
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
    diagnosticCount?: number;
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
  mode?: string;
}

export interface BlastImpactItem {
  name: string;
  depth: number;
  weight: number;
  edgeType: string;
  file?: string;
}

export interface BlastRadiusResult {
  high: string[];
  medium: string[];
  low: string[];
  riskScore?: number;
  riskLevel?: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  simulation?: {
    action: "modify" | "rename_endpoint" | "remove";
    brokenEndpoints: string[];
    checklist: string[];
  };
  weightedItems?: BlastImpactItem[];
}

export interface DriftViolation {
  rule: string;
  description: string;
  file: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  category?: "ARCHITECTURE" | "SYNTAX" | "CONTRACT" | "LOGIC" | "SECURITY";
  fixTitle?: string;
  fixPatch?: string;
}

export interface StatusResponse {
  status: string;
  repos: number;
  components: number;
  edges: number;
  lastSync: string | null;
  watcherActive: boolean;
  storageMode?: "postgres" | "postgres+pgvector" | "memory";
  llmMode?: "grounded-synthesizer" | "gemini-graph-rag";
}

export interface StrategyBenchmark {
  name: string;
  avg_recall: number;
  avg_precision?: number;
  avg_f1?: number;
  seed_precision?: number;
  avg_confidence: number;
  avg_latency_ms: number;
  recall_ci95?: [number, number];
  f1_ci95?: [number, number];
  count: number;
}

export interface EvaluationReport {
  dev: {
    avg_recall: number;
    avg_precision?: number;
    avg_f1?: number;
    avg_confidence: number;
    citation_validity?: number;
    recall_ci95?: [number, number];
    avg_e2e_ms?: number;
    count: number;
  };
  heldout: {
    avg_recall: number;
    avg_precision?: number;
    avg_f1?: number;
    avg_confidence: number;
    citation_validity?: number;
    recall_ci95?: [number, number];
    avg_e2e_ms?: number;
    count: number;
  };
  ablation?: {
    vectorOnly: StrategyBenchmark;
    graphOnly: StrategyBenchmark;
    graphRag: StrategyBenchmark;
    sparseOnly?: StrategyBenchmark;
    denseOnly?: StrategyBenchmark;
    sparseGraph?: StrategyBenchmark;
    denseGraph?: StrategyBenchmark;
  };
  details: {
    id: string;
    split: string;
    question: string;
    difficulty?: string;
    recall: number;
    precision?: number;
    f1?: number;
    citationValidity?: number;
    latencyMs?: number;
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
  mode?: string;
}

export interface SecurityRuleMatch {
  pattern: string;
  access: "permitAll" | "authenticated" | "role";
  roles?: string[];
  sourceFile: string;
}

export interface SecurityEndpointAudit {
  controller: string;
  file: string;
  method: string;
  path: string;
  exposure: "PUBLIC" | "PROTECTED";
  matchedRule: string;
  callers: string[];
  risk: "HIGH" | "MEDIUM" | "LOW";
  note: string;
}

export interface SecurityReport {
  configFiles: string[];
  rules: SecurityRuleMatch[];
  endpoints: SecurityEndpointAudit[];
  authFlow: string[];
  summary: {
    totalEndpoints: number;
    publicCount: number;
    protectedCount: number;
    highRiskCount: number;
  };
}

export interface GitCommitEntry {
  hash: string;
  shortHash: string;
  date: string;
  author: string;
  message: string;
  repo: string;
  files: string[];
}
