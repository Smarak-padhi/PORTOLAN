# Portolan — Session Notes & Learning Memory Specification

**Mission ID:** `PORTOLAN-ROADMAP-009`  
**Phase:** 6 (Session Notes & Learning Memory)  
**Date:** 2026-11-25  
**Author:** Antigravity  
**Status:** SPECIFIED & IMPLEMENTED  

---

## 1. Provenance Invariance in Knowledge Capture

A crucial boundary in Portolan is the strict separation between **student-owned intellectual work** and **machine-generated output**.

Many AI platforms blur this line by auto-saving generated text directly into the student's personal notes. This practice pollutes the student's study vault, misrepresents understanding, and degrades long-term retention.

Portolan enforces a **four-quadrant provenance boundary**:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       PORTOLAN KNOWLEDGE TAXONOMY                           │
├───────────────────────────────┬─────────────────────────────────────────────┤
│ Artifact                      │ Provenance Classification & Storage         │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ 1. Student Personal Notes     │ `STUDENT_AUTHORED`                          │
│                               │ Stored in `ideas_vault`                     │
│                               │ Authored or edited by student; sovereign    │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ 2. Extracted Source Content   │ `SOURCE_BACKED`                             │
│                               │ Stored in `document_chunks`                 │
│                               │ Read-only; page citations & PDF excerpts    │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ 3. AI Tutor Explanations      │ `AI_EXPLANATION`                            │
│                               │ Saved to `ideas_vault` ONLY on explicit     │
│                               │ student request with `origin=AI_EXPLANATION`│
├───────────────────────────────┼─────────────────────────────────────────────┤
│ 4. Discovery Suggestions      │ `SYSTEM_DERIVED`                            │
│                               │ Stored in `connection_suggestions`          │
│                               │ Reviewed in Discovery Inbox                 │
└───────────────────────────────┴─────────────────────────────────────────────┘
```

---

## 2. Note Saving Workflows from Learning Sessions

During a Learning Session, two distinct note-saving actions are provided:

### Action A: "Save My Own Note" (Student Synthesis)
- **Trigger:** The student clicks **[+ Write Note]** in the session header or beneath a dialogue turn.
- **Workflow:**
  1. A note modal opens pre-populated with the session title and linked course.
  2. The student writes their synthesis, reflections, or remaining questions in their own words.
  3. The note is persisted into `ideas_vault` with:
     - `collection = 'STUDY_NOTE'`
     - `category = 'student_synthesis'`
     - `tags = [courseCode, "learning_session", sessionId]`
  4. The note ID is recorded in the session's `saved_note_ids_json`.
  5. The note is permanently accessible in Study Folio, Universal Search, and Knowledge Map.

### Action B: "Save Tutor Explanation" (AI Artifact)
- **Trigger:** The student clicks **[Bookmark Explanation]** on a tutor response.
- **Workflow:**
  1. The student is shown a preview of the response.
  2. The student has the option to edit or add annotations before saving.
  3. The note is saved to `ideas_vault` with:
     - `collection = 'STUDY_NOTE'`
     - `category = 'ai_explanation'`
     - `origin = 'AI_EXPLANATION'`
     - Clear header: `> [AI Tutor Explanation — Mode: X — Date: Y]`
  4. Provenance remains transparent and honest forever.

---

## 3. Storage Invariants & Durability

1. **Independent Note Lifetime:** Notes saved from a session live permanently in `ideas_vault`. Deleting or archiving the learning session does NOT delete the saved notes.
2. **Bi-directional Navigation:** Saved notes retain a `session_id` metadata link, enabling the student to jump from a note back to the exact Learning Session where it was conceived.
3. **FTS5 Search Indexing:** Saved notes are immediately indexed in the SQLite full-text search index, making them discoverable in Universal Search (`Ctrl+P`).
