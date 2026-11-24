# PORTOLAN — COMPONENT INVENTORY & TRANSFER MATRIX
## Architectural Evaluation: Keep, Adapt, Rebuild, and Leave Behind

**Document ID:** `PORTOLAN-TRANSFER-001`  
**Date:** November 23, 2026  
**Auditor:** Antigravity Autonomous Engineering Agent  
**Standard:** Minimalist, Zero-Waste, Stdlib-First Architecture  

---

## 1. Classification Guidelines

Every component from the incubation repository (`C:\Users\smara\Desktop\Multi-agent`) is classified according to four rigorous criteria:

- **KEEP:** Production-grade, well-tested, and directly aligned with Portolan's mission. Transferred with minimal or no structural change.
- **ADAPT:** Core logic is highly valuable, but branding, types, path resolution, or IPC wrappers require targeted modifications.
- **REBUILD:** Concept is valid, but current implementation is encumbered by technical debt, wrong abstractions, or outdated frameworks.
- **LEAVE BEHIND:** Unnecessary, over-engineered, redundant, or harmful to Portolan's local-first personal knowledge focus. Quarantined in the incubation repository.

---

## 2. Complete Transfer Matrix

| Component | Source Location | Decision | Reason | Required Work | Risk | Verification Method |
|---|---|---|---|---|---|---|
| **Electron Main Process & Window Management** | `apps/desktop/src/main/` | **ADAPT** | Solid Electron 44 foundation; handles single-instance lock, window frames, CSP, and tray. Needs decoupling from legacy agent runners. | Remove legacy runner imports; streamline window creation to Main and Companion windows; keep strict CSP. | Low | Packaged smoke tests; window launch checks. |
| **Preload Bridge & Typed IPC** | `apps/desktop/src/preload/index.ts`, `apps/desktop/src/types.ts` | **ADAPT** | Robust context isolation (`contextBridge`). Currently exposes dual `portolanDesktop` and `gravitasDesktop`. | Unify bridge exposure under primary `window.portolanDesktop`; retain `gravitasDesktop` alias for backwards compatibility. | Low | IPC parity test suite (`ipc-parity.test.ts`). |
| **Personal Library Subsystem (In-Place Indexing)** | `apps/desktop/src/library/` | **KEEP** | Outstanding in-place file scanner, zero-copy SQLite FTS5 search, metadata extraction, and file reveal. Passes 31 tests. | Zero structural changes. Retain clean stdlib-first scanner. | Low | `vitest run apps/desktop/src/library/` |
| **Academic Course Ingestion & PDF Parser** | `apps/desktop/src/ingestion/` | **KEEP** | Robust PDF extraction via `pdfjs-dist` (4.10.38), chunking, course document association, and deduplication. Passes 36 tests. | Ensure `pdfjs-dist` worker path is cleanly packaged in standalone build. | Low | `vitest run apps/desktop/src/ingestion/` |
| **Assignment Breaker & Grounding Engine** | `apps/desktop/src/analyzer/` | **KEEP** | Parses assignment PDFs into structured milestones, prerequisites, deliverables, and effort estimates with explicit evidence citations. | None. Core schema and validator are verified. | Low | `vitest run apps/desktop/src/analyzer/` |
| **Socratic Tutor Engine** | `apps/desktop/src/tutor/` | **KEEP** | 4-level progressive pedagogical scaffolding (orientation, concept, algorithmic breakdown, syntax clue). Prevents AI dependence. | Integrate cleanly with Course Workspace UI drawer. | Low | `vitest run apps/desktop/src/tutor/` |
| **Local Ollama SSE Streaming Gateway** | `packages/gateways/src/providers/localOllama.ts`, `apps/desktop/src/main/index.ts` | **KEEP** | Loopback validation, SSE line buffering, multi-byte UTF-8 decoding, dual timeouts (15s idle, 60s hard), 1 MiB byte cap. | Port directly into Portolan core/gateway module. | Low | `vitest run packages/gateways/src/providers/__tests__/localOllama.test.ts` |
| **SQLite WAL Persistence & FTS5 Virtual Tables** | `packages/core/src/paths.ts`, `apps/desktop/src/assistant/ideasVault.ts` | **KEEP** | Native `node:sqlite` in WAL mode with synchronous NORMAL. Zero external native C++ build dependencies (node-gyp-free). | Retain exact table schemas (`ideas_vault`, `courses`, `document_chunks_fts`, `library_chunks_fts`). | Low | SQLite schema migration and integrity tests. |
| **Deterministic Data Root Resolution** | `packages/core/src/paths.ts` | **ADAPT** | Implements `hasPopulatedDatabase()` to prevent data orphaning between `%APPDATA%\portolan` and `%APPDATA%\gravitas`. | Retain fallback precedence; document clean export tooling if user wishes to consolidate roots. | Medium | `vitest run packages/core/src/paths-migration.test.ts` |
| **Course Workspace & Hub UI** | `apps/desktop/src/renderer/components/courses/` | **ADAPT** | Rich React 19 UI for courses, syllabus, and assignment breakdown. Some subcomponents hardcode `window.gravitasDesktop`. | Update all bridge lookups to `(window.portolanDesktop \|\| window.gravitasDesktop)`; polish cartographic styling. | Low | Typecheck and component rendering tests. |
| **Library View UI** | `apps/desktop/src/renderer/components/library/LibraryView.tsx` | **KEEP** | High-density in-place library browser, folder root manager, search bar, and snippet viewer. | Refine visual tokens to match Portolan cartographic brass/navy theme. | Low | Visual inspection and React render tests. |
| **Instrument Spine & Precision Navigation** | `apps/desktop/src/renderer/components/studio/InstrumentSpine.tsx` | **ADAPT** | 44px left vertical navigation rail with mode switching (Course Hub, Library, Notes, Settings) and Portolan windrose emblem. | Streamline tooltips and remove obsolete agent office toggles. | Low | UI smoke tests. |
| **Ada Study Folio & KaTeX Math Typesetting** | `apps/desktop/src/renderer/components/studio/AdaStudyFolio.tsx` | **KEEP** | Clean mathematical and technical note rendering with KaTeX and Markdown. | Maintain local KaTeX css/fonts without internet CDN dependencies. | Low | Math typesetting test suite. |
| **Windows Installer & C# Setup Pipeline** | `scripts/package-windows.mjs`, `scripts/installer/Setup.cs` | **KEEP** | Standalone self-extracting installer (`Portolan-Setup.exe`) and deterministic portable zip. Installs to `%LOCALAPPDATA%\Programs\Portolan`. | Update build metadata and version strings for Portolan Genesis. | Low | Packaging script build and installer execution. |
| **Doctor Diagnostics** | `packages/core/src/doctor.ts`, `scripts/doctor.mjs` | **ADAPT** | Evaluates environment health, SQLite access, Node version, memory, and permissions without leaking credentials. | Adapt diagnostic checks to emphasize Ollama availability and library folder permissions. | Low | `vitest run packages/core/src/doctor.test.ts` |
| **3D Isometric Office (Three.js)** | `apps/desktop/src/renderer/components/ThreeOfficeViewport.tsx` | **LEAVE BEHIND** | 3D virtual office with walking character avatars from legacy multi-agent concept. Bloats bundle, spikes GPU/RAM, adds zero academic value. | Excised completely from Portolan desktop shell. Remove `three` dependency from desktop `package.json`. | Zero | Monorepo bundle size reduction; zero regressions in desktop suites. |
| **Autonomous Multi-Agent DAG & Orchestrator** | `packages/orchestrator/`, `packages/harnesses/`, `packages/agents/` | **LEAVE BEHIND** | 24-agent dependency DAG, worktree checkouts, and autonomous loops. Irrelevant to a student/engineer knowledge workspace. | Quarantined in incubation repo. Do not transfer to clean Portolan repository. | Zero | Drastic reduction in complexity and test maintenance. |
| **M4 Docker Runner & Container Sandbox** | `apps/desktop/runner/m4/`, `apps/desktop/src/task-execution.ts` | **LEAVE BEHIND** | Container runner plagued by Debian Perl CVEs (5 Critical, 23 High) and Docker daemon friction on student Windows machines. | Portolan does not run untrusted code in Docker containers; leave behind completely. | Zero | Eliminates Policy B1 blocker entirely. |
| **Web & Server Applications** | `apps/web/`, `apps/server/` | **LEAVE BEHIND** | Legacy Next.js web dashboard and Express backend. Portolan is strictly a local-first desktop application. | Leave behind in incubation monorepo. | Zero | Clean repository surface. |
| **Historical Mission Reports (M0–M4)** | Root `M0_*.md` through `M4_*.md` | **LEAVE BEHIND (ARCHIVE)** | 98 historical audit and gate reports documenting the evolution of Gravitas. Valuable for provenance, but clutter for Portolan. | Preserved immutably in incubation repository Git history. | Zero | Clean documentation root for Portolan. |

---

## 3. Net Impact of Transfer Strategy

```
INCUBATION REPO (Gravitas / Multi-agent)          CLEAN TARGET (Portolan Genesis)
─────────────────────────────────────────          ───────────────────────────────
Total Workspaces: 12 workspaces                   Target Workspaces: 3 (app, core, gateways)
Total Code Size:  ~185,000 LOC                    Target Code Size:  ~42,000 LOC
Dependencies:     Three.js, Docker, Next.js       Dependencies:     React 19, Electron 44, pdfjs-dist
Vulnerability:    Debian Perl (5 Critical)        Vulnerability:    0 Container CVEs (No Docker)
Identity:         Autonomous multi-agent DAG      Identity:         Personal Knowledge & Learning Map
```

By leaving behind the 3D office, autonomous container runners, web dashboard, and server workspace, Portolan sheds **over 75% of code bloat and 100% of container security liabilities**, while keeping 100% of its high-value personal library, academic coursework, assignment breaker, Socratic tutor, and local streaming AI.
