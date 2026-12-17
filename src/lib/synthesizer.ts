import type { RagContext } from "@/types";
import { analyzeSecurityBoundaries } from "./security";
import {
  getDriftViolations,
  loadComponents,
  loadEdges,
  type StoredComponent,
  type StoredEdge,
} from "./store";
import { tokenize } from "./vector";

/**
 * Grounded architecture answer synthesizer + optional LLM reasoning guardrail.
 * Deterministic evidence-first generation guarantees citation accuracy and
 * explicit "Insufficient evidence" refusals. When `GEMINI_API_KEY` is configured,
 * open-ended architectural questions can optionally invoke Gemini 2.0 Flash
 * constrained strictly to retrieved Graph-RAG nodes and verified `[file:line]`s.
 */

export interface SynthesisResult {
  answer: string;
  mentioned: string[];
  mode?: "grounded-synthesizer" | "gemini-graph-rag";
}

const GENERIC_TOPIC_WORDS = new Set([
  "flow", "explain", "trace", "chain", "step", "steps", "database", "frontend",
  "backend", "system", "app", "end", "endtoend", "e2e", "full", "everything",
  "changes", "changed", "change", "break", "breaks", "impact", "across",
  "between", "connections", "connection", "happen", "happens", "when",
]);

const cite = (c: StoredComponent) => `[${c.file}:${c.startLine}]`;
const camel = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();

function questionKeywords(question: string): string[] {
  return tokenize(question).filter((t) => !GENERIC_TOPIC_WORDS.has(t));
}

function findMentionedComponents(
  question: string,
  components: StoredComponent[]
): StoredComponent[] {
  const q = question.toLowerCase().replace(/[^a-z0-9]/g, "");
  const hits = components.filter((c) => {
    const n = c.name.toLowerCase();
    return n.length >= 4 && q.includes(n);
  });
  return hits.sort((a, b) => b.name.length - a.name.length);
}

function keywordHits(c: StoredComponent, keywords: string[]): number {
  if (keywords.length === 0) return 0;
  const hay = [
    camel(c.name),
    c.file.toLowerCase(),
    (c.summary ?? "").toLowerCase(),
    ...(c.payload.endpoints ?? []).map((e) => `${e.method} ${e.path}`.toLowerCase()),
    ...(c.payload.apiCalls ?? []).map((a) => `${a.method} ${a.url}`.toLowerCase()),
    c.payload.tableName ?? "",
  ].join(" ");
  let score = 0;
  for (const k of keywords) {
    const variants = k.endsWith("s") && k.length > 3 ? [k, k.slice(0, -1)] : [k];
    for (const v of variants) {
      if (hay.includes(v)) {
        score += c.name.toLowerCase() === v ? 4 : 1;
        break;
      }
    }
  }
  return score;
}

function blastLocal(
  edges: StoredEdge[],
  focal: string,
  maxDepth = 3
): Map<string, number> {
  const inbound = new Map<string, string[]>();
  for (const e of edges) {
    if (!inbound.has(e.target)) inbound.set(e.target, []);
    inbound.get(e.target)!.push(e.source);
  }
  const depth = new Map<string, number>([[focal, 0]]);
  const queue = [focal];
  while (queue.length) {
    const cur = queue.shift()!;
    const d = depth.get(cur)!;
    if (d >= maxDepth) continue;
    for (const src of inbound.get(cur) ?? []) {
      if (!depth.has(src)) {
        depth.set(src, d + 1);
        queue.push(src);
      }
    }
  }
  depth.delete(focal);
  return depth;
}

async function tryGroundedLlmReasoning(
  question: string,
  ctx: RagContext,
  fallback: SynthesisResult
): Promise<SynthesisResult | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || ctx.graphNodes.length === 0) return null;

  // Only engage open-ended LLM synthesis for refactor/why/review queries or fallback responses
  if (!/refactor|why|improve|security|suggest|review|how should|explain why/.test(question.toLowerCase())) {
    return null;
  }

  const allowedFiles = new Set(ctx.graphNodes.map((n) => n.file));
  const contextBlock = [
    "RETRIEVED COMPONENTS:",
    ...ctx.graphNodes
      .slice(0, 15)
      .map((n) => `- ${n.name} (${n.type}) [${n.file}:${n.startLine}]: ${n.summary}`),
    "",
    "RETRIEVED EDGES:",
    ...ctx.graphEdges
      .slice(0, 20)
      .map((e) => `- ${e.source} --${e.type}${e.protocol ? `(${e.protocol})` : ""}--> ${e.target}`),
  ].join("\n");

  const prompt = [
    "You are CodeContext AI, a codebase architecture assistant.",
    "Answer ONLY using the retrieved components and edges below.",
    "Cite every component claim using exact [file:line] format from the list.",
    "If the retrieved graph lacks evidence, reply: Insufficient evidence.",
    "",
    contextBlock,
    "",
    `Question: ${question}`,
  ].join("\n");

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 600 },
        }),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return null;

    // Grounding guardrail: ensure any cited file exists in retrieved graphNodes
    for (const m of text.matchAll(/\[([^\][\n]+?):(\d+)\]/g)) {
      if (!allowedFiles.has(m[1])) return null;
    }

    return {
      answer: text,
      mentioned: fallback.mentioned,
      mode: "gemini-graph-rag",
    };
  } catch {
    return null;
  }
}

