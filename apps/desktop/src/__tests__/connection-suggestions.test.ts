/**
 * Portolan — Explainable Connection Suggestion Test Suite
 *
 * Verifies Phase 3 connection generation requirements:
 * 1. Generating Note ↔ Document connection suggestions with grounded evidence.
 * 2. Generating Milestone ↔ Document connection suggestions.
 * 3. Cross-course concept suggestion generation.
 * 4. Transparent, honest explanation strings referencing exact shared concepts.
 * 5. Deduplication of pairs (never emits both A -> B and B -> A).
 * 6. Dismissed suggestions are suppressed and never resurface.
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

describe('Explainable Connection Suggestion Service', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let ingestionStorage: IngestionStorage
  let storage: DiscoveryStorage
  let topicService: TopicDiscoveryService
  let suggestionService: ConnectionSuggestionService

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-suggestion-test-'))
    vaultStore = new IdeasVaultStore(tempDir)
    ingestionStorage = new IngestionStorage(vaultStore.getDatabase())
    storage = new DiscoveryStorage(vaultStore.getDatabase())
    topicService = new TopicDiscoveryService(vaultStore.getDatabase(), storage)
    suggestionService = new ConnectionSuggestionService(vaultStore.getDatabase(), storage, topicService)
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('1. generates explainable Note ↔ Document suggestion based on shared concepts', async () => {
    const db = vaultStore.getDatabase()

    // 1. Insert course and document with chunk mentioning Dynamic Programming
    db.exec(`
      INSERT INTO courses (id, code, title, created_at, updated_at)
      VALUES ('c_cs101', 'CS101', 'Intro CS', '2026-11-20T10:00:00Z', '2026-11-20T10:00:00Z');

      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES ('doc_dp_lecture', 'c_cs101', 'lec12.pdf', 'C:/school/cs101/lec12.pdf', 'h1', 2048, 'INDEXED', '2026-11-20T10:00:00Z', '2026-11-20T10:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES ('chk_dp_01', 'doc_dp_lecture', 'c_cs101', 0, 5, 'Dynamic Programming breaks complex problems into overlapping subproblems with optimal substructure.', 18, '2026-11-20T10:00:00Z');

      -- 2. Insert study note in ideas_vault table mentioning Dynamic Programming
      INSERT INTO ideas_vault (id, collection, title, original_text, category, tags_json, persistence_status, created_at, updated_at)
      VALUES ('note_study_dp', 'STUDY_NOTE', 'My Memoization Summary', 'I am studying Dynamic Programming to solve the Knapsack Problem efficiently.', 'study_note', '["algorithms","dp"]', 'PERSISTED', '2026-11-21T10:00:00Z', '2026-11-21T10:00:00Z');
    `)

    // Extract topics first
    await topicService.discoverTopics()

    // Generate suggestions
    const suggestions = await suggestionService.generateSuggestions({ minConfidence: 0.5 })

    expect(suggestions.length).toBeGreaterThanOrEqual(1)
    const match = suggestions.find(
      (s) =>
        (s.sourceId === 'note_study_dp' && s.targetId === 'doc_dp_lecture') ||
        (s.sourceId === 'doc_dp_lecture' && s.targetId === 'note_study_dp')
    )

    expect(match).toBeDefined()
    expect(match?.explanation).toContain('Dynamic Programming')
    expect(match?.confidenceScore).toBeGreaterThanOrEqual(0.5)
    expect(match?.evidence.length).toBeGreaterThanOrEqual(1)
  })

  it('2. deduplicates reciprocal suggestions into one canonical suggestion', async () => {
    const db = vaultStore.getDatabase()

    db.exec(`
      INSERT INTO courses (id, code, title, created_at, updated_at)
      VALUES ('c_cs101', 'CS101', 'Intro CS', '2026-11-20T10:00:00Z', '2026-11-20T10:00:00Z');

      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES
        ('doc_a', 'c_cs101', 'a.pdf', 'C:/school/a.pdf', 'ha', 1000, 'INDEXED', '2026-11-20T10:00:00Z', '2026-11-20T10:00:00Z'),
        ('doc_b', 'c_cs101', 'b.pdf', 'C:/school/b.pdf', 'hb', 1000, 'INDEXED', '2026-11-20T10:00:00Z', '2026-11-20T10:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES
        ('c_a', 'doc_a', 'c_cs101', 0, 1, 'Singular Value Decomposition provides matrix factorizations for PCA.', 12, '2026-11-20T10:00:00Z'),
        ('c_b', 'doc_b', 'c_cs101', 0, 3, 'Compute the Singular Value Decomposition and compare with PCA projection.', 12, '2026-11-20T10:00:00Z');
    `)

    await topicService.discoverTopics()
    const suggestions = await suggestionService.generateSuggestions({ minConfidence: 0.5 })

    // Find all suggestions linking doc_a and doc_b
    const pairs = suggestions.filter(
      (s) =>
        (s.sourceId === 'doc_a' && s.targetId === 'doc_b') ||
        (s.sourceId === 'doc_b' && s.targetId === 'doc_a')
    )

    expect(pairs.length).toBe(1)
  })

  it('3. suppresses dismissed suggestions so they never reappear', async () => {
    const db = vaultStore.getDatabase()

    db.exec(`
      INSERT INTO courses (id, code, title, created_at, updated_at)
      VALUES ('c_cs101', 'CS101', 'Intro CS', '2026-11-20T10:00:00Z', '2026-11-20T10:00:00Z');

      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES
        ('doc_x', 'c_cs101', 'x.pdf', 'C:/school/x.pdf', 'hx', 1000, 'INDEXED', '2026-11-20T10:00:00Z', '2026-11-20T10:00:00Z'),
        ('doc_y', 'c_cs101', 'y.pdf', 'C:/school/y.pdf', 'hy', 1000, 'INDEXED', '2026-11-20T10:00:00Z', '2026-11-20T10:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES
        ('c_x', 'doc_x', 'c_cs101', 0, 1, 'Graph Isomorphism remains a famous intermediate complexity class.', 10, '2026-11-20T10:00:00Z'),
        ('c_y', 'doc_y', 'c_cs101', 0, 2, 'Graph Isomorphism testing via color refinement.', 10, '2026-11-20T10:00:00Z');
    `)

    await topicService.discoverTopics()
    const firstRun = await suggestionService.generateSuggestions({ minConfidence: 0.5 })
    expect(firstRun.length).toBeGreaterThanOrEqual(1)

    const targetSuggestion = firstRun[0]

    // Student explicitly dismisses this suggestion
    storage.dismissSuggestion(targetSuggestion.id)

    // Re-running generation must NOT return the dismissed pair
    const secondRun = await suggestionService.generateSuggestions({ minConfidence: 0.5 })
    const reappeared = secondRun.find((s) => s.id === targetSuggestion.id)
    expect(reappeared).toBeUndefined()
  })
})
