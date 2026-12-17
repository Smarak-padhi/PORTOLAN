import { describe, expect, it } from 'vitest'
import { SQL_EXERCISES } from '@portolan/domain'
import type { SqlExercise } from '@portolan/domain'
import {
  SQL_RUNNER_MAX_ROWS,
  runSqlPracticeExercise,
  validateStudentSql,
} from '../sqlPracticeRunner.js'

describe('Local SQL Practice Runner (Section 15)', () => {
  it('passes reference solutions for all >= 10 SQL_EXERCISES in isolated :memory: DBs', () => {
    expect(SQL_EXERCISES.length).toBeGreaterThanOrEqual(10)

    for (const exercise of SQL_EXERCISES) {
      const result = runSqlPracticeExercise(exercise, exercise.referenceSql)
      expect(result.ok, `${exercise.id} error: ${result.error ?? ''}`).toBe(true)
      expect(result.passed, `${exercise.id} failed referenceSql`).toBe(true)
      expect(result.truncated).toBe(false)
      expect(result.queryPlanNotes.length).toBeGreaterThan(0)
    }
  })

  it('fails deterministically when a valid query returns wrong rows or wrong order', () => {
    const orderedExercise = SQL_EXERCISES.find((e) => e.id === 'sql-select-filter')!
    const wrongOrderResult = runSqlPracticeExercise(
      orderedExercise,
      'SELECT code, credits FROM courses WHERE is_active = 1 AND credits >= 3 ORDER BY code ASC;'
    )
    expect(wrongOrderResult.ok).toBe(true)
    expect(wrongOrderResult.passed).toBe(false)
  })

  it('rejects ATTACH, DETACH, PRAGMA, VACUUM, LOAD_EXTENSION, DDL/DML, and multi-statement injection', () => {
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

      const result = runSqlPracticeExercise(baseExercise, sql)
      expect(result.ok).toBe(false)
      expect(result.passed).toBe(false)
      expect(result.error).toBeTruthy()
    }
  })

  it('allows string literals containing SQL keywords inside a valid SELECT', () => {
    const baseExercise = SQL_EXERCISES[0]
    const safeQuery = "SELECT code, credits FROM courses WHERE code != 'ATTACH' AND is_active = 1 AND credits >= 3 ORDER BY credits DESC, code ASC;"
    const result = runSqlPracticeExercise(baseExercise, safeQuery)
    expect(result.ok).toBe(true)
    expect(result.passed).toBe(true)
  })

  it('bounds returned rows to SQL_RUNNER_MAX_ROWS (<= 200) and marks truncated', () => {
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

    const result = runSqlPracticeExercise(largeExercise, 'SELECT n FROM nums ORDER BY n ASC;')
    expect(result.ok).toBe(true)
    expect(result.truncated).toBe(true)
    expect(result.rowCount).toBe(SQL_RUNNER_MAX_ROWS)
    expect(result.passed).toBe(false)
  })
})
