/**
 * Portolan Local SQL Practice Runner (Desktop Main Process / Node.js)
 *
 * Executes student SQL queries in a fresh, isolated :memory: SQLite database
 * with allowExtension: false per run. Never touches any file-backed user DB.
 */

import { DatabaseSync } from 'node:sqlite'
import type { SqlExercise } from '@portolan/domain'

export const SQL_RUNNER_MAX_ROWS = 200
export const SQL_RUNNER_MAX_OUTPUT_BYTES = 64 * 1024

export interface SqlPracticeRunResult {
  readonly ok: boolean
  readonly passed: boolean
  readonly rows: readonly Readonly<Record<string, unknown>>[]
  readonly rowCount: number
  readonly truncated: boolean
  readonly queryPlanNotes: readonly string[]
  readonly error?: string
  readonly feedbackNotes: readonly string[]
}

const FORBIDDEN_KEYWORDS = [
  'ATTACH',
  'DETACH',
  'PRAGMA',
  'VACUUM',
  'LOAD_EXTENSION',
  'CREATE',
  'DROP',
  'ALTER',
  'INSERT',
  'UPDATE',
  'DELETE',
  'REPLACE',
  'BEGIN',
  'COMMIT',
  'ROLLBACK',
  'SAVEPOINT',
  'RELEASE',
  'REINDEX',
  'ANALYZE',
] as const

/**
 * Strips SQL comments and single-quoted string literals to inspect structural tokens safely.
 */
function stripCommentsAndStrings(sql: string): {
  readonly withoutComments: string
  readonly structuralOnly: string
} {
  let withoutComments = ''
  let structuralOnly = ''
  let i = 0
  const n = sql.length

  while (i < n) {
    const ch = sql[i]
    const next = i + 1 < n ? sql[i + 1] : ''

    // Line comment --
    if (ch === '-' && next === '-') {
      i += 2
      while (i < n && sql[i] !== '\n') i++
      withoutComments += ' '
      structuralOnly += ' '
      continue
    }

    // Block comment /* ... */
    if (ch === '/' && next === '*') {
      i += 2
      while (i + 1 < n && !(sql[i] === '*' && sql[i + 1] === '/')) i++
      i += 2
      withoutComments += ' '
      structuralOnly += ' '
      continue
    }

    // Single-quoted string literal '...'
    if (ch === "'") {
      withoutComments += ch
      structuralOnly += ' '
      i++
      while (i < n) {
        withoutComments += sql[i]
        if (sql[i] === "'" && sql[i + 1] === "'") {
          withoutComments += "'"
          i += 2
          continue
        }
        if (sql[i] === "'") {
          i++
          break
        }
        i++
      }
      continue
    }

    // Double-quoted identifier "..."
    if (ch === '"') {
      withoutComments += ch
      structuralOnly += ' _ident_ '
      i++
      while (i < n) {
        withoutComments += sql[i]
        if (sql[i] === '"' && sql[i + 1] === '"') {
          withoutComments += '"'
          i += 2
          continue
        }
        if (sql[i] === '"') {
          i++
          break
        }
        i++
      }
      continue
    }

    withoutComments += ch
    structuralOnly += ch
    i++
  }

  return { withoutComments: withoutComments.trim(), structuralOnly }
}

export function validateStudentSql(rawSql: string): {
  readonly valid: boolean
  readonly sanitizedSql?: string
  readonly reason?: string
} {
  if (!rawSql || !rawSql.trim()) {
    return { valid: false, reason: 'SQL query is empty.' }
  }

  const { withoutComments, structuralOnly } = stripCommentsAndStrings(rawSql)
  const trimmedStructural = structuralOnly.trim()
  const trimmedClean = withoutComments.replace(/;\s*$/, '').trim()

  if (!trimmedClean) {
    return { valid: false, reason: 'SQL query contains no executable statement.' }
  }

  // Reject multiple statements (any semicolon before the end)
  const structuralWithoutTrailingSemi = trimmedStructural.replace(/;\s*$/, '')
  if (structuralWithoutTrailingSemi.includes(';')) {
    return {
      valid: false,
      reason: 'Multiple SQL statements are not permitted in a single exercise run.',
    }
  }

  // Reject forbidden keywords / functions (including pragma_* table-valued functions)
  if (/\bPRAGMA_[A-Z0-9_]+\b/i.test(structuralWithoutTrailingSemi)) {
    return {
      valid: false,
      reason: 'Forbidden SQL operation detected: PRAGMA table-valued functions are not permitted.',
    }
  }
  for (const kw of FORBIDDEN_KEYWORDS) {
    const pattern = new RegExp(`\\b${kw}\\b`, 'i')
    if (pattern.test(structuralWithoutTrailingSemi)) {
      return {
        valid: false,
        reason: `Forbidden SQL keyword or operation detected: ${kw}. Only read-only SELECT / WITH queries are allowed.`,
      }
    }
  }

  if (!/^(SELECT|WITH)\b/i.test(trimmedClean)) {
    return {
      valid: false,
      reason: 'Student exercise queries must start with SELECT or WITH.',
    }
  }

  return { valid: true, sanitizedSql: trimmedClean }
}

