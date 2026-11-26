# PORTOLAN — SHOWCASE READINESS 014
## Product Audit: RC-001 Reality & Showcase Gaps

**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Baseline Commit:** `4ec91e59e16effdb17595b1487276a6c8443311b` (`main`)  
**Audit Date:** 26 November 2026  
**Scope:** Read-only source inspection of the six canonical destinations, persistence schemas, tutor context assembly, and IPC boundaries.

---

## 1. Evidence Classification Legend

Every finding in this document is tagged by evidence type:
- **[INSPECTED]**: Directly observed in source code during this session.
- **[TEST-VERIFIED]**: Observed in automated test definitions/execution.
- **[NOT-MANUALLY-VERIFIED]**: Runtime Electron GUI behavior not yet executed interactively in this audit.
- **[RECOMMENDATION]**: Engineering action derived from inspected evidence.

---

## 2. Six Canonical Destinations — Current State

Defined in `apps/desktop/src/renderer/components/studio/InstrumentSpine.tsx` (`SurfaceMode` and `spine-nav-*` buttons) and routed in `apps/desktop/src/renderer/App.tsx` (lines 905–1115).

| Destination | Component(s) | Current Capabilities **[INSPECTED]** | Showcase Readiness |
|---|---|---|---|
| **1. COURSES** | `CourseHub.tsx`, `CourseWorkspace.tsx`, `AssignmentBreakdownView.tsx`, `SocraticTutorDrawer.tsx` | Create/edit/delete courses, discover local coursework folders, import PDFs with SHA-256 + chunking + FTS5 search, assignment breakdown into milestones, per-assignment Socratic Tutor drawer. | **Strong** — Core academic workflow is complete and backed by SQLite (`ingestionStorage.ts`). |
| **2. SESSIONS** | `LearningSessionWorkspace.tsx`, `tutorEngine.ts`, `contextAssemblyService.ts`, `sessionStorage.ts`, `prompts.ts` | Persistent multi-turn Socratic sessions across 5 modes (`CONCEPT`, `GUIDED_PROBLEM`, `DEBUG_CODE`, `EXAM_PREP`, `CONNECT_TOPICS`), 3 help levels (`NUDGE`, `CONCEPT_STRATEGY`, `DEEP_HELP`), grounding basis badges (`SOURCE_GROUNDED`, `MIXED`, `GENERAL_KNOWLEDGE`, `INSUFFICIENT_CONTEXT`), clickable citation pills, inline student synthesis note capture. | **Strong with 1 P0 defect** — Citation click calls `onOpenPdfPage(docId, page)` in `App.tsx:1001`, which drops `_pageNumber` and fails to open the PDF reader. |
| **3. LIBRARY** | `LibraryView.tsx`, `libraryService.ts`, `libraryScanner.ts`, `libraryStorage.ts` | Add/relink/remove folder roots without moving original student files, scan preview, incremental scan with progress/cancellation, integrity check, duplicate detection, FTS5 snippet search (`SafeSnippetView` XSS-safe). | **Strong with 1 P1 gap** — `handleOpenFile` (`LibraryView.tsx:401`) opens files via OS shell (`bridge.openFile`) instead of opening PDFs inside `PortolanEmbeddedPdfReader`. |
| **4. DISCOVERY** | `DiscoveryInboxView.tsx`, `topicDiscoveryService.ts`, `connectionSuggestionService.ts`, `discoveryStorage.ts` | Scans library docs & notes for academic topics, generates explainable connection candidates with evidence excerpts, student Accept/Dismiss workflow, Cross-Course Concepts tab, Discovered Topics catalog. | **Good with 1 P0 defect** — Clicking "Open PDF" (`onOpenPdfReader` in `App.tsx:981`) drops `_pageNumber`, passes unprefixed `documentId` to `MAP`, and does not open the PDF reader. |
| **5. MAP** | `PortolanCartographicWorkspace.tsx`, `knowledgeGraphResolver.ts`, `PortolanEmbeddedPdfReader.tsx`, `cartographicModel.ts` | Deterministic SVG topological graph (pan/zoom, search, type filters, breadcrumbs, back/forward history), Waypoint Inspector, custom user connection drawing, slide-over chunk drawer, and embedded `pdfjs-dist` Canvas PDF reader with page jump, evidence panel, and in-doc search. | **Strong with wiring gaps** — `initialPlaceId` expects `doc_${id}` / `course_${id}` prefixes; `onOpenWorkspaceExplorer` (`App.tsx:932`) still routes to legacy `PROJECTS` surface. |
| **6. ADA_FOLIO** | `AdaStudyFolio.tsx`, `KnowledgeHubEngine.ts` | Full-height Markdown + KaTeX math study notebook (`preview` / `edit` / `split`), flashcard study mode, Obsidian-compatible Markdown export, saves to `ideas_vault` (`STUDY_NOTE`). | **Moderate** — Always appends 3 hardcoded `DEFAULT_FOLIO_NOTES` (`AdaStudyFolio.tsx:28-106, 145-149`) alongside real SQLite notes; flashcards use hardcoded `DEFAULT_FLASHCARDS` (`KnowledgeHubEngine.ts:35`). |

