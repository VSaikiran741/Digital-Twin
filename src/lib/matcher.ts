import type { Component, GraphEdgeDef } from "@/types";

/**
 * ContractMatcher — discovers relationships between components:
 *  1. Frontend → Backend   (HTTP method + normalized path matching)
 *  2. Backend  → Backend   (FeignClient remote calls)
 *  3. Within-repo          (INJECTS, RENDERS, MAPS_TO, PERSISTS_TO,
 *                           READS_STATE, WRITES_STATE, CALLS_API, USES,
 *                           BELONGS_TO)
 */

/** Normalize an HTTP path for contract matching. */
export function normalizePath(p: string, stripApi = true): string {
  let out = p.trim();
  out = out.replace(/\$\{[^}]+\}/g, "{param}");      // JS template params
  out = out.replace(/\/:[^/]+/g, "/{param}");        // express-style params
  out = out.replace(/\{[^}/]+\}/g, "{param}");       // spring path vars
  out = out.split("?")[0];                            // query string
  if (stripApi) out = out.replace(/^\/?api\//, "");   // frontend /api prefix
  out = out.replace(/^\//, "").replace(/\/$/, "");
  return out.toLowerCase();
}

/** Strip the cross-repo collision namespace from an identifier. */
export const baseName = (n: string): string => n.replace(/@(frontend|backend)$/, "");

class ContractMatcher {
  discover(components: Component[]): GraphEdgeDef[] {
    const edges: GraphEdgeDef[] = [];
    const byName = new Map<string, Component>();
    for (const c of components) byName.set(c.name, c);

    /** Resolve a raw source-level identifier to a (possibly namespaced) component. */
    const resolve = (raw: string, repoHint?: string): Component | undefined => {
      const direct = byName.get(raw);
      if (direct) return direct;
      if (repoHint) {
        const hinted = byName.get(`${raw}@${repoHint}`);
        if (hinted) return hinted;
      }
      for (const [key, comp] of byName) {
        if (baseName(key) === raw) return comp;
      }
      return undefined;
    };

    const seen = new Set<string>();
    const add = (source: string, target: string, type: string, protocol = "") => {
      if (!byName.has(source) && type !== "PERSISTS_TO") return;
      const key = `${source}|${type}|${target}|${protocol}`;
      if (seen.has(key) || source === target) return;
      seen.add(key);
      edges.push({ source, target, type, protocol });
    };

    /* ---------- synthetic DATABASE node ---------- */
    const entities = components.filter((c) => c.type === "ENTITY");
    if (entities.length > 0) {
      components.push({
        name: "conduit-db",
        type: "DATABASE",
        repo: "backend",
        file: "infrastructure/postgres (schema)",
        startLine: 1,
        endLine: 1,
        summary: "PostgreSQL database instance backing the RealWorld backend",
      });
      byName.set("conduit-db", components[components.length - 1]);
    }

    /* ---------- 1. frontend -> backend ---------- */
    const controllers = components.filter(
      (c) => c.type === "CONTROLLER" && (c.endpoints?.length ?? 0) > 0
    );
    for (const comp of components) {
      for (const call of comp.apiCalls ?? []) {
        const nCall = normalizePath(call.url);
        for (const ctrl of controllers) {
          for (const ep of ctrl.endpoints ?? []) {
            if (ep.method === call.method && normalizePath(ep.path) === nCall) {
              add(comp.name, ctrl.name, "CALLS_REMOTE", `${call.method} ${call.url}`);
            }
          }
        }
      }
    }

    /* ---------- 2. backend clients (Feign) ---------- */
    for (const client of components.filter((c) => c.type === "CLIENT")) {
      for (const ep of client.endpoints ?? []) {
        for (const ctrl of controllers) {
          for (const tep of ctrl.endpoints ?? []) {
            if (ep.method === tep.method && normalizePath(ep.path) === normalizePath(tep.path)) {
              add(client.name, ctrl.name, "CALLS_REMOTE", `${ep.method} ${tep.path}`);
            }
          }
        }
      }
    }

    /* ---------- 3. within-repo ---------- */
    for (const comp of components) {
      // INJECTS
      for (const dep of comp.injects ?? []) {
        const target = resolve(dep, comp.repo);
        if (target) add(comp.name, target.name, "INJECTS", "dependency injection");
      }

      // RENDERS
      for (const child of comp.children ?? []) {
        const target = resolve(child, comp.repo);
        if (target) add(comp.name, target.name, "RENDERS", "jsx");
      }
      if (comp.type === "ROUTE") {
        // routes captured in scanner stage were cleared; re-link via imports
        for (const imp of comp.imports ?? []) {
          const target = resolve(imp, comp.repo);
          if (target && target.type === "PAGE") add(comp.name, target.name, "RENDERS", "route");
        }
      }

      // MAPS_TO: repository -> entity (name matching: UserRepository -> User)
      if (comp.type === "REPOSITORY") {
        const stem = baseName(comp.name).replace(/Repository$|Mapper$/, "");
        for (const entity of entities) {
          const entityBase = baseName(entity.name);
          const singular = entityBase.replace(/s$/, "");
          if (stem === entityBase || stem === singular || entityBase.startsWith(stem)) {
            add(comp.name, entity.name, "MAPS_TO", entity.tableName || "");
          }
        }
      }

      // PERSISTS_TO: entity -> database
      if (comp.type === "ENTITY" && comp.tableName) {
        add(comp.name, "conduit-db", "PERSISTS_TO", `table: ${comp.tableName}`);
      }

      // state: READS / WRITES
      const usage = comp.stateUsage ?? [];
      if (usage.length > 0 && comp.type !== "STORE") {
        for (const u of usage) {
          if (u === "useSelector" || u.startsWith("state.")) {
            add(comp.name, "store", "READS_STATE", u.startsWith("state.") ? u.slice(6) : "useSelector");
          }
          if (u === "useDispatch" || u === "connect") {
            add(comp.name, "store", "WRITES_STATE", u === "connect" ? "mapDispatchToProps" : "dispatch");
          }
        }
        // link to concrete reducer stores named in selectors
        for (const u of usage) {
          if (u.startsWith("state.")) {
            const slice = u.slice(6);
            const target = resolve(slice, comp.repo);
            if (target && target.type === "STORE" && target.name !== comp.name) {
              add(comp.name, target.name, "READS_STATE", "selector");
            }
          }
        }
      }

      // CALLS_API: pages/components importing the api service module
      if (comp.type !== "API_SERVICE") {
        for (const imp of comp.imports ?? []) {
          const target = resolve(imp, comp.repo);
          if (target && target.type === "API_SERVICE" && target.name !== comp.name) {
            add(comp.name, target.name, "CALLS_API", "import");
          }
        }
      }

      // USES: general import traceability within repo
      for (const imp of comp.imports ?? []) {
        const target = resolve(imp, comp.repo);
        if (!target) continue;
        if (target.type === "API_SERVICE" || comp.type === "ROUTE") continue; // richer edges exist
        if (target.name === comp.name) continue;
        if ((comp.children ?? []).includes(imp)) continue; // already RENDERS
        add(comp.name, target.name, "USES", "import");
      }

      // BELONGS_TO: entity -> entity references
      if (comp.type === "ENTITY") {
        for (const ref of comp.references ?? []) {
          const target = resolve(ref, comp.repo);
          if (target && target.type === "ENTITY" && target.name !== comp.name) {
            add(comp.name, target.name, "BELONGS_TO", "foreign key");
          }
        }
      }
    }

    return edges;
  }
}

export const contractMatcher = new ContractMatcher();
