import { scanAll } from "@/lib/scanner";
import { contractMatcher } from "@/lib/matcher";
import { evaluateDiagnostics } from "@/lib/diagnostics";
import { analyzeSecurityBoundaries } from "@/lib/security";
import type { StoredComponent, StoredEdge } from "@/lib/store";

async function main() {
  const reportOnly = process.argv.includes("--report-only");
  const start = Date.now();
  const components = scanAll();
  const rawEdges = contractMatcher.discover(components);

  const now = new Date();
  const storedComps: StoredComponent[] = components.map((c) => ({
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

  const storedEdges: StoredEdge[] = rawEdges.map((e) => ({
    source: e.source,
    target: e.target,
    type: e.type,
    protocol: e.protocol,
    firstSeen: now,
  }));

  const findings = evaluateDiagnostics(storedComps, storedEdges);
  const security = await analyzeSecurityBoundaries(storedComps, storedEdges);

  const high = findings.filter((f) => f.severity === "HIGH");
  const medium = findings.filter((f) => f.severity === "MEDIUM");
  const low = findings.filter((f) => f.severity === "LOW");

  console.log(
    `CodeContext CI Check — scanned ${components.length} components, ${rawEdges.length} edges in ${Date.now() - start}ms`
  );
  console.log(
    `Diagnostics: HIGH=${high.length} MEDIUM=${medium.length} LOW=${low.length} | Security Public=${security.summary.publicCount} Protected=${security.summary.protectedCount} HighRisk=${security.summary.highRiskCount}`
  );

  for (const f of findings) {
    console.log(`  [${f.severity}] ${f.rule} (${f.file}) — ${f.description}`);
  }

  if (high.length > 0 && !reportOnly) {
    console.error(`\n[CI Gate FAILED] ${high.length} HIGH severity finding(s) must be resolved.`);
    process.exit(1);
  }

  console.log("\n[CI Gate PASSED]");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
