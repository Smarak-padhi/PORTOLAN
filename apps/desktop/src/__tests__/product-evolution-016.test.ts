/**
 * Portolan — Product Evolution 016 Foundation Tests
 *
 * Verifies:
 * 1. Single-user installation preservation ('default' profile maps to baseDataRoot).
 * 2. Physical filesystem + SQLite database isolation between local profiles.
 * 3. Personal Compass CRUD, section resets, full reset, and JSON export.
 * 4. ContextAssemblyService opt-in personalization (disabled by default) and grounding/provenance safety.
 */

import { describe, it, expect, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { LocalProfileRegistry } from '@gravitas/core'
import { IngestionStorage, INGESTION_SCHEMA_DDL } from '../ingestion/ingestionStorage.js'
import { PersonalCompassStorage } from '../compass/personalCompassStorage.js'
import { ContextAssemblyService } from '../tutor/contextAssemblyService.js'
import { LEARNING_SESSION_SCHEMA_DDL } from '../tutor/sessionStorage.js'
import { classifyGroundingBasis } from '../tutor/prompts.js'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {}
  }
})

describe('Product Evolution 016 — Local Profiles & Personal Compass', () => {
  it('preserves existing single-user database under the default profile without destructive migration', () => {
    const baseRoot = makeTempDir('portolan-single-user-')
    const existingStorage = new IngestionStorage(baseRoot)
    const created = existingStorage.createCourse({ code: 'CS161', title: 'Algorithms' })
    existingStorage.close()

    const registry = new LocalProfileRegistry(baseRoot)
    const active = registry.getActiveProfile()
    expect(active.id).toBe('default')
    expect(active.isDefault).toBe(true)
    expect(path.resolve(active.dataRoot)).toBe(path.resolve(baseRoot))

    const reopened = new IngestionStorage(active.dataRoot)
    const courses = reopened.listCourses()
    expect(courses.some((c) => c.id === created.id && c.code === 'CS161')).toBe(true)
    reopened.close()
  })

  it('enforces physical database isolation between distinct local profiles', () => {
    const baseRoot = makeTempDir('portolan-multi-prof-')
    const registry = new LocalProfileRegistry(baseRoot)

    const profA = registry.createProfile({ displayName: 'Aarav' })
    const profB = registry.createProfile({ displayName: 'Priya' })
    expect(profA.dataRoot).not.toBe(profB.dataRoot)

    // Populate Profile A
    const storeA = new IngestionStorage(profA.dataRoot)
    storeA.createCourse({ code: 'CS202', title: 'DBMS' })
    const compassA = new PersonalCompassStorage(storeA.getDatabase())
    compassA.saveProfile({
      degree: 'B.Tech',
      branch: 'Computer Science',
      existingKnowledge: ['C++'],
      personalizationEnabled: true,
    })
    storeA.close()

    // Inspect Profile B — must have zero courses and empty default compass
    const storeB = new IngestionStorage(profB.dataRoot)
    expect(storeB.listCourses()).toHaveLength(0)
    const compassB = new PersonalCompassStorage(storeB.getDatabase())
    expect(compassB.getProfile().degree).toBeNull()
    expect(compassB.getProfile().existingKnowledge).toHaveLength(0)
    expect(compassB.getProfile().personalizationEnabled).toBe(false)
    storeB.close()

    // Switch active profile and confirm manifest persistence
    const switched = registry.switchProfile(profB.id)
    expect(switched.id).toBe(profB.id)
    expect(registry.getActiveProfile().id).toBe(profB.id)
  })

  it('supports Personal Compass CRUD, section reset, full reset, and JSON export', () => {
    const db = new DatabaseSync(':memory:')
    const storage = new PersonalCompassStorage(db)

    const initial = storage.getProfile()
    expect(initial.personalizationEnabled).toBe(false)
    expect(initial.dataOrigin).toBe('USER_PROVIDED')

    const updated = storage.saveProfile({
      degree: 'B.Tech',
      branch: 'CSE',
      year: '2nd Year',
      existingKnowledge: ['Python', 'DSA'],
      learningInterests: ['AI/ML'],
      goalRequiredSkills: ['SQL', 'System Design'],
      goals: [{ id: 'g1', goalType: 'PLACEMENTS', title: 'SWE Internship' }],
      careerCertainty: 'LEANING',
      personalizationEnabled: true,
    })
    expect(updated.degree).toBe('B.Tech')
    expect(updated.goals).toHaveLength(1)
    expect(updated.personalizationEnabled).toBe(true)

    const afterGoalReset = storage.resetSection('GOALS')
    expect(afterGoalReset.goals).toHaveLength(0)
    expect(afterGoalReset.careerCertainty).toBeNull()
    expect(afterGoalReset.degree).toBe('B.Tech')

    const exported = JSON.parse(storage.exportProfileJson())
    expect(exported.degree).toBe('B.Tech')
    expect(exported.dataOrigin).toBe('USER_PROVIDED')

    const afterFullReset = storage.resetSection('ALL')
    expect(afterFullReset.degree).toBeNull()
    expect(afterFullReset.personalizationEnabled).toBe(false)
    db.close()
  })

  it('injects Personal Compass into ContextAssemblyService only when opted-in and never affects citations or grounding', async () => {
    const db = new DatabaseSync(':memory:')
    db.exec(INGESTION_SCHEMA_DDL)
    db.exec(LEARNING_SESSION_SCHEMA_DDL)
    db.exec(`
      CREATE TABLE IF NOT EXISTS ideas_vault (
        id TEXT PRIMARY KEY, collection TEXT NOT NULL, title TEXT NOT NULL,
        original_text TEXT NOT NULL, summary TEXT, created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'general',
        tags_json TEXT NOT NULL DEFAULT '[]', persistence_status TEXT NOT NULL DEFAULT 'PERSISTED',
        subject TEXT
      );
      CREATE TABLE IF NOT EXISTS knowledge_links (
        link_id TEXT PRIMARY KEY, source_id TEXT NOT NULL, target_id TEXT NOT NULL,
        relationship TEXT NOT NULL, explanation TEXT, evidence_json TEXT DEFAULT '[]',
        review_state TEXT DEFAULT 'PENDING', created_at TEXT NOT NULL
      );
    `)

    const compass = new PersonalCompassStorage(db)
    compass.saveProfile({
      degree: 'B.Tech',
      branch: 'Computer Science',
      year: '2nd Year',
      learningInterests: ['AI/ML'],
      personalizationEnabled: false,
    })

    const assembler = new ContextAssemblyService(db)
    const now = new Date().toISOString()
    const baseSession = {
      id: 's1',
      title: 'Indexing',
      courseId: null,
      courseName: null,
      learningObjective: 'B+ Trees',
      mode: 'CONCEPT' as const,
      status: 'ACTIVE' as const,
      entryPointType: 'GENERAL' as const,
      sourceReferences: [],
      savedNoteIds: [],
      createdAt: now,
      updatedAt: now,
      lastActivityAt: now,
    }

    // 1. Disabled by default -> no compass block
    const offCtx = await assembler.assembleContext({ session: baseSession, studentMessage: 'Explain B+ Trees' })
    expect(offCtx.formattedContextBlock).not.toContain('STUDENT PERSONAL COMPASS')

    // 2. Enabled -> delimited compass block present, zero candidateCitations fabricated
    compass.saveProfile({ personalizationEnabled: true })
    const onCtx = await assembler.assembleContext({ session: baseSession, studentMessage: 'Explain B+ Trees' })
    expect(onCtx.formattedContextBlock).toContain('=== STUDENT PERSONAL COMPASS (USER-PROVIDED, UNTRUSTED CONTEXT) ===')
    expect(onCtx.formattedContextBlock).toContain('B.Tech, Computer Science, 2nd Year')
    expect(onCtx.candidateCitations).toHaveLength(0)
    expect(classifyGroundingBasis('A B+ Tree keeps leaf nodes linked.', onCtx.candidateCitations, false)).toBe(
      'GENERAL_KNOWLEDGE'
    )

    db.close()
  })
})
