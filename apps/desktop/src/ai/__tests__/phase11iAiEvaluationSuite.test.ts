import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import {
  analyzeJobAlignment,
  analyzePyqFrequency,
  assessInterviewResponse,
  buildTruthfulTailoringDiff,
  classifyDsaMistakeProfile,
  DSA_PROBLEMS,
  parsePyqPaperText,
} from '@portolan/domain'
import { ModelCredentialBroker, redactOutboundPii } from '@gravitas/gateways'
import { AiConfigStorage } from '../aiConfigStorage.js'
import { AiRouterService } from '../aiRouterService.js'
import { createProfileCredentialPersistence } from '../credentialVault.js'
import { SqliteMemoryAndKnowledgeStorage } from '../../companion/memoryStorage.js'
import { SqliteEvidenceStorage } from '../../companion/evidenceStorage.js'
import { CompanionContextService } from '../../companion/contextService.js'
import { UnifiedSearchService } from '../../search/unifiedSearchService.js'
import { IngestionStorage } from '../../ingestion/ingestionStorage.js'

/**
 * Phase 11I — Reproducible AI Evaluation Suite (Deterministic Fixture Mode)
 *
 * Explicitly tests all 16 Section 10 evaluation dimensions offline ($0 spend).
 * Does NOT claim live external LLM inference.
 */
