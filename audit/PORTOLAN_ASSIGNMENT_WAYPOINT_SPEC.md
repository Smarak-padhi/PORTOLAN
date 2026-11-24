# Portolan Assignment Waypoint Specification
**Document Version:** 1.0.0  
**Status:** Approved Architectural Specification  
**Mission ID:** `PORTOLAN-ROADMAP-003`

---

## 1. Problem Statement & Conceptual Mapping

In traditional learning software, assignments are treated as flat due-date cards on a calendar. Students have no visual understanding of:
- Which lecture or textbook chapter justifies the assignment.
- What concepts must be mastered before tackling milestone 2 vs milestone 3.
- What specific citations from the assignment PDF define the deliverable requirements.

Portolan bridges this divide by projecting **Assignment Milestones** as first-class Places on the topological knowledge map.

---

## 2. Milestone Waypoint Contract

```typescript
export interface AssignmentMilestonePlace {
  readonly id: string                // e.g. 'milestone_deliv_1'
  readonly assignmentDocId: string   // Parent Course Document
  readonly courseId: string
  readonly title: string
  readonly description: string
  readonly goal?: string
  readonly status: 'TODO' | 'IN_PROGRESS' | 'COMPLETED'
  readonly prerequisiteMilestoneIds: readonly string[]
  readonly relatedConceptIds: readonly string[]
  readonly evidenceCitations: readonly AcademicCitation[]
  readonly completionCriteria: readonly string[]
}
```

---

## 3. Map Relationship Topology

A milestone waypoint participates in 4 well-defined topological relationships:

```
                  ┌───────────────────────────────┐
                  │    Course Document (PDF)      │
                  │   "ProblemSet_01_Algo.pdf"    │
                  └──────────────┬────────────────┘
                                 │
                            [CONTAINS]
                                 │
                                 ▼
                  ┌───────────────────────────────┐
                  │      Milestone Waypoint       │
                  │   "Base Case & Master Proof"  │
                  └──────┬────────────────┬───────┘
                         │                │
            [DEPENDS_ON] │                │ [SUPPORTED_BY]
                         │                │
                         ▼                ▼
         ┌─────────────────────┐   ┌──────────────────────────┐
         │ Prerequisite Stage  │   │     Page Citation        │
         │ "Recurrence Setup"  │   │  "Page 2, Paragraph 3"   │
         └─────────────────────┘   └──────────────────────────┘
```

1. **`Assignment [CONTAINS] Milestone`:** Hierarchical connection between the assignment document and its decompiled milestones.
2. **`Milestone [DEPENDS_ON] Milestone`:** Sequential prerequisite link ensuring the student understands the required order of operations.
3. **`Milestone [SUPPORTED_BY] Citation`:** Verifiable link connecting the milestone to specific PDF page citations and text chunks.
4. **`Milestone [IMPLEMENTS] Topic / Concept`:** Conceptual link to study notes or academic topics explaining the underlying theory.

---

## 4. Single-System Invariant

Portolan strictly forbids creating a parallel, disconnected assignment management engine. All milestone waypoints are projected directly from the existing `StudentAssignmentPlan` and `AssignmentAnalysis` SQLite stores (`student_assignment_plans` table in `ingestionStorage.ts`).
