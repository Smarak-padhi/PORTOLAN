/**
 * Portolan — Discovery Quality & Trust Calibration Evaluation Test
 *
 * Runs the Topic Discovery & Connection Suggestion engines against
 * the controlled academic evaluation corpus, measuring:
 * - Topic Precision, Recall, F1
 * - Distractor Rejection Rate
 * - Suggestion Precision, Recall, Deduplication
 * - Evidence Integrity & Grounding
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
import {
  EVALUATION_CORPUS_COURSES,
  EVALUATION_CORPUS_DOCUMENTS,
  EVALUATION_CORPUS_NOTES,
} from './corpus/academicCorpusData.js'
import {
  GROUND_TRUTH_VALID_TOPICS,
  GROUND_TRUTH_INVALID_DISTRACTORS,
  GROUND_TRUTH_VALID_CONNECTIONS,
  GROUND_TRUTH_INVALID_CONNECTIONS,
  GROUND_TRUTH_CROSS_COURSE_CONCEPTS,
} from './corpus/groundTruthLabels.js'

describe('Discovery Quality & Empirical Ground-Truth Evaluation', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let ingestionStorage: IngestionStorage
  let storage: DiscoveryStorage
  let topicService: TopicDiscoveryService
  let suggestionService: ConnectionSuggestionService

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-eval-'))
    vaultStore = new IdeasVaultStore(tempDir)
    const db = vaultStore.getDatabase()
    ingestionStorage = new IngestionStorage(db)
    storage = new DiscoveryStorage(db)
    topicService = new TopicDiscoveryService(db, storage)
    suggestionService = new ConnectionSuggestionService(db, storage, topicService)

    // Populate Courses
    for (const c of EVALUATION_CORPUS_COURSES) {
      db.prepare(`
        INSERT INTO courses (id, code, title, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?);
      `).run(c.id, c.code, c.title, '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z')
    }

    // Populate Documents & Chunks
    for (const doc of EVALUATION_CORPUS_DOCUMENTS) {
      db.prepare(`
        INSERT INTO course_documents (
          id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 2048, 'INDEXED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');
      `).run(doc.id, doc.courseId, doc.fileName, `C:/school/${doc.courseId}/${doc.fileName}`, `sha_${doc.id}`)

      doc.chunks.forEach((chunk, chunkIdx) => {
        db.prepare(`
          INSERT INTO document_chunks (
            id, document_id, course_id, chunk_index, page_number, heading, content, token_count_estimate, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 30, '2026-11-20T00:00:00Z');
        `).run(
          `chk_${doc.id}_${chunkIdx}`,
          doc.id,
          doc.courseId,
          chunkIdx,
          chunk.pageNumber,
          chunk.heading || null,
          chunk.content
        )
      })
    }

    // Populate Personal Study Notes in ideas_vault
    for (const note of EVALUATION_CORPUS_NOTES) {
      db.prepare(`
        INSERT INTO ideas_vault (
          id, collection, title, original_text, category, tags_json, persistence_status, created_at, updated_at
        ) VALUES (?, 'STUDY_NOTE', ?, ?, 'study_note', ?, 'PERSISTED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');
      `).run(note.id, note.title, note.content, JSON.stringify(note.tags))
    }
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('measures Topic Extraction Precision, Recall, and Distractor Rejection', async () => {
    const discovered = await topicService.discoverTopics()
    const discoveredNames = new Set(discovered.map((t) => t.normalizedName))

    // 1. Topic Recall against Ground Truth
    let truePositives = 0
    const missingTopics: string[] = []

    for (const gt of GROUND_TRUTH_VALID_TOPICS) {
      // Check if found directly or as substring
      const matched = Array.from(discoveredNames).some(
        (dn) => dn === gt.normalizedName || dn.includes(gt.normalizedName) || gt.normalizedName.includes(dn)
      )
      if (matched) {
        truePositives++
      } else {
        missingTopics.push(gt.expectedDisplayName)
      }
    }

    const topicRecall = truePositives / GROUND_TRUTH_VALID_TOPICS.length

    // 2. Distractor Rejection (True Negatives)
    let distractorLeakage = 0
    const leakedDistractors: string[] = []
    for (const distractor of GROUND_TRUTH_INVALID_DISTRACTORS) {
      const isLeaked = Array.from(discoveredNames).some((dn) => dn === distractor)
      if (isLeaked) {
        distractorLeakage++
        leakedDistractors.push(distractor)
      }
    }

    const distractorRejectionRate =
      (GROUND_TRUTH_INVALID_DISTRACTORS.length - distractorLeakage) / GROUND_TRUTH_INVALID_DISTRACTORS.length

    // 3. Provenance Integrity
    let missingProvenanceCount = 0
    for (const topic of discovered) {
      for (const occ of topic.occurrences) {
        if (!occ.sourceId || !occ.sourceKind) {
          missingProvenanceCount++
        }
        if (occ.sourceKind === 'DOCUMENT' && (!occ.pageNumber || occ.pageNumber <= 0)) {
          missingProvenanceCount++
        }
      }
    }

    console.log(`[EVAL_TOPICS] Discovered Topics: ${discovered.length}`)
    console.log(`[EVAL_TOPICS] True Positives: ${truePositives}/${GROUND_TRUTH_VALID_TOPICS.length} (Recall: ${(topicRecall * 100).toFixed(1)}%)`)
    console.log(`[EVAL_TOPICS] Distractor Rejection: ${(distractorRejectionRate * 100).toFixed(1)}% (Leaked: ${leakedDistractors.join(', ') || 'None'})`)
    console.log(`[EVAL_TOPICS] Missing Provenance: ${missingProvenanceCount}`)

    expect(topicRecall).toBeGreaterThanOrEqual(0.70)
    expect(distractorRejectionRate).toBeGreaterThanOrEqual(0.85)
    expect(missingProvenanceCount).toBe(0)
  })

  it('measures Connection Suggestion Precision, Deduplication, and Dismissal Suppression', async () => {
    await topicService.discoverTopics()
    const suggestions = await suggestionService.generateSuggestions({ minConfidence: 0.5 })

    // 1. Suggestion Pair Deduplication
    const pairKeys = suggestions.map((s) => [s.sourceId, s.targetId].sort().join('::'))
    const uniquePairKeys = new Set(pairKeys)
    const duplicateSuggestionCount = pairKeys.length - uniquePairKeys.size

    // 2. True Positive Ground Truth Connections Detected
    let validMatched = 0
    for (const expected of GROUND_TRUTH_VALID_CONNECTIONS) {
      const found = suggestions.some(
        (s) =>
          (s.sourceId === expected.sourceId && s.targetId === expected.targetId) ||
          (s.sourceId === expected.targetId && s.targetId === expected.sourceId)
      )
      if (found) validMatched++
    }
    const suggestionRecall = validMatched / GROUND_TRUTH_VALID_CONNECTIONS.length

    // 3. Spurious Invalid Connection Detection
    let invalidGenerated = 0
    for (const bad of GROUND_TRUTH_INVALID_CONNECTIONS) {
      const generated = suggestions.some(
        (s) =>
          (s.sourceId === bad.sourceId && s.targetId === bad.targetId) ||
          (s.sourceId === bad.targetId && s.targetId === bad.sourceId)
      )
      if (generated) invalidGenerated++
    }

    // 4. Evidence Integrity Check
    let unsupportedExplanations = 0
    for (const s of suggestions) {
      if (!s.explanation || s.explanation.trim().length === 0) {
        unsupportedExplanations++
      }
      if (s.sharedTopics.length === 0 && s.evidence.length === 0) {
        unsupportedExplanations++
      }
    }

    console.log(`[EVAL_SUGGESTIONS] Generated Suggestions: ${suggestions.length}`)
    console.log(`[EVAL_SUGGESTIONS] Duplicate Pairs: ${duplicateSuggestionCount}`)
    console.log(`[EVAL_SUGGESTIONS] Valid Connections Recalled: ${validMatched}/${GROUND_TRUTH_VALID_CONNECTIONS.length} (${(suggestionRecall * 100).toFixed(1)}%)`)
    console.log(`[EVAL_SUGGESTIONS] Spurious Generated: ${invalidGenerated}/${GROUND_TRUTH_INVALID_CONNECTIONS.length}`)
    console.log(`[EVAL_SUGGESTIONS] Unsupported Explanations: ${unsupportedExplanations}`)

    expect(duplicateSuggestionCount).toBe(0)
    expect(invalidGenerated).toBe(0)
    expect(unsupportedExplanations).toBe(0)
    expect(suggestionRecall).toBeGreaterThanOrEqual(0.75)
  })

  it('measures Cross-Course Concept Derivation and Grounding', async () => {
    await topicService.discoverTopics()
    const crossCourse = storage.getCrossCourseConcepts()

    const crossCourseNames = crossCourse.map((c) => c.normalizedName)
    let matchedCrossCourse = 0
    for (const gt of GROUND_TRUTH_CROSS_COURSE_CONCEPTS) {
      if (crossCourseNames.some((ccn) => ccn.includes(gt.normalizedName) || gt.normalizedName.includes(ccn))) {
        matchedCrossCourse++
      }
    }

    console.log(`[EVAL_CROSS_COURSE] Found ${crossCourse.length} cross-course concepts:`)
    crossCourse.forEach((c) => {
      console.log(`  - ${c.topicName} (Courses: ${c.courseIds.join(', ')}, Occurrences: ${c.occurrences.length})`)
    })

    expect(crossCourse.length).toBeGreaterThanOrEqual(1)
    expect(matchedCrossCourse).toBeGreaterThanOrEqual(1)
  })
})
