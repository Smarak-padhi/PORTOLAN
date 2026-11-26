# PORTOLAN — SHOWCASE READINESS 014
## Tightly Scoped Implementation Plan (Target: Before 5 December 2026)

**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Rollback Baseline:** `main` at `4ec91e59e16effdb17595b1487276a6c8443311b` (RC-001)  
**Proposed Working Branch:** `showcase/dec-2026-readiness`  
**Timeline:** 27 November 2026 – 4 December 2026 (buffer day: 4 Dec for rehearsal & packaging)

---

## 1. Branch & Rollback Policy

1. **Preserve `main` (`4ec91e59`) untouched** as the certified RC-001 rollback point.
2. Create `git checkout -b showcase/dec-2026-readiness` from `4ec91e59` before any code edit.
3. Commit in small, verifiable slices (P0 -> P1 -> P2) so any slice can be reverted independently.

---

## 2. Prioritized Scope

### P0 — Showcase-Blocking Reliability & Evidence-Jump Fixes (Days 1–2)
| Item | Exact Files | Change | Verification |
|---|---|---|---|
| **P0-1: Direct PDF Page Jump from SESSIONS & DISCOVERY** | `apps/desktop/src/renderer/App.tsx` (`981-984`, `1001-1004`), `PortolanCartographicWorkspace.tsx` (`initialPlaceId` / `openPdfReader`) | Pass both `documentId` and `pageNumber` (and optional `excerpt`) into `MAP` (or a shared `pdfJumpTarget` prop) so `PortolanCartographicWorkspace` resolves `doc_${documentId}` and immediately opens `PortolanEmbeddedPdfReader` at `pageNumber`. | Unit/component test + manual click-through from `SESSIONS` citation pill and `DISCOVERY` evidence button. |

### P1 — High-Value, Low-Risk Experience Improvements (Days 2–3)
| Item | Exact Files | Change | Verification |
|---|---|---|---|
| **P1-1: Course -> Map Focus** | `apps/desktop/src/renderer/App.tsx` (`951-953`), `CourseWorkspace.tsx` | Pass `course_${courseFlow.courseId}` to `setFocusedMapPlaceId` in `onViewOnMap`. | Manual click-through from `CourseWorkspace` to `MAP`. |
| **P1-2: Clean `AdaStudyFolio` Sample Notes** | `apps/desktop/src/renderer/components/studio/AdaStudyFolio.tsx` (`145-149`) | When SQLite already contains `STUDY_NOTE` records, do not force-append `DEFAULT_FOLIO_NOTES` (only show defaults when DB has 0 notes, or behind a "Load Sample Notes" button). | Test with populated DB vs empty DB. |
| **P1-3: Course-Scoped Personal Notes in Tutor Context** | `apps/desktop/src/tutor/contextAssemblyService.ts` (`270-298`) | Filter or prioritize `queryPersonalNotes` using `courseId` / course name tags when `courseId` is provided. | Unit test in `tutorEngine.test.ts` / `contextAssemblyService` tests. |
| **P1-4: Honest Telemetry Bezel State** | `apps/desktop/src/renderer/App.tsx` (`747-757`), `InstrumentSpine.tsx` | Wire `isIpcConnected={isDesktopBridgeAvailable()}` and real health state instead of static `true` defaults. | Typecheck + visual check. |
| **P1-5: Library PDF Open Option** | `apps/desktop/src/renderer/components/library/LibraryView.tsx`, `App.tsx` | Optional "Read in App" action for `.pdf` files in Library alongside "Open Externally" / "Reveal". | Manual check in Electron. |

### P2 — Small, Safe Personalization Slice (Days 4–6)
| Item | Exact Files | Change | Verification |
|---|---|---|---|
| **P2-1: `PersonalCompassStorage` (SQLite)** | New `apps/desktop/src/tutor/personalCompassStorage.ts` (or `src/compass/`), `apps/desktop/src/types.ts` | `CREATE TABLE IF NOT EXISTS personal_compass (...)` in `ideas-vault.db`; `get()`, `save()`, `reset()`. | Unit tests for CRUD, reset, and existing-DB non-breaking migration. |
| **P2-2: IPC Bridge & Main Handlers** | `apps/desktop/src/main/index.ts`, `apps/desktop/src/preload/index.ts`, `apps/desktop/src/main/supervisor.ts` (or storage singleton) | Add allowlisted `gravitas:get-personal-compass`, `gravitas:save-personal-compass`, `gravitas:reset-personal-compass`. | Typecheck + IPC contract test. |
| **P2-3: Personal Compass UI Drawer** | New `apps/desktop/src/renderer/components/courses/PersonalCompassModal.tsx`, trigger button in `CourseHub.tsx` & `LearningSessionWorkspace.tsx` | Clean form for College, Degree/Branch, Year/Sem, Career Direction, Goal Type, Certainty, Existing Knowledge, Topics to Learn, Skills Needed, `personalizationEnabled` toggle, and Reset button. | Manual GUI verification in Electron. |
| **P2-4: Contextual Learning in `SESSIONS`** | `apps/desktop/src/tutor/contextAssemblyService.ts`, `apps/desktop/src/tutor/prompts.ts` | Inject bounded `[STUDENT PERSONAL COMPASS]` block when `personalizationEnabled === true`; preserve `TUTOR_CORE_PHILOSOPHY` and `classifyGroundingBasis` provenance rules. | Unit tests: enabled vs disabled, citation provenance unaffected, prompt-injection resistance. |

### P3 — Future Roadmap Items (Post-5 December 2026)
- **Project Momentum**: Append-only `project_momentum_events` log, transparent states (`Moving forward`, `Progress slowing`, `Needs attention`, `Intentionally paused`), voluntary check-ins.
- **Full Retirement of Vestigial Surfaces**: Remove unused `SANCTUARY`, `STUDIO`, `GRAV_PROTOTYPE`, `SUBJECTS`, `PROJECTS` routes once `WorkspaceExplorer` capabilities are superseded or cleanly integrated.
- **Dynamic Flashcards**: Generate/manage flashcards from student `STUDY_NOTE` records instead of static `DEFAULT_FLASHCARDS`.

---

## 3. Verification & Rehearsal Schedule

- **Day 7 (3 Dec):** Run full `npm run typecheck`, `npm test`, `npm run build`, and `npm run package:windows` on `showcase/dec-2026-readiness`.
- **Day 8 (4 Dec):** Seed isolated showcase `PORTOLAN_DATA_ROOT` with Aarav's B.Tech CSE 2nd-year corpus; execute full 8-step live dry run in packaged `Portolan.exe`.
- **Day 9 (5 Dec):** Live showcase demonstration.
