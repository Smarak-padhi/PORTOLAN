# Portolan — Learning Session Data Model Specification

**Mission ID:** `PORTOLAN-ROADMAP-009`  
**Phase:** 1 (Learning Session Data Model)  
**Date:** 2026-11-25  
**Author:** Antigravity  
**Status:** SPECIFIED & READY FOR IMPLEMENTATION  

---

## 1. Architectural Intent & Product Philosophy

A **Learning Session** in Portolan is a focused, persistent space where a student explores, questions, and consolidates understanding of an academic topic or problem.

Unlike generic AI chatbot conversations:
1. **Never a Clean Slate:** A Learning Session begins with rich local context from the student's personal library (courses, lecture PDFs, page citations, personal notes, assignment milestones, or discovered topics).
2. **References, Not Duplicates:** It does not duplicate entire PDFs or chunk text; it retains lightweight foreign keys and provenance pointers (`documentId`, `pageNumber`, `noteId`, `topicId`).
3. **Student Ownership:** Clear boundaries separate student-authored notes, extracted source material, and AI-generated explanations.
4. **Persistent and Resumable:** Sessions are stored in local SQLite WAL storage. A student can pause, restart Portolan, and resume exactly where they left off without losing their dialogue or navigation state.

---

## 2. Session Lifecycle & State Machine

```
               [ Start from Context ]
                         │
                         ▼
                    ┌─────────┐
       ┌───────────>│ ACTIVE  │<────────────┐
       │            └────┬────┘             │
       │                 │                  │
    Resume             Pause             Reactivate
       │                 ▼                  │
       │            ┌─────────┐             │
       └────────────┤ PAUSED  ├─────────────┘
                    └────┬────┘
                         │ Complete
                         ▼
                   ┌───────────┐
                   │ COMPLETED │
                   └─────┬─────┘
                         │ Archive
                         ▼
                   ┌───────────┐
                   │ ARCHIVED  │
                   └───────────┘
```

### Supported Session Statuses:
- `ACTIVE`: The student is currently interacting with the tutor or reviewing source context.
- `PAUSED`: The session is temporarily set aside. Retains exact message state and last active anchor.
- `COMPLETED`: The learning objective was addressed. The session is preserved as reference material.
- `ARCHIVED`: Hidden from active workspace lists but preserved in historical vault search.

---

## 3. Entry Points Matrix

Students can launch a Learning Session from any existing Portolan knowledge context:

| Entry Point | Identifier Type | Initial Context Assembled |
|:---|:---|:---|
| **Course** | `courseId` | Course syllabus, active assignments, lecture document index, recent notes. |
| **PDF Document** | `documentId` | Full document metadata, key chunks, table of contents, and parent course. |
| **PDF Excerpt** | `documentId` + `pageNumber` + text snippet | Focused page excerpt, surrounding chunk context, and course references. |
| **Discovered Topic** | `topicName` / `normalizedName` | All topic occurrences across coursework, citations, and connected topics. |
| **Personal Note** | `noteId` | Note title, markdown content, subject, and linked knowledge links. |
| **Assignment Milestone**| `assignmentId` + `milestoneId` | Milestone goal, completion criteria, constraints, and relevant lectures. |
| **Search Result** | Search hit entity pointer | Targeted document page or note matched in Universal Search. |
| **Knowledge Map Place**| `placeId` | Spatial place coordinates, tags, connected rhumb lines, and provenance. |

---

## 4. SQLite Schema Design

Two dedicated, relational tables persist sessions and messages in Portolan's local SQLite database:

