# Portolan Resume Learning Workflow Specification
## Truthful, Non-Hallucinatory Academic Continuity

**Mission ID:** `PORTOLAN-ROADMAP-006`  
**Document Ref:** `audit/PORTOLAN_RESUME_WORKFLOW_SPEC.md`  
**Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Date:** 2026-11-24  
**Status:** Approved & Implemented  

---

## 1. Problem Statement: AI Hallucination vs Verified Continuity

Many AI and study applications attempt to "guide" users by generating synthetic summaries, hallucinating past intentions, or fabricating tasks. This breaks student trust and creates cognitive friction.

Portolan implements a **truthful, strictly evidence-backed learning resume engine**:
- **What is tracked:** Only explicit user actions recorded to SQLite (`recent_learning_activity`).
- **Zero Synthetic Guesses:** If no document was opened, Portolan reports no recent document. It never invents a suggested reading or hallucinated milestone.
- **Accurate Coordinates:** When a student reads Page 78 of an 800-page textbook, Portolan remembers Page 78. Returning takes the student right back to that sentence.

---

## 2. Activity Tracking Model

The `RecentActivityService` records lightweight breadcrumbs during natural user interaction:

| Action | Activity Type | Captured Attributes |
| :--- | :--- | :--- |
| **Open PDF Page** | `DOCUMENT` | `entityId = docId`, `title = fileName`, `pageNumber = page`, `courseId` |
| **Edit/Create Study Note** | `NOTE` | `entityId = noteId`, `title = noteTitle`, `subtitle = courseCode` |
| **Open Course Workspace** | `COURSE` | `entityId = courseId`, `title = courseName`, `subtitle = courseCode` |
| **Select Cartographic Place** | `MAP_PLACE` | `entityId = placeId`, `title = placeLabel` |

The service automatically merges duplicate visits to the same entity within short time windows, updating the timestamp and last-read page number.

---

## 3. Resume Learning Context & Banner

On application startup or view change, `getResumeContext()` queries `recent_learning_activity` and `student_assignment_plans`:

```ts
export interface ResumeLearningContext {
  readonly hasResumeState: boolean
  readonly lastDocument?: {
    readonly documentId: string
    readonly title: string
    readonly pageNumber: number
    readonly courseId?: string
  } | null
  readonly lastCourse?: {
    readonly courseId: string
    readonly title: string
    readonly code?: string
  } | null
  readonly lastNote?: {
    readonly noteId: string
    readonly title: string
    readonly subject?: string
  } | null
  readonly incompleteMilestones: readonly IncompleteMilestoneSummary[]
  readonly recentActivities: readonly RecentActivityItem[]
}
```

### 3.1 UI Surface: Resume Learning Banner
Located at the top of the Portolan workspace:
- **Left Column:** "Resume Document" with document name, page badge, and one-click "Open at Page X" button.
- **Middle Column:** "Continue Study Note" with note title, course badge, and quick jump button.
- **Right Column:** "Next Milestone" displaying incomplete assignment deliverable and target due date.
- **Dismissibility:** Collapsible with state saved, respecting user screen real estate.
