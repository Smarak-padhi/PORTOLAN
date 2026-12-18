# Verified Product Inventory (Commit `38c524f` → Phase 10)

| # | Capability | Production Call Path | Classification | Notes |
|---:|---|---|---|---|
| 1 | Academic Workspace | `CourseHub.tsx` / `CourseWorkspace.tsx` -> `preload` -> `main/index.ts` -> `DocumentIngestionService`, `AssignmentBreakerEngine` | **Production-functional** | End-to-end SQLite CRUD + assignment breakdown. |
| 2 | Engineering Passport | `PersonalCompassModal.tsx` -> `studyDataIpc.ts` -> `PersonalCompassStorage`, `LocalProfileRegistry` | **Production-functional** | Profile-scoped storage, export, and service-resetting switch. |
| 3 | University & Syllabus Intelligence | `AcademicIntelligencePanel.tsx` -> `academicIpc.ts` -> `SqliteAcademicIntelligenceStorage` -> `@portolan/domain/academic/syllabus.ts` | **Production-functional** | Preview-first syllabus parsing + unit plans. |
| 4 | Resource Navigator | `AcademicIntelligencePanel.tsx` -> `academicIpc.ts` -> `resourceDiscovery.ts` -> `@portolan/domain/academic/resourceNavigator.ts` | **Production-functional** | Preview-before-import; local, SSRF-guarded web, Drive link. |
| 5 | PDF Ingestion & Reader | `CourseWorkspace.tsx` / `PortolanEmbeddedPdfReader.tsx` -> `DocumentIngestionService` | **Production-functional** | Chunking, FTS5 indexing, `pdfjs-dist` viewer. |
| 6 | OCR | `CourseWorkspace.tsx` -> `studyDataIpc.ts` (`ocrReindexDocument`) -> `ocrService.ts` | **Production-functional** | Offline-first (`PORTOLAN_OCR_ALLOW_DOWNLOAD !== '1'`). |
| 7 | Personal Library | `LibraryView.tsx` -> `main/index.ts` (`gravitas:library-*`) -> `LibraryService` | **Production-functional** | Root scan, duplicates, integrity check, FTS search. |
| 8 | Study Folio | `AdaStudyFolio.tsx` -> `IdeasVaultStore` | **Production-functional** | KaTeX/Markdown notes persisted in SQLite. |
| 9 | Flashcards | `AdaStudyFolio.tsx` -> `studyDataIpc.ts` (`listFlashcards`, `reviewFlashcard`) -> `FlashcardService` | **Partially functional** | `createFlashcard`/`deleteFlashcard`/`listDueFlashcards` lack UI callers; empty DB shows sample cards. |
| 10 | DSA Lab | `DsaWorkspace.tsx` -> `dsaIpc.ts` -> `SqliteDsaStorage`, `SandboxedPythonRunner` -> `@portolan/domain/dsa` | **Production-functional** (Python) / **Unwired** (Pyodide) | 19 topics, 48 verified problems; Pyodide disabled/unwired. |
| 11 | Optimization Mentor | `DsaWorkspace.tsx` -> `dsaIpc.ts` -> `optimizationMentor.ts` | **Production-functional** | AST cues + scaling benchmark on passing code. |
| 12 | Project Studio | `ProjectStudioWorkspace.tsx` -> `projectIpc.ts` -> `SqliteProjectStorage` -> `@portolan/domain/projects` | **Production-functional** | 18 dossiers, 10-step Design Mentor, ADRs, defense. |
| 13 | Repository Intelligence | `ProjectStudioWorkspace.tsx` -> `projectIpc.ts` -> `repoIntelligence.ts` (`scanRepositoryReadOnly`) | **Production-functional** | Read-only scanner with symlink & secret guards. |
| 14 | Radar | `RadarWorkspace.tsx` -> `radarIpc.ts` -> `SqliteRadarStorage`, `RadarIngestionManager` | **Production-functional** | ATS/RSS/Codeforces ingestion, dedup, matching, `.ics`. |
| 15 | Career OS | `CareerWorkspace.tsx` -> `careerIpc.ts` -> `SqliteCareerStorage` -> `@portolan/domain/career` | **Production-functional** | 14-role navigator, roadmaps, milestones. |
| 16 | Resume Vault | `CareerWorkspace.tsx` -> `careerIpc.ts`, `resumePdfExporter.ts` -> `@portolan/domain/career/resumeVault.ts` | **Production-functional** | Provenance-gated claims, truthful tailoring, PDF export. |
| 17 | Interview Lab | `CareerWorkspace.tsx` -> `careerIpc.ts` -> `@portolan/domain/career/interviewEngine.ts` | **Production-functional** | 10-mode bank, heuristic scoring. |
| 18 | SQL Practice | `CareerWorkspace.tsx` -> `careerIpc.ts` -> `sqlPracticeRunner.ts` | **Production-functional** | Isolated `worker_threads` `:memory:` SQLite runner. |
| 19 | Universal Companion | `UniversalCompanionView.tsx` -> `companionIpc.ts` -> `CompanionContextService` | **Production-functional** | Mode 0 retrieval, tool authorization, audit log. |
| 20 | Personal Memory | `UniversalCompanionView.tsx` -> `companionIpc.ts` -> `SqliteMemoryAndKnowledgeStorage` | **Production-functional** | Save, edit/correct, hard SQL `DELETE`, export. |
| 21 | Knowledge Map | `PortolanCartographicWorkspace.tsx` -> `studyDataIpc.ts` -> `TopicDiscoveryService` | **Production-functional** | Spatial map + cross-course topic discovery. |
| 22 | Daily Compass | `DailyCompassView.tsx` -> `studyDataIpc.ts` -> `buildDailyCompass` | **Production-functional** | Cross-workspace daily recommendations & dispositions. |
| 23 | Unified Search | `UnifiedSearchModal.tsx` -> `UnifiedSearchService` (FTS5 + LIKE) | **Production-functional** | Offline cross-domain search; `VectorSearchService` unwired. |
| 24 | AI Provider Modes | Mode 0 (default), Ollama (`LocalOllamaAdapter`), Mode 3 BYOK (`byokAdapters.ts`) | **Production-functional** (Mode 0/Ollama) / **Partially functional** (BYOK) | BYOK key storage + IPC exist, but zero UI wiring & in-memory consent `Map`. |
