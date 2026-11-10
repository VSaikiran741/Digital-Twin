# CodeContext AI v2

AI-powered **Codebase Intelligence & Versioned Digital Twin** platform for the
RealWorld distributed system (React/Redux frontend + Spring Boot backend).

## Architecture

| Layer | Implementation |
| --- | --- |
| Code parsing | `src/lib/scanner.ts` — tree-sitter-style AST extraction of JSX pages/components, API calls, Redux usage, Spring annotations, endpoints, DI graphs, JPA entities |
| Contract matching | `src/lib/matcher.ts` — frontend⇄backend HTTP contract matching + within-repo edges (INJECTS, RENDERS, MAPS_TO, PERSISTS_TO, READS/WRITES_STATE, CALLS_API, USES, BELONGS_TO) |
| Graph database | PostgreSQL via Drizzle (`cc_components`, `cc_edges`, `cc_scan_runs`) — full graph, blast radius (reverse BFS), drift rules, subgraphs |
| Vector database | `src/lib/vector.ts` — TF-IDF code embeddings + cosine semantic search over generated component summaries |
| Retrieval | `src/lib/rag.ts` — Graph-RAG: semantic retrieval fused with 2-hop structural traversal + retrieval agreement |
| Answer engine | `src/lib/synthesizer.ts` — grounded architecture answer synthesizer; every claim carries a `[file:line]` citation; explicit "insufficient evidence" when retrieval is empty |
| Confidence | 3-signal blend: average semantic similarity + graph evidence volume + retrieval agreement |
| Watcher | `src/lib/pipeline.ts` — 1s debounce polling watcher re-syncs the digital twin when monitored repos change |
| Evaluation | `src/lib/evaluator.ts` — golden dataset (`golden_dataset.json`) component-recall scoring, dev vs held-out splits |
| UI | React Flow (`@xyflow/react`) digital-twin canvas, Graph-RAG chat, blast-radius mode, drift report, evaluation report, evolution time slider |

## Monitored repositories

`sample-repos/` contains the two monitored codebases:

- `react-redux-realworld-example-app` — 36 files of React/Redux (pages, components, `agent.js` API service, reducers/store)
- `spring-boot-realworld-example-app` — 33 files of Spring Boot (`@RestController` APIs, services, repositories, JPA entities)

Both intentionally contain a little architectural drift (controller→repository
bypass, a service cycle, a raw `fetch` in a React component) so the drift
engine has real findings to report.

## API

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/status` | GET | pipeline status, component/edge counts, watcher state |
| `/api/scan` | POST | full rescan → match → persist → embed |
| `/api/graph` | GET | full architecture graph (React Flow format) |
| `/api/chat` | POST | Graph-RAG answer with citations, confidence, evidence subgraph |
| `/api/blast-radius` | POST | impact cone for a component (depth-tiered) |
| `/api/drift` | GET | architecture drift violations |
| `/api/evaluate` | GET | golden dataset evaluation report |

## Run

```bash
npm run dev    # development
npm run build && npm start   # production
```

Open the app, hit **Rescan** once (it also runs automatically on first load),
then ask the chat questions like *"How does login work from the frontend to the
database?"* or click nodes in **Blast Radius Mode**.
