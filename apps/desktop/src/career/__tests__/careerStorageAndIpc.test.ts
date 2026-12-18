import { describe, expect, it, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path, { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildDailyCompass } from '@portolan/domain'
import { SqliteCareerStorage } from '../careerStorage.js'
import { SqliteEvidenceStorage } from '../../companion/evidenceStorage.js'
import { SqliteProjectStorage } from '../../projects/projectStorage.js'
import { SqliteRadarStorage } from '../../radar/radarStorage.js'
import { PersonalCompassStorage } from '../../compass/personalCompassStorage.js'
import { registerCareerIpcHandlers } from '../../main/ipc/careerIpc.js'
import {
  exportResumeToPdf,
  extractPdfTextForVerification,
  resolveSafeResumeExportPath,
  sanitizeResumePdfFileName,
} from '../resumePdfExporter.js'
import { CareerWorkspace } from '../../renderer/components/career/CareerWorkspace.js'
import { SLATE_TOKENS } from '../../renderer/components/studio/telemetryCodexTokens.js'

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch {}
  }
})

/**
 * Builds a minimal valid PDF 1.4 buffer with selectable text ("Portolan Resume")
 * so pdfjs-dist can verify selectable text extraction offline without Electron GUI.
 */
function buildMinimalTextPdf(text: string): Buffer {
  const safeText = text.replace(/[()\\]/g, '')
  const stream = `BT\n/F1 12 Tf\n72 720 Td\n(${safeText}) Tj\nET\n`
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}endstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ]
  let body = '%PDF-1.4\n'
  const offsets: number[] = [0]
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'ascii'))
    body += obj
  }
  const xrefStart = Buffer.byteLength(body, 'ascii')
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objects.length; i += 1) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  return Buffer.from(body, 'ascii')
}

function setupCareerIpc(senderValid = true) {
  const dir = mkdtempSync(join(tmpdir(), 'portolan-career-ipc-'))
  tempDirs.push(dir)
  const db = new DatabaseSync(join(dir, 'career.db'))
  const careerStore = new SqliteCareerStorage(db)
  const evidenceStore = new SqliteEvidenceStorage(db)
  const projectStore = new SqliteProjectStorage(db)
  const radarStore = new SqliteRadarStorage(db)
  const compassStore = new PersonalCompassStorage(db)

  const handlers = new Map<string, (event: any, ...args: any[]) => Promise<unknown> | unknown>()
  const fakeWin = {} as any

  registerCareerIpcHandlers({
    handle: (channel, listener) => {
      handlers.set(channel, listener)
    },
    validateSender: () =>
      senderValid
        ? { valid: true }
        : { valid: false, code: 'UNAUTHORIZED_IPC_SENDER', message: 'Denied' },
    winGetter: () => fakeWin,
    companionWinGetter: () => null,
    careerStorageGetter: () => careerStore,
    evidenceStorageGetter: () => evidenceStore,
    projectStorageGetter: () => projectStore,
    radarStorageGetter: () => radarStore,
    personalCompassStorageGetter: () => compassStore,
    profileDataRootGetter: () => dir,
    pdfExporter: async (opts) =>
      exportResumeToPdf({
        ...opts,
        renderPdfBuffer: async () => buildMinimalTextPdf('Portolan Verified Resume'),
      }),
  })

  const invoke = async (channel: string, ...args: any[]) => {
    const fn = handlers.get(channel)
    if (!fn) throw new Error(`Missing handler: ${channel}`)
    return await fn({ sender: {} }, ...args)
  }

  return { dir, db, invoke, careerStore, evidenceStore, projectStore, radarStore }
}

