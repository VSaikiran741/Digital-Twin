# CodeContext AI v2: A Human-Supervised Software Architecture Digital Twin Using Hybrid Graph-RAG, Cross-Stack Contract Diagnostics, and Weighted Blast-Radius Simulation

**Authors:** `[Author 1]`, `[Author 2]`, `[Author 3]`, `[Author 4]`  
**Affiliation:** Department of Computer Science and Engineering, Gokaraju Rangaraju Institute of Engineering and Technology, Hyderabad, India  

---

## Abstract

Modern web applications decouple frontend clients and backend services across separate repositories, yet developer tools remain fragmented across isolated static linters, dependency visualizers, and vector-only retrieval-augmented generation (RAG) chatbots. Single-language analyzers fail to detect cross-stack integration defects such as missing REST handlers or mismatched request DTO payload keys, while vector-only retrieval misses multi-hop structural dependencies spanning UI components, API clients, controllers, services, and persistence entities. We present **CodeContext AI v2**, a human-supervised software architecture digital twin combining bounded breadth-first search (BFS) polyglot parsing, automated cross-stack contract matching, 2-hop hybrid vector-plus-graph retrieval (**Graph-RAG**), rule-based drift and AST syntax diagnostics, weighted reverse-BFS blast-radius simulation, security boundary auditing, and CI quality gating. Following [1]–[14], the platform separates probabilistic retrieval/synthesis from deterministic validation and keeps engineers authoritative over every patch and merge gate. Evaluated on a benchmark suite of **36** curated queries (`golden_dataset.json`: 24 dev, 12 held-out), a Next.js/TypeScript self-scan (**47** components), a FastAPI + NestJS polyglot fixture, a seeded defect ground-truth set, and synthetic scale tests up to **5,000** nodes, Hybrid Graph-RAG achieves **0.95** subgraph recall (`95%` bootstrap CI `[0.906, 0.984]`), outperforming hybrid vector-only RAG (**0.51** recall, paired gain `+0.442`, CI `[+0.348, +0.533]`) and literal-seeded graph-only BFS (**0.87** recall, paired gain `+0.074`, CI `[+0.022, +0.139]`). We transparently report lower end-to-end deterministic synthesis precision (**0.33–0.36**), negative confidence-F1 calibration (`r = -0.191`), and author-constructed benchmark limitations, alongside a full reproducibility package.

**Keywords—** *Software Architecture Digital Twin, Graph-RAG, Repository-Level Code Understanding, Cross-Stack Contract Checking, Blast-Radius Simulation, CI Quality Gate.*

---

## I. Introduction

Enterprise web systems commonly pair JavaScript/TypeScript clients (React, Next.js) with RESTful backends implemented in Spring Boot, NestJS, or Python FastAPI. During maintenance and refactoring, engineers face three persistent cross-boundary blind spots:

1. **Unverified Cross-Stack Contracts:** Frontend HTTP wrappers issue string-interpolated URLs carrying JSON objects whose shapes are implicitly coupled to backend controller routes and DTO classes. Single-language compilers (`tsc`, `javac`) verify syntax inside each repository individually, allowing mismatched HTTP verbs or stale payload keys to fail silently until integration testing or production [9], [10].
2. **Opaque Pre-Change Blast Radius:** Modifying a shared backend controller or repository impacts upstream pages, stores, and UI components across multiple architectural hops, yet classical change-impact tools rarely model transport criticality across language boundaries [12].
3. **Disconnected Code Question Answering:** Vector-only RAG chunks source files independently [1] and struggles when an answer requires tracing multi-hop architectural chains (`Page → API Client → Controller → Service → Repository → Entity`), motivating repository-level graph representations [5]–[7].

We define a *software architecture digital twin* as a synchronized structural shadow of the live codebase kept aligned via filesystem `mtime` polling (`126.63 ms` mean rescan latency) and Git commit history replay, following digital-twin architectural synchronization principles [11]. **CodeContext AI v2** integrates eight capabilities under explicit human governance: **(O1)** bounded BFS polyglot ingestion across JS/TS/React/NestJS, Java/Spring, and Python/FastAPI; **(O2)** cross-stack REST and DTO contract matching; **(O3)** citation-verified Hybrid Graph-RAG; **(O4)** weighted reverse-BFS what-if risk simulation; **(O5)** security configuration and guard correlation; **(O6)** deterministic CI pull-request gating; **(O7)** a five-mode IDE visualization workbench; and **(O8)** read-only patch previews requiring human sign-off [13], [14].

