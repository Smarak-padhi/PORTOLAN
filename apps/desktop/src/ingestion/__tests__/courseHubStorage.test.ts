/**
 * REBASE-IMPLEMENTATION-003: First Student Workflow
 * Unit tests for Course Hub storage, document stats, and student milestone plans
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { IngestionStorage } from '../ingestionStorage.js'
import { DocumentIngestionService } from '../documentIngestionService.js'
import type { StudentMilestoneItem } from '../types.js'

describe('REBASE-003: CourseHub Storage & Student Plans', () => {
  let db: DatabaseSync
  let storage: IngestionStorage
  let service: DocumentIngestionService

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    storage = new IngestionStorage(db)
    service = new DocumentIngestionService(storage)
  })

  afterEach(() => {
    storage.close()
  })

  describe('Course Updating & Stats', () => {
    it('creates and updates a course with term and color', () => {
      const course = storage.createCourse({
        code: 'CS 106B',
        title: 'Programming Abstractions',
        term: 'Fall 2026',
        color: '#D4A373',
      })

      expect(course.code).toBe('CS 106B')
      expect(course.title).toBe('Programming Abstractions')
      expect(course.term).toBe('Fall 2026')
      expect(course.color).toBe('#D4A373')

      const updated = storage.updateCourse(course.id, {
        code: 'CS 106X',
        title: 'Programming Abstractions (Accelerated)',
        term: 'Winter 2027',
        color: '#56B6C2',
      })

      expect(updated.id).toBe(course.id)
      expect(updated.code).toBe('CS 106X')
      expect(updated.title).toBe('Programming Abstractions (Accelerated)')
      expect(updated.term).toBe('Winter 2027')
      expect(updated.color).toBe('#56B6C2')
      expect(new Date(updated.updatedAt).getTime()).toBeGreaterThanOrEqual(new Date(course.updatedAt).getTime())
    })

    it('rejects updating non-existent course or empty codes', () => {
      expect(() => {
        storage.updateCourse('non-existent-id', { title: 'New Title' })
      }).toThrow('Course not found')

      const course = storage.createCourse({ code: 'MATH 51', title: 'Linear Algebra' })
      expect(() => {
        storage.updateCourse(course.id, { code: '   ' })
      }).toThrow('Course code cannot be empty')
      expect(() => {
        storage.updateCourse(course.id, { title: '' })
      }).toThrow('Course title cannot be empty')
    })

    it('calculates document counts accurately in listCoursesWithStats', () => {
      const course1 = storage.createCourse({ code: 'CS 107', title: 'Computer Organization' })
      const course2 = storage.createCourse({ code: 'CS 110', title: 'Principles of Computer Systems' })

      storage.insertDocument({
        id: 'doc-1',
        courseId: course1.id,
        fileName: 'assign1.pdf',
        filePath: '/tmp/assign1.pdf',
        fileSha256: 'sha-1',
        fileSizeBytes: 1024,
      })
      storage.insertDocument({
        id: 'doc-2',
        courseId: course1.id,
        fileName: 'assign2.pdf',
        filePath: '/tmp/assign2.pdf',
        fileSha256: 'sha-2',
        fileSizeBytes: 2048,
      })

      const stats = storage.listCoursesWithStats()
      expect(stats.length).toBe(2)

      const cs107Stats = stats.find((s) => s.id === course1.id)
      expect(cs107Stats).toBeDefined()
      expect(cs107Stats?.documentCount).toBe(2)

      const cs110Stats = stats.find((s) => s.id === course2.id)
      expect(cs110Stats).toBeDefined()
      expect(cs110Stats?.documentCount).toBe(0)
    })
  })

  describe('Document Chunks Retrieval', () => {
    it('retrieves stored chunks in page and chunk order', () => {
      const course = storage.createCourse({ code: 'CS 143', title: 'Compilers' })
      const doc = storage.insertDocument({
        id: 'doc-pa1',
        courseId: course.id,
        fileName: 'pa1.pdf',
        filePath: '/tmp/pa1.pdf',
        fileSha256: 'sha-pa1',
        fileSizeBytes: 4096,
      })

      storage.storeDocumentChunks(doc.id, course.id, [
        { pageNumber: 1, text: 'Page 1 Header\n\nPage 1 Paragraph 1\n\nPage 1 Paragraph 2', characterCount: 50 },
        { pageNumber: 2, text: 'Page 2 Content', characterCount: 14 },
      ])

      const chunks = service.getDocumentChunks(doc.id)
      expect(chunks.length).toBeGreaterThan(0)
      expect(chunks[0].pageNumber).toBe(1)
      expect(chunks[chunks.length - 1].pageNumber).toBe(2)
    })
  })

  describe('Student Assignment Plans & Milestones', () => {
    it('saves, retrieves, updates, and deletes student assignment plans', () => {
      const course = storage.createCourse({ code: 'CS 161', title: 'Algorithms' })
      const doc = storage.insertDocument({
        id: 'doc-hw1',
        courseId: course.id,
        fileName: 'hw1.pdf',
        filePath: '/tmp/hw1.pdf',
        fileSha256: 'sha-hw1',
        fileSizeBytes: 1024,
      })

      const milestones: StudentMilestoneItem[] = [
        {
          id: 'ms-1',
          suggestedOrder: 1,
          title: 'Review recurrence relations and Master Theorem',
          description: 'Study lecture 2 notes on divide and conquer',
          rationale: 'Prerequisite for problem 1',
          completed: true,
          classification: 'suggested',
          completedAt: new Date().toISOString(),
        },
        {
          id: 'ms-2',
          suggestedOrder: 2,
          title: 'Solve Problem 1 (Recurrence relations)',
          description: 'Write out formal induction proofs',
          completed: false,
          classification: 'suggested',
        },
        {
          id: 'ms-custom-3',
          suggestedOrder: 3,
          title: 'Attend TA office hours for Problem 3 clarification',
          description: 'Ask about graph edge weights assumption',
          completed: false,
          classification: 'custom',
        },
      ]

      // 1. Initial Save
      const savedPlan = storage.saveAssignmentPlan({
        documentId: doc.id,
        courseId: course.id,
        status: 'IN_PROGRESS',
        milestones,
      })

      expect(savedPlan.documentId).toBe(doc.id)
      expect(savedPlan.courseId).toBe(course.id)
      expect(savedPlan.status).toBe('IN_PROGRESS')
      expect(savedPlan.milestones.length).toBe(3)
      expect(savedPlan.milestones[0].completed).toBe(true)
      expect(savedPlan.milestones[2].classification).toBe('custom')

      // 2. Retrieval
      const fetchedPlan = storage.getAssignmentPlan(doc.id)
      expect(fetchedPlan).not.toBeNull()
      expect(fetchedPlan?.status).toBe('IN_PROGRESS')
      expect(fetchedPlan?.milestones.length).toBe(3)
      expect(fetchedPlan?.milestones[0].title).toBe('Review recurrence relations and Master Theorem')

      // 3. Update Progress (all milestones complete -> COMPLETED status)
      const updatedMilestones: StudentMilestoneItem[] = milestones.map((m) => ({
        ...m,
        completed: true,
      }))
      const completedPlan = storage.saveAssignmentPlan({
        documentId: doc.id,
        courseId: course.id,
        status: 'COMPLETED',
        milestones: updatedMilestones,
      })

      expect(completedPlan.status).toBe('COMPLETED')
      expect(completedPlan.milestones.every((m) => m.completed)).toBe(true)

      // 4. Delete Plan
      const deleted = storage.deleteAssignmentPlan(doc.id)
      expect(deleted).toBe(true)
      expect(storage.getAssignmentPlan(doc.id)).toBeNull()
    })

    it('cascades plan deletion when document or course is deleted', () => {
      const course = storage.createCourse({ code: 'EE 108', title: 'Digital Systems' })
      const doc = storage.insertDocument({
        id: 'doc-lab1',
        courseId: course.id,
        fileName: 'lab1.pdf',
        filePath: '/tmp/lab1.pdf',
        fileSha256: 'sha-lab1',
        fileSizeBytes: 2048,
      })

      storage.saveAssignmentPlan({
        documentId: doc.id,
        courseId: course.id,
        status: 'NOT_STARTED',
        milestones: [
          {
            id: 'm1',
            suggestedOrder: 1,
            title: 'Setup Vivado',
            description: 'Verify synthesis toolchain',
            completed: false,
            classification: 'suggested',
          },
        ],
      })

      expect(storage.getAssignmentPlan(doc.id)).not.toBeNull()

      // Deleting course cascades to documents and plans
      storage.deleteCourse(course.id)
      expect(storage.getCourse(course.id)).toBeNull()
      expect(storage.getDocument(doc.id)).toBeNull()
      expect(storage.getAssignmentPlan(doc.id)).toBeNull()
    })
  })
})
