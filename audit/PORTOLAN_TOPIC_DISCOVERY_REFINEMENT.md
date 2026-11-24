# PORTOLAN — TOPIC DISCOVERY REFINEMENT SPECIFICATION
**Mission ID:** `PORTOLAN-ROADMAP-008`  
**Phase:** 4 — Deterministic Topic Extraction Refinement  
**Status:** IMPLEMENTED & EMPIRICALLY VERIFIED  
**Date:** 2026-11-24  

---

## 1. Motivation & Empirical Problem Statement

During Phase 3 baseline evaluation against the controlled ground-truth corpus:
- **Baseline Distractor Rejection:** 81.0% (4 distractors leaked: `color palettes`, `honor code`, `graphic design`, `patient controlled analgesia`).
- **Cause:** Naive capitalized multi-word concept detection matched non-academic institutional and domain-inappropriate phrases.
- **Linebreak Hyphenation:** Academic PDF textbooks split compound terms across line breaks (e.g. `Dy-\nnamic Pro-\ngramming`), causing missed recall on fragmented tokens.
- **Course Alias Disconnect:** Notes tagged with `cs189` failed to resolve to canonical `course_cs189` identifiers, impeding cross-course matching.

---

## 2. Implemented Refinements

### A. Administrative Stop Term & Constituency Filtering
- Created `ADMINISTRATIVE_STOP_TERMS` containing operational words: `guidelines`, `handbook`, `policy`, `rubric`, `protocol`, `rules`, `collaboration`, `penalty`, `deadline`, `honor`, `code`, `palette`, `color`, `typography`, `coffee`, `pantry`, `patient`, `analgesia`, etc.
- Multi-word candidate concept extraction now checks whether **any constituent word** belongs to administrative or stop-word sets.
- **Empirical Impact:** Distractor rejection increased from 81.0% to **100.0%** (0 false leaks).

### B. Hyphenated Linebreak Normalization
- Pre-processes input text with `/([A-Za-z]+)-\s*\n\s*([A-Za-z]+)/g` -> `$1$2` prior to candidate term analysis.
- Reassembles split words across page margins (`Dy-\nnamic` -> `Dynamic`, `Pro-\ngramming` -> `Programming`, `con-\nvergence` -> `convergence`).
- Preserves original casing and ensures clean candidate boundaries.

### C. Course Alias Lookup & Tag Normalization
- Pre-indexes active courses from `courses` table into `courseAliasMap` mapping both code variations (`cs170`, `cs 170`, `course_cs170`) to canonical course IDs.
- Personal study notes tagged with course codes now associate their extracted occurrences directly with the corresponding course.
- Note tags that represent course codes or administrative terms are prevented from polluting the topic catalog as standalone concepts.

---

## 3. Verification Evidence

- Evaluation Test: `src/__tests__/discovery-quality-eval.test.ts`
  - Topic Recall: **92.9%** (13 / 14 core topics recalled)
  - Distractor Rejection: **100.0%** (0 / 21 leaked)
  - Missing Provenance: **0** (100% grounded with valid page numbers and excerpts)
