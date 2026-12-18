/**
 * Portolan — Showcase Readiness Loop 014 Regression Tests
 *
 * Verifies:
 * 1. P0 PDF Evidence Navigation: ID normalization, filename resolution, page preservation, missing-doc safety.
 * 2. P1-C Course-Specific Personal Notes: ContextAssemblyService filters out unrelated courses' notes.
 * 3. P1-B & P1-D Static Source Contracts: AdaStudyFolio & InstrumentSpine do not fabricate user data or healthy states.
 */

import { describe, it, expect } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DatabaseSync } from 'node:sqlite'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { AdaStudyFolio } from '../renderer/components/studio/AdaStudyFolio.js'
import { SLATE_TOKENS } from '../renderer/components/studio/telemetryCodexTokens.js'
import {
  normalizeDocumentId,
  toMapDocumentPlaceId,
  normalizePdfPageNumber,
  resolvePdfNavigationTarget,
} from '../renderer/components/cartography/pdfNavigation.js'
import { resolveCartographicGraph } from '../renderer/components/cartography/knowledgeGraphResolver.js'
import { ContextAssemblyService } from '../tutor/contextAssemblyService.js'
import { INGESTION_SCHEMA_DDL } from '../ingestion/ingestionStorage.js'
import { LEARNING_SESSION_SCHEMA_DDL } from '../tutor/sessionStorage.js'

