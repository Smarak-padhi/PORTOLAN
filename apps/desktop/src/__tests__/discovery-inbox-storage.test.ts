/**
 * Portolan — Discovery Inbox Storage & Review Lifecycle Test Suite
 *
 * Verifies Phase 1 Origin & Review State separation:
 * 1. Initializing schema tables with origin and review_state columns.
 * 2. Suggestion status lifecycle (PENDING -> ACCEPTED -> promoted to knowledge_links).
 * 3. Provenance preservation: Accepted suggestions retain SYSTEM_DERIVED origin, never falsely claiming USER_AUTHORED.
 * 4. Suggestion dismissal (PENDING -> DISMISSED with timestamp) retains true origin.
 * 5. Cross-course concept aggregation.
 * 6. Non-destructive migration and backfill.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IdeasVaultStore } from '../assistant/ideasVault.js'
import { DiscoveryStorage } from '../discovery/discoveryStorage.js'
import type { CreateSuggestionInput } from '../discovery/types.js'

describe('Discovery Storage & Inbox Review Lifecycle (Origin vs Review State)', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let storage: DiscoveryStorage

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-inbox-test-'))
    vaultStore = new IdeasVaultStore(tempDir)
    storage = new DiscoveryStorage(vaultStore.getDatabase())
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('1. saves and lists pending suggestions with SYSTEM_DERIVED origin and PENDING reviewState', () => {
    const input: CreateSuggestionInput = {
      sourceId: 'place_source_1',
      targetId: 'place_target_1',
      sourceType: 'NOTE',
      targetType: 'DOCUMENT',
      sourceTitle: 'My Algorithm Notes',
      targetTitle: 'Lecture 03 Slides',
      sourceCourseId: 'CS170',
      targetCourseId: 'CS170',
      suggestedRelationship: 'RELATED_TO',
      explanation: 'Shared verified topic Master Theorem found in lecture and notes',
      sharedTopics: ['Master Theorem'],
      confidenceScore: 0.88,
      origin: 'SYSTEM_DERIVED',
      reviewState: 'PENDING',
      evidence: [
        {
          sourceKind: 'DOCUMENT',
          sourceTitle: 'Lecture 03 Slides',
          pageNumber: 12,
          excerpt: 'Master Theorem case 1 applies here.',
        },
      ],
    }

    const saved = storage.saveSuggestion(input)
    expect(saved.id).toBeDefined()
    expect(saved.origin).toBe('SYSTEM_DERIVED')
    expect(saved.reviewState).toBe('PENDING')
    expect(saved.status).toBe('PENDING')

    const pendingList = storage.listSuggestions({ reviewState: 'PENDING' })
    expect(pendingList.length).toBe(1)
    expect(pendingList[0].id).toBe(saved.id)
    expect(pendingList[0].origin).toBe('SYSTEM_DERIVED')
    expect(pendingList[0].explanation).toBe(input.explanation)
  })

  it('2. accepts a suggestion: sets reviewState ACCEPTED while preserving origin SYSTEM_DERIVED in knowledge_links', () => {
    const input: CreateSuggestionInput = {
      sourceId: 'note_calc',
      targetId: 'doc_stewart',
      sourceType: 'NOTE',
      targetType: 'DOCUMENT',
      sourceTitle: 'Calculus Review',
      targetTitle: 'Stewart Calculus Chapter 11',
      suggestedRelationship: 'REFERENCES',
      explanation: 'Note cites Taylor Series expansion from Stewart Calculus',
      sharedTopics: ['Taylor Series'],
      confidenceScore: 0.95,
      origin: 'SYSTEM_DERIVED',
      evidence: [],
    }

    const saved = storage.saveSuggestion(input)
    const accepted = storage.acceptSuggestion(saved.id)

    expect(accepted.success).toBe(true)

    // Check status updated in suggestions
    const updated = storage.getSuggestion(saved.id)
    expect(updated?.reviewState).toBe('ACCEPTED')
    expect(updated?.origin).toBe('SYSTEM_DERIVED')
    expect(updated?.reviewedAt).toBeDefined()

    // CRITICAL: Verify presence in knowledge_links table retains SYSTEM_DERIVED origin, NOT USER_AUTHORED
    const db = vaultStore.getDatabase()
    const linkRow = db
      .prepare('SELECT * FROM knowledge_links WHERE source_id = ? AND target_id = ?')
      .get('note_calc', 'doc_stewart') as any

    expect(linkRow).toBeDefined()
    expect(linkRow.origin).toBe('SYSTEM_DERIVED')
    expect(linkRow.review_state).toBe('ACCEPTED')
    expect(linkRow.relationship).toBe('REFERENCES')
  })

  it('3. dismisses a suggestion: sets reviewState DISMISSED while preserving origin SYSTEM_DERIVED', () => {
    const input: CreateSuggestionInput = {
      sourceId: 'place_a',
      targetId: 'place_b',
      sourceType: 'DOCUMENT',
      targetType: 'DOCUMENT',
      sourceTitle: 'Doc A',
      targetTitle: 'Doc B',
      suggestedRelationship: 'RELATED_TO',
      explanation: 'Weak coincidental match',
      sharedTopics: ['Overview'],
      confidenceScore: 0.65,
      origin: 'SYSTEM_DERIVED',
      evidence: [],
    }

    const saved = storage.saveSuggestion(input)
    const dismissed = storage.dismissSuggestion(saved.id)

    expect(dismissed.success).toBe(true)

    const updated = storage.getSuggestion(saved.id)
    expect(updated?.reviewState).toBe('DISMISSED')
    expect(updated?.origin).toBe('SYSTEM_DERIVED')
    expect(updated?.reviewedAt).toBeDefined()

    const pending = storage.listSuggestions({ reviewState: 'PENDING' })
    expect(pending.length).toBe(0)

    const dismissedList = storage.listSuggestions({ reviewState: 'DISMISSED' })
    expect(dismissedList.length).toBe(1)
    expect(dismissedList[0].id).toBe(saved.id)
    expect(dismissedList[0].origin).toBe('SYSTEM_DERIVED')
  })

  it('4. aggregates cross-course concepts correctly across multiple courses', () => {
    // Upsert topic that appears in both CS101 and MATH200
    storage.upsertTopic({
      topicName: 'Eigenvalues and Eigenvectors',
      normalizedName: 'eigenvalues and eigenvectors',
      category: 'CONCEPT',
      occurrences: [
        {
          sourceKind: 'DOCUMENT',
          sourceId: 'doc_linalg',
          sourceTitle: 'Linear Algebra',
          courseId: 'MATH200',
          pageNumber: 45,
          excerpt: 'Eigenvalues represent the scaling factors of linear transformations.',
        },
        {
          sourceKind: 'DOCUMENT',
          sourceId: 'doc_pca',
          sourceTitle: 'PCA Notes',
          courseId: 'CS101',
          pageNumber: 12,
          excerpt: 'PCA calculates the principal components from Eigenvalues of covariance matrix.',
        },
        {
          sourceKind: 'NOTE',
          sourceId: 'note_spectral',
          sourceTitle: 'Spectral Graph Theory',
          courseId: 'CS101',
          excerpt: 'Spectral graph theory leverages Eigenvalues of the graph Laplacian.',
        },
      ],
    })

    const crossCourse = storage.getCrossCourseConcepts()
    expect(crossCourse.length).toBe(1)
    expect(crossCourse[0].topicName).toBe('Eigenvalues and Eigenvectors')
    expect(crossCourse[0].courseIds.length).toBe(2)
    expect(crossCourse[0].courseIds).toContain('MATH200')
    expect(crossCourse[0].courseIds).toContain('CS101')
    expect(crossCourse[0].occurrences.length).toBe(3)
    expect(crossCourse[0].sharedDocumentCount).toBe(2)
    expect(crossCourse[0].sharedNoteCount).toBe(1)
  })

  it('5. verifies schema migration correctly backfills legacy rows without data loss', () => {
    const db = vaultStore.getDatabase()

    // Insert legacy row with old tier column into knowledge_links
    db.prepare(`
      INSERT INTO knowledge_links (link_id, source_id, target_id, relationship, created_at, tier)
      VALUES ('legacy_link_1', 'note_legacy', 'doc_legacy', 'REFERENCES', '2026-11-20T00:00:00Z', 'USER_CREATED');
    `).run()

    // Re-initialize DiscoveryStorage on this database
    const storageReinit = new DiscoveryStorage(db)
    expect(storageReinit).toBeDefined()

    const row = db.prepare('SELECT origin, review_state FROM knowledge_links WHERE link_id = ?').get('legacy_link_1') as any
    expect(row.origin).toBe('USER_AUTHORED')
    expect(row.review_state).toBe('ACCEPTED')
  })
})
