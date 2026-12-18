import fs from "fs";
import path from "path";
import ts from "typescript";
import manifest, { resolveRepoPath, type RepoConfig } from "./manifest";
import type { ApiCall, Component, Endpoint, SyntaxDiagnostic } from "@/types";

/* ------------------------------------------------------------------ */
/* File walking (Breadth-First Search with noise & depth guardrails)   */
/* ------------------------------------------------------------------ */

const EXCLUDED_DIRS = new Set(manifest.excludePatterns);
const PRIORITY_DIRS = new Set([
  "src",
  "app",
  "pages",
  "components",
  "api",
  "controllers",
  "services",
  "repositories",
  "models",
  "entities",
  "reducers",
  "store",
  "main",
  "routers",
  "routes",
  "schemas",
]);

function isExcludedFile(fileName: string, fullPath: string): boolean {
  if (manifest.excludeFilePatterns.some((re) => re.test(fileName))) return true;
  try {
    if (fs.statSync(fullPath).size > manifest.maxFileBytes) return true;
  } catch {
    return true;
  }
  return false;
}

/**
 * Traverse a repository root using Breadth-First Search (level-by-level) so
 * top-level architectural modules are discovered before deeply nested folders,
 * while filtering out hidden/vendor/test/generated noise and respecting caps.
 */