describe('Showcase Readiness 014 — P0 & P1 Regression Suite', () => {
  describe('P0: PDF Evidence Navigation Resolution', () => {
    const sampleDocs = [
      {
        id: 'doc_dbms_01',
        fileName: 'BPlus_Trees_Lecture.pdf',
        filePath: 'C:\\Showcase\\CS202\\BPlus_Trees_Lecture.pdf',
        courseId: 'course_dbms',
      },
      {
        id: 'doc_dsa_02',
        fileName: 'Graph_Algorithms.pdf',
        filePath: 'C:\\Showcase\\CS201\\Graph_Algorithms.pdf',
        courseId: 'course_dsa',
      },
    ]

    it('normalizes raw and doc_-prefixed document identifiers', () => {
      expect(normalizeDocumentId('doc_abc123')).toBe('abc123')
      expect(normalizeDocumentId('abc123')).toBe('abc123')
      expect(normalizeDocumentId('  doc_xyz  ')).toBe('xyz')
      expect(normalizeDocumentId('')).toBe('')
      expect(toMapDocumentPlaceId('abc123')).toBe('doc_abc123')
      expect(toMapDocumentPlaceId('doc_abc123')).toBe('doc_abc123')
    })

    it('preserves 1-based page numbers and clamps invalid values safely', () => {
      expect(normalizePdfPageNumber(14)).toBe(14)
      expect(normalizePdfPageNumber(1)).toBe(1)
      expect(normalizePdfPageNumber(0)).toBe(1)
      expect(normalizePdfPageNumber(-5)).toBe(1)
      expect(normalizePdfPageNumber(undefined)).toBe(1)
      expect(normalizePdfPageNumber(NaN)).toBe(1)
    })

    it('resolves DISCOVERY documentId and SESSIONS cited fileName to exact document and page', () => {
      const fromDiscovery = resolvePdfNavigationTarget({
        documentIdOrName: 'doc_dbms_01',
        pageNumber: 7,
        documents: sampleDocs,
      })
      expect(fromDiscovery.found).toBe(true)
      expect(fromDiscovery.documentId).toBe('doc_dbms_01')
      expect(fromDiscovery.documentTitle).toBe('BPlus_Trees_Lecture.pdf')
      expect(fromDiscovery.pageNumber).toBe(7)

      const fromSessionCitation = resolvePdfNavigationTarget({
        documentIdOrName: 'Graph_Algorithms.pdf',
        pageNumber: 12,
        documents: sampleDocs,
      })
      expect(fromSessionCitation.found).toBe(true)
      expect(fromSessionCitation.documentId).toBe('doc_dsa_02')
      expect(fromSessionCitation.pageNumber).toBe(12)
    })

    it('rejects missing or empty documents without silently falling back to an unrelated document', () => {
      const missing = resolvePdfNavigationTarget({
        documentIdOrName: 'NonExistent_Paper.pdf',
        pageNumber: 5,
        documents: sampleDocs,
      })
      expect(missing.found).toBe(false)
      expect(missing.documentId).toBeUndefined()
      expect(missing.error).toContain('was not found')

      const empty = resolvePdfNavigationTarget({
        documentIdOrName: '   ',
        pageNumber: 3,
        documents: sampleDocs,
      })
      expect(empty.found).toBe(false)
      expect(empty.error).toBeDefined()
    })
  })

  describe('P1-C: Course-Specific Personal Notes Filtering', () => {
    it('excludes study notes belonging to unrelated courses when assembling session context', async () => {
      const db = new DatabaseSync(':memory:')
      db.exec(INGESTION_SCHEMA_DDL)
      db.exec(LEARNING_SESSION_SCHEMA_DDL)
      db.exec(`
        CREATE TABLE IF NOT EXISTS ideas_vault (
          id TEXT PRIMARY KEY,
          collection TEXT NOT NULL,
          title TEXT NOT NULL,
          original_text TEXT NOT NULL,
          summary TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'general',
          tags_json TEXT NOT NULL DEFAULT '[]',
          persistence_status TEXT NOT NULL DEFAULT 'PERSISTED',
          subject TEXT
        );
        CREATE TABLE IF NOT EXISTS knowledge_links (
          link_id TEXT PRIMARY KEY,
          source_id TEXT NOT NULL,
          target_id TEXT NOT NULL,
          relationship TEXT NOT NULL,
          explanation TEXT,
          evidence_json TEXT DEFAULT '[]',
          review_state TEXT DEFAULT 'PENDING',
          created_at TEXT NOT NULL
        );
      `)

      const now = new Date().toISOString()
      db.prepare(`INSERT INTO courses (id, code, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?);`)
        .run('course_dbms', 'CS202', 'Database Management Systems', now, now)
      db.prepare(`INSERT INTO courses (id, code, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?);`)
        .run('course_dsa', 'CS201', 'Data Structures and Algorithms', now, now)

      db.prepare(
        `INSERT INTO ideas_vault (id, collection, title, original_text, subject, tags_json, created_at, updated_at) VALUES (?, 'STUDY_NOTE', ?, ?, ?, ?, ?, ?);`
      ).run(
        'note_dbms_tree',
        'B+ Tree Indexing Notes',
        'B+ Tree leaf pages store pointers for range scans in DBMS.',
        'Database Management Systems',
        JSON.stringify(['course_dbms', 'CS202']),
        now,
        now
      )

      db.prepare(
        `INSERT INTO ideas_vault (id, collection, title, original_text, subject, tags_json, created_at, updated_at) VALUES (?, 'STUDY_NOTE', ?, ?, ?, ?, ?, ?);`
      ).run(
        'note_dsa_tree',
        'Red-Black Tree Rotation Notes',
        'Red-Black Tree rotations maintain balanced height in DSA.',
        'Data Structures and Algorithms',
        JSON.stringify(['course_dsa', 'CS201']),
        now,
        now
      )

      const service = new ContextAssemblyService(db)
      const assembled = await service.assembleContext({
        session: {
          id: 'sess_1',
          title: 'DBMS Tree Indexing',
          courseId: 'course_dbms',
          courseName: 'Database Management Systems',
          learningObjective: 'Understand B+ Tree indexing',
          mode: 'CONCEPT',
          status: 'ACTIVE',
          entryPointType: 'COURSE',
          sourceReferences: [],
          savedNoteIds: [],
          createdAt: now,
          updatedAt: now,
          lastActivityAt: now,
        },
        studentMessage: 'How does tree balancing work here?',
      })

      const noteItems = assembled.items.filter((i) => i.sourceKind === 'NOTE')
      expect(noteItems.map((n) => n.sourceId)).toContain('note_dbms_tree')
      expect(noteItems.map((n) => n.sourceId)).not.toContain('note_dsa_tree')
      db.close()
    })
  })

  describe('P1-B & P1-D: Honest State & Sample Isolation Contracts', () => {
    it('AdaStudyFolio does not initialize notes state with DEFAULT_FOLIO_NOTES', () => {
      const folioPath = path.resolve(__dirname, '../renderer/components/studio/AdaStudyFolio.tsx')
      const content = fs.readFileSync(folioPath, 'utf8')
      expect(content).not.toContain('useState<StudyNote[]>(DEFAULT_FOLIO_NOTES)')
      expect(content).toContain('useState<StudyNote[]>([])')
    })

    it('AdaStudyFolio renders honest empty state without sample notes or sample flashcards', () => {
      const html = renderToStaticMarkup(
        React.createElement(AdaStudyFolio, {
          tokens: SLATE_TOKENS,
          onSaveNote: async () => {},
        })
      )
      expect(html).toContain('id="ada-folio-empty-state"')
      expect(html).toContain('No study notes yet')
      expect(html).toContain('0 cards')
      expect(html).not.toContain('SAMPLE TEMPLATE')
    })

    it('InstrumentSpine does not default isWalActive or isIpcConnected to true', () => {
      const spinePath = path.resolve(__dirname, '../renderer/components/studio/InstrumentSpine.tsx')
      const content = fs.readFileSync(spinePath, 'utf8')
      expect(content).not.toContain('isWalActive = true')
      expect(content).not.toContain('isIpcConnected = true')
      expect(content).not.toContain('ACL: Verified Windows Authority')
    })

    it('resolveCartographicGraph handles camelCase CourseDocumentRecord.fileName without undefined title', async () => {
      const mockBridge: any = {
        listCoursesWithStats: async () => [
          { id: 'c1', code: 'CS202', title: 'DBMS', documentCount: 1 },
        ],
        listCourseDocuments: async () => [
          { id: 'd1', courseId: 'c1', fileName: 'BPlus_Trees.pdf', filePath: 'C:\\BPlus_Trees.pdf', fileSizeBytes: 2048 },
        ],
        getDocumentChunks: async () => [
          { id: 'chk1', documentId: 'd1', pageNumber: 2, content: 'B+ Tree leaf pointers' },
        ],
      }
      const graph = await resolveCartographicGraph(mockBridge)
      const docPlace = graph.places.find((p) => p.id === 'doc_d1')
      const citePlace = graph.places.find((p) => p.placeType === 'CITATION')
      expect(docPlace?.title).toBe('BPlus_Trees.pdf')
      expect(citePlace?.title).toBe('BPlus_Trees.pdf (Page 2)')
    })
  })
})
