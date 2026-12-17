# Phase J — Existing Component Disposition Matrix

> **Guiding Rule:** Preserve high-value domain logic, schemas, and security invariants; remove or archive Gravitas multi-agent orchestration drag; refactor monolithic Electron/React shells.

---

## 1. Component-by-Component Disposition Matrix

| Existing Component | Verified Value | Technical Debt | Dependencies | Replacement Candidates | Recommendation | Evidence |
|---|---|---|---|---|---|---|
| **SQLite WAL + FTS5 Persistence (`ingestion/`, `search/`, `compass/`)** | High: fast, offline, ACID, zero-config | Split across multiple `.db` files / init paths | `node:sqlite` | Unified SQLite schema with migrations | **KEEP** (consolidate schema) | `ingestionIpc.test.ts`, live `gravitas_kernel.db` |
| **Path Security & Network Containment (`packages/core`, `packages/gateways`)** | High: `isPathContained`, `assertAllowedProviderEndpoint`, `sanitizeFts5Query` | Mixed inside `@gravitas/*` package names | `zod`, `node:path` | Keep logic, rename namespace | **EXTRACT** | `security.test.ts`, `path-security.test.ts` |
| **`SocraticTutorEngine` & `ContextAssemblyService` (`src/tutor/`)** | High: `SOURCE_GROUNDED` citation discipline, 5 study modes | Hardwired to Ollama; lacks CodeAid/PRIMM/fading guardrails | `LocalOllamaAdapter`, FTS5 | Multi-provider `AiGateway` + pedagogical modes | **IMPROVE** | `tutorIpc.test.ts`, `PRODUCT_EVOLUTION_020` |
| **`FlashcardService` (`src/flashcards/`)** | High: real `ts-fsrs@6.0.1` + SQLite | Missing self-explanation, confidence calibration, leech de-load | `ts-fsrs`, `node:sqlite` | Keep core, add metadata columns | **IMPROVE** | Live IPC verified, `flashcardService.test.ts` |
| **`DocumentIngestionService` & `pdfjs-dist` (`src/ingestion/`)** | High: magic-header check, page-chunked FTS5 | No scanned-PDF rasterizer | `pdfjs-dist` | Add canvas/PNG rasterizer or optional `docling` | **IMPROVE** | `ingestionIpc.test.ts`, live magic-header check |
| **`UnifiedSearchService` (`src/search/`)** | High: offline FTS5 + LIKE search | Does not invoke `VectorSearchService` | `node:sqlite` | Hybrid BM25 + vector RRF | **IMPROVE** | `search/` tests |
| **`LibraryService` & `DiscoveryService` (`src/library/`, `src/discovery/`)** | Medium-High: in-place folder indexing, explainable links | Discovery limited to local docs | `node:sqlite` | Connect to Radar & Skills | **KEEP** | `discovery-inbox-storage.test.ts` (5/5) |
| **`AssignmentBreakerEngine` (`src/analyzer/`)** | Medium-High: chunks assignments into milestones | Deterministic fallback basic; no Parsons/first-attempt flow | `node:sqlite`, LLM | Add 10-min anti-procrastination step + Parsons | **IMPROVE** | `assignmentBreakerIpc.test.ts` |
| **`PersonalCompassStorage` (`src/compass/`)** | Medium: local profile & preferences | Narrow academic scope | `node:sqlite` | Expand to Engineering Companion Profile | **IMPROVE** | `compass/` tests |
| **`LocalOllamaAdapter` (`packages/gateways/`)** | High security (loopback-only) | Treated as mandatory for AI; no multi-provider UX | `ollama` | Keep as Mode 2 (Optional Local AI) | **KEEP** (as optional adapter) | `localOllama.test.ts` |
| **`NvidiaNimAdapter` & `ModelCredentialBroker`** | Safe fail-closed credential & egress skeleton | Volatile-only broker; single cloud provider | `zod` | Extend to BYOK OpenAI/Anthropic/Gemini/Groq/OpenRouter | **IMPROVE** | `desktop-v1e-nvidia-router.test.ts` (10/10) |
| **`ocrService.ts` (`tesseract.js`)** | Low currently: skips raw PDF pixel arrays unless encoder passed | Incomplete rasterization | `tesseract.js`, `pdfjs-dist` | Add `@napi-rs/canvas` or offscreen renderer | **IMPROVE** | `ocrService.ts:82-85` |
| **`VectorSearchService` (`sqlite-vec`)** | Unwired: unit-tested only, 0 callers in app | Needs local embedding model (Ollama or `transformers.js`) | `sqlite-vec` | Wire with `transformers.js` (no Ollama required) | **IMPROVE** | `vectorSearchService.ts` grep check |
| **Electron Main (`apps/desktop/src/main/index.ts`)** | Works, but 3,928-line monolith + Windows drive-case bug | High maintenance burden, dual `gravitas:*`/`portolan:*` | `electron` | Split into modular IPC routers or migrate to Tauri | **REPLACE** (refactor/split) | `main/index.ts:818`, 3,928 lines |
| **Preload Bridge (`apps/desktop/src/preload/index.ts`)** | Strong sandbox isolation | 150 methods mixing Gravitas & Portolan | `electron` | Slim typed domain bridges | **REPLACE** (refactor) | Live `bridgeKeysCount: 150` |
| **React Components (`App.tsx`, `PortolanCartographicWorkspace`, `AdaStudyFolio`)** | Clean `Telemetry Codex` aesthetic | `App.tsx` 1,371 lines; Map & Folio show hardcoded fallback data on empty DB | `react@19`, `katex`, `marked` | Modular feature routes + honest empty states | **IMPROVE** | Live screenshots `01_initial_launch`, `surface_map`, `surface_ada_folio` |
| **Knowledge Map (`PortolanCartographicWorkspace`)** | Good visual graph | Sample nodes on fresh DB | React | Real DB-backed nodes + skill/project links | **IMPROVE** | Live screenshot `surface_map.png` |
| **`HACKATHON RADAR` (Sibling Project)** | SSRF guard, 4-axis scoring, HF/GitHub adapters | Docker/Postgres/Celery blocked; LLM & scrapers incomplete | FastAPI, Next.js | Port scoring/SSRF/adapters to Portolan Radar + ATS APIs | **EXTRACT** | Sibling audit `HACKATHON RADAR` |
| **Legacy Gravitas Kernel (`WorkSessionKernel`, `DesktopSupervisor`, `kernel-host`)** | Strong engineering (`d1.test.ts` 50/50) | Spawns extra process on every launch; unused by study loop | `node:sqlite` | Archive or move to optional Dev/Agent plugin | **ARCHIVE** | `d1.test.ts`, live `kernelPid` |
| **Gravitas Repo Continuity, Vault & Task Export (`continuity.test.ts`, `task-export.ts`)** | Cryptographic HMAC receipts | 142 tests cause severe CI contention (30s timeouts); unused by students | `git`, `crypto` | Archive out of core app | **ARCHIVE** | `task-33` vs `task-106` |
| **Windows `System.Speech` Voice STT (`knowledge-hub.test.ts`)** | Fragile | Fails under load, Windows-only, unconfigured in UI | `System.Speech` | Optional `transformers.js` Whisper | **REMOVE** | `knowledge-hub.test.ts:450` |
| **Deleted/Dead Gravitas UI (`packages/prompts`, `world/`, `d3/d4.test.ts`)** | None | Already deleted in working tree | — | Commit cleanup | **REMOVE** | `git status -s` |

---

## 2. Effort & Risk Comparison
- **Continue as-is:** Low short-term effort, **High long-term risk** — 3,928-line `main/index.ts`, Gravitas legacy drag, and 456s test suite will choke DSA/Build/Radar/Career expansion.
- **Selective Refactor (Strategy B):** Medium effort (3–5 weeks to split `main/index.ts`, archive Gravitas kernel/continuity, wire `VectorSearchService` + OCR + multi-provider AI), **Low risk** — preserves 100% of verified SQLite/FSRS/Tutor/Ingestion/Security code.
- **Full Rebuild in Tauri (Strategy C):** High initial effort (8–12 weeks to rewrite Rust/IPC + `node:sqlite`→`rusqlite` + `pdfjs-dist` worker), **Medium risk** — best long-term footprint for 4 GB laptops if Electron RAM becomes a bottleneck, but delays product features now.
