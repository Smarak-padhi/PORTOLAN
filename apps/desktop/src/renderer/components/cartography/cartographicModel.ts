/**
 * Portolan — Cartographic Knowledge Navigation Model
 *
 * Defines the core entities for spatial knowledge exploration:
 * - Places: Meaningful context anchorages (Courses, Subjects, Documents, Notes, Projects, Topics)
 * - Connections: Explicit, verified relationship rhumb lines (BelongsTo, References, Explains, etc.)
 * - Provenance: Host file coordinates, SHA-256 hashes, and database record identities
 */

export type PlaceType = 'COURSE' | 'SUBJECT' | 'DOCUMENT' | 'NOTE' | 'PROJECT' | 'TOPIC'

export type ConnectionRelation =
  | 'BELONGS_TO'
  | 'REFERENCES'
  | 'DEPENDS_ON'
  | 'EXPLAINS'
  | 'IMPLEMENTS'
  | 'RELATED_TO'
  | 'DERIVED_FROM'

export interface PlaceProvenance {
  readonly originType: 'LOCAL_FILE' | 'SQLITE_RECORD' | 'GIT_REPO' | 'COURSE_DOC'
  readonly identifier: string
  readonly sourcePath?: string
  readonly lastVerified?: string
  readonly fileSizeBytes?: number
  readonly sha256?: string
}

export interface Place {
  readonly id: string
  readonly title: string
  readonly placeType: PlaceType
  readonly summary: string
  readonly provenance: PlaceProvenance
  readonly tags: readonly string[]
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
}

export interface CartographicGraph {
  readonly places: readonly Place[]
  readonly connections: readonly Connection[]
}

export type PlaceFilterType = 'ALL' | 'COURSES' | 'SUBJECTS' | 'DOCUMENTS' | 'NOTES' | 'PROJECTS'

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
