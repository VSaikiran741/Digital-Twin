# CodeContext AI v2 — Reproducibility Artifact

This directory contains the benchmark fixtures, evaluation script runner, and raw JSON metrics used in the IEEE paper **"CodeContext AI v2: A Human-Supervised Digital Twin for Full-Stack Codebases"**.

## Environment Requirements

- **Node.js:** `v22+` (verified on `v26.13.1`)
- **TypeScript:** `5.7.3` (installed in `devDependencies`)
- **OS:** Windows 11 / Linux / macOS (`win32 10.0.22621 x64` verified on Intel i5-1035G1, 8 logical cores, 7.7 GB RAM)
- **Database:** Optional PostgreSQL + `pgvector`; runs out-of-the-box in deterministic in-memory store mode with zero external API keys required.

## Exact Reproduction Commands

From the project root (`d:\major-1\build-codecontext-ai-v2 (1)`):

```bash
# 1. Static typecheck
npx tsc --noEmit

# 2. Run all 25 unit & integration tests (node:test)
npm test

# 3. Run full paper experiment suite (writes reproducibility/paper-benchmark-results.json)
npm run benchmark

# 4. Run strict CI architectural & contract quality gate (exits 1 on HIGH findings)
npm run check
node scripts/ci-check.mjs --report-only

# 5. Production build
npm run build
```

## Included Artifacts

- `golden_dataset.json` (project root): 36 stratified evaluation queries (`24 dev`, `12 heldout`) with ground-truth component sets.
- `reproducibility/fixtures/`: Polyglot FastAPI (Python), NestJS (TypeScript), and TypeScript client test fixture (`orders.py`, `health.py`, `invoices.controller.ts`, `client.ts`).
- `reproducibility/paper-benchmark-results.json`: Unmodified raw machine output produced by `npm run benchmark`.
