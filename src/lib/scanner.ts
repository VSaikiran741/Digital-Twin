import fs from "fs";
import path from "path";
import manifest, { RepoConfig, resolveRepoPath } from "./manifest";
import type { ApiCall, Component, Endpoint } from "@/types";

/* ------------------------------------------------------------------ */
/* File walking                                                        */
/* ------------------------------------------------------------------ */

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (manifest.excludePatterns.includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function lineOf(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text[i] === "\n") line++;
  }
  return line;
}

/** Match balanced braces starting at the first `{` at/after `fromIndex`. */
function braceMatchEnd(text: string, fromIndex: number): number {
  const start = text.indexOf("{", fromIndex);
  if (start === -1) return text.length;
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return text.length;
}

const totalLines = (text: string) => text.split("\n").length;

/* ------------------------------------------------------------------ */
/* JavaScript / TypeScript scanning                                    */
/* ------------------------------------------------------------------ */

const HTTP_FN_MAP: Record<string, string> = {
  get: "GET",
  post: "POST",
  put: "PUT",
  del: "DELETE",
  delete: "DELETE",
  patch: "PATCH",
};

function findEnclosingFunction(text: string, index: number): string {
  const before = text.slice(Math.max(0, index - 600), index);
  const patterns = [
    /(\w+)\s*:\s*\([^)]*\)\s*=>/g,
    /function\s+(\w+)\s*\(/g,
    /(\w+)\s*=\s*\([^)]*\)\s*=>/g,
  ];
  let name = "module";
  let bestPos = -1;
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    re.lastIndex = 0;
    while ((m = re.exec(before))) {
      if (m.index > bestPos) {
        bestPos = m.index;
        name = m[1];
      }
    }
  }
  return name;
}

