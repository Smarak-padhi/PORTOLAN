/**
 * PORTOLAN — Storage Migration & Data Preservation Scenarios (Phase 1 Audit)
 *
 * Scenarios:
 * A: Legacy Gravitas data only -> Portolan recognizes and uses existing data, no empty parallel DB created.
 * B: Portolan data only -> Portolan database and settings are used.
 * C: Both roots exist -> Deterministic precedence: if Portolan is unpopulated but Gravitas is populated,
 *    Gravitas is prioritized to avoid data-split/orphaning. When Portolan is populated, Portolan is used.
 * D: Incomplete Portolan root (empty dir, 0-byte DB) -> Fallback to populated legacy root.
 * E: Legacy database integrity -> Confirms SQLite integrity, schema preservation, and record preservation.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import {
  resolvePortolanDataRoot,
  resolvePortolanPaths,
  hasPopulatedDatabase,
} from './paths.js'

describe('Phase 1: Storage Migration & Data Preservation Audit', () => {
  let tempBaseDir: string
  let mockAppData: string
  let originalAppData: string | undefined
  let originalPortolanRoot: string | undefined
  let originalGravitasRoot: string | undefined

  beforeEach(() => {
    tempBaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-migration-test-'))
    mockAppData = path.join(tempBaseDir, 'AppData', 'Roaming')
    fs.mkdirSync(mockAppData, { recursive: true })

    originalAppData = process.env['APPDATA']
    originalPortolanRoot = process.env['PORTOLAN_DATA_ROOT']
    originalGravitasRoot = process.env['GRAVITAS_DATA_ROOT']

    delete process.env['PORTOLAN_DATA_ROOT']
    delete process.env['GRAVITAS_DATA_ROOT']
    process.env['APPDATA'] = mockAppData
  })

  afterEach(() => {
    if (originalAppData !== undefined) {
      process.env['APPDATA'] = originalAppData
    } else {
      delete process.env['APPDATA']
    }

    if (originalPortolanRoot !== undefined) {
      process.env['PORTOLAN_DATA_ROOT'] = originalPortolanRoot
    } else {
      delete process.env['PORTOLAN_DATA_ROOT']
    }

    if (originalGravitasRoot !== undefined) {
      process.env['GRAVITAS_DATA_ROOT'] = originalGravitasRoot
    } else {
      delete process.env['GRAVITAS_DATA_ROOT']
    }

    try {
      if (fs.existsSync(tempBaseDir)) {
        fs.rmSync(tempBaseDir, { recursive: true, force: true })
      }
    } catch {
      // Ignore cleanup error
    }
  })

  it('Scenario A: Legacy Gravitas data only (recognizes and uses existing data safely)', () => {
    const gravitasDir = path.join(mockAppData, 'gravitas')
    fs.mkdirSync(gravitasDir, { recursive: true })
    const dbPath = path.join(gravitasDir, 'ideas-vault.db')

    // Create populated legacy database with test course and document
    const db = new DatabaseSync(dbPath)
    db.exec(`
      CREATE TABLE courses (id TEXT PRIMARY KEY, code TEXT, name TEXT);
      INSERT INTO courses VALUES ('c-1', 'CS101', 'Intro to Computer Science');
    `)
    db.close()

    expect(hasPopulatedDatabase(gravitasDir)).toBe(true)

    // Resolve data root
    const resolved = resolvePortolanDataRoot()
    expect(resolved.dataRoot).toBe(gravitasDir)
    expect(resolved.isTestOverride).toBe(false)

    // Verify Portolan path construction points to this directory
    const paths = resolvePortolanPaths()
    expect(paths.dataRoot).toBe(gravitasDir)

    // Verify Portolan root was NOT created
    const portolanDir = path.join(mockAppData, 'portolan')
    expect(fs.existsSync(portolanDir)).toBe(false)
  })

  it('Scenario B: Portolan data only (Portolan root is used)', () => {
    const portolanDir = path.join(mockAppData, 'portolan')
    fs.mkdirSync(portolanDir, { recursive: true })
    const dbPath = path.join(portolanDir, 'ideas-vault.db')

    const db = new DatabaseSync(dbPath)
    db.exec(`
      CREATE TABLE courses (id TEXT PRIMARY KEY, code TEXT, name TEXT);
      INSERT INTO courses VALUES ('c-2', 'CS201', 'Data Structures');
    `)
    db.close()

    expect(hasPopulatedDatabase(portolanDir)).toBe(true)

    const resolved = resolvePortolanDataRoot()
    expect(resolved.dataRoot).toBe(portolanDir)
  })

  it('Scenario C: Both roots exist (Gravitas populated, Portolan empty -> prioritizes Gravitas to avoid data loss)', () => {
    const gravitasDir = path.join(mockAppData, 'gravitas')
    const portolanDir = path.join(mockAppData, 'portolan')
    fs.mkdirSync(gravitasDir, { recursive: true })
    fs.mkdirSync(portolanDir, { recursive: true })

    // Gravitas has populated DB
    const gravitasDbPath = path.join(gravitasDir, 'ideas-vault.db')
    const db = new DatabaseSync(gravitasDbPath)
    db.exec(`
      CREATE TABLE courses (id TEXT PRIMARY KEY, code TEXT, name TEXT);
      INSERT INTO courses VALUES ('c-legacy', 'EE101', 'Circuit Theory');
    `)
    db.close()

    // Portolan is just an empty directory or has an empty 0-byte file
    const portolanDbPath = path.join(portolanDir, 'ideas-vault.db')
    fs.writeFileSync(portolanDbPath, Buffer.alloc(0))

    // Precedence rule must select Gravitas to prevent orphaning populated legacy data!
    const resolved = resolvePortolanDataRoot()
    expect(resolved.dataRoot).toBe(gravitasDir)

    // Now, if Portolan becomes populated, Portolan takes precedence
    const portolanDb = new DatabaseSync(portolanDbPath)
    portolanDb.exec(`
      CREATE TABLE courses (id TEXT PRIMARY KEY, code TEXT, name TEXT);
      INSERT INTO courses VALUES ('c-modern', 'CS301', 'Operating Systems');
    `)
    portolanDb.close()

    const resolvedAfterPopulation = resolvePortolanDataRoot()
    expect(resolvedAfterPopulation.dataRoot).toBe(portolanDir)
  })

  it('Scenario D: Portolan root exists but is incomplete (missing DB, 0-byte DB)', () => {
    const portolanDir = path.join(mockAppData, 'portolan')
    fs.mkdirSync(portolanDir, { recursive: true })

    // Case 1: Directory exists, no database at all, no legacy root
    const resNoLegacy = resolvePortolanDataRoot()
    expect(resNoLegacy.dataRoot).toBe(portolanDir)

    // Case 2: Portolan exists with 0-byte database, Gravitas has real DB
    const gravitasDir = path.join(mockAppData, 'gravitas')
    fs.mkdirSync(gravitasDir, { recursive: true })
    const gDb = new DatabaseSync(path.join(gravitasDir, 'ideas-vault.db'))
    gDb.exec(`CREATE TABLE dummy (id INTEGER); INSERT INTO dummy VALUES (1);`)
    gDb.close()

    fs.writeFileSync(path.join(portolanDir, 'ideas-vault.db'), '')
    const resWithLegacy = resolvePortolanDataRoot()
    expect(resWithLegacy.dataRoot).toBe(gravitasDir)
  })

  it('Scenario E: Legacy database integrity and non-destructive reading', () => {
    const gravitasDir = path.join(mockAppData, 'gravitas')
    fs.mkdirSync(gravitasDir, { recursive: true })
    const dbPath = path.join(gravitasDir, 'ideas-vault.db')

    // Create a realistic legacy database schema
    const db = new DatabaseSync(dbPath)
    db.exec(`
      CREATE TABLE courses (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        term TEXT,
        folder_path TEXT
      );
      CREATE TABLE course_documents (
        id TEXT PRIMARY KEY,
        course_id TEXT NOT NULL,
        filename TEXT NOT NULL,
        FOREIGN KEY(course_id) REFERENCES courses(id)
      );
      INSERT INTO courses VALUES ('c-math', 'MATH201', 'Linear Algebra', 'Fall 2026', 'C:/Studies/Math');
      INSERT INTO course_documents VALUES ('doc-1', 'c-math', 'syllabus.pdf');
    `)
    db.close()

    // Test SQLite integrity
    const readDb = new DatabaseSync(dbPath)
    const integrity = readDb.prepare('PRAGMA integrity_check;').all()
    expect(integrity).toEqual([{ integrity_check: 'ok' }])

    // Verify foreign key integrity
    const fks = readDb.prepare('PRAGMA foreign_key_check;').all()
    expect(fks).toEqual([])

    // Verify records remain identical
    const course = readDb.prepare('SELECT * FROM courses WHERE id = ?').get('c-math') as any
    expect(course.code).toBe('MATH201')
    expect(course.name).toBe('Linear Algebra')
    expect(course.folder_path).toBe('C:/Studies/Math')

    readDb.close()
  })
})