function normalizeValue(val: unknown): unknown {
  if (typeof val === 'number') {
    return Object.is(val, -0) ? 0 : Math.round(val * 1e9) / 1e9
  }
  if (typeof val === 'bigint') {
    return Number(val)
  }
  return val ?? null
}

function canonicalizeRow(row: Readonly<Record<string, unknown>>): string {
  const sortedKeys = Object.keys(row).sort()
  const normalized: Record<string, unknown> = {}
  for (const k of sortedKeys) {
    normalized[k] = normalizeValue(row[k])
  }
  return JSON.stringify(normalized)
}

export function compareRowSets(
  actualRows: readonly Readonly<Record<string, unknown>>[],
  expectedRows: readonly Readonly<Record<string, unknown>>[],
  orderSensitive: boolean
): boolean {
  if (actualRows.length !== expectedRows.length) return false

  const actualCanonical = actualRows.map(canonicalizeRow)
  const expectedCanonical = expectedRows.map(canonicalizeRow)

  if (orderSensitive) {
    return actualCanonical.every((rowStr, idx) => rowStr === expectedCanonical[idx])
  }

  const sortedActual = [...actualCanonical].sort()
  const sortedExpected = [...expectedCanonical].sort()
  return sortedActual.every((rowStr, idx) => rowStr === sortedExpected[idx])
}

export function runSqlPracticeExercise(
  exercise: SqlExercise,
  studentSql: string
): SqlPracticeRunResult {
  const validation = validateStudentSql(studentSql)
  if (!validation.valid || !validation.sanitizedSql) {
    return {
      ok: false,
      passed: false,
      rows: [],
      rowCount: 0,
      truncated: false,
      queryPlanNotes: [],
      error: validation.reason ?? 'Invalid SQL query.',
      feedbackNotes: [validation.reason ?? 'Query rejected by SQL safety validator.'],
    }
  }

  const db = new DatabaseSync(':memory:', { allowExtension: false })
  try {
    // Controlled setup of synthetic exercise schema and seed data
    db.exec(exercise.schemaSql)
    if (exercise.seedSql.trim()) {
      db.exec(exercise.seedSql)
    }

    // Execute student query using bounded iteration to prevent OOM/hangs on large or recursive CTEs
    const stmt = db.prepare(validation.sanitizedSql)
    let boundedRows: Record<string, unknown>[] = []
    let truncated = false
    for (const row of stmt.iterate()) {
      if (boundedRows.length >= SQL_RUNNER_MAX_ROWS) {
        truncated = true
        break
      }
      boundedRows.push({ ...(row as Record<string, unknown>) })
    }

    // Enforce serialized output byte bound
    while (
      boundedRows.length > 0 &&
      Buffer.byteLength(JSON.stringify(boundedRows), 'utf8') > SQL_RUNNER_MAX_OUTPUT_BYTES
    ) {
      boundedRows = boundedRows.slice(0, Math.max(1, Math.floor(boundedRows.length / 2)))
      truncated = true
      if (boundedRows.length === 1 && Buffer.byteLength(JSON.stringify(boundedRows), 'utf8') > SQL_RUNNER_MAX_OUTPUT_BYTES) {
        boundedRows = []
        break
      }
    }

    // Gather EXPLAIN QUERY PLAN notes without overstating optimizer behavior
    const queryPlanNotes: string[] = []
    try {
      const planRows = db
        .prepare(`EXPLAIN QUERY PLAN ${validation.sanitizedSql}`)
        .all() as Array<{ detail?: string }>
      for (const pr of planRows) {
        if (typeof pr.detail === 'string') {
          queryPlanNotes.push(pr.detail)
        }
      }
      queryPlanNotes.push(
        'Note: On small synthetic exercise tables, SQLite’s query planner may choose a full table scan even when an index exists.'
      )
    } catch {
      queryPlanNotes.push('EXPLAIN QUERY PLAN unavailable for this query.')
    }

    const passed =
      !truncated &&
      compareRowSets(
        boundedRows,
        exercise.expectedRows,
        Boolean(exercise.orderSensitive)
      )

    const feedbackNotes: string[] = []
    if (passed) {
      feedbackNotes.push('Output rows match the expected deterministic result set.')
    } else if (truncated) {
      feedbackNotes.push(
        `Result exceeded safety bounds (${SQL_RUNNER_MAX_ROWS} rows / ${SQL_RUNNER_MAX_OUTPUT_BYTES} bytes) and was truncated.`
      )
    } else {
      feedbackNotes.push(
        `Expected ${exercise.expectedRows.length} row(s), got ${boundedRows.length} row(s). Check filtering, joins, column aliases, or ordering.`
      )
    }

    return {
      ok: true,
      passed,
      rows: boundedRows,
      rowCount: boundedRows.length,
      truncated,
      queryPlanNotes,
      feedbackNotes,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      ok: false,
      passed: false,
      rows: [],
      rowCount: 0,
      truncated: false,
      queryPlanNotes: [],
      error: message,
      feedbackNotes: [`SQLite execution error: ${message}`],
    }
  } finally {
    db.close()
  }
}
