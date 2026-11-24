/**
 * Portolan — Academic Topic Discovery Test Suite
 *
 * Verifies Phase 2 deterministic extraction requirements:
 * 1. Extraction of technical acronyms (DAG, SVD, PCA, REST).
 * 2. Extraction of multi-word academic concepts (Master Theorem, Dynamic Programming).
 * 3. Extraction of theorems and algorithms (Central Limit Theorem, Dijkstra's Algorithm).
 * 4. Academic stopword pruning (Chapter, Homework, Lecture, Piazza, Introduction).
 * 5. Occurrence provenance tracking (document, page, excerpt, note).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IdeasVaultStore } from '../assistant/ideasVault.js'
import { IngestionStorage } from '../ingestion/ingestionStorage.js'
import { DiscoveryStorage } from '../discovery/discoveryStorage.js'
import { TopicDiscoveryService } from '../discovery/topicDiscoveryService.js'

describe('Deterministic Academic Topic Discovery Service', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let ingestionStorage: IngestionStorage
  let storage: DiscoveryStorage
  let service: TopicDiscoveryService

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-discovery-test-'))
    vaultStore = new IdeasVaultStore(tempDir)
    ingestionStorage = new IngestionStorage(vaultStore.getDatabase())
    storage = new DiscoveryStorage(vaultStore.getDatabase())
    service = new TopicDiscoveryService(vaultStore.getDatabase(), storage)
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('1. extracts technical acronyms accurately', () => {
    const text = 'In this module we explore DAG topologies, SVD factorization, and PCA dimension reduction.'
    const terms = service.extractCandidateTerms(text)

    const acronyms = terms.filter((t) => t.category === 'ACRONYM').map((t) => t.name)
    expect(acronyms).toContain('DAG')
    expect(acronyms).toContain('SVD')
    expect(acronyms).toContain('PCA')
  })

  it('2. extracts capitalized multi-word academic concepts', () => {
    const text = 'We will analyze Dynamic Programming approaches and recurrences solved by the Master Theorem.'
    const terms = service.extractCandidateTerms(text)

    const names = terms.map((t) => t.name)
    expect(names.some((n) => n.includes('Dynamic Programming'))).toBe(true)
    expect(names.some((n) => n.includes('Master Theorem'))).toBe(true)
  })

  it('3. extracts theorem and algorithm named patterns', () => {
    const text = "According to the Central Limit Theorem, the normalized sum approaches Gaussian. Dijkstra's Algorithm finds single-source shortest paths."
    const terms = service.extractCandidateTerms(text)

    const theorems = terms.filter((t) => t.category === 'THEOREM' || t.category === 'METHOD').map((t) => t.name)
    expect(theorems.some((th) => th.includes('Central Limit Theorem'))).toBe(true)
    expect(theorems.some((th) => th.includes("Dijkstra's Algorithm") || th.includes('Dijkstras Algorithm'))).toBe(true)
  })

  it('4. strictly prunes academic boilerplate and administrative stopwords', () => {
    const text = 'Chapter 4: Homework Assignment and Syllabus Overview for Tuesday Office Hours on Piazza.'
    const terms = service.extractCandidateTerms(text)

    const names = terms.map((t) => t.name.toLowerCase())
    for (const stopWord of ['chapter', 'homework', 'assignment', 'syllabus', 'overview', 'piazza']) {
      expect(names).not.toContain(stopWord)
    }
  })

  it('5. tracks occurrence provenance with page numbers and grounded excerpts', async () => {
    const db = vaultStore.getDatabase()

    // Setup mock course & document chunks
    db.exec(`
      INSERT INTO courses (id, code, title, created_at, updated_at)
      VALUES ('course_cs170', 'CS170', 'Algorithms', '2026-11-20T10:00:00Z', '2026-11-20T10:00:00Z');

      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES ('doc_algo_01', 'course_cs170', 'lec01.pdf', 'C:/school/cs170/lec01.pdf', 'hash123', 1024, 'INDEXED', '2026-11-20T10:00:00Z', '2026-11-20T10:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES (
        'chunk_01',
        'doc_algo_01',
        'course_cs170',
        0,
        14,
        'The Master Theorem provides an asymptotic bound for divide-and-conquer recurrences.',
        15,
        '2026-11-20T10:00:00Z'
      );
    `)

    const discovered = await service.discoverTopics()
    expect(discovered.length).toBeGreaterThan(0)

    const masterTheoremTopic = discovered.find((t) => t.topicName.toLowerCase().includes('master theorem'))
    expect(masterTheoremTopic).toBeDefined()
    expect(masterTheoremTopic?.occurrences.length).toBeGreaterThanOrEqual(1)

    const occ = masterTheoremTopic!.occurrences[0]
    expect(occ.sourceId).toBe('doc_algo_01')
    expect(occ.sourceKind).toBe('DOCUMENT')
    expect(occ.pageNumber).toBe(14)
    expect(occ.excerpt).toContain('Master Theorem')
    expect(occ.courseId).toBe('course_cs170')
  })
})
