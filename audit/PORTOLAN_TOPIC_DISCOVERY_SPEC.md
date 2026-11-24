# PORTOLAN — ACADEMIC TOPIC DISCOVERY SPECIFICATION
**Mission ID:** `PORTOLAN-ROADMAP-007`  
**Phase:** 2 — Deterministic Academic Topic Extraction  
**Status:** IMPLEMENTED & EMPIRICALLY VERIFIED  
**Date:** 2026-11-24  

---

## 1. Executive Summary

Portolan's Topic Discovery Engine operates entirely offline without external vector databases, remote LLMs, or cloud embedding models. It deterministically identifies technical concepts, acronyms, theorems, and algorithmic methods across coursework lecture slides, textbook PDFs, personal study notes, and assignment milestones.

Every discovered topic preserves strict provenance: the originating document or note, course association, page number, and surrounding textual excerpt.

---

## 2. Topic Categorization & Detection Grammar

The engine classifies candidate terms into five distinct categories:

| Category | Description | Detection Rules | Example Candidates |
| :--- | :--- | :--- | :--- |
| `ACRONYM` | Standardized capitalized abbreviations ($\ge 2$ chars) | `\b[A-Z0-9]{2,6}\b` excluding stop acronyms (`PDF`, `URL`, `ID`, etc.) | `DAG`, `SVD`, `PCA`, `REST`, `RNN`, `LSTM` |
| `CONCEPT` | Capitalized 2-to-4 word technical compound terms | `\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}\b` | `Dynamic Programming`, `Singular Value Decomposition` |
| `THEOREM` | Formally stated mathematical theorems, lemmas, and laws | `([A-Za-z0-9_'’-]+(?:\s+[A-Za-z0-9_'’-]+){0,3}\s+(?:Theorem\|Lemma\|Principle))` | `Central Limit Theorem`, `Bayes' Theorem`, `Master Theorem` |
| `METHOD` | Algorithmic procedures, conditions, and decomposition rules | `([A-Za-z0-9_'’-]+(?:\s+[A-Za-z0-9_'’-]+){0,3}\s+(?:Algorithm\|Method\|Decomposition\|Condition))` | `Dijkstra's Algorithm`, `Newton-Raphson Method` |
| `GENERAL` | Subject taxonomy anchors and tagged topics | Explicit user note tags and taxonomy headers | `#graph-theory`, `#complexity` |

---

## 3. Academic Stopword Pruning

To eliminate syllabus boilerplate, administrative clutter, and false-positive phrases, the engine enforces strict stopword rejection via `ACADEMIC_STOP_WORDS`:

- Administrative: `chapter`, `section`, `page`, `figure`, `table`, `problem`, `solution`, `homework`, `assignment`, `lecture`, `course`, `syllabus`, `syllabus overview`, `introduction`.
- Institutional: `university`, `department`, `student`, `instructor`, `professor`, `office hours`, `email`, `website`.
- Calendar: `monday`, `tuesday`, `spring`, `fall`, `winter`, `summer`, `january`, `february`, etc.
- Platforms: `canvas`, `blackboard`, `moodle`, `piazza`, `github`, `zoom`.

Candidate normalization lowercases, strips punctuation, and checks normalized terms against `ACADEMIC_STOP_WORDS`. Candidates shorter than 3 characters or containing purely numeric sequences are rejected.

---

## 4. Source-Grounded Occurrence Tracking

Discovered topics are stored in SQLite `discovered_topics` with full occurrence records:

```json
{
  "sourceId": "doc_algo_01",
  "sourceKind": "DOCUMENT",
  "sourceTitle": "Lecture 03 Slides",
  "courseId": "CS170",
  "pageNumber": 14,
  "chunkId": "chunk_01",
  "excerpt": "The Master Theorem provides an asymptotic bound for divide-and-conquer recurrences."
}
```

This structure guarantees that every discovered topic can be navigated back to its original page in the embedded PDF reader.

---

## 5. Verification Evidence

- Test suite: `src/__tests__/topic-discovery.test.ts`
- Verifications:
  1. Technical acronym extraction (`DAG`, `SVD`, `PCA`).
  2. Multi-word academic concepts (`Dynamic Programming`, `Master Theorem`).
  3. Theorem and algorithm patterns (`Central Limit Theorem`, `Dijkstra's Algorithm`).
  4. Academic stopword rejection (`Chapter`, `Homework`, `Piazza`).
  5. Grounded occurrence provenance with page numbers and excerpts.
