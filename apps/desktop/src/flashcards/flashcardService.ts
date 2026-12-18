/**
 * Portolan — FSRS Spaced-Repetition Flashcard Service
 *
 * Persists flashcards and review logs in SQLite and schedules intervals
 * deterministically using the MIT-licensed ts-fsrs scheduler.
 */

import crypto from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { fsrs, createEmptyCard, Rating, State, type Card, type Grade } from 'ts-fsrs'

export type FlashcardRating = 'again' | 'hard' | 'good' | 'easy'

export interface FlashcardRecord {
  readonly id: string
  readonly front: string
  readonly back: string
  readonly subject: string
  readonly courseId: string | null
  readonly sourceDocumentId: string | null
  readonly sourcePage: number | null
  readonly dueAt: string
  readonly stability: number
  readonly difficulty: number
  readonly elapsedDays: number
  readonly scheduledDays: number
  readonly reps: number
  readonly lapses: number
  readonly state: number
  readonly lastReviewAt: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export interface CreateFlashcardInput {
  readonly front: string
  readonly back: string
  readonly subject?: string
  readonly courseId?: string | null
  readonly sourceDocumentId?: string | null
  readonly sourcePage?: number | null
}

export interface EditFlashcardInput {
  readonly front?: string
  readonly back?: string
  readonly subject?: string
}

export interface FlashcardReviewResult {
  readonly card: FlashcardRecord
  readonly scheduledDays: number
  readonly nextDueAt: string
}

export const FLASHCARD_SCHEMA_DDL = `
  CREATE TABLE IF NOT EXISTS flashcards (
    id TEXT PRIMARY KEY,
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT 'General',
    course_id TEXT,
    source_document_id TEXT,
    source_page INTEGER,
    due_at TEXT NOT NULL,
    stability REAL NOT NULL DEFAULT 0,
    difficulty REAL NOT NULL DEFAULT 0,
    elapsed_days INTEGER NOT NULL DEFAULT 0,
    scheduled_days INTEGER NOT NULL DEFAULT 0,
    reps INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    state INTEGER NOT NULL DEFAULT 0,
    last_review_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_flashcards_due ON flashcards(due_at);
  CREATE INDEX IF NOT EXISTS idx_flashcards_subject ON flashcards(subject);

  CREATE TABLE IF NOT EXISTS flashcard_reviews (
    id TEXT PRIMARY KEY,
    flashcard_id TEXT NOT NULL,
    rating TEXT NOT NULL,
    reviewed_at TEXT NOT NULL,
    scheduled_days INTEGER NOT NULL,
    FOREIGN KEY (flashcard_id) REFERENCES flashcards(id) ON DELETE CASCADE
  );
`

const RATING_MAP: Record<FlashcardRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
}

export class FlashcardService {
  private readonly scheduler = fsrs()

  constructor(private readonly db: DatabaseSync) {
    this.db.exec(FLASHCARD_SCHEMA_DDL)
  }

