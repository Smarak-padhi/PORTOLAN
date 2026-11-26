# PORTOLAN — PRODUCT EVOLUTION 016
## Phase G: Project & Personal Growth Intelligence (Project Momentum Research)

**Date:** 26 November 2026  
**Status:** Architectural Research Only (Deferred to P3/P4; not implemented in Showcase 014–016).

---

## 1. Core Principles

- **Zero Burnout Scores or Psychological Diagnoses:** Never compute stress, fatigue, or mental-health scores.
- **Inactivity != Failure:** Long gaps may represent exams, internships, or intentional pauses.
- **Explicit Student Agency:** For any project, the student chooses: **Continue**, **Reduce Scope**, **Pause**, or **Archive**.

---

## 2. Data Model Requirements (Future)

Current `recent_learning_activity` (`recentActivityService.ts`) overwrites timestamps in place per `(entity_id, activity_type)`. A future Project Momentum system requires an append-only `project_momentum_events` table recording milestone movement, scope changes, user-logged blockers, and voluntary check-ins, deriving transparent states (`Moving forward`, `Progress slowing`, `Needs attention`, `Intentionally paused`).
