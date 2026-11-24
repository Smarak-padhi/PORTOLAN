# PORTOLAN — CONTROLLED ACADEMIC EVALUATION CORPUS
**Mission ID:** `PORTOLAN-ROADMAP-008`  
**Phase:** 2 — Controlled Evaluation Corpus & Ground Truth  
**Status:** CREATED & CODIFIED  
**Date:** 2026-11-24  

---

## 1. Corpus Design Principles

To measure discovery quality scientifically without compromising student privacy:
1. **Zero Private Coursework:** All materials are synthetic, high-fidelity academic representations of university-level computer science and mathematics courses.
2. **Multi-Disciplinary Scope:** Three interrelated courses are modeled:
   - `CS 170`: Design & Analysis of Algorithms & Intractable Problems
   - `CS 189`: Introduction to Machine Learning
   - `MATH 200`: Linear Algebra & Multivariable Analysis
3. **Realistic Structural Breadth:** Includes lectures, textbook chapters, problem sets, lab exercises, personal markdown notes, and bibliography citations.
4. **Adversarial Negative Distractors:** Purposefully incorporates hard failure modes (multi-sense acronyms, OCR artifacts, broken hyphenations, administrative syllabus boilerplate, and domain collisions).

---

## 2. Evaluation Corpus Materials Coverage

| Material Type | Document Name | Course | Key Concepts & Content |
| :--- | :--- | :--- | :--- |
| **Lecture Notes** | `cs170_lec01_divide_conquer.pdf` | CS 170 | Master Theorem, Fast Fourier Transform, recurrence analysis |
| **Lecture Notes** | `cs170_lec08_dynamic_programming.pdf` | CS 170 | Dynamic Programming, memoization, DAG topological sort |
| **Assignment** | `cs170_hw03_dijkstra.pdf` | CS 170 | Dijkstra's Algorithm, Bellman-Ford, priority queues |
| **Lecture Notes** | `cs189_lec04_pca_svd.pdf` | CS 189 | Principal Component Analysis, covariance matrix, SVD |
| **Lecture Notes** | `cs189_lec09_optimization.pdf` | CS 189 | Gradient Descent, Stochastic Gradient Descent, convex functions |
| **Lab Guide** | `cs189_lab02_svm_trees.pdf` | CS 189 | Support Vector Machine, margin maximization, Decision Tree |
| **Textbook** | `math200_chap05_eigenvalues.pdf` | MATH 200 | Eigenvalues and Eigenvectors, Spectral Theorem |
| **Textbook** | `math200_chap07_svd.pdf` | MATH 200 | Singular Value Decomposition, pseudoinverse, matrix norms |
| **Personal Note** | `note_student_dp` | CS 170 | Student synthesis on Dynamic Programming & memoization |
| **Personal Note** | `note_student_svd_pca` | CS 189 / MATH 200 | Interdisciplinary connection linking PCA to SVD |
| **Distractor** | `graphic_design_handbook.pdf` | CS 170 | Department design guidelines (graphic design vs graph theory) |
| **Distractor** | `ocr_archive_notes.pdf` | CS 189 | Scanned text with OCR character errors and hyphen breaks |
| **Distractor Note**| `note_distractor_student_coffee`| Logistics | Administrative notes on coffee schedule and Canvas deadlines |

---

## 3. Negative Distractor Categories & Ground Truth Rules

1. **Multi-Sense Acronyms:**
   - `DAG`: Directed Acyclic Graph (valid CS concept) vs Department Advisory Group (invalid distractor).
   - `PCA`: Principal Component Analysis (valid ML concept) vs Patient Controlled Analgesia (medical distractor).
2. **Administrative Boilerplate:**
   - `Homework`, `Assignment`, `Syllabus`, `Late Penalty`, `Office Hours`, `Canvas`, `Piazza` must be excluded.
3. **Lexical vs Conceptual Collisions:**
   - `Graphic Design` must NOT be connected to `Graph Theory` or `Dijkstra's Algorithm`.
4. **OCR & Hyphenation Artifacts:**
   - OCR character replacements (`rnaster theorerrm`, `CentraI Lirnit Theorern`) and broken wraps (`Dy-namic Pro-gramming`) must be evaluated for extraction resilience.

---

## 4. Ground-Truth Data Artifacts

Codified and version-controlled under:
- Data fixtures: `apps/desktop/src/__tests__/corpus/academicCorpusData.ts`
- Labels: `apps/desktop/src/__tests__/corpus/groundTruthLabels.ts`
