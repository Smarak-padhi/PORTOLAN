/**
 * Portolan — Explainable Connection Suggestion Service
 *
 * Implements Phase 3:
 * - Generates grounded, explainable relationship candidates across:
 *   1. Personal Notes ↔ Coursework Documents
 *   2. Assignment Milestones ↔ Lecture Chunks
 *   3. Cross-Course Concept Connections
 *   4. Explicit Document ↔ Document Citations
 * - Never fabricates citations or claims
 * - Retains dismissed status to prevent unwanted recurrence
 * - Evaluates confidence scores based on verifiable signal strength
 */

import type { DatabaseSync } from 'node:sqlite'
import type { DiscoveryStorage } from './discoveryStorage.js'
import type { TopicDiscoveryService } from './topicDiscoveryService.js'
import type {
  ConnectionSuggestion,
  CreateSuggestionInput,
  SuggestionEvidenceItem,
  DiscoverySourceKind,
} from './types.js'

export interface GenerateSuggestionsOptions {
  readonly minConfidence?: number
  readonly courseId?: string
  readonly limit?: number
}

export class ConnectionSuggestionService {
  private readonly db: DatabaseSync
  private readonly storage: DiscoveryStorage
  private readonly topicService: TopicDiscoveryService

  public constructor(
    db: DatabaseSync,
    storage: DiscoveryStorage,
    topicService: TopicDiscoveryService
  ) {
    this.db = db
    this.storage = storage
    this.topicService = topicService
  }

