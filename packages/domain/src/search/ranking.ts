/**
 * Pure Search Ranking Utilities (BM25 / FTS5 + Vector Reciprocal Rank Fusion)
 *
 * Zero Node/SQLite/Electron dependencies so ranking can be unit-tested and reused anywhere.
 */

export interface RankedSearchItem {
  readonly id: string
  readonly score: number
  readonly source: 'fts5' | 'vector' | 'hybrid'
}

/**
 * Combines keyword (FTS5) and semantic (vector) ranked lists using Reciprocal Rank Fusion (RRF).
 */
export function reciprocalRankFusion(
  ftsIds: readonly string[],
  vectorIds: readonly string[],
  options: { k?: number; ftsWeight?: number; vectorWeight?: number } = {}
): RankedSearchItem[] {
  const k = options.k ?? 60
  const ftsWeight = options.ftsWeight ?? 1.0
  const vectorWeight = options.vectorWeight ?? 1.0

  const scores = new Map<string, { score: number; hasFts: boolean; hasVec: boolean }>()

  ftsIds.forEach((id, idx) => {
    const rrf = ftsWeight / (k + idx + 1)
    const prev = scores.get(id)
    scores.set(id, {
      score: (prev?.score ?? 0) + rrf,
      hasFts: true,
      hasVec: prev?.hasVec ?? false,
    })
  })

  vectorIds.forEach((id, idx) => {
    const rrf = vectorWeight / (k + idx + 1)
    const prev = scores.get(id)
    scores.set(id, {
      score: (prev?.score ?? 0) + rrf,
      hasFts: prev?.hasFts ?? false,
      hasVec: true,
    })
  })

  return Array.from(scores.entries())
    .map(([id, entry]) => ({
      id,
      score: entry.score,
      source: (entry.hasFts && entry.hasVec ? 'hybrid' : entry.hasFts ? 'fts5' : 'vector') as
        | 'fts5'
        | 'vector'
        | 'hybrid',
    }))
    .sort((a, b) => b.score - a.score)
}
