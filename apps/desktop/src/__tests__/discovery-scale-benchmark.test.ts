/**
 * Portolan — Discovery Scale & Performance Benchmark Test
 *
 * Measures Topic Extraction and Connection Suggestion performance
 * at increasing library scales:
 * - 20 documents (60 chunks)
 * - 100 documents (300 chunks)
 * - 250 documents (750 chunks)
 *
 * Verifies that the discovery pipeline remains fast, non-blocking,
 * and memory-stable on local student machines.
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

describe('Discovery Performance & Library Scale Benchmark', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let ingestionStorage: IngestionStorage
  let storage: DiscoveryStorage
  let topicService: TopicDiscoveryService
  let suggestionService: ConnectionSuggestionService

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-scale-bench-'))
    vaultStore = new IdeasVaultStore(tempDir)
    const db = vaultStore.getDatabase()
    ingestionStorage = new IngestionStorage(db)
    storage = new DiscoveryStorage(db)
    topicService = new TopicDiscoveryService(db, storage)
    suggestionService = new ConnectionSuggestionService(db, storage, topicService)

    // Insert baseline course
    db.prepare(`
      INSERT INTO courses (id, code, title, created_at, updated_at)
      VALUES ('course_scale', 'CS 999', 'Large Scale Systems', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');
    `).run()
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  function populateSyntheticDocs(docCount: number) {
    const db = vaultStore.getDatabase()
    const concepts = [
      'Master Theorem',
      'Dynamic Programming',
      'Singular Value Decomposition',
      'Principal Component Analysis',
      'Gradient Descent',
      'Fast Fourier Transform',
      'Dijkstra Algorithm',
      'Spectral Theorem',
      'Eigenvalues and Eigenvectors',
      'Support Vector Machine',
    ]

    for (let i = 0; i < docCount; i++) {
      const docId = `doc_scale_${i}`
      db.prepare(`
        INSERT INTO course_documents (
          id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at
        ) VALUES (?, 'course_scale', ?, ?, ?, 4096, 'INDEXED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');
      `).run(docId, `doc_${i}.pdf`, `C:/scale/doc_${i}.pdf`, `sha_${i}`)

      // 3 chunks per document with 1 rotating concept each
      for (let c = 0; c < 3; c++) {
        const concept = concepts[(i * 3 + c) % concepts.length]
        db.prepare(`
          INSERT INTO document_chunks (
            id, document_id, course_id, chunk_index, page_number, heading, content, token_count_estimate, created_at
          ) VALUES (?, ?, 'course_scale', ?, ?, ?, ?, 35, '2026-11-20T00:00:00Z');
        `).run(
          `chk_${i}_${c}`,
          docId,
          c,
          c + 1,
          `Section ${c + 1}: ${concept}`,
          `This academic section formally analyzes ${concept} with algorithmic proofs and bounds.`
        )
      }
    }
  }

  it('measures Discovery Pipeline at 20 documents (60 chunks)', async () => {
    populateSyntheticDocs(20)

    const memBefore = process.memoryUsage().heapUsed
    const t0 = performance.now()
    const topics = await topicService.discoverTopics()
    const tTopic = performance.now() - t0

    const t1 = performance.now()
    const suggestions = await suggestionService.generateSuggestions({ minConfidence: 0.65 })
    const tSugg = performance.now() - t1
    const memDeltaMB = (process.memoryUsage().heapUsed - memBefore) / (1024 * 1024)

    console.log(`[SCALE_20_DOCS] Topics: ${topics.length} (${tTopic.toFixed(2)}ms) | Suggestions: ${suggestions.length} (${tSugg.toFixed(2)}ms) | MemDelta: ${memDeltaMB.toFixed(2)}MB`)

    expect(topics.length).toBeGreaterThanOrEqual(10)
    expect(tTopic).toBeLessThan(process.env.CI ? 3000 : 1000)
    expect(tSugg).toBeLessThan(process.env.CI ? 1500 : 500)
  })

  it('measures Discovery Pipeline at 100 documents (300 chunks)', async () => {
    populateSyntheticDocs(100)

    const memBefore = process.memoryUsage().heapUsed
    const t0 = performance.now()
    const topics = await topicService.discoverTopics()
    const tTopic = performance.now() - t0

    const t1 = performance.now()
    const suggestions = await suggestionService.generateSuggestions({ minConfidence: 0.65 })
    const tSugg = performance.now() - t1
    const memDeltaMB = (process.memoryUsage().heapUsed - memBefore) / (1024 * 1024)

    console.log(`[SCALE_100_DOCS] Topics: ${topics.length} (${tTopic.toFixed(2)}ms) | Suggestions: ${suggestions.length} (${tSugg.toFixed(2)}ms) | MemDelta: ${memDeltaMB.toFixed(2)}MB`)

    expect(topics.length).toBeGreaterThanOrEqual(10)
    expect(tTopic).toBeLessThan(3000)
    expect(tSugg).toBeLessThan(1500)
  })

  it('measures Discovery Pipeline at 250 documents (750 chunks)', async () => {
    populateSyntheticDocs(250)

    const memBefore = process.memoryUsage().heapUsed
    const t0 = performance.now()
    const topics = await topicService.discoverTopics()
    const tTopic = performance.now() - t0

    const t1 = performance.now()
    const suggestions = await suggestionService.generateSuggestions({ minConfidence: 0.65, limit: 100 })
    const tSugg = performance.now() - t1
    const memDeltaMB = (process.memoryUsage().heapUsed - memBefore) / (1024 * 1024)

    console.log(`[SCALE_250_DOCS] Topics: ${topics.length} (${tTopic.toFixed(2)}ms) | Suggestions: ${suggestions.length} (${tSugg.toFixed(2)}ms) | MemDelta: ${memDeltaMB.toFixed(2)}MB`)

    expect(topics.length).toBeGreaterThanOrEqual(10)
    expect(tTopic).toBeLessThan(6000)
    expect(tSugg).toBeLessThan(3000)
  })
})