### Vestigial / Non-Canonical Surfaces Still Present in `App.tsx` **[INSPECTED]**
- `SANCTUARY` (`SanctuaryIndex.tsx`), `STUDIO` (`StudioScene.tsx`), `GRAV_PROTOTYPE` (`GravPrototypeInspector.tsx`), `SUBJECTS` & `PROJECTS` (`WorkspaceExplorer.tsx` + `ProjectMemoryVault.tsx`) remain in `SurfaceMode` (`InstrumentSpine.tsx:4-15`) and `App.tsx:905-1115`.
- `InstrumentSpine.tsx` removed their buttons in Loop 013, **except** `MAP` still exposes `onOpenWorkspaceExplorer` which switches `activeSurface` to `'PROJECTS'` (`App.tsx:932-934`).

---

## 3. Existing Persistence, Settings, Context Assembly & IPC Boundaries **[INSPECTED]**

### 3.1 User Settings & Profile Models
- **Portable JSON Config (`packages/core/src/config.ts`)**: `GravitasConfig` (`version: 1`) stored at `<dataRoot>/config.json` with atomic temp-file write + rename and `.corrupt-<ts>` recovery. Currently stores `onboarding` (`completed`, `step`, `operatingMode`, `selectedHarnesses`, `providerConfigured`, `preferences` such as `persona`, `customSubjects`, `theme`, `defaultDenyCloudEgress`).
- **No Student Personal Compass Model Exists**: Searching `apps/desktop/src` and `packages/core/src` confirmed there is no `personal_compass` table, no `user_profile` model, and no degree/branch/semester/career-goal fields anywhere in `config.json` or SQLite.

### 3.2 SQLite Schemas
1. **Academic / Workspace DB (`ideas-vault.db` in resolved data root, `packages/core/src/paths.ts:61`)**:
   - `ingestionStorage.ts`: `courses`, `course_documents`, `document_chunks`, `document_chunks_fts` (FTS5), `assignment_analyses`, `assignment_plans`.
   - `libraryStorage.ts`: `library_folder_roots`, `library_files`, `library_document_chunks`, `library_chunks_fts` (FTS5).
   - `discoveryStorage.ts`: `discovered_topics`, `connection_suggestions`.
   - `sessionStorage.ts`: `learning_sessions`, `learning_session_messages`.
   - `recentActivityService.ts`: `recent_learning_activity`.
   - `ideasVault.ts`: `ideas_vault`, `knowledge_links`, `workspace_nodes`, `workspace_file_references`, `project_vault_documents`, `project_vault_revisions`, `workspace_repositories`, `task_export_receipts`.
2. **Kernel DB (`packages/core/src/kernel/persistence/schema.ts`)**:
   - `schema_migrations`, `work_sessions`, `runs`, `tasks`, `durable_events`, `command_receipts`, `durable_jobs`, `k5_verification_receipts`, `model_observations`.

### 3.3 Tutor Context Assembly
- `ContextAssemblyService` (`apps/desktop/src/tutor/contextAssemblyService.ts`): Assembles bounded context (~14,000 chars / 3,500 tokens) across 5 priority tiers:
  1. Explicitly selected excerpt or active anchor
  2. Session `sourceReferences`
  3. Course document chunks (`document_chunks` LIKE query)
  4. Student-authored personal notes (`ideas_vault WHERE collection = 'STUDY_NOTE'`) — *Note: `courseId` parameter at line 272 is currently unused in the SQL query*
  5. Accepted `knowledge_links`
- `prompts.ts`: `TUTOR_CORE_PHILOSOPHY` enforces Socratic rules, `[DocumentName, p. X]` citation format, and untrusted-document containment (`<<<UNTRUSTED_COURSE_DOCUMENTS_START>>>`). `classifyGroundingBasis` (lines 140–177) requires non-empty `textSnippet` on verified citations to grant `SOURCE_GROUNDED`.

