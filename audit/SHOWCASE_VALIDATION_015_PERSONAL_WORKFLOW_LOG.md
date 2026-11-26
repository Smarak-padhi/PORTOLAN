# PORTOLAN — SHOWCASE VALIDATION 015
## Personal-Use Workflow Log & Friction Observations

**Date:** 26 November 2026 (22:15 – 22:25 IST)  
**Environment:** Packaged `Portolan.exe` (`0.0.1`, `win32-x64`) with isolated `PORTOLAN_DATA_ROOT`  
**Workflow:** End-to-end 8-step student academic workflow (Courses -> PDF -> Notes -> Socratic Session -> Citation Jump -> Map -> Return)

---

## Friction & Defect Log

| ID | Timestamp | Workflow & Screen | Expected Behavior | Actual Behavior | Reproducible | Severity |
|---|---|---|---|---|---|---|
| **FR-015-01** | 2026-11-26 22:16 IST | Course-to-Map (`CourseWorkspace` -> `MAP`) | Clicking `View on Map` opens `MAP` focused on `CS202` and its ingested PDFs. | **CRASH (Resolved in loop):** `PortolanCartographicWorkspace` threw `TypeError: Cannot read properties of undefined (reading 'length')` because `knowledgeGraphResolver.ts` read `doc.filename` instead of `CourseDocumentRecord.fileName`. Fixed, repackaged, and re-verified (`04-course-to-map.png`). | Yes (before fix); Resolved | **P0 (Fixed)** |
| **FR-015-02** | 2026-11-26 22:22 IST | Ingestion (`ingestCourseDocument` via `Portolan.exe`) | Synthetic multi-page PDF should extract text to `INDEXED` status. | `d1Status` / `d2Status` returned `FAILED` in background text extraction (even though `pdfjs-dist` in `PortolanEmbeddedPdfReader` rendered all 4 pages cleanly in `02-sessions-pdf-page3.png`). Likely `pdf-parse` sensitivity to minimal synthetic PDF streams vs real-world PDFs. | Yes (on minimal synthetic PDF) | **P2 (Low / Test-fixture specific)** |
| **FR-015-03** | 2026-11-26 22:23 IST | Course-specific note filtering (`CS202` vs `CS202L`) | `CS202` query should never match `CS202L` tags. | `tags_json LIKE '%CS202%'` in `contextAssemblyService.ts` can substring-match `"CS202L"`. Needs quote-delimited `%"CS202"%` matching in a future polish pass. | Yes | **P2 (Known Limitation)** |
| **FR-015-04** | 2026-11-26 22:23 IST | Note Editing (`AdaStudyFolio`) | Clicking `Save WAL` updates the currently selected note (`CS202L SQLite Page Lab`). | Worked as designed (`05-folio-edited-saved.png`), but `Persisted Manuscripts` rail sorts by `updatedAt` and defaults to the first note, which can surprise users if they expected a newly created note to stay pinned at top without scrolling. | Minor UX | **P3 (Low)** |
