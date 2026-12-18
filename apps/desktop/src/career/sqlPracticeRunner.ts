/**
 * Portolan Local SQL Practice Runner (Desktop Main Process / Node.js)
 *
 * Executes student SQL queries inside an isolated worker_threads Worker with a
 * fresh :memory: SQLite database (allowExtension: false) and hard timeout /
 * AbortSignal termination. Never touches any file-backed user DB or blocks the
 * Electron main thread.
 */

import { Worker } from 'node:worker_threads'
import type { SqlExercise } from '@portolan/domain'

export const SQL_RUNNER_MAX_ROWS = 200
export const SQL_RUNNER_MAX_OUTPUT_BYTES = 64 * 1024
export const SQL_RUNNER_DEFAULT_TIMEOUT_MS = 1500
export const SQL_RUNNER_MAX_TIMEOUT_MS = 5000

export interface SqlPracticeRunOptions {
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
}

export interface SqlPracticeRunResult {
  readonly ok: boolean
  readonly passed: boolean
  readonly rows: readonly Readonly<Record<string, unknown>>[]
  readonly rowCount: number
  readonly truncated: boolean
  readonly timedOut?: boolean
  readonly aborted?: boolean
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

const SQL_WORKER_SCRIPT = `
import { parentPort, workerData } from 'node:worker_threads';
import { DatabaseSync } from 'node:sqlite';

const { schemaSql, seedSql, sanitizedSql, maxRows, maxBytes } = workerData;
const db = new DatabaseSync(':memory:', { allowExtension: false });
try {
  db.exec(schemaSql);
  if (seedSql && seedSql.trim()) {
    db.exec(seedSql);
  }

  const stmt = db.prepare(sanitizedSql);
  let boundedRows = [];
  let truncated = false;
  for (const row of stmt.iterate()) {
    if (boundedRows.length >= maxRows) {
      truncated = true;
      break;
    }
    boundedRows.push({ ...row });
  }

  while (
    boundedRows.length > 0 &&
    Buffer.byteLength(JSON.stringify(boundedRows), 'utf8') > maxBytes
  ) {
    boundedRows = boundedRows.slice(0, Math.max(1, Math.floor(boundedRows.length / 2)));
    truncated = true;
    if (
      boundedRows.length === 1 &&
      Buffer.byteLength(JSON.stringify(boundedRows), 'utf8') > maxBytes
    ) {
      boundedRows = [];
      break;
    }
  }

  const queryPlanNotes = [];
  try {
    const planRows = db.prepare('EXPLAIN QUERY PLAN ' + sanitizedSql).all();
    for (const pr of planRows) {
      if (typeof pr.detail === 'string') {
        queryPlanNotes.push(pr.detail);
      }
    }
    queryPlanNotes.push(
      'Note: On small synthetic exercise tables, SQLite’s query planner may choose a full table scan even when an index exists.'
    );
  } catch {
    queryPlanNotes.push('EXPLAIN QUERY PLAN unavailable for this query.');
  }

  parentPort?.postMessage({
    ok: true,
    rows: boundedRows,
    truncated,
    queryPlanNotes,
  });
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  parentPort?.postMessage({
    ok: false,
    error: message,
  });
} finally {
  db.close();
}
`

interface SqlWorkerSuccessMessage {
  readonly ok: true
  readonly rows: Record<string, unknown>[]
  readonly truncated: boolean
  readonly queryPlanNotes: string[]
}

interface SqlWorkerErrorMessage {
  readonly ok: false
  readonly error: string
}

type SqlWorkerMessage = SqlWorkerSuccessMessage | SqlWorkerErrorMessage

function resolveTimeoutMs(requestedTimeoutMs?: number): number {
  if (
    typeof requestedTimeoutMs === 'number' &&
    Number.isFinite(requestedTimeoutMs) &&
    requestedTimeoutMs > 0
  ) {
    return Math.min(SQL_RUNNER_MAX_TIMEOUT_MS, Math.max(1, Math.floor(requestedTimeoutMs)))
  }
  return SQL_RUNNER_DEFAULT_TIMEOUT_MS
}

export async function runSqlPracticeExercise(
  exercise: SqlExercise,
  studentSql: string,
  options?: SqlPracticeRunOptions
): Promise<SqlPracticeRunResult> {
  if (options?.signal?.aborted) {
    return {
      ok: false,
      passed: false,
      rows: [],
      rowCount: 0,
      truncated: false,
      timedOut: false,
      aborted: true,
      queryPlanNotes: [],
      error: 'SQL query execution was cancelled.',
      feedbackNotes: ['SQL query execution was cancelled before starting.'],
    }
  }

  const validation = validateStudentSql(studentSql)
  if (!validation.valid || !validation.sanitizedSql) {
    return {
      ok: false,
      passed: false,
      rows: [],
      rowCount: 0,
      truncated: false,
      timedOut: false,
      queryPlanNotes: [],
      error: validation.reason ?? 'Invalid SQL query.',
      feedbackNotes: [validation.reason ?? 'Query rejected by SQL safety validator.'],
    }
  }

  const timeoutMs = resolveTimeoutMs(options?.timeoutMs)
  const sanitizedSql = validation.sanitizedSql

  return new Promise<SqlPracticeRunResult>((resolve) => {
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const worker = new Worker(SQL_WORKER_SCRIPT, {
      eval: true,
      workerData: {
        schemaSql: exercise.schemaSql,
        seedSql: exercise.seedSql,
        sanitizedSql,
        maxRows: SQL_RUNNER_MAX_ROWS,
        maxBytes: SQL_RUNNER_MAX_OUTPUT_BYTES,
      },
    })

    const cleanup = () => {
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
      if (options?.signal) {
        options.signal.removeEventListener('abort', onAbort)
      }
    }

    const settle = (result: SqlPracticeRunResult) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(result)
    }

    const onAbort = () => {
      if (settled) return
      void worker.terminate().catch(() => {})
      settle({
        ok: false,
        passed: false,
        rows: [],
        rowCount: 0,
        truncated: false,
        timedOut: false,
        aborted: true,
        queryPlanNotes: [],
        error: 'SQL query execution was cancelled.',
        feedbackNotes: ['SQL query execution was cancelled via AbortSignal.'],
      })
    }

    if (options?.signal) {
      if (options.signal.aborted) {
        onAbort()
        return
      }
      options.signal.addEventListener('abort', onAbort, { once: true })
    }

    timer = setTimeout(() => {
      if (settled) return
      void worker.terminate().catch(() => {})
      settle({
        ok: false,
        passed: false,
        rows: [],
        rowCount: 0,
        truncated: false,
        timedOut: true,
        queryPlanNotes: [],
        error: `SQL query timed out after ${timeoutMs} ms and was terminated.`,
        feedbackNotes: [
          `Query exceeded the ${timeoutMs} ms execution time limit and was terminated.`,
        ],
      })
    }, timeoutMs)

    worker.on('message', (msg: SqlWorkerMessage) => {
      if (msg.ok === false) {
        const errMsg = msg as SqlWorkerErrorMessage
        settle({
          ok: false,
          passed: false,
          rows: [],
          rowCount: 0,
          truncated: false,
          timedOut: false,
          queryPlanNotes: [],
          error: errMsg.error,
          feedbackNotes: [`SQLite execution error: ${errMsg.error}`],
        })
        return
      }

      const okMsg = msg as SqlWorkerSuccessMessage
      const passed =
        !okMsg.truncated &&
        compareRowSets(
          okMsg.rows,
          exercise.expectedRows,
          Boolean(exercise.orderSensitive)
        )

      const feedbackNotes: string[] = []
      if (passed) {
        feedbackNotes.push('Output rows match the expected deterministic result set.')
      } else if (okMsg.truncated) {
        feedbackNotes.push(
          `Result exceeded safety bounds (${SQL_RUNNER_MAX_ROWS} rows / ${SQL_RUNNER_MAX_OUTPUT_BYTES} bytes) and was truncated.`
        )
      } else {
        feedbackNotes.push(
          `Expected ${exercise.expectedRows.length} row(s), got ${okMsg.rows.length} row(s). Check filtering, joins, column aliases, or ordering.`
        )
      }

      settle({
        ok: true,
        passed,
        rows: okMsg.rows,
        rowCount: okMsg.rows.length,
        truncated: okMsg.truncated,
        timedOut: false,
        queryPlanNotes: okMsg.queryPlanNotes,
        feedbackNotes,
      })
    })

    worker.on('error', (err) => {
      const message = err instanceof Error ? err.message : String(err)
      settle({
        ok: false,
        passed: false,
        rows: [],
        rowCount: 0,
        truncated: false,
        timedOut: false,
        queryPlanNotes: [],
        error: message,
        feedbackNotes: [`SQLite worker error: ${message}`],
      })
    })

    worker.on('exit', (code) => {
      if (!settled && code !== 0) {
        settle({
          ok: false,
          passed: false,
          rows: [],
          rowCount: 0,
          truncated: false,
          timedOut: false,
          queryPlanNotes: [],
          error: `SQLite worker exited unexpectedly with code ${code}.`,
          feedbackNotes: [`SQLite worker exited unexpectedly with code ${code}.`],
        })
      }
    })
  })
}
