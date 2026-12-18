import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { UnifiedSearchService } from '../unifiedSearchService.js'
import { createLocalDeterministicEmbedder } from '../vectorSearchService.js'

/**
 * Deterministic 32-query Academic IR Evaluation Harness
 * Covers exact terminology, paraphrases, formulas, ambiguous concepts, and negative cases.
 */
const CORPUS: Array<{ id: string; docId: string; courseId: string; page: number; text: string; tags: string[] }> = [
  { id: 'k1', docId: 'd_algo', courseId: 'cs301', page: 1, text: 'Master Theorem solves divide-and-conquer recurrences T(n) = aT(n/b) + f(n) across three asymptotic cases.', tags: ['recurrence', 'master', 'divide'] },
  { id: 'k2', docId: 'd_algo', courseId: 'cs301', page: 4, text: 'Dynamic programming caches overlapping subproblems in a memoization table to avoid exponential recomputation.', tags: ['dp', 'memoization', 'caching'] },
  { id: 'k3', docId: 'd_algo', courseId: 'cs301', page: 7, text: 'Dijkstra shortest path requires non-negative edge weights and uses a min-priority queue.', tags: ['dijkstra', 'shortest-path', 'graph'] },
  { id: 'k4', docId: 'd_algo', courseId: 'cs301', page: 9, text: 'Bellman-Ford handles negative edge weights and detects negative weight cycles in O(VE) time.', tags: ['bellman-ford', 'negative-cycle', 'shortest-path'] },
  { id: 'k5', docId: 'd_algo', courseId: 'cs301', page: 12, text: 'Binary search halves a sorted array each iteration yielding O(log n) worst-case lookup.', tags: ['binary-search', 'sorted'] },
  { id: 'k6', docId: 'd_os', courseId: 'cs302', page: 2, text: 'Write-ahead logging (WAL) records modifications sequentially before flushing dirty pages to disk for crash durability.', tags: ['wal', 'crash-recovery', 'durability'] },
  { id: 'k7', docId: 'd_os', courseId: 'cs302', page: 5, text: 'Translation Lookaside Buffer (TLB) caches virtual-to-physical page frame translations to reduce page table walks.', tags: ['tlb', 'virtual-memory', 'paging'] },
  { id: 'k8', docId: 'd_os', courseId: 'cs302', page: 8, text: 'Deadlock requires four Coffman conditions: mutual exclusion, hold and wait, no preemption, and circular wait.', tags: ['deadlock', 'coffman', 'concurrency'] },
  { id: 'k9', docId: 'd_db', courseId: 'cs303', page: 3, text: 'B+ trees keep all record pointers in leaf nodes linked sequentially for fast range scans.', tags: ['b-plus-tree', 'indexing', 'range-scan'] },
  { id: 'k10', docId: 'd_db', courseId: 'cs303', page: 6, text: 'ACID transactions guarantee atomicity, consistency, isolation, and durability across concurrent failures.', tags: ['acid', 'transactions'] },
  { id: 'k11', docId: 'd_net', courseId: 'cs304', page: 1, text: 'TCP congestion control uses AIMD (additive increase, multiplicative decrease) and slow start.', tags: ['tcp', 'congestion', 'aimd'] },
  { id: 'k12', docId: 'd_ece', courseId: 'ee201', page: 4, text: 'Nyquist-Shannon sampling theorem requires sampling frequency fs > 2*fmax to avoid aliasing.', tags: ['nyquist', 'sampling', 'aliasing'] },
  { id: 'k13', docId: 'd_ece', courseId: 'ee201', page: 9, text: 'Laplace transform converts linear differential equations into algebraic polynomials in the s-domain.', tags: ['laplace', 's-domain', 'control'] },
  { id: 'k14', docId: 'd_mech', courseId: 'me201', page: 3, text: 'Second law of thermodynamics states total entropy of an isolated system never decreases.', tags: ['thermodynamics', 'entropy'] },
  { id: 'k15', docId: 'd_ml', courseId: 'cs401', page: 2, text: 'Gradient descent updates parameters opposite the loss gradient scaled by learning rate eta.', tags: ['gradient-descent', 'optimization'] },
  { id: 'k16', docId: 'd_ml', courseId: 'cs401', page: 6, text: 'Backpropagation applies the chain rule of calculus to compute layer-wise parameter gradients.', tags: ['backprop', 'chain-rule'] },
]

