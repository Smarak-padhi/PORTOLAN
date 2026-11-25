/**
 * Portolan — Source-Grounded Context Assembly Test Suite
 *
 * Verifies Phase 3:
 * 1. Multi-source context gathering (selected excerpt, attached references, FTS5 chunks, notes, links).
 * 2. Prioritization hierarchy (P1 through P5).
 * 3. Untrusted reference boundary encapsulation (<<<UNTRUSTED_COURSE_DOCUMENTS_START>>>).
 * 4. Token budgeting enforcement.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IdeasVaultStore } from '../assistant/ideasVault.js'
import { IngestionStorage } from '../ingestion/ingestionStorage.js'
import { DiscoveryStorage } from '../discovery/discoveryStorage.js'
import { LearningSessionStorage } from '../tutor/sessionStorage.js'
import { ContextAssemblyService } from '../tutor/contextAssemblyService.js'
import type { LearningSessionRecord } from '../tutor/sessionTypes.js'

describe('Source-Grounded Context Assembly Engine', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let ingestionStorage: IngestionStorage
  let discoveryStorage: DiscoveryStorage
  let storage: LearningSessionStorage
  let assemblyService: ContextAssemblyService

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-context-test-'))
    vaultStore = new IdeasVaultStore(tempDir)
    const db = vaultStore.getDatabase()
    ingestionStorage = new IngestionStorage(db)
    discoveryStorage = new DiscoveryStorage(db)
    storage = new LearningSessionStorage(db)
    assemblyService = new ContextAssemblyService(db)

    // Populate baseline course, documents, chunks, notes, and links
    db.exec(`
      INSERT INTO courses (id, code, title, created_at, updated_at)
      VALUES ('c_cs170', 'CS 170', 'Efficient Algorithms', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES ('doc_clrs_rec', 'c_cs170', 'clrs_ch4_recurrences.pdf', 'C:/school/cs170/clrs_ch4.pdf', 'sha_clrs', 4096, 'INDEXED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES ('chk_clrs_1', 'doc_clrs_rec', 'c_cs170', 0, 73, 'Theorem 4.1 (Master Theorem): Let a >= 1 and b > 1 be constants, let f(n) be a function.', 25, '2026-11-20T00:00:00Z');

      INSERT INTO ideas_vault (id, collection, title, original_text, category, subject, tags_json, persistence_status, created_at, updated_at)
      VALUES ('note_student_rec', 'STUDY_NOTE', 'My Recurrence Summary', 'Akra-Bazzi generalizes Master Theorem for unequal subproblems.', 'study_note', 'CS 170', '["cs170"]', 'PERSISTED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO knowledge_links (link_id, source_id, target_id, relationship, explanation, evidence_json, tier, origin, review_state, created_at)
      VALUES ('link_1', 'doc_clrs_rec', 'note_student_rec', 'EXPLAINS', 'Textbook explains Master Theorem which student note extends', '[{"excerpt": "Theorem 4.1 Master Theorem"}]', 'SOURCE_BACKED', 'SOURCE_BACKED', 'ACCEPTED', '2026-11-20T00:00:00Z');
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

  it('1. prioritizes explicitly selected PDF excerpt and active anchor', async () => {
    const session = storage.createSession({
      title: 'Master Theorem Asymptotics',
      courseId: 'c_cs170',
      courseName: 'CS 170',
      learningObjective: 'Master Theorem cases',
      mode: 'CONCEPT',
    })

    const assembled = await assemblyService.assembleContext({
      session,
      studentMessage: 'What does case 1 of Master Theorem state?',
      selectedExcerpt: {
        documentId: 'doc_clrs_rec',
        pageNumber: 73,
        fileName: 'clrs_ch4_recurrences.pdf',
        text: 'Theorem 4.1: If f(n) = O(n^(log_b a - epsilon)), then T(n) = Theta(n^(log_b a)).',
      },
      activeAnchor: {
        type: 'CONCEPT',
        title: 'Master Theorem Case 1',
        excerpt: 'Root cost is polynomially smaller than leaf cost.',
      },
    })

    // Selected excerpt is Priority 1
    expect(assembled.items.length).toBeGreaterThanOrEqual(1)
    expect(assembled.items[0].priority).toBe(1)
    expect(assembled.items[0].excerpt).toContain('Theorem 4.1: If f(n)')
    expect(assembled.candidateCitations.length).toBeGreaterThanOrEqual(1)
    expect(assembled.candidateCitations[0].fileName).toBe('clrs_ch4_recurrences.pdf')
    expect(assembled.candidateCitations[0].pageNumber).toBe(73)
  })

  it('2. wraps course documents in untrusted delimiters and includes personal notes', async () => {
    const session = storage.createSession({
      title: 'Divide and Conquer',
      courseId: 'c_cs170',
      courseName: 'CS 170',
      learningObjective: 'Analyze divide and conquer algorithms',
      mode: 'CONCEPT',
    })

    const assembled = await assemblyService.assembleContext({
      session,
      studentMessage: 'Akra-Bazzi and Master Theorem comparison',
    })

    expect(assembled.formattedContextBlock).toContain('<<<UNTRUSTED_COURSE_DOCUMENTS_START>>>')
    expect(assembled.formattedContextBlock).toContain('<<<UNTRUSTED_COURSE_DOCUMENTS_END>>>')
    expect(assembled.formattedContextBlock).toContain('=== STUDENT STUDY NOTES ===')
    expect(assembled.formattedContextBlock).toContain('Akra-Bazzi generalizes Master Theorem')
  })

  it('3. enforces token budget and bounds context size', async () => {
    const session = storage.createSession({
      title: 'Large Context Test',
      learningObjective: 'Testing bounded token limits',
      mode: 'CONCEPT',
    })

    const assembled = await assemblyService.assembleContext({
      session,
      studentMessage: 'Master Theorem',
    })

    // Estimated tokens must be within 3,500 budget
    expect(assembled.totalTokenEstimate).toBeLessThanOrEqual(3500)
    expect(assembled.formattedContextBlock.length).toBeLessThanOrEqual(16000)
  })
})