---

## II. Related Work & Research Positioning

### A. Repository-Level Code Retrieval and Graph-RAG
Lewis et al. [1] anchored text generation on retrieved corpus passages, while Ji et al. [2] showed that unsupported hallucinated claims persist unless responses are grounded and verified. Edge et al. [3] introduced Graph-RAG to bridge fragmented text retrieval via multi-hop entity graphs. In software engineering, **RepoCoder** [8] uses iterative retrieval-generation loops for repository completion, **GraphCoder** [6] constructs statement-level Code Context Graphs (CFG/CDG/DDG), **CodexGraph** [7] queries graph databases to connect LLMs with code symbols, and **RepoGraph** [5] (ICLR 2025) introduces a plug-in line-level repository dependency graph for AI software engineering agents. Unlike statement-level completion benchmarks targeting single-language patches, **CodeContext AI v2** targets *architectural digital-twin governance across decoupled frontend and backend repositories*, mapping HTTP transport edges (`CALLS_REMOTE`), Redux state flows, and REST security guards alongside citation-checked question answering.

### B. Static Architecture Conformance, Impact Analysis, and Digital Twins
Ducasse and Pollet [10] organized software architecture reconstruction into extraction, representation, and presentation phases. Passos et al. [9], Terra et al. [15], and Pruijt et al. [16] formalized Static Architecture-Conformance Checking (ACC) and automated refactoring suggestions to arrest architectural erosion across layered object-oriented codebases. Classical change-impact analysis [12] traverses static dependencies backward from modified symbols. Ferko et al. [11] systematically mapped digital twin architectures, highlighting synchronized state-to-model mirroring and human-in-the-loop governance [14]. CodeContext AI v2 unifies cross-stack conformance rules (`LAYER_VIOLATION`, `CIRCULAR_DEPENDENCY`, `BROKEN_API_CONTRACT`, `DTO_MISMATCH`) with weighted reverse-BFS risk estimation inside a continuous developer workbench.

### TABLE I. Comparison with Directly Related Literature

| Reference | Focus & Scope | Key Distinction of CodeContext AI v2 |
| :--- | :--- | :--- |
| Lewis et al. [1], Ji et al. [2] | Textual RAG & hallucination surveys | Adds typed code graph expansion & automated `[file:line]` verifier |
| Edge et al. [3] | Document entity Graph-RAG | Specializes traversal for 10 software dependency & transport edge types |
| Ouyang et al. (RepoGraph) [5] | Single-repo line-level AST graph for agent SWE | Adds cross-stack React↔Java/Python HTTP contract matching & UI workbench |
| Liu et al. (GraphCoder / CodexGraph) [6], [7] | CFG/CDG/DDG code completion & graph DB | Targets architecture drift, DTO verification, security & blast risk |
| Zhang et al. (RepoCoder) [8] | Iterative text retrieval for code completion | Combines AST parsing with deterministic contract & security rules |
| Passos et al. [9], Terra et al. [15], Pruijt et al. [16] | Single-language OOP conformance & erosion | Extends layered rules across frontend HTTP clients, REST routes & DTOs |
| Bohner & Arnold [12], Ferko et al. [11] | Impact analysis & digital twin synchronization | Adds edge-weighted decay (`0.72^d`), what-if multipliers & live mtime watcher |

---

## III. Research Gap and Contributions

Prior literature advances repository code graphs ([5]–[8]) and single-language conformance checking ([9], [15], [16]) independently, leaving open how cross-language REST/DTO verification, Graph-RAG question answering, security boundary correlation, and weighted what-if blast simulation can be coordinated inside a single human-supervised workflow. This study is restricted to open research comparisons in Table I and contributes:

