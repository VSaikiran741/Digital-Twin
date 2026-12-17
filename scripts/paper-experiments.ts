import fs from "fs";
import os from "os";
import path from "path";
import { scanAll, scanJavaText, scanJsText, scanPythonText, scanRepo } from "@/lib/scanner";
import { contractMatcher } from "@/lib/matcher";
import { evaluateDiagnostics } from "@/lib/diagnostics";
import { analyzeSecurityBoundaries } from "@/lib/security";
import { computeBlastRadiusFromGraph, persistGraph, type StoredComponent, type StoredEdge } from "@/lib/store";
import { getVectorStore, generateSummary, VectorStore } from "@/lib/vector";
import { retrieveWithMode, scoreConfidence, type RetrievalMode } from "@/lib/rag";
import { synthesizeAnswer } from "@/lib/synthesizer";
import { computeSetMetrics, evaluate, runStrategyAblation, type GoldenEntry } from "@/lib/evaluator";
import type { Component } from "@/types";

function toStored(components: Component[]) {
  const edges = contractMatcher.discover(components);
  const now = new Date();
  const sComps: StoredComponent[] = components.map((c) => ({
    name: c.name,
    type: c.type,
    repo: c.repo,
    file: c.file,
    startLine: c.startLine,
    endLine: c.endLine,
    summary: c.summary ?? generateSummary(c),
    payload: {
      endpoints: c.endpoints,
      apiCalls: c.apiCalls,
      injects: c.injects,
      imports: c.imports,
      stateUsage: c.stateUsage,
      tableName: c.tableName,
      children: c.children,
      references: c.references,
      fields: c.fields,
      payloadKeys: c.payloadKeys,
      syntaxDiagnostics: c.syntaxDiagnostics,
      logicWarnings: c.logicWarnings,
      securityAnnotations: c.securityAnnotations,
    },
    firstSeen: now,
  }));
  const sEdges: StoredEdge[] = edges.map((e) => ({
    source: e.source,
    target: e.target,
    type: e.type,
    protocol: e.protocol,
    firstSeen: now,
  }));
  return { sComps, sEdges, edges };
}

/** Deterministic PRNG for reproducible 1000-resample bootstrap 95% CIs. */
function bootstrapCI95(values: number[], seed = 42): [number, number] {
  if (values.length === 0) return [0, 0];
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
  const means: number[] = [];
  const n = values.length;
  for (let b = 0; b < 1000; b++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += values[Math.floor(rand() * n)];
    }
    means.push(sum / n);
  }
  means.sort((a, b) => a - b);
  return [
    Math.round(means[Math.floor(0.025 * 1000)] * 1000) / 1000,
    Math.round(means[Math.floor(0.975 * 1000)] * 1000) / 1000,
  ];
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const den = Math.sqrt(dx * dy);
  return den === 0 ? 0 : Math.round((num / den) * 1000) / 1000;
}

async function perQueryMetrics(
  entries: GoldenEntry[],
  mode: RetrievalMode,
  options: { hops?: number; sparseWeight?: number; denseWeight?: number } = {},
  topK = 8
) {
  const recalls: number[] = [];
  const precisions: number[] = [];
  const f1s: number[] = [];
  const seedPrecisions: number[] = [];
  const confidences: number[] = [];
  const latencies: number[] = [];

  for (const entry of entries) {
    const t0 = performance.now();
    const ctx = await retrieveWithMode(entry.question, mode, topK, options);
    const seedNames = ctx.semanticChunks.map((c) => c.name);
    const graphNames = ctx.graphNodes.map((n) => n.name);
    const combined = Array.from(new Set([...seedNames, ...graphNames]));
    const subStats = computeSetMetrics(entry.expected_components, combined);
    const seedStats = computeSetMetrics(entry.expected_components, seedNames);
    const conf = scoreConfidence(ctx.semanticChunks, ctx.graphNodes.length, ctx.agreementScore);
    latencies.push(performance.now() - t0);
    recalls.push(subStats.recall);
    precisions.push(subStats.precision);
    f1s.push(subStats.f1);
    seedPrecisions.push(seedStats.precision);
    confidences.push(conf.score);
  }
  return { recalls, precisions, f1s, seedPrecisions, confidences, latencies };
}

