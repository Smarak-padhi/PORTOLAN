import { describe, it, expect } from 'vitest'
import {
  validateEvidenceItem,
  groundAndValidateAnalysis,
} from '../evidenceValidator.js'
import type { PageContext } from '../retrieval.js'
import type { AssignmentAnalysisRawOutput } from '../schema.js'

describe('Evidence & Grounding Validator', () => {
  const mockPages: PageContext[] = [
    {
      pageNumber: 1,
      heading: 'Introduction',
      text: 'CS 106B Assignment 2: ADTs and Recursion. All students must submit maze.cpp and puzzles.cpp by Friday Oct 24 at 11:59pm. Work must be individual.',
      characterCount: 140,
    },
    {
      pageNumber: 2,
      heading: 'Part 1: Maze Runner',
      text: 'Implement breadth-first search in maze.cpp using a Queue of Vector of GridLocation. Your solution must run in O(V + E) time.',
      characterCount: 125,
    },
    {
      pageNumber: 3,
      heading: 'Grading and Style',
      text: 'We will compile your code with g++ -std=c++17 -Wall -Werror. Late submissions lose 10% per day up to 3 days maximum.',
      characterCount: 115,
    },
  ]

  const baseRawAnalysis: AssignmentAnalysisRawOutput = {
    version: '1.0.0',
    documentId: 'doc-actual',
    courseId: 'course-106b',
    overview: {
      assignmentTitle: 'Assignment 2: ADTs and Recursion',
      summary: 'Solve pathfinding mazes and recursion puzzles in modern C++.',
      assignmentType: 'Programming Assignment',
      courseId: 'course-106b',
      courseCode: 'CS 106B',
      confidenceScore: 0.9,
      confidenceRationale: 'Initial model rationale',
      submissionDeadline: {
        explicit: true,
        value: 'Friday Oct 24 at 11:59pm',
        evidence: {
          documentId: 'doc-actual',
          pageNumber: 1,
          excerpt: 'Friday Oct 24 at 11:59pm',
          classification: 'explicit',
        },
      },
    },
    deliverables: [
      {
        id: 'DELIV-1',
        title: 'maze.cpp',
        description: 'Breadth-first search maze solver',
        submissionFormat: '.cpp',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-actual',
            pageNumber: 1,
            excerpt: 'All students must submit maze.cpp',
            classification: 'explicit',
          },
        ],
      },
    ],
    requirements: [
      {
        id: 'REQ-1',
        statement: 'Implement BFS pathfinding using Queue of Vector of GridLocation',
        category: 'functional',
        importance: 'mandatory',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-actual',
            pageNumber: 2,
            excerpt: 'Queue of Vector of GridLocation',
            classification: 'explicit',
          },
        ],
      },
    ],
    constraints: [
      {
        id: 'CONST-1',
        type: 'language',
        description: 'Compile with g++ -std=c++17 -Wall -Werror',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-actual',
            pageNumber: 3,
            excerpt: 'g++ -std=c++17 -Wall -Werror',
            classification: 'explicit',
          },
        ],
      },
    ],
    conceptsToLearn: [
      {
        id: 'CONC-1',
        name: 'Breadth-First Search',
        whyItMatters: 'Guarantees finding the shortest path in an unweighted grid.',
        prerequisiteConcepts: ['Queues', 'Vectors'],
        evidence: [
          {
            documentId: 'doc-actual',
            pageNumber: 2,
            excerpt: 'Implement breadth-first search in maze.cpp',
            classification: 'explicit',
          },
        ],
      },
    ],
    prerequisites: [
      {
        id: 'PREREQ-1',
        topic: 'C++ STL and Stanford C++ Libraries',
        description: 'Familiarity with Queue, Vector, and Grid containers',
        classification: 'inferred',
        evidence: [],
      },
    ],
    suggestedMilestones: [
      {
        id: 'MILE-1',
        title: 'Milestone 1: Read Maze and Validate Grid',
        goal: 'Load grid and verify walls and open cells.',
        description: 'Test helper functions before running search.',
        completionCriteria: ['Grid prints correctly', 'Start and end cells identified'],
        relatedDeliverableIds: ['DELIV-1'],
        relatedRequirementIds: ['REQ-1'],
        classification: 'suggested',
        evidence: [],
      },
    ],
    ambiguities: [],
    metadata: {
      analyzedAt: new Date().toISOString(),
      modelUsed: 'local-test',
      totalSourcePages: 3,
      validationSummary: {
        totalCitations: 0,
        verifiedCitations: 0,
        unverifiedCitations: 0,
        correctedPageCitations: 0,
      },
    },
  }

  it('verifies explicit evidence located on the correct page', () => {
    const summary = { verified: 0, unverified: 0, corrected: 0 }
    const result = validateEvidenceItem(
      {
        documentId: 'doc-actual',
        pageNumber: 1,
        excerpt: 'All students must submit maze.cpp',
        classification: 'explicit',
      },
      'doc-actual',
      mockPages,
      summary
    )

    expect(result.verified).toBe(true)
    expect(result.pageNumber).toBe(1)
    expect(summary.verified).toBe(1)
    expect(summary.unverified).toBe(0)
    expect(summary.corrected).toBe(0)
  })

  it('corrects page number when excerpt appears on another page of the document', () => {
    const summary = { verified: 0, unverified: 0, corrected: 0 }
    // The citation says page 1, but "g++ -std=c++17" is actually on page 3
    const result = validateEvidenceItem(
      {
        documentId: 'doc-actual',
        pageNumber: 1,
        excerpt: 'g++ -std=c++17 -Wall -Werror',
        classification: 'explicit',
      },
      'doc-actual',
      mockPages,
      summary
    )

    expect(result.verified).toBe(true)
    expect(result.pageNumber).toBe(3) // Corrected to page 3!
    expect(summary.verified).toBe(1)
    expect(summary.corrected).toBe(1)
  })

  it('marks evidence unverified and downgrades classification when excerpt does not exist', () => {
    const summary = { verified: 0, unverified: 0, corrected: 0 }
    const result = validateEvidenceItem(
      {
        documentId: 'doc-actual',
        pageNumber: 1,
        excerpt: 'This quote was hallucinated by the model and never written by the professor',
        classification: 'explicit',
      },
      'doc-actual',
      mockPages,
      summary
    )

    expect(result.verified).toBe(false)
    expect(result.classification).toBe('inferred') // Downgraded!
    expect(summary.unverified).toBe(1)
  })

  it('corrects mismatched document ID to the canonical expected document ID', () => {
    const summary = { verified: 0, unverified: 0, corrected: 0 }
    const result = validateEvidenceItem(
      {
        documentId: 'wrong-or-hallucinated-doc-id',
        pageNumber: 1,
        excerpt: 'Work must be individual',
        classification: 'explicit',
      },
      'canonical-doc-id-123',
      mockPages,
      summary
    )

    expect(result.documentId).toBe('canonical-doc-id-123')
    expect(result.verified).toBe(true)
  })

  it('downgrades parent item classification from explicit to inferred if citations fail verification', () => {
    const raw = {
      ...baseRawAnalysis,
      requirements: [
        {
          id: 'REQ-1',
          statement: 'Use quantum teleportation for communication',
          category: 'functional' as const,
          classification: 'explicit' as const, // Claimed as explicit
          evidence: [
            {
              documentId: 'doc-actual',
              pageNumber: 1,
              excerpt: 'Quantum entanglement teleportation channel', // Bogus citation!
              classification: 'explicit' as const,
            },
          ],
        },
      ],
    }

    const grounded = groundAndValidateAnalysis(raw, 'doc-actual', 'course-106b', mockPages)
    expect(grounded.requirements[0].classification).toBe('inferred') // Downgraded to inferred!
    expect(grounded.requirements[0].evidence[0].verified).toBe(false)
  })

  it('strictly forces milestone classification to "suggested"', () => {
    const grounded = groundAndValidateAnalysis(baseRawAnalysis, 'doc-actual', 'course-106b', mockPages)
    for (const milestone of grounded.suggestedMilestones) {
      expect(milestone.classification).toBe('suggested')
    }
  })

  it('calibrates confidence score based on citation verification ratio', () => {
    // 1. High grounding: all citations match source text
    const groundedHigh = groundAndValidateAnalysis(baseRawAnalysis, 'doc-actual', 'course-106b', mockPages)
    expect(groundedHigh.overview.confidenceScore).toBeGreaterThanOrEqual(0.8)
    expect(groundedHigh.overview.confidenceRationale).toContain('citations verified')

    // 2. Low grounding: all citations are hallucinations
    const rawLow = {
      ...baseRawAnalysis,
      deliverables: [
        {
          id: 'DELIV-1',
          title: 'fake.txt',
          description: 'fake',
          classification: 'explicit' as const,
          evidence: [
            {
              documentId: 'doc-actual',
              pageNumber: 1,
              excerpt: 'Non-existent excerpt 123456789',
              classification: 'explicit' as const,
            },
          ],
        },
      ],
      requirements: [],
    }

    const groundedLow = groundAndValidateAnalysis(rawLow, 'doc-actual', 'course-106b', mockPages)
    expect(groundedLow.overview.confidenceScore).toBeLessThan(groundedHigh.overview.confidenceScore)
  })

  it('deduplicates duplicate IDs across items', () => {
    const rawWithDuplicates = {
      ...baseRawAnalysis,
      requirements: [
        {
          id: 'REQ-1',
          statement: 'Requirement A',
          category: 'functional' as const,
          classification: 'explicit' as const,
          evidence: [],
        },
        {
          id: 'REQ-1', // Duplicate ID!
          statement: 'Requirement B',
          category: 'testing' as const,
          classification: 'explicit' as const,
          evidence: [],
        },
      ],
    }

    const grounded = groundAndValidateAnalysis(rawWithDuplicates, 'doc-actual', 'course-106b', mockPages)
    const reqIds = grounded.requirements.map((r) => r.id)
    expect(reqIds).toHaveLength(2)
    expect(reqIds[0]).not.toBe(reqIds[1])
  })
})