```sql
-- 1. Persistent Learning Sessions
CREATE TABLE IF NOT EXISTS learning_sessions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  course_id TEXT,
  course_name TEXT,
  learning_objective TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'CONCEPT' 
    CHECK (mode IN ('CONCEPT', 'GUIDED_PROBLEM', 'DEBUG_CODE', 'EXAM_PREP', 'CONNECT_TOPICS')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' 
    CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED')),
  entry_point_type TEXT NOT NULL DEFAULT 'GENERAL'
    CHECK (entry_point_type IN ('COURSE', 'DOCUMENT', 'EXCERPT', 'TOPIC', 'NOTE', 'ASSIGNMENT', 'MILESTONE', 'MAP_PLACE', 'SEARCH', 'GENERAL')),
  entry_point_id TEXT,
  entry_point_title TEXT,
  source_references_json TEXT NOT NULL DEFAULT '[]',
  saved_note_ids_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_activity_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_learning_sessions_status ON learning_sessions(status);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_course ON learning_sessions(course_id);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_activity ON learning_sessions(last_activity_at DESC);

-- 2. Granular Session Dialogue History
CREATE TABLE IF NOT EXISTS learning_session_messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES learning_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('student', 'tutor', 'system_transition')),
  content TEXT NOT NULL,
  help_level TEXT CHECK (help_level IN ('NUDGE', 'CONCEPT_STRATEGY', 'DEEP_HELP') OR help_level IS NULL),
  grounding_basis TEXT DEFAULT 'MIXED' 
    CHECK (grounding_basis IN ('SOURCE_GROUNDED', 'GENERAL_KNOWLEDGE', 'MIXED', 'INSUFFICIENT_CONTEXT')),
  citations_json TEXT NOT NULL DEFAULT '[]',
  anchor_info TEXT,
  timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_session_msgs_session ON learning_session_messages(session_id, timestamp ASC);
```

---

## 5. TypeScript Contracts

```typescript
export type LearningSessionMode =
  | 'CONCEPT'          // Mode A: Understand a Concept
  | 'GUIDED_PROBLEM'  // Mode B: Guided Problem Solving
  | 'DEBUG_CODE'       // Mode C: Debug My Code
  | 'EXAM_PREP'        // Mode D: Exam Preparation
  | 'CONNECT_TOPICS'   // Mode E: Connect What I Learned

export type LearningSessionStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED'

export type LearningSessionEntryPointType =
  | 'COURSE'
  | 'DOCUMENT'
  | 'EXCERPT'
  | 'TOPIC'
  | 'NOTE'
  | 'ASSIGNMENT'
  | 'MILESTONE'
  | 'MAP_PLACE'
  | 'SEARCH'
  | 'GENERAL'

export type GroundingBasis =
  | 'SOURCE_GROUNDED'
  | 'GENERAL_KNOWLEDGE'
  | 'MIXED'
  | 'INSUFFICIENT_CONTEXT'

export interface SourceReference {
  readonly type: 'DOCUMENT' | 'NOTE' | 'TOPIC' | 'CITATION'
  readonly id: string
  readonly title: string
  readonly documentId?: string
  readonly courseId?: string
  readonly pageNumber?: number
  readonly excerpt?: string
}

export interface LearningSessionRecord {
  readonly id: string
  readonly title: string
  readonly courseId?: string | null
  readonly courseName?: string | null
  readonly learningObjective: string
  readonly mode: LearningSessionMode
  readonly status: LearningSessionStatus
  readonly entryPointType: LearningSessionEntryPointType
  readonly entryPointId?: string | null
  readonly entryPointTitle?: string | null
  readonly sourceReferences: readonly SourceReference[]
  readonly savedNoteIds: readonly string[]
  readonly createdAt: string
  readonly updatedAt: string
  readonly lastActivityAt: string
}

export interface LearningSessionMessageRecord {
  readonly id: string
  readonly sessionId: string
  readonly role: 'student' | 'tutor' | 'system_transition'
  readonly content: string
  readonly helpLevel?: TutorHelpLevel
  readonly groundingBasis: GroundingBasis
  readonly citations: readonly TutorCitation[]
  readonly anchorInfo?: string | null
  readonly timestamp: string
}
```

---

## 6. Data Integrity & Storage Invariants

1. **Cascade Cleanup:** Deleting a `learning_session` automatically cascades to delete associated `learning_session_messages` via foreign keys.
2. **Library Non-Mutation:** Deleting a session never affects course documents, PDF chunks, or personal study notes.
3. **Note Decoupling:** Notes created or saved during a session are stored independently in `ideas_vault` (`collection = 'STUDY_NOTE'`). Even if a session is subsequently archived or deleted, the student's personal notes remain intact in their permanent study vault.
4. **Zero AI Impersonation:** An AI-generated tutor message has `role = 'tutor'` and `grounding_basis`. When saved into `ideas_vault`, it is tagged with `origin = 'AI_GENERATED'` and clearly attributed.