function scanJsFile(repo: string, absPath: string, relPath: string): Component | null {
  const text = fs.readFileSync(absPath, "utf8");
  const lines = totalLines(text);
  const base = path.basename(relPath).replace(/\.[jt]sx?$/, "");

  /* imports */
  const imports: string[] = [];
  const importRe = /import\s+([^'";]+?)\s+from\s+['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = importRe.exec(text))) {
    if (!m[2].startsWith(".")) continue; // only local traceability edges
    const clause = m[1].trim();
    if (clause.startsWith("{")) {
      clause
        .replace(/[{}]/g, "")
        .split(",")
        .map((s) => s.trim().split(/\s+as\s+/).pop()!.trim())
        .filter(Boolean)
        .forEach((n) => imports.push(n));
    } else {
      const comma = clause.split(",");
      const def = comma[0].trim();
      if (def) imports.push(def);
      const named = clause.match(/\{([^}]*)\}/);
      if (named) {
        named[1]
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((n) => imports.push(n));
      }
    }
  }

  /* API calls */
  const apiCalls: ApiCall[] = [];
  const callRe = /(?:requests|client|axios|superagent)\.(get|post|put|delete|del|patch)\(\s*([`'"])([^`'"]+)\2/g;
  while ((m = callRe.exec(text))) {
    apiCalls.push({
      method: HTTP_FN_MAP[m[1].toLowerCase()],
      url: m[3],
      function: findEnclosingFunction(text, m.index),
    });
  }
  const fetchRe = /fetch\(\s*([`'"])([^`'"]+)\1[^)]{0,220}?\)/g;
  while ((m = fetchRe.exec(text))) {
    const methodMatch = /method:\s*['"`](\w+)['"`]/.exec(m[0]);
    apiCalls.push({
      method: (methodMatch ? methodMatch[1] : "GET").toUpperCase(),
      url: m[2],
      function: findEnclosingFunction(text, m.index),
    });
  }

  /* React component declaration */
  let name = base;
  let startLine = 1;
  let endLine = lines;
  const compRe = /(?:export\s+default\s+)?class\s+([A-Z]\w+)\s+extends\s+[\w.]*Component|function\s+([A-Z]\w+)\s*\(|(?:const|let|var)\s+([A-Z]\w+)\s*=\s*(?:\(|React\.)/;
  const compMatch = compRe.exec(text);
  let isComponent = false;
  if (compMatch) {
    const found = compMatch[1] || compMatch[2] || compMatch[3];
    if (found) {
      name = found;
      startLine = lineOf(text, compMatch.index);
      endLine = Math.min(lines, lineOf(text, braceMatchEnd(text, compMatch.index)));
      isComponent = true;
    }
  }

  const hasJSX = /<[A-Za-z][A-Za-z0-9.]*[\s/>]/.test(text) && /return|=>/.test(text);

  /* routes */
  const routes: string[] = [];
  const routeRe = /<Route[^>]*?component=\{(\w+)\}/g;
  while ((m = routeRe.exec(text))) routes.push(m[1]);

  /* children rendered (uppercase JSX tags that were imported) */
  const children = new Set<string>();
  const jsxRe = /<([A-Z][A-Za-z0-9]*)[\s/>]/g;
  while ((m = jsxRe.exec(text))) children.add(m[1]);

  /* state usage */
  const stateUsage = new Set<string>();
  for (const hook of ["useState", "useSelector", "useDispatch", "useContext", "connect", "createStore", "combineReducers"]) {
    if (new RegExp(`\\b${hook}\\s*\\(`).test(text)) stateUsage.add(hook);
  }
  const selRe = /state\s*\)\s*=>\s*state\.(\w+)/g;
  while ((m = selRe.exec(text))) stateUsage.add(`state.${m[1]}`);

  /* classification */
  let type: Component["type"];
  const isStore =
    /createStore|combineReducers|applyMiddleware/.test(text) ||
    /\/reducers?\//.test("/" + relPath) ||
    /\/store\//.test("/" + relPath);
  const isApiModule =
    apiCalls.length > 0 && !hasJSX && !isComponent
      ? true
      : apiCalls.length >= 3 && /agent|api|service|client/i.test(base) && !hasJSX;

  if (isStore) type = "STORE";
  else if (routes.length > 0) type = "ROUTE";
  else if (isApiModule) type = "API_SERVICE";
  else if (apiCalls.length > 0 && hasJSX) type = "COMPONENT"; // drift candidate
  else if (hasJSX || (isComponent && /return/.test(text))) type = "COMPONENT";
  else if (/^use[A-Z]/.test(base)) type = "STORE";
  else if (apiCalls.length > 0) type = hasJSX ? "COMPONENT" : "API_SERVICE";
  else if (/(^|\/)index\.[jt]sx?$/.test(relPath)) type = "ROUTE";
  else type = "MODULE";

  return {
    name,
    type,
    repo,
    file: relPath.replace(/\\/g, "/"),
    startLine,
    endLine,
    apiCalls,
    imports: [...new Set(imports)],
    stateUsage: [...stateUsage],
    children: [...children].filter((c) => imports.includes(c)),
    references: routes,
  };
}

/* ------------------------------------------------------------------ */
/* Java scanning                                                       */
/* ------------------------------------------------------------------ */

interface JavaClass {
  name: string;
  headerAnnotations: string[];
  slice: string;
  startLine: number;
  endLine: number;
}

const JAVA_TYPE_TOKENS = new Set([
  "String", "Integer", "Long", "Boolean", "List", "Set", "Map", "Optional",
  "UUID", "ResponseEntity", "Override", "SuppressWarnings", "Lazy",
]);

function extractJavaClasses(text: string): JavaClass[] {
  const out: JavaClass[] = [];
  const classRe = /(?:public\s+)?(?:final\s+)?(?:abstract\s+)?(class|interface|enum)\s+(\w+)(?:\s+extends\s+[\w<>\s,]+?)?(?:\s+implements\s+[\w<>\s,]+?)?\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = classRe.exec(text))) {
    const name = m[2];
    const start = m.index;
    // annotation block = contiguous annotation lines directly above the
    // class declaration (walk backwards, skipping blanks/comments)
    const linesUpTo = text.slice(0, start).split("\n");
    const annotationLines: string[] = [];
    for (let i = linesUpTo.length - 1; i >= 0; i--) {
      const line = linesUpTo[i].trim();
      if (line === "" || line.startsWith("//") || line.startsWith("*")) {
        if (annotationLines.length === 0) continue;
        break;
      }
      if (line.startsWith("@")) {
        annotationLines.unshift(line);
        continue;
      }
      break;
    }
    const headerAnnotations = annotationLines.flatMap((l) =>
      [...l.matchAll(/@(\w+)(?:\(([^()]*)\))?/g)].map((a) =>
        a[2] ? `@${a[1]}(${a[2]})` : `@${a[1]}`
      )
    );
    const end = braceMatchEnd(text, start);
    out.push({
      name,
      headerAnnotations,
      slice: text.slice(start, end + 1),
      startLine: lineOf(text, start),
      endLine: lineOf(text, end),
    });
  }
  return out;
}

function scanJavaFile(repo: string, absPath: string, relPath: string): Component | null {
  const text = fs.readFileSync(absPath, "utf8");
  const classes = extractJavaClasses(text);
  if (classes.length === 0) return null;

  const cls = classes[classes.length - 1]; // the top-level (last) declaration
  const ann = cls.headerAnnotations.join(" ");

  let type: Component["type"] | null = null;
  let tableName: string | undefined;
  if (/@(RestController|Controller)\b/.test(ann)) type = "CONTROLLER";
  else if (/@Service\b/.test(ann)) type = "SERVICE";
  else if (/@(Repository|Mapper)\b/.test(ann)) type = "REPOSITORY";
  else if (/@Entity\b/.test(ann)) type = "ENTITY";
  else if (/@Configuration\b/.test(ann)) type = "CONFIG";
  else if (/@FeignClient\b/.test(ann)) type = "CLIENT";
  else if (/extends\s+JpaRepository/.test(cls.slice.slice(0, 200))) type = "REPOSITORY";
  else if (/(Dto|Request|Response|Param|DTO)$/.test(cls.name)) type = "DTO";

  if (!type) return null;

  if (type === "ENTITY") {
    const t = /@Table\(\s*name\s*=\s*"(\w+)"/.exec(ann);
    if (t) tableName = t[1];
  }

  /* class-level base path */
  let basePath = "";
  const rm = /@RequestMapping\(\s*(?:value\s*=\s*)?"([^"]*)"/.exec(ann);
  if (rm) basePath = rm[1];

  /* endpoints from method-level mappings */
  const endpoints: Endpoint[] = [];
  const methodMapRe = /@(Get|Post|Put|Delete|Patch)Mapping(?:\(\s*(?:value\s*=\s*)?"([^"]*)"\s*\))?/g;
  let mm: RegExpExecArray | null;
  while ((mm = methodMapRe.exec(cls.slice))) {
    const subPath = mm[2] ?? "";
    const after = cls.slice.slice(mm.index, mm.index + 500);
    const sig = /public\s+([\w<>,.\s?]+?)\s+(\w+)\s*\(([^)]*)\)/.exec(after);
    let responseType = "";
    let requestType = "";
    let handler = "";
    if (sig) {
      handler = sig[2];
      responseType = sig[1].trim().replace(/^ResponseEntity</, "").replace(/>$/, "").trim();
      const rb = /@RequestBody\s+(\w+)/.exec(sig[3]);
      if (rb) requestType = rb[1];
    }
    const fullPath = (basePath + "/" + subPath).replace(/\/{2,}/g, "/").replace(/\/$/, "") || "/";
    endpoints.push({
      method: mm[1].toUpperCase(),
      path: fullPath,
      requestType: requestType || undefined,
      responseType: responseType || undefined,
      handler: handler || undefined,
    });
  }

  /* dependency injection: @Autowired fields + constructor params */
  const injects = new Set<string>();
  const autowiredFieldRe = /@Autowired\s+(?:(?:private|protected|public|final)\s+)*([A-Z]\w+)\s+\w+\s*;/g;
  while ((mm = autowiredFieldRe.exec(cls.slice))) injects.add(mm[1]);
  const ctorRe = new RegExp(`(?:public|protected)\\s+${cls.name}\\s*\\(([^)]*)\\)`);
  const ctor = ctorRe.exec(cls.slice);
  if (ctor) {
    ctor[1]
      .split(",")
      .map((p) => p.trim().replace(/@\w+\s*/g, ""))
      .map((p) => p.split(/\s+/)[0])
      .filter((t) => /^[A-Z]\w+$/.test(t) && !JAVA_TYPE_TOKENS.has(t))
      .forEach((t) => injects.add(t));
  }

  /* type references (entities referenced by other entities, etc.) */
  const references = new Set<string>();
  const refRe = /\b([A-Z][a-z]+[A-Za-z0-9]*)\b/g;
  while ((mm = refRe.exec(cls.slice))) {
    if (!JAVA_TYPE_TOKENS.has(mm[1]) && mm[1] !== cls.name) references.add(mm[1]);
  }

  return {
    name: cls.name,
    type,
    repo,
    file: relPath.replace(/\\/g, "/"),
    startLine: cls.startLine,
    endLine: cls.endLine,
    endpoints,
    injects: [...injects],
    tableName,
    references: [...references],
  };
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

function isSourceFile(file: string, lang: RepoConfig["language"]): boolean {
  if (lang === "java") return file.endsWith(".java");
  return /\.(js|jsx|ts|tsx)$/.test(file);
}

export function scanRepo(repo: RepoConfig): Component[] {
  const root = resolveRepoPath(repo);
  const files = walk(root).filter((f) => isSourceFile(f, repo.language));
  const components: Component[] = [];
  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, "/");
    try {
      const comp =
        repo.language === "java"
          ? scanJavaFile(repo.name, file, rel)
          : scanJsFile(repo.name, file, rel);
      if (comp) components.push(comp);
    } catch {
      /* a single bad file must not abort the scan */
    }
  }

  /* promote routed components to PAGE */
  const routed = new Set<string>();
  for (const c of components) {
    if (c.type === "ROUTE") (c.references ?? []).forEach((r) => routed.add(r));
  }
  for (const c of components) {
    if (routed.has(c.name) && c.type === "COMPONENT") {
      c.type = "PAGE";
    }
    if (c.type === "ROUTE") c.references = [];
  }
  return components;
}

export function scanAll(): Component[] {
  const all: Component[] = [];
  for (const repo of manifest.repositories) all.push(...scanRepo(repo));
  // disambiguate cross-repo name collisions (e.g. React <Comment/> vs the
  // JPA Comment entity) by namespacing both sides with their repo
  const counts = new Map<string, number>();
  for (const c of all) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
  for (const c of all) {
    if ((counts.get(c.name) ?? 0) > 1) c.name = `${c.name}@${c.repo}`;
  }
  return all;
}
