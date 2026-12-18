/**
 * Portolan — Opt-In Local Vector Search Service (sqlite-vec + Ollama)
 *
 * Provides optional hybrid semantic search over document chunks using:
 * - sqlite-vec (MIT/Apache-2.0) when the SQLite connection allows extensions
 * - Loopback-only Ollama /api/embed (127.0.0.1:11434) for local embeddings
 *
 * Gracefully degrades to no-op/empty results when sqlite-vec or Ollama is unavailable
 * so FTS5 + LIKE UnifiedSearchService always remains 100% functional offline.
 */

import { createRequire } from 'node:module'
import type { DatabaseSync } from 'node:sqlite'

export interface VectorSearchHit {
  readonly chunkId: string
  readonly documentId: string
  readonly courseId: string
  readonly pageNumber: number
  readonly content: string
  readonly distance: number
}

export type EmbeddingProvider = (texts: readonly string[]) => Promise<readonly Float32Array[]>

export class VectorSearchService {
  private vecAvailable = false
  private readonly dimensions: number

  constructor(
    private readonly db: DatabaseSync,
    options?: { dimensions?: number; enableVec?: boolean }
  ) {
    this.dimensions = options?.dimensions ?? 768
    if (options?.enableVec !== false) {
      this.tryInitializeVec()
    }
  }

  public isAvailable(): boolean {
    return this.vecAvailable
  }

  private tryInitializeVec(): void {
    try {
      const req = createRequire(import.meta.url)
      const sqliteVec = req('sqlite-vec') as { load: (db: DatabaseSync) => void }
      sqliteVec.load(this.db)
      this.db.exec(`
        CREATE VIRTUAL TABLE IF NOT EXISTS chunk_vec_index USING vec0(
          chunk_id TEXT PRIMARY KEY,
          embedding float[${this.dimensions}]
        );
        CREATE TABLE IF NOT EXISTS chunk_vec_meta (
          chunk_id TEXT PRIMARY KEY,
          document_id TEXT NOT NULL,
          course_id TEXT NOT NULL,
          page_number INTEGER NOT NULL,
          content TEXT NOT NULL
        );
      `)
      this.vecAvailable = true
    } catch {
      this.vecAvailable = false
    }
  }

