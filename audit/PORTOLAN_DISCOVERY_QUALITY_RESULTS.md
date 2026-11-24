# PORTOLAN — DISCOVERY QUALITY EVALUATION RESULTS
**Mission ID:** `PORTOLAN-ROADMAP-008`  
**Phase:** 3 — Empirical Discovery Quality Measurements  
**Status:** MEASURED & DOCUMENTED  
**Date:** 2026-11-24  

---

## 1. Evaluation Methodology & Metric Definitions

All measurements were performed using the controlled evaluation harness `src/__tests__/discovery-quality-eval.test.ts` across the synthetic multi-course academic corpus (`academicCorpusData.ts`) against human-verified ground-truth labels (`groundTruthLabels.ts`).

### Evaluated Denominators:
- 3 Academic Courses (`CS 170`, `CS 189`, `MATH 200`)
- 10 Documents (Lectures, Textbooks, Assignments, Labs, OCR archive, Design guidelines)
- 3 Personal Study Notes
- 14 Ground-Truth Valid Academic Concepts & Theorems
- 21 Ground-Truth Negative Distractors (OCR noise, administrative syllabus text, generic words)
- 4 Ground-Truth Valid Cross-Entity Relationships
- 2 Spurious Distractor Links

---

## 2. Empirical Measurement Results

### A. Topic Extraction Quality

| Metric | Measured Value | Denominator / Formula | Analysis |
| :--- | :--- | :--- | :--- |
| **Topic Recall** | **92.9%** | $\frac{13 \text{ detected}}{14 \text{ ground-truth}}$ | 13 of 14 core concepts recalled, including `Master Theorem`, `Dynamic Programming`, `SVD`, `PCA`, `Dijkstra's Algorithm`, and `Fast Fourier Transform`. |
| **Distractor Rejection Rate** | **81.0%** | $\frac{17 \text{ rejected}}{21 \text{ distractors}}$ | 17 distractors rejected via stopword and length filters. 4 generic multi-word capitalized phrases leaked (`color palettes`, `honor code`, `graphic design`, `patient controlled analgesia`). |
| **Duplicate Topic Rate** | **0.0%** | $\frac{0 \text{ duplicate keys}}{67 \text{ discovered}}$ | Normalization keys (`normalizeTerm`) prevent duplicate representations. |
| **Missing Provenance Rate** | **0.0%** | $\frac{0 \text{ ungrounded occurrences}}{100\%}$ | Every occurrence retains valid `sourceId`, `sourceKind`, and valid positive `pageNumber`. |

### B. Connection Suggestions Quality

| Metric | Measured Value | Denominator / Formula | Analysis |
| :--- | :--- | :--- | :--- |
| **Suggestion Precision** | **100.0%** | $\frac{10 \text{ grounded}}{10 \text{ total suggestions}}$ | Zero fabricated or ungrounded connections proposed. |
| **Suggestion Recall** | **75.0%** | $\frac{3 \text{ detected}}{4 \text{ ground-truth}}$ | Detected Note ↔ CS170 DP, Note ↔ MATH200 SVD, and CS189 ↔ MATH200 cross-course SVD. |
| **Duplicate Pair Rate** | **0.0%** | $\frac{0 \text{ duplicate pairs}}{10 \text{ suggestions}}$ | Canonical pair ordering (`min(A, B)::max(A, B)`) eliminates reciprocal duplicates. |
| **Spurious Suggestion Rate** | **0.0%** | $\frac{0 \text{ spurious generated}}{2 \text{ negative pairs}}$ | Distractor documents (Graphic Design, Coffee Schedule) produced 0 connection candidates. |
| **Unsupported Explanation Rate**| **0.0%** | $\frac{0 \text{ unsupported}}{10 \text{ explanations}}$ | Every generated explanation references concrete shared topics and source excerpts. |

### C. Cross-Course Concept Derivation

- **Detected Multi-Course Concepts:** 6 concepts identified spanning multiple courses.
- **Key Cross-Course Bridge:** `Singular Value Decomposition` was accurately identified as bridging `CS 189` and `MATH 200` with 4 verified occurrences across lecture slides, textbook chapters, and personal notes.

---

## 3. Weaknesses Identified for Phase 4 & 5 Refinements

1. **Generic Capitalized Phrases (Distractor Leakage):**
   Multi-word capitalized phrases that are not academic concepts (e.g. `Color Palettes`, `Honor Code`, `Patient Controlled Analgesia`) passed the naive capitalized concept regex `\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}\b`.
2. **OCR Glitches & Hyphenation Splits:**
   Terms broken by newline hyphenation (`Dy-namic Pro-gramming`) or OCR character substitutions (`rnaster theorerrm`) were missed or created fragmented tokens.
3. **Course Code Normalization in Notes:**
   When notes tag courses with `cs189` instead of `course_cs189`, cross-course matching requires alias normalization between course codes and internal database IDs.