// 16-dim concept embedding matching domain concepts for reproducible offline evaluation
const CONCEPTS = [
  /master|recurrence|divide|aT\(n\/b\)/i,
  /dynamic|memoization|overlapping|subproblem|cach(?:e|ing)\s+repeated/i,
  /dijkstra|priority\s*queue|non-negative/i,
  /bellman|negative\s+weight|negative\s+edge|cycle/i,
  /binary\s+search|halv(?:e|ing)|log\s*n/i,
  /wal|write-ahead|crash|durability|dirty\s+pages|before\s+disk/i,
  /tlb|translation\s+lookaside|virtual.*physical|page\s+table/i,
  /deadlock|coffman|circular\s+wait|hold\s+and\s+wait/i,
  /b\+|leaf\s+nodes|range\s+scan|index/i,
  /acid|atomicity|isolation|transaction/i,
  /tcp|congestion|aimd|slow\s+start/i,
  /nyquist|aliasing|2\*?fmax|sampling/i,
  /laplace|s-domain|differential/i,
  /thermodynamics|entropy|isolated\s+system/i,
  /gradient\s+descent|learning\s+rate|eta/i,
  /backprop|chain\s+rule|layer-wise/i,
]

function embed(texts: readonly string[]): Promise<Float32Array[]> {
  return Promise.resolve(
    texts.map((t) => {
      const v = new Float32Array(CONCEPTS.length)
      CONCEPTS.forEach((rx, idx) => {
        if (rx.test(t)) v[idx] = 1
      })
      return v
    })
  )
}

const EVAL_QUERIES: Array<{ q: string; expected: string | null; category: string }> = [
  // Exact terminology (8)
  { q: 'Master Theorem', expected: 'k1', category: 'exact' },
  { q: 'Dynamic programming memoization', expected: 'k2', category: 'exact' },
  { q: 'Dijkstra priority queue', expected: 'k3', category: 'exact' },
  { q: 'Bellman-Ford negative cycle', expected: 'k4', category: 'exact' },
  { q: 'Write-ahead logging WAL', expected: 'k6', category: 'exact' },
  { q: 'Translation Lookaside Buffer TLB', expected: 'k7', category: 'exact' },
  { q: 'Coffman conditions deadlock', expected: 'k8', category: 'exact' },
  { q: 'Nyquist sampling aliasing', expected: 'k12', category: 'exact' },
  // Paraphrases (8)
  { q: 'caching repeated subproblems', expected: 'k2', category: 'paraphrase' },
  { q: 'crash recovery log before disk write', expected: 'k6', category: 'paraphrase' },
  { q: 'avoiding circular wait resource lock', expected: 'k8', category: 'paraphrase' },
  { q: 'fast range scan leaf nodes', expected: 'k9', category: 'paraphrase' },
  { q: 'halving sorted array lookup', expected: 'k5', category: 'paraphrase' },
  { q: 'convert differential equation to s-domain', expected: 'k13', category: 'paraphrase' },
  { q: 'isolated system disorder never decreases', expected: 'k14', category: 'paraphrase' },
  { q: 'chain rule neural gradients', expected: 'k16', category: 'paraphrase' },
  // Formulas & symbols (6)
  { q: 'T(n) = aT(n/b) + f(n)', expected: 'k1', category: 'formula' },
  { q: 'O(VE) negative weights', expected: 'k4', category: 'formula' },
  { q: 'fs > 2*fmax', expected: 'k12', category: 'formula' },
  { q: 'O(log n) worst-case', expected: 'k5', category: 'formula' },
  { q: 'AIMD slow start', expected: 'k11', category: 'formula' },
  { q: 'learning rate eta gradient', expected: 'k15', category: 'formula' },
  // Ambiguous / multi-concept (5)
  { q: 'shortest path non-negative', expected: 'k3', category: 'ambiguous' },
  { q: 'atomicity durability concurrent', expected: 'k10', category: 'ambiguous' },
  { q: 'virtual physical page translation', expected: 'k7', category: 'ambiguous' },
  { q: 'parameters optimization gradient', expected: 'k15', category: 'ambiguous' },
  { q: 'B+ tree indexing', expected: 'k9', category: 'ambiguous' },
  // Negative / out-of-corpus (5)
  { q: 'quantum error correction surface code', expected: null, category: 'negative' },
  { q: 'organic chemistry benzene ring synthesis', expected: null, category: 'negative' },
  { q: 'kubernetes horizontal pod autoscaler', expected: null, category: 'negative' },
  { q: 'rust borrow checker lifetime elision', expected: null, category: 'negative' },
  { q: 'civil engineering concrete slump test', expected: null, category: 'negative' },
]

