import { describe, it, expect } from 'vitest'
import {
  validateAssignmentAnalysis,
  AssignmentAnalysisSchema,
  DeliverableSchema,
  RequirementSchema,
  MilestoneSchema,
} from '../schema.js'

describe('Assignment Analysis Schema & Validation', () => {
  const validMockAnalysis = {
    version: '1.0.0',
    documentId: 'doc-123',
    courseId: 'course-456',
    overview: {
      assignmentTitle: 'Assignment 1: Memory Allocator',
      summary: 'Build a custom malloc and free allocator in C using explicit free lists.',
      assignmentType: 'Coding Project',
      courseId: 'course-456',
      courseCode: 'CS 107',
      confidenceScore: 0.92,
      confidenceRationale: 'High evidence coverage across all deliverables and requirements.',
      submissionDeadline: {
        explicit: true,
        value: 'Friday, Oct 24, 2026 at 11:59 PM',
        evidence: {
          documentId: 'doc-123',
          pageNumber: 1,
          excerpt: 'Due: Friday, Oct 24, 2026 at 11:59 PM',
          classification: 'explicit',
        },
      },
    },
    deliverables: [
      {
        id: 'DELIV-1',
        title: 'allocator.c',
        description: 'Contains the implementation of my_malloc and my_free.',
        submissionFormat: '.c file',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-123',
            pageNumber: 2,
            excerpt: 'Submit allocator.c to Gradescope.',
            classification: 'explicit',
          },
        ],
      },
    ],
    requirements: [
      {
        id: 'REQ-1',
        statement: 'Implement an 8-byte aligned explicit free list allocator.',
        category: 'functional',
        importance: 'mandatory',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-123',
            pageNumber: 1,
            excerpt: 'All allocated blocks must be 8-byte aligned.',
            classification: 'explicit',
          },
        ],
      },
    ],
    constraints: [
      {
        id: 'CONST-1',
        type: 'language',
        description: 'Must compile using gcc with -Wall -Wextra -Werror flags.',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-123',
            pageNumber: 3,
            excerpt: 'We will compile your code with: gcc -Wall -Wextra -Werror',
            classification: 'explicit',
          },
        ],
      },
    ],
    conceptsToLearn: [
      {
        id: 'CONC-1',
        name: 'Explicit Free List',
        whyItMatters: 'Essential for tracking free memory chunks efficiently without scanning all blocks.',
        prerequisiteConcepts: ['Pointers', 'Linked Lists', 'Bitwise Operators'],
        evidence: [
          {
            documentId: 'doc-123',
            pageNumber: 1,
            excerpt: 'Maintain an explicit free list of unallocated payload blocks.',
            classification: 'explicit',
          },
        ],
      },
    ],
    prerequisites: [
      {
        id: 'PREREQ-1',
        topic: 'C Pointer Arithmetic',
        description: 'Must be comfortable casting void* and computing byte offsets.',
        classification: 'explicit',
        evidence: [],
      },
    ],
    suggestedMilestones: [
      {
        id: 'MILE-1',
        title: 'Milestone 1: Block Headers & Footers',
        goal: 'Define block metadata structs and boundary tags.',
        description: 'Create helper functions to pack size and allocation bits.',
        completionCriteria: ['Header struct compiles', 'Pack/unpack macros tested with unit tests'],
        relatedDeliverableIds: ['DELIV-1'],
        relatedRequirementIds: ['REQ-1'],
        classification: 'suggested',
        evidence: [],
      },
    ],
    ambiguities: [
      {
        id: 'AMBIG-1',
        description: 'Document does not specify whether realloc should shrink blocks in-place.',
        impact: 'May cause extra heap fragmentation if not clarified.',
        suggestedQuestionForInstructor: 'Should my_realloc attempt in-place shrinking if the new size is smaller?',
        evidence: [],
      },
    ],
    metadata: {
      analyzedAt: '2026-10-15T12:00:00.000Z',
      modelUsed: 'local-ollama',
      totalSourcePages: 3,
      validationSummary: {
        totalCitations: 4,
        verifiedCitations: 4,
        unverifiedCitations: 0,
        correctedPageCitations: 0,
      },
    },
  }

  it('validates a complete, correctly typed analysis object', () => {
    const result = validateAssignmentAnalysis(validMockAnalysis)
    expect(result.success).toBe(true)
    expect(result.data).toBeDefined()
    expect(result.data?.overview.assignmentTitle).toBe('Assignment 1: Memory Allocator')
    expect(result.data?.deliverables).toHaveLength(1)
    expect(result.data?.requirements).toHaveLength(1)
  })

  it('validates analysis with optional fields omitted or null', () => {
    const minimal = {
      ...validMockAnalysis,
      overview: {
        ...validMockAnalysis.overview,
        assignmentType: null,
        courseCode: null,
        submissionDeadline: null,
      },
      deliverables: [
        {
          id: 'DELIV-1',
          title: 'main.py',
          description: 'Python script',
          submissionFormat: null,
          classification: 'explicit',
          evidence: [],
        },
      ],
      requirements: [
        {
          id: 'REQ-1',
          statement: 'Do homework',
          category: 'other',
          importance: null,
          classification: 'explicit',
          evidence: [],
        },
      ],
      constraints: [],
      conceptsToLearn: [],
      prerequisites: [],
      suggestedMilestones: [],
      ambiguities: [],
    }

    const result = validateAssignmentAnalysis(minimal)
    expect(result.success).toBe(true)
    expect(result.data?.overview.submissionDeadline).toBeNull()
  })

  it('rejects invalid types (e.g. number for requirement statement)', () => {
    const invalid = {
      ...validMockAnalysis,
      requirements: [
        {
          id: 'REQ-1',
          statement: 12345, // Invalid type!
          category: 'functional',
          classification: 'explicit',
          evidence: [],
        },
      ],
    }

    const result = validateAssignmentAnalysis(invalid)
    expect(result.success).toBe(false)
    expect(result.error).toBeDefined()
    expect(result.fieldErrors?.['requirements.0.statement']).toBeDefined()
  })

  it('rejects invalid enum values for requirement category', () => {
    const invalid = {
      ...validMockAnalysis,
      requirements: [
        {
          id: 'REQ-1',
          statement: 'Valid statement',
          category: 'quantum_entanglement', // Invalid category!
          classification: 'explicit',
          evidence: [],
        },
      ],
    }

    const result = validateAssignmentAnalysis(invalid)
    expect(result.success).toBe(false)
    expect(result.fieldErrors?.['requirements.0.category']).toBeDefined()
  })

  it('enforces that milestones have classification "suggested"', () => {
    const invalid = {
      id: 'MILE-1',
      title: 'Milestone 1',
      goal: 'Goal',
      description: 'Desc',
      completionCriteria: ['Done'],
      classification: 'explicit', // Invalid! Milestones are strictly suggested.
      evidence: [],
    }

    const result = MilestoneSchema.safeParse(invalid)
    expect(result.success).toBe(false)
  })

  it('rejects malformed payload missing overview or documentId', () => {
    const missingOverview = {
      version: '1.0.0',
      documentId: 'doc-1',
      // missing overview
      deliverables: [],
    }

    const result = validateAssignmentAnalysis(missingOverview)
    expect(result.success).toBe(false)
    expect(result.fieldErrors?.['overview']).toBeDefined()
  })
})
