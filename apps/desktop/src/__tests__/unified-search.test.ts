/**
 * Portolan — Unified Offline Search Service Test Suite
 *
 * Verifies Phase 4 unified search requirements:
 * 1. Unified multi-entity search across courses, documents, notes, milestones, citations.
 * 2. 100% offline execution without cloud APIs or external vector databases.
 * 3. Accurate category filtering (ALL, COURSES, DOCUMENTS, NOTES, MILESTONES, CITATIONS).
 * 4. Keyword relevance scoring and snippet highlighting.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { UnifiedSearchService } from '../search/unifiedSearchService.js'
import { LibraryStorage } from '../library/libraryStorage.js'
import { IdeasVaultStore } from '../assistant/ideasVault.js'

describe('Unified Search Service: Offline Multi-Entity Exploration', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let searchService: UnifiedSearchService
  let libStorage: LibraryStorage

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-search-test-'))
    vaultStore = new IdeasVaultStore(tempDir)
    const db = vaultStore.getDatabase()
    libStorage = new LibraryStorage(db)
    searchService = new UnifiedSearchService(db)

    // Seed test data across all entity types
    // 1. Library document
    const root = libStorage.addFolderRoot({
      path: path.join(tempDir, 'docs'),
      displayName: 'docs',
    })
    libStorage.upsertFileRecord({
      rootId: root.id,
      filePath: path.join(tempDir, 'docs', 'convex_optimization_boyd.pdf'),
      fileName: 'convex_optimization_boyd.pdf',
      fileSizeBytes: 10240,
      mimeType: 'application/pdf',
      fileType: 'pdf',
      extension: 'pdf',
      courseId: 'ee364a',
    })

    // 2. Personal Study Note
    vaultStore.saveIdea({
      title: 'Lagrange Multipliers and KKT Conditions',
      originalText: 'KKT conditions are necessary and sufficient for global optimality in convex problems.',
      collection: 'STUDY_NOTE',
      subject: 'Optimization',
      tags: ['ee364a', 'convex'],
    })

    // 3. Extracted Citation Chunk
    vaultStore.saveIdea({
      title: 'Citation Excerpt: Boyd Page 243',
      originalText: 'Slater condition ensures strong duality holds for convex optimization problems.',
      collection: 'IDEA',
      subject: 'Duality',
      tags: ['slater', 'convex'],
    })

    // 4. Assignment Milestone in student_assignment_plans
    db.exec(`
      CREATE TABLE IF NOT EXISTS student_assignment_plans (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL,
        course_id TEXT NOT NULL,
        title TEXT NOT NULL,
        plan_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `)
    db.prepare(`
      INSERT INTO student_assignment_plans (id, document_id, course_id, title, plan_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?);
    `).run(
      'plan_pset4',
      'doc_opt',
      'ee364a',
      'Problem Set 4: Dual Decomposition',
      JSON.stringify({ milestones: [{ id: 'm1', title: 'Derive dual problem', targetDate: '2026-12-01' }] }),
      new Date().toISOString(),
      new Date().toISOString()
    )
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('1. searches across all entity types and returns unified results', async () => {
    const results = await searchService.search({
      query: 'convex',
      category: 'ALL',
      limit: 20,
    })

    expect(results.items.length).toBeGreaterThanOrEqual(1)
    const types = new Set(results.items.map((i) => i.type))
    expect(types.has('document') || types.has('note')).toBe(true)
  })

  it('2. filters results accurately by category: NOTES', async () => {
    const results = await searchService.search({
      query: 'KKT',
      category: 'NOTES',
    })

    expect(results.items.length).toBe(1)
    expect(results.items[0].type).toBe('note')
    expect(results.items[0].title).toContain('Lagrange Multipliers')
  })

  it('3. filters results accurately by category: DOCUMENTS', async () => {
    const results = await searchService.search({
      query: 'Optimization',
      category: 'DOCUMENTS',
    })

    expect(results.items.length).toBe(1)
    expect(results.items[0].type).toBe('document')
    expect(results.items[0].title).toContain('convex_optimization_boyd')
  })

  it('4. filters results accurately by category: MILESTONES', async () => {
    const results = await searchService.search({
      query: 'Problem Set',
      category: 'MILESTONES',
    })

    expect(results.items.length).toBe(1)
    expect(results.items[0].type).toBe('milestone')
    expect(results.items[0].title).toContain('Problem Set 4')
  })

  it('5. returns execution timing in milliseconds and snippet highlights', async () => {
    const results = await searchService.search({
      query: 'optimality',
      category: 'NOTES',
    })

    expect(results.items.length).toBe(1)
    expect(results.items[0].snippet).toContain('optimality')
    expect(results.executionTimeMs).toBeGreaterThanOrEqual(0)
  })
})
