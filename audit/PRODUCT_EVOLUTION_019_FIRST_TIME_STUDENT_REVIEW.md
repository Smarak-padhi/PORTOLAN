# Portolan — Product Evolution 019: First-Time Student Adversarial Review

**Mission:** `PORTOLAN-ROADMAP-019`  
**Reviewers:** Agent C (Presentation & UX) & Agent D (Adversarial QA)  
**Date:** 2026-11-27

---

## 1. Ten-Question First-Time Student Comprehension Audit

| # | Student Question | Observed Portolan Clarity | Notes / Friction |
| :---: | :--- | :--- | :--- |
| 1 | **What does Portolan do?** | **Clear** | Organizes courses, local PDFs/notes, concept connections, Socratic study sessions, and personal study records in one local-first workspace. |
| 2 | **Why would a student use it?** | **Clear** | Keeps original files untouched on disk while indexing PDFs for instant citation lookup and preserving student-written synthesis. |
| 3 | **Difference between `COURSES` and `LIBRARY`?** | **Moderate** | `COURSES` organizes course hubs and ingested course PDFs; `LIBRARY` indexes local folders on disk. Presenters should explicitly state this distinction at `0:45–2:15`. |
| 4 | **Purpose of `MAP`?** | **Clear** | Visualizes topics and relationships across coursework. |
| 5 | **What does `DISCOVERY` recommend?** | **Moderate** | Distinguishes source-backed links from system-derived suggestions, but first-time viewers benefit from a 10-second verbal explanation that suggestions require human approval. |
| 6 | **What does a Socratic `SESSIONS` session do?** | **Clear** | Provides guided study (`CONCEPT`, `GUIDED_PROBLEM`, etc.) with `HINT`/`DEEPER` steering and course context. |
| 7 | **Purpose of Personal Compass?** | **Clear** | Opt-in (`personalizationEnabled: false` by default) academic profile context that adapts explanations without leaving the local machine. |
| 8 | **What information is local?** | **Clear** | All SQLite databases, PDFs, notes, profiles, and backups reside locally under `PORTOLAN_DATA_ROOT` (`0` cloud account required). |
| 9 | **What happens if AI is unavailable?** | **Clear** | Returns structured `MODEL_UNAVAILABLE` error without crashing; student turn and all offline features (`LIBRARY`, `MAP`, `ADA_FOLIO`) remain usable. |
| 10 | **Can the student understand connection provenance?** | **Clear** | Source-backed connections cite document/page evidence vs system-derived vs student-authored records. |

---

## 2. Verified Defect Found & Fixed During Review

- **Screen / Action:** `SESSIONS` -> `saveSessionNote` ("Save to Study Folio") on a newly created profile (`Showcase2026`) before visiting `ADA_FOLIO`.
- **Actual Behavior (Before Fix):** Threw `Error: no such table: ideas_vault`.
- **Severity:** **High (Presentation Blocker)**.
- **Fix Applied:** Exported `IDEAS_VAULT_DDL` from `apps/desktop/src/assistant/ideasVault.ts` and executed `db.exec(IDEAS_VAULT_DDL)` inside `SocraticTutorEngine.saveSessionNote` (`apps/desktop/src/tutor/tutorEngine.ts`), verified with `saveSessionNoteFreshDb.test.ts` and live `Portolan.exe` E2E (`savedNoteOk: true`).
