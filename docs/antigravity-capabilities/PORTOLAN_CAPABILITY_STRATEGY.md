# Portolan-Specific Capability Strategy (Advisory)

**Audit Date:** 2026-12-17  
**Target Repo:** `C:/Users/smara/Desktop/PROJECTS/PORTOLAN` (Branch: `evolution/016-foundation`, Electron 44 + React 19 + Node 24 `node:sqlite` + Vitest 5)  
*Note: Advisory only — no code or configs modified.*

| # | Portolan Workstream | Recommended Antigravity Capabilities | Why This Fits Portolan |
|---|---|---|---|
| 1 | **Phase 0 Recovery & Baseline** | `research` subagent + `run_command` (`npm run typecheck`, `npm run build`, `npm test`) + `MEMORY.md` | Verifies baseline (`118/122` test files, `501 ms` CDP boot) without mutating files. |
| 2 | **Phase 1 Stabilization & Refactoring** | `/plan` + `a-philosophy-of-software-design` + `refactoring` + `/ponytail-audit` | Ideal for decoupling `apps/desktop/src/main/index.ts` (3,928 lines) and `App.tsx` (1,371 lines) into `@portolan/core-domain` while pruning legacy Gravitas drag. |
| 3 | **Shared Companion Intelligence** | `/gsd:spec-phase` -> `context7-mcp` (`ts-fsrs`, `node:sqlite`) -> `/gsd:execute-phase` | Ensures deterministic FSRS + Brier calibration logic stays grounded without fabricating citations. |
| 4 | **DSA Learning Environment** | `context7-mcp` (`pyodide`, `web-tree-sitter`) + `/boost` + `run_command` (Vitest) | Verifies WASM sandboxed Python execution and AST anti-pattern checks. |
| 5 | **Project & Architecture Mentorship** | `graphify` + `a-philosophy-of-software-design` + `/gsd:plan-phase` | Maps repo dependencies and designs `.tours/` / ADR simulator flows. |
| 6 | **Hackathon Radar Integration** | `research` subagent + `/ponytail` (YAGNI/stdlib) + `run_command` (Vitest SSRF tests) | Ports deterministic 4-axis scoring and OpenGraph parsing to TypeScript without Docker/Postgres bloat. |
| 7 | **Career & Placement Intelligence** | `/gsd:spec-phase` + `context7-mcp` (`zod`) + `/gsd:secure-phase` | Validates Provenance Resume Vault schema and PII redaction before external BYOK calls. |
| 8 | **Learning-Science Research** | `search_web` + `research` subagent + `gsd-research-synthesizer` | Synthesizes SDT, PRIMM, and Progressive Assistance Fading evidence into `docs/research/`. |
| 9 | **UI/UX Redesign (`Telemetry Codex`)** | `stitch` MCP (`create_design_system_from_design_md`) + `unslop` + `playwright` MCP | Fixes `LearningSessionWorkspace` pill overflow and `PROJECTS` spine reachability while preserving Slate & Vellum tokens. |
| 10 | **AI Provider Architecture (5-Mode)** | `/grill-me` + `/gsd:ai-integration-phase` + `/gsd:eval-review` | Stress-tests Mode 0–4 fallbacks, `safeStorage` BYOK keys, and loopback invariants. |
| 11 | **Lightweight Desktop Performance** | `/ponytail-audit` + `run_command` (bundle size & RAM/CDP boot checks) | Keeps Portolan viable on 4–8 GB RAM laptops by eliminating unnecessary utility-process overhead. |
| 12 | **Security & Privacy Verification** | `/gsd:secure-phase` + `code-reviewer` (`coderabbit`) + `run_command` (grep/test `isPathContained`, `sanitizeFts5Query`, `networkContainment.ts`) | Audits Zero Silent Egress, `contextIsolation: true`, and Windows drive-letter case fix (`index.ts:818`). |
| 13 | **End-to-End Production Testing** | `playwright` MCP (CDP / Electron renderer) + `/gsd:verify-work` + `code-reviewer` | Verifies fresh-DB empty states, OCR/vector search wiring, and full Vitest suite under low contention. |
