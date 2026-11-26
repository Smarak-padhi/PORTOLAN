# PORTOLAN — SHOWCASE READINESS 014
## Project Momentum Feasibility Assessment

**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Baseline Commit:** `4ec91e59e16effdb17595b1487276a6c8443311b`  
**Date:** 26 November 2026

---

## 1. Executive Verdict

- **Status:** **FUTURE ROADMAP CAPABILITY (P3)** — Do **NOT** implement for the 5 December 2026 showcase.
- **Reason **[INSPECTED]**:** Existing project and activity persistence in RC-001 does not capture historical activity cadence, scope deltas, blockers, or voluntary check-ins. Building momentum indicators on top of current data would require fabricating metrics or inventing unverified heuristics, which violates Portolan's core truth-and-provenance principles.

---

## 2. Inspection of Current Project & Activity Models **[INSPECTED]**

### 2.1 `RecentActivityService` (`apps/desktop/src/activity/recentActivityService.ts`)
- Table `recent_learning_activity` (lines 84–99) stores: `id`, `activity_type`, `entity_id`, `title`, `subtitle`, `course_id`, `page_number`, `metadata_json`, `timestamp`.
- **Critical Limitation (lines 120–153)**: `recordActivity` checks `WHERE entity_id = ? AND activity_type = ?` and **overwrites (`UPDATE`) the single row in place** with the latest `timestamp`.
  - Consequence: There is **no event log** of study/project sessions over time; historical activity gaps cannot be computed truthfully from `recent_learning_activity`.

### 2.2 `WorkspaceNodes` & `ProjectMemoryVault` (`apps/desktop/src/assistant/ideasVault.ts`)
- `workspace_nodes` (`collection IN ('SUBJECT', 'PROJECT')`, lines 640–657) stores folder/note/file-ref trees (`title`, `content`, `is_archived`, `created_at`, `updated_at`).
- `project_vault_documents` & `project_vault_revisions` (lines 676–715) store versioned Markdown documents (`PROJECT.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `PROGRESS.md`, `NEXT_STEPS.md`, `AGENTS.md`, `HANDOFF.md`) with SHA-256 and revision numbers.
- `workspace_repositories` (lines 717–730) stores bound Git repo metadata (`repo_path`, `active_branch`, `initial_head_sha`, `last_synced_at`).
- **Critical Limitation**: `WorkspaceExplorer` (`PROJECTS` surface) was retired from `InstrumentSpine` in Loop 013 (`PORTOLAN_PRODUCT_SIMPLIFICATION_013.md`), and has no structured fields for blockers, scope changes, or voluntary check-ins.

### 2.3 Assignment Plans (`apps/desktop/src/ingestion/ingestionStorage.ts`)
- `assignment_plans` (lines 121–132) stores `status` (`NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`) and `milestones_json` for **course assignments**, not personal software projects.

### 2.4 Tasks (`ideas_vault` with `collection = 'PLAN_TASK'`)
- Stores `task_status` (`TODO`, `IN_PROGRESS`, `DONE`), `due_date`, `completed_at`, and optional `project_id` (`ideasVault.ts:581-585`). Currently only used for simple task lists, with no blocker or scope-change tracking.

---

## 3. Evaluation Against Phase 4 Criteria

| Criterion | Current Data Support **[INSPECTED]** | Verdict |
|---|---|---|
| **Meaningful activity gaps** | Not supported (`recent_learning_activity` overwrites timestamps in place; `project_vault_revisions` only tracks vault doc edits). | Insufficient data |
| **Milestone movement** | Supported for *course assignments* (`assignment_plans`), not for *personal projects*. | Partial (coursework only) |
| **Scope changes** | Not tracked (no baseline scope vs current scope delta model). | Not supported |
| **Unresolved blockers** | Not tracked (no blocker entity or status). | Not supported |
| **Voluntary energy / progress check-ins** | Not tracked (no check-in table or UI). | Not supported |

---

## 4. Recommended Future Design (P3 Roadmap — Post-Showcase)

When Portolan is ready to support Project Momentum without artificial metrics or psychological/burnout scoring:

1. **Append-Only Activity & Check-In Log**:
   - Add a `project_momentum_events` (or `activity_log`) table recording explicit, timestamped events (milestone completed, blocker logged/resolved, scope updated, voluntary check-in).
2. **Transparent, Non-Clinical States**:
   - Compute state strictly from observable user-entered facts and explicit thresholds, using plain-language labels:
     - `Moving forward` — recent milestone movement or check-in, no unresolved blockers.
     - `Progress slowing` — explicit inactivity gap beyond user-configured cadence without an intentional pause.
     - `Needs attention` — one or more user-logged unresolved blockers or overdue target milestones.
     - `Intentionally paused` — explicitly marked paused by the student (zero guilt, zero nag).
   - **Never** compute a numerical "burnout score", stress index, or psychological inference.
3. **Showcase Positioning**:
   - In the 5 December 2026 showcase, present Project Momentum as a **transparent roadmap concept** grounded in Portolan's existing `PROJECT` places on the Knowledge Map and `project_vault_documents`, explaining *why* Portolan refuses to fabricate momentum metrics without real longitudinal data.