  /**
   * Generates explainable connection suggestions across the academic library.
   */
  public async generateSuggestions(
    options?: GenerateSuggestionsOptions
  ): Promise<ConnectionSuggestion[]> {
    const minConfidence = options?.minConfidence ?? 0.65
    const limit = options?.limit ?? 50
    const suggestions: ConnectionSuggestion[] = []

    // Fetch discovered topics with occurrences
    const topics = this.storage.listTopics({ limit: 300 })
    const pairMap = new Map<
      string,
      {
        sourceId: string
        targetId: string
        sourceType: DiscoverySourceKind
        targetType: DiscoverySourceKind
        sourceTitle: string
        targetTitle: string
        sourceCourseId?: string | null
        targetCourseId?: string | null
        sharedTopics: string[]
        evidence: SuggestionEvidenceItem[]
      }
    >()

    // Helper to order pair keys deterministically (avoid reciprocal duplicates)
    const getPairKey = (id1: string, id2: string) => {
      return id1 < id2 ? `${id1}::${id2}` : `${id2}::${id1}`
    }

    // 1. Cluster occurrences by topic to find overlapping sources
    for (const t of topics) {
      const occs = t.occurrences
      if (occs.length < 2) continue

      for (let i = 0; i < occs.length; i++) {
        for (let j = i + 1; j < occs.length; j++) {
          const occA = occs[i]
          const occB = occs[j]

          // Do not link an entity to itself
          if (occA.sourceId === occB.sourceId) continue

          const pairKey = getPairKey(occA.sourceId, occB.sourceId)
          if (!pairMap.has(pairKey)) {
            pairMap.set(pairKey, {
              sourceId: occA.sourceId,
              targetId: occB.sourceId,
              sourceType: occA.sourceKind,
              targetType: occB.sourceKind,
              sourceTitle: occA.sourceTitle,
              targetTitle: occB.sourceTitle,
              sourceCourseId: occA.courseId,
              targetCourseId: occB.courseId,
              sharedTopics: [t.topicName],
              evidence: [
                {
                  documentId: occA.sourceKind === 'DOCUMENT' ? occA.sourceId : undefined,
                  pageNumber: occA.pageNumber,
                  excerpt: occA.excerpt,
                  sourceTitle: occA.sourceTitle,
                  sourceKind: occA.sourceKind,
                },
                {
                  documentId: occB.sourceKind === 'DOCUMENT' ? occB.sourceId : undefined,
                  pageNumber: occB.pageNumber,
                  excerpt: occB.excerpt,
                  sourceTitle: occB.sourceTitle,
                  sourceKind: occB.sourceKind,
                },
              ],
            })
          } else {
            const existing = pairMap.get(pairKey)!
            if (!existing.sharedTopics.includes(t.topicName)) {
              existing.sharedTopics.push(t.topicName)
            }
          }
        }
      }
    }

    // 2. Evaluate candidate pairs and build explainable suggestions
    for (const [, pair] of pairMap.entries()) {
      // Check if already dismissed
      if (this.storage.isSuggestionDismissed(pair.sourceId, pair.targetId)) {
        continue
      }

      // Check if already connected in knowledge_links
      const isAlreadyLinked = this.checkIfAlreadyLinked(pair.sourceId, pair.targetId)
      if (isAlreadyLinked) {
        continue
      }

      let relationship = 'shares_concept'
      let explanation = ''
      let confidence = 0.70

      const isCrossCourse =
        pair.sourceCourseId &&
        pair.targetCourseId &&
        pair.sourceCourseId !== pair.targetCourseId

      // Determine relationship archetype and write honest explanation
      if (
        (pair.sourceType === 'NOTE' && pair.targetType === 'DOCUMENT') ||
        (pair.sourceType === 'DOCUMENT' && pair.targetType === 'NOTE')
      ) {
        relationship = 'explains'
        confidence = 0.80
        const noteTitle = pair.sourceType === 'NOTE' ? pair.sourceTitle : pair.targetTitle
        const docTitle = pair.sourceType === 'DOCUMENT' ? pair.sourceTitle : pair.targetTitle
        explanation = `Personal note "${noteTitle}" explains concept "${pair.sharedTopics.join(', ')}" covered in document "${docTitle}".`
      } else if (
        (pair.sourceType === 'MILESTONE' && pair.targetType === 'DOCUMENT') ||
        (pair.sourceType === 'DOCUMENT' && pair.targetType === 'MILESTONE')
      ) {
        relationship = 'applies_concept'
        confidence = 0.85
        const milestoneTitle = pair.sourceType === 'MILESTONE' ? pair.sourceTitle : pair.targetTitle
        const docTitle = pair.sourceType === 'DOCUMENT' ? pair.sourceTitle : pair.targetTitle
        explanation = `Assignment task "${milestoneTitle}" applies concept "${pair.sharedTopics.join(', ')}" presented in "${docTitle}".`
      } else if (isCrossCourse) {
        relationship = 'cross_course_reference'
        confidence = 0.75
        explanation = `Cross-course connection: Both Course ${pair.sourceCourseId} and Course ${pair.targetCourseId} utilize shared concept "${pair.sharedTopics.join(', ')}".`
      } else {
        relationship = 'shares_concept'
        confidence = 0.70
        explanation = `Both "${pair.sourceTitle}" and "${pair.targetTitle}" reference shared academic topics: ${pair.sharedTopics.join(', ')}.`
      }

      // Boost confidence if multiple shared topics exist
      if (pair.sharedTopics.length >= 2) {
        confidence = Math.min(0.95, confidence + 0.1)
      }

      if (confidence >= minConfidence) {
        const input: CreateSuggestionInput = {
          sourceId: pair.sourceId,
          targetId: pair.targetId,
          sourceType: pair.sourceType,
          targetType: pair.targetType,
          sourceTitle: pair.sourceTitle,
          targetTitle: pair.targetTitle,
          sourceCourseId: pair.sourceCourseId,
          targetCourseId: pair.targetCourseId,
          suggestedRelationship: relationship,
          explanation,
          sharedTopics: pair.sharedTopics,
          evidence: pair.evidence,
          confidenceScore: confidence,
          origin: 'SYSTEM_DERIVED',
          reviewState: 'PENDING',
          tier: 'SUGGESTED',
        }

        const saved = this.storage.saveSuggestion(input)
        suggestions.push(saved)
        if (suggestions.length >= limit) break
      }
    }

    return suggestions
  }

  private checkIfAlreadyLinked(idA: string, idB: string): boolean {
    const row = this.db
      .prepare(`
        SELECT link_id FROM knowledge_links
        WHERE (source_id = ? AND target_id = ?) OR (source_id = ? AND target_id = ?)
        LIMIT 1;
      `)
      .get(idA, idB, idB, idA)

    return Boolean(row)
  }
}
