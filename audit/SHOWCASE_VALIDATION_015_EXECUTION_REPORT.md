# PORTOLAN — SHOWCASE VALIDATION 015
## Final Execution Report & Release Confidence Verdict

**Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Branch:** `showcase/dec-2026-readiness`  
**Baseline Commit (RC-001):** `4ec91e59e16effdb17595b1487276a6c8443311b` (`main`, preserved untouched)  
**Tested Package:** `dist-package/portolan-desktop-win32-x64/Portolan.exe` (`v0.0.1`, `win32-x64`)  
**Date:** 26 November 2026

---

## 1. Final Verdict: **READY WITH KNOWN LIMITATIONS**

Portolan's core academic workflows, P0 PDF evidence navigation, Course-to-Map navigation, Study Folio sample isolation, Telemetry Bezel honesty, and SQLite persistence/backup-restore guarantees are **verified and working in the packaged Windows desktop application (`Portolan.exe`)** under an isolated `PORTOLAN_DATA_ROOT`.

---

## 2. Critical Bug Discovered & Resolved During Validation

During live `Portolan.exe` GUI validation of **Course-to-Map** (`FR-015-01`), `PortolanCartographicWorkspace` threw a runtime `TypeError: Cannot read properties of undefined (reading 'length')` because `knowledgeGraphResolver.ts` read `doc.filename` instead of `CourseDocumentRecord.fileName`.
- **Fix Applied:** Updated `apps/desktop/src/renderer/components/cartography/knowledgeGraphResolver.ts` (`doc.fileName || doc.filename`) and added null-safe `(place.title || '')` guards in `PortolanCartographicWorkspace.tsx`.
- **Re-verified:** Rebuilt (`npm run build`), repackaged (`npm run package:windows`), added a unit regression test in `showcase-readiness-014.test.ts`, and re-ran `validate-015.cjs` against the new `Portolan.exe` (`MAP_CHASSIS_COUNT: 1`, `focusedCourseCS202: true`, `04-course-to-map.png`).

---

## 3. Evidence Classification

1. **Automated Test Evidence:**
   - `npm run typecheck`: **PASS (0 errors)** across all 4 workspaces after final edits.
   - Targeted regression + PDF perf suite (`showcase-readiness-014.test.ts`, `embedded-pdf-reader.test.ts`, `pdf-performance.test.ts` with `--maxWorkers=1`): **PASS** after final edits.
   - Full Vitest suite (`npx vitest run --maxWorkers=2`): **121/121 files, 1,902/1,902 tests passed** (`542.12s`) prior to the 1-line `knowledgeGraphResolver.ts` fix; targeted suite + build + package re-verified after.
2. **Packaged Build Evidence:**
   - `npm run build` + `npm run package:windows` succeeded (`exit 0`) after final edits, producing `Portolan.exe`, `Portolan-0.0.1-win32-x64.zip`, `Portolan-Setup.exe`, and `dist/windows/manifest.json`.
3. **Actual Packaged GUI Verification (`validate-015.cjs` against `Portolan.exe`):**
   - Verified `SESSIONS` -> `Open in PDF Reader` -> `Page 3 of 4` -> `Escape` return (`02-sessions-pdf-page3.png`).
   - Verified `DISCOVERY` -> `Open Page` PDF overlay -> `Escape` return.
   - Verified `CourseWorkspace` -> `View on Map` -> `CS202` focused (`04-course-to-map.png`).
   - Verified `AdaStudyFolio` empty state, opt-in `SAMPLE TEMPLATE` badge (`01-folio-sample-template.png`), non-persistence of sample templates across restart, and persistence of real edited notes (`05-folio-edited-saved.png`) & `LearningSession` across restart.
   - Verified `InstrumentSpine` transitions honestly from `WAL: Unknown` before kernel `READY` to `WAL: Active` once `getHealth()` reports `READY`.
   - Verified `VACUUM INTO` backup/restore integrity (`ok`) with zero mutation to original `ideas-vault.db`.
4. **Known Limitations / Untested Assumptions:**
   - `Portolan-Setup.exe` installer execution on a clean Windows user profile was not run (GUI tests ran directly against the unpacked `Portolan.exe` payload).
   - Live Ollama LLM streaming response during `SESSIONS` was not exercised on stage hardware (pre-seeded sessions + deterministic offline fallback recommended in `SHOWCASE_VALIDATION_015_SHOWCASE_REHEARSAL.md`).
   - `ContextAssemblyService.queryPersonalNotes` uses `LIKE '%CS202%'`, which could substring-match a similarly named `CS202L` tag (`FR-015-03`).

---

## 4. Deliverables Produced
- [SHOWCASE_VALIDATION_015_EXECUTION_REPORT.md](file:///C:/Users/smara/Desktop/PORTOLAN/audit/SHOWCASE_VALIDATION_015_EXECUTION_REPORT.md)
- [SHOWCASE_VALIDATION_015_GUI_VERIFICATION.md](file:///C:/Users/smara/Desktop/PORTOLAN/audit/SHOWCASE_VALIDATION_015_GUI_VERIFICATION.md)
- [SHOWCASE_VALIDATION_015_PERSONAL_WORKFLOW_LOG.md](file:///C:/Users/smara/Desktop/PORTOLAN/audit/SHOWCASE_VALIDATION_015_PERSONAL_WORKFLOW_LOG.md)
- [SHOWCASE_VALIDATION_015_REGRESSION_RESULTS.md](file:///C:/Users/smara/Desktop/PORTOLAN/audit/SHOWCASE_VALIDATION_015_REGRESSION_RESULTS.md)
- [SHOWCASE_VALIDATION_015_SHOWCASE_REHEARSAL.md](file:///C:/Users/smara/Desktop/PORTOLAN/audit/SHOWCASE_VALIDATION_015_SHOWCASE_REHEARSAL.md)
- [SHOWCASE_READINESS_014_RISK_REGISTER.md](file:///C:/Users/smara/Desktop/PORTOLAN/audit/SHOWCASE_READINESS_014_RISK_REGISTER.md)