export async function synthesizeAnswer(
  question: string,
  ctx: RagContext,
  options: { allowLlm?: boolean } = { allowLlm: true }
): Promise<SynthesisResult> {
  const result = await buildAnswer(question, ctx);
  if (options.allowLlm !== false && !result.answer.startsWith("**Insufficient evidence**")) {
    const llmResult = await tryGroundedLlmReasoning(question, ctx, result);
    if (llmResult) {
      return {
        ...llmResult,
        answer: llmResult.answer.replace(/@(frontend|backend)\b/g, "").replace(/\$\{[^}]+\}/g, "{:param}"),
      };
    }
  }
  return {
    answer: result.answer.replace(/@(frontend|backend)\b/g, "").replace(/\$\{[^}]+\}/g, "{:param}"),
    mentioned: result.mentioned,
    mode: "grounded-synthesizer",
  };
}

async function buildAnswer(
  question: string,
  ctx: RagContext
): Promise<SynthesisResult> {
  const [components, edges] = await Promise.all([loadComponents(), loadEdges()]);
  const byName = new Map(components.map((c) => [c.name, c]));
  const q = question.toLowerCase();
  const mentioned = new Set<string>();
  const lines: string[] = [];

  const edgesFrom = (name: string, type?: string) =>
    edges.filter((e) => e.source === name && (!type || e.type === type));
  const save = (c?: StoredComponent | null) => {
    if (c) mentioned.add(c.name);
    return c;
  };

  /* ------------------- intent: blast radius ------------------- */
  const mentionedComps = findMentionedComponents(question, components);
  if (/break|blast|impact|ripple|affect/.test(q)) {
    let focal: StoredComponent | undefined = mentionedComps[0];
    if (!focal && ctx.semanticChunks.length > 0) {
      focal = byName.get(ctx.semanticChunks[0].name) ?? undefined;
    }
    if (!focal) {
      return {
        answer: `**Insufficient evidence** — I could not identify which component you mean, and nothing in the retrieved context names a change candidate. Try naming a component exactly (e.g. "What breaks if UserApi changes?").`,
        mentioned: [],
      };
    }
    const tiers = blastLocal(edges, focal.name, 3);
    const byDepth = (d: number) =>
      [...tiers.entries()].filter(([, v]) => v === d).map(([k]) => k).sort();

    lines.push(
      `## Blast radius: **${focal.name}**`,
      ``,
      `${camel(focal.name)} is a ${focal.type} in \`${focal.repo}\` ${cite(focal)}. ` +
        `I walked the dependency graph backwards from it (callers of callers, depth ≤ 3):`,
      ``
    );
    const tiersLabel = [
      { d: 1, label: "Direct impact (depth 1)" },
      { d: 2, label: "Indirect impact (depth 2)" },
      { d: 3, label: "Transitive impact (depth 3)" },
    ];
    let total = 0;
    for (const t of tiersLabel) {
      const names = byDepth(t.d);
      total += names.length;
      lines.push(`**${t.label}** — ${names.length} component${names.length === 1 ? "" : "s"}`);
      for (const n of names.slice(0, 10)) {
        const c = save(byName.get(n));
        if (c) lines.push(`- **${n}** (${c.type}, ${c.repo}) ${cite(c)}`);
      }
      lines.push(``);
    }
    lines.push(`**Total: ${total} components would need re-verification if ${focal.name} changes.**`);
    if (total === 0) {
      lines.push(``, `No inbound callers were found — ${focal.name} is a leaf in the dependency direction, so a change is locally contained.`);
    }
    return { answer: lines.join("\n"), mentioned: [...mentioned] };
  }

  /* ------------------- intent: security boundaries ------------------- */
  if (/security|auth boundary|unprotected|permitall|public endpoint|jwt/.test(q)) {
    const sec = await analyzeSecurityBoundaries();
    if (sec.endpoints.length === 0) {
      return {
        answer: `**Insufficient evidence** — no controller endpoints or security configuration rules were found in the current scan.`,
        mentioned: [],
      };
    }
    lines.push(
      `## Security boundary audit`,
      `${sec.summary.totalEndpoints} endpoints analyzed: **${sec.summary.publicCount} public**, **${sec.summary.protectedCount} protected** (${sec.summary.highRiskCount} high risk).`,
      ``
    );
    for (const ep of sec.endpoints.slice(0, 8)) {
      const ctrl = components.find((c) => c.file === ep.file);
      if (ctrl) save(ctrl);
      lines.push(
        `- **[${ep.exposure} · ${ep.risk}]** \`${ep.method} ${ep.path}\` in **${ep.controller}** ${ctrl ? cite(ctrl) : ""} — ${ep.note}`
      );
    }
    return { answer: lines.join("\n"), mentioned: [...mentioned] };
  }

  /* ------------------- intent: drift / syntax / violations ------------------- */
  if (/drift|violat|smell|layer(ed|ing)? rule|clean architecture|syntax error|broken api|dto mismatch/.test(q)) {
    const allViolations = await getDriftViolations();
    const isSpecificSyntax = /syntax error|broken api|dto mismatch/.test(q);
    const filtered = isSpecificSyntax
      ? allViolations
      : allViolations.filter((v) => v.category === "ARCHITECTURE" || !v.category);

    if (filtered.length === 0) {
      lines.push(`## Architecture drift`, ``, `No drift detected — every layered-architecture rule passes against the current graph.`);
    } else {
      lines.push(`## Architecture diagnostics — ${filtered.length} finding${filtered.length === 1 ? "" : "s"}`, ``);
      for (const v of filtered) {
        lines.push(`- **[${v.severity}] ${v.rule}** — ${v.description} \`${v.file}\``);
        const compName = components.find((c) => v.file.startsWith(c.file));
        if (compName) save(compName);
      }
    }
    return { answer: lines.join("\n"), mentioned: [...mentioned] };
  }

  /* -------------- intent: entities / tables -------------- */
  if (/entit|table|schema|jpa|persistence map/.test(q)) {
    const entities = components.filter((c) => c.type === "ENTITY");
    const db = components.find((c) => c.type === "DATABASE");
    if (entities.length === 0) {
      return {
        answer: `**Insufficient evidence** — no persistence entities were discovered during the last scan of the backend repository.`,
        mentioned: [],
      };
    }
    lines.push(`## Persistence map`, `${entities.length} entities persist into **${db?.name ?? "the database"}**:`, ``);
    for (const e of entities) {
      save(e);
      const rels = edgesFrom(e.name, "BELONGS_TO")
        .map((x) => byName.get(x.target))
        .filter(Boolean) as StoredComponent[];
      rels.forEach((r) => save(r));
      lines.push(
        `- **${e.name}** → table \`${e.payload.tableName ?? "?"}\` ${cite(e)}` +
          (rels.length ? ` — belongs to ${rels.map((r) => `**${r.name}**`).join(", ")}` : "")
      );
    }
    const repos = components.filter((c) => c.type === "REPOSITORY");
    lines.push(``, `Repositories: ${repos.map((r) => { save(r); return `**${r.name}** ${cite(r)}`; }).join(", ")}.`);
    return { answer: lines.join("\n"), mentioned: [...mentioned] };
  }

  /* -------------- intent: frontend-backend connections -------------- */
  if (/connection|frontend.*back|back.*front|remote|boundary|cross/.test(q)) {
    const remote = edges.filter((e) => e.type === "CALLS_REMOTE");
    if (remote.length === 0) {
      return { answer: `**Insufficient evidence** — no HTTP contract matches were found between frontend API calls and backend endpoints.`, mentioned: [] };
    }
    lines.push(`## Frontend ⇄ backend contracts — ${remote.length} matched calls`, ``);
    for (const e of remote) {
      const src = save(byName.get(e.source));
      const tgt = save(byName.get(e.target));
      if (!src || !tgt) continue;
      const drift = src.type !== "API_SERVICE" ? " *(bypasses the API service layer)*" : "";
      lines.push(`- **${src.name}** ${cite(src)} ──\`${e.protocol}\`──▶ **${tgt.name}** ${cite(tgt)}${drift}`);
    }
    return { answer: lines.join("\n"), mentioned: [...mentioned] };
  }

  /* -------------- intent: which pages call the X api -------------- */
  if (/which pages|which components|who calls|what pages/.test(q)) {
    const keywords = questionKeywords(question);
    const matchedServices = components
      .filter((c) => c.type === "API_SERVICE")
      .map((c) => ({ c, s: keywordHits(c, keywords) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    const serviceNames = new Set(matchedServices.map((x) => x.c.name));
    const callers = components.filter(
      (c) =>
        (c.type === "PAGE" || c.type === "COMPONENT" || c.type === "ROUTE") &&
        edgesFrom(c.name, "CALLS_API").some((e) => serviceNames.size === 0 || serviceNames.has(e.target))
    );
    if (callers.length === 0) {
      return {
        answer: `**Insufficient evidence** — no frontend pages with traced API-service imports matched "${keywords.join(", ") || "that API"}".`,
        mentioned: [],
      };
    }
    lines.push(`## Pages & components calling the API layer`, ``);
    for (const c of callers.sort((a, b) => keywordHits(b, keywords) - keywordHits(a, keywords))) {
      save(c);
      const targets = edgesFrom(c.name, "CALLS_API")
        .map((e) => byName.get(e.target))
        .filter(Boolean) as StoredComponent[];
      targets.forEach(save);
      const calls = targets
        .flatMap((t) => t.payload.apiCalls ?? [])
        .filter((a) => keywords.length === 0 || keywords.some((k) => a.url.toLowerCase().includes(k)))
        .slice(0, 4);
      lines.push(
        `- **${c.name}** (${c.type}) ${cite(c)} calls ${targets.map((t) => `**${t.name}** ${cite(t)}`).join(", ")}` +
          (calls.length ? ` — ${calls.map((a) => `\`${a.method} ${a.url}\``).join(", ")}` : "")
      );
    }
    return { answer: lines.join("\n"), mentioned: [...mentioned] };
  }

  /* -------------- default: flow narrative across the stack -------------- */
  const keywords = questionKeywords(question);

  if (ctx.semanticChunks.length === 0) {
    return {
      answer:
        `**Insufficient evidence** — semantic retrieval over ${components.length} indexed components returned no matches for this question. ` +
        `Try referencing a concrete feature (login, articles, comments, profiles, favorites, tags) or a component by name.`,
      mentioned: [],
    };
  }

  const ranked = components
    .map((c) => ({ c, s: keywordHits(c, keywords) }))
    .sort((a, b) => b.s - a.s);
  const hasKeywordSignal = ranked[0]?.s > 0;

  const frontPool = ranked.filter((x) => x.s > 0 && x.c.repo === "frontend" && (x.c.type === "PAGE" || x.c.type === "COMPONENT"));
  const connected = frontPool.find(
    (x) => edgesFrom(x.c.name, "CALLS_API").length > 0 || edgesFrom(x.c.name, "CALLS_REMOTE").length > 0
  );
  const front = connected?.c ?? frontPool[0]?.c ?? byName.get(ctx.semanticChunks[0].name) ?? undefined;

  const topicLabel = keywords.slice(0, 3).join(" ") || camel(front?.name ?? "feature");

  if (front && (hasKeywordSignal || front.type === "PAGE" || front.type === "COMPONENT")) {
    save(front);
    lines.push(`## End-to-end flow: **${topicLabel}**`, ``);

    lines.push(
      `1. **${front.name}** (${front.type}, \`${front.repo}\`) ${cite(front)} — ${front.summary}.`
    );
    const slices = (front.payload.stateUsage ?? []).filter((u) => u.startsWith("state.")).map((u) => u.slice(6));
    if (slices.length > 0) {
      lines.push(`   - Reads redux slices ${slices.map((s) => `\`${s}\``).join(", ")} and dispatches actions into the store.`);
    }
    const rendered = (front.payload.children ?? [])
      .map((n) => byName.get(n))
      .filter(Boolean) as StoredComponent[];
    if (rendered.length > 0) {
      rendered.forEach(save);
      lines.push(`   - Renders ${rendered.map((r) => `**${r.name}** ${cite(r)}`).join(", ")}.`);
    }

    const apiTargets = edgesFrom(front.name, "CALLS_API")
      .map((e) => byName.get(e.target))
      .filter(Boolean) as StoredComponent[];
    let step = 2;
    const controllers: { ctrl: StoredComponent; protocol: string }[] = [];
    for (const svc of apiTargets) {
      save(svc);
      const relevantCalls = (svc.payload.apiCalls ?? []).filter(
        (a) => keywords.length === 0 || keywords.some((k) => a.url.toLowerCase().includes(k) || camel(a.function ?? "").includes(k))
      );
      const calls = relevantCalls.length > 0 ? relevantCalls : (svc.payload.apiCalls ?? []).slice(0, 3);
      lines.push(
        `${step}. **${svc.name}** (API service) ${cite(svc)} translates UI actions into HTTP:` +
          (calls.length ? "" : " (no direct endpoint matched the topic)")
      );
      for (const a of calls) {
        lines.push(`   - \`${a.method} ${a.url}\`${a.function ? ` via \`${a.function}()\`` : ""}`);
      }
      for (const e of edgesFrom(svc.name, "CALLS_REMOTE")) {
        const c = byName.get(e.target);
        if (!c) continue;
        if (keywords.length > 0 && !keywords.some((k) => e.protocol.toLowerCase().includes(k))) continue;
        if (!controllers.some((x) => x.ctrl.name === c.name)) controllers.push({ ctrl: c, protocol: e.protocol });
      }
      step++;
    }

    for (const e of edgesFrom(front.name, "CALLS_REMOTE")) {
      const c = byName.get(e.target);
      if (!c) continue;
      if (keywords.length > 0 && !keywords.some((k) => e.protocol.toLowerCase().includes(k) || c.file.toLowerCase().includes(k))) continue;
      if (!controllers.some((x) => x.ctrl.name === c.name)) {
        controllers.push({ ctrl: c, protocol: e.protocol });
        lines.push(
          `${step}. **${front.name}** bypasses the API service layer with a raw \`${e.protocol}\` call (drift: \`API_LAYER_BYPASS\`).`
        );
        step++;
      }
    }

    for (const { ctrl, protocol } of controllers.slice(0, 2)) {
      save(ctrl);
      const ep = (ctrl.payload.endpoints ?? []).find(
        (e) => (protocol.includes(`${e.method} `) && protocol.includes(e.path.replace(/^\/?api\//, "/"))) || protocol.includes(e.path)
      );
      lines.push(
        `${step}. **${ctrl.name}** (controller) ${cite(ctrl)} receives \`${protocol}\`` +
          (ep?.requestType ? `, deserializes **${ep.requestType}**` : "") +
          (ep?.responseType ? `, returns **${ep.responseType}**` : "") +
          `.`
      );
      step++;
      for (const inj of edgesFrom(ctrl.name, "INJECTS").map((e) => byName.get(e.target)).filter(Boolean) as StoredComponent[]) {
        save(inj);
        lines.push(`   - delegates to **${inj.name}** (${inj.type}) ${cite(inj)}`);
        for (const repoEdge of edgesFrom(inj.name, "INJECTS").map((e) => byName.get(e.target)).filter(Boolean) as StoredComponent[]) {
          save(repoEdge);
          lines.push(`     └─ which injects **${repoEdge.name}** (${repoEdge.type}) ${cite(repoEdge)}`);
          for (const ent of edgesFrom(repoEdge.name, "MAPS_TO").map((e) => byName.get(e.target)).filter(Boolean) as StoredComponent[]) {
            save(ent);
            lines.push(`       └─ mapped to entity **${ent.name}** → table \`${ent.payload.tableName}\` ${cite(ent)}`);
            for (const persisted of edgesFrom(ent.name, "PERSISTS_TO").map((e) => byName.get(e.target)).filter(Boolean) as StoredComponent[]) {
              save(persisted);
              lines.push(`         └─ persisted in **${persisted.name}**`);
            }
          }
        }
      }
    }

    if (controllers.length === 0 && apiTargets.length === 0) {
      lines.push(``, `No traced path from ${front.name} to the backend was found in the graph — this topic appears frontend-local.`);
    }

    return { answer: lines.join("\n"), mentioned: [...mentioned] };
  }

  lines.push(`## What the graph says`, ``);
  const top = ctx.semanticChunks.slice(0, 5);
  for (const hit of top) {
    const c = byName.get(hit.name);
    if (!c) continue;
    save(c);
    lines.push(`- **${c.name}** (${c.type}, \`${c.repo}\`) ${cite(c)} — ${c.summary}`);
  }
  const relEdges = ctx.graphEdges.slice(0, 8);
  if (relEdges.length > 0) {
    lines.push(``, `Related architecture edges:`);
    for (const e of relEdges) {
      lines.push(`- **${e.source}** ──${e.type}${e.protocol ? ` \`${e.protocol}\`` : ""}──▶ **${e.target}**`);
      save(byName.get(e.source));
      save(byName.get(e.target));
    }
  }
  return { answer: lines.join("\n"), mentioned: [...mentioned] };
}
