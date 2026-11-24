/**
 * Portolan — Discovery Inbox Storage & Review Lifecycle Test Suite
 *
 * Verifies Phase 4 & 6 storage requirements:
 * 1. Initializing schema tables (discovered_topics, connection_suggestions, knowledge_links).
 * 2. Suggestion status lifecycle (PENDING -> ACCEPTED -> promoted to knowledge_links).
 * 3. Suggestion dismissal (PENDING -> DISMISSED with timestamp).
 * 4. Cross-course concept aggregation.
 * 5. Tier assignment (Accepted suggestions become USER_CREATED links).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IdeasVaultStore } from '../assistant/ideasVault.js'
import { DiscoveryStorage } from '../discovery/discoveryStorage.js'
import type { CreateSuggestionInput } from '../discovery/types.js'

describe('Discovery Storage & Inbox Review Lifecycle', () => {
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

  it('1. saves and lists pending suggestions', () => {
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
    expect(saved.status).toBe('PENDING')
    expect(saved.tier).toBe('SUGGESTED')

    const pendingList = storage.listSuggestions({ status: 'PENDING' })
    expect(pendingList.length).toBe(1)
    expect(pendingList[0].id).toBe(saved.id)
    expect(pendingList[0].explanation).toBe(input.explanation)
  })

  it('2. accepts a suggestion: marks status ACCEPTED and promotes to knowledge_links as USER_CREATED', () => {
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
      evidence: [],
    }

    const saved = storage.saveSuggestion(input)
    const accepted = storage.acceptSuggestion(saved.id)

    expect(accepted.success).toBe(true)

    // Check status updated in suggestions
    const updated = storage.getSuggestion(saved.id)
    expect(updated?.status).toBe('ACCEPTED')
    expect(updated?.reviewedAt).toBeDefined()

    // Verify presence in knowledge_links table with USER_CREATED tier
    const db = vaultStore.getDatabase()
    const linkRow = db
      .prepare('SELECT * FROM knowledge_links WHERE source_id = ? AND target_id = ?')
      .get('note_calc', 'doc_stewart') as any

    expect(linkRow).toBeDefined()
    expect(linkRow.tier).toBe('USER_CREATED')
    expect(linkRow.relationship).toBe('REFERENCES')
  })

  it('3. dismisses a suggestion and records dismissal timestamp', () => {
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
      evidence: [],
    }

    const saved = storage.saveSuggestion(input)
    const dismissed = storage.dismissSuggestion(saved.id)

    expect(dismissed.success).toBe(true)

    const updated = storage.getSuggestion(saved.id)
    expect(updated?.status).toBe('DISMISSED')
    expect(updated?.reviewedAt).toBeDefined()

    const pending = storage.listSuggestions({ status: 'PENDING' })
    expect(pending.length).toBe(0)

    const dismissedList = storage.listSuggestions({ status: 'DISMISSED' })
    expect(dismissedList.length).toBe(1)
    expect(dismissedList[0].id).toBe(saved.id)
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
})
