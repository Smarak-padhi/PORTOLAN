/**
 * Small, Typed Storage Port Interfaces
 *
 * Allows domain use cases to remain decoupled from node:sqlite and node:fs.
 */

export interface SearchHit {
  readonly id: string
  readonly documentId: string
  readonly courseId?: string
  readonly pageNumber: number
  readonly content: string
  readonly score: number
}

export interface DocumentSearchPort {
  searchKeyword(query: string, limit?: number): Promise<readonly SearchHit[]>
}

export interface KeyValuePort {
  get<T>(key: string): Promise<T | null>
  set<T>(key: string, value: T): Promise<void>
  delete(key: string): Promise<void>
}
