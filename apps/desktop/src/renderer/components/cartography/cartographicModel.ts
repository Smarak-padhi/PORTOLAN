/**
 * Portolan — Cartographic Knowledge Navigation Model
 *
 * Defines the core entities for spatial knowledge exploration:
 * - Places: Meaningful context anchorages (Courses, Subjects, Documents, Notes, Projects, Topics)
 * - Connections: Explicit, verified relationship rhumb lines (BelongsTo, References, Explains, etc.)
 * - Provenance: Host file coordinates, SHA-256 hashes, and database record identities
 */

export type PlaceType =
  | 'COURSE'
  | 'SUBJECT'
  | 'DOCUMENT'
  | 'NOTE'
  | 'PROJECT'
  | 'TOPIC'
  | 'MILESTONE'
  | 'CITATION'

export type ConnectionRelation =
  | 'BELONGS_TO'
  | 'REFERENCES'
  | 'DEPENDS_ON'
  | 'EXPLAINS'
  | 'IMPLEMENTS'
  | 'RELATED_TO'
  | 'DERIVED_FROM'
  | 'CONTAINS'
  | 'SUPPORTED_BY'

export type RelationshipOrigin = 'SOURCE_BACKED' | 'SYSTEM_DERIVED' | 'USER_AUTHORED'
export type ReviewState = 'PENDING' | 'ACCEPTED' | 'DISMISSED'
export type ConnectionProvenanceType = RelationshipOrigin | 'USER_CREATED'

export type CitationVerificationStatus =
  | 'VERIFIED'
  | 'EXTRACTED_UNVERIFIED'
  | 'USER_CREATED'
  | 'BROKEN_SOURCE'

export interface AcademicCitationInfo {
  readonly documentId: string
  readonly sourcePath?: string
  readonly pageNumber: number
  readonly chunkId?: string
  readonly excerpt: string
  readonly heading?: string | null
  readonly verificationStatus: CitationVerificationStatus
}

export interface MilestoneInfo {
  readonly assignmentDocId: string
  readonly status: 'TODO' | 'IN_PROGRESS' | 'COMPLETED'
  readonly goal?: string
  readonly criteria?: readonly string[]
}

export interface PlaceProvenance {
  readonly originType: 'LOCAL_FILE' | 'SQLITE_RECORD' | 'GIT_REPO' | 'COURSE_DOC' | 'EXTRACTED_CHUNK'
  readonly identifier: string
  readonly sourcePath?: string
  readonly pageNumber?: number
  readonly chunkId?: string
  readonly lastVerified?: string
  readonly fileSizeBytes?: number
  readonly sha256?: string
  readonly verificationStatus?: CitationVerificationStatus
}

export interface Place {
  readonly id: string
  readonly title: string
  readonly placeType: PlaceType
  readonly summary: string
  readonly provenance: PlaceProvenance
  readonly tags: readonly string[]
  readonly citationInfo?: AcademicCitationInfo
  readonly milestoneInfo?: MilestoneInfo
  readonly metadata?: Readonly<Record<string, unknown>>
  readonly x: number
  readonly y: number
}

export interface Connection {
  readonly id: string
  readonly sourcePlaceId: string
  readonly targetPlaceId: string
  readonly relation: ConnectionRelation
  readonly verified: boolean
  readonly explanation: string
  readonly origin?: RelationshipOrigin
  readonly reviewState?: ReviewState
  readonly provenanceType?: ConnectionProvenanceType
  readonly createdAt?: string
}

export interface CartographicGraph {
  readonly places: readonly Place[]
  readonly connections: readonly Connection[]
}

export type PlaceFilterType =
  | 'ALL'
  | 'COURSES'
  | 'SUBJECTS'
  | 'DOCUMENTS'
  | 'NOTES'
  | 'PROJECTS'
  | 'MILESTONES'
  | 'CITATIONS'

export interface BreadcrumbItem {
  readonly placeId: string
  readonly title: string
  readonly placeType: PlaceType
}

export interface ViewportTransform {
  readonly x: number
  readonly y: number
  readonly scale: number
}