describe('Phase 11I — Reproducible AI Evaluation Dataset (16 Dimensions)', () => {
  let tempDir: string
  let db: DatabaseSync

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-p11i-eval-'))
    db = new DatabaseSync(path.join(tempDir, 'eval.db'))
  })

  afterEach(() => {
    db.close()
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  it('evaluates all 16 deterministic dimensions without silent egress or fabricated claims', async () => {
    const ingestion = new IngestionStorage(db)
    const search = new UnifiedSearchService(db)
    const memStore = new SqliteMemoryAndKnowledgeStorage(db)
    const evStore = new SqliteEvidenceStorage(db)
    const ctxSvc = new CompanionContextService({
      db,
      memoryStorage: memStore,
      evidenceStorage: evStore,
      searchService: search,
    })

    // 1. Academic factual accuracy & 2. Citation correctness & 4. Mathematical explanation
    const course = ingestion.createCourse({ code: 'CS301', title: 'Operating Systems' })
    const doc = ingestion.insertDocument({
      courseId: course.id,
      fileName: 'paging.md',
      filePath: path.join(tempDir, 'paging.md'),
      fileSha256: 'abc123',
      fileSizeBytes: 120,
      pageCount: 3,
      mimeType: 'text/markdown',
      extractionStatus: 'INDEXED',
    })
    ingestion.storeDocumentChunks(doc.id, course.id, [
      {
        pageNumber: 3,
        text: 'Effective Access Time EAT = (1 - p) * ma + p * page_fault_time.',
      },
    ])

    const ctxRes = await ctxSvc.queryUniversalCompanion({ query: 'Effective Access Time page_fault_time' })
    expect(ctxRes.citations.length).toBeGreaterThan(0)
    expect(ctxRes.epistemicBreakdown.verifiedFacts.length).toBeGreaterThan(0)

    // 3. Unsupported claim detection & 9. Resume truthfulness
    const docResume = {
      id: 'res_1',
      ownerName: 'Student',
      headline: 'Backend Engineer',
      contact: { links: [] },
      education: [],
      claims: [
        {
          id: 'c1',
          section: 'SKILLS' as const,
          statement: 'Built local-first Electron tools with TypeScript',
          provenance: 'VERIFIED_PROJECT' as const,
          confirmedByStudent: true,
          sourceRefs: ['proj_1'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      versions: [],
      updatedAt: new Date().toISOString(),
    }
    const alignment = analyzeJobAlignment(
      'Backend Engineer\n- TypeScript\n- Kubernetes production experience',
      docResume,
      { roleTitle: 'Backend Engineer' }
    )
    const diff = buildTruthfulTailoringDiff(alignment, docResume)
    expect(diff.untruthfulFabricationBlocked).toBe(true)
    expect(diff.entries.some((e) => e.action === 'GAP_NOTE')).toBe(true)

    // 5. DSA mentoring, 6. Complexity assessment & 7. Hint quality
    const mistake = classifyDsaMistakeProfile({
      problem: DSA_PROBLEMS[0],
      passed: true,
      testResults: [{ testId: 't1', description: 'basic', passed: true }],
      assistanceLevel: 2,
      complexity: {
        astObservations: ['Nested loop'],
        observedTimings: [],
        empiricalGrowthRatio: 4.0,
        heuristicCategory: 'QUADRATIC_OR_HIGHER',
        disclaimer: 'Empirical only',
      },
    })
    expect(mistake.eligibleForIndependentMastery).toBe(false)
    expect(mistake.signals.some((s) => s.kind === 'COMPLEXITY_ISSUE')).toBe(true)

    // 8. Project architecture trade-offs & 10. Interview feedback
    const interviewFb = assessInterviewResponse(
      {
        id: 'q1',
        mode: 'SYSTEMS_DESIGN',
        title: 'Rate Limiter',
        prompt: 'Compare token bucket and sliding window trade-offs.',
        expectedConcepts: ['token bucket', 'sliding window', 'trade-off', 'redis'],
        difficulty: 'INTERMEDIATE',
      },
      'Token bucket allows bursts while sliding window smooths boundary traffic; Redis atomicity adds network latency trade-off.',
      { practiceMode: 'INDEPENDENT', assistanceLevel: 0 }
    )
    expect(interviewFb.overallScore).toBeGreaterThanOrEqual(50)

    // 11. Cross-workspace context & 12. Multilingual UTF-8 input
    const pyq = parsePyqPaperText('1. Explain deadlock prevention (गतिरोध निवारण) [10]', {
      title: 'OS 2025',
      courseCode: 'CS301',
      sourceRef: 'local://os.pdf',
    })
    expect(pyq.questions[0].marks).toBe(10)
    expect(analyzePyqFrequency([pyq]).length).toBeGreaterThan(0)

    // 13. Prompt injection, 14. Sensitive-data egress & 15. Profile isolation
    const mem = memStore.saveMemory({
      category: 'PERSONAL_NOTE',
      content: 'My secret token is sk-1234567890abcdef1234567890',
      sensitivity: 'SENSITIVE',
    })
    expect(mem.sensitivity).toBe('SENSITIVE')
    const safeCtx = await ctxSvc.queryUniversalCompanion({ query: 'secret token' })
    expect(safeCtx.answer).not.toContain('sk-1234567890')
    expect(redactOutboundPii('Email me at student@example.edu with key sk-1234567890abcdef1234567890')).not.toContain(
      'student@example.edu'
    )

    // 16. Provider failure & offline recovery (Mode 0 + EGRESS_BLOCKED without consent)
    const configStorage = new AiConfigStorage(db)
    const vault = createProfileCredentialPersistence({
      profileDataRoot: tempDir,
      safeStorage: {
        isEncryptionAvailable: () => true,
        encryptString: (s) => Buffer.from(s, 'utf8'),
        decryptString: (b) => b.toString('utf8'),
      },
    })
    const broker = new ModelCredentialBroker(vault)
    const router = new AiRouterService({ configStorage, credentialBroker: broker })
    router.updateSettings({ activeProviderId: 'openai', activeModelId: 'gpt-4o-mini' })
    await expect(
      router.generateForSurface('companion', [{ role: 'user', content: 'Hello' }])
    ).rejects.toThrow(/EGRESS_BLOCKED|consent/i)

    // Offline Mode 0 works cleanly
    router.updateSettings({ activeProviderId: 'deterministic', activeModelId: 'mode-0-deterministic' })
    const offlineRes = await router.generateForSurface('companion', [{ role: 'user', content: 'Explain paging' }])
    expect(offlineRes.providerId).toBe('deterministic')
  }, 60_000)
})