- **C1 (Bounded Polyglot Ingestion):** Queue-driven BFS walker (`scanner.ts`) pairing TypeScript Compiler API AST diagnostics with Java lexical validation and Python FastAPI/SQLAlchemy extraction.
- **C2 (Cross-Stack API & DTO Contract Diagnostics):** URL template normalization and payload key comparison flagging `BROKEN_API_CONTRACT` and `DTO_MISMATCH` alongside `LAYER_VIOLATION`, `CIRCULAR_DEPENDENCY`, `API_LAYER_BYPASS`, AST syntax errors, and orphan modules (`diagnostics.ts`).
- **C3 (Controlled Hybrid Graph-RAG & Citation Verifier):** 7-regime configurable retrieval engine combining TF-IDF and 128-d hashed token/3-gram projections with multi-hop BFS and strict `[file:line]` grounding (`rag.ts`, `vector.ts`, `synthesizer.ts`).
- **C4 (Explicitly Weighted Blast-Radius Simulator):** Reverse BFS across all **10** typed relationships with scenario multipliers (`modify`, `rename_endpoint`, `remove`) and copyable pre-change verification checklists (`store.ts`).
- **C5 (Security Boundary Auditor & Strict CI Gate):** Correlates Spring `SecurityConfig`, NestJS `@UseGuards`, and FastAPI `Depends` rules against exposed callers, enforced via exit-code-1 CI checks (`security.ts`, `ci-check.mjs`).
- **C6 (5-Mode Digital Twin Workbench & Reproducibility Suite):** Interactive hierarchical/force-network/radial/domain/neighborhood visualizations, live health & file tree, `git log` replay, 25 unit tests, and automated benchmark scripts (`npm run benchmark`).

---

## IV. Problem Formulation

Let the polyglot repository twin be a directed typed multigraph $G = (V, E)$ over 14 component types (`PAGE`, `COMPONENT`, `ROUTE`, `API_SERVICE`, `STORE`, `CONTROLLER`, `SERVICE`, `REPOSITORY`, `ENTITY`, `DTO`, `CONFIG`, `CLIENT`, `DATABASE`, `MODULE`) and 10 edge types $\tau \in \{\text{CALLS\_REMOTE}, \text{PERSISTS\_TO}, \text{INJECTS}, \text{MAPS\_TO}, \text{CALLS\_API}, \text{WRITES\_STATE}, \text{RENDERS}, \text{BELONGS\_TO}, \text{READS\_STATE}, \text{USES}\}$.

### A. Hybrid Vector-Plus-Graph Retrieval
Each component summary is encoded as both an L2-normalized sparse TF-IDF vector $v_{\text{sp}}(d)$ and a deterministic 128-dimensional feature-hashed embedding $v_{\text{dn}}(d) \in \mathbb{R}^{128}$ built by accumulating unit-length projections over lowercased `camelCase` tokens ($+1.0$) and overlapping character 3-grams ($+0.35$). Given query $q$ and mixing weights $(w_s, w_d)$ (default $w_s = 0.65, w_d = 0.35$), component similarity is:

$$S(q, d) = \begin{cases} w_s \cos(v_{\text{sp}}(q), v_{\text{sp}}(d)) + w_d \cos(v_{\text{dn}}(q), v_{\text{dn}}(d)), & \text{if } \cos_{\text{sp}} > 0 \\ w_d \cos(v_{\text{dn}}(q), v_{\text{dn}}(d)), & \text{if } \cos_{\text{sp}} = 0 \land \cos_{\text{dn}} > 0.3 \\ 0, & \text{otherwise} \end{cases}$$

The top-$K$ seeds ($K=8$) expand via $h$-hop undirected BFS ($h=2$ default) to subgraph $N_h \subseteq V$. A heuristic ranking confidence signal blends mean top-5 similarity $\bar{s}$, evidence volume, and vector-to-graph agreement $a$:

$$C = 0.40\sqrt{\max(\bar{s}, 0)} + 0.30\min\left(\frac{|N_h|}{10}, 1\right) + 0.30\,a$$

As evaluated in Section IX, $C$ is an uncalibrated structural heuristic rather than a calibrated posterior probability.

