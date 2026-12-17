import fs from "fs";
import path from "path";
import manifest, { resolveRepoPath } from "./manifest";
import { normalizePath } from "./matcher";
import { loadComponents, loadEdges, type StoredComponent, type StoredEdge } from "./store";
import type { SecurityEndpointAudit, SecurityReport, SecurityRuleMatch } from "@/types";

function antMatches(pattern: string, routePath: string): boolean {
  const normPat = "/" + normalizePath(pattern, true);
  const normRoute = "/" + normalizePath(routePath, true);
  if (normPat === normRoute) return true;
  if (normPat.endsWith("/**")) {
    const prefix = normPat.slice(0, -3);
    return normRoute === prefix || normRoute.startsWith(prefix + "/");
  }
  if (normPat.endsWith("/*")) {
    const prefix = normPat.slice(0, -2);
    if (!normRoute.startsWith(prefix + "/")) return false;
    return !normRoute.slice(prefix.length + 1).includes("/");
  }
  return false;
}

export function parseSecurityRulesFromSource(file: string, source: string): SecurityRuleMatch[] {
  const rules: SecurityRuleMatch[] = [];
  const matcherRe = /\.requestMatchers\(([^)]+)\)\s*\.(permitAll|authenticated|hasRole|hasAnyRole)\(([^)]*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = matcherRe.exec(source))) {
    const patterns = [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]);
    const action = m[2];
    const access: SecurityRuleMatch["access"] =
      action === "permitAll" ? "permitAll" : action === "authenticated" ? "authenticated" : "role";
    const roles =
      access === "role"
        ? [...m[3].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1])
        : undefined;
    for (const pat of patterns) {
      rules.push({ pattern: pat, access, roles, sourceFile: file });
    }
  }

  if (/\.anyRequest\(\)\s*\.authenticated\(\)/.test(source)) {
    rules.push({ pattern: "/**", access: "authenticated", sourceFile: file });
  } else if (/\.anyRequest\(\)\s*\.permitAll\(\)/.test(source)) {
    rules.push({ pattern: "/**", access: "permitAll", sourceFile: file });
  }

  return rules;
}

/**
 * Analyze authentication & authorization boundaries by correlating
 * SecurityConfig / controller guards against exposed REST endpoints
 * and frontend CALLS_REMOTE callers.
 */
export async function analyzeSecurityBoundaries(
  preloadedComps?: StoredComponent[],
  preloadedEds?: StoredEdge[]
): Promise<SecurityReport> {
  const [comps, eds] = preloadedComps && preloadedEds
    ? [preloadedComps, preloadedEds]
    : await Promise.all([loadComponents(), loadEdges()]);
  const configComps = comps.filter((c) => c.type === "CONFIG");
  const rules: SecurityRuleMatch[] = [];
  const configFiles: string[] = [];

  for (const cfg of configComps) {
    const repoCfg = manifest.repositories.find((r) => r.name === cfg.repo);
    if (!repoCfg) continue;
    const fullPath = path.join(resolveRepoPath(repoCfg), cfg.file);
    if (!fs.existsSync(fullPath)) continue;
    configFiles.push(cfg.file);
    const src = fs.readFileSync(fullPath, "utf8");
    rules.push(...parseSecurityRulesFromSource(cfg.file, src));
  }

  const controllers = comps.filter((c) => c.type === "CONTROLLER");
  const endpoints: SecurityEndpointAudit[] = [];

  for (const ctrl of controllers) {
    const callers = eds
      .filter((e) => e.target === ctrl.name && e.type === "CALLS_REMOTE")
      .map((e) => e.source.replace(/@(frontend|backend)$/, ""));

    const ctrlGuards = ctrl.payload.securityAnnotations ?? [];

    for (const ep of ctrl.payload.endpoints ?? []) {
      const matched = rules.find((r) => antMatches(r.pattern, ep.path));
      const hasExplicitGuard = ctrlGuards.length > 0;

      let exposure: "PUBLIC" | "PROTECTED" = "PROTECTED";
      let matchedRule = "default: authenticated";
      if (hasExplicitGuard) {
        exposure = "PROTECTED";
        matchedRule = ctrlGuards[0];
      } else if (matched) {
        exposure = matched.access === "permitAll" ? "PUBLIC" : "PROTECTED";
        matchedRule = `${matched.pattern} → ${matched.access}`;
      } else if (rules.length === 0) {
        exposure = "PUBLIC";
        matchedRule = "No SecurityConfig rule found";
      }

      const isMutating = ["POST", "PUT", "DELETE", "PATCH"].includes(ep.method);
      const isAuthEndpoint = /\/(login|users?)$/i.test(ep.path) && ep.method === "POST";
      const isWildcardPermitAll = Boolean(matched?.pattern.includes("**") && matched.access === "permitAll");

      let risk: SecurityEndpointAudit["risk"] = "LOW";
      let note = exposure === "PROTECTED" ? "Protected by authentication policy" : "Read-only public endpoint";

      if (exposure === "PUBLIC" && isMutating && !isAuthEndpoint) {
        risk = "HIGH";
        note = isWildcardPermitAll
          ? `Mutating ${ep.method} route is publicly exposed by wildcard permitAll (${matched?.pattern}).`
          : `Mutating ${ep.method} route allows unauthenticated requests.`;
      } else if (exposure === "PUBLIC" && !isAuthEndpoint && isWildcardPermitAll) {
        risk = "MEDIUM";
        note = `Matched by broad wildcard permitAll (${matched?.pattern}); verify GET-only restriction.`;
      }

      endpoints.push({
        controller: ctrl.name.replace(/@(frontend|backend)$/, ""),
        file: ctrl.file,
        method: ep.method,
        path: ep.path,
        exposure,
        matchedRule,
        callers: [...new Set(callers)],
        risk,
        note,
      });
    }
  }

  const rank: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  endpoints.sort((a, b) => rank[a.risk] - rank[b.risk]);

  const jwtComp = comps.find((c) => /jwt|token|auth/i.test(c.name) && c.type === "SERVICE");
  const authFlow = [
    comps.some((c) => c.name === "Login") ? "Login (UI)" : "Frontend Auth",
    comps.some((c) => c.type === "API_SERVICE") ? "agent (HTTP Client)" : "API Client",
    controllers.find((c) => /user|auth/i.test(c.name))?.name ?? "AuthController",
    jwtComp?.name ?? "JwtService",
    configComps[0]?.name ?? "SecurityConfig",
  ];

  return {
    configFiles,
    rules,
    endpoints,
    authFlow,
    summary: {
      totalEndpoints: endpoints.length,
      publicCount: endpoints.filter((e) => e.exposure === "PUBLIC").length,
      protectedCount: endpoints.filter((e) => e.exposure === "PROTECTED").length,
      highRiskCount: endpoints.filter((e) => e.risk === "HIGH").length,
    },
  };
}
