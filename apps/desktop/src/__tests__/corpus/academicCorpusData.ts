/**
 * Portolan — Controlled Academic Evaluation Corpus
 *
 * Sanitized, synthetic multi-course academic evaluation corpus:
 * - Course 1: CS 170 — Algorithms & Complexity
 * - Course 2: CS 189 — Introduction to Machine Learning
 * - Course 3: MATH 200 — Linear Algebra & Multivariable Analysis
 *
 * Contains 8 distinct academic material types:
 * 1. Lecture notes
 * 2. Textbook chapters
 * 3. Assignments & problem sets
 * 4. Lab instructions & coding specs
 * 5. Student personal study notes
 * 6. References & bibliographies
 * 7. Cross-course interdisciplinary concepts
 * 8. Mathematical theorems & formal definitions
 *
 * And 8 difficult negative distractor patterns:
 * - Multi-sense acronyms (DAG, PCA, SVM)
 * - Generic words mimicking concepts (Next Section, Course Policy)
 * - Similar titles with unrelated content (Graphic Design vs Graph Theory)
 * - Same vocabulary, different domains (Binary Tree vs Decision Tree)
 * - OCR substitutions (rn for m, 0 for O, Theorern)
 * - Broken hyphenation (Dy-namic Pro-gramming)
 * - Repeated headers & syllabus administrative text
 * - Ambiguous short snippets
 */

export interface CorpusDocument {
  readonly id: string
  readonly courseId: string
  readonly title: string
  readonly fileName: string
  readonly docType: 'LECTURE' | 'TEXTBOOK' | 'ASSIGNMENT' | 'LAB' | 'NOTE' | 'BIBLIOGRAPHY'
  readonly chunks: Array<{
    readonly pageNumber: number
    readonly heading?: string
    readonly content: string
  }>
}

export const EVALUATION_CORPUS_COURSES = [
  { id: 'course_cs170', code: 'CS 170', title: 'Efficient Algorithms & Intractable Problems' },
  { id: 'course_cs189', code: 'CS 189', title: 'Introduction to Machine Learning' },
  { id: 'course_math200', code: 'MATH 200', title: 'Linear Algebra & Multivariable Calculus' },
]

