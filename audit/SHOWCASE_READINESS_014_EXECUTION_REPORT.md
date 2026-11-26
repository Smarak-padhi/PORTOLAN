# PORTOLAN — SHOWCASE READINESS LOOP 014
## Execution Report

**Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Baseline Commit (RC-001):** `4ec91e59e16effdb17595b1487276a6c8443311b` (`main`, preserved untouched)  
**Working Branch:** `showcase/dec-2026-readiness` (branched from `4ec91e59e16effdb17595b1487276a6c8443311b`)  
**Current HEAD:** `4ec91e59e16effdb17595b1487276a6c8443311b` (changes staged/present in working tree on `showcase/dec-2026-readiness`, uncommitted so `4ec91e59` remains clean until reviewed)  
**Date:** 26 November 2026

---

## 1. Files Changed & Why

### Application Source & Tests
| File | Priority | Summary of Change |
|---|---|---|
| `apps/desktop/src/renderer/components/cartography/pdfNavigation.ts` *(new)* | **P0** | Added `normalizeDocumentId`, `toMapDocumentPlaceId`, `normalizePdfPageNumber`, and `resolvePdfNavigationTarget` to resolve raw IDs, `doc_` IDs, and cited filenames without silent fallback to unrelated documents. |
| `apps/desktop/src/renderer/App.tsx` | **P0 / P1-A / P1-D** | Added `handleOpenPdfEvidence` + direct `PortolanEmbeddedPdfReader` overlay (preserving `DISCOVERY` and `SESSIONS` context) + error alert banner; fixed `CourseWorkspace` `onViewOnMap` to focus `course_${courseId}`; wired `InstrumentSpine` `isIpcConnected` and `isWalActive` from `isDesktopBridgeAvailable()` and `bridge.getHealth()`. |
| `apps/desktop/src/renderer/components/tutor/LearningSessionWorkspace.tsx` | **P0** | Resolved citation clicks against `currentSession.sourceReferences` so `documentId` is passed when available (with filename fallback). |
| `apps/desktop/src/renderer/components/cartography/PortolanCartographicWorkspace.tsx` | **P0 / P1-A** | Updated `initialPlaceId` matching to accept exact, `doc_`, or `course_` prefixed IDs and show feedback instead of silently selecting an unrelated course when an explicit target is missing. |
| `apps/desktop/src/renderer/components/studio/AdaStudyFolio.tsx` | **P1-B** | Removed silent mixing of `DEFAULT_FOLIO_NOTES` with SQLite `STUDY_NOTE` records; starts empty `[]`, loads only real SQLite notes, and places sample templates behind an explicit opt-in button with `SAMPLE TEMPLATE` badge. |
| `apps/desktop/src/tutor/contextAssemblyService.ts` | **P1-C** | Updated `queryPersonalNotes(keywords, courseId)` to filter `ideas_vault` by `courseId`, course `code`, and course `title` when `courseId` is provided. |
| `apps/desktop/src/renderer/components/studio/InstrumentSpine.tsx` | **P1-D** | Removed hardcoded `isWalActive = true`, `isIpcConnected = true`, and static `ACL: Verified Windows Authority` tooltip; added honest `Unknown` / `Offline` / `Active` rendering. |
| `apps/desktop/src/__tests__/showcase-readiness-014.test.ts` *(new)* | **P0 / P1** | Added 7 regression tests covering PDF resolution, missing-doc rejection, course-specific note filtering, and static honesty contracts. |

### Architecture & Readiness Deliverables (`audit/`)
- `audit/SHOWCASE_READINESS_014_PDF_NAVIGATION.md`
- `audit/SHOWCASE_READINESS_014_REGRESSION_RESULTS.md`
- `audit/WORKSPACE_INTELLIGENCE_ARCHITECTURE.md`
- `audit/OBSCURA_INTEGRATION_EVALUATION.md`
- `audit/SHOWCASE_READINESS_014_RISK_REGISTER.md` (updated)
- `audit/SHOWCASE_READINESS_014_EXECUTION_REPORT.md` (this report)

