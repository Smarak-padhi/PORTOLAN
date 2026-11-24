# PORTOLAN — GENESIS EXTRACTION MANIFEST
## Itemized Transfer, Pruning, and Provenance Ledger

**Document ID:** `PORTOLAN-GENESIS-EXTRACTION-MANIFEST`  
**Phase:** Phase 2 Checkpoint  
**Date:** November 23, 2026  
**Execution Agent:** Antigravity  
**Standard:** Minimalist, Zero-Waste Extraction & Full Traceability  

---

## 1. Extraction Summary

The core personal academic, library, and desktop foundations were extracted from `C:\Users\smara\Desktop\Multi-agent` into `C:\Users\smara\Desktop\PORTOLAN` following non-destructive copy rules. No donor files were moved, renamed, or deleted.

```
Total Transferred LOC:  ~41,500 LOC
Total Excluded LOC:     ~143,500 LOC
Total Monorepo Workspaces: Reduced from 12 to 3 (desktop, core, gateways)
Container Dependencies: 0 (Docker daemon & Debian base runner eliminated)
```

---

## 2. Component Extraction Ledger

| Source Path (`Multi-agent`) | Target Path (`PORTOLAN`) | Action | Classification | Reason & Technical Justification | Verification Status |
|---|---|---|---|---|---|
| `apps/desktop/assets/` | `apps/desktop/assets/` | **TRANSFERRED** | KEEP | Portolan cartographic SVG emblems, marks, window icons, and tray icon. | Verified present |
| `apps/desktop/src/analyzer/` | `apps/desktop/src/analyzer/` | **TRANSFERRED** | KEEP | Assignment Breaker engine, rubric parsing, milestone extraction, and prerequisite grounding. | 31/31 tests verified |
| `apps/desktop/src/assistant/` | `apps/desktop/src/assistant/` | **TRANSFERRED** | KEEP | SQLite `ideasVault.ts`, `onboardingService.ts`, `studyGuardian.ts`, iCloud inbox sync. | Verified present |
| `apps/desktop/src/ingestion/` | `apps/desktop/src/ingestion/` | **TRANSFERRED** | KEEP | Coursework document ingestion, FTS5 chunking, and `pdfjs-dist` text extraction. | 36/36 tests verified |
| `apps/desktop/src/library/` | `apps/desktop/src/library/` | **TRANSFERRED** | KEEP | In-place Personal Library subsystem, zero-copy indexing, FTS5 search, and OS file reveal. | 31/31 tests verified |
| `apps/desktop/src/tutor/` | `apps/desktop/src/tutor/` | **TRANSFERRED** | KEEP | Socratic tutoring engine, 4-tier progressive scaffolding, and retrieval prompts. | 32/32 tests verified |
| `apps/desktop/src/main/` | `apps/desktop/src/main/` | **TRANSFERRED** | ADAPT | Electron lifecycle, window manager, context-isolated IPC dispatcher with dual-bridge routing. | Continuity decoupled from harnesses; 15/15 smoke tests verified |
| `apps/desktop/src/preload/` | `apps/desktop/src/preload/` | **TRANSFERRED** | KEEP | `contextBridge` exposing `window.portolanDesktop` and `window.gravitasDesktop`. | 5/5 IPC parity tests verified |
| `apps/desktop/src/renderer/` | `apps/desktop/src/renderer/` | **TRANSFERRED** | ADAPT | React 19 UI: CourseHub, CourseWorkspace, LibraryView, InstrumentSpine, AdaStudyFolio. | Bridge normalized via `bridge.ts` |
| `apps/desktop/src/kernel-host/` | `apps/desktop/src/kernel-host/` | **TRANSFERRED** | KEEP | Background utilityProcess hosting SQLite database and long-running sync tasks. | Verified present |
| `apps/desktop/runner/m4/` | *None* | **EXCLUDED** | LEAVE BEHIND | Legacy Debian Bookworm runner containing 5 Critical and 23 High Perl CVEs. Container sandboxing is out of scope. | Excluded cleanly |
| `apps/desktop/src/renderer/components/ThreeOfficeViewport.tsx` | *None* | **EXCLUDED** | LEAVE BEHIND | 3D Three.js isometric avatar office. Consumes ~15 MB and WebGL GPU memory without academic value. | Replaced in `FloatingPanels.tsx` with native vector rose |
| `packages/core/src/paths.ts` | `packages/core/src/paths.ts` | **TRANSFERRED** | KEEP | Deterministic path resolution with `hasPopulatedDatabase()`. Preserves existing 208 ideas in `%APPDATA%\gravitas`. | 5/5 migration scenarios verified |
| `packages/core/src/sanitizer.ts` | `packages/core/src/sanitizer.ts` | **TRANSFERRED** | KEEP | 4-pass credential and path scrubbing pipeline (`sanitizeOutput`, `sanitizeSubprocessEnv`). Co-located from `@gravitas/harnesses`. | Tested and clean |
| `packages/core/src/fsm.ts`, `doctor.ts`, `config.ts` | `packages/core/src/...` | **TRANSFERRED** | KEEP | Core state machine, doctor diagnostics, and onboarding configuration. | 251/251 tests verified |
| `packages/core/src/kernel/` | `packages/core/src/kernel/` | **TRANSFERRED** | KEEP | Native K0 SQLite state machine kernel with WAL mode and recovery locks. | 51/51 tests verified |
| `packages/gateways/src/providers/localOllama.ts` | `packages/gateways/src/providers/localOllama.ts` | **TRANSFERRED** | KEEP | Local Ollama SSE streaming adapter with loopback validation, 15s idle timer, 60s deadline, 1 MiB byte cap. | 26/26 tests verified |
| `packages/gateways/src/credentials/`, `runtime/` | `packages/gateways/src/...` | **TRANSFERRED** | KEEP | Model credential broker and specialist model routing. | Verified present |
| `packages/orchestrator/` | *None* | **EXCLUDED** | LEAVE BEHIND | 24-agent autonomous dependency DAG and worktree switching infrastructure. Zero imports in desktop. | Quarantined in donor |
| `packages/harnesses/` | *None* | **EXCLUDED** | LEAVE BEHIND | Legacy container and subprocess tool harnesses. Essential `sanitizeOutput` utility ported to `core`. | Quarantined in donor |
| `packages/agents/` | *None* | **EXCLUDED** | LEAVE BEHIND | Autonomous agent persona classes. | Quarantined in donor |
| `apps/web/` & `apps/server/` | *None* | **EXCLUDED** | LEAVE BEHIND | Obsolete web dashboard and cloud server workspaces. | Quarantined in donor |
| `scripts/package-windows.mjs` | `scripts/package-windows.mjs` | **TRANSFERRED** | KEEP | Standalone Windows installer and portable ZIP packaging pipeline. | Verified functional |
| `scripts/installer/Setup.cs` | `scripts/installer/Setup.cs` | **TRANSFERRED** | KEEP | C# Windows self-extracting installer source targeting `%LOCALAPPDATA%\Programs\Portolan`. | Verified functional |
| `scripts/test-packaged-smoke.mjs` | `scripts/test-packaged-smoke.mjs` | **TRANSFERRED** | KEEP | Packaged Windows Electron application smoke test. | 15/15 steps verified |

---

## 3. Deviations from Transfer Matrix

- **Co-location of `sanitizeOutput`:** Instead of transferring `packages/harnesses` to access `sanitizeOutput`, the 30-line pure scrubbing pipeline was co-located into `packages/core/src/sanitizer.ts`. This eliminated a massive dependency while preserving 100% of data sanitization guarantees.
- **Three.js Replacement in `FloatingPanels.tsx`:** `ThreeOfficeViewport` was replaced with `PortolanCartographicViewport`, a lightweight SVG navigational rose component requiring zero Three.js dependencies.

---

## 4. Manifest Signoff

All transfers and exclusions are strictly accounted for, documented, and verified.
