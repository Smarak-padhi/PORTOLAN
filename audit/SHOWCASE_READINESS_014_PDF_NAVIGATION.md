# PORTOLAN — SHOWCASE READINESS 014
## PDF Evidence Navigation Restoration Report

**Branch:** `showcase/dec-2026-readiness`  
**Baseline:** `4ec91e59e16effdb17595b1487276a6c8443311b` (RC-001)  
**Date:** 26 November 2026

---

## 1. Root Cause Analysis **[INSPECTED]**

Prior to this fix, opening a PDF citation or evidence link from `DISCOVERY` or `SESSIONS` failed for three compounded reasons:
1. `App.tsx` (`981-984` and `1001-1004`) passed raw `documentId` to `setFocusedMapPlaceId(documentId)` and switched to `MAP` without opening `PortolanEmbeddedPdfReader`.
2. `knowledgeGraphResolver.ts` (`370`) assigns `DOCUMENT` place IDs using the `doc_${doc.id}` prefix, so unprefixed `documentId` values failed to match in `PortolanCartographicWorkspace.tsx` (`199`), silently falling back to the first course.
3. `_pageNumber` was discarded in both `App.tsx` callbacks, and `LearningSessionWorkspace.tsx` (`884`) passed `cite.fileName` rather than `documentId` when clicking inline citation pills.

---

## 2. Implemented Solution **[INSPECTED]**

1. **Shared Document & Page Resolver (`apps/desktop/src/renderer/components/cartography/pdfNavigation.ts`):**
   - `normalizeDocumentId`: strips `doc_` prefix when present while preserving raw IDs.
   - `toMapDocumentPlaceId`: normalizes to `doc_<id>` for Map place focusing.
   - `normalizePdfPageNumber`: enforces 1-based positive integer page numbers (`>= 1`).
   - `resolvePdfNavigationTarget`: resolves either a raw `documentId`, `doc_<id>`, or cited `fileName` against `listCourseDocuments()`. Returns `{ found: false, error }` if missing/empty—never silently navigating to an unrelated document.
2. **Direct Context-Preserving PDF Overlay (`apps/desktop/src/renderer/App.tsx`):**
   - `handleOpenPdfEvidence` resolves the target document via `bridge.listCourseDocuments()`, then opens `PortolanEmbeddedPdfReader` directly over the active surface (`DISCOVERY` or `SESSIONS`).
   - Pressing `Esc` or clicking **Return** closes the overlay while keeping the originating `SESSIONS` conversation or `DISCOVERY` tab intact.
   - Missing or unresolvable documents display a dismissible `role="alert"` banner instead of navigating to an unrelated place.
3. **Citation ID Lookup in `LearningSessionWorkspace.tsx` (`881-903`):**
   - Matches `cite.fileName` against `currentSession.sourceReferences` to pass `documentId` when available (with `resolvePdfNavigationTarget` handling filename fallback).
4. **Defensive Map Place Resolution (`PortolanCartographicWorkspace.tsx` `198-216`):**
   - Matches `initialPlaceId`, `doc_${initialPlaceId}`, or `course_${initialPlaceId}` and shows explicit feedback if an explicit `initialPlaceId` is missing instead of silently selecting an unrelated course.

---

## 3. Verification Status

- **Automated Tests (`showcase-readiness-014.test.ts` + `embedded-pdf-reader.test.ts`):** **PASS** (18/18 tests across both files).
- **Manual Windows Desktop Verification:** **[NOT-MANUALLY-VERIFIED]** in interactive Electron GUI during this CLI session; requires live click-through verification on Windows desktop before 5 December 2026.
