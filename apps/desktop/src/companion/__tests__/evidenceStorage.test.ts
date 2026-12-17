import { describe, it, expect, beforeEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { SqliteEvidenceStorage } from '../evidenceStorage.js'

describe('SqliteEvidenceStorage', () => {
  let db: DatabaseSync
  let store: SqliteEvidenceStorage

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    store = new SqliteEvidenceStorage(db)
  })

  it('deduplicates repeated events via dedupKey', async () => {
    const first = await store.recordAbility({
      id: 'ev_1',
      skillId: 'linked-lists',
      skillName: 'Linked Lists',
      domain: 'CSE',
      evidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
      assistanceLevel: 0,
      outcome: 'PASS',
      sourceKind: 'ASSESSMENT',
      artifactRef: 'quiz_1',
      dedupKey: 'quiz_1:linked-lists',
      verifiedAt: '2026-12-17T00:00:00Z',
    })
    const dup = await store.recordAbility({
      id: 'ev_2',
      skillId: 'linked-lists',
      skillName: 'Linked Lists',
      domain: 'CSE',
      evidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
      assistanceLevel: 0,
      outcome: 'PASS',
      sourceKind: 'ASSESSMENT',
      artifactRef: 'quiz_1',
      dedupKey: 'quiz_1:linked-lists',
      verifiedAt: '2026-12-17T00:01:00Z',
    })
    expect(first.inserted).toBe(true)
    expect(dup.inserted).toBe(false)
    expect(dup.id).toBe('ev_1')
    expect((await store.listAbilities('linked-lists')).length).toBe(1)
  })

  it('keeps verifiedLevel separate from reversible user overrides', async () => {
    await store.recordAbility({
      id: 'ev_a',
      skillId: 'thermodynamics',
      skillName: 'Thermodynamics',
      domain: 'Mechanical',
      evidenceLevel: 'GUIDED_SOLVED',
      assistanceLevel: 2,
      outcome: 'PASS',
      sourceKind: 'TUTOR',
      artifactRef: 'sess_1',
      verifiedAt: '2026-12-17T00:00:00Z',
    })

    const ov = await store.recordOverride({
      skillId: 'thermodynamics',
      overriddenLevel: 'EXPOSED',
      reason: 'Need to re-study entropy derivation',
    })

    let summaries = await store.listSkillEvidenceSummaries()
    expect(summaries[0].verifiedLevel).toBe('GUIDED_SOLVED')
    expect(summaries[0].effectiveLevel).toBe('EXPOSED')
    expect(summaries[0].activeOverride?.id).toBe(ov.id)

    await store.revertOverride(ov.id)
    summaries = await store.listSkillEvidenceSummaries()
    expect(summaries[0].effectiveLevel).toBe('GUIDED_SOLVED')
    expect(summaries[0].activeOverride).toBeNull()
  })

  it('detects crutch velocity when assisted passes mask delayed unassisted failures', async () => {
    for (let i = 0; i < 2; i++) {
      await store.recordAbility({
        id: `ev_assist_${i}`,
        skillId: 'recursion',
        skillName: 'Recursion',
        domain: 'CSE',
        evidenceLevel: 'GUIDED_SOLVED',
        assistanceLevel: 2,
        outcome: 'PASS',
        sourceKind: 'TUTOR',
        artifactRef: `sess_${i}`,
        verifiedAt: '2026-12-10T00:00:00Z',
      })
    }
    await store.recordAbility({
      id: 'ev_fail_delayed',
      skillId: 'recursion',
      skillName: 'Recursion',
      domain: 'CSE',
      evidenceLevel: 'RETAINED',
      assistanceLevel: 0,
      outcome: 'FAIL',
      sourceKind: 'FLASHCARD',
      artifactRef: 'fc_1',
      delayDaysSinceExposure: 10,
      verifiedAt: '2026-12-17T00:00:00Z',
    })

    const summaries = await store.listSkillEvidenceSummaries()
    expect(summaries[0].crutchVelocityDetected).toBe(true)
    expect(summaries[0].verifiedLevel).toBe('GUIDED_SOLVED')
  })
})