### 3.4 IPC Boundaries
- `apps/desktop/src/preload/index.ts` exposes a strict allowlisted `PortolanDesktopBridge` / `GravitasDesktopBridge` via `contextBridge` (zero direct `ipcRenderer`, `fs`, `child_process`, or `sqlite` access in renderer).
- `apps/desktop/src/renderer/bridge.ts` resolves `window.portolanDesktop ?? window.gravitasDesktop`.
- `apps/desktop/src/main/index.ts` registers all `ipcMain.handle('gravitas:...', ...)` handlers.

---

## 4. Capabilities Demonstrable Without Modification **[INSPECTED]**

1. **Course & Assignment Workflow**: Creating courses, importing PDFs, FTS5 search within courses, viewing extracted assignment breakdowns and milestones.
2. **Personal Library Indexing**: Adding local folders, previewing counts, incremental scanning, duplicate detection, integrity checks, and FTS5 snippet search without moving student files.
3. **Knowledge Discovery**: Running topic extraction and generating explainable connection suggestions with evidence excerpts; accepting/dismissing suggestions.
4. **Cartographic Knowledge Map**: Pan/zoom, search, type filtering, waypoint inspection, and opening the embedded `pdfjs-dist` PDF reader directly from a Document/Citation waypoint on the map.
5. **Socratic Learning Sessions**: Multi-turn Socratic dialogue with mode switching, help levels, grounding basis badges, and inline student synthesis note saving.
6. **Backup & Restore Integrity**: SQLite `VACUUM INTO` snapshot + SHA-256 manifest verification (verified by existing test suites).

---

## 5. Broken, Incomplete, Confusing, or Unreliable Showcase Workflows

| ID | Severity | Location **[INSPECTED]** | Observed Defect | Showcase Impact |
|---|---|---|---|---|
| **DEF-01** | **P0** | `App.tsx:981-984` (`DISCOVERY`), `App.tsx:1001-1004` (`SESSIONS`), `knowledgeGraphResolver.ts:370` | `onOpenPdfReader` / `onOpenPdfPage` pass raw `documentId` to `setFocusedMapPlaceId(documentId)` (which expects `doc_${id}`), discard `_pageNumber`, and switch to `MAP` without opening `PortolanEmbeddedPdfReader`. | Clicking a citation in SESSIONS or evidence in DISCOVERY fails to open the cited PDF page — breaks the flagship "source-grounded evidence jump" demo moment. |
| **DEF-02** | **P1** | `App.tsx:951-953` (`CourseWorkspace.tsx`) | `onViewOnMap={() => setActiveSurface('MAP')}` does not set `focusedMapPlaceId` to `course_${courseFlow.courseId}`. | "View on Map" from a course lands on default map selection instead of focusing that course. |
| **DEF-03** | **P1** | `AdaStudyFolio.tsx:28-106, 145-149` & `KnowledgeHubEngine.ts:35` | `DEFAULT_FOLIO_NOTES` (3 sample notes) are always appended alongside real SQLite notes; flashcards are hardcoded in `DEFAULT_FLASHCARDS`. | Audience may see sample CS 161 / OS notes mixed into the demo student's notes unless filtered or clearly seeded. |
| **DEF-04** | **P1** | `InstrumentSpine.tsx:288, 414` & `App.tsx:747-757` | Telemetry Bezel props `isWalActive` and `isIpcConnected` default to `true` and are not wired from `App.tsx` health state; tooltip claims "ACL: Verified Windows Authority" statically. | Misleading static status indicator if IPC/WAL ever degrades during a live demo. |
| **DEF-05** | **P1** | `contextAssemblyService.ts:270-298` | `queryPersonalNotes(keywords, courseId)` ignores `courseId` in the SQL query. | Notes from unrelated courses can be pulled into a course-specific Socratic session if keywords overlap. |
| **DEF-06** | **P1** | `LibraryView.tsx:401-410` | Clicking Open on a PDF in Library launches the external OS viewer (`bridge.openFile`) instead of the embedded `PortolanEmbeddedPdfReader`. | Breaks in-app continuity during live demo if presenter opens a PDF from Library. |
| **DEF-07** | **P2/P3** | `App.tsx:932-934`, `WorkspaceExplorer.tsx` | `MAP` -> `onOpenWorkspaceExplorer` jumps to legacy `PROJECTS` (`WorkspaceExplorer`), which is visually and data-wise separate from the 6 canonical destinations. | Confusing if clicked accidentally during the showcase. |