  public indexChunkEmbedding(params: {
    chunkId: string
    documentId: string
    courseId: string
    pageNumber: number
    content: string
    embedding: Float32Array
  }): boolean {
    if (!this.vecAvailable || params.embedding.length !== this.dimensions) {
      return false
    }

    this.db.prepare(`DELETE FROM chunk_vec_index WHERE chunk_id = ?`).run(params.chunkId)
    this.db
      .prepare(`INSERT INTO chunk_vec_index (chunk_id, embedding) VALUES (?, ?)`)
      .run(params.chunkId, new Uint8Array(params.embedding.buffer, params.embedding.byteOffset, params.embedding.byteLength))

    this.db
      .prepare(
        `INSERT OR REPLACE INTO chunk_vec_meta (chunk_id, document_id, course_id, page_number, content)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(params.chunkId, params.documentId, params.courseId, params.pageNumber, params.content)

    return true
  }

  public deleteDocumentEmbeddings(documentId: string): void {
    if (!this.vecAvailable) return
    const rows = this.db
      .prepare(`SELECT chunk_id FROM chunk_vec_meta WHERE document_id = ?`)
      .all(documentId) as Array<{ chunk_id?: string }>
    for (const r of rows) {
      if (r.chunk_id) {
        this.db.prepare(`DELETE FROM chunk_vec_index WHERE chunk_id = ?`).run(String(r.chunk_id))
      }
    }
    this.db.prepare(`DELETE FROM chunk_vec_meta WHERE document_id = ?`).run(documentId)
  }

  public countIndexedChunks(): number {
    if (!this.vecAvailable) return 0
    const row = this.db.prepare(`SELECT COUNT(*) AS cnt FROM chunk_vec_meta`).get() as
      | { cnt?: number }
      | undefined
    return Number(row?.cnt ?? 0)
  }

  public getFootprintInfo(): {
    readonly available: boolean
    readonly dimensions: number
    readonly indexedChunks: number
    readonly backend: 'sqlite-vec' | 'unavailable'
  } {
    return {
      available: this.vecAvailable,
      dimensions: this.dimensions,
      indexedChunks: this.countIndexedChunks(),
      backend: this.vecAvailable ? 'sqlite-vec' : 'unavailable',
    }
  }

  public searchByEmbedding(
    queryEmbedding: Float32Array,
    limit = 5,
    maxDistance?: number
  ): VectorSearchHit[] {
    if (!this.vecAvailable || queryEmbedding.length !== this.dimensions) {
      return []
    }
    let normSq = 0
    for (let i = 0; i < queryEmbedding.length; i++) {
      normSq += queryEmbedding[i]! * queryEmbedding[i]!
    }
    if (normSq === 0) {
      return []
    }

    const blob = new Uint8Array(
      queryEmbedding.buffer,
      queryEmbedding.byteOffset,
      queryEmbedding.byteLength
    )

    const rows = this.db
      .prepare(
        `SELECT v.chunk_id, v.distance, m.document_id, m.course_id, m.page_number, m.content
         FROM chunk_vec_index v
         JOIN chunk_vec_meta m ON m.chunk_id = v.chunk_id
         WHERE v.embedding MATCH ? AND k = ?
         ORDER BY v.distance ASC`
      )
      .all(blob, limit) as Record<string, unknown>[]

    const mapped = rows.map((r) => ({
      chunkId: String(r.chunk_id),
      documentId: String(r.document_id),
      courseId: String(r.course_id),
      pageNumber: Number(r.page_number),
      content: String(r.content),
      distance: Number(r.distance),
    }))
    return maxDistance !== undefined ? mapped.filter((h) => h.distance <= maxDistance) : mapped
  }
}

/**
 * Requests local embeddings from loopback Ollama (/api/embed).
 * Strictly enforces 127.0.0.1 loopback-only access.
 */
export async function fetchLocalOllamaEmbeddings(
  texts: readonly string[],
  model = 'nomic-embed-text'
): Promise<Float32Array[]> {
  if (texts.length === 0) return []
  const response = await fetch('http://127.0.0.1:11434/api/embed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, input: texts }),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) {
    throw new Error(`Ollama embed failed with HTTP ${response.status}`)
  }
  const data = (await response.json()) as { embeddings?: number[][] }
  return (data.embeddings ?? []).map((vec) => new Float32Array(vec))
}

function fnv1aHash(str: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/**
 * Zero-dependency deterministic local embedder using character 3/4-grams + word tokens.
 * Never requires Ollama or network access; produces L2-normalized Float32Array vectors.
 */
export function createLocalDeterministicEmbedder(dimensions = 256): EmbeddingProvider {
  const safeDims = Math.max(32, Math.min(2048, Math.floor(dimensions)))
  return async (texts: readonly string[]): Promise<Float32Array[]> => {
    return texts.map((raw) => {
      const vec = new Float32Array(safeDims)
      const normalized = raw.toLowerCase().replace(/[^a-z0-9_+*=>/()-]+/g, ' ').trim()
      if (!normalized) return vec

      const tokens = normalized.split(/\s+/).filter(Boolean)
      for (const tok of tokens) {
        // Word token boost (weight 2.0)
        const tokIdx = fnv1aHash(`w:${tok}`) % safeDims
        const tokSign = (fnv1aHash(`ws:${tok}`) & 1) === 0 ? 1 : -1
        vec[tokIdx] += 2.0 * tokSign

        // Character 3-grams and 4-grams for subword/formula resilience
        const padded = `^${tok}$`
        for (let n = 3; n <= 4; n++) {
          for (let i = 0; i <= padded.length - n; i++) {
            const gram = padded.slice(i, i + n)
            const idx = fnv1aHash(`g${n}:${gram}`) % safeDims
            const sign = (fnv1aHash(`gs${n}:${gram}`) & 1) === 0 ? 1 : -1
            vec[idx] += 1.0 * sign
          }
        }
      }

      let normSq = 0
      for (let i = 0; i < safeDims; i++) {
        normSq += vec[i]! * vec[i]!
      }
      if (normSq > 0) {
        const invNorm = 1 / Math.sqrt(normSq)
        for (let i = 0; i < safeDims; i++) {
          vec[i] = vec[i]! * invNorm
        }
      }
      return vec
    })
  }
}