function walkBfs(
  rootDir: string,
  acceptFile: (filePath: string, fileName: string) => boolean
): string[] {
  if (!fs.existsSync(rootDir)) return [];

  const out: string[] = [];
  const queue: { dir: string; depth: number }[] = [{ dir: rootDir, depth: 0 }];
  let head = 0;

  while (head < queue.length && out.length < manifest.maxFilesPerRepo) {
    const { dir, depth } = queue[head++];
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    const subDirs: fs.Dirent[] = [];
    for (const entry of entries) {
      if (entry.name.startsWith(".") || EXCLUDED_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth < manifest.maxScanDepth) subDirs.push(entry);
      } else if (entry.isFile()) {
        if (acceptFile(full, entry.name) && !isExcludedFile(entry.name, full)) {
          out.push(full);
          if (out.length >= manifest.maxFilesPerRepo) break;
        }
      }
    }

    subDirs.sort((a, b) => {
      const aPri = PRIORITY_DIRS.has(a.name) ? 0 : 1;
      const bPri = PRIORITY_DIRS.has(b.name) ? 0 : 1;
      return aPri - bPri || a.name.localeCompare(b.name);
    });

    for (const sub of subDirs) {
      queue.push({ dir: path.join(dir, sub.name), depth: depth + 1 });
    }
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
/* JavaScript / TypeScript / NestJS / React AST scanning               */
/* ------------------------------------------------------------------ */

const HTTP_FN_MAP: Record<string, string> = {
  get: "GET",
  post: "POST",
  put: "PUT",
  del: "DELETE",
  delete: "DELETE",
  patch: "PATCH",
};

function scriptKindFor(file: string): ts.ScriptKind {
  if (file.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (file.endsWith(".ts")) return ts.ScriptKind.TS;
  if (file.endsWith(".jsx")) return ts.ScriptKind.JSX;
  return ts.ScriptKind.JS;
}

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

function extractObjectLiteralKeys(node: ts.Node): string[] {
  const keys: string[] = [];
  if (ts.isObjectLiteralExpression(node)) {
    // Unwrap single envelope objects like { user: { username, email, password } }
    if (node.properties.length === 1) {
      const only = node.properties[0];
      if (ts.isPropertyAssignment(only) && ts.isObjectLiteralExpression(only.initializer)) {
        return extractObjectLiteralKeys(only.initializer);
      }
      // Bare variable wrapper e.g. { user } / { article } carries no inline DTO fields
      if (ts.isShorthandPropertyAssignment(only)) {
        return [];
      }
    }
    for (const prop of node.properties) {
      if (ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop)) {
        const keyName = prop.name.getText();
        if (keyName) keys.push(keyName.replace(/['"]/g, ""));
      }
    }
  }
  return keys;
}

/**
 * Parse JavaScript / TypeScript / JSX / TSX using the TypeScript Compiler API.
 * Collects AST imports, React/NestJS structures, API call payload keys,
 * real parse diagnostics (syntax errors), and static logic warnings.
 */
export function scanJsText(repo: string, relPath: string, text: string): Component | null {
  const normalizedRel = relPath.replace(/\\/g, "/");
  const lines = totalLines(text);
  const base = path.basename(relPath).replace(/\.[jt]sx?$/, "");
  const sourceFile = ts.createSourceFile(
    normalizedRel,
    text,
    ts.ScriptTarget.Latest,
    true,
    scriptKindFor(normalizedRel)
  );

  /* 1. Real AST Syntax Diagnostics */
  const rawDiags =
    (sourceFile as unknown as { parseDiagnostics?: ts.Diagnostic[] }).parseDiagnostics ?? [];
  const syntaxDiagnostics: SyntaxDiagnostic[] = rawDiags.slice(0, 15).map((d) => {
    const start = d.start ?? 0;
    const pos = sourceFile.getLineAndCharacterOfPosition(start);
    return {
      file: normalizedRel,
      line: pos.line + 1,
      column: pos.character + 1,
      message: ts.flattenDiagnosticMessageText(d.messageText, " "),
      severity: "HIGH",
      language: /\.tsx?$/.test(normalizedRel) ? "TypeScript" : "JavaScript",
    };
  });

  /* 2. AST Extraction: imports, NestJS decorators, logic warnings, payload keys */
  const imports: string[] = [];
  const children = new Set<string>();
  const logicWarnings: { line: number; rule: string; message: string }[] = [];
  const payloadKeys = new Set<string>();
  const nestInjects = new Set<string>();
  const nestEndpoints: Endpoint[] = [];
  const securityAnnotations: string[] = [];
  const astApiCalls: ApiCall[] = [];
  let nestRole: Component["type"] | null = null;
  let nestClassName = "";
  let nestStartLine = 1;
  let nestEndLine = lines;
  let nestBasePath = "";

  const visit = (node: ts.Node) => {
    // Local ES imports
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const mod = node.moduleSpecifier.text;
      if (mod.startsWith(".") && node.importClause) {
        if (node.importClause.name) imports.push(node.importClause.name.text);
        if (node.importClause.namedBindings) {
          if (ts.isNamedImports(node.importClause.namedBindings)) {
            for (const el of node.importClause.namedBindings.elements) {
              imports.push(el.name.text);
            }
          } else if (ts.isNamespaceImport(node.importClause.namedBindings)) {
            imports.push(node.importClause.namedBindings.name.text);
          }
        }
      }
    }

    // Static logic check: unreachable statements after return/throw in a Block
    if (ts.isBlock(node)) {
      let terminatedAt: number | null = null;
      for (const stmt of node.statements) {
        if (terminatedAt !== null) {
          if (!ts.isFunctionDeclaration(stmt)) {
            const pos = sourceFile.getLineAndCharacterOfPosition(stmt.getStart(sourceFile));
            logicWarnings.push({
              line: pos.line + 1,
              rule: "UNREACHABLE_CODE",
              message: `Unreachable statement after return/throw at line ${terminatedAt}.`,
            });
          }
          break;
        }
        if (ts.isReturnStatement(stmt) || ts.isThrowStatement(stmt)) {
          terminatedAt = sourceFile.getLineAndCharacterOfPosition(stmt.getStart(sourceFile)).line + 1;
        }
      }
    }

    // Static logic check: empty catch blocks
    if (ts.isCatchClause(node) && node.block.statements.length === 0) {
      const pos = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      logicWarnings.push({
        line: pos.line + 1,
        rule: "EMPTY_CATCH",
        message: "Empty catch block silently swallows runtime exceptions.",
      });
    }

    // NestJS / TypeORM decorator detection on classes
    if (ts.isClassDeclaration(node) && node.name) {
      const decs = ts.canHaveDecorators(node) ? ts.getDecorators(node) ?? [] : [];
      for (const dec of decs) {
        const decText = dec.expression.getText(sourceFile);
        if (decText.startsWith("Controller")) {
          nestRole = "CONTROLLER";
          nestClassName = node.name.text;
          nestStartLine = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
          nestEndLine = sourceFile.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
          const m = /^Controller\(\s*['"`]([^'"`]*)['"`]\s*\)/.exec(decText);
          if (m) nestBasePath = m[1];
        } else if (decText.startsWith("Injectable") && !nestRole) {
          nestRole = "SERVICE";
          nestClassName = node.name.text;
          nestStartLine = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
          nestEndLine = sourceFile.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
        } else if (decText.startsWith("Entity")) {
          nestRole = "ENTITY";
          nestClassName = node.name.text;
        } else if (decText.startsWith("UseGuards")) {
          securityAnnotations.push(decText);
        }
      }

      if (nestRole) {
        for (const member of node.members) {
          if (ts.isConstructorDeclaration(member)) {
            for (const p of member.parameters) {
              if (p.type && ts.isTypeReferenceNode(p.type)) {
                nestInjects.add(p.type.typeName.getText(sourceFile));
              }
            }
          }
          if (ts.isMethodDeclaration(member)) {
            const mDecs = ts.canHaveDecorators(member) ? ts.getDecorators(member) ?? [] : [];
            for (const md of mDecs) {
              const dt = md.expression.getText(sourceFile);
              const hm = /^(Get|Post|Put|Delete|Patch)\(\s*(?:['"`]([^'"`]*)['"`])?\s*\)/.exec(dt);
              if (hm) {
                const full = ("/" + nestBasePath + "/" + (hm[2] ?? ""))
                  .replace(/\/{2,}/g, "/")
                  .replace(/\/$/, "") || "/";
                nestEndpoints.push({
                  method: hm[1].toUpperCase(),
                  path: full,
                  handler: member.name.getText(sourceFile),
                });
              }
              if (dt.startsWith("UseGuards")) securityAnnotations.push(dt);
            }
          }
        }
      }
    }

    // Object literal payload keys inside HTTP calls / form submit handlers
    if (ts.isCallExpression(node)) {
      const exprText = node.expression.getText(sourceFile);
      const httpMatch = /(?:requests|client|axios|superagent)\.(get|post|put|delete|del|patch)$/.exec(exprText);
      const callLine = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
      if (httpMatch && node.arguments.length >= 1) {
        const keys = node.arguments.length >= 2 ? extractObjectLiteralKeys(node.arguments[1]) : [];
        keys.forEach((k) => payloadKeys.add(k));
        const arg0 = node.arguments[0];
        let url = "";
        if (ts.isStringLiteral(arg0) || ts.isNoSubstitutionTemplateLiteral(arg0)) {
          url = arg0.text;
        } else if (ts.isTemplateExpression(arg0)) {
          url = sourceFile.text.slice(arg0.getStart(sourceFile) + 1, arg0.getEnd() - 1);
        }
        if (url) {
          astApiCalls.push({
            method: HTTP_FN_MAP[httpMatch[1].toLowerCase()],
            url,
            function: findEnclosingFunction(text, node.getStart(sourceFile)),
            line: callLine,
            payloadKeys: keys.length > 0 ? keys : undefined,
          });
        }
      } else if (/\.(post|put|patch)\b/.test(exprText) && node.arguments.length >= 2) {
        extractObjectLiteralKeys(node.arguments[1]).forEach((k) => payloadKeys.add(k));
      }
    }

    // JSX rendered tags
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(sourceFile);
      if (/^[A-Z]/.test(tag)) children.add(tag);
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);

  /* CommonJS require fallback in case import declarations aren't used */
  if (imports.length === 0) {
    const reqRe = /(?:const|let|var)\s+(\w+)\s*=\s*require\(\s*['"](\.[^'"]+)['"]\s*\)/g;
    let rm: RegExpExecArray | null;
    while ((rm = reqRe.exec(text))) imports.push(rm[1]);
  }

  /* API calls */
  const apiCalls: ApiCall[] = [...astApiCalls];
  const seenCallKeys = new Set(astApiCalls.map((c) => `${c.method}|${c.url}|${c.line ?? 0}`));
  const callRe = /(?:requests|client|axios|superagent)\.(get|post|put|delete|del|patch)\(\s*([`'"])([^`'"]+)\2/g;
  let m: RegExpExecArray | null;
  while ((m = callRe.exec(text))) {
    const method = HTTP_FN_MAP[m[1].toLowerCase()];
    const url = m[3];
    const line = lineOf(text, m.index);
    const key = `${method}|${url}|${line}`;
    if (!seenCallKeys.has(key)) {
      seenCallKeys.add(key);
      apiCalls.push({
        method,
        url,
        function: findEnclosingFunction(text, m.index),
        line,
      });
    }
  }
  const fetchRe = /fetch\(\s*([`'"])([^`'"]+)\1[^)]{0,220}?\)/g;
  while ((m = fetchRe.exec(text))) {
    const methodMatch = /method:\s*['"`](\w+)['"`]/.exec(m[0]);
    apiCalls.push({
      method: (methodMatch ? methodMatch[1] : "GET").toUpperCase(),
      url: m[2],
      function: findEnclosingFunction(text, m.index),
      line: lineOf(text, m.index),
    });
  }

  /* React component declaration */
  let name = nestClassName || base;
  let startLine = nestStartLine;
  let endLine = nestEndLine;
  const compRe = /(?:export\s+default\s+)?class\s+([A-Z]\w+)\s+extends\s+[\w.]*Component|function\s+([A-Z]\w+)\s*\(|(?:const|let|var)\s+([A-Z]\w+)\s*=\s*(?:\(|React\.)/;
  const compMatch = compRe.exec(text);
  let isComponent = false;
  if (compMatch && !nestRole) {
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
    /\/reducers?\//.test("/" + normalizedRel) ||
    /\/store\//.test("/" + normalizedRel);
  const isApiModule =
    apiCalls.length > 0 && !hasJSX && !isComponent
      ? true
      : apiCalls.length >= 3 && /agent|api|service|client/i.test(base) && !hasJSX;

  if (nestRole) type = nestRole;
  else if (isStore) type = "STORE";
  else if (routes.length > 0) type = "ROUTE";
  else if (isApiModule) type = "API_SERVICE";
  else if (apiCalls.length > 0 && hasJSX) type = "COMPONENT"; // drift candidate
  else if (hasJSX || (isComponent && /return/.test(text))) type = "COMPONENT";
  else if (/^use[A-Z]/.test(base)) type = "STORE";
  else if (apiCalls.length > 0) type = hasJSX ? "COMPONENT" : "API_SERVICE";
  else if (/(^|\/)index\.[jt]sx?$/.test(normalizedRel)) type = "ROUTE";
  else type = "MODULE";

  return {
    name,
    type,
    repo,
    file: normalizedRel,
    startLine,
    endLine,
    endpoints: nestEndpoints.length > 0 ? nestEndpoints : undefined,
    apiCalls,
    injects: nestInjects.size > 0 ? [...nestInjects] : undefined,
    imports: [...new Set(imports)],
    stateUsage: [...stateUsage],
    children: [...children].filter((c) => imports.includes(c)),
    references: routes,
    payloadKeys: payloadKeys.size > 0 ? [...payloadKeys] : undefined,
    syntaxDiagnostics: syntaxDiagnostics.length > 0 ? syntaxDiagnostics : undefined,
    logicWarnings: logicWarnings.length > 0 ? logicWarnings : undefined,
    securityAnnotations: securityAnnotations.length > 0 ? securityAnnotations : undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Java scanning + structural syntax verification                       */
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

/**
 * Lightweight lexical Java syntax validator checking unmatched delimiters
 * (`{ } ( ) [ ]`), unterminated strings, and unclosed block comments.
 */
export function checkJavaSyntax(relPath: string, text: string): SyntaxDiagnostic[] {
  const diags: SyntaxDiagnostic[] = [];
  const stack: { ch: string; line: number; col: number }[] = [];
  const pairs: Record<string, string> = { "}": "{", ")": "(", "]": "[" };

  let line = 1;
  let col = 0;
  let inLineComment = false;
  let inBlockComment = false;
  let blockCommentStartLine = 1;
  let inString: '"' | "'" | null = null;
  let stringStartLine = 1;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    col++;

    if (ch === "\n") {
      if (inString) {
        diags.push({
          file: relPath,
          line: stringStartLine,
          column: col,
          message: `Unterminated ${inString === '"' ? "string" : "character"} literal.`,
          severity: "HIGH",
          language: "Java",
        });
        inString = null;
      }
      inLineComment = false;
      line++;
      col = 0;
      continue;
    }

    if (inLineComment) continue;
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i++;
        col++;
      }
      continue;
    }

    if (inString) {
      if (ch === "\\") {
        i++;
        col++;
        continue;
      }
      if (ch === inString) inString = null;
      continue;
    }

    if (ch === "/" && next === "/") {
      inLineComment = true;
      i++;
      col++;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      blockCommentStartLine = line;
      i++;
      col++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = ch;
      stringStartLine = line;
      continue;
    }

    if (ch === "{" || ch === "(" || ch === "[") {
      stack.push({ ch, line, col });
    } else if (ch === "}" || ch === ")" || ch === "]") {
      const top = stack[stack.length - 1];
      if (!top || top.ch !== pairs[ch]) {
        diags.push({
          file: relPath,
          line,
          column: col,
          message: `Unexpected closing '${ch}'${top ? ` (expected match for '${top.ch}' at line ${top.line})` : ""}.`,
          severity: "HIGH",
          language: "Java",
        });
        if (diags.length >= 10) return diags;
      } else {
        stack.pop();
      }
    }
  }

  if (inBlockComment) {
    diags.push({
      file: relPath,
      line: blockCommentStartLine,
      column: 1,
      message: "Unterminated block comment '/*'.",
      severity: "HIGH",
      language: "Java",
    });
  }
  if (stack.length > 0 && diags.length < 10) {
    const unclosed = stack[stack.length - 1];
    diags.push({
      file: relPath,
      line: unclosed.line,
      column: unclosed.col,
      message: `Unclosed delimiter '${unclosed.ch}'.`,
      severity: "HIGH",
      language: "Java",
    });
  }

  return diags;
}

function extractJavaClasses(text: string): JavaClass[] {
  const out: JavaClass[] = [];
  const classRe = /(?:public\s+)?(?:final\s+)?(?:abstract\s+)?(class|interface|enum)\s+(\w+)(?:\s+extends\s+[\w<>\s,]+?)?(?:\s+implements\s+[\w<>\s,]+?)?\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = classRe.exec(text))) {
    const name = m[2];
    const start = m.index;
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

export function scanJavaText(repo: string, relPath: string, text: string): Component | null {
  const normalizedRel = relPath.replace(/\\/g, "/");
  const syntaxDiagnostics = checkJavaSyntax(normalizedRel, text);
  const classes = extractJavaClasses(text);
  if (classes.length === 0) {
    if (syntaxDiagnostics.length > 0) {
      return {
        name: path.basename(relPath).replace(/\.java$/, ""),
        type: "MODULE",
        repo,
        file: normalizedRel,
        startLine: 1,
        endLine: totalLines(text),
        syntaxDiagnostics,
      };
    }
    return null;
  }

  const cls = classes[classes.length - 1];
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

  if (!type) {
    if (syntaxDiagnostics.length > 0) {
      return {
        name: cls.name,
        type: "MODULE",
        repo,
        file: normalizedRel,
        startLine: cls.startLine,
        endLine: cls.endLine,
        syntaxDiagnostics,
      };
    }
    return null;
  }

  if (type === "ENTITY") {
    const t = /@Table\(\s*name\s*=\s*"(\w+)"/.exec(ann);
    if (t) tableName = t[1];
  }

  let basePath = "";
  const rm = /@RequestMapping\(\s*(?:value\s*=\s*)?"([^"]*)"/.exec(ann);
  if (rm) basePath = rm[1];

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

  /* DTO / Entity fields */
  const fields: string[] = [];
  if (type === "DTO" || type === "ENTITY") {
    const fieldRe = /(?:private|protected|public)\s+[\w<>]+\s+(\w+)\s*(?:=|;)/g;
    while ((mm = fieldRe.exec(cls.slice))) fields.push(mm[1]);
  }

  /* security annotations inside controller/config */
  const securityAnnotations: string[] = [];
  const secRe = /@(PreAuthorize|Secured|RolesAllowed)\([^)]*\)/g;
  while ((mm = secRe.exec(text))) securityAnnotations.push(mm[0]);

  const references = new Set<string>();
  const refRe = /\b([A-Z][a-z]+[A-Za-z0-9]*)\b/g;
  while ((mm = refRe.exec(cls.slice))) {
    if (!JAVA_TYPE_TOKENS.has(mm[1]) && mm[1] !== cls.name) references.add(mm[1]);
  }

  return {
    name: cls.name,
    type,
    repo,
    file: normalizedRel,
    startLine: cls.startLine,
    endLine: cls.endLine,
    endpoints,
    injects: [...injects],
    tableName,
    fields: fields.length > 0 ? fields : undefined,
    references: [...references],
    syntaxDiagnostics: syntaxDiagnostics.length > 0 ? syntaxDiagnostics : undefined,
    securityAnnotations: securityAnnotations.length > 0 ? securityAnnotations : undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Python (FastAPI / Flask / Django / SQLAlchemy) scanning             */
/* ------------------------------------------------------------------ */

export function scanPythonText(repo: string, relPath: string, text: string): Component | null {
  const normalizedRel = relPath.replace(/\\/g, "/");
  const lines = totalLines(text);
  const base = path.basename(relPath, ".py");
  if (base === "__init__") return null;

  const endpoints: Endpoint[] = [];
  const injects = new Set<string>();
  const imports = new Set<string>();
  const fields: string[] = [];
  const securityAnnotations: string[] = [];
  let tableName: string | undefined;

  let prefix = "";
  const prefixRe = /APIRouter\(\s*[^)]*prefix\s*=\s*['"]([^'"]+)['"]/;
  const pm = prefixRe.exec(text);
  if (pm) prefix = pm[1];

  const routeRe = /@(?:app|router)\.(get|post|put|delete|patch)\(\s*['"]([^'"]+)['"][^)]*\)\s*(?:async\s+)?def\s+(\w+)/g;
  let m: RegExpExecArray | null;
  while ((m = routeRe.exec(text))) {
    const full = (prefix + "/" + m[2]).replace(/\/{2,}/g, "/").replace(/\/$/, "") || "/";
    endpoints.push({ method: m[1].toUpperCase(), path: full, handler: m[3] });
  }

  const depRe = /Depends\(\s*(\w+)\s*\)/g;
  while ((m = depRe.exec(text))) {
    injects.add(m[1]);
    if (/auth|user|token|jwt|security/i.test(m[1])) {
      securityAnnotations.push(`Depends(${m[1]})`);
    }
  }

  const impRe = /from\s+[\w.]+\s+import\s+([^\n]+)/g;
  while ((m = impRe.exec(text))) {
    m[1]
      .split(",")
      .map((s) => s.trim().split(/\s+as\s+/)[0])
      .filter((s) => /^[A-Za-z_]\w+$/.test(s))
      .forEach((s) => imports.add(s));
  }

  const tableRe = /__tablename__\s*=\s*['"](\w+)['"]/;
  const tm = tableRe.exec(text);
  if (tm) tableName = tm[1];

  const classRe = /class\s+(\w+)\s*\(([^)]*)\)\s*:/g;
  const cm = classRe.exec(text);
  let name = base;
  let type: Component["type"] = "MODULE";

  if (endpoints.length > 0) {
    type = "CONTROLLER";
  } else if (cm) {
    name = cm[1];
    const bases = cm[2];
    if (/BaseModel|Schema/.test(bases) || /(Schema|Request|Response|DTO)$/i.test(name)) {
      type = "DTO";
    } else if (/Base|Model/.test(bases) || tableName) {
      type = "ENTITY";
      if (!tableName) tableName = name.toLowerCase() + "s";
    } else if (/Service/i.test(name) || /\/services?\//.test("/" + normalizedRel)) {
      type = "SERVICE";
    } else if (/Repository|Repo|DAO/i.test(name) || /\/repositor/.test("/" + normalizedRel)) {
      type = "REPOSITORY";
    }
  } else if (/\/services?\//.test("/" + normalizedRel)) {
    type = "SERVICE";
  } else if (/\/repositor/.test("/" + normalizedRel)) {
    type = "REPOSITORY";
  }

  if (type === "DTO" || type === "ENTITY") {
    const pyFieldRe = /^\s{4}(\w+)\s*:\s*[\w\[\], |]+/gm;
    while ((m = pyFieldRe.exec(text))) {
      if (!m[1].startsWith("_")) fields.push(m[1]);
    }
  }

  return {
    name,
    type,
    repo,
    file: normalizedRel,
    startLine: 1,
    endLine: lines,
    endpoints: endpoints.length > 0 ? endpoints : undefined,
    injects: injects.size > 0 ? [...injects] : undefined,
    imports: imports.size > 0 ? [...imports] : undefined,
    tableName,
    fields: fields.length > 0 ? fields : undefined,
    securityAnnotations: securityAnnotations.length > 0 ? securityAnnotations : undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

function isSourceFile(file: string, lang: RepoConfig["language"]): boolean {
  if (lang === "java") return file.endsWith(".java");
  if (lang === "python") return file.endsWith(".py");
  return /\.(js|jsx|ts|tsx)$/.test(file);
}

/** Discover source files in a repository via bounded, noise-filtered BFS. */
export function collectRepoFiles(repo: RepoConfig): string[] {
  const root = resolveRepoPath(repo);
  return walkBfs(root, (_full, name) => isSourceFile(name, repo.language));
}

export function scanRepo(repo: RepoConfig): Component[] {
  const root = resolveRepoPath(repo);
  const files = collectRepoFiles(repo);
  const components: Component[] = [];
  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, "/");
    try {
      const text = fs.readFileSync(file, "utf8");
      const comp =
        repo.language === "java"
          ? scanJavaText(repo.name, rel, text)
          : repo.language === "python"
            ? scanPythonText(repo.name, rel, text)
            : scanJsText(repo.name, rel, text);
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
  const counts = new Map<string, number>();
  for (const c of all) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
  for (const c of all) {
    if ((counts.get(c.name) ?? 0) > 1) c.name = `${c.name}@${c.repo}`;
  }
  return all;
}