  public createFlashcard(input: CreateFlashcardInput): FlashcardRecord {
    const front = input.front.trim()
    const back = input.back.trim()
    if (!front || !back) {
      throw new Error('Flashcard front and back are required.')
    }

    const now = new Date()
    const nowIso = now.toISOString()
    const empty = createEmptyCard(now)
    const id = `fc_${crypto.randomUUID().slice(0, 12)}`
    const subject = (input.subject || 'General').trim() || 'General'

    this.db
      .prepare(
        `INSERT INTO flashcards (
          id, front, back, subject, course_id, source_document_id, source_page,
          due_at, stability, difficulty, elapsed_days, scheduled_days, reps, lapses, state,
          last_review_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        front,
        back,
        subject,
        input.courseId ?? null,
        input.sourceDocumentId ?? null,
        input.sourcePage ?? null,
        empty.due.toISOString(),
        Number(empty.stability ?? 0),
        Number(empty.difficulty ?? 0),
        0,
        Number(empty.scheduled_days ?? 0),
        Number(empty.reps ?? 0),
        Number(empty.lapses ?? 0),
        Number(empty.state ?? 0),
        null,
        nowIso,
        nowIso
      )

    return this.getFlashcard(id)!
  }

  public getFlashcard(id: string): FlashcardRecord | null {
    const row = this.db.prepare(`SELECT * FROM flashcards WHERE id = ?`).get(id) as
      | Record<string, unknown>
      | undefined
    return row ? this.mapRow(row) : null
  }

  public listFlashcards(filter?: { subject?: string; courseId?: string }): FlashcardRecord[] {
    const conditions: string[] = []
    const params: string[] = []
    if (filter?.subject) {
      conditions.push('subject = ?')
      params.push(filter.subject)
    }
    if (filter?.courseId) {
      conditions.push('course_id = ?')
      params.push(filter.courseId)
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const rows = this.db
      .prepare(`SELECT * FROM flashcards ${where} ORDER BY due_at ASC, created_at DESC`)
      .all(...params) as Record<string, unknown>[]
    return rows.map((r) => this.mapRow(r))
  }

  public listDueFlashcards(asOf: Date = new Date()): FlashcardRecord[] {
    const rows = this.db
      .prepare(`SELECT * FROM flashcards WHERE due_at <= ? ORDER BY due_at ASC`)
      .all(asOf.toISOString()) as Record<string, unknown>[]
    return rows.map((r) => this.mapRow(r))
  }

  public reviewFlashcard(id: string, rating: FlashcardRating, now: Date = new Date()): FlashcardReviewResult {
    const existing = this.getFlashcard(id)
    if (!existing) {
      throw new Error(`Flashcard not found: ${id}`)
    }

    const card: Card = {
      due: new Date(existing.dueAt),
      stability: existing.stability,
      difficulty: existing.difficulty,
      scheduled_days: existing.scheduledDays,
      learning_steps: 0,
      reps: existing.reps,
      lapses: existing.lapses,
      state: existing.state as State,
      last_review: existing.lastReviewAt ? new Date(existing.lastReviewAt) : undefined,
    }

    const grade = RATING_MAP[rating]
    const scheduling = this.scheduler.repeat(card, now)
    const nextCard = scheduling[grade].card
    const nowIso = now.toISOString()
    const nextDueIso = nextCard.due.toISOString()

    this.db
      .prepare(
        `UPDATE flashcards
         SET due_at = ?, stability = ?, difficulty = ?, elapsed_days = ?, scheduled_days = ?,
             reps = ?, lapses = ?, state = ?, last_review_at = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        nextDueIso,
        Number(nextCard.stability ?? 0),
        Number(nextCard.difficulty ?? 0),
        0,
        Number(nextCard.scheduled_days ?? 0),
        Number(nextCard.reps ?? 0),
        Number(nextCard.lapses ?? 0),
        Number(nextCard.state ?? 0),
        nowIso,
        nowIso,
        id
      )

    this.db
      .prepare(
        `INSERT INTO flashcard_reviews (id, flashcard_id, rating, reviewed_at, scheduled_days)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(`fcr_${crypto.randomUUID().slice(0, 12)}`, id, rating, nowIso, Number(nextCard.scheduled_days ?? 0))

    return {
      card: this.getFlashcard(id)!,
      scheduledDays: Number(nextCard.scheduled_days ?? 0),
      nextDueAt: nextDueIso,
    }
  }

  public editFlashcard(id: string, input: EditFlashcardInput): FlashcardRecord {
    const existing = this.getFlashcard(id)
    if (!existing) {
      throw new Error(`Flashcard not found: ${id}`)
    }
    const front = input.front !== undefined ? input.front.trim() : existing.front
    const back = input.back !== undefined ? input.back.trim() : existing.back
    if (!front || !back) {
      throw new Error('Flashcard front and back are required.')
    }
    const subject =
      input.subject !== undefined
        ? input.subject.trim() || 'General'
        : existing.subject
    const nowIso = new Date().toISOString()

    this.db
      .prepare(
        `UPDATE flashcards
         SET front = ?, back = ?, subject = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(front, back, subject, nowIso, id)

    return this.getFlashcard(id)!
  }

  public deleteFlashcard(id: string): boolean {
    const res = this.db.prepare(`DELETE FROM flashcards WHERE id = ?`).run(id)
    return Number(res.changes ?? 0) > 0
  }

  private mapRow(row: Record<string, unknown>): FlashcardRecord {
    return {
      id: String(row.id),
      front: String(row.front),
      back: String(row.back),
      subject: String(row.subject),
      courseId: row.course_id ? String(row.course_id) : null,
      sourceDocumentId: row.source_document_id ? String(row.source_document_id) : null,
      sourcePage: row.source_page !== null && row.source_page !== undefined ? Number(row.source_page) : null,
      dueAt: String(row.due_at),
      stability: Number(row.stability),
      difficulty: Number(row.difficulty),
      elapsedDays: Number(row.elapsed_days),
      scheduledDays: Number(row.scheduled_days),
      reps: Number(row.reps),
      lapses: Number(row.lapses),
      state: Number(row.state),
      lastReviewAt: row.last_review_at ? String(row.last_review_at) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }
  }
}