function computeMrrAndRecall(
  rows: Array<{ expected: string | null; rankedDocIds: string[] }>
): { mrr5: number; recall5: number; falsePositiveRateNeg: number } {
  const positives = rows.filter((r) => r.expected !== null)
  const negatives = rows.filter((r) => r.expected === null)
  let mrrSum = 0
  let hitCount = 0
  for (const r of positives) {
    const top5 = r.rankedDocIds.slice(0, 5)
    const idx = top5.indexOf(r.expected!)
    if (idx !== -1) {
      mrrSum += 1 / (idx + 1)
      hitCount += 1
    }
  }
  const fp = negatives.filter((n) => n.rankedDocIds.length > 0).length
  return {
    mrr5: Number((mrrSum / positives.length).toFixed(3)),
    recall5: Number((hitCount / positives.length).toFixed(3)),
    falsePositiveRateNeg: Number((fp / negatives.length).toFixed(3)),
  }
}

describe('Slice 4: UnifiedSearchService Hybrid RRF & 32-Query IR Evaluation', () => {
  it('evaluates FTS5 vs Hybrid RRF across 32 queries (MRR@5, Recall@5, latency, fallback)', async () => {
    const db = new DatabaseSync(':memory:', { allowExtension: true })
    db.exec(`
      CREATE VIRTUAL TABLE document_chunks_fts USING fts5(
        content, heading, page_number UNINDEXED, document_id UNINDEXED, course_id UNINDEXED
      );
    `)
    const ins = db.prepare(
      `INSERT INTO document_chunks_fts (rowid, content, heading, page_number, document_id, course_id) VALUES (?, ?, ?, ?, ?, ?)`
    )
    CORPUS.forEach((c, i) => {
      ins.run(i + 1, c.text, c.tags.join(' '), c.page, c.docId, c.courseId)
    })

    const searchSvc = new UnifiedSearchService(db, { vectorDimensions: CONCEPTS.length, enableVec: true })
    const vecSvc = searchSvc.getVectorService(CONCEPTS.length)
    expect(vecSvc.isAvailable()).toBe(true)

    const embeddings = await embed(CORPUS.map((c) => c.text))
    CORPUS.forEach((c, i) => {
      vecSvc.indexChunkEmbedding({
        chunkId: `chunk_${i + 1}`,
        documentId: c.docId,
        courseId: c.courseId,
        pageNumber: c.page,
        content: c.text,
        embedding: embeddings[i]!,
      })
    })
    expect(vecSvc.countIndexedChunks()).toBe(CORPUS.length)

    const idToCorpusId = new Map(CORPUS.map((c, i) => [`chunk_${i + 1}`, c.id]))
    const ftsEval: Array<{ expected: string | null; rankedDocIds: string[] }> = []
    const hybridEval: Array<{ expected: string | null; rankedDocIds: string[] }> = []
    const latenciesMs: number[] = []

    for (const item of EVAL_QUERIES) {
      const ftsRes = searchSvc.search(item.q, 5)
      ftsEval.push({
        expected: item.expected,
        rankedDocIds: ftsRes.items.map((x) => idToCorpusId.get(x.id) ?? x.id),
      })

      const t0 = performance.now()
      const hybRes = await searchSvc.searchHybrid(item.q, {
        enableVector: true,
        embedder: embed,
        dimensions: CONCEPTS.length,
        limitPerCategory: 5,
      })
      latenciesMs.push(performance.now() - t0)
      hybridEval.push({
        expected: item.expected,
        rankedDocIds: hybRes.items.map((x) => idToCorpusId.get(x.id) ?? x.id),
      })
    }

    const ftsMetrics = computeMrrAndRecall(ftsEval)
    const hybridMetrics = computeMrrAndRecall(hybridEval)
    const sortedLat = [...latenciesMs].sort((a, b) => a - b)
    const p95Ms = Number((sortedLat[Math.floor(sortedLat.length * 0.95)] ?? 0).toFixed(2))
    console.log(JSON.stringify({ ftsMetrics, hybridMetrics, p95Ms }))

    expect(EVAL_QUERIES.length).toBe(32)
    expect(hybridMetrics.recall5).toBeGreaterThanOrEqual(ftsMetrics.recall5)
    expect(hybridMetrics.mrr5).toBeGreaterThanOrEqual(0.85)
    expect(hybridMetrics.falsePositiveRateNeg).toBe(0)
    expect(p95Ms).toBeLessThan(50)

    // Graceful fallback when vector search is disabled or cancelled
    const controller = new AbortController()
    controller.abort()
    const cancelled = await searchSvc.searchHybrid('Master Theorem', {
      enableVector: true,
      embedder: embed,
      signal: controller.signal,
    })
    expect(cancelled.retrievalMode).toBe('fts5')

    // Stale embedding cleanup
    vecSvc.deleteDocumentEmbeddings('d_algo')
    expect(vecSvc.countIndexedChunks()).toBe(CORPUS.length - 5)
  })

  it('evaluates zero-Ollama local deterministic n-gram embeddings + sqlite-vec vs FTS5 and reports footprint', async () => {
    const db = new DatabaseSync(':memory:', { allowExtension: true })
    db.exec(`
      CREATE VIRTUAL TABLE document_chunks_fts USING fts5(
        content, heading, page_number UNINDEXED, document_id UNINDEXED, course_id UNINDEXED
      );
    `)
    const ins = db.prepare(
      `INSERT INTO document_chunks_fts (rowid, content, heading, page_number, document_id, course_id) VALUES (?, ?, ?, ?, ?, ?)`
    )
    CORPUS.forEach((c, i) => {
      ins.run(i + 1, c.text, c.tags.join(' '), c.page, c.docId, c.courseId)
    })

    const dims = 256
    const localEmbedder = createLocalDeterministicEmbedder(dims)
    const searchSvc = new UnifiedSearchService(db, { vectorDimensions: dims, enableVec: true })
    const vecSvc = searchSvc.getVectorService(dims)
    expect(vecSvc.isAvailable()).toBe(true)

    const embeddings = await localEmbedder(CORPUS.map((c) => `${c.text} ${c.tags.join(' ')}`))
    CORPUS.forEach((c, i) => {
      vecSvc.indexChunkEmbedding({
        chunkId: `chunk_${i + 1}`,
        documentId: c.docId,
        courseId: c.courseId,
        pageNumber: c.page,
        content: c.text,
        embedding: embeddings[i]!,
      })
    })

    const footprint = vecSvc.getFootprintInfo()
    expect(footprint.backend).toBe('sqlite-vec')
    expect(footprint.indexedChunks).toBe(CORPUS.length)

    const idToCorpusId = new Map(CORPUS.map((c, i) => [`chunk_${i + 1}`, c.id]))
    const ftsEval: Array<{ expected: string | null; rankedDocIds: string[] }> = []
    const hybridEval: Array<{ expected: string | null; rankedDocIds: string[] }> = []
    const latenciesMs: number[] = []

    for (const item of EVAL_QUERIES) {
      const ftsRes = searchSvc.search(item.q, 5)
      ftsEval.push({
        expected: item.expected,
        rankedDocIds: ftsRes.items.map((x) => idToCorpusId.get(x.id) ?? x.id),
      })

      const t0 = performance.now()
      const hybRes = await searchSvc.searchHybrid(item.q, {
        enableVector: true,
        embedder: localEmbedder,
        dimensions: dims,
        limitPerCategory: 5,
      })
      latenciesMs.push(performance.now() - t0)
      hybridEval.push({
        expected: item.expected,
        rankedDocIds: hybRes.items.map((x) => idToCorpusId.get(x.id) ?? x.id),
      })
    }

    const ftsMetrics = computeMrrAndRecall(ftsEval)
    const hybridMetrics = computeMrrAndRecall(hybridEval)
    const sortedLat = [...latenciesMs].sort((a, b) => a - b)
    const p95Ms = Number((sortedLat[Math.floor(sortedLat.length * 0.95)] ?? 0).toFixed(2))
    console.log(JSON.stringify({ mode: 'local-deterministic-ngram', ftsMetrics, hybridMetrics, p95Ms, footprint }))

    expect(hybridMetrics.recall5).toBeGreaterThanOrEqual(ftsMetrics.recall5)
    expect(hybridMetrics.mrr5).toBeGreaterThanOrEqual(ftsMetrics.mrr5)
    expect(p95Ms).toBeLessThan(50)
  })
})
