import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { FlashcardService } from '../flashcardService.js'

describe('FlashcardService (ts-fsrs + SQLite)', () => {
  let db: DatabaseSync
  let service: FlashcardService

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    service = new FlashcardService(db)
  })

  afterEach(() => {
    db.close()
  })

  it('creates, lists, and deletes flashcards with SQLite persistence', () => {
    const created = service.createFlashcard({
      front: 'What is the time complexity of binary search?',
      back: 'O(log n)',
      subject: 'Algorithms',
      sourcePage: 12,
    })

    expect(created.id).toMatch(/^fc_/)
    expect(created.subject).toBe('Algorithms')
    expect(created.sourcePage).toBe(12)
    expect(created.reps).toBe(0)

    const all = service.listFlashcards({ subject: 'Algorithms' })
    expect(all).toHaveLength(1)
    expect(all[0].front).toContain('binary search')

    expect(service.deleteFlashcard(created.id)).toBe(true)
    expect(service.listFlashcards()).toHaveLength(0)
  })

  it('schedules next review intervals using FSRS ratings and logs reviews', () => {
    const card = service.createFlashcard({
      front: 'Define ACID in databases',
      back: 'Atomicity, Consistency, Isolation, Durability',
      subject: 'Databases',
    })

    const now = new Date('2026-12-17T10:00:00.000Z')
    const easyRes = service.reviewFlashcard(card.id, 'easy', now)

    expect(easyRes.card.reps).toBe(1)
    expect(easyRes.scheduledDays).toBeGreaterThanOrEqual(1)
    expect(new Date(easyRes.nextDueAt).getTime()).toBeGreaterThan(now.getTime())

    const reviewCount = db.prepare(`SELECT COUNT(*) as c FROM flashcard_reviews WHERE flashcard_id = ?`).get(card.id) as { c: number }
    expect(reviewCount.c).toBe(1)

    // No longer due immediately
    expect(service.listDueFlashcards(now)).toHaveLength(0)
  })
})
