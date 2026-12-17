import type { DatabaseSync } from 'node:sqlite'
import { createEmptyCard, fsrs, Rating, State, type Card, type Grade } from 'ts-fsrs'
import type {
  AssistanceLevel,
  ComplexityObservation,
  DsaAttemptRecord,
  DsaDifficulty,
  ExternalPlatformId,
  ExternalProblemLink,
  MistakeCategory,
  ProgrammingLanguageId,
} from '@portolan/domain'

export interface DsaReviewRecord {
  problemId: string
  title: string
  stability: number
  difficulty: number
  elapsedDays: number
  scheduledDays: number
  reps: number
  lapses: number
  state: number
  lastReview: string | null
  due: string
}

export interface DsaMistakeObservation {
  category: MistakeCategory
  count: number
  lastSeenAt: string
  lastProblemId: string
}

export interface DsaDisclosureRecord {
  problemId: string
  maxAssistanceLevel: AssistanceLevel
  hintsRevealed: number
  solutionRevealed: boolean
  updatedAt: string
}

export class SqliteDsaStorage {
  private readonly scheduler = fsrs()

  constructor(private readonly db: DatabaseSync) {
    this.ensureSchema()
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS dsa_drafts (
        problem_id TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS dsa_attempts (
        id TEXT PRIMARY KEY,
        problem_id TEXT NOT NULL,
        topic_id TEXT NOT NULL,
        language TEXT NOT NULL,
        code TEXT NOT NULL,
        passed INTEGER NOT NULL,
        passed_count INTEGER NOT NULL,
        total_count INTEGER NOT NULL,
        assistance_level INTEGER NOT NULL,
        duration_ms INTEGER NOT NULL,
        detected_mistakes_json TEXT NOT NULL,
        complexity_category TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_dsa_attempts_problem ON dsa_attempts(problem_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS dsa_reviews (
        problem_id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        stability REAL NOT NULL,
        difficulty REAL NOT NULL,
        elapsed_days INTEGER NOT NULL,
        scheduled_days INTEGER NOT NULL,
        reps INTEGER NOT NULL,
        lapses INTEGER NOT NULL,
        state INTEGER NOT NULL,
        last_review TEXT,
        due TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS dsa_mistakes (
        category TEXT PRIMARY KEY,
        count INTEGER NOT NULL,
        last_seen_at TEXT NOT NULL,
        last_problem_id TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS dsa_external_links (
        id TEXT PRIMARY KEY,
        platform TEXT NOT NULL,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        topic_id TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        notes TEXT,
        user_solution_code TEXT,
        self_reported_status TEXT NOT NULL,
        provenance_origin TEXT NOT NULL,
        due_at TEXT NOT NULL,
        stability REAL NOT NULL,
        difficulty_fsrs REAL NOT NULL,
        reps INTEGER NOT NULL,
        lapses INTEGER NOT NULL,
        state INTEGER NOT NULL,
        last_review_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS dsa_disclosures (
        problem_id TEXT PRIMARY KEY,
        max_assistance_level INTEGER NOT NULL DEFAULT 0,
        hints_revealed INTEGER NOT NULL DEFAULT 0,
        solution_revealed INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );
    `)
  }

  saveDraft(problemId: string, code: string): void {
    const now = new Date().toISOString()
    this.db
      .prepare(
        `INSERT INTO dsa_drafts (problem_id, code, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(problem_id) DO UPDATE SET code = excluded.code, updated_at = excluded.updated_at`
      )
      .run(problemId, code, now)
  }

  getDraft(problemId: string): string | null {
    const row = this.db
      .prepare('SELECT code FROM dsa_drafts WHERE problem_id = ?')
      .get(problemId) as { code: string } | undefined
    return row?.code ?? null
  }

  deleteDraft(problemId: string): void {
    this.db.prepare('DELETE FROM dsa_drafts WHERE problem_id = ?').run(problemId)
  }

  recordAttempt(attempt: DsaAttemptRecord): void {
    this.db
      .prepare(
        `INSERT INTO dsa_attempts
          (id, problem_id, topic_id, language, code, passed, passed_count, total_count, assistance_level, duration_ms, detected_mistakes_json, complexity_category, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        attempt.id,
        attempt.problemId,
        attempt.topicId,
        attempt.language,
        attempt.code,
        attempt.passed ? 1 : 0,
        attempt.passedCount,
        attempt.totalCount,
        attempt.assistanceLevel,
        attempt.durationMs,
        JSON.stringify(attempt.detectedMistakes),
        attempt.complexityCategory ?? null,
        attempt.createdAt
      )

    for (const cat of attempt.detectedMistakes) {
      this.db
        .prepare(
          `INSERT INTO dsa_mistakes (category, count, last_seen_at, last_problem_id)
           VALUES (?, 1, ?, ?)
           ON CONFLICT(category) DO UPDATE SET
             count = dsa_mistakes.count + 1,
             last_seen_at = excluded.last_seen_at,
             last_problem_id = excluded.last_problem_id`
        )
        .run(cat, attempt.createdAt, attempt.problemId)
    }
  }

  listAttempts(problemId?: string): DsaAttemptRecord[] {
    const rows = (problemId
      ? this.db
          .prepare('SELECT * FROM dsa_attempts WHERE problem_id = ? ORDER BY created_at DESC LIMIT 50')
          .all(problemId)
      : this.db
          .prepare('SELECT * FROM dsa_attempts ORDER BY created_at DESC LIMIT 100')
          .all()) as Array<Record<string, unknown>>

    return rows.map((r) => ({
      id: String(r.id),
      problemId: String(r.problem_id),
      topicId: String(r.topic_id),
      language: String(r.language) as ProgrammingLanguageId,
      code: String(r.code),
      passed: Number(r.passed) === 1,
      passedCount: Number(r.passed_count),
      totalCount: Number(r.total_count),
      assistanceLevel: Number(r.assistance_level) as AssistanceLevel,
      durationMs: Number(r.duration_ms),
      detectedMistakes: JSON.parse(String(r.detected_mistakes_json || '[]')) as MistakeCategory[],
      complexityCategory: (r.complexity_category as ComplexityObservation['heuristicCategory']) ?? undefined,
      createdAt: String(r.created_at),
    }))
  }

  listMistakes(): DsaMistakeObservation[] {
    const rows = this.db
      .prepare('SELECT * FROM dsa_mistakes ORDER BY count DESC, last_seen_at DESC')
      .all() as Array<Record<string, unknown>>
    return rows.map((r) => ({
      category: String(r.category) as MistakeCategory,
      count: Number(r.count),
      lastSeenAt: String(r.last_seen_at),
      lastProblemId: String(r.last_problem_id),
    }))
  }

  scheduleFsrsReview(problemId: string, title: string, grade: 1 | 2 | 3 | 4, now = new Date()): DsaReviewRecord {
    const existing = this.db
      .prepare('SELECT * FROM dsa_reviews WHERE problem_id = ?')
      .get(problemId) as Record<string, unknown> | undefined

    const baseCard: Card = existing
      ? {
          due: new Date(String(existing.due)),
          stability: Number(existing.stability),
          difficulty: Number(existing.difficulty),
          scheduled_days: Number(existing.scheduled_days),
          reps: Number(existing.reps),
          lapses: Number(existing.lapses),
          state: Number(existing.state) as State,
          last_review: existing.last_review ? new Date(String(existing.last_review)) : undefined,
          learning_steps: 0,
        }
      : createEmptyCard(now)

    const fsrsGrade: Grade =
      grade === 1 ? Rating.Again : grade === 2 ? Rating.Hard : grade === 3 ? Rating.Good : Rating.Easy

    const result = this.scheduler.next(baseCard, now, fsrsGrade)
    const next = result.card
    const dueIso = next.due.toISOString()
    const lastIso = next.last_review ? next.last_review.toISOString() : now.toISOString()

    this.db
      .prepare(
        `INSERT INTO dsa_reviews
          (problem_id, title, stability, difficulty, elapsed_days, scheduled_days, reps, lapses, state, last_review, due)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(problem_id) DO UPDATE SET
           title = excluded.title,
           stability = excluded.stability,
           difficulty = excluded.difficulty,
           elapsed_days = excluded.elapsed_days,
           scheduled_days = excluded.scheduled_days,
           reps = excluded.reps,
           lapses = excluded.lapses,
           state = excluded.state,
           last_review = excluded.last_review,
           due = excluded.due`
      )
      .run(
        problemId,
        title,
        Number(next.stability ?? 0),
        Number(next.difficulty ?? 0),
        0,
        Number(next.scheduled_days ?? 0),
        Number(next.reps ?? 0),
        Number(next.lapses ?? 0),
        Number(next.state ?? 0),
        lastIso,
        dueIso
      )

    return {
      problemId,
      title,
      stability: Number(next.stability ?? 0),
      difficulty: Number(next.difficulty ?? 0),
      elapsedDays: 0,
      scheduledDays: Number(next.scheduled_days ?? 0),
      reps: Number(next.reps ?? 0),
      lapses: Number(next.lapses ?? 0),
      state: Number(next.state ?? 0),
      lastReview: lastIso,
      due: dueIso,
    }
  }

  getDueReviews(asOfIso = new Date().toISOString()): Array<{ problemId: string; title: string; dueAt: string }> {
    const rows = this.db
      .prepare('SELECT problem_id, title, due FROM dsa_reviews WHERE due <= ? ORDER BY due ASC LIMIT 25')
      .all(asOfIso) as Array<Record<string, unknown>>
    return rows.map((r) => ({
      problemId: String(r.problem_id),
      title: String(r.title),
      dueAt: String(r.due),
    }))
  }

  listAllReviews(): DsaReviewRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM dsa_reviews ORDER BY due ASC')
      .all() as Array<Record<string, unknown>>
    return rows.map((r) => ({
      problemId: String(r.problem_id),
      title: String(r.title),
      stability: Number(r.stability),
      difficulty: Number(r.difficulty),
      elapsedDays: Number(r.elapsed_days),
      scheduledDays: Number(r.scheduled_days),
      reps: Number(r.reps),
      lapses: Number(r.lapses),
      state: Number(r.state),
      lastReview: r.last_review ? String(r.last_review) : null,
      due: String(r.due),
    }))
  }

  saveExternalLink(link: ExternalProblemLink): void {
    this.db
      .prepare(
        `INSERT INTO dsa_external_links
          (id, platform, title, url, topic_id, difficulty, notes, user_solution_code, self_reported_status, provenance_origin, due_at, stability, difficulty_fsrs, reps, lapses, state, last_review_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           platform = excluded.platform,
           title = excluded.title,
           url = excluded.url,
           topic_id = excluded.topic_id,
           difficulty = excluded.difficulty,
           notes = excluded.notes,
           user_solution_code = excluded.user_solution_code,
           self_reported_status = excluded.self_reported_status,
           provenance_origin = excluded.provenance_origin,
           due_at = excluded.due_at,
           stability = excluded.stability,
           difficulty_fsrs = excluded.difficulty_fsrs,
           reps = excluded.reps,
           lapses = excluded.lapses,
           state = excluded.state,
           last_review_at = excluded.last_review_at`
      )
      .run(
        link.id,
        link.platform,
        link.title,
        link.url,
        link.topicId,
        link.difficulty,
        link.notes ?? null,
        link.userSolutionCode ?? null,
        link.selfReportedStatus,
        link.provenanceOrigin,
        link.dueAt,
        link.stability,
        link.difficultyFsrs,
        link.reps,
        link.lapses,
        link.state,
        link.lastReviewAt,
        link.createdAt
      )
  }

  listExternalLinks(): ExternalProblemLink[] {
    const rows = this.db
      .prepare('SELECT * FROM dsa_external_links ORDER BY created_at DESC')
      .all() as Array<Record<string, unknown>>
    return rows.map((r) => ({
      id: String(r.id),
      platform: r.platform as ExternalPlatformId,
      title: String(r.title),
      url: String(r.url),
      topicId: String(r.topic_id),
      difficulty: r.difficulty as DsaDifficulty,
      notes: r.notes ? String(r.notes) : undefined,
      userSolutionCode: r.user_solution_code ? String(r.user_solution_code) : undefined,
      selfReportedStatus: r.self_reported_status as ExternalProblemLink['selfReportedStatus'],
      provenanceOrigin: r.provenance_origin as ExternalProblemLink['provenanceOrigin'],
      dueAt: String(r.due_at),
      stability: Number(r.stability),
      difficultyFsrs: Number(r.difficulty_fsrs),
      reps: Number(r.reps),
      lapses: Number(r.lapses),
      state: Number(r.state),
      lastReviewAt: r.last_review_at ? String(r.last_review_at) : null,
      createdAt: String(r.created_at),
    }))
  }

  deleteExternalLink(id: string): void {
    this.db.prepare('DELETE FROM dsa_external_links WHERE id = ?').run(id)
  }

  recordDisclosure(params: {
    problemId: string
    assistanceLevel: AssistanceLevel
    hintsRevealed?: number
    solutionRevealed?: boolean
    updatedAt?: string
  }): DsaDisclosureRecord {
    const now = params.updatedAt ?? new Date().toISOString()
    const hints = Math.max(0, Math.round(params.hintsRevealed ?? 0))
    const sol = params.solutionRevealed ? 1 : 0
    const level = params.solutionRevealed ? 3 : params.assistanceLevel

    this.db
      .prepare(
        `INSERT INTO dsa_disclosures (problem_id, max_assistance_level, hints_revealed, solution_revealed, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(problem_id) DO UPDATE SET
           max_assistance_level = MAX(dsa_disclosures.max_assistance_level, excluded.max_assistance_level),
           hints_revealed = MAX(dsa_disclosures.hints_revealed, excluded.hints_revealed),
           solution_revealed = MAX(dsa_disclosures.solution_revealed, excluded.solution_revealed),
           updated_at = excluded.updated_at`
      )
      .run(params.problemId, level, hints, sol, now)

    return this.getDisclosure(params.problemId)!
  }

  getDisclosure(problemId: string): DsaDisclosureRecord | null {
    const row = this.db
      .prepare('SELECT * FROM dsa_disclosures WHERE problem_id = ?')
      .get(problemId) as Record<string, unknown> | undefined
    if (!row) return null
    return {
      problemId: String(row.problem_id),
      maxAssistanceLevel: Number(row.max_assistance_level) as AssistanceLevel,
      hintsRevealed: Number(row.hints_revealed),
      solutionRevealed: Number(row.solution_revealed) === 1,
      updatedAt: String(row.updated_at),
    }
  }

  getRetentionDelayDays(problemId: string, now = new Date()): number {
    const rev = this.db
      .prepare('SELECT last_review FROM dsa_reviews WHERE problem_id = ?')
      .get(problemId) as { last_review: string | null } | undefined
    const att = this.db
      .prepare('SELECT MIN(created_at) AS first_attempt_at FROM dsa_attempts WHERE problem_id = ?')
      .get(problemId) as { first_attempt_at: string | null } | undefined

    const timestamps: number[] = []
    if (rev?.last_review) {
      const t = Date.parse(rev.last_review)
      if (!Number.isNaN(t)) timestamps.push(t)
    }
    if (att?.first_attempt_at) {
      const t = Date.parse(att.first_attempt_at)
      if (!Number.isNaN(t)) timestamps.push(t)
    }
    if (timestamps.length === 0) return 0
    const earliestMs = Math.min(...timestamps)
    return Math.max(0, Math.floor((now.getTime() - earliestMs) / 86_400_000))
  }
}
