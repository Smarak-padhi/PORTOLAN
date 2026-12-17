import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  computeVerifiedEvidenceLevel,
  detectCrutchVelocity,
  reciprocalRankFusion,
  selectNextAssistanceStage,
  type DemonstratedAbility,
} from '../index.js'

describe('@portolan/domain purity and logic', () => {
  it('contains zero imports from electron, node:sqlite, node:fs, node:os, or AI SDKs', () => {
    const srcRoot = path.resolve(import.meta.dirname, '..')
    const forbidden = /from\s+['"](?:electron|node:sqlite|node:fs|node:os|node:child_process|openai|@anthropic-ai|@google\/genai)['"]/

    const walk = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true })
      const files: string[] = []
      for (const e of entries) {
        const full = path.join(dir, e.name)
        if (e.isDirectory() && e.name !== '__tests__') {
          files.push(...walk(full))
        } else if (e.isFile() && e.name.endsWith('.ts')) {
          files.push(full)
        }
      }
      return files
    }

    const domainFiles = walk(srcRoot)
    expect(domainFiles.length).toBeGreaterThanOrEqual(6)
    for (const file of domainFiles) {
      const content = fs.readFileSync(file, 'utf8')
      expect(content).not.toMatch(forbidden)
    }
  })

  it('never infers high mastery from AI-assisted completion or failed delayed attempts', () => {
    const assistedOnly: DemonstratedAbility[] = [
      {
        id: '1',
        skillId: 'dp',
        evidenceLevel: 'RETAINED',
        assistanceLevel: 2,
        outcome: 'PASS',
        sourceKind: 'TUTOR',
        artifactRef: 'session_1',
        verifiedAt: '2026-12-17T00:00:00Z',
        delayDaysSinceExposure: 14,
      },
    ]
    expect(computeVerifiedEvidenceLevel(assistedOnly)).toBe('GUIDED_SOLVED')

    const failedDelayed: DemonstratedAbility[] = [
      {
        id: '1b',
        skillId: 'dp',
        evidenceLevel: 'RETAINED',
        assistanceLevel: 0,
        outcome: 'FAIL',
        sourceKind: 'ASSESSMENT',
        artifactRef: 'quiz_1',
        verifiedAt: '2026-12-17T00:00:00Z',
        delayDaysSinceExposure: 14,
      },
    ]
    expect(computeVerifiedEvidenceLevel(failedDelayed)).toBe('EXPOSED')

    const independentDelayed: DemonstratedAbility[] = [
      ...assistedOnly,
      {
        id: '2',
        skillId: 'dp',
        evidenceLevel: 'RETAINED',
        assistanceLevel: 0,
        outcome: 'PASS',
        sourceKind: 'ASSESSMENT',
        artifactRef: 'exam_1',
        verifiedAt: '2026-12-17T00:00:00Z',
        delayDaysSinceExposure: 10,
      },
    ]
    expect(computeVerifiedEvidenceLevel(independentDelayed)).toBe('RETAINED')
  })

  it('detects crutch velocity accurately', () => {
    expect(detectCrutchVelocity({ assistedAccuracy: 0.92, unassistedDelayedRecall: 0.45 })).toBe(true)
    expect(detectCrutchVelocity({ assistedAccuracy: 0.9, unassistedDelayedRecall: 0.8 })).toBe(false)
  })

  it('fuses FTS5 and vector results via Reciprocal Rank Fusion', () => {
    const fused = reciprocalRankFusion(['docA', 'docB', 'docC'], ['docB', 'docD', 'docA'])
    expect(fused[0].id).toBe('docB')
    expect(fused[0].source).toBe('hybrid')
    expect(fused.find((r) => r.id === 'docC')?.source).toBe('fts5')
    expect(fused.find((r) => r.id === 'docD')?.source).toBe('vector')
  })

  it('supports direct explanation escape hatch and independent practice mode in Assistance Ladder', () => {
    const direct = selectNextAssistanceStage({
      currentStage: 1,
      preference: 'GUIDED_SOCRATIC',
      requestedDirectSolution: true,
    })
    expect(direct.stage).toBe(7)
    expect(direct.recordedAssistanceLevel).toBe(3)

    const afterSolution = selectNextAssistanceStage({
      currentStage: 7,
      preference: 'GUIDED_SOCRATIC',
    })
    expect(afterSolution.stage).toBe(8)
    expect(afterSolution.recordedAssistanceLevel).toBe(0)

    const exam = selectNextAssistanceStage({
      currentStage: 3,
      preference: 'GUIDED_SOCRATIC',
      independentPracticeMode: true,
      requestedDirectSolution: true,
    })
    expect(exam.stage).toBe(1)
    expect(exam.recordedAssistanceLevel).toBe(0)
  })
})
