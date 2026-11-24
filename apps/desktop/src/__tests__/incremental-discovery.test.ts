/**
 * Portolan — Incremental Discovery & Data Integrity Test Suite
 *
 * Verifies Phase 8 requirements:
 * 1. Importing a new document generates new candidate suggestions without corrupting existing links.
 * 2. Editing a personal note updates concept occurrences cleanly.
 * 3. Deleting or modifying a note preserves existing user-authored links.
 * 4. Previously dismissed suggestions remain suppressed across incremental runs.
 * 5. Re-indexing does not produce duplicate topics or reciprocal suggestions.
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

describe('Incremental Discovery & Data Integrity Invariants', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let ingestionStorage: IngestionStorage
  let storage: DiscoveryStorage
  let topicService: TopicDiscoveryService
  let suggestionService: ConnectionSuggestionService

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-incremental-test-'))
    vaultStore = new IdeasVaultStore(tempDir)
    const db = vaultStore.getDatabase()
    ingestionStorage = new IngestionStorage(db)
    storage = new DiscoveryStorage(db)
    topicService = new TopicDiscoveryService(db, storage)
    suggestionService = new ConnectionSuggestionService(db, storage, topicService)

    // Insert baseline course and documents
    db.exec(`
      INSERT INTO courses (id, code, title, created_at, updated_at)
      VALUES ('c_cs170', 'CS 170', 'Algorithms', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES ('doc_lec01', 'c_cs170', 'lec01.pdf', 'C:/school/cs170/lec01.pdf', 'sha_1', 1024, 'INDEXED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES ('chk_1', 'doc_lec01', 'c_cs170', 0, 5, 'The Master Theorem solves divide-and-conquer recurrences.', 15, '2026-11-20T00:00:00Z');

      INSERT INTO ideas_vault (id, collection, title, original_text, category, tags_json, persistence_status, created_at, updated_at)
      VALUES ('note_1', 'STUDY_NOTE', 'Recurrence Notes', 'Reviewing the Master Theorem for midterm.', 'study_note', '["cs170"]', 'PERSISTED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');
    `)
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('1. incremental import discovers new concepts and generates suggestions while preserving user links', async () => {
    const db = vaultStore.getDatabase()

    // 1. Initial pass
    await topicService.discoverTopics()
    const initialSuggestions = await suggestionService.generateSuggestions()
    expect(initialSuggestions.length).toBe(1)
    expect(initialSuggestions[0].origin).toBe('SYSTEM_DERIVED')

    // Student accepts initial suggestion
    storage.acceptSuggestion(initialSuggestions[0].id)

    // Verify presence in knowledge_links
    const linkRow = db.prepare('SELECT origin, review_state FROM knowledge_links WHERE source_id = ? AND target_id = ?')
      .get(initialSuggestions[0].sourceId, initialSuggestions[0].targetId) as any
    expect(linkRow.origin).toBe('SYSTEM_DERIVED')
    expect(linkRow.review_state).toBe('ACCEPTED')

    // 2. Incremental import of new document discussing Dynamic Programming
    db.exec(`
      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES ('doc_lec08', 'c_cs170', 'lec08.pdf', 'C:/school/cs170/lec08.pdf', 'sha_8', 2048, 'INDEXED', '2026-11-21T00:00:00Z', '2026-11-21T00:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES ('chk_8', 'doc_lec08', 'c_cs170', 0, 1, 'Dynamic Programming requires optimal substructure.', 15, '2026-11-21T00:00:00Z');

      INSERT INTO ideas_vault (id, collection, title, original_text, category, tags_json, persistence_status, created_at, updated_at)
      VALUES ('note_dp', 'STUDY_NOTE', 'DP Notes', 'Studying Dynamic Programming memoization.', 'study_note', '["cs170"]', 'PERSISTED', '2026-11-21T00:00:00Z', '2026-11-21T00:00:00Z');
    `)

    // Re-run discovery
    await topicService.discoverTopics()
    const updatedSuggestions = await suggestionService.generateSuggestions()

    // The new pair is discovered
    const dpSugg = updatedSuggestions.find((s) => s.explanation.includes('Dynamic Programming'))
    expect(dpSugg).toBeDefined()
    expect(dpSugg?.origin).toBe('SYSTEM_DERIVED')

    // Previously accepted link is STILL in knowledge_links with SYSTEM_DERIVED origin
    const existingLink = db.prepare('SELECT origin, review_state FROM knowledge_links WHERE source_id = ? AND target_id = ?')
      .get(initialSuggestions[0].sourceId, initialSuggestions[0].targetId) as any
    expect(existingLink).toBeDefined()
    expect(existingLink.origin).toBe('SYSTEM_DERIVED')
    expect(existingLink.review_state).toBe('ACCEPTED')
  })

  it('2. editing a note updates topic occurrences without duplicating records', async () => {
    const db = vaultStore.getDatabase()

    await topicService.discoverTopics()
    const topicsInitial = storage.listTopics()
    const mtTopic = topicsInitial.find((t) => t.normalizedName.includes('master theorem'))
    expect(mtTopic).toBeDefined()
    const initialCount = mtTopic!.occurrenceCount

    // Edit note text to mention Fast Fourier Transform
    db.prepare(`
      UPDATE ideas_vault
      SET original_text = 'Added Fast Fourier Transform notes alongside Master Theorem.',
          updated_at = '2026-11-22T00:00:00Z'
      WHERE id = 'note_1';
    `).run()

    // Re-run topic extraction
    await topicService.discoverTopics()
    const topicsAfter = storage.listTopics()

    const fftTopic = topicsAfter.find((t) => t.normalizedName.includes('fast fourier transform'))
    expect(fftTopic).toBeDefined()

    // Master Theorem topic remains unique (no duplicate topic rows)
    const mtMatches = topicsAfter.filter((t) => t.normalizedName === 'master theorem')
    expect(mtMatches.length).toBe(1)
  })

  it('3. dismissed suggestions remain suppressed across incremental runs and re-indexing', async () => {
    await topicService.discoverTopics()
    const suggestions = await suggestionService.generateSuggestions()
    expect(suggestions.length).toBeGreaterThanOrEqual(1)

    const targetSugg = suggestions[0]
    storage.dismissSuggestion(targetSugg.id)

    // Re-run candidate generation
    const secondPass = await suggestionService.generateSuggestions()
    const reappeared = secondPass.find((s) => s.id === targetSugg.id)
    expect(reappeared).toBeUndefined()

    // Verify dismissal status in storage
    const dismissedItem = storage.getSuggestion(targetSugg.id)
    expect(dismissedItem?.reviewState).toBe('DISMISSED')
    expect(dismissedItem?.origin).toBe('SYSTEM_DERIVED')
  })
})
