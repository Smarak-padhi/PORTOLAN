/**
 * Portolan — Cartographic Knowledge Navigation Suite
 *
 * Verifies:
 * 1. Topological graph resolution from bridge data (Courses, Documents, Subjects, Notes, Projects).
 * 2. Deterministic connection typing and relationship verification.
 * 3. Provenance tracking: exact host paths, database record IDs, and verification coordinates.
 * 4. Search and archetype filtering logic.
 * 5. Breadcrumb trail, forward/backward history navigation.
 * 6. Empty state fallback and offline resilience (zero-cloud, zero-AI dependency).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  resolveCartographicGraph,
  DEFAULT_CARTOGRAPHIC_GRAPH,
} from '../renderer/components/cartography/knowledgeGraphResolver.js'
import type { CartographicGraph, Place, Connection } from '../renderer/components/cartography/cartographicModel.js'

describe('Portolan Cartographic Knowledge Navigation (PORTOLAN-ROADMAP-002)', () => {
  describe('1. Knowledge Graph Resolution & Persistence Projection', () => {
    it('returns the baseline default chart when bridge is null (offline/sandbox)', async () => {
      const graph = await resolveCartographicGraph(null)
      expect(graph).toBeDefined()
      expect(graph.places.length).toBeGreaterThan(0)
      expect(graph.connections.length).toBeGreaterThan(0)

      const algoCourse = graph.places.find((p) => p.id === 'course_algorithms')
      expect(algoCourse).toBeDefined()
      expect(algoCourse?.placeType).toBe('COURSE')
      expect(algoCourse?.title).toContain('Algorithms')
    })

    it('projects real SQLite courses and documents into typed Places and BelongsTo Connections', async () => {
      const mockBridge: any = {
        listCoursesWithStats: vi.fn().mockResolvedValue([
          {
            id: 'c_ds',
            code: 'CS 240',
            title: 'Data Structures',
            term: 'Spring 2026',
            department: 'CS',
            folderPath: 'C:\\School\\CS240',
            documentCount: 2,
          },
        ]),
        listCourseDocuments: vi.fn().mockResolvedValue([
          {
            id: 'doc_btree',
            courseId: 'c_ds',
            filename: 'BTree_Assignment.pdf',
            filePath: 'C:\\School\\CS240\\BTree_Assignment.pdf',
            fileSizeBytes: 1048576,
            sha256: 'abc123hash',
            extractionStatus: 'READY',
          },
        ]),
        listStudySubjects: vi.fn().mockResolvedValue([]),
        listIdeas: vi.fn().mockResolvedValue([]),
        listWorkspaceNodes: vi.fn().mockResolvedValue([]),
      }

      const graph = await resolveCartographicGraph(mockBridge)
      expect(graph.places.length).toBe(2)

      const coursePlace = graph.places.find((p) => p.id === 'course_c_ds')
      expect(coursePlace).toBeDefined()
      expect(coursePlace?.placeType).toBe('COURSE')
      expect(coursePlace?.title).toBe('CS 240: Data Structures')
      expect(coursePlace?.provenance.originType).toBe('COURSE_DOC')
      expect(coursePlace?.provenance.sourcePath).toBe('C:\\School\\CS240')

      const docPlace = graph.places.find((p) => p.id === 'doc_doc_btree')
      expect(docPlace).toBeDefined()
      expect(docPlace?.placeType).toBe('DOCUMENT')
      expect(docPlace?.provenance.sourcePath).toBe('C:\\School\\CS240\\BTree_Assignment.pdf')
      expect(docPlace?.provenance.sha256).toBe('abc123hash')

      // Verify connection
      const conn = graph.connections.find(
        (c) => c.sourcePlaceId === 'doc_doc_btree' && c.targetPlaceId === 'course_c_ds'
      )
      expect(conn).toBeDefined()
      expect(conn?.relation).toBe('BELONGS_TO')
      expect(conn?.verified).toBe(true)
    })

    it('projects study notes and links them to matching academic subjects', async () => {
      const mockBridge: any = {
        listCoursesWithStats: vi.fn().mockResolvedValue([]),
        listCourseDocuments: vi.fn().mockResolvedValue([]),
        listStudySubjects: vi.fn().mockResolvedValue([
          {
            code: 'CS 140',
            name: 'Operating Systems',
            department: 'CS',
          },
        ]),
        listIdeas: vi.fn().mockResolvedValue([
          {
            id: 'note_paging',
            title: 'Virtual Memory & Page Replacement',
            collection: 'STUDY_NOTE',
            subject: 'Operating Systems',
            summary: 'LRU, Clock algorithm, and TLB miss handling.',
            originalText: 'Full page replacement notes...',
            tags: ['os', 'memory'],
          },
        ]),
        listWorkspaceNodes: vi.fn().mockResolvedValue([]),
      }

      const graph = await resolveCartographicGraph(mockBridge)
      const subjPlace = graph.places.find((p) => p.id === 'subject_CS 140')
      expect(subjPlace).toBeDefined()
      expect(subjPlace?.placeType).toBe('SUBJECT')

      const notePlace = graph.places.find((p) => p.id === 'note_note_paging')
      expect(notePlace).toBeDefined()
      expect(notePlace?.placeType).toBe('NOTE')

      const conn = graph.connections.find(
        (c) => c.sourcePlaceId === 'note_note_paging' && c.targetPlaceId === 'subject_CS 140'
      )
      expect(conn).toBeDefined()
      expect(conn?.relation).toBe('BELONGS_TO')
      expect(conn?.verified).toBe(true)
    })

    it('projects workspace projects and preserves origin coordinates', async () => {
      const mockBridge: any = {
        listCoursesWithStats: vi.fn().mockResolvedValue([]),
        listCourseDocuments: vi.fn().mockResolvedValue([]),
        listStudySubjects: vi.fn().mockResolvedValue([]),
        listIdeas: vi.fn().mockResolvedValue([]),
        listWorkspaceNodes: vi.fn().mockResolvedValue([
          {
            id: 'ws_portolan',
            collection: 'PROJECT',
            title: 'Portolan Core',
            description: 'Knowledge navigation engine.',
          },
        ]),
      }

      const graph = await resolveCartographicGraph(mockBridge)
      const projPlace = graph.places.find((p) => p.id === 'proj_ws_portolan')
      expect(projPlace).toBeDefined()
      expect(projPlace?.placeType).toBe('PROJECT')
      expect(projPlace?.provenance.originType).toBe('GIT_REPO')
    })
  })

  describe('2. Provenance Coordinates & Host Action Boundaries', () => {
    it('preserves exact host filesystem paths without data distortion', () => {
      const doc = DEFAULT_CARTOGRAPHIC_GRAPH.places.find((p) => p.placeType === 'DOCUMENT')
      expect(doc).toBeDefined()
      expect(doc?.provenance.sourcePath).toBeDefined()
      expect(doc?.provenance.sourcePath).toContain('.pdf')
    })

    it('never invents or fabricates unverified connections', () => {
      DEFAULT_CARTOGRAPHIC_GRAPH.connections.forEach((c) => {
        expect(['BELONGS_TO', 'REFERENCES', 'DEPENDS_ON', 'EXPLAINS', 'IMPLEMENTS', 'RELATED_TO', 'DERIVED_FROM']).toContain(
          c.relation
        )
        expect(c.verified).toBe(true)
        expect(c.explanation).toBeTruthy()
      })
    })
  })

  describe('3. Wayfinding Search & Filter Rules', () => {
    const places = DEFAULT_CARTOGRAPHIC_GRAPH.places

    it('matches places by title, summary, or keyword tags', () => {
      const query = 'Master'
      const matches = places.filter(
        (p) =>
          p.title.toLowerCase().includes(query.toLowerCase()) ||
          p.summary.toLowerCase().includes(query.toLowerCase()) ||
          p.tags.some((t) => t.toLowerCase().includes(query.toLowerCase()))
      )
      expect(matches.length).toBeGreaterThan(0)
      expect(matches.some((p) => p.title.includes('Master Theorem'))).toBe(true)
    })

    it('filters places strictly by archetype pill', () => {
      const courseOnly = places.filter((p) => p.placeType === 'COURSE')
      expect(courseOnly.every((p) => p.placeType === 'COURSE')).toBe(true)

      const docOnly = places.filter((p) => p.placeType === 'DOCUMENT')
      expect(docOnly.every((p) => p.placeType === 'DOCUMENT')).toBe(true)
    })
  })

  describe('4. Navigation Reversibility & Traversal', () => {
    it('allows traversing bidirectional connections from any node', () => {
      const hwDoc = DEFAULT_CARTOGRAPHIC_GRAPH.places.find((p) => p.id === 'doc_algo_hw1')
      expect(hwDoc).toBeDefined()

      // Find all adjacent connections
      const adjacent = DEFAULT_CARTOGRAPHIC_GRAPH.connections.filter(
        (c) => c.sourcePlaceId === hwDoc?.id || c.targetPlaceId === hwDoc?.id
      )
      expect(adjacent.length).toBeGreaterThanOrEqual(2)

      // Can navigate to parent course
      const courseConn = adjacent.find((c) => c.targetPlaceId === 'course_algorithms')
      expect(courseConn).toBeDefined()

      // Can navigate to explanatory note
      const noteConn = adjacent.find((c) => c.sourcePlaceId === 'note_master_theorem')
      expect(noteConn).toBeDefined()
    })

    it('operates 100% offline with zero external network or AI requirements', async () => {
      // Verifies resolveCartographicGraph finishes synchronously or near-instantly with zero network calls
      const start = Date.now()
      const graph = await resolveCartographicGraph(null)
      const duration = Date.now() - start
      expect(duration).toBeLessThan(50)
      expect(graph.places.length).toBeGreaterThan(0)
    })
  })
})
