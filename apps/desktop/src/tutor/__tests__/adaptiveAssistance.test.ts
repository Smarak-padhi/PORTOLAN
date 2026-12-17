import { describe, it, expect, vi, beforeEach } from 'vitest'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs/promises'
import { IngestionStorage } from '../../ingestion/ingestionStorage.js'
import { SocraticTutorEngine } from '../tutorEngine.js'
import { SqliteEvidenceStorage } from '../../companion/evidenceStorage.js'

describe('Slice 5: Adaptive Assistance Ladder & Independent Practice Mode', () => {
  let tempRoot = ''
  let storage: IngestionStorage
  let engine: SocraticTutorEngine
  let mockComplete: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'portolan-adapt-tutor-'))
    storage = new IngestionStorage(tempRoot)
    mockComplete = vi.fn().mockResolvedValue('Here is the full worked explanation.')
    engine = new SocraticTutorEngine(storage, { complete: mockComplete } as any)
  })

  it('disables generative AI in Independent Practice Mode and records unassisted evidence', async () => {
    const sess = engine.createSession({
      title: 'Binary Trees Practice',
      learningObjective: 'Verify BST property',
      mode: 'GUIDED_PROBLEM',
    })

    const res = await engine.queryLearningSession({
      sessionId: sess.id,
      studentMessage: 'I check left < root < right recursively with min/max bounds.',
      independentPracticeMode: true,
    })

    if (!res.success) {
      throw new Error(`Unexpected failure: ${res.errorCode} ${res.errorMessage}`)
    }
    expect(res.success).toBe(true)
    expect(mockComplete).not.toHaveBeenCalled()
    expect(res.assistanceStageSpec?.stage).toBe(1)
    expect(res.assistanceStageSpec?.recordedAssistanceLevel).toBe(0)

    const evidence = new SqliteEvidenceStorage(storage.getDatabase())
    const summaries = await evidence.listSkillEvidenceSummaries()
    expect(summaries.length).toBe(1)
    expect(summaries[0]?.verifiedLevel).toBe('INDEPENDENTLY_DEMONSTRATED')
  })

  it('supports Stage 7 Direct Solution escape hatch and caps recorded evidence at GUIDED_SOLVED', async () => {
    const sess = engine.createSession({
      title: 'Dynamic Programming Knapsack',
      learningObjective: '0/1 Knapsack recurrence',
      mode: 'CONCEPT',
    })

    const res = await engine.queryLearningSession({
      sessionId: sess.id,
      studentMessage: 'Please explain the full solution directly.',
      requestedDirectSolution: true,
    })

    if (!res.success) {
      throw new Error(`Unexpected failure: ${res.errorCode} ${res.errorMessage}`)
    }
    expect(res.success).toBe(true)
    expect(mockComplete).toHaveBeenCalledTimes(1)
    expect(res.assistanceStageSpec?.stage).toBe(7)
    expect(res.assistanceStageSpec?.recordedAssistanceLevel).toBe(3)

    const evidence = new SqliteEvidenceStorage(storage.getDatabase())
    const summaries = await evidence.listSkillEvidenceSummaries()
    expect(summaries.length).toBe(1)
    expect(summaries[0]?.verifiedLevel).toBe('GUIDED_SOLVED')
  })
})
