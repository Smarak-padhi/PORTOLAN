import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { applyContextBudget } from '@portolan/domain'
import { LocalOllamaAdapter, ModelCredentialBroker, SiwcAuthService } from '@gravitas/gateways'
import { AiConfigStorage } from '../aiConfigStorage.js'
import { AiRouterService } from '../aiRouterService.js'
import {
  createProfileCredentialPersistence,
  SafeStorageUnavailableError,
  type SafeStorageLike,
} from '../credentialVault.js'
import { IngestionStorage } from '../../ingestion/ingestionStorage.js'
import { AssignmentBreakerEngine } from '../../analyzer/assignmentBreaker.js'
import { SocraticTutorEngine } from '../../tutor/tutorEngine.js'
import { registerStudyDataIpcHandlers } from '../../main/ipc/studyDataIpc.js'

function createMockSafeStorage(available = true): SafeStorageLike {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (plain) => Buffer.from(`enc:${plain}`, 'utf8'),
    decryptString: (buf) => {
      const s = buf.toString('utf8')
      return s.startsWith('enc:') ? s.slice(4) : s
    },
  }
}

describe('Phase 11B/11C — Desktop AI Gateway, Security, Budgeting & Production Callers', () => {
  let tempDir = ''

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'portolan-ai-gw-'))
  })

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {})
  })

  it('persists provider selection, consent, and usage in profile-scoped SQLite across restarts', () => {
    const dbPath = path.join(tempDir, 'profile-a.db')
    const db1 = new DatabaseSync(dbPath)
    const store1 = new AiConfigStorage(db1)
    store1.saveSettings({
      activeProviderId: 'openai',
      activeModelId: 'gpt-4o-mini',
      monthlySpendLimitUsd: 5.0,
      sessionSpendLimitUsd: 1.0,
    })
    store1.setProviderConsent('openai', true)
    store1.recordUsage({
      providerId: 'openai',
      modelId: 'gpt-4o-mini',
      caller: 'tutor',
      promptTokens: 1000,
      completionTokens: 500,
      estimatedCostUsd: 0.00045,
      latencyMs: 120,
    })
    db1.close()

    // Reopen fresh instance (simulating app restart)
    const db2 = new DatabaseSync(dbPath)
    const store2 = new AiConfigStorage(db2)
    const settings = store2.getSettings()
    expect(settings.activeProviderId).toBe('openai')
    expect(settings.activeModelId).toBe('gpt-4o-mini')
    expect(settings.monthlySpendLimitUsd).toBe(5.0)
    expect(settings.sessionSpendLimitUsd).toBe(1.0)
    expect(store2.isConsentGranted('openai')).toBe(true)
    expect(store2.isConsentGranted('anthropic')).toBe(false)
    expect(store2.getUsageSummary().requestCount).toBe(1)
    db2.close()
  })

  it('fails closed when safeStorage is unavailable and never writes plaintext secrets to disk', async () => {
    const persistence = createProfileCredentialPersistence({
      profileDataRoot: tempDir,
      safeStorage: createMockSafeStorage(false),
    })
    expect(persistence.isEncryptionAvailable()).toBe(false)
    expect(() => persistence.save('vault:cred:openai', 'sk-secret-123')).toThrow(
      SafeStorageUnavailableError
    )
    const files = await fs.readdir(tempDir)
    expect(files).not.toContain('ai-credentials.enc.json')

    // With safeStorage available, secrets are encrypted and isolated per profile
    const okPersistence = createProfileCredentialPersistence({
      profileDataRoot: tempDir,
      safeStorage: createMockSafeStorage(true),
    })
    okPersistence.save('vault:cred:openai', 'sk-secret-123')
    const rawFile = await fs.readFile(path.join(tempDir, 'ai-credentials.enc.json'), 'utf8')
    expect(rawFile).not.toContain('sk-secret-123')
    expect(okPersistence.loadAll()['vault:cred:openai']).toBe('sk-secret-123')
  })

  it('enforces monthly and session spending limits fail-closed before dispatch', async () => {
    const db = new DatabaseSync(':memory:')
    const configStorage = new AiConfigStorage(db)
    const broker = new ModelCredentialBroker()
    broker.registerSecret('openai', 'sk-test-1234567890abcdef')
    configStorage.saveSettings({
      activeProviderId: 'openai',
      activeModelId: 'gpt-4o-mini',
      sessionSpendLimitUsd: 0.01,
    })
    configStorage.setProviderConsent('openai', true)
    configStorage.recordUsage({
      providerId: 'openai',
      modelId: 'gpt-4o-mini',
      caller: 'tutor',
      promptTokens: 100,
      completionTokens: 50,
      estimatedCostUsd: 0.02,
      latencyMs: 50,
    })

    const mockFetch = vi.fn() as unknown as typeof fetch
    const router = new AiRouterService({
      configStorage,
      broker,
      siwcAuthService: new SiwcAuthService({ broker, fetchImpl: mockFetch }),
      fetchImpl: mockFetch,
    })

    await expect(
      router.generate({
        request: {
          messages: [{ role: 'user', content: 'Hello' }],
          boundary: {
            maxContextTokens: 4096,
            maxOutputTokens: 256,
            allowPrivateDocuments: false,
            requireSourceCitations: false,
          },
        },
      })
    ).rejects.toThrow('SPENDING_LIMIT_EXCEEDED')
    expect(mockFetch).not.toHaveBeenCalled()
    db.close()
  })

  it('never silently falls back from local-ollama to consented cloud providers', async () => {
    const db = new DatabaseSync(':memory:')
    const configStorage = new AiConfigStorage(db)
    const broker = new ModelCredentialBroker()
    broker.registerSecret('openai', 'sk-test-1234567890abcdef')
    configStorage.setProviderConsent('openai', true)
    configStorage.saveSettings({
      activeProviderId: 'local-ollama',
      activeModelId: 'llama3.2',
    })

    const cloudFetch = vi.fn() as unknown as typeof fetch
    const router = new AiRouterService({
      configStorage,
      broker,
      siwcAuthService: new SiwcAuthService({ broker, fetchImpl: cloudFetch }),
      ollamaAdapter: new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:19998/v1', timeoutMs: 200 }),
      fetchImpl: cloudFetch,
    })

    await expect(
      router.generate({
        request: {
          messages: [{ role: 'user', content: 'Hello' }],
          boundary: {
            maxContextTokens: 4096,
            maxOutputTokens: 256,
            allowPrivateDocuments: false,
            requireSourceCitations: false,
          },
        },
      })
    ).rejects.toThrow()
    expect(cloudFetch).not.toHaveBeenCalled()
    db.close()
  })

  it('applies context budget prioritizing system prompt and recent turns', () => {
    const res = applyContextBudget(
      [
        { role: 'system', content: 'You are a Socratic tutor.' },
        { role: 'user', content: 'Old message '.repeat(120) },
        { role: 'assistant', content: 'Old reply '.repeat(120) },
        { role: 'user', content: 'Latest question about heaps?' },
      ],
      {
        maxContextTokens: 450,
        maxOutputTokens: 100,
        allowPrivateDocuments: true,
        requireSourceCitations: true,
      }
    )
    expect(res.truncated).toBe(true)
    expect(res.omittedMessagesCount).toBeGreaterThan(0)
    expect(res.messages[0]?.role).toBe('system')
    expect(res.messages[res.messages.length - 1]?.content).toContain('Latest question about heaps?')
  })

  it('routes SocraticTutorEngine and AssignmentBreakerEngine offline in Mode 0 and via consented cloud provider', async () => {
    const db = new DatabaseSync(':memory:')
    const ingestionStorage = new IngestionStorage(db)
    const course = ingestionStorage.createCourse({ code: 'CS101', title: 'Algorithms' })
    const doc = ingestionStorage.insertDocument({
      courseId: course.id,
      fileName: 'hw1.pdf',
      filePath: path.join(tempDir, 'hw1.pdf'),
      fileSha256: 'abc123',
      fileSizeBytes: 1024,
      pageCount: 1,
      extractionStatus: 'INDEXED',
    })
    ingestionStorage.storeDocumentChunks(doc.id, course.id, [
      {
        pageNumber: 1,
        text: 'Implement a binary min-heap with insert and extractMin in O(log n) time.',
      },
    ])

    const configStorage = new AiConfigStorage(db)
    const broker = new ModelCredentialBroker()
    const mockFetch = vi.fn(async () => {
      return new Response(
        'data: {"choices":[{"delta":{"content":"What invariant must a min-heap satisfy?"}}]}\n\ndata: [DONE]\n\n',
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      )
    }) as unknown as typeof fetch

    const router = new AiRouterService({
      configStorage,
      broker,
      siwcAuthService: new SiwcAuthService({ broker, fetchImpl: mockFetch }),
      fetchImpl: mockFetch,
    })

    const tutor = new SocraticTutorEngine(ingestionStorage, router)
    const session = tutor.createSession({
      courseId: course.id,
      title: 'Heaps Session',
      learningObjective: 'Understand min-heap operations',
      mode: 'CONCEPT',
    })

    // 1. Mode 0 offline works with zero network calls
    const mode0Tutor = await tutor.queryLearningSession({
      sessionId: session.id,
      studentMessage: 'How does extractMin work?',
    })
    expect(mode0Tutor.success).toBe(true)
    expect(mode0Tutor.response).toContain('Mode 0')
    expect(mockFetch).not.toHaveBeenCalled()

    // 2. AssignmentBreakerEngine works offline in Mode 0 with grounded citations
    const breaker = new AssignmentBreakerEngine(ingestionStorage, router)
    const mode0Analysis = await breaker.analyzeAssignment({ documentId: doc.id, courseId: course.id })
    expect(mode0Analysis.success).toBe(true)
    expect(mode0Analysis.analysis?.metadata.modelUsed).toBe('mode-0-deterministic')
    expect(mode0Analysis.analysis?.requirements.length).toBeGreaterThan(0)

    // 3. Switch to consented BYOK OpenAI -> SocraticTutorEngine routes through AiRouterService
    broker.registerSecret('openai', 'sk-test-1234567890abcdef')
    configStorage.setProviderConsent('openai', true)
    configStorage.saveSettings({ activeProviderId: 'openai', activeModelId: 'gpt-4o-mini' })

    const cloudTutor = await tutor.queryLearningSession({
      sessionId: session.id,
      studentMessage: 'Why swap with the last element?',
    })
    expect(cloudTutor.success).toBe(true)
    expect(cloudTutor.response).toContain('min-heap')
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(configStorage.getUsageSummary().requestCount).toBe(2)

    db.close()
  })

  it('studyDataIpc enforces assertSender on portolan:ai:* channels', async () => {
    const handlers = new Map<string, (event: any, ...args: any[]) => Promise<any>>()
    let senderValid = false

    registerStudyDataIpcHandlers({
      handle: (ch, fn) => handlers.set(ch, fn),
      validateSender: () =>
        senderValid
          ? { valid: true }
          : { valid: false, code: 'ERR_UNAUTHORIZED_SENDER', message: 'Denied' },
      winGetter: () => null,
      companionWinGetter: () => null,
      resolveDiscoveryStorage: () => ({} as any),
      resolveTopicDiscovery: () => ({} as any),
      resolveSuggestions: () => ({} as any),
      resetAllProfileBoundServices: vi.fn(),
      onProfileSwitched: vi.fn().mockResolvedValue(undefined),
    })

    for (const ch of [
      'portolan:ai:get-state',
      'portolan:ai:update-settings',
      'portolan:ai:set-consent',
      'portolan:ai:configure-byok',
      'portolan:ai:clear-byok',
      'portolan:ai:test-connection',
      'portolan:ai:siwc-connect',
      'portolan:ai:siwc-disconnect',
      'portolan:ai:usage-list',
    ]) {
      await expect(handlers.get(ch)!({}, {})).rejects.toThrow('ERR_UNAUTHORIZED_SENDER')
    }

    // Validated consentByProvider in portolan:ai:update-settings
    senderValid = true
    await expect(
      handlers.get('portolan:ai:update-settings')!(
        {},
        { consentByProvider: { 'invalid-provider': true } }
      )
    ).rejects.toThrow('INVALID_ARGUMENT')
    await expect(
      handlers.get('portolan:ai:update-settings')!(
        {},
        { consentByProvider: { openai: 'yes' } }
      )
    ).rejects.toThrow('INVALID_ARGUMENT')
  })

  it('resolves cloud default model instead of mode-0-deterministic, attributes analyzer caller, and supports explicit offline fallback', async () => {
    const db = new DatabaseSync(':memory:')
    const configStorage = new AiConfigStorage(db)
    const broker = new ModelCredentialBroker()
    broker.registerSecret('openai', 'sk-test-1234567890abcdef')
    configStorage.setProviderConsent('openai', true)
    // Switch activeProviderId without updating activeModelId (still mode-0-deterministic)
    configStorage.saveSettings({ activeProviderId: 'openai' })

    let capturedModel = ''
    const mockFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}'))
      capturedModel = body.model
      return new Response(
        'data: {"choices":[{"delta":{"content":"OK"}}]}\n\ndata: [DONE]\n\n',
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      )
    }) as unknown as typeof fetch

    const router = new AiRouterService({
      configStorage,
      broker,
      siwcAuthService: new SiwcAuthService({ broker, fetchImpl: mockFetch }),
      ollamaAdapter: new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:19998/v1', timeoutMs: 200 }),
      fetchImpl: mockFetch,
    })

    const analyzerClient = router.asAnalysisLlmClient('analyzer')
    const out = await analyzerClient.complete({
      messages: [{ role: 'user', content: 'Analyze' }],
    })
    expect(out).toBe('OK')
    expect(capturedModel).toBe('gpt-4o-mini')
    expect(configStorage.listRecentUsage(5)[0]?.caller).toBe('analyzer')

    // Explicit fallback to Mode 0 when allowExplicitFallback=true and Ollama is down (never falls back to cloud)
    configStorage.saveSettings({
      activeProviderId: 'local-ollama',
      activeModelId: 'llama3.2',
      allowExplicitFallback: true,
    })
    const fallbackRes = await router.generate({
      request: {
        messages: [{ role: 'user', content: 'Hello offline fallback' }],
        boundary: {
          maxContextTokens: 4096,
          maxOutputTokens: 256,
          allowPrivateDocuments: false,
          requireSourceCitations: false,
        },
      },
    })
    expect(fallbackRes.providerId).toBe('deterministic')
    expect(fallbackRes.text).toContain('Mode 0')
    expect(mockFetch).toHaveBeenCalledTimes(1)

    db.close()
  })
})
