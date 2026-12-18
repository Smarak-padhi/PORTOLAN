import { describe, expect, it } from 'vitest'
import { SQL_EXERCISES } from '@portolan/domain'
import type { SqlExercise } from '@portolan/domain'
import {
  SQL_RUNNER_DEFAULT_TIMEOUT_MS,
  SQL_RUNNER_MAX_ROWS,
  SQL_RUNNER_MAX_TIMEOUT_MS,
  runSqlPracticeExercise,
  validateStudentSql,
} from '../sqlPracticeRunner.js'

describe('Local SQL Practice Runner (Section 15)', () => {
  it('passes reference solutions for all >= 10 SQL_EXERCISES in isolated :memory: DBs', async () => {
    expect(SQL_EXERCISES.length).toBeGreaterThanOrEqual(10)

    for (const exercise of SQL_EXERCISES) {
      const result = await runSqlPracticeExercise(exercise, exercise.referenceSql)
      expect(result.ok, `${exercise.id} error: ${result.error ?? ''}`).toBe(true)
      expect(result.passed, `${exercise.id} failed referenceSql`).toBe(true)
      expect(result.truncated).toBe(false)
      expect(result.timedOut).toBe(false)
      expect(result.queryPlanNotes.length).toBeGreaterThan(0)
    }
  })

  it('fails deterministically when a valid query returns wrong rows or wrong order', async () => {
    const orderedExercise = SQL_EXERCISES.find((e) => e.id === 'sql-select-filter')!
    const wrongOrderResult = await runSqlPracticeExercise(
      orderedExercise,
      'SELECT code, credits FROM courses WHERE is_active = 1 AND credits >= 3 ORDER BY code ASC;'
    )
    expect(wrongOrderResult.ok).toBe(true)
    expect(wrongOrderResult.passed).toBe(false)
  })

  it('rejects ATTACH, DETACH, PRAGMA, VACUUM, LOAD_EXTENSION, DDL/DML, and multi-statement injection', async () => {
    const baseExercise = SQL_EXERCISES[0]
    const dangerousQueries = [
      "ATTACH DATABASE 'user.db' AS stolen;",
      'DETACH DATABASE main;',
      'PRAGMA table_info(courses);',
      'VACUUM;',
      "SELECT load_extension('evil.dll');",
      'SELECT * FROM courses; DROP TABLE courses;',
      'DELETE FROM courses WHERE id = 1;',
      'INSERT INTO courses VALUES (99, "X", 1, 1);',
    ]

    for (const sql of dangerousQueries) {
      const validation = validateStudentSql(sql)
      expect(validation.valid, `Expected rejection for: ${sql}`).toBe(false)

      const result = await runSqlPracticeExercise(baseExercise, sql)
      expect(result.ok).toBe(false)
      expect(result.passed).toBe(false)
      expect(result.error).toBeTruthy()
    }
  })

  it('allows string literals containing SQL keywords inside a valid SELECT', async () => {
    const baseExercise = SQL_EXERCISES[0]
    const safeQuery = "SELECT code, credits FROM courses WHERE code != 'ATTACH' AND is_active = 1 AND credits >= 3 ORDER BY credits DESC, code ASC;"
    const result = await runSqlPracticeExercise(baseExercise, safeQuery)
    expect(result.ok).toBe(true)
    expect(result.passed).toBe(true)
  })

  it('bounds returned rows to SQL_RUNNER_MAX_ROWS (<= 200) and marks truncated', async () => {
    const largeExercise: SqlExercise = {
      id: 'sql-large-bound-test',
      title: 'Large Result Bound',
      difficulty: 'FOUNDATIONAL',
      schemaSql: 'CREATE TABLE nums (n INTEGER PRIMARY KEY);',
      seedSql: `
        WITH RECURSIVE cnt(x) AS (
          SELECT 1 UNION ALL SELECT x + 1 FROM cnt WHERE x < 300
        )
        INSERT INTO nums (n) SELECT x FROM cnt;
      `,
      prompt: 'Return all numbers.',
      referenceSql: 'SELECT n FROM nums ORDER BY n ASC;',
      expectedRows: [{ n: 1 }],
      expectedConcepts: ['SELECT'],
      sampleSolutionOutline: 'SELECT n FROM nums;',
      commonPitfalls: [],
    }

    const result = await runSqlPracticeExercise(largeExercise, 'SELECT n FROM nums ORDER BY n ASC;')
    expect(result.ok).toBe(true)
    expect(result.truncated).toBe(true)
    expect(result.rowCount).toBe(SQL_RUNNER_MAX_ROWS)
    expect(result.passed).toBe(false)
  })

  it('rejects pragma_* table-valued functions and bounds infinite recursive CTEs', async () => {
    const baseExercise = SQL_EXERCISES[0]
    const pragmaFnResult = await runSqlPracticeExercise(
      baseExercise,
      "SELECT * FROM pragma_table_info('courses');"
    )
    expect(pragmaFnResult.ok).toBe(false)
    expect(pragmaFnResult.error).toContain('PRAGMA')

    const infiniteCteResult = await runSqlPracticeExercise(
      baseExercise,
      'WITH RECURSIVE cnt(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM cnt) SELECT x FROM cnt;'
    )
    expect(infiniteCteResult.ok).toBe(true)
    expect(infiniteCteResult.truncated).toBe(true)
    expect(infiniteCteResult.rowCount).toBe(SQL_RUNNER_MAX_ROWS)
    expect(infiniteCteResult.passed).toBe(false)
  })

  it('allows double-quoted identifiers containing keywords and enforces output byte bounds', async () => {
    const baseExercise = SQL_EXERCISES[0]
    const quotedIdentResult = await runSqlPracticeExercise(
      baseExercise,
      'SELECT code AS "attach", credits FROM courses WHERE is_active = 1;'
    )
    expect(quotedIdentResult.ok).toBe(true)

    const wideExercise: SqlExercise = {
      id: 'sql-wide-byte-bound-test',
      title: 'Wide Output Byte Bound',
      difficulty: 'FOUNDATIONAL',
      schemaSql: 'CREATE TABLE blobs (id INTEGER PRIMARY KEY, payload TEXT);',
      seedSql: `
        WITH RECURSIVE cnt(x) AS (
          SELECT 1 UNION ALL SELECT x + 1 FROM cnt WHERE x < 10
        )
        INSERT INTO blobs (id, payload) SELECT x, printf('%.*c', 12000, 'a') FROM cnt;
      `,
      prompt: 'Return payloads.',
      referenceSql: 'SELECT id, payload FROM blobs;',
      expectedRows: [{ id: 1, payload: 'a' }],
      expectedConcepts: ['SELECT'],
      sampleSolutionOutline: 'SELECT id, payload FROM blobs;',
      commonPitfalls: [],
    }
    const wideResult = await runSqlPracticeExercise(wideExercise, 'SELECT id, payload FROM blobs;')
    expect(wideResult.ok).toBe(true)
    expect(wideResult.truncated).toBe(true)
    expect(wideResult.passed).toBe(false)
  })

  it('terminates an adversarial infinite recursive CTE aggregation via worker timeout without blocking the main event loop', async () => {
    expect(SQL_RUNNER_DEFAULT_TIMEOUT_MS).toBe(1500)
    expect(SQL_RUNNER_MAX_TIMEOUT_MS).toBe(5000)

    const baseExercise = SQL_EXERCISES[0]
    const adversarialSql =
      'WITH RECURSIVE r(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM r) SELECT count(*) FROM r;'

    // Verify main thread event loop stays responsive while worker spins
    let ticks = 0
    const tickInterval = setInterval(() => {
      ticks += 1
    }, 25)

    const start = Date.now()
    const result = await runSqlPracticeExercise(baseExercise, adversarialSql, {
      timeoutMs: 250,
    })
    const elapsed = Date.now() - start
    clearInterval(tickInterval)

    expect(result.ok).toBe(false)
    expect(result.passed).toBe(false)
    expect(result.timedOut).toBe(true)
    expect(result.error).toContain('timed out')
    expect(elapsed).toBeLessThan(2000)
    expect(ticks).toBeGreaterThanOrEqual(2)
  })

  it('terminates an active recursive CTE worker immediately when AbortSignal fires', async () => {
    const baseExercise = SQL_EXERCISES[0]
    const adversarialSql =
      'WITH RECURSIVE r(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM r) SELECT count(*) FROM r;'
    const controller = new AbortController()

    setTimeout(() => controller.abort(), 80)

    const start = Date.now()
    const result = await runSqlPracticeExercise(baseExercise, adversarialSql, {
      timeoutMs: 4000,
      signal: controller.signal,
    })
    const elapsed = Date.now() - start

    expect(result.ok).toBe(false)
    expect(result.passed).toBe(false)
    expect(result.timedOut).toBe(false)
    expect(result.aborted).toBe(true)
    expect(elapsed).toBeLessThan(1500)
  })

  it('returns aborted immediately when given an already-aborted AbortSignal', async () => {
    const baseExercise = SQL_EXERCISES[0]
    const controller = new AbortController()
    controller.abort()

    const result = await runSqlPracticeExercise(baseExercise, baseExercise.referenceSql, {
      signal: controller.signal,
    })
    expect(result.ok).toBe(false)
    expect(result.passed).toBe(false)
    expect(result.aborted).toBe(true)
  })
})