### B. Complete 10-Edge Weighted Blast-Radius Model
Given target component $v_0$ and edit scenario $m \in \{\text{modify} \mapsto 1.0, \text{rename\_endpoint} \mapsto 1.20, \text{remove} \mapsto 1.35\}$, reverse BFS traverses inbound edges up to depth $D \le 3$. Each affected component $u \in V \setminus \{v_0\}$ retains the maximum decayed weight across paths using all 10 explicit edge weights $W(\tau)$ (`store.ts`):

$$W = \{\text{CALLS\_REMOTE}: 1.00,\ \text{PERSISTS\_TO}: 0.95,\ \text{INJECTS}: 0.85,\ \text{MAPS\_TO}: 0.85,\ \text{CALLS\_API}: 0.75,$$
$$\text{WRITES\_STATE}: 0.70,\ \text{RENDERS}: 0.60,\ \text{BELONGS\_TO}: 0.60,\ \text{READS\_STATE}: 0.50,\ \text{USES}: 0.40\}$$

$$\text{Risk}(v_0, m) = \min\!\left(100,\ \operatorname{round}\!\left(11 \cdot m \cdot \sum_{u} \max_{\text{path}} W(\tau) \cdot 0.72^{d}\right)\right)$$

As noted in Section XI, $W(\tau)$, $0.72$, and scaling constant $11$ are domain-chosen ordinal constants rather than parameters regressed from historical commit failure logs.

---

## V. Proposed System Architecture