---

## 2. Defects Fixed

1. **P0 — PDF Evidence Navigation (`DISCOVERY` & `SESSIONS`):** Citation pills and discovery evidence buttons now resolve the exact document, open `PortolanEmbeddedPdfReader` at the 1-based cited page, preserve the originating session/discovery context, and surface an explicit error on missing documents.
2. **P1-A — Course-to-Map Navigation:** `CourseWorkspace` "View on Map" now focuses `course_${courseId}` on `MAP`.
3. **P1-B — Study Folio Sample Isolation:** `AdaStudyFolio` no longer mixes hardcoded sample notes into user SQLite notes.
4. **P1-C — Course-Specific Personal Notes:** `ContextAssemblyService.queryPersonalNotes` now filters by `courseId` / course `code` / course `title`.
5. **P1-D — Instrumentation Accuracy:** `InstrumentSpine` no longer fabricates `WAL: Active` / `IPC: Linked` via hardcoded `true` defaults.

---

## 3. Tests Executed & Actual Outcomes **[TEST-VERIFIED]**

- `npm run typecheck`: **PASS (0 errors)** across all 4 workspaces.
- `npx vitest run apps/desktop/src/__tests__/showcase-readiness-014.test.ts apps/desktop/src/__tests__/embedded-pdf-reader.test.ts apps/desktop/src/tutor/__tests__/tutorEngine.test.ts`: **50 / 50 passed** (`5.19s`).
- `npx vitest run --maxWorkers=1 apps/desktop/src/onboarding.test.ts apps/desktop/src/__tests__/pdf-performance.test.ts apps/desktop/src/__tests__/showcase-readiness-014.test.ts`: **34 / 34 passed** (`9.41s`; `pdf-performance.test.ts` initial load `127.66ms`).
- `npx vitest run --maxWorkers=2`: **121 / 121 test files passed, 1,902 / 1,902 tests passed** (`542.12s`).

---

## 4. Manual Verification & Windows Package Status

- **Windows Build & Packaging:** `npm run build` and `npm run package:windows` succeeded (`exit 0`), producing `dist-package/Portolan-Setup.exe`, `dist-package/Portolan-0.0.1-win32-x64.zip`, and `dist/windows/manifest.json`.
- **Manual GUI Verification:** **[NOT-MANUALLY-VERIFIED]** in interactive Electron GUI during this CLI session. Live Windows click-through verification of PDF navigation, Course-to-Map, Study Folio, and Telemetry Bezel is required before 5 December 2026.

---

## 5. Known Limitations

- **Personal Compass & Contextual Learning (P2):** Left as a documented, scoped capability in `SHOWCASE_READINESS_014_PERSONALIZATION_FEASIBILITY.md` rather than rushing implementation before P0/P1 stabilization and manual GUI verification.
- **Workspace Intelligence & Obscura:** Documented as architecture research only (`WORKSPACE_INTELLIGENCE_ARCHITECTURE.md`, `OBSCURA_INTEGRATION_EVALUATION.md`), not bundled or implemented.
- **Gravitas Donor Repo (`C:\Users\smara\Desktop\Multi-agent`):** Untouched.

---

## 6. Rollback Instructions

To restore RC-001 at any time:
```powershell
cd C:\Users\smara\Desktop\PORTOLAN
git checkout main
```
`main` remains untouched at `4ec91e59e16effdb17595b1487276a6c8443311b`.

---

## 7. Recommended Next Mission

1. Commit verified changes on `showcase/dec-2026-readiness`.
2. Execute the **manual Windows desktop GUI verification checklist** on `dist-package/Portolan-Setup.exe` (PDF evidence jumps from `DISCOVERY` and `SESSIONS`, Course-to-Map, Study Folio, Telemetry Bezel).
3. If time permits before 3 December 2026, implement the bounded **P2 Personal Compass** slice (`personal_compass` table + opt-in `ContextAssemblyService` injection) with adversarial tests, then freeze for 4 December rehearsal.
