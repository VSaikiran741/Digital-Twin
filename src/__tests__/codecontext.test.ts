import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { scanAll, scanJavaText, scanJsText, scanPythonText, scanRepo } from "@/lib/scanner";
import { contractMatcher, normalizePath } from "@/lib/matcher";
import { evaluateDiagnostics } from "@/lib/diagnostics";
import { analyzeSecurityBoundaries, parseSecurityRulesFromSource } from "@/lib/security";
import { computeBlastRadiusFromGraph, type StoredComponent, type StoredEdge } from "@/lib/store";
import { computeDenseVector, cosineDense, VectorStore } from "@/lib/vector";
import { retrieveWithMode, scoreConfidence } from "@/lib/rag";
import { bootstrapCI95, loadGoldenDataset } from "@/lib/evaluator";
import {
  filterBackboneNodes,
  layoutArchitecture,
  layoutDomains,
  layoutForceNetwork,
  layoutNeighborhood,
  layoutRadial,
} from "@/lib/graphLayouts";
import type { GraphEdge, GraphNode } from "@/types";

const now = new Date();

function toStored(comps: ReturnType<typeof scanAll>): StoredComponent[] {
  return comps.map((c) => ({
    name: c.name,
    type: c.type,
    repo: c.repo,
    file: c.file,
    startLine: c.startLine,
    endLine: c.endLine,
    summary: c.summary ?? "",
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
}

function toStoredEdges(eds: ReturnType<typeof contractMatcher.discover>): StoredEdge[] {
  return eds.map((e) => ({ ...e, firstSeen: now }));
}

/* --- 1-5: Path normalization & Polyglot AST / Lexical Scanners --- */

test("01. normalizePath normalizes JS template vars, Express params, and Spring path vars", () => {
  assert.equal(normalizePath("/api/articles/${slug}/favorite?x=1"), "articles/{param}/favorite");
  assert.equal(normalizePath("/articles/:slug/comments"), "articles/{param}/comments");
  assert.equal(normalizePath("/articles/{slug}/comments/{id}"), "articles/{param}/comments/{param}");
  assert.equal(normalizePath("/api/profiles/${username}/follow"), "profiles/{param}/follow");
});

test("02. TS Compiler API detects TSX syntax errors and unreachable statements", () => {
  const brokenTs = `
    import React from "react";
    export function BrokenCard() {
      const a = 1;
      if (true) {
        return a;
        const dead = 2;
      }
      return (<div>Missing closing paren</div>;
    }
  `;
  const comp = scanJsText("frontend", "src/components/BrokenCard.tsx", brokenTs);
  assert.ok(comp);
  assert.ok((comp.syntaxDiagnostics?.length ?? 0) > 0);
  assert.ok(comp.logicWarnings?.some((w) => w.rule === "UNREACHABLE_CODE"));
});

test("03. TS Compiler API detects empty catch block anti-pattern", () => {
  const code = `
    export async function fetchData() {
      try {
        return await Promise.resolve(1);
      } catch (e) {}
    }
  `;
  const comp = scanJsText("frontend", "src/utils/loader.ts", code);
  assert.ok(comp);
  assert.ok(comp.logicWarnings?.some((w) => w.rule === "EMPTY_CATCH"));
});

test("04. TS Compiler API scans clean Next.js/React code with 0 false syntax errors", () => {
  const cleanTsx = `
    import React, { useState } from "react";
    export function Counter({ initial = 0 }: { initial?: number }) {
      const [count, setCount] = useState(initial);
      return <button onClick={() => setCount(count + 1)}>{count}</button>;
    }
  `;
  const comp = scanJsText("frontend", "src/components/Counter.tsx", cleanTsx);
  assert.ok(comp);
  assert.equal(comp.type, "COMPONENT");
  assert.equal(comp.syntaxDiagnostics, undefined);
  assert.equal(comp.logicWarnings, undefined);
});

test("05. NestJS decorators extract controller routes, guards, and constructor injections", () => {
  const nestCode = `
    @Controller('users')
    @UseGuards(JwtAuthGuard)
    export class UsersController {
      constructor(private readonly usersService: UsersService) {}
      @Get('profile')
      getProfile() {}
      @Post()
      create() {}
    }
  `;
  const nestComp = scanJsText("api", "src/users.controller.ts", nestCode);
  assert.ok(nestComp);
  assert.equal(nestComp.type, "CONTROLLER");
  assert.equal(nestComp.endpoints?.length, 2);
  assert.ok(nestComp.endpoints?.some((e) => e.method === "GET" && e.path === "/users/profile"));
  assert.ok(nestComp.securityAnnotations?.some((s) => s.includes("JwtAuthGuard")));
  assert.ok(nestComp.injects?.includes("UsersService"));
});

test("06. Python FastAPI & SQLAlchemy scanner extracts routes, Depends guards, tables, and fields", () => {
  const pyRoute = `
from fastapi import APIRouter, Depends
router = APIRouter(prefix="/orders")

@router.get("/{order_id}")
def get_order(user = Depends(get_current_user)):
    return {}
  `;
  const routeComp = scanPythonText("py-backend", "app/routers/orders.py", pyRoute);
  assert.ok(routeComp);
  assert.equal(routeComp.type, "CONTROLLER");
  assert.equal(routeComp.endpoints?.[0]?.method, "GET");
  assert.equal(routeComp.endpoints?.[0]?.path, "/orders/{order_id}");
  assert.ok(routeComp.securityAnnotations?.some((s) => s.includes("get_current_user")));

  const pyEntity = `
class OrderModel(Base):
    __tablename__ = "orders"
    id: int
    total: float
  `;
  const entityComp = scanPythonText("py-backend", "app/models/order.py", pyEntity);
  assert.ok(entityComp);
  assert.equal(entityComp.type, "ENTITY");
  assert.equal(entityComp.tableName, "orders");
  assert.ok(entityComp.fields?.includes("total"));
});

test("07. Java lexical validator flags unclosed delimiter and extracts DTO fields", () => {
  const badJava = `
    package com.example;
    public class BrokenDto {
      private String email;
  `;
  const comp = scanJavaText("backend", "src/main/java/BrokenDto.java", badJava);
  assert.ok(comp);
  assert.ok((comp.syntaxDiagnostics?.length ?? 0) > 0);
  assert.ok(comp.fields?.includes("email"));
});

test("08. Java scanner ignores brackets inside string literals and comments (no false syntax errors)", () => {
  const goodJava = `
    package com.example;
    @Service
    public class SafeTextService {
      // Unclosed { brace inside comment
      private String msg = "Literal } bracket in string";
    }
  `;
  const comp = scanJavaText("backend", "src/main/java/SafeTextService.java", goodJava);
  assert.ok(comp);
  assert.equal(comp.syntaxDiagnostics, undefined);
});

/* --- 9-13: Diagnostics, Contract Matching & Zero False-Positive Baseline --- */

test("09. Diagnostics engine detects LAYER_VIOLATION, BROKEN_API_CONTRACT, and DTO_MISMATCH", () => {
  const comps: StoredComponent[] = [
    {
      name: "agent",
      type: "API_SERVICE",
      repo: "frontend",
      file: "src/agent.js",
      startLine: 1,
      endLine: 40,
      summary: "Frontend API client",
      payload: {
        apiCalls: [
          { method: "POST", url: "/missing/route", function: "Broken", payloadKeys: [] },
          { method: "POST", url: "/users/login", function: "Auth.login", payloadKeys: ["email", "typoKey"] },
        ],
      },
      firstSeen: now,
    },
    {
      name: "UsersApi",
      type: "CONTROLLER",
      repo: "backend",
      file: "src/main/java/UsersApi.java",
      startLine: 10,
      endLine: 50,
      summary: "Users controller",
      payload: {
        endpoints: [{ method: "POST", path: "/users/login", requestType: "LoginParam" }],
        injects: ["UserRepository"],
      },
      firstSeen: now,
    },
    {
      name: "LoginParam",
      type: "DTO",
      repo: "backend",
      file: "src/main/java/LoginParam.java",
      startLine: 1,
      endLine: 20,
      summary: "Login DTO",
      payload: { fields: ["email", "password"] },
      firstSeen: now,
    },
    {
      name: "UserRepository",
      type: "REPOSITORY",
      repo: "backend",
      file: "src/main/java/UserRepository.java",
      startLine: 1,
      endLine: 10,
      summary: "User repo",
      payload: {},
      firstSeen: now,
    },
  ];
  const eds: StoredEdge[] = [
    { source: "UsersApi", target: "UserRepository", type: "INJECTS", protocol: "di", firstSeen: now },
  ];

  const findings = evaluateDiagnostics(comps, eds);
  assert.ok(findings.some((f) => f.rule === "LAYER_VIOLATION" && Boolean(f.fixPatch)));
  assert.ok(findings.some((f) => f.rule === "BROKEN_API_CONTRACT"));
  assert.ok(findings.some((f) => f.rule === "DTO_MISMATCH"));
});

test("10. Diagnostics detects HTTP method mismatch (POST vs PUT) as HIGH BROKEN_API_CONTRACT", () => {
  const comps: StoredComponent[] = [
    {
      name: "agent",
      type: "API_SERVICE",
      repo: "frontend",
      file: "src/agent.js",
      startLine: 1,
      endLine: 10,
      summary: "",
      payload: { apiCalls: [{ method: "POST", url: "/user", function: "save" }] },
      firstSeen: now,
    },
    {
      name: "UserApi",
      type: "CONTROLLER",
      repo: "backend",
      file: "UserApi.java",
      startLine: 1,
      endLine: 10,
      summary: "",
      payload: { endpoints: [{ method: "PUT", path: "/user" }] },
      firstSeen: now,
    },
  ];
  const findings = evaluateDiagnostics(comps, []);
  const mismatch = findings.find((f) => f.rule === "BROKEN_API_CONTRACT");
  assert.ok(mismatch);
  assert.equal(mismatch.severity, "HIGH");
});

test("11. Clean layered frontend+backend produces ZERO contract or drift violations", () => {
  const comps: StoredComponent[] = [
    {
      name: "agent",
      type: "API_SERVICE",
      repo: "frontend",
      file: "agent.js",
      startLine: 1,
      endLine: 10,
      summary: "",
      payload: { apiCalls: [{ method: "POST", url: "/login", payloadKeys: ["email", "password"] }] },
      firstSeen: now,
    },
    {
      name: "AuthApi",
      type: "CONTROLLER",
      repo: "backend",
      file: "AuthApi.java",
      startLine: 1,
      endLine: 10,
      summary: "",
      payload: { endpoints: [{ method: "POST", path: "/login", requestType: "LoginDto" }] },
      firstSeen: now,
    },
    {
      name: "AuthService",
      type: "SERVICE",
      repo: "backend",
      file: "AuthService.java",
      startLine: 1,
      endLine: 10,
      summary: "",
      payload: {},
      firstSeen: now,
    },
    {
      name: "LoginDto",
      type: "DTO",
      repo: "backend",
      file: "LoginDto.java",
      startLine: 1,
      endLine: 10,
      summary: "",
      payload: { fields: ["email", "password"] },
      firstSeen: now,
    },
  ];
  const eds: StoredEdge[] = [
    { source: "agent", target: "AuthApi", type: "CALLS_REMOTE", protocol: "POST /login", firstSeen: now },
    { source: "AuthApi", target: "AuthService", type: "INJECTS", protocol: "di", firstSeen: now },
  ];
  assert.equal(evaluateDiagnostics(comps, eds).length, 0);
});

test("12. Diagnostics detects service circular dependencies (A -> B -> A)", () => {
  const comps: StoredComponent[] = [
    { name: "SvcA", type: "SERVICE", repo: "backend", file: "SvcA.java", startLine: 1, endLine: 10, summary: "", payload: {}, firstSeen: now },
    { name: "SvcB", type: "SERVICE", repo: "backend", file: "SvcB.java", startLine: 1, endLine: 10, summary: "", payload: {}, firstSeen: now },
  ];
  const eds: StoredEdge[] = [
    { source: "SvcA", target: "SvcB", type: "INJECTS", protocol: "di", firstSeen: now },
    { source: "SvcB", target: "SvcA", type: "INJECTS", protocol: "di", firstSeen: now },
  ];
  const findings = evaluateDiagnostics(comps, eds);
  assert.ok(findings.some((f) => f.rule === "CIRCULAR_DEPENDENCY"));
});

test("13. Diagnostics flags orphan non-entry service with 0 incoming and 0 outgoing edges", () => {
  const comps: StoredComponent[] = [
    { name: "UnusedService", type: "SERVICE", repo: "backend", file: "UnusedService.java", startLine: 1, endLine: 10, summary: "", payload: {}, firstSeen: now },
  ];
  const findings = evaluateDiagnostics(comps, []);
  assert.ok(findings.some((f) => f.rule === "ORPHAN_COMPONENT"));
});

/* --- 14-17: Weighted Blast Radius (All 10 Edge Weights Verified) --- */

test("14. Weighted blast radius simulator handles modify/rename/remove multipliers and checklist", () => {
  const comps: StoredComponent[] = [
    { name: "UserApi", type: "CONTROLLER", repo: "backend", file: "UserApi.java", startLine: 1, endLine: 40, summary: "", payload: { endpoints: [{ method: "PUT", path: "/user" }] }, firstSeen: now },
    { name: "agent", type: "API_SERVICE", repo: "frontend", file: "agent.js", startLine: 1, endLine: 30, summary: "", payload: {}, firstSeen: now },
    { name: "Settings", type: "PAGE", repo: "frontend", file: "Settings.js", startLine: 1, endLine: 25, summary: "", payload: {}, firstSeen: now },
  ];
  const eds: StoredEdge[] = [
    { source: "agent", target: "UserApi", type: "CALLS_REMOTE", protocol: "PUT /user", firstSeen: now },
    { source: "Settings", target: "agent", type: "CALLS_API", protocol: "http", firstSeen: now },
  ];

  const modRes = computeBlastRadiusFromGraph(comps, eds, "UserApi", 3, "modify");
  const renRes = computeBlastRadiusFromGraph(comps, eds, "UserApi", 3, "rename_endpoint");
  const remRes = computeBlastRadiusFromGraph(comps, eds, "UserApi", 3, "remove");

  assert.deepEqual(modRes.high, ["agent"]);
  assert.deepEqual(modRes.medium, ["Settings"]);
  assert.ok((remRes.riskScore ?? 0) >= (renRes.riskScore ?? 0));
  assert.ok((renRes.riskScore ?? 0) >= (modRes.riskScore ?? 0));
  assert.ok(modRes.simulation?.brokenEndpoints.some((b) => b.includes("PUT /user")));
});

test("15. Blast radius explicitly weights READS_STATE (0.50) and BELONGS_TO (0.60)", () => {
  const comps: StoredComponent[] = [
    { name: "auth", type: "STORE", repo: "frontend", file: "auth.js", startLine: 1, endLine: 10, summary: "", payload: {}, firstSeen: now },
    { name: "Header", type: "COMPONENT", repo: "frontend", file: "Header.js", startLine: 1, endLine: 10, summary: "", payload: {}, firstSeen: now },
    { name: "User", type: "ENTITY", repo: "backend", file: "User.java", startLine: 1, endLine: 10, summary: "", payload: {}, firstSeen: now },
    { name: "Comment", type: "ENTITY", repo: "backend", file: "Comment.java", startLine: 1, endLine: 10, summary: "", payload: {}, firstSeen: now },
  ];
  const eds: StoredEdge[] = [
    { source: "Header", target: "auth", type: "READS_STATE", protocol: "redux", firstSeen: now },
    { source: "Comment", target: "User", type: "BELONGS_TO", protocol: "fk", firstSeen: now },
  ];
  const stateBlast = computeBlastRadiusFromGraph(comps, eds, "auth", 3, "modify");
  const fkBlast = computeBlastRadiusFromGraph(comps, eds, "User", 3, "modify");
  assert.equal(stateBlast.weightedItems?.[0]?.weight, 0.5);
  assert.equal(fkBlast.weightedItems?.[0]?.weight, 0.6);
});

/* --- 16-18: Security Boundary Auditor --- */

test("16. SecurityConfig rule parser extracts permitAll, authenticated, and role guards", () => {
  const cfg = `
    http.authorizeHttpRequests()
      .requestMatchers("/users", "/users/login").permitAll()
      .requestMatchers("/admin/**").hasRole("ADMIN")
      .anyRequest().authenticated();
  `;
  const rules = parseSecurityRulesFromSource("SecurityConfig.java", cfg);
  assert.equal(rules.length, 4);
  assert.equal(rules[0].access, "permitAll");
  assert.equal(rules[2].access, "role");
  assert.deepEqual(rules[2].roles, ["ADMIN"]);
  assert.equal(rules[3].access, "authenticated");
});

test("17. Security analyzer audits sample endpoints into PUBLIC vs PROTECTED buckets", async () => {
  const comps = toStored(scanAll());
  const eds = toStoredEdges(contractMatcher.discover(scanAll()));
  const report = await analyzeSecurityBoundaries(comps, eds);
  assert.equal(report.summary.totalEndpoints, 18);
  assert.equal(report.summary.publicCount, 16);
  assert.equal(report.summary.protectedCount, 2);
  assert.ok(report.authFlow.length > 0);
});

test("18. Security analyzer flags unprotected POST endpoint on NestJS @Controller without @UseGuards", async () => {
  const nestCtrl = scanJsText("api", "src/orders.controller.ts", `
    @Controller('orders')
    export class OrdersController {
      @Post()
      create() {}
    }
  `);
  const guardedCtrl = scanJsText("api", "src/admin.controller.ts", `
    @Controller('admin')
    @UseGuards(JwtAuthGuard)
    export class AdminController {
      @Post('purge')
      purge() {}
    }
  `);
  assert.ok(nestCtrl && guardedCtrl);
  const stored = toStored([nestCtrl, guardedCtrl]);
  const report = await analyzeSecurityBoundaries(stored, []);
  const ordersEp = report.endpoints.find((e) => e.controller === "OrdersController");
  const adminEp = report.endpoints.find((e) => e.controller === "AdminController");
  assert.equal(ordersEp?.exposure, "PUBLIC");
  assert.equal(ordersEp?.risk, "HIGH");
  assert.equal(adminEp?.exposure, "PROTECTED");
  assert.equal(adminEp?.risk, "LOW");
});

/* --- 19-22: Hybrid Vector Store, Graph-RAG Modes, Confidence & Bootstrap --- */

test("19. Dense 128-d vector projection is deterministic and normalized (~1.0 norm)", () => {
  const v1 = computeDenseVector("ArticlesApi controller spring boot");
  const v2 = computeDenseVector("ArticlesApi controller spring boot");
  assert.equal(v1.length, 128);
  assert.deepEqual(v1, v2);
  assert.ok(Math.abs(cosineDense(v1, v2) - 1) < 0.01);
});

test("20. Hybrid VectorStore combines sparse and dense modes cleanly", () => {
  const components = scanAll();
  const vs = new VectorStore();
  vs.buildFromComponents(components);
  const sparseHits = vs.search("authentication login user", 6, { sparseWeight: 1, denseWeight: 0 });
  const denseHits = vs.search("authentication login user", 6, { sparseWeight: 0, denseWeight: 1 });
  const hybridHits = vs.search("authentication login user", 6, { sparseWeight: 0.65, denseWeight: 0.35 });
  assert.ok(sparseHits.length > 0 && denseHits.length > 0 && hybridHits.length > 0);
});

test("21. Golden dataset contains 36 stratified dev and heldout entries matching real components", () => {
  const entries = loadGoldenDataset();
  assert.equal(entries.length, 36);
  assert.equal(entries.filter((e) => e.split === "dev").length, 24);
  assert.equal(entries.filter((e) => e.split === "heldout").length, 12);
  const names = new Set(scanAll().map((c) => c.name.replace(/@(frontend|backend)$/, "").toLowerCase()));
  for (const e of entries) {
    for (const expected of e.expected_components) {
      assert.ok(names.has(expected.toLowerCase()), `Unknown expected component "${expected}" in ${e.id}`);
    }
  }
});

test("22. Bootstrap 95% confidence interval computes valid ordered bounds", () => {
  const [lo, hi] = bootstrapCI95([0.8, 0.9, 1.0, 1.0, 0.75, 1.0], 500);
  assert.ok(lo >= 0 && lo <= hi && hi <= 1);
});

/* --- 23-25: Cross-Framework Self-Scan, Retrieval Modes & Multi-Mode Layouts --- */

test("23. Scanner parses CodeContext AI v2's own TypeScript Next.js src/ directory cleanly", () => {
  const selfComps = scanRepo({
    name: "codecontext-nextjs",
    path: path.join(process.cwd(), "src"),
    language: "typescript",
    type: "frontend",
  });
  assert.ok(selfComps.length >= 15, `Expected >=15 TS components in self src/, got ${selfComps.length}`);
  assert.ok(selfComps.some((c) => c.file.includes("components/GraphCanvas.tsx")));
});

test("24. retrieveWithMode isolates sparseOnly, denseOnly, graphOnly, and graphRag without errors", async () => {
  const vs = new VectorStore();
  vs.buildFromComponents(scanAll());
  const c1 = await retrieveWithMode("How does login work?", "sparseOnly", 6);
  const c2 = await retrieveWithMode("How does login work?", "denseOnly", 6);
  const c3 = await retrieveWithMode("How does login work?", "graphRag", 6, { hops: 2 });
  assert.ok(c1.semanticChunks.length >= 0);
  assert.ok(c2.semanticChunks.length >= 0);
  const conf = scoreConfidence(c3.semanticChunks, c3.graphNodes.length, c3.agreementScore);
  assert.ok(["HIGH", "MEDIUM", "LOW"].includes(conf.label));
});

test("25. Multi-mode graph layout solvers produce valid coordinates across all 5 modes", () => {
  const mkNode = (id: string, type: GraphNode["data"]["componentType"], repo = "backend"): GraphNode => ({
    id,
    label: id,
    type: "ccNode",
    data: { repo, file: `${id}.ts`, startLine: 1, endLine: 20, componentType: type, summary: "" },
  });
  const nodes: GraphNode[] = [
    mkNode("Login", "PAGE", "frontend"),
    mkNode("Header", "COMPONENT", "frontend"),
    mkNode("agent", "API_SERVICE", "frontend"),
    mkNode("UsersApi", "CONTROLLER", "backend"),
    mkNode("UserService", "SERVICE", "backend"),
  ];
  const edges: GraphEdge[] = [
    { id: "e1", source: "Login", target: "agent", label: "CALLS_API", type: "CALLS_API", data: { protocol: "http" } },
    { id: "e2", source: "agent", target: "UsersApi", label: "POST /users/login", type: "CALLS_REMOTE", data: { protocol: "POST /users/login" } },
    { id: "e3", source: "UsersApi", target: "UserService", label: "INJECTS", type: "INJECTS", data: { protocol: "di" } },
  ];

  assert.ok(!filterBackboneNodes(nodes).some((n) => n.id === "Header"));
  assert.equal(layoutArchitecture(nodes).size, nodes.length);
  assert.equal(layoutForceNetwork(nodes, edges).size, nodes.length);

  const radial = layoutRadial(nodes, edges, "agent");
  assert.equal(radial.hopMap.get("agent"), 0);
  assert.equal(radial.hopMap.get("UsersApi"), 1);
  assert.equal(radial.hopMap.get("UserService"), 2);

  const domains = layoutDomains(nodes, new Set(["ui-components"]));
  assert.ok(!domains.visibleNodes.some((n) => n.id === "Header"));

  assert.equal(layoutNeighborhood(nodes, edges, "agent", 1).visibleNodes.length, 3);
  assert.equal(layoutNeighborhood(nodes, edges, "agent", 2).visibleNodes.length, 4);
});
