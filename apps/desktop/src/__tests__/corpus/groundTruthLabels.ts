/**
 * Portolan — Ground Truth Labels for Evaluation Corpus
 *
 * Defines deterministic, human-verified ground truth for:
 * 1. Valid Academic Topics (True Positives)
 * 2. Unwanted Distractor Concepts (True Negatives / False Positive tests)
 * 3. Valid Grounded Connections (True Positive Suggestions)
 * 4. Invalid Spurious Connections (True Negative Suggestions)
 * 5. Valid Cross-Course Concepts
 */

export interface GroundTruthTopic {
  readonly normalizedName: string
  readonly expectedDisplayName: string
  readonly category: 'CONCEPT' | 'ACRONYM' | 'METHOD' | 'THEOREM'
  readonly courses: readonly string[]
  readonly minOccurrences: number
}

export interface GroundTruthConnection {
  readonly id: string
  readonly sourceId: string
  readonly targetId: string
  readonly expectedRelationship: string
  readonly connectingTopic: string
  readonly isCrossCourse: boolean
}

// ── 1. Ground Truth Valid Academic Topics ──
export const GROUND_TRUTH_VALID_TOPICS: readonly GroundTruthTopic[] = [
  {
    normalizedName: 'master theorem',
    expectedDisplayName: 'Master Theorem',
    category: 'THEOREM',
    courses: ['course_cs170'],
    minOccurrences: 2,
  },
  {
    normalizedName: 'dynamic programming',
    expectedDisplayName: 'Dynamic Programming',
    category: 'CONCEPT',
    courses: ['course_cs170'],
    minOccurrences: 3,
  },
  {
    normalizedName: 'fast fourier transform',
    expectedDisplayName: 'Fast Fourier Transform',
    category: 'METHOD',
    courses: ['course_cs170'],
    minOccurrences: 2,
  },
  {
    normalizedName: 'dijkstras algorithm',
    expectedDisplayName: "Dijkstra's Algorithm",
    category: 'METHOD',
    courses: ['course_cs170'],
    minOccurrences: 2,
  },
  {
    normalizedName: 'bellman-ford algorithm',
    expectedDisplayName: 'Bellman-Ford Algorithm',
    category: 'METHOD',
    courses: ['course_cs170'],
    minOccurrences: 1,
  },
  {
    normalizedName: 'principal component analysis',
    expectedDisplayName: 'Principal Component Analysis',
    category: 'CONCEPT',
    courses: ['course_cs189'],
    minOccurrences: 2,
  },
  {
    normalizedName: 'singular value decomposition',
    expectedDisplayName: 'Singular Value Decomposition',
    category: 'CONCEPT',
    courses: ['course_cs189', 'course_math200'],
    minOccurrences: 4,
  },
  {
    normalizedName: 'gradient descent',
    expectedDisplayName: 'Gradient Descent',
    category: 'METHOD',
    courses: ['course_cs189'],
    minOccurrences: 2,
  },
  {
    normalizedName: 'spectral theorem',
    expectedDisplayName: 'Spectral Theorem',
    category: 'THEOREM',
    courses: ['course_math200'],
    minOccurrences: 2,
  },
  {
    normalizedName: 'eigenvalues and eigenvectors',
    expectedDisplayName: 'Eigenvalues and Eigenvectors',
    category: 'CONCEPT',
    courses: ['course_math200'],
    minOccurrences: 2,
  },
  {
    normalizedName: 'support vector machine',
    expectedDisplayName: 'Support Vector Machine',
    category: 'CONCEPT',
    courses: ['course_cs189'],
    minOccurrences: 2,
  },
  {
    normalizedName: 'decision tree',
    expectedDisplayName: 'Decision Tree',
    category: 'CONCEPT',
    courses: ['course_cs189'],
    minOccurrences: 1,
  },
  {
    normalizedName: 'dag',
    expectedDisplayName: 'DAG',
    category: 'ACRONYM',
    courses: ['course_cs170'],
    minOccurrences: 2,
  },
  {
    normalizedName: 'pca',
    expectedDisplayName: 'PCA',
    category: 'ACRONYM',
    courses: ['course_cs189'],
    minOccurrences: 2,
  },
]

// ── 2. Ground Truth Invalid Distractors (Must NOT be detected as valid topics) ──
export const GROUND_TRUTH_INVALID_DISTRACTORS: readonly string[] = [
  'chapter',
  'section',
  'homework',
  'assignment',
  'syllabus',
  'office hours',
  'tuesday',
  'friday',
  'canvas',
  'piazza',
  'zoom',
  'color palettes',
  'submission guidelines',
  'honor code',
  'graphic design',
  'coffee beans',
  'pantry',
  'department advisory group',
  'patient controlled analgesia',
  'centrai lirnit theorern', // OCR noise
  'rnaster theorerrm',        // OCR noise
]

// ── 3. Ground Truth Valid Connection Suggestions ──
export const GROUND_TRUTH_VALID_CONNECTIONS: readonly GroundTruthConnection[] = [
  // Note explains Dynamic Programming taught in CS170 Lecture 08
  {
    id: 'conn_gt_note_dp_cs170',
    sourceId: 'note_student_dp',
    targetId: 'doc_cs170_lec08',
    expectedRelationship: 'explains',
    connectingTopic: 'dynamic programming',
    isCrossCourse: false,
  },
  // Note connecting SVD & PCA with MATH200 textbook Chapter 07
  {
    id: 'conn_gt_note_svd_math200',
    sourceId: 'note_student_svd_pca',
    targetId: 'doc_math200_chap07',
    expectedRelationship: 'references',
    connectingTopic: 'singular value decomposition',
    isCrossCourse: true,
  },
  // Cross-Course Connection: CS189 Lecture 04 (PCA/SVD) ↔ MATH200 Chapter 07 (SVD)
  {
    id: 'conn_gt_cross_cs189_math200',
    sourceId: 'doc_cs189_lec04',
    targetId: 'doc_math200_chap07',
    expectedRelationship: 'cross_course_reference',
    connectingTopic: 'singular value decomposition',
    isCrossCourse: true,
  },
  // Homework 03 (Dijkstra) applies Dijkstra's Algorithm
  {
    id: 'conn_gt_hw03_dijkstra',
    sourceId: 'doc_cs170_hw03',
    targetId: 'doc_cs170_lec08',
    expectedRelationship: 'shares_concept',
    connectingTopic: 'directed acyclic graph',
    isCrossCourse: false,
  },
]

// ── 4. Ground Truth Invalid / Spurious Connections ──
export const GROUND_TRUTH_INVALID_CONNECTIONS = [
  // Graphic design should NOT connect to Dijkstra or Graph algorithms
  {
    sourceId: 'doc_distractor_graphic_design',
    targetId: 'doc_cs170_hw03',
    reason: 'Graphic design handbook does not teach graph theory',
  },
  // Student coffee note should NOT connect to CS170 lecture
  {
    sourceId: 'note_distractor_student_coffee',
    targetId: 'doc_cs170_lec01',
    reason: 'Syllabus/office hours overlap is administrative, not intellectual',
  },
]

// ── 5. Ground Truth Cross-Course Concepts ──
export const GROUND_TRUTH_CROSS_COURSE_CONCEPTS = [
  {
    normalizedName: 'singular value decomposition',
    courses: ['course_cs189', 'course_math200'],
  },
]
