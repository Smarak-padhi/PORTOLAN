/**
 * Portolan Universal Companion — IPC Handlers
 *
 * All channels guarded by assertSender.
 * Tool execution is deterministically authorized via authorizeToolExecution
 * and audited in SQLite (companion_tool_audit).
 */

import type { BrowserWindow, IpcMainInvokeEvent } from 'electron'
import {
  authorizeToolExecution,
  type PersonalMemoryCategory,
  type PersonalMemoryScope,
  type ToolAuthorizationDecision,
} from '@portolan/domain'
import {
  getAiRouterService,
  getCompanionContextService,
  getMemoryAndKnowledgeStorage,
} from '../academicServices.js'
import type {
  CompanionContextService,
  CompanionWorkflowKind,
  QueryUniversalCompanionInput,
} from '../../companion/contextService.js'
import type {
  SavePersonalMemoryInput,
  SqliteMemoryAndKnowledgeStorage,
} from '../../companion/memoryStorage.js'

export interface CompanionIpcDeps {
  handle: (
    channel: string,
    listener: (event: IpcMainInvokeEvent, ...args: any[]) => Promise<unknown> | unknown
  ) => void
  validateSender: (
    event: IpcMainInvokeEvent,
    targetWindow: BrowserWindow,
    companionWindow?: BrowserWindow
  ) => { valid: true } | { valid: false; code: string; message: string }
  winGetter: () => BrowserWindow | null
  companionWinGetter: () => BrowserWindow | null
  getMemoryStorage?: () => SqliteMemoryAndKnowledgeStorage
  getContextService?: () => CompanionContextService
}

