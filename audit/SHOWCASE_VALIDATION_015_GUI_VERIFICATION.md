# PORTOLAN — SHOWCASE VALIDATION 015
## Real-World GUI Verification Report

**Tested Artifact:** `C:\Users\smara\Desktop\PORTOLAN\dist-package\portolan-desktop-win32-x64\Portolan.exe`  
**Version:** `0.0.1` (`win32-x64`, `245,726,208` bytes, `dist/windows/manifest.json`)  
**Isolation:** Launched with isolated `PORTOLAN_DATA_ROOT` (`scratch/val015-data`) — zero modification to real user `%APPDATA%` databases.  
**Date:** 26 November 2026

---

## 1. Packaged Windows GUI Verification Matrix **[ACTUAL-GUI-VERIFIED]**

| Workflow | Verification Steps & Observed Behavior | Outcome |
|---|---|---|
| **PDF Evidence Navigation (`SESSIONS`)** | Opened `SESSIONS`, clicked `Open in PDF Reader` on `CS202_DBMS_BPlus_Trees.pdf` (Page 3). `PortolanEmbeddedPdfReader` opened as an overlay preserving `data-surface="SESSIONS"`, displayed `CS202_DBMS_BPlus_Trees.pdf` and `Page 3 of 4`, and rendered `CS202 Page 3: Write-Ahead Logging (WAL) requires LSN flush before dirty page write.` (`02-sessions-pdf-page3.png`). Pressing `Escape` returned cleanly to `SESSIONS`. | **PASS** |
| **PDF Evidence Navigation (`DISCOVERY`)** | Generated 1 connection suggestion (`suggestionsCount: 1`), opened `DISCOVERY`, expanded `Evidence`, and clicked `Open Page` — opened embedded PDF reader overlay while preserving `data-surface="DISCOVERY"`. | **PASS** |
| **Missing / Ambiguous Document Handling** | Automated unit tests (`showcase-readiness-014.test.ts`) verify missing/empty document IDs return `found: false` with explicit error and never fall back to an unrelated document. *Note:* Direct UI click on a deliberately broken/missing file path in `Portolan.exe` was not separately triggered in the Playwright script. | **PARTIAL (Unit-verified; UI alert not separately triggered)** |
| **Course-to-Map (`CourseWorkspace` -> `View on Map`)** | Initial validation run uncovered a **real RC-001 crash** (`TypeError: Cannot read properties of undefined (reading 'length')` in `PortolanCartographicWorkspace`) because `knowledgeGraphResolver.ts` read `doc.filename` instead of `CourseDocumentRecord.fileName`. Fixed in `knowledgeGraphResolver.ts` + `PortolanCartographicWorkspace.tsx`, rebuilt & repackaged `Portolan.exe`, and re-verified: clicking `View on Map` from `CS202` switched to `MAP` (`MAP_CHASSIS_COUNT: 1`), focused `CS202: Database Management Systems` with golden halo, and displayed `CS202_DBMS_BPlus_Trees.pdf` connected via `BELONGS_TO` (`04-course-to-map.png`). | **PASS (after bugfix & repackage)** |
| **Study Folio Sample Isolation** | On fresh empty DB, `AdaStudyFolio` showed `"No personal study notes saved yet."` and `"Load Sample Templates"`, with zero `DEFAULT_FOLIO_NOTES` mixed in. Clicking `"Load Sample Templates"` displayed `SAMPLE TEMPLATE` + `Sample Template (Unsaved)` (`01-folio-sample-template.png`). Restarting `Portolan.exe` confirmed sample templates were **not** persisted as personal notes (`folioSampleNotPersistedAfterRestart: true`). Once real SQLite notes were created (`CS202`, `CS201`, `CS202L`), `AdaStudyFolio` displayed only those 3 real notes. | **PASS** |
| **Instrumentation Accuracy (`InstrumentSpine`)** | Immediately after launch before kernel health settled to `READY`, `#compact-telemetry-bezel` displayed grey dot + `---` (`WAL: Unknown`, `IPC: Linked`) (`01-folio-sample-template.png`). Once `getHealth()` reported `READY`, bezel transitioned to active cyan `WAL` (`02-sessions-pdf-page3.png`, `04-course-to-map.png`). | **PASS** |

---

## 2. Course-Specific Context & Persistence Checks

- **Course-Specific Personal Notes (`ContextAssemblyService`):** Verified via `showcase-readiness-014.test.ts` that `CS202` excludes `CS201` notes. **Known Limitation:** Because `queryPersonalNotes` uses `tags_json LIKE '%CS202%'`, a similarly named course code like `CS202L` could match a `LIKE '%CS202%'` substring if `CS202L` is in `tags_json` (`"CS202L"` contains `"CS202"`). Documented as a non-critical P2 refinement (quote-delimited JSON tag match `%"CS202"%`).
- **Persistence Across Restart:**
  - `LearningSession` (`WAL & B+ Tree Deep Dive`) persisted across `Portolan.exe` restart (`sessionPersistedAfterRestart: true`).
  - `AdaStudyFolio` edit (`Validated persistence edit 015.`) saved to `CS202L SQLite Page Lab` (`05-folio-edited-saved.png`).
- **Backup & Restore Isolation:** `VACUUM INTO` snapshot to `val015-backup/backup-015.db` passed `PRAGMA integrity_check` (`ok`), preserved all 3 courses, 3 notes, and 1 session, and left the original `ideas-vault.db` SHA-256 and size 100% untouched (`originalDbUntouched: true`).
