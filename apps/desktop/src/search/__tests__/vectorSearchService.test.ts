import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { VectorSearchService } from '../vectorSearchService.js'

describe('VectorSearchService (sqlite-vec)', () => {
  let dbWithExt: DatabaseSync
  let dbWithoutExt: DatabaseSync

  beforeEach(() => {
    dbWithExt = new DatabaseSync(':memory:', { allowExtension: true })
    dbWithoutExt = new DatabaseSync(':memory:')
  })

  afterEach(() => {
    dbWithExt.close()
    dbWithoutExt.close()
  })

  it('loads sqlite-vec, indexes chunk embeddings, and retrieves nearest semantic matches', () => {
    const svc = new VectorSearchService(dbWithExt, { dimensions: 4 })
    expect(svc.isAvailable()).toBe(true)

    svc.indexChunkEmbedding({
      chunkId: 'chk_1',
      documentId: 'doc_1',
      courseId: 'cs201',
      pageNumber: 3,
      content: 'Dijkstra shortest path uses a priority queue.',
      embedding: new Float32Array([1, 0, 0, 0]),
    })
    svc.indexChunkEmbedding({
      chunkId: 'chk_2',
      documentId: 'doc_2',
      courseId: 'cs201',
      pageNumber: 7,
      content: 'SQLite WAL mode allows concurrent readers.',
      embedding: new Float32Array([0, 1, 0, 0]),
    })

    const hits = svc.searchByEmbedding(new Float32Array([0.95, 0.05, 0, 0]), 2)
    expect(hits).toHaveLength(2)
    expect(hits[0].chunkId).toBe('chk_1')
    expect(hits[0].pageNumber).toBe(3)
  })

  it('gracefully degrades when SQLite extensions are disabled', () => {
    const svc = new VectorSearchService(dbWithoutExt, { dimensions: 4 })
    expect(svc.isAvailable()).toBe(false)
    expect(
      svc.indexChunkEmbedding({
        chunkId: 'chk_1',
        documentId: 'doc_1',
        courseId: 'cs201',
        pageNumber: 1,
        content: 'test',
        embedding: new Float32Array([1, 0, 0, 0]),
      })
    ).toBe(false)
    expect(svc.searchByEmbedding(new Float32Array([1, 0, 0, 0]))).toEqual([])
  })
})