export function registerCompanionIpcHandlers(deps: CompanionIpcDeps): void {
  const assertSender = (event: IpcMainInvokeEvent): void => {
    const mainWin = deps.winGetter()
    const companionWin = deps.companionWinGetter()
    if (!mainWin) {
      throw new Error('IPC_UNAUTHORIZED: No active main window.')
    }
    const check = deps.validateSender(event, mainWin, companionWin ?? undefined)
    if (check.valid === false) {
      throw new Error(`IPC_UNAUTHORIZED: ${check.message}`)
    }
  }

  const memStore = (): SqliteMemoryAndKnowledgeStorage =>
    deps.getMemoryStorage ? deps.getMemoryStorage() : getMemoryAndKnowledgeStorage()

  const ctxService = (): CompanionContextService =>
    deps.getContextService ? deps.getContextService() : getCompanionContextService()

  deps.handle('portolan:companion:query', async (event, payload: QueryUniversalCompanionInput) => {
    assertSender(event)
    if (!payload || typeof payload.query !== 'string') {
      throw new Error('Invalid companion query payload.')
    }
    const router = getAiRouterService()
    const activeProvider = router.getSettings().activeProviderId
    const shouldAllowAi =
      typeof payload.allowAiSynthesis === 'boolean'
        ? payload.allowAiSynthesis
        : activeProvider !== 'deterministic'
    return ctxService().queryUniversalCompanion({
      query: payload.query,
      maxItems: payload.maxItems,
      maxChars: payload.maxChars,
      destination: payload.destination ?? 'LOCAL',
      allowAiSynthesis: shouldAllowAi,
      aiClient: router,
    })
  })

  deps.handle(
    'portolan:companion:get-state',
    async (
      event,
      payload?: {
        focusNodeId?: string
        maxDepth?: number
        maxNodes?: number
        includeInferred?: boolean
      }
    ) => {
      assertSender(event)
      const storage = memStore()
      const state = await ctxService().buildKnowledgeStateAndGraph(payload)
      return {
        ...state,
        memories: storage.listManageableMemories(true),
        categoryPrefs: storage.getCategoryPrefs(),
        toolAudit: storage.listToolAudit(30),
      }
    }
  )

  deps.handle('portolan:companion:save-memory', async (event, payload: SavePersonalMemoryInput) => {
    assertSender(event)
    if (!payload || typeof payload.content !== 'string') {
      throw new Error('Invalid personal memory payload.')
    }
    return memStore().saveMemory(payload)
  })

  deps.handle(
    'portolan:companion:correct-memory',
    async (
      event,
      payload: {
        id: string
        content: string
        category?: PersonalMemoryCategory
        scope?: PersonalMemoryScope
      }
    ) => {
      assertSender(event)
      if (!payload || typeof payload.id !== 'string' || !payload.id.trim()) {
        throw new Error('Memory id is required.')
      }
      if (typeof payload.content !== 'string' || !payload.content.trim()) {
        throw new Error('Memory content cannot be empty.')
      }
      const storage = memStore()
      const updated = storage.correctMemory(payload.id.trim(), {
        content: payload.content,
        ...(payload.category !== undefined ? { category: payload.category } : {}),
        ...(payload.scope !== undefined ? { scope: payload.scope } : {}),
      })
      if (updated) {
        storage.logToolInvocation({
          toolId: 'correct_personal_memory',
          tier: 'USER_APPROVED_WRITE',
          allowed: true,
          reason: 'USER_APPROVED_WRITE_PERMITTED',
          requestedByModel: false,
          userApproved: true,
          externalConsentGranted: false,
          payloadSummary: JSON.stringify({
            id: updated.id,
            category: updated.category,
            scope: updated.scope,
            contentLength: updated.content.length,
          }),
        })
      }
      return updated
    }
  )

  deps.handle('portolan:companion:delete-memory', async (event, payload: { id: string }) => {
    assertSender(event)
    if (!payload?.id) {
      throw new Error('Memory id is required.')
    }
    return { deleted: memStore().deleteMemory(payload.id) }
  })

  deps.handle(
    'portolan:companion:toggle-memory-category',
    async (event, payload: { category: PersonalMemoryCategory; disabled: boolean }) => {
      assertSender(event)
      if (!payload?.category) {
        throw new Error('Memory category is required.')
      }
      return memStore().setCategoryDisabled(payload.category, Boolean(payload.disabled))
    }
  )

  deps.handle('portolan:companion:clear-temp-memory', async (event) => {
    assertSender(event)
    return { clearedCount: memStore().clearTemporarySessionContext() }
  })

  deps.handle('portolan:companion:export-memories', async (event) => {
    assertSender(event)
    return memStore().exportMemories()
  })

  deps.handle(
    'portolan:companion:respond-collision',
    async (
      event,
      payload: { collisionId: string; decision: 'ACCEPTED' | 'DISMISSED' }
    ) => {
      assertSender(event)
      if (!payload?.collisionId || (payload.decision !== 'ACCEPTED' && payload.decision !== 'DISMISSED')) {
        throw new Error('Invalid collision response payload.')
      }
      return memStore().respondToCollision(payload.collisionId, payload.decision)
    }
  )

  deps.handle(
    'portolan:companion:run-workflow',
    async (
      event,
      payload: { kind: CompanionWorkflowKind; params?: Record<string, unknown> }
    ) => {
      assertSender(event)
      if (!payload?.kind) {
        throw new Error('Workflow kind is required.')
      }
      return ctxService().runWorkflow(payload.kind, payload.params ?? {})
    }
  )

  deps.handle(
    'portolan:companion:execute-tool',
    async (
      event,
      payload: {
        toolId: string
        userApproved?: boolean
        externalConsentGranted?: boolean
        requestedByModel?: boolean
        args?: Record<string, unknown>
      }
    ): Promise<{
      executed: boolean
      decision: ToolAuthorizationDecision
      result?: unknown
    }> => {
      assertSender(event)
      if (!payload?.toolId) {
        throw new Error('toolId is required.')
      }

      const decision = authorizeToolExecution({
        toolId: payload.toolId,
        userApproved: payload.userApproved,
        externalConsentGranted: payload.externalConsentGranted,
        requestedByModel: payload.requestedByModel,
      })

      const storage = memStore()
      storage.logToolInvocation({
        toolId: payload.toolId,
        tier: decision.tier,
        allowed: decision.allowed,
        reason: decision.reason,
        requestedByModel: payload.requestedByModel,
        userApproved: payload.userApproved,
        externalConsentGranted: payload.externalConsentGranted,
        payloadSummary: payload.args ? JSON.stringify(payload.args).slice(0, 200) : undefined,
      })

      if (!decision.allowed) {
        return { executed: false, decision }
      }

      let result: unknown = null
      if (payload.toolId === 'read_knowledge_graph') {
        result = await ctxService().buildKnowledgeStateAndGraph({ maxNodes: 40 })
      } else if (payload.toolId === 'read_personal_memories') {
        result = storage.listActiveMemories()
      } else if (payload.toolId === 'write_personal_memory' && payload.args) {
        result = storage.saveMemory(payload.args as unknown as SavePersonalMemoryInput)
      } else if (payload.toolId === 'write_collision_decision' && payload.args) {
        const colId = String(payload.args.collisionId || '')
        const colDec = payload.args.decision === 'ACCEPTED' ? 'ACCEPTED' : 'DISMISSED'
        result = storage.respondToCollision(colId, colDec)
      } else if (payload.toolId === 'propose_study_plan') {
        result = await ctxService().runWorkflow('EXAM_PREP', payload.args ?? {})
      }

      return { executed: true, decision, result }
    }
  )
}