![Fig. 1 High-level 7-layer system architecture of CodeContext AI v2](file:///C:/Users/VARKALA%20PRAMILA/.gemini/antigravity/brain/d95bce5d-89b9-4701-8126-5dd75554f86d/fig1_system_architecture.png)  
*Fig. 1. Seven-layer architecture of CodeContext AI v2 cleanly separating probabilistic indexing/synthesis from deterministic diagnostics, security audits, and human merge supervision.*

1. **Repository Inputs & Sync:** Monitors multi-repo directories, GitHub URL shallow clones (`--depth 50`), Git commit history (`git log --name-only`), and incremental `mtime` watcher events (`pipeline.ts`).
2. **Bounded BFS & Polyglot Parsing:** Traverses prioritized source roots (`src`, `app`, `pages`, `components`, `controllers`, `services`, `repositories`) with TypeScript Compiler API AST checks (`typescript 5.7.3`) alongside Java and Python extractors.
3. **Contract Matching & Hybrid Storage:** Normalizes URL parameters and connects 10 typed edge families stored in PostgreSQL (`cc_components`, `cc_edges`, optional `pgvector` `cc_embeddings`) or deterministic in-memory storage.
4. **Analysis & Graph-RAG Engines:** Runs Hybrid Graph-RAG, diagnostics (`diagnostics.ts`), blast simulation, security boundary correlation, 7-way evaluation, and strict CI gates.
5. **5-Mode IDE Workbench:** Presents **Architecture** (+ **Backbone** filter), **Network** (Fruchterman-Reingold circular nodes), **Radial** (BFS distance rings), **Domains** (collapsible feature clusters), and **Neighborhood** (1–3 hop subgraphs), coupled with health gauges, searchable file tree, collapsible Inspector, AI Chat, source viewer, Mermaid/PNG exports, and Git replay.

---

## VI. Methodology

![Fig. 2 Citation-grounded dual Graph-RAG query pipeline](file:///C:/Users/VARKALA%20PRAMILA/.gemini/antigravity/brain/d95bce5d-89b9-4701-8126-5dd75554f86d/fig2_bfs_rag_pipeline.png)  
*Fig. 2. Hybrid Graph-RAG workflow combining TF-IDF + 128-d seed retrieval, 2-hop graph expansion, and strict `[file:line]` citation verification.*

![Fig. 3 Diagnostics, weighted blast radius, and security audit pipeline](file:///C:/Users/VARKALA%20PRAMILA/.gemini/antigravity/brain/d95bce5d-89b9-4701-8126-5dd75554f86d/fig3_diagnostics_blast_security.png)  
*Fig. 3. Deterministic diagnostics, weighted reverse-BFS blast simulation, and security boundary audit workflows over $G(V, E)$.*

Deterministic diagnostic rules evaluate layered boundaries, service cycles, raw frontend HTTP transport bypasses, AST syntax/logic errors, missing backend handlers, and mismatched DTO request fields, generating read-only unified diff refactor previews for human confirmation (**Fig. 3**). Security analysis extracts Ant-style `.requestMatchers(...)` rules from `SecurityConfig`, `@UseGuards` decorators in NestJS, and `Depends(...)` guards in FastAPI to classify endpoints into `PUBLIC` vs `PROTECTED` and flag unauthenticated mutating routes (`POST`/`PUT`/`DELETE`/`PATCH`) [14].

---

## VII. Experimental Setup & Reproducibility

All experiments were executed reproducibly via `npm test` and `npm run benchmark` (`scripts/paper-experiments.ts`) on a fixed hardware/runtime configuration without manual post-editing: **Intel Core i5-1035G1 @ 1.00 GHz (8 logical cores), 7.7 GB RAM, Windows 11 (`win32 10.0.22621 x64`), Node.js `v26.13.1`, TypeScript `5.7.3`, Next.js `15.1.7` (`15.5.27`)**, in deterministic in-memory storage mode with `allowLlm=false` during offline automated evaluation so results depend solely on the codebase, index, and graph.

To address single-target limitations, we evaluate across **five experimental pillars**:
1. **Expanded Stratified Golden Set (`golden_dataset.json`, `n=36` queries):** `24 dev` and `12 heldout` queries across single-hop, multi-hop flow, drift/impact, and security audit prompts against the React/Redux + Spring Boot target (**70** components, **168** edges), computing **Recall, Precision, F1, Citation Validity %, Retrieval vs Synthesis Latency, 95% Bootstrap Confidence Intervals (`1,000` resamples)**, and **Confidence–F1 Pearson correlation**.
2. **Controlled 7-Way Retrieval Ablation (`n=36`):** Isolates `sparseOnly`, `denseOnly`, `vectorOnly`, `graphOnly`, `sparseGraph`, `denseGraph`, and `graphRag`, plus paired query-by-query win/loss/tie counts.
3. **Parameter Sensitivity Grid (`dev`, `n=24`):** Sweeps sparse/dense weights `(1,0) → (0,1)`, expansion depths `hops ∈ {1, 2, 3}`, and seed counts `K ∈ {4, 6, 8, 12}`.
4. **Cross-Framework Generalization & Controlled Defect Ground Truth:** Tests (a) `React/Redux + Spring Boot`, (b) self-scanning CodeContext AI v2's own **Next.js 15 / TypeScript `src/`** directory, (c) a **Polyglot FastAPI (Python) + NestJS (TypeScript) + TS Client** multi-repo fixture (`reproducibility/fixtures/`), and (d) a **synthetic author-constructed ground-truth defect & security corpus** measuring true/false positives (`TP`, `FP`, `FN`, `Precision`, `Recall`, `F1`).
5. **Digital Twin Sync Latency & Synthetic Scaling (`70 → 5,000` nodes):** Measures 5 repeated full scan+match+index cycles on `sample-repos` and synthetic multi-layer scaling up to `5,000` nodes (`6,247` edges) in heap memory.

---

## VIII. Results and Discussion

![Fig. 4 Controlled 7-way retrieval ablation with 95% bootstrap CIs and synthesis comparison](file:///C:/Users/VARKALA%20PRAMILA/.gemini/antigravity/brain/d95bce5d-89b9-4701-8126-5dd75554f86d/fig4_evaluation_ablation.png)  
*Fig. 4. Left: 7-way retrieval strategy recall across 36 golden queries with 95% bootstrap CIs. Right: End-to-end deterministic synthesis precision/recall/F1, confidence correlation, and paired bootstrap gains.*

### TABLE II. Controlled 7-Way Retrieval Ablation (n = 36 Queries, Retrieval Subgraph)

| Retrieval Strategy | Recall `[95% CI]` | Subgraph Prec. | Seed Prec. | Subgraph F1 `[95% CI]` | Mean Conf. | Retrieval Latency |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Sparse TF-IDF only (no graph) | `0.52` `[0.425, 0.619]` | `0.36` | `0.36` | **`0.40`** `[0.331, 0.476]` | `0.65` | `0.17 ms` |
| Dense 128-d only (no graph) | `0.41` `[0.339, 0.493]` | `0.29` | `0.29` | `0.33` `[0.264, 0.392]` | `0.69` | `0.16 ms` |
| Hybrid Vector-only (`0.65/0.35`, no graph) | `0.51` `[0.418, 0.598]` | `0.33` | `0.33` | `0.39` `[0.324, 0.450]` | `0.65` | `0.14 ms` |
| Graph-only BFS (literal seeds + 2-hop) | `0.87` `[0.794, 0.940]` | `0.16` | `0.35` | `0.24` `[0.204, 0.274]` | `0.79` | **`0.12 ms`** |
| Sparse TF-IDF + 2-Hop Graph | **`0.95`** `[0.908, 0.989]` | `0.12` | `0.36` | `0.21` `[0.188, 0.238]` | `0.81` | **`0.12 ms`** |
| Dense 128-d + 2-Hop Graph | `0.92` `[0.885, 0.967]` | `0.11` | `0.29` | `0.19` `[0.170, 0.211]` | `0.83` | `0.16 ms` |
| **Hybrid Graph-RAG (`0.65/0.35` + 2-hop)** | **`0.95`** `[0.906, 0.984]` | `0.11` | `0.33` | `0.20` `[0.177, 0.218]` | `0.80` | `0.18 ms` |

### TABLE III. End-to-End Synthesis, Ground-Truth Defects, Cross-Framework & System Checks

| Experiment / Benchmark | Measured Values & Breakdown | Target / Notes |
| :--- | :--- | :--- |
| **Golden Dev Split Synthesis (`n=24`)** | Recall **`0.66`** (`[0.515, 0.793]`), Precision `0.33`, F1 **`0.42`**, Conf `0.80`, Valid Citations **`100%`** (`0.81 ms/q`) | Deterministic `allowLlm=false` |
| **Golden Held-Out Synthesis (`n=12`)** | Recall **`0.81`** (`[0.681, 0.924]`), Precision `0.36`, F1 **`0.45`**, Conf `0.82`, Valid Citations **`100%`** (`0.47 ms/q`) | Disjoint query set (author-built) |
| **Confidence Calibration Check** | Confidence ↔ Answer F1 Pearson **`r = -0.191`** | Proves heuristic score is uncalibrated |
| **Sample Drift & CI Quality Gate** | `2` HIGH (`CommentsApi.java:20`, `UserApi.java:20`) + `2` MEDIUM; strict gate exit `1` | React + Spring (`70` nodes, `168` edges) |
| **Sample Security Boundary Audit** | `18` REST endpoints: `16` PUBLIC (`permitAll`), `2` PROTECTED, `9` high-risk writes | Cross-referenced with `SecurityConfig` |
| **Seeded Defect Ground Truth (Synthetic)** | `TP=4, FP=1, FN=2` → **Precision `0.800`**, **Recall `0.667`**, **F1 `0.727`** | Controlled synthetic defect corpus |
| **Seeded Auth Fixture Accuracy (Synthetic)** | **`5 / 5` (`100%`)** protected/public route classification across FastAPI & NestJS | `orders.py`, `health.py`, `invoices.controller.ts` |
| **CodeContext Self-Scan (Next.js / TS)** | **`47` TypeScript components**, **`8` edges** extracted across `src/` | Real external-to-sample Next.js target |
| **Digital Twin Watcher Sync (5 runs)** | Scan+Match+Index latency: **mean `126.63 ms`**, **max `157.07 ms`** (`[108.94..157.07]`) | Full `sample-repos` sync budget |
| **Automated Unit Suite (`npm test`)** | **`25 / 25` tests passed** (`1653.61 ms` total runtime) | Built-in `node:test` runner |

![Fig. 5 Hop depth recall-precision sensitivity and synthetic scaling performance](file:///C:/Users/VARKALA%20PRAMILA/.gemini/antigravity/brain/d95bce5d-89b9-4701-8126-5dd75554f86d/fig5_sensitivity_scalability.png)  
*Fig. 5. Left: 1-hop vs 2-hop vs 3-hop Recall/Precision/F1 tradeoff and weight sweep on `dev` (`n=24`). Right: Vector index build and traversal latency across synthetic graph scales from `70` to `5,000` nodes.*

### Key Scientific Insights from Expanded Experiments
1. **Why Hybrid Graph-RAG Beats Vector-Only & Literal Graph-Only (`n=36`):** Expanding to 36 queries provides statistically clear separation: Hybrid Graph-RAG achieves **+0.442** recall over Hybrid Vector-only (`30` wins, `0` losses, `6` ties, 95% CI `[+0.348, +0.533]`) and **+0.074** recall over literal Graph-only BFS (`9` wins, `1` loss, `26` ties, 95% CI `[+0.022, +0.139]`). However, comparing Sparse+Graph (**0.95**, CI `[0.908, 0.989]`, `seedPrec=0.36`) against Hybrid+Graph (**0.95**, CI `[0.906, 0.984]`, `seedPrec=0.33`) shows that identifier-rich TF-IDF matching already captures nearly all relevant seeds; the 128-d hashed n-gram projection adds minimal gain on code symbols and slightly lowers seed precision.
2. **Recall–Precision Tradeoff (`1-hop` vs `2-hop` vs `3-hop`) & Why End-to-End Synthesis Differs:** **Fig. 5A** shows 2-hop BFS lifts dev recall from `0.84` (`1-hop`, `F1=0.31`) to `0.94` (`F1=0.21`), whereas `3-hop` yields only `+0.02` recall while diluting precision to `0.10` (`F1=0.18`). Crucially, Table III reveals that while 2-hop retrieval recovers `95%` of expected components, deterministic template synthesis (`allowLlm=false`) only surfaces `0.66` dev / `0.81` held-out components (`F1=0.42–0.45`) on broad 36-query phrasing, while maintaining `100%` citation file validity.
3. **Diagnostic Error Root Cause & Self-Scan Findings:** On the seeded synthetic defect set (`P=0.80, R=0.667, F1=0.727`), the two false negatives occurred because `scanJsText` aggregates request body object keys at file level rather than binding keys per HTTP call expression when multiple `axios` calls share a single client module. On the Next.js self-scan (`47` components, `8` edges), `@/` TypeScript path aliases caused cross-file internal edges not starting with `./` or `../` to be skipped—directly pinpointing an import resolver improvement for future versions.
4. **Confidence Heuristic Miscalibration:** Confidence correlates weakly negatively with answer F1 (`r = -0.191`), confirming that rewarding large $|N_2|$ neighborhoods inflates confidence even when retrieved neighbors dilute precision.

---

## IX. Security, Privacy, and Ethical Considerations

Source inspection (`GET /api/source`) canonicalizes relative file paths and rejects any path escaping approved repository roots. Remote cloning (`POST /api/repos`) validates GitHub HTTPS URLs via strict pattern checks and invokes `execFile("git", ["clone", "--depth", "50", ...])` without shell interpolation; target repositories are parsed statically and never executed. Refactor diff previews, blast-radius risk scores, and security flags are strictly advisory and never auto-commit changes without human engineer approval. Repositories may contain sensitive tokens or business logic, so deployments should enforce institutional retention policies.

---

## X. Limitations and Future Work

- **Author-Constructed Benchmarks & No Independent Human Study:** Although expanded to 36 queries and 25 automated tests, all golden queries and seeded synthetic defects were created in-house without external annotator agreement or usability studies by independent developers.
- **No Learned Risk or Confidence Weights:** Blast-radius edge weights (`W(τ)`), decay `0.72`, scaling factor `11`, and confidence coefficients (`0.40/0.30/0.30`) remain ordinal heuristics uncalibrated to historical post-commit defect logs.
- **Static Parsing & Import Resolution Gaps:** Dynamic reflection, runtime service discovery, TypeScript non-relative path aliases (`@/`), per-function FastAPI `Depends` scoping across shared router files, and per-call request payload binding represent concrete engineering gaps identified directly by our evaluation.

---

## XI. Reproducibility Package

All benchmark scripts, raw JSON results (`reproducibility/paper-benchmark-results.json`), the 36-query golden dataset (`golden_dataset.json`), the polyglot FastAPI+NestJS fixture (`reproducibility/fixtures/`), and full commands (`npx tsc --noEmit`, `npm test`, `npm run benchmark`, `npm run check`, `npm run build`) are archived inside the repository alongside `reproducibility/README.md`.

---

## XII. Conclusion

CodeContext AI v2 integrates bounded polyglot BFS ingestion, cross-stack contract checking, security boundary auditing, weighted 10-edge reverse-BFS risk simulation, and citation-verified Hybrid Graph-RAG inside a five-mode human-supervised IDE workbench. Across 36 golden queries, Graph-RAG boosts retrieval recall by **+44.2 percentage points** over hybrid vector-only search (`0.95` vs `0.51`, 95% CI `[+0.348, +0.533]`) and **+7.4 pp** over literal Graph-only BFS (`0.87`, CI `[+0.022, +0.139]`), while revealing honest precision tradeoffs, confidence uncalibration (`r = -0.191`), and parser blind spots that guide future validation on large enterprise monorepos and independent human studies.

---

## References

[1] P. Lewis et al., "Retrieval-augmented generation for knowledge-intensive NLP tasks," in *Proc. NeurIPS*, 2020.  
[2] Z. Ji et al., "Survey of hallucination in natural language generation," *ACM Comput. Surv.*, vol. 55, no. 12, pp. 1–38, 2023.  
[3] D. Edge et al., "From local to global: A graph RAG approach to query-focused summarization," *arXiv preprint arXiv:2404.16130*, 2024.  
[4] TypeScript Language Team, "TypeScript Compiler API Documentation," Microsoft, 2025. [Online]. Available: https://www.typescriptlang.org/docs/  
[5] S. Ouyang, W. Yu, K. Ma, Z. Xiao, Z. Zhang, M. Jia, J. Han, H. Zhang, and D. Yu, "RepoGraph: Enhancing AI software engineering with repository-level code graph," in *Proc. ICLR*, 2025 (`arXiv:2410.14684`).  
[6] W. Liu et al., "GraphCoder: Enhancing repository-level code completion via code context graph-based retrieval and language model," *arXiv preprint arXiv:2406.07003*, 2024.  
[7] X. Liu et al., "CodexGraph: Bridging large language models and code repositories via code graph databases," *arXiv preprint arXiv:2408.03910*, 2024.  
[8] F. Zhang, B. Chen, Y. Zhang, J. Keung, J. Liu, D. Zan, Y. Mao, J.-G. Lou, and W. Chen, "RepoCoder: Repository-level code completion through iterative retrieval and generation," in *Proc. EMNLP*, 2023.  
[9] L. Passos, R. Terra, M. T. Valente, R. Diniz, and N. C. Mendonça, "Static architecture-conformance checking: An illustrative overview," *IEEE Software*, vol. 27, no. 5, pp. 82–89, 2010.  
[10] S. Ducasse and D. Pollet, "Software architecture reconstruction: A process-oriented taxonomy," *IEEE Trans. Softw. Eng.*, vol. 35, no. 4, pp. 573–591, 2009.  
[11] E. Ferko, A. Bucaioni, and M. Behnam, "Architecting digital twins," *IEEE Access*, vol. 10, pp. 50335–50350, 2022.  
[12] S. A. Bohner and R. S. Arnold, *Software Change Impact Analysis*. Los Alamitos, CA, USA: IEEE Computer Society Press, 1996.  
[13] M. Sadeqi Bajestani, D. Mun, and D. Kim, "Human-in-the-loop and large language models in smart manufacturing: Current applications, challenges, and perspectives," *J. Manuf. Syst.*, vol. 86, pp. 913–941, 2026.  
[14] Drizzle ORM & PostgreSQL `pgvector` Documentation, 2025.  
[15] R. Terra, M. T. Valente, K. Czarnecki, and R. S. Bigonha, "Recommending refactorings to reverse software architecture erosion," in *Proc. IEEE CSMR*, 2012.  
[16] L. Pruijt, C. Köppe, and S. Brinkkemper, "Architecture compliance checking of semantically rich modular architectures: A comparative study of tool support," in *Proc. IEEE ICSM*, 2013.