function buildSyntheticGraph(size: number) {
  const comps: StoredComponent[] = [];
  const eds: StoredEdge[] = [];
  const now = new Date();
  const layers = ["PAGE", "API_SERVICE", "CONTROLLER", "SERVICE", "REPOSITORY", "ENTITY"] as const;
  for (let i = 0; i < size; i++) {
    const t = layers[i % layers.length];
    comps.push({
      name: `Comp_${i}`,
      type: t,
      repo: i % 3 === 0 ? "frontend" : "backend",
      file: `src/mod${i % 20}/Comp_${i}.ts`,
      startLine: 1,
      endLine: 45,
      summary: `${t} module Comp_${i} handling resource_${i % 15} operations`,
      payload: t === "CONTROLLER" ? { endpoints: [{ method: "GET", path: `/res/${i}` }] } : {},
      firstSeen: now,
    });
    if (i > 0) {
      eds.push({
        source: `Comp_${i - 1}`,
        target: `Comp_${i}`,
        type: i % 6 === 1 ? "CALLS_REMOTE" : "INJECTS",
        protocol: "http",
        firstSeen: now,
      });
    }
    if (i >= 5 && i % 4 === 0) {
      eds.push({
        source: `Comp_${i}`,
        target: `Comp_${i - 5}`,
        type: "USES",
        protocol: "import",
        firstSeen: now,
      });
    }
  }
  return { comps, eds };
}

