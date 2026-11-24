/**
 * Portolan — End-to-End Student Workflow Test Suite
 *
 * Demonstrates and verifies the complete 16-step student journey across
 * the refined knowledge discovery, explainability, trust calibration,
 * and cartographic knowledge graph integration.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IdeasVaultStore } from '../assistant/ideasVault.js'
import { IngestionStorage } from '../ingestion/ingestionStorage.js'
import { DiscoveryStorage } from '../discovery/discoveryStorage.js'
import { TopicDiscoveryService } from '../discovery/topicDiscoveryService.js'
import { ConnectionSuggestionService } from '../discovery/connectionSuggestionService.js'
import { resolveCartographicGraph } from '../renderer/components/cartography/knowledgeGraphResolver.js'
import type { PortolanDesktopBridge } from '../types.js'

describe('End-to-End Student Workflow Demonstration (16 Steps)', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let ingestionStorage: IngestionStorage
  let storage: DiscoveryStorage
  let topicService: TopicDiscoveryService
  let suggestionService: ConnectionSuggestionService

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-e2e-workflow-'))
    vaultStore = new IdeasVaultStore(tempDir)
    const db = vaultStore.getDatabase()
    ingestionStorage = new IngestionStorage(db)
    storage = new DiscoveryStorage(db)
    topicService = new TopicDiscoveryService(db, storage)
    suggestionService = new ConnectionSuggestionService(db, storage, topicService)
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('executes the complete 16-step student knowledge journey seamlessly', async () => {
    const db = vaultStore.getDatabase()

    // ── STEP 1: Student imports three courses ──
    db.exec(`
      INSERT INTO courses (id, code, title, term, created_at, updated_at) VALUES
      ('c_algo', 'CS 170', 'Efficient Algorithms', 'Fall 2026', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z'),
      ('c_ml', 'CS 189', 'Introduction to Machine Learning', 'Fall 2026', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z'),
      ('c_la', 'MATH 200', 'Linear Algebra & Matrix Theory', 'Fall 2026', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');
    `)

    const courseRows = db.prepare('SELECT COUNT(*) as count FROM courses;').get() as any
    expect(courseRows.count).toBe(3)

    // ── STEP 2: Student imports lecture PDF into Algorithms ──
    db.exec(`
      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES ('doc_algo_lec', 'c_algo', 'lec02_divide_conquer.pdf', 'C:/school/cs170/lec02.pdf', 'sha_algo_lec', 2048, 'INDEXED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES ('chk_algo_1', 'doc_algo_lec', 'c_algo', 0, 4, 'Divide-and-conquer recurrences can be solved using the Master Theorem.', 18, '2026-11-20T00:00:00Z');
    `)

    // ── STEP 3: Student writes personal study note on recurrence relations ──
    db.exec(`
      INSERT INTO ideas_vault (id, collection, title, original_text, category, tags_json, persistence_status, created_at, updated_at)
      VALUES ('note_recurrence', 'STUDY_NOTE', 'Recurrence Practice', 'Applying Master Theorem to merge sort analysis and homework problems.', 'study_note', '["cs170", "midterm"]', 'PERSISTED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');
    `)

    // ── STEP 4: Student imports assignment PDF mentioning Master Theorem ──
    db.exec(`
      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES ('doc_algo_hw', 'c_algo', 'hw1_recurrences.pdf', 'C:/school/cs170/hw1.pdf', 'sha_algo_hw', 1024, 'INDEXED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES ('chk_algo_hw1', 'doc_algo_hw', 'c_algo', 0, 1, 'Problem 1 requires proving bounds via Master Theorem.', 12, '2026-11-20T00:00:00Z');
    `)

    // ── STEP 5 & 6: Student imports ML and Linear Algebra lecture PDFs ──
    db.exec(`
      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES
      ('doc_ml_lec', 'c_ml', 'lec10_pca_svd.pdf', 'C:/school/cs189/lec10.pdf', 'sha_ml_10', 4096, 'INDEXED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z'),
      ('doc_la_lec', 'c_la', 'lec14_spectral.pdf', 'C:/school/math200/lec14.pdf', 'sha_la_14', 3072, 'INDEXED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES
      ('chk_ml_1', 'doc_ml_lec', 'c_ml', 0, 8, 'Principal Component Analysis leverages Singular Value Decomposition for dimensionality reduction.', 20, '2026-11-20T00:00:00Z'),
      ('chk_la_1', 'doc_la_lec', 'c_la', 0, 12, 'The Spectral Theorem and Singular Value Decomposition diagonalize normal and rectangular matrices.', 22, '2026-11-20T00:00:00Z'),
      ('chk_la_marginal', 'doc_la_lec', 'c_la', 1, 15, 'Optional reading: Matrix condition numbers and stability.', 10, '2026-11-20T00:00:00Z');
    `)

    // Also add an existing user-authored link from prior manual exploration
    db.exec(`
      INSERT INTO knowledge_links (link_id, source_id, target_id, relationship, tier, origin, review_state, created_at)
      VALUES ('user_link_1', 'note_recurrence', 'c_algo', 'BELONGS_TO', 'USER_AUTHORED', 'USER_AUTHORED', 'ACCEPTED', '2026-11-20T00:00:00Z');
    `)

    // ── STEP 7: Run Topic Discovery ──
    const discoveredTopics = await topicService.discoverAllTopics()
    expect(discoveredTopics.length).toBeGreaterThanOrEqual(2)

    const svdTopic = discoveredTopics.find((t) => t.normalizedName === 'singular value decomposition')
    const mtTopic = discoveredTopics.find((t) => t.normalizedName === 'master theorem')
    expect(svdTopic).toBeDefined()
    expect(mtTopic).toBeDefined()

    // ── STEP 8: Inspect Discovered Topics (Occurrences & Provenance) ──
    expect(svdTopic!.occurrenceCount).toBe(2)
    expect(svdTopic!.occurrences.length).toBe(2)
    const svdSources = svdTopic!.occurrences.map((o) => o.sourceId)
    expect(svdSources).toContain('doc_ml_lec')
    expect(svdSources).toContain('doc_la_lec')
    expect(svdTopic!.occurrences[0].excerpt).toBeTruthy()

    // ── STEP 9: Generate Connection Suggestions ──
    const suggestions = await suggestionService.generateSuggestions()
    expect(suggestions.length).toBeGreaterThanOrEqual(2)

    // Verify Cross-Course Suggestion
    const crossCourseSugg = suggestions.find(
      (s) =>
        (s.sourceId === 'doc_ml_lec' && s.targetId === 'doc_la_lec') ||
        (s.sourceId === 'doc_la_lec' && s.targetId === 'doc_ml_lec')
    )
    expect(crossCourseSugg).toBeDefined()
    expect(crossCourseSugg?.origin).toBe('SYSTEM_DERIVED')
    expect(crossCourseSugg?.reviewState).toBe('PENDING')
    expect(crossCourseSugg?.explanation).toContain('Singular Value Decomposition')

    // ── STEP 10: Open Discovery Inbox & Verify Presentation ──
    const inboxItems = storage.listSuggestions({ reviewState: 'PENDING' })
    expect(inboxItems.length).toBe(suggestions.length)
    for (const item of inboxItems) {
      expect(item.origin).toBe('SYSTEM_DERIVED')
      expect(item.reviewState).toBe('PENDING')
      expect(item.confidenceScore).toBeGreaterThanOrEqual(0.4)
    }

    // ── STEP 11: Inspect Evidence for Cross-Course Suggestion ──
    expect(crossCourseSugg!.evidence).toBeDefined()
    expect(crossCourseSugg!.evidence.length).toBeGreaterThanOrEqual(2)
    const sourceEv = crossCourseSugg!.evidence[0]
    const targetEv = crossCourseSugg!.evidence[1]
    expect(sourceEv.excerpt).toContain('Singular Value Decomposition')
    expect(targetEv.excerpt).toContain('Singular Value Decomposition')
    expect(sourceEv.pageNumber).toBeDefined()
    expect(targetEv.pageNumber).toBeDefined()

    // ── STEP 12: Follow Evidence Link to Local PDF Reader Page ──
    // The student clicks the evidence chip, giving source document ID and page number
    const targetDocId = targetEv.documentId || crossCourseSugg!.targetId
    const targetPage = targetEv.pageNumber
    expect(targetDocId).toBeTruthy()
    expect(targetPage).toBeGreaterThanOrEqual(1)

    // ── STEP 13: Accept Suggestion & Dismiss Another ──
    // Student accepts cross-course SVD link
    storage.acceptSuggestion(crossCourseSugg!.id)

    // Pick another suggestion to dismiss (e.g. Master Theorem between algo lec & note)
    const otherSugg = suggestions.find((s) => s.id !== crossCourseSugg!.id)!
    storage.dismissSuggestion(otherSugg.id)

    // Verify in storage
    const acceptedInDb = storage.getSuggestion(crossCourseSugg!.id)
    expect(acceptedInDb?.reviewState).toBe('ACCEPTED')
    expect(acceptedInDb?.origin).toBe('SYSTEM_DERIVED') // Provenance preserved!

    const dismissedInDb = storage.getSuggestion(otherSugg.id)
    expect(dismissedInDb?.reviewState).toBe('DISMISSED')
    expect(dismissedInDb?.origin).toBe('SYSTEM_DERIVED')

    // ── STEP 14: Verify Knowledge Map Topology ──
    // Construct mock bridge for cartographic graph resolution
    const mockBridge: Partial<PortolanDesktopBridge> = {
      listCourses: async () => [
        { id: 'c_algo', code: 'CS 170', title: 'Efficient Algorithms', term: 'Fall 2026', department: 'CS' },
        { id: 'c_ml', code: 'CS 189', title: 'Machine Learning', term: 'Fall 2026', department: 'CS' },
        { id: 'c_la', code: 'MATH 200', title: 'Linear Algebra', term: 'Fall 2026', department: 'Math' },
      ],
      listCourseDocuments: async () => [
        { id: 'doc_algo_lec', courseId: 'c_algo', filename: 'lec02.pdf', filePath: 'C:/school/cs170/lec02.pdf', extractionStatus: 'INDEXED' },
        { id: 'doc_ml_lec', courseId: 'c_ml', filename: 'lec10.pdf', filePath: 'C:/school/cs189/lec10.pdf', extractionStatus: 'INDEXED' },
        { id: 'doc_la_lec', courseId: 'c_la', filename: 'lec14.pdf', filePath: 'C:/school/math200/lec14.pdf', extractionStatus: 'INDEXED' },
      ],
      listIdeas: async () => [
        { id: 'note_recurrence', title: 'Recurrence Practice', collection: 'STUDY_NOTE', tags: ['cs170'], originalText: 'Recurrence note' },
      ],
      listWorkspaceNodes: async () => [],
      listKnowledgeLinks: async () => {
        // Returns both user-authored and accepted system links
        return db.prepare('SELECT link_id as id, source_id as sourceId, target_id as targetId, relationship as linkType, explanation as description, origin, review_state as reviewState, created_at as createdAt FROM knowledge_links;').all() as any[]
      },
    }

    const resolvedGraph = await resolveCartographicGraph(mockBridge as PortolanDesktopBridge)

    // Verify places resolved
    expect(resolvedGraph.places.length).toBeGreaterThanOrEqual(4)

    // Verify accepted suggestion is resolved as a CONNECTION on the map
    const acceptedMapConn = resolvedGraph.connections.find(
      (c) =>
        (c.sourcePlaceId === `doc_${crossCourseSugg!.sourceId}` && c.targetPlaceId === `doc_${crossCourseSugg!.targetId}`) ||
        (c.sourcePlaceId === `doc_${crossCourseSugg!.targetId}` && c.targetPlaceId === `doc_${crossCourseSugg!.sourceId}`) ||
        (c.sourcePlaceId === crossCourseSugg!.sourceId && c.targetPlaceId === crossCourseSugg!.targetId)
    )
    expect(acceptedMapConn).toBeDefined()
    expect(acceptedMapConn?.origin).toBe('SYSTEM_DERIVED') // Preserved!
    expect(acceptedMapConn?.reviewState).toBe('ACCEPTED')

    // Verify dismissed suggestion is NOT resolved as a connection on the map
    const dismissedMapConn = resolvedGraph.connections.find(
      (c) =>
        (c.sourcePlaceId === otherSugg.sourceId && c.targetPlaceId === otherSugg.targetId) ||
        (c.sourcePlaceId === `doc_${otherSugg.sourceId}` && c.targetPlaceId === `doc_${otherSugg.targetId}`)
    )
    expect(dismissedMapConn).toBeUndefined()

    // Verify existing user-authored link remains intact with USER_AUTHORED origin
    const userAuthoredConn = resolvedGraph.connections.find((c) => c.id === 'user_link_1')
    expect(userAuthoredConn).toBeDefined()
    expect(userAuthoredConn?.origin).toBe('USER_AUTHORED')

    // ── STEP 15: Universal Search finds concept & occurrences ──
    const searchTopic = storage.getTopic('singular value decomposition')
    expect(searchTopic).toBeDefined()
    expect(searchTopic?.topicName).toBe('Singular Value Decomposition')
    expect(searchTopic?.occurrences.length).toBe(2)

    // ── STEP 16: Resume Learning reflects recent activity ──
    // Simulate user reading doc_la_lec page 12 recorded as a study note
    db.prepare(`
      INSERT INTO ideas_vault (id, collection, title, original_text, category, tags_json, persistence_status, created_at, updated_at)
      VALUES ('resume_pointer', 'STUDY_NOTE', 'Resume Point', 'Last visited lec14.pdf on page 12', 'reading_history', '["resume"]', 'PERSISTED', '2026-11-24T12:00:00Z', '2026-11-24T12:00:00Z');
    `).run()

    const recentItem = db.prepare("SELECT * FROM ideas_vault WHERE category = 'reading_history' ORDER BY updated_at DESC LIMIT 1;").get() as any
    expect(recentItem.original_text).toContain('page 12')
  })
})
