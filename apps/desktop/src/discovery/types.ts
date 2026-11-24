/**
 * Portolan — Evidence-Grounded Knowledge Discovery Types
 *
 * Defines data structures for:
 * 1. Discovered Academic Topics
 * 2. Explainable Connection Suggestions
 * 3. Four-Tier Relationship Provenance
 * 4. Cross-Course Knowledge Links
 *
 * 100% offline, deterministic, zero-hallucination.
 */

export type RelationshipOrigin = 'SOURCE_BACKED' | 'SYSTEM_DERIVED' | 'USER_AUTHORED'

export type ReviewState = 'PENDING' | 'ACCEPTED' | 'DISMISSED'

export type ConnectionTier = RelationshipOrigin | 'SUGGESTED' | 'USER_CREATED'

export type SuggestionStatus = ReviewState | 'SUPERSEDED'

export type DiscoverySourceKind = 'DOCUMENT' | 'NOTE' | 'COURSE' | 'MILESTONE'

export interface TopicOccurrence {
  readonly sourceId: string
  readonly sourceKind: DiscoverySourceKind
  readonly sourceTitle: string
  readonly courseId?: string | null
  readonly pageNumber?: number | null
  readonly chunkId?: string | null
  readonly excerpt?: string | null
}

export type TopicCategory = 'CONCEPT' | 'ACRONYM' | 'METHOD' | 'THEOREM' | 'GENERAL'

export interface DiscoveredTopic {
  readonly id: string
  readonly topicName: string
  readonly normalizedName: string
  readonly category: TopicCategory
  readonly occurrenceCount: number
  readonly occurrences: readonly TopicOccurrence[]
  readonly firstDiscoveredAt: string
  readonly lastSeenAt: string
}

export interface SuggestionEvidenceItem {
  readonly documentId?: string | null
  readonly pageNumber?: number | null
  readonly excerpt?: string | null
  readonly sourceTitle: string
  readonly sourceKind: DiscoverySourceKind
}

export interface ConnectionSuggestion {
  readonly id: string
  readonly sourceId: string
  readonly targetId: string
  readonly sourceType: DiscoverySourceKind
  readonly targetType: DiscoverySourceKind
  readonly sourceTitle: string
  readonly targetTitle: string
  readonly sourceCourseId?: string | null
  readonly targetCourseId?: string | null
  readonly suggestedRelationship: string
  readonly explanation: string
  readonly sharedTopics: readonly string[]
  readonly evidence: readonly SuggestionEvidenceItem[]
  readonly confidenceScore: number
  readonly origin: RelationshipOrigin
  readonly reviewState: ReviewState
  readonly tier: ConnectionTier
  readonly status: SuggestionStatus
  readonly createdAt: string
  readonly reviewedAt?: string | null
}

export interface CrossCourseConcept {
  readonly topicName: string
  readonly normalizedName: string
  readonly category: TopicCategory
  readonly courseIds: readonly string[]
  readonly courseCodes: readonly string[]
  readonly occurrences: readonly TopicOccurrence[]
  readonly isExplicitLink: boolean
  readonly sharedDocumentCount: number
  readonly sharedNoteCount: number
}

export interface CreateSuggestionInput {
  readonly sourceId: string
  readonly targetId: string
  readonly sourceType: DiscoverySourceKind
  readonly targetType: DiscoverySourceKind
  readonly sourceTitle: string
  readonly targetTitle: string
  readonly sourceCourseId?: string | null
  readonly targetCourseId?: string | null
  readonly suggestedRelationship: string
  readonly explanation: string
  readonly sharedTopics?: readonly string[]
  readonly evidence?: readonly SuggestionEvidenceItem[]
  readonly confidenceScore?: number
  readonly origin?: RelationshipOrigin
  readonly reviewState?: ReviewState
  readonly tier?: ConnectionTier
  readonly status?: SuggestionStatus
}

export interface ListSuggestionsFilter {
  readonly reviewState?: ReviewState
  readonly status?: SuggestionStatus
  readonly origin?: RelationshipOrigin
  readonly courseId?: string
  readonly limit?: number
}