describe('Phase 6 Portolan Career — Storage, IPC, PDF & DailyCompass', () => {
  it('creates all 7 additive SQLite tables and enforces profile isolation', () => {
    const dirA = mkdtempSync(join(tmpdir(), 'portolan-career-prof-a-'))
    const dirB = mkdtempSync(join(tmpdir(), 'portolan-career-prof-b-'))
    tempDirs.push(dirA, dirB)

    const dbA = new DatabaseSync(join(dirA, 'profile.db'))
    const dbB = new DatabaseSync(join(dirB, 'profile.db'))
    const storeA = new SqliteCareerStorage(dbA)
    const storeB = new SqliteCareerStorage(dbB)

    const tables = (
      dbA
        .prepare(`SELECT name FROM sqlite_master WHERE type='table'`)
        .all() as { name: string }[]
    ).map((r) => r.name)

    for (const expected of [
      'career_goals',
      'career_roadmaps',
      'resume_claims',
      'resume_versions',
      'job_alignments',
      'interview_sessions',
      'sql_attempts',
    ]) {
      expect(tables).toContain(expected)
    }

    const now = new Date().toISOString()
    storeA.saveGoal({
      id: 'goal_a',
      targetRoleId: 'backend-engineer',
      targetRoleTitle: 'Backend Engineer',
      goalKind: 'INTERNSHIP',
      targetTimeline: '6_MONTHS',
      weeklyHours: 10,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    })

    expect(storeA.listGoals()).toHaveLength(1)
    expect(storeB.listGoals()).toHaveLength(0)
  })

  it('enforces assertSender across Career IPC channels', async () => {
    const { invoke } = setupCareerIpc(false)
    await expect(invoke('portolan:career:overview')).rejects.toThrow('UNAUTHORIZED_IPC_SENDER')
    await expect(invoke('portolan:career:recommend-roles', {})).rejects.toThrow('UNAUTHORIZED_IPC_SENDER')
    await expect(invoke('portolan:career:interview-catalog')).rejects.toThrow('UNAUTHORIZED_IPC_SENDER')
  })

  it('enforces claim provenance, prevents AI/manual mastery promotion, and gates untrusted imports', async () => {
    const { invoke, careerStore } = setupCareerIpc(true)

    // Attempt to forge VERIFIED_PROJECT via manual save-claim -> downgraded to STUDENT_PROVIDED
    const forged = (await invoke('portolan:career:save-claim', {
      section: 'PROJECT',
      statement: 'Built a distributed consensus engine in Rust with Raft.',
      provenance: 'VERIFIED_PROJECT',
    })) as any
    expect(forged.provenance).toBe('STUDENT_PROVIDED')

    // AI_ASSISTED claim stays AI_ASSISTED and unverified by default
    const aiClaim = (await invoke('portolan:career:save-claim', {
      section: 'EXPERIENCE',
      statement: 'Drafted API documentation with AI assistance.',
      provenance: 'AI_ASSISTED',
    })) as any
    expect(aiClaim.provenance).toBe('AI_ASSISTED')
    expect(aiClaim.verifiedByStudent).toBe(false)

    // Untrusted import preview does NOT persist automatically
    const beforeCount = careerStore.listClaims().length
    const preview = (await invoke('portolan:career:untrusted-preview-import', {
      format: 'MARKDOWN',
      rawContent: '# Experience\n- Built REST APIs with TypeScript and SQLite.\n',
    })) as any
    expect(preview.requiresExplicitConfirmation).toBe(true)
    expect(preview.extractedClaims.length).toBeGreaterThan(0)
    expect(careerStore.listClaims()).toHaveLength(beforeCount)

    // Committing without confirmation fails
    await expect(
      invoke('portolan:career:commit-imported-claims', {
        claims: preview.extractedClaims,
        confirmedByStudent: false,
      })
    ).rejects.toThrow(/USER_CONFIRMATION_REQUIRED/)

    // Committing with explicit confirmation persists as STUDENT_PROVIDED
    const committed = (await invoke('portolan:career:commit-imported-claims', {
      claims: preview.extractedClaims,
      confirmedByStudent: true,
    })) as any[]
    expect(committed.length).toBeGreaterThan(0)
    expect(committed[0].provenance).toBe('STUDENT_PROVIDED')
    expect(committed[0].verifiedByStudent).toBe(true)

    // Confirming and deleting an AI_ASSISTED claim via IPC
    const confirmedAi = (await invoke('portolan:career:confirm-claim', {
      claimId: aiClaim.id,
    })) as any
    expect(confirmedAi.verifiedByStudent).toBe(true)
    expect(confirmedAi.provenance).toBe('AI_ASSISTED')

    const delRes = (await invoke('portolan:career:delete-claim', {
      claimId: aiClaim.id,
    })) as any
    expect(delRes.deleted).toBe(true)
    expect(careerStore.getClaim(aiClaim.id)).toBeNull()
  })

  it('builds, saves, pauses/resumes roadmaps and updates milestone status via IPC', async () => {
    const { invoke } = setupCareerIpc(true)
    const built = (await invoke('portolan:career:build-roadmap', {
      roleId: 'backend-engineer',
      goalKind: 'INTERNSHIP',
      targetTimeline: '6_MONTHS',
    })) as any
    expect(built.roadmap.milestones.length).toBeGreaterThan(0)

    await invoke('portolan:career:save-roadmap', built)
    const paused = (await invoke('portolan:career:pause-resume-roadmap', {
      roadmapId: built.roadmap.id,
      action: 'PAUSE',
    })) as any
    expect(paused.status).toBe('PAUSED')

    const resumed = (await invoke('portolan:career:pause-resume-roadmap', {
      roadmapId: built.roadmap.id,
      action: 'RESUME',
    })) as any
    expect(resumed.status).toBe('ACTIVE')

    const msId = resumed.milestones[0].id
    const updated = (await invoke('portolan:career:update-milestone-status', {
      roadmapId: built.roadmap.id,
      milestoneId: msId,
      status: 'COMPLETED',
    })) as any
    expect(updated.milestones.find((m: any) => m.id === msId).status).toBe('COMPLETED')
  })

  it('builds tailoring diff without inventing claims and rejects unverified tailoring approval', async () => {
    const { invoke } = setupCareerIpc(true)

    await invoke('portolan:career:save-claim', {
      section: 'PROJECT',
      statement: 'Implemented TypeScript and SQLite local storage with FTS5 search indexing.',
      provenance: 'STUDENT_PROVIDED',
      verifiedByStudent: true,
    })

    const analysis = (await invoke('portolan:career:analyze-job-alignment', {
      roleTitle: 'Backend Engineer Intern',
      companyName: 'Portolan Labs',
      jobDescriptionText:
        '- TypeScript and SQLite local storage\n- Kubernetes cluster orchestration and distributed tracing',
    })) as any

    expect(analysis.alignment.matchedStrengths.length).toBeGreaterThan(0)
    expect(analysis.alignment.genuineGaps.length).toBeGreaterThan(0)

    // Attempting to approve a fabricated claimId fails
    await expect(
      invoke('portolan:career:approve-tailoring-diff', {
        roleTitle: 'Backend Engineer Intern',
        approvedEntries: [
          {
            claimId: 'nonexistent_claim_id',
            proposedStatement: 'Invented Kubernetes production experience.',
            approved: true,
          },
        ],
      })
    ).rejects.toThrow(/NO_VERIFIED_CLAIMS_APPROVED/)

    const realEntry = analysis.tailoringDiff.entries[0]
    const tailoredVersion = (await invoke('portolan:career:approve-tailoring-diff', {
      roleTitle: 'Backend Engineer Intern',
      approvedEntries: [
        {
          claimId: realEntry.claimId,
          proposedStatement: realEntry.suggestedFraming,
          approved: true,
        },
      ],
    })) as any
    expect(tailoredVersion.versionNumber).toBe(1)
    expect(tailoredVersion.claims).toHaveLength(1)
  })

  it('exports local PDF within profile containment and verifies selectable text via pdfjs-dist', async () => {
    const { dir, invoke } = setupCareerIpc(true)

    // Path containment check blocks traversal and dot-only filenames
    expect(sanitizeResumePdfFileName('.')).not.toBe('.pdf')
    expect(sanitizeResumePdfFileName('..')).not.toBe('.pdf')
    const safePath = resolveSafeResumeExportPath(dir, '../escape/evil.pdf')
    expect(safePath.startsWith(path.resolve(dir, 'exports', 'resumes'))).toBe(true)

    await invoke('portolan:career:save-claim', {
      section: 'PROJECT',
      statement: 'Built deterministic offline PDF exporter.',
      provenance: 'STUDENT_PROVIDED',
      verifiedByStudent: true,
    })

    const pdfRes = (await invoke('portolan:career:export-pdf-resume', {
      templateId: 'compact-engineering',
      fileName: 'my-resume',
    })) as any

    expect(pdfRes.filePath).toContain(path.join('exports', 'resumes'))
    expect(pdfRes.verification.hasSelectableText).toBe(true)
    expect(pdfRes.verification.text).toContain('Portolan Verified Resume')

    const directVerify = await extractPdfTextForVerification(pdfRes.filePath)
    expect(directVerify.pageCount).toBe(1)
    expect(directVerify.hasSelectableText).toBe(true)
  }, 60_000)

  it('records honest interview evidence (guided never promotes) and executes local SQL via IPC', async () => {
    const { invoke, evidenceStore } = setupCareerIpc(true)

    const guidedSession = (await invoke('portolan:career:interview-start', {
      roleId: 'backend-engineer',
      mode: 'SYSTEMS_DESIGN',
      practiceMode: 'GUIDED',
      questionCount: 1,
    })) as any

    const q = guidedSession.questions[0]
    const guidedSubmit = (await invoke('portolan:career:interview-submit-answer', {
      sessionId: guidedSession.id,
      questionId: q.id,
      responseText:
        'We should partition by tenant key, use a write-ahead log, and add idempotency keys with bounded retries and backpressure.',
      assistanceLevel: 1,
    })) as any

    expect(guidedSubmit.feedback.eligibleForMasteryPromotion).toBe(false)
    expect(guidedSubmit.feedback.recommendedEvidenceLevel).not.toBe('INDEPENDENTLY_DEMONSTRATED')

    const summaryAfterGuided = (await evidenceStore.listSkillEvidenceSummaries()).find(
      (s) => s.skillId === 'interview_systems_design'
    )
    expect(summaryAfterGuided).toBeDefined()
    expect(summaryAfterGuided!.verifiedLevel).not.toBe('INDEPENDENTLY_DEMONSTRATED')

    // Even in INDEPENDENT_ASSESSMENT, open-ended lexical heuristic interview answers never auto-promote to INDEPENDENTLY_DEMONSTRATED
    const independentSession = (await invoke('portolan:career:interview-start', {
      roleId: 'backend-engineer',
      mode: 'SYSTEMS_DESIGN',
      practiceMode: 'INDEPENDENT_ASSESSMENT',
      questionCount: 1,
    })) as any
    const iq = independentSession.questions[0]
    const independentSubmit = (await invoke('portolan:career:interview-submit-answer', {
      sessionId: independentSession.id,
      questionId: iq.id,
      responseText: `${iq.expectedConcepts.join(' ')} because the tradeoff between latency and consistency requires bounded retries, idempotency, and partitioning if scale grows by 10x.`,
      assistanceLevel: 0,
    })) as any
    expect(independentSubmit.feedback.eligibleForMasteryPromotion).toBe(false)
    expect(independentSubmit.feedback.recommendedEvidenceLevel).not.toBe('INDEPENDENTLY_DEMONSTRATED')

    const summaryAfterHeuristic = (await evidenceStore.listSkillEvidenceSummaries()).find(
      (s) => s.skillId === 'interview_systems_design'
    )
    expect(summaryAfterHeuristic).toBeDefined()
    expect(summaryAfterHeuristic!.verifiedLevel).not.toBe('INDEPENDENTLY_DEMONSTRATED')

    // Local SQL IPC execution (objective deterministic check) DOES promote sql_data_modeling
    const catalog = (await invoke('portolan:career:interview-catalog')) as any
    const firstSql = catalog.sqlExercises[0]
    const sqlPass = (await invoke('portolan:career:run-sql-exercise', {
      exerciseId: firstSql.id,
      studentSql: firstSql.referenceSql,
    })) as any
    expect(sqlPass.result.passed).toBe(true)
    expect(sqlPass.attempt.exerciseId).toBe(firstSql.id)

    const sqlSummary = (await evidenceStore.listSkillEvidenceSummaries()).find(
      (s) => s.skillId === 'sql_data_modeling'
    )
    expect(sqlSummary).toBeDefined()
    expect(sqlSummary!.verifiedLevel).toBe('INDEPENDENTLY_DEMONSTRATED')

    const sqlBlocked = (await invoke('portolan:career:run-sql-exercise', {
      exerciseId: firstSql.id,
      studentSql: 'DROP TABLE users;',
    })) as any
    expect(sqlBlocked.result.ok).toBe(false)
    expect(sqlBlocked.result.passed).toBe(false)
  })

  it('integrates activeCareerMilestones into DailyCompass with targetSurface CAREER', () => {
    const summary = buildDailyCompass({
      dueFlashcardsCount: 0,
      dueSubjects: [],
      evidenceSummaries: [],
      recentSessions: [],
      upcomingAssignments: [],
      userPriorities: [],
      dispositions: {},
      activeCareerMilestones: [
        {
          milestoneId: 'ms_1',
          roadmapId: 'rm_1',
          roleTitle: 'Backend Engineer',
          title: 'Build SQLite WAL Task Queue',
          rationale: 'Closes concurrency and persistence gap.',
          priority: 'HIGH',
        },
      ],
    })

    const careerRec = summary.recommendations.find((r) => r.kind === 'CAREER_MILESTONE')
    expect(careerRec).toBeDefined()
    expect(careerRec!.targetSurface).toBe('CAREER')
    expect(careerRec!.title).toContain('Backend Engineer')
  })

  it('renders CareerWorkspace cleanly with Telemetry Codex tokens', () => {
    const html = renderToStaticMarkup(
      React.createElement(CareerWorkspace, {
        tokens: SLATE_TOKENS,
      })
    )
    expect(html).toContain('id="career-workspace"')
    expect(html).toContain('Career Navigator')
    expect(html).toContain('Roadmap &amp; Placement')
    expect(html).toContain('Resume Vault &amp; PDF')
    expect(html).toContain('Job Alignment')
    expect(html).toContain('Interview Lab')
  })
})