export const EVALUATION_CORPUS_DOCUMENTS: readonly CorpusDocument[] = [
  // ── CS 170: Algorithms ──
  {
    id: 'doc_cs170_lec01',
    courseId: 'course_cs170',
    title: 'Lecture 01: Divide and Conquer & Recurrences',
    fileName: 'cs170_lec01_divide_conquer.pdf',
    docType: 'LECTURE',
    chunks: [
      {
        pageNumber: 1,
        heading: 'Course Logistics & Syllabus Policy',
        content: `CS 170 Fall 2026. Instructor Office Hours on Tuesday and Thursday via Zoom.
Chapter 1: Overview of Divide and Conquer. Late homework submissions incur a 20% penalty.
Please check Piazza and Canvas for grade rubrics and assignment schedule.`,
      },
      {
        pageNumber: 5,
        heading: 'Master Theorem for Divide-and-Conquer Recurrences',
        content: `Theorem 1.1 (The Master Theorem). Let T(n) = aT(n/b) + f(n) where a >= 1 and b > 1.
Case 1: If f(n) = O(n^(log_b(a) - epsilon)) for constant epsilon > 0, then T(n) = Theta(n^(log_b a)).
Case 2: If f(n) = Theta(n^(log_b(a)) log^k(n)), then T(n) = Theta(n^(log_b a) log^(k+1) n).
Case 3: If f(n) = Omega(n^(log_b(a) + epsilon)), then T(n) = Theta(f(n)).`,
      },
      {
        pageNumber: 12,
        heading: 'Fast Fourier Transform & Complex Roots',
        content: `The Fast Fourier Transform evaluates polynomial representations in O(n log n) time
leveraging complex roots of unity. Fast Fourier Transform transforms between coefficient and point-value representations.`,
      },
    ],
  },
  {
    id: 'doc_cs170_lec08',
    courseId: 'course_cs170',
    title: 'Lecture 08: Dynamic Programming & Optimal Substructure',
    fileName: 'cs170_lec08_dynamic_programming.pdf',
    docType: 'LECTURE',
    chunks: [
      {
        pageNumber: 3,
        heading: 'Principles of Dynamic Programming',
        content: `Dynamic Programming decomposes problems with overlapping subproblems and optimal substructure.
Classic applications include the 0/1 Knapsack Problem and Bellman-Ford Shortest Paths.
We store intermediate subproblem evaluations in a memoization table to prevent exponential recursion.`,
      },
      {
        pageNumber: 8,
        heading: 'Directed Acyclic Graphs and Topological Sort',
        content: `In a DAG (Directed Acyclic Graph), topological sort enables linear-time dynamic programming.
Notice: The Department Advisory Group (DAG) announced the exam location. The Directed Acyclic Graph defines dependency ordering.`,
      },
    ],
  },
  {
    id: 'doc_cs170_hw03',
    courseId: 'course_cs170',
    title: 'Homework 03: Shortest Paths and Dijkstra',
    fileName: 'cs170_hw03_dijkstra.pdf',
    docType: 'ASSIGNMENT',
    chunks: [
      {
        pageNumber: 1,
        heading: 'Problem 1: Dijkstra\'s Algorithm with Negative Edges',
        content: `Explain why Dijkstra's Algorithm fails when edge weights are negative. Contrast with the Bellman-Ford Algorithm.
Provide a directed graph counterexample illustrating a greedy choice trap.
Milestone: Implement Dijkstra's Algorithm using a binary min-heap priority queue.`,
      },
      {
        pageNumber: 2,
        heading: 'Submission Guidelines & Honor Code',
        content: `Due Friday by 11:59 PM. Submit your solution PDF to Gradescope. Office Hours available on Wednesday.
Collaboration Policy: You may discuss high-level ideas but must write your own code and proofs.`,
      },
    ],
  },

  // ── CS 189: Machine Learning ──
  {
    id: 'doc_cs189_lec04',
    courseId: 'course_cs189',
    title: 'Lecture 04: Dimensionality Reduction & PCA',
    fileName: 'cs189_lec04_pca_svd.pdf',
    docType: 'LECTURE',
    chunks: [
      {
        pageNumber: 2,
        heading: 'Principal Component Analysis Formulation',
        content: `Principal Component Analysis (PCA) projects high-dimensional data onto orthogonal directions of maximum variance.
We center the data matrix X and compute eigenvectors of the sample covariance matrix X^T X.
PCA minimizes the reconstruction mean squared error.`,
      },
      {
        pageNumber: 7,
        heading: 'Singular Value Decomposition Connection',
        content: `Singular Value Decomposition decomposes matrix X = U Sigma V^T.
The right singular vectors V correspond to the principal directions of Principal Component Analysis.
Singular Value Decomposition provides optimal low-rank matrix approximations by the Eckart-Young Theorem.`,
      },
    ],
  },
  {
    id: 'doc_cs189_lec09',
    courseId: 'course_cs189',
    title: 'Lecture 09: Optimization and Gradient Descent',
    fileName: 'cs189_lec09_optimization.pdf',
    docType: 'LECTURE',
    chunks: [
      {
        pageNumber: 3,
        heading: 'Gradient Descent and Convex Functions',
        content: `Gradient Descent iteratively updates parameters along the negative gradient vector: w_{t+1} = w_t - eta grad L(w_t).
For strictly convex functions with Lipschitz continuous gradients, Gradient Descent converges to the global minimum.
Stochastic Gradient Descent approximates the batch gradient using mini-batches.`,
      },
    ],
  },
  {
    id: 'doc_cs189_lab02',
    courseId: 'course_cs189',
    title: 'Lab 02: Support Vector Machines & Decision Trees',
    fileName: 'cs189_lab02_svm_trees.pdf',
    docType: 'LAB',
    chunks: [
      {
        pageNumber: 1,
        heading: 'Support Vector Machine Margin Maximization',
        content: `A Support Vector Machine finds the maximum-margin hyperplane separating classes.
Support Vector Machine utilizes Lagrange multipliers and Karush-Kuhn-Tucker conditions.
Compare classification boundaries with a Decision Tree classifier.`,
      },
    ],
  },

  // ── MATH 200: Linear Algebra ──
  {
    id: 'doc_math200_chap05',
    courseId: 'course_math200',
    title: 'Chapter 05: Eigenvalues, Eigenvectors and Diagonalization',
    fileName: 'math200_chap05_eigenvalues.pdf',
    docType: 'TEXTBOOK',
    chunks: [
      {
        pageNumber: 42,
        heading: 'Characteristic Polynomial & Eigenspaces',
        content: `Definition: An eigenvector of matrix A is a non-zero vector v such that Av = lambda v.
The scalar lambda is the eigenvalue. We solve det(A - lambda I) = 0 for eigenvalues.
Eigenvalues and Eigenvectors determine invariant 1-dimensional subspaces.`,
      },
      {
        pageNumber: 58,
        heading: 'Spectral Theorem for Symmetric Matrices',
        content: `Theorem 5.4 (Spectral Theorem). Every real symmetric matrix has real eigenvalues and can be orthogonally diagonalized:
A = Q Lambda Q^T where Q is an orthogonal matrix of eigenvectors.
The Spectral Theorem is foundational for Singular Value Decomposition.`,
      },
    ],
  },
  {
    id: 'doc_math200_chap07',
    courseId: 'course_math200',
    title: 'Chapter 07: Singular Value Decomposition & Pseudoinverses',
    fileName: 'math200_chap07_svd.pdf',
    docType: 'TEXTBOOK',
    chunks: [
      {
        pageNumber: 105,
        heading: 'Singular Value Decomposition Properties',
        content: `Every m x n real matrix A admits a Singular Value Decomposition A = U Sigma V^T.
The singular values are the square roots of eigenvalues of A^T A.
Singular Value Decomposition is widely applied in data compression, image processing, and statistics.`,
      },
    ],
  },

  // ── Negative Distractor Documents ──
  {
    id: 'doc_distractor_graphic_design',
    courseId: 'course_cs170',
    title: 'Department Graphic Design Guidelines',
    fileName: 'graphic_design_handbook.pdf',
    docType: 'TEXTBOOK',
    chunks: [
      {
        pageNumber: 1,
        heading: 'Color Palettes & Typography',
        content: `Introduction to Graphic Design for course posters.
Use clean layouts, balanced typography, and appropriate color contrast.
Section 2: Vector illustrations and export settings. This has no graph theory or algorithms.`,
      },
    ],
  },
  {
    id: 'doc_distractor_ocr_glitches',
    courseId: 'course_cs189',
    title: 'Scanned Archive Notes with OCR Noise',
    fileName: 'ocr_archive_notes.pdf',
    docType: 'LECTURE',
    chunks: [
      {
        pageNumber: 1,
        heading: 'Scanning Artifacts Test',
        content: `According to the CentraI Lirnit Theorern and rnaster theorerrm, we observe con-
vergence in probability. Dy-
namic Pro-
gramming was developed by Bellman. Patient Controlled Analgesia (PCA) was administered.`,
      },
    ],
  },
]

