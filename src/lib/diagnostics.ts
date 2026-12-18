import type { DriftViolation } from "@/types";
import { normalizePath } from "./matcher";
import type { StoredComponent, StoredEdge } from "./store";

const cleanName = (n: string) => n.replace(/@(frontend|backend)\b/g, "");

/**
 * Pure diagnostic engine evaluating:
 *  1. Architecture Drift rules (LAYER_VIOLATION, CIRCULAR_DEPENDENCY, API_LAYER_BYPASS)
 *  2. AST Syntax Errors (SYNTAX_ERROR)
 *  3. Static AST Logic Warnings (UNREACHABLE_CODE, EMPTY_CATCH)
 *  4. Cross-Stack Contract Errors (BROKEN_API_CONTRACT, DTO_MISMATCH)
 *  5. Dead / Orphan Components (ORPHAN_COMPONENT)
 * Each finding includes an actionable auto-fix summary & patch diff preview where applicable.
 */
export function evaluateDiagnostics(
  comps: StoredComponent[],
  eds: StoredEdge[]
): DriftViolation[] {
  const byName = new Map(comps.map((c) => [c.name, c]));
  const violations: DriftViolation[] = [];

  /* 1. LAYER_VIOLATION: CONTROLLER injecting REPOSITORY directly */
  for (const c of comps.filter((x) => x.type === "CONTROLLER")) {
    for (const e of eds.filter((x) => x.source === c.name && x.type === "INJECTS")) {
      const target = byName.get(e.target);
      if (target && target.type === "REPOSITORY") {
        const svcName = target.name.replace(/Repository$/, "Service");
        violations.push({
          rule: "LAYER_VIOLATION",
          category: "ARCHITECTURE",
          description: `Controller "${cleanName(c.name)}" injects repository "${cleanName(target.name)}" directly — persistence access should flow through a @Service layer.`,
          file: `${c.file}:${c.startLine}`,
          severity: "HIGH",
          fixTitle: `Route ${cleanName(c.name)} through ${svcName}`,
          fixPatch: [
            `--- a/${c.file}`,
            `+++ b/${c.file}`,
            `- @Autowired private ${cleanName(target.name)} repo;`,
            `+ private final ${svcName} service;`,
            `+ public ${cleanName(c.name)}(${svcName} service) { this.service = service; }`,
          ].join("\n"),
        });
      }
    }
  }

  /* 2. CIRCULAR_DEPENDENCY: SERVICE -> SERVICE cycles (DFS) */
  const services = comps.filter((c) => c.type === "SERVICE").map((c) => c.name);
  const serviceSet = new Set(services);
  const serviceEdges = eds.filter(
    (e) => e.type === "INJECTS" && serviceSet.has(e.source) && serviceSet.has(e.target)
  );
  const adj = new Map<string, string[]>();
  for (const e of serviceEdges) {
    if (!adj.has(e.source)) adj.set(e.source, []);
    adj.get(e.source)!.push(e.target);
  }
  const reported = new Set<string>();
  for (const s of services) {
    const stack: { node: string; path: string[] }[] = [{ node: s, path: [s] }];
    const visited = new Set<string>();
    while (stack.length > 0) {
      const { node, path } = stack.pop()!;
      if (visited.has(node)) continue;
      visited.add(node);
      for (const nxt of adj.get(node) ?? []) {
        if (nxt === s) {
          const cycle = [...path, s].map(cleanName).join(" → ");
          const cycleKey = [...path].sort().join("+");
          if (!reported.has(cycleKey)) {
            reported.add(cycleKey);
            const file = byName.get(s)?.file ?? "";
            const targetName = cleanName(path[1] ?? nxt);
            violations.push({
              rule: "CIRCULAR_DEPENDENCY",
              category: "ARCHITECTURE",
              description: `Circular service dependency detected: ${cycle}. Break the cycle with an event or interface abstraction.`,
              file: `${file}:${byName.get(s)?.startLine ?? 1}`,
              severity: "MEDIUM",
              fixTitle: `Break ${cleanName(s)} ↔ ${targetName} cycle via domain event or port interface`,
              fixPatch: [
                `--- a/${file}`,
                `+++ b/${file}`,
                `- private final ${targetName} collaborator;`,
                `+ private final ApplicationEventPublisher events;`,
                `+ // Publish domain event instead of circular direct injection`,
              ].join("\n"),
            });
          }
        } else if (!path.includes(nxt)) {
          stack.push({ node: nxt, path: [...path, nxt] });
        }
      }
    }
  }

  /* 3. API_LAYER_BYPASS: frontend component making raw HTTP calls */
  for (const c of comps.filter((x) => x.repo === "frontend" || x.type === "COMPONENT" || x.type === "PAGE")) {
    const directRemote = eds.find((e) => e.source === c.name && e.type === "CALLS_REMOTE");
    if (directRemote && c.type !== "API_SERVICE") {
      violations.push({
        rule: "API_LAYER_BYPASS",
        category: "ARCHITECTURE",
        description: `Frontend ${c.type.toLowerCase()} "${cleanName(c.name)}" issues raw HTTP calls directly instead of delegating to the agent API service module.`,
        file: `${c.file}:${c.startLine}`,
        severity: "MEDIUM",
        fixTitle: `Move "${directRemote.protocol}" call into agent API service`,
        fixPatch: [
          `--- a/${c.file}`,
          `+++ b/${c.file}`,
          `- fetch('${directRemote.protocol.split(" ")[1] ?? "/api/..."}')`,
          `+ import agent from '../agent';`,
          `+ agent.Request.call(); // Delegate HTTP transport to API_SERVICE`,
        ].join("\n"),
      });
    }
  }

  /* 4. SYNTAX_ERROR: real compiler/AST syntax diagnostics */
  for (const c of comps) {
    for (const d of c.payload.syntaxDiagnostics ?? []) {
      violations.push({
        rule: "SYNTAX_ERROR",
        category: "SYNTAX",
        description: `[${d.language} AST] ${d.message}`,
        file: `${d.file}:${d.line}:${d.column}`,
        severity: "HIGH",
        fixTitle: `Fix ${d.language} syntax error at line ${d.line}, col ${d.column}`,
        fixPatch: `Inspect ${d.file} around line ${d.line}, column ${d.column}: ${d.message}`,
      });
    }
  }

  /* 5. LOGIC: unreachable statements & empty catch blocks */
  for (const c of comps) {
    for (const w of c.payload.logicWarnings ?? []) {
      violations.push({
        rule: w.rule,
        category: "LOGIC",
        description: w.message,
        file: `${c.file}:${w.line}`,
        severity: w.rule === "UNREACHABLE_CODE" ? "MEDIUM" : "LOW",
        fixTitle: w.rule === "UNREACHABLE_CODE" ? "Remove or reorder unreachable statements" : "Log or rethrow caught error",
        fixPatch:
          w.rule === "EMPTY_CATCH"
            ? `- catch (err) {}\n+ catch (err) { console.error(err); throw err; }`
            : `Remove dead code following early return/throw at ${c.file}:${w.line}`,
      });
    }
  }

  /* 6. BROKEN_API_CONTRACT & DTO_MISMATCH */
  const controllers = comps.filter(
    (c) => c.type === "CONTROLLER" && (c.payload.endpoints?.length ?? 0) > 0
  );
  if (controllers.length > 0) {
    const dtoMap = new Map(
      comps.filter((c) => c.type === "DTO" || c.type === "ENTITY").map((c) => [cleanName(c.name), c])
    );

    for (const c of comps) {
      for (const call of c.payload.apiCalls ?? []) {
        const nCall = normalizePath(call.url);
        let exactMatch = false;
        let pathOnlyMatchMethod: string | null = null;
        let matchedEndpointRequestType: string | undefined;

        for (const ctrl of controllers) {
          for (const ep of ctrl.payload.endpoints ?? []) {
            if (normalizePath(ep.path) === nCall) {
              if (ep.method === call.method) {
                exactMatch = true;
                matchedEndpointRequestType = ep.requestType;
              } else {
                pathOnlyMatchMethod = ep.method;
              }
            }
          }
        }

        if (!exactMatch) {
          violations.push({
            rule: "BROKEN_API_CONTRACT",
            category: "CONTRACT",
            description: pathOnlyMatchMethod
              ? `Frontend "${cleanName(c.name)}" calls ${call.method} ${call.url}, but backend exposes ${pathOnlyMatchMethod} for this path.`
              : `Frontend "${cleanName(c.name)}" calls ${call.method} ${call.url}, which has no matching backend controller endpoint.`,
            file: `${c.file}:${call.line ?? c.startLine}`,
            severity: pathOnlyMatchMethod ? "HIGH" : "MEDIUM",
            fixTitle: pathOnlyMatchMethod
              ? `Align HTTP method to ${pathOnlyMatchMethod}`
              : `Add backend handler or update URL ${call.url}`,
            fixPatch: pathOnlyMatchMethod
              ? `--- a/${c.file}\n+++ b/${c.file}\n- ${call.method} ${call.url}\n+ ${pathOnlyMatchMethod} ${call.url}`
              : `Add @${call.method[0] + call.method.slice(1).toLowerCase()}Mapping("${call.url}") in a backend controller or remove unused client call.`,
          });
        } else if (
          matchedEndpointRequestType &&
          (call.payloadKeys?.length ?? 0) > 0
        ) {
          const dto = dtoMap.get(matchedEndpointRequestType);
          const dtoFields = new Set((dto?.payload.fields ?? []).map((f) => f.toLowerCase()));
          if (dtoFields.size > 0) {
            const unknownKeys = (call.payloadKeys ?? []).filter(
              (k) => !dtoFields.has(k.toLowerCase())
            );
            if (unknownKeys.length > 0) {
              violations.push({
                rule: "DTO_MISMATCH",
                category: "CONTRACT",
                description: `Payload keys [${unknownKeys.join(", ")}] sent by "${cleanName(c.name)}" to ${call.method} ${call.url} are missing in DTO "${matchedEndpointRequestType}".`,
                file: `${c.file}:${call.line ?? c.startLine}`,
                severity: "MEDIUM",
                fixTitle: `Sync payload fields with ${matchedEndpointRequestType}`,
                fixPatch: `Expected DTO fields in ${dto?.file ?? matchedEndpointRequestType}: ${(dto?.payload.fields ?? []).join(", ")}`,
              });
            }
          }
        }
      }
    }
  }

  /* 7. ORPHAN_COMPONENT: dead/unreachable components with 0 incoming edges */
  const inboundCount = new Map<string, number>();
  const outboundCount = new Map<string, number>();
  for (const e of eds) {
    inboundCount.set(e.target, (inboundCount.get(e.target) ?? 0) + 1);
    outboundCount.set(e.source, (outboundCount.get(e.source) ?? 0) + 1);
  }
  const entryTypes = new Set(["ROUTE", "PAGE", "CONTROLLER", "CONFIG", "DATABASE", "DTO", "MODULE", "STORE"]);
  for (const c of comps) {
    if (entryTypes.has(c.type)) continue;
    const inC = inboundCount.get(c.name) ?? 0;
    const outC = outboundCount.get(c.name) ?? 0;
    if (inC === 0 && outC === 0) {
      violations.push({
        rule: "ORPHAN_COMPONENT",
        category: "LOGIC",
        description: `${c.type} "${cleanName(c.name)}" has 0 incoming callers and 0 outgoing references (potential dead code).`,
        file: `${c.file}:${c.startLine}`,
        severity: "LOW",
        fixTitle: `Verify usage or archive unused ${cleanName(c.name)}`,
      });
    }
  }

  const rank: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return violations.sort((a, b) => rank[a.severity] - rank[b.severity]);
}