async function main() {
  console.log("Running CodeContext AI v2 Research Benchmark Suite...");
  const tScan0 = performance.now();
  const components = scanAll();
  for (const c of components) c.summary = generateSummary(c);
  const { sComps, sEdges, edges } = toStored(components);
  const scanMs = Math.round((performance.now() - tScan0) * 100) / 100;

  await persistGraph(components, edges, Math.round(scanMs), []);
  getVectorStore().buildFromComponents(components);

  const entries = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "golden_dataset.json"), "utf8")
  ) as GoldenEntry[];
  const devEntries = entries.filter((e) => e.split === "dev");

  // 1. End-to-End evaluation & Latency split
  const e2eTimes: number[] = [];
  const synthTimes: number[] = [];
  for (const e of entries) {
    const t0 = performance.now();
    const ctx = await retrieveWithMode(e.question, "graphRag", 8);
    const t1 = performance.now();
    await synthesizeAnswer(e.question, ctx, { allowLlm: false });
    const t2 = performance.now();
    synthTimes.push(t2 - t1);
    e2eTimes.push(t2 - t0);
  }
  const fullEval = await evaluate();
  const confidenceVals = fullEval.details.map((d) => d.confidence);
  const f1Vals = fullEval.details.map((d) => d.f1 ?? 0);
  const confF1Corr = pearsonCorrelation(confidenceVals, f1Vals);

  // 2. Controlled 7-Way Retrieval Ablation (n=36) + 95% Bootstrap CIs
  const regimes: { mode: RetrievalMode; label: string }[] = [
    { mode: "sparseOnly", label: "Sparse TF-IDF only" },
    { mode: "denseOnly", label: "Dense 128-d only" },
    { mode: "vectorOnly", label: "Hybrid Vector-only (0.65/0.35)" },
    { mode: "graphOnly", label: "Graph-only BFS (literal seeds)" },
    { mode: "sparseGraph", label: "Sparse TF-IDF + 2-Hop Graph" },
    { mode: "denseGraph", label: "Dense 128-d + 2-Hop Graph" },
    { mode: "graphRag", label: "Hybrid Graph-RAG (0.65/0.35 + 2-Hop)" },
  ];

  const ablationResults: any[] = [];
  const recallVectors = new Map<string, number[]>();
  for (const r of regimes) {
    const bench = await runStrategyAblation(entries, r.mode, r.label);
    const dist = await perQueryMetrics(entries, r.mode);
    recallVectors.set(r.mode, dist.recalls);
    ablationResults.push({
      mode: r.mode,
      ...bench,
      recall_ci95: bootstrapCI95(dist.recalls),
      f1_ci95: bootstrapCI95(dist.f1s),
    });
  }

  // Paired sign/win counts
  const pairCompare = (aMode: string, bMode: string) => {
    const a = recallVectors.get(aMode) ?? [];
    const b = recallVectors.get(bMode) ?? [];
    let aWins = 0;
    let bWins = 0;
    let ties = 0;
    const diffs: number[] = [];
    for (let i = 0; i < a.length; i++) {
      diffs.push(a[i] - b[i]);
      if (a[i] > b[i] + 1e-6) aWins++;
      else if (b[i] > a[i] + 1e-6) bWins++;
      else ties++;
    }
    const meanDiff = Math.round((diffs.reduce((x, y) => x + y, 0) / Math.max(diffs.length, 1)) * 1000) / 1000;
    return { aWins, bWins, ties, meanDiff, diff_ci95: bootstrapCI95(diffs, 99) };
  };

  // 3. Parameter Sensitivity Grid on Dev split (n=18)
  const weightGrid = [1.0, 0.8, 0.65, 0.5, 0.35, 0.0];
  const weightSensitivity = [];
  for (const ws of weightGrid) {
    const wd = Math.round((1 - ws) * 100) / 100;
    const res = await runStrategyAblation(devEntries, "graphRag", `w=(${ws},${wd})`, {
      sparseWeight: ws,
      denseWeight: wd,
      hops: 2,
    });
    weightSensitivity.push({ sparseWeight: ws, denseWeight: wd, ...res });
  }
  const hopSensitivity = [];
  for (const h of [1, 2, 3]) {
    const res = await runStrategyAblation(devEntries, "graphRag", `${h}-hop`, { hops: h });
    hopSensitivity.push({ hops: h, ...res });
  }
  const topKSensitivity = [];
  for (const k of [4, 6, 8, 12]) {
    const res = await runStrategyAblation(devEntries, "graphRag", `k=${k}`, { hops: 2 }, k);
    topKSensitivity.push({ topK: k, ...res });
  }

  // 4. Cross-Framework Generalization (3 codebases)
  const ownRepoComps = scanRepo({
    name: "codecontext-self",
    path: "src",
    language: "typescript",
    type: "frontend",
  });
  const ownEdges = contractMatcher.discover(ownRepoComps);

  const fixtureComps = [
    ...scanRepo({
      name: "ts-client",
      path: "reproducibility/fixtures/ts-client",
      language: "typescript",
      type: "frontend",
    }),
    ...scanRepo({
      name: "fastapi-backend",
      path: "reproducibility/fixtures/fastapi-backend",
      language: "python",
      type: "backend",
    }),
    ...scanRepo({
      name: "nestjs-backend",
      path: "reproducibility/fixtures/nestjs-backend",
      language: "typescript",
      type: "backend",
    }),
  ];
  const fixtureStored = toStored(fixtureComps);
  const fixtureDiagnostics = evaluateDiagnostics(fixtureStored.sComps, fixtureStored.sEdges);
  const fixtureSecurity = await analyzeSecurityBoundaries(fixtureStored.sComps, fixtureStored.sEdges);

  // 5. Controlled Seeded Defect & Security Precision / Recall / F1 Ground Truth
  const seededComps: Component[] = [
    // Valid & broken JS/TS + NestJS
    scanJsText(
      "fe",
      "src/client.ts",
      `
      export const client = {
        okLogin: () => axios.post('/auth/login', { email: 'a', password: 'b' }),
        badMethod: () => axios.get('/orders'),
        missingEndpoint: () => axios.post('/nonexistent/route', { x: 1 }),
        dtoTypo: () => axios.post('/auth/register', { email: 'a', typoField: 'z' }),
      };
      `
    )!,
    scanJsText(
      "fe",
      "src/Broken.tsx",
      `export function Broken() { const x = 1; if (true) { return x; const dead = 2; } return (<div>x</div>; }`
    )!,
    scanJsText(
      "be-nest",
      "src/orders.controller.ts",
      `
      @Controller('orders')
      @UseGuards(JwtAuthGuard)
      export class OrdersController {
        @Post()
        createOrder() {}
      }
      `
    )!,
    // Valid Java DTO + Controller->Service->Repo vs Violating Controller->Repo + Java Syntax error
    scanJavaText(
      "be-java",
      "src/main/java/AuthApi.java",
      `
      @RestController
      @RequestMapping("/auth")
      public class AuthApi {
        private final AuthService authService;
        public AuthApi(AuthService s) { this.authService = s; }
        @PostMapping("/login") public void login(@RequestBody LoginDto body) {}
        @PostMapping("/register") public void reg(@RequestBody RegisterDto body) {}
      }
      `
    )!,
    scanJavaText(
      "be-java",
      "src/main/java/BadApi.java",
      `
      @RestController
      @RequestMapping("/bad")
      public class BadApi {
        @Autowired private ItemRepository itemRepository;
        @PostMapping("/items") public void add() {}
      }
      `
    )!,
    scanJavaText(
      "be-java",
      "src/main/java/AuthService.java",
      `@Service public class AuthService { @Autowired private ItemRepository repo; }`
    )!,
    scanJavaText(
      "be-java",
      "src/main/java/LoginDto.java",
      `public class LoginDto { private String email; private String password; }`
    )!,
    scanJavaText(
      "be-java",
      "src/main/java/RegisterDto.java",
      `public class RegisterDto { private String email; private String username; private String password; }`
    )!,
    scanJavaText(
      "be-java",
      "src/main/java/BrokenJava.java",
      `public class BrokenJava { private String id;`
    )!,
    scanJavaText(
      "be-java",
      "src/main/java/ItemRepository.java",
      `public interface ItemRepository extends Repository {}`
    )!,
    scanPythonText(
      "be-py",
      "app/routers/reports.py",
      `
from fastapi import APIRouter, Depends
router = APIRouter(prefix="/reports")
@router.get("/summary")
def summary(u = Depends(get_current_user)):
    return {}
      `
    )!,
  ].filter(Boolean);

  const seededStored = toStored(seededComps);
  const seededDiags = evaluateDiagnostics(seededStored.sComps, seededStored.sEdges);
  // Ground truth expected rules on seeded corpus:
  const expectedDiagnosticKeys = [
    "LAYER_VIOLATION@BadApi.java",
    "SYNTAX_ERROR@Broken.tsx",
    "SYNTAX_ERROR@BrokenJava.java",
    "UNREACHABLE_CODE@Broken.tsx",
    "BROKEN_API_CONTRACT@client.ts", // badMethod GET /orders (method mismatch vs POST) & missingEndpoint
    "DTO_MISMATCH@client.ts",         // dtoTypo typoField missing in RegisterDto
  ];
  const predictedKeys = seededDiags.map((d) => `${d.rule}@${path.basename(d.file.split(":")[0])}`);
  const uniqueExpected = new Set(expectedDiagnosticKeys);
  const uniquePredicted = new Set(predictedKeys);
  let diagTP = 0;
  for (const k of uniqueExpected) if (uniquePredicted.has(k)) diagTP++;
  const diagFP = [...uniquePredicted].filter((k) => !uniqueExpected.has(k)).length;
  const diagFN = [...uniqueExpected].filter((k) => !uniquePredicted.has(k)).length;
  const diagPrec = Math.round((diagTP / Math.max(diagTP + diagFP, 1)) * 1000) / 1000;
  const diagRec = Math.round((diagTP / Math.max(diagTP + diagFN, 1)) * 1000) / 1000;
  const diagF1 = diagPrec + diagRec === 0 ? 0 : Math.round(((2 * diagPrec * diagRec) / (diagPrec + diagRec)) * 1000) / 1000;

  // Seeded security ground truth on sample-repos + fixtures:
  // In fixtureSecurity: POST/GET /invoices protected by @UseGuards(JwtAuthGuard), POST/GET /orders protected by Depends(get_current_user), GET /orders/health public
  const secChecks = [
    { path: "/invoices", method: "POST", expected: "PROTECTED" },
    { path: "/invoices", method: "GET", expected: "PROTECTED" },
    { path: "/orders", method: "POST", expected: "PROTECTED" },
    { path: "/orders", method: "GET", expected: "PROTECTED" },
    { path: "/orders/health", method: "GET", expected: "PUBLIC" },
  ];
  let secCorrect = 0;
  for (const sc of secChecks) {
    const found = fixtureSecurity.endpoints.find((e) => e.path === sc.path && e.method === sc.method);
    if (found && found.exposure === sc.expected) secCorrect++;
  }

  // 6. Digital Twin File-Watcher Incremental Sync Latency (5 runs over sample-repos)
  const syncLatencies: number[] = [];
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    const cs = scanAll();
    for (const c of cs) c.summary = generateSummary(c);
    const eds = contractMatcher.discover(cs);
    new VectorStore().buildFromComponents(cs);
    void eds;
    syncLatencies.push(Math.round((performance.now() - t0) * 100) / 100);
  }
  const avgSyncMs = Math.round((syncLatencies.reduce((a, b) => a + b, 0) / syncLatencies.length) * 100) / 100;

  // 7. Synthetic Scalability Curve (70, 250, 1000, 5000 nodes)
  const scaleSizes = [70, 250, 1000, 5000];
  const scalability: any[] = [];
  for (const size of scaleSizes) {
    const { comps, eds } = buildSyntheticGraph(size);
    const vs = new VectorStore();
    const tIdx0 = performance.now();
    vs.buildFromComponents(
      comps.map((c) => ({ ...c }))
    );
    const indexMs = Math.round((performance.now() - tIdx0) * 100) / 100;

    const tQ0 = performance.now();
    vs.search("Comp_10 resource_5 controller service", 8);
    const queryMs = Math.round((performance.now() - tQ0) * 100) / 100;

    const tBlast0 = performance.now();
    computeBlastRadiusFromGraph(comps, eds, "Comp_25", 3, "remove");
    const blastMs = Math.round((performance.now() - tBlast0) * 100) / 100;

    const heapMb = Math.round((process.memoryUsage().heapUsed / (1024 * 1024)) * 10) / 10;
    scalability.push({ nodes: size, edges: eds.length, indexMs, queryMs, blastMs, heapMb });
  }

  const avg = (xs: number[]) =>
    Math.round((xs.reduce((a, b) => a + b, 0) / Math.max(xs.length, 1)) * 100) / 100;

  const output = {
    generatedAt: new Date().toISOString(),
    environment: {
      nodeVersion: process.version,
      platform: `${os.platform()} ${os.release()} (${os.arch()})`,
      cpuModel: os.cpus()[0]?.model ?? "unknown",
      cpuCount: os.cpus().length,
      totalMemoryGb: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
    },
    sampleTarget: {
      components: sComps.length,
      edges: sEdges.length,
      scanMs,
      diagnostics: evaluateDiagnostics(sComps, sEdges).map((d) => ({
        rule: d.rule,
        severity: d.severity,
        category: d.category,
        file: d.file,
      })),
      securitySummary: (await analyzeSecurityBoundaries(sComps, sEdges)).summary,
    },
    goldenDatasetSummary: {
      totalQueries: entries.length,
      devCount: devEntries.length,
      heldoutCount: entries.length - devEntries.length,
      dev: fullEval.dev,
      heldout: fullEval.heldout,
      confidenceToF1PearsonR: confF1Corr,
      latencyMs: {
        meanSynthesisMs: avg(synthTimes),
        meanEndToEndMs: avg(e2eTimes),
      },
    },
    ablation7Way: ablationResults,
    pairedComparisons: {
      hybridVsVectorOnlyRecall: pairCompare("graphRag", "vectorOnly"),
      hybridVsGraphOnlyRecall: pairCompare("graphRag", "graphOnly"),
    },
    parameterSensitivity: {
      weights: weightSensitivity,
      hops: hopSensitivity,
      topK: topKSensitivity,
    },
    crossFrameworkValidation: [
      {
        name: "React/Redux + Spring Boot (RealWorld Sample)",
        languages: ["JavaScript", "Java"],
        components: sComps.length,
        edges: sEdges.length,
      },
      {
        name: "CodeContext AI v2 Self-Scan (Next.js 15 + TypeScript)",
        languages: ["TypeScript"],
        components: ownRepoComps.length,
        edges: ownEdges.length,
      },
      {
        name: "Polyglot FastAPI + NestJS + TS Client Fixture",
        languages: ["Python", "TypeScript"],
        components: fixtureStored.sComps.length,
        edges: fixtureStored.sEdges.length,
        callersRemote: fixtureStored.sEdges.filter((e) => e.type === "CALLS_REMOTE").length,
        diagnosticsCount: fixtureDiagnostics.length,
        securitySummary: fixtureSecurity.summary,
      },
    ],
    seededDefectGroundTruth: {
      note: "Controlled synthetic defect corpus (author-constructed)",
      tp: diagTP,
      fp: diagFP,
      fn: diagFN,
      precision: diagPrec,
      recall: diagRec,
      f1: diagF1,
      securityBoundaryAccuracy: `${secCorrect}/${secChecks.length}`,
    },
    digitalTwinSyncLatency: {
      runsMs: syncLatencies,
      meanMs: avgSyncMs,
      maxMs: Math.max(...syncLatencies),
    },
    syntheticScalability: scalability,
  };

  fs.mkdirSync(path.join(process.cwd(), "reproducibility"), { recursive: true });
  const outFile = path.join(process.cwd(), "reproducibility", "paper-benchmark-results.json");
  fs.writeFileSync(outFile, JSON.stringify(output, null, 2), "utf8");
  console.log(`Saved full experimental output to ${outFile}`);
  console.log(
    `Golden (n=${entries.length}): Dev Recall=${fullEval.dev.avg_recall} F1=${fullEval.dev.avg_f1} Cit=${fullEval.dev.citation_validity} | Heldout Recall=${fullEval.heldout.avg_recall} F1=${fullEval.heldout.avg_f1} Cit=${fullEval.heldout.citation_validity}`
  );
  console.log(`Seeded Defect Check: P=${diagPrec} R=${diagRec} F1=${diagF1} | Security Fixture=${secCorrect}/${secChecks.length}`);
  console.log(`Digital Twin Rescan Mean=${avgSyncMs}ms | Confidence-F1 r=${confF1Corr}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