export const EVALUATION_CORPUS_NOTES = [
  {
    id: 'note_student_dp',
    title: 'My Notes on Dynamic Programming & Memoization',
    subject: 'Algorithms',
    tags: ['algorithms', 'cs170', 'study-notes'],
    content: `# Dynamic Programming Synthesis
Dynamic Programming requires optimal substructure and overlapping subproblems.
I am comparing memoized top-down recursion with bottom-up tabulation.
Master Theorem does not solve general dynamic programming tables because states depend on sub-answers rather than divided inputs.`,
  },
  {
    id: 'note_student_svd_pca',
    title: 'Linear Algebra Behind Machine Learning: SVD and PCA',
    subject: 'Machine Learning',
    tags: ['machine-learning', 'math', 'cs189', 'math200'],
    content: `# Connecting PCA and SVD
In CS 189, we learn Principal Component Analysis for dimensionality reduction.
In MATH 200, we proved the Spectral Theorem and Singular Value Decomposition.
Singular Value Decomposition directly computes the principal components of centered data.
The eigenvalues of covariance matrix equal the squared singular values divided by n-1.`,
  },
  {
    id: 'note_distractor_student_coffee',
    title: 'Coffee Machine Protocol and Room Reservation',
    subject: 'General',
    tags: ['personal', 'logistics'],
    content: `Office hours schedule for Tuesday. Coffee beans in kitchen pantry. Remember to submit homework on Canvas by Friday.`,
  },
]
