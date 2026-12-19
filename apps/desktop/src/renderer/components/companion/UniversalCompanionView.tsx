import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  PERSONAL_MEMORY_CATEGORIES,
  type KnowledgeCollision,
  type PersonalMemoryCategory,
  type PersonalMemoryRecord,
  type PersonalMemoryScope,
} from '@portolan/domain'
import { Copy, Check, RotateCcw, Square, ChevronDown, ChevronRight, FileText, X } from 'lucide-react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import type { SurfaceMode } from '../studio/InstrumentSpine.js'
import { getDesktopBridge } from '../../bridge.js'
import { AiProviderSettingsPanel } from '../ai/AiProviderSettingsPanel.js'
import { PortolanCheckbox } from '../ui/index.js'
import {
  cancelMeridianActivity,
  completeMeridianActivity,
  failMeridianActivity,
  startMeridianActivity,
} from '../studio/meridianActivityStore.js'

export interface CompanionPipelineEvent {
  readonly stage:
    | 'Documents retrieved'
    | 'Approved sources selected'
    | 'Inference requested'
    | 'Response received'
    | 'Citations verified'
  readonly detail: string
  readonly timestamp: string
}

export interface UniversalCompanionViewProps {
  readonly tokens: FolioThemeTokens
  readonly onNavigateSurface: (surface: SurfaceMode) => void
  readonly activeContextLabel?: string | null
  readonly onOpenDocumentAtPage?: (documentIdOrName: string, pageNumber: number, excerpt?: string) => void
}

type CompanionTab = 'ASK' | 'KNOWLEDGE' | 'MEMORY' | 'WORKFLOWS' | 'AI_PROVIDERS'

type WorkflowKind =
  | 'EXAM_PREP'
  | 'THEORY_TO_PROJECT'
  | 'OPPORTUNITY_PREP'
  | 'RESUME_TO_INTERVIEW'
  | 'WEEKLY_REFLECTION'

export const UniversalCompanionView: React.FC<UniversalCompanionViewProps> = ({
  tokens,
  onNavigateSurface,
  activeContextLabel = null,
  onOpenDocumentAtPage,
}) => {
  const [activeTab, setActiveTab] = useState<CompanionTab>('ASK')
  const [queryInput, setQueryInput] = useState('')
  const [queryLoading, setQueryLoading] = useState(false)
  const [queryResponse, setQueryResponse] = useState<any | null>(null)
  const [queryError, setQueryError] = useState<string | null>(null)
  const [lastSubmittedQuery, setLastSubmittedQuery] = useState<string>('')
  const [conversationHistory, setConversationHistory] = useState<Array<{ query: string; response: any; timestamp: string }>>([])
  const [includeWorkspaceContext, setIncludeWorkspaceContext] = useState<boolean>(Boolean(activeContextLabel))
  const [providerModeBadge, setProviderModeBadge] = useState<'Mode 0 Offline' | 'Ollama' | 'BYOK'>('Mode 0 Offline')
  const [copiedAnswer, setCopiedAnswer] = useState(false)
  const [activityDrawerOpen, setActivityDrawerOpen] = useState(false)
  const [pipelineEvents, setPipelineEvents] = useState<CompanionPipelineEvent[]>([])
  const composerRef = useRef<HTMLTextAreaElement | null>(null)
  const activeQueryTokenRef = useRef<number>(0)
  const activeActivityIdRef = useRef<string | null>(null)
  const [attachedImage, setAttachedImage] = useState<{
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp'
    dataBase64: string
    label: string
  } | null>(null)
  const [multimodalConsentChecked, setMultimodalConsentChecked] = useState(false)

  const [stateData, setStateData] = useState<any | null>(null)
  const [stateLoading, setStateLoading] = useState(true)
  const [stateError, setStateError] = useState<string | null>(null)

  // Personal Memory form state
  const [memCategory, setMemCategory] = useState<PersonalMemoryCategory>('LEARNING_PREFERENCE')
  const [memScope, setMemScope] = useState<PersonalMemoryScope>('GLOBAL')
  const [memContent, setMemContent] = useState('')
  const [memSessionOnly, setMemSessionOnly] = useState(false)
  const [exportPreview, setExportPreview] = useState<string | null>(null)
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null)
  const [editMemContent, setEditMemContent] = useState('')
  const [editMemCategory, setEditMemCategory] = useState<PersonalMemoryCategory>('LEARNING_PREFERENCE')
  const [editMemScope, setEditMemScope] = useState<PersonalMemoryScope>('GLOBAL')
  const [editMemError, setEditMemError] = useState<string | null>(null)

  // Workflows state
  const [selectedWorkflow, setSelectedWorkflow] = useState<WorkflowKind>('WEEKLY_REFLECTION')
  const [workflowResult, setWorkflowResult] = useState<any | null>(null)
  const [workflowLoading, setWorkflowLoading] = useState(false)

  const loadState = useCallback(async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.companionGetState) {
      setStateLoading(false)
      return
    }
    try {
      setStateLoading(true)
      setStateError(null)
      const res = await bridge.companionGetState({ maxNodes: 50, maxDepth: 2 })
      setStateData(res)
    } catch (err) {
      setStateError(err instanceof Error ? err.message : 'Failed to load companion state.')
    } finally {
      setStateLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadState()
  }, [loadState])

  useEffect(() => {
    if (activeContextLabel) {
      setIncludeWorkspaceContext(true)
    }
  }, [activeContextLabel])

  useEffect(() => {
    const bridge = getDesktopBridge() as any
    if (!bridge) return
    const detectProvider = async () => {
      try {
        if (bridge.getLocalAiStatus) {
          const local = await bridge.getLocalAiStatus()
          if (local?.daemonAvailable && Array.isArray(local.models) && local.models.length > 0) {
            setProviderModeBadge('Ollama')
            return
          }
        }
        if (bridge.aiListProviders) {
          const providers = await bridge.aiListProviders()
          if (Array.isArray(providers) && providers.some((p: any) => p.enabled && p.consented)) {
            setProviderModeBadge('BYOK')
            return
          }
        }
      } catch {}
      setProviderModeBadge('Mode 0 Offline')
    }
    void detectProvider()
  }, [activeTab])

  useEffect(() => {
    const el = composerRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(160, Math.max(40, el.scrollHeight))}px`
  }, [queryInput])

  const handleAttachImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const validMimes = new Set(['image/png', 'image/jpeg', 'image/webp'])
    if (!validMimes.has(file.type)) {
      setQueryError('Only PNG, JPEG, or WEBP images are supported for multimodal analysis.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const base64 = result.includes(',') ? result.split(',')[1] ?? '' : result
      if (base64) {
        setAttachedImage({
          mimeType: file.type as 'image/png' | 'image/jpeg' | 'image/webp',
          dataBase64: base64,
          label: file.name,
        })
        setQueryError(null)
      }
    }
    reader.readAsDataURL(file)
  }

  const runAsk = async (rawQuery: string) => {
    const q = rawQuery.trim()
    if (!q) return
    const bridge = getDesktopBridge()
    const token = ++activeQueryTokenRef.current
    setLastSubmittedQuery(q)
    setCopiedAnswer(false)
    const nowTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    const events: CompanionPipelineEvent[] = []
    const pushEvent = (stage: CompanionPipelineEvent['stage'], detail: string) => {
      events.push({ stage, detail, timestamp: nowTime() })
      setPipelineEvents([...events])
    }

    if (attachedImage && !bridge?.aiAnalyzeMultimodal) return
    if (!attachedImage && !bridge?.companionQuery) return

    const actId = startMeridianActivity({
      kind: 'AI request processing',
      label: attachedImage ? 'Multimodal diagram query' : 'Companion local retrieval & query',
      progressPct: null,
      onCancel: () => {
        if (activeQueryTokenRef.current === token) {
          activeQueryTokenRef.current += 1
          activeActivityIdRef.current = null
          setQueryLoading(false)
          setQueryError('Generation stopped by user.')
        }
      },
    })
    activeActivityIdRef.current = actId

    if (attachedImage) {
      try {
        setQueryLoading(true)
        setQueryError(null)
        pushEvent('Approved sources selected', `Image attachment: ${attachedImage.label}`)
        pushEvent('Inference requested', `Vision analysis (${providerModeBadge})`)
        const res = await bridge!.aiAnalyzeMultimodal!({
          prompt: q,
          images: [attachedImage],
          multimodalConsent: multimodalConsentChecked,
        })
        if (activeQueryTokenRef.current !== token) return
        activeActivityIdRef.current = null
        pushEvent('Response received', 'Multimodal response received')
        const payload = {
          query: q,
          intent: { intent: 'MULTIMODAL_VISION', targetSurface: 'COMPANION', confidence: 'HIGH', matchedSignals: [] },
          answer: res.text,
          synthesisMode: 'AI_SYNTHESIZED',
          citations: [],
          groundedCitations: [],
          missingContext: [],
        }
        setQueryResponse(payload)
        setConversationHistory((prev) => [{ query: q, response: payload, timestamp: nowTime() }, ...prev].slice(0, 12))
        completeMeridianActivity(actId, 'Multimodal response received')
      } catch (err) {
        if (activeQueryTokenRef.current !== token) return
        activeActivityIdRef.current = null
        failMeridianActivity(actId, 'Multimodal analysis failed')
        setQueryError(err instanceof Error ? err.message : 'Multimodal analysis failed.')
      } finally {
        if (activeQueryTokenRef.current === token) {
          setQueryLoading(false)
        }
      }
      return
    }
    try {
      setQueryLoading(true)
      setQueryError(null)
      pushEvent('Documents retrieved', 'Queried local SQLite FTS5 & knowledge records')
      pushEvent(
        'Approved sources selected',
        includeWorkspaceContext && activeContextLabel
          ? `Local records + workspace context (${activeContextLabel})`
          : 'Local SQLite records'
      )
      pushEvent('Inference requested', `Destination: LOCAL (${providerModeBadge})`)
      const res = await bridge!.companionQuery!({ query: q, destination: 'LOCAL' })
      if (activeQueryTokenRef.current !== token) return
      activeActivityIdRef.current = null
      pushEvent('Response received', `Synthesis mode: ${res?.synthesisMode ?? 'DETERMINISTIC'}`)
      const citationCount = Array.isArray(res?.groundedCitations)
        ? res.groundedCitations.length
        : Array.isArray(res?.citations)
        ? res.citations.length
        : 0
      pushEvent('Citations verified', `${citationCount} citation(s) attached`)
      setQueryResponse(res)
      setConversationHistory((prev) => [{ query: q, response: res, timestamp: nowTime() }, ...prev].slice(0, 12))
      completeMeridianActivity(actId, `${citationCount} citation(s) verified`)
    } catch (err) {
      if (activeQueryTokenRef.current !== token) return
      activeActivityIdRef.current = null
      failMeridianActivity(actId, 'Companion query failed')
      setQueryError(err instanceof Error ? err.message : 'Companion query failed.')
    } finally {
      if (activeQueryTokenRef.current === token) {
        setQueryLoading(false)
      }
    }
  }

  const handleStopQuery = () => {
    activeQueryTokenRef.current += 1
    if (activeActivityIdRef.current) {
      const id = activeActivityIdRef.current
      activeActivityIdRef.current = null
      cancelMeridianActivity(id)
    }
    setQueryLoading(false)
    setQueryError('Generation stopped by user.')
  }

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault()
    await runAsk(queryInput)
  }

  const handleSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault()
    const content = memContent.trim()
    if (!content) return
    const bridge = getDesktopBridge()
    if (!bridge?.companionSaveMemory) return
    await bridge.companionSaveMemory({
      category: memCategory,
      scope: memScope,
      content,
      sensitivity: 'LOCAL_ONLY',
      retentionPolicy: memSessionOnly ? 'SESSION_ONLY' : 'PERSISTENT',
      sourceRef: memSessionOnly ? 'TEMPORARY_SESSION_CONTEXT' : undefined,
    })
    setMemContent('')
    await loadState()
  }

  const handleToggleMemoryDisabled = async (mem: PersonalMemoryRecord) => {
    const bridge = getDesktopBridge()
    if (!bridge?.companionSaveMemory) return
    await bridge.companionSaveMemory({
      id: mem.id,
      category: mem.category,
      scope: mem.scope,
      content: mem.content,
      sensitivity: mem.sensitivity,
      retentionPolicy: mem.retentionPolicy,
      sourceRef: mem.sourceRef,
      disabled: !mem.disabled,
    })
    await loadState()
  }

  const handleDeleteMemory = async (id: string) => {
    const bridge = getDesktopBridge()
    if (!bridge?.companionDeleteMemory) return
    if (editingMemoryId === id) {
      setEditingMemoryId(null)
      setEditMemError(null)
    }
    await bridge.companionDeleteMemory(id)
    await loadState()
  }

  const handleStartEditMemory = (mem: PersonalMemoryRecord) => {
    setEditingMemoryId(mem.id)
    setEditMemContent(mem.content)
    setEditMemCategory(mem.category)
    setEditMemScope(mem.scope)
    setEditMemError(null)
  }

  const handleCancelEditMemory = () => {
    setEditingMemoryId(null)
    setEditMemContent('')
    setEditMemError(null)
  }

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingMemoryId) return
    const trimmed = editMemContent.trim()
    if (!trimmed) {
      setEditMemError('Memory content cannot be empty.')
      return
    }
    const bridge = getDesktopBridge()
    if (!bridge?.companionCorrectMemory) return
    try {
      setEditMemError(null)
      await bridge.companionCorrectMemory({
        id: editingMemoryId,
        content: trimmed,
        category: editMemCategory,
        scope: editMemScope,
      })
      setEditingMemoryId(null)
      setEditMemContent('')
      await loadState()
    } catch (err) {
      setEditMemError(err instanceof Error ? err.message : 'Failed to save memory correction.')
    }
  }

  const handleToggleCategory = async (category: PersonalMemoryCategory, disabled: boolean) => {
    const bridge = getDesktopBridge()
    if (!bridge?.companionToggleMemoryCategory) return
    await bridge.companionToggleMemoryCategory(category, disabled)
    await loadState()
  }

  const handleClearTemp = async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.companionClearTempMemory) return
    await bridge.companionClearTempMemory()
    await loadState()
  }

  const handleExportMemories = async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.companionExportMemories) return
    const data = await bridge.companionExportMemories()
    setExportPreview(JSON.stringify(data, null, 2))
  }

  const handleRespondCollision = async (
    collisionId: string,
    decision: 'ACCEPTED' | 'DISMISSED'
  ) => {
    const bridge = getDesktopBridge()
    if (!bridge?.companionRespondCollision) return
    await bridge.companionRespondCollision(collisionId, decision)
    await loadState()
  }

  const handleRunWorkflow = async (kind: WorkflowKind) => {
    setSelectedWorkflow(kind)
    const bridge = getDesktopBridge()
    if (!bridge?.companionRunWorkflow) return
    try {
      setWorkflowLoading(true)
      const res = await bridge.companionRunWorkflow(kind, {})
      setWorkflowResult(res)
    } finally {
      setWorkflowLoading(false)
    }
  }

  const tabButtonStyle = (active: boolean): React.CSSProperties => ({
    padding: '7px 14px',
    borderRadius: '6px',
    border: active ? `1px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderHairline}`,
    backgroundColor: active ? 'rgba(212, 163, 115, 0.14)' : tokens.bgSurface,
    color: active ? tokens.accentBrass : tokens.textSecondary,
    fontSize: '12px',
    fontWeight: active ? 600 : 500,
    cursor: 'pointer',
  })

  const memories: readonly PersonalMemoryRecord[] = stateData?.memories ?? []
  const categoryPrefs: readonly { category: PersonalMemoryCategory; disabled: boolean }[] =
    stateData?.categoryPrefs ?? []
  const collisions: readonly KnowledgeCollision[] = stateData?.collisions ?? []
  const knowledgeState: readonly any[] = stateData?.knowledgeState ?? []

  return (
    <div
      id="universal-companion-view"
      style={{
        height: '100%',
        overflowY: 'auto',
        padding: '24px 32px',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
        fontFamily: tokens.fontSans,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ maxWidth: '960px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>
              Universal Engineering Companion
            </h1>
            <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: tokens.textMuted }}>
              Offline-first cross-workspace intelligence, knowledge graph collisions, personal memory, and guided workflows.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" style={tabButtonStyle(activeTab === 'ASK')} onClick={() => setActiveTab('ASK')}>
              Ask Companion
            </button>
            <button type="button" style={tabButtonStyle(activeTab === 'KNOWLEDGE')} onClick={() => setActiveTab('KNOWLEDGE')}>
              Knowledge &amp; Collisions ({collisions.length})
            </button>
            <button type="button" style={tabButtonStyle(activeTab === 'MEMORY')} onClick={() => setActiveTab('MEMORY')}>
              Personal Memory ({memories.length})
            </button>
            <button type="button" style={tabButtonStyle(activeTab === 'WORKFLOWS')} onClick={() => setActiveTab('WORKFLOWS')}>
              Workflows &amp; Reflection
            </button>
            <button type="button" style={tabButtonStyle(activeTab === 'AI_PROVIDERS')} onClick={() => setActiveTab('AI_PROVIDERS')}>
              AI Providers
            </button>
          </div>
        </div>

        {activeTab === 'AI_PROVIDERS' && (
          <AiProviderSettingsPanel tokens={tokens} />
        )}

        {stateError && (
          <div style={{ padding: '10px 12px', borderRadius: '6px', border: '1px solid #E06C75', color: '#E06C75', fontSize: '12px' }}>
            {stateError}
          </div>
        )}

        {/* TAB 1: ASK COMPANION */}
        {activeTab === 'ASK' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span
                  data-testid="companion-provider-badge"
                  style={{
                    fontSize: '11px',
                    fontFamily: tokens.fontMono,
                    padding: '3px 8px',
                    borderRadius: '999px',
                    border: `1px solid ${providerModeBadge === 'Mode 0 Offline' ? tokens.accentBrass : tokens.accentTelemetry}`,
                    backgroundColor: providerModeBadge === 'Mode 0 Offline' ? tokens.accentBrassLight : tokens.accentTelemetryBg,
                    color: providerModeBadge === 'Mode 0 Offline' ? tokens.accentBrass : tokens.accentTelemetry,
                  }}
                >
                  {providerModeBadge}
                </span>
                {includeWorkspaceContext && activeContextLabel && (
                  <span
                    data-testid="companion-context-chip"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      fontSize: '11px',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      border: `1px solid ${tokens.borderMuted}`,
                      backgroundColor: tokens.bgSurface,
                      color: tokens.textSecondary,
                    }}
                  >
                    <span>Context: {activeContextLabel}</span>
                    <button
                      type="button"
                      aria-label="Remove workspace context chip"
                      onClick={() => setIncludeWorkspaceContext(false)}
                      style={{ background: 'transparent', border: 'none', color: tokens.textMuted, cursor: 'pointer', display: 'inline-flex', padding: 0 }}
                    >
                      <X size={11} />
                    </button>
                  </span>
                )}
              </div>
              {pipelineEvents.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActivityDrawerOpen((o) => !o)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '3px 8px',
                    borderRadius: '5px',
                    border: `1px solid ${tokens.borderMuted}`,
                    backgroundColor: tokens.bgSurface,
                    color: tokens.textSecondary,
                    fontSize: '11px',
                    cursor: 'pointer',
                  }}
                >
                  {activityDrawerOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  <span>View activity ({pipelineEvents.length})</span>
                </button>
              )}
            </div>

            {activityDrawerOpen && pipelineEvents.length > 0 && (
              <div
                data-testid="companion-activity-drawer"
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgSurface,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  fontSize: '11.5px',
                }}
              >
                <div style={{ fontWeight: 600, color: tokens.textPrimary }}>Observable Pipeline Activity</div>
                {pipelineEvents.map((ev, idx) => (
                  <div key={`${ev.stage}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', color: tokens.textSecondary }}>
                    <span>
                      <strong style={{ color: tokens.accentTelemetry }}>{ev.stage}</strong>: {ev.detail}
                    </span>
                    <span style={{ fontFamily: tokens.fontMono, fontSize: '10.5px', color: tokens.textMuted, flexShrink: 0 }}>
                      {ev.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAsk} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <textarea
                ref={composerRef}
                rows={1}
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void runAsk(queryInput)
                  }
                }}
                placeholder="Ask across courses, DSA mistakes, project ADRs, radar opportunities, career, or memories... (Enter to send, Shift+Enter for newline)"
                style={{
                  flex: 1,
                  minWidth: '240px',
                  minHeight: '40px',
                  maxHeight: '160px',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgSurface,
                  color: tokens.textPrimary,
                  fontSize: '13px',
                  fontFamily: tokens.fontSans,
                  resize: 'none',
                  lineHeight: 1.45,
                }}
              />
              <label
                style={{
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${tokens.borderHairline}`,
                  backgroundColor: tokens.bgSurface,
                  color: tokens.textSecondary,
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                Attach Diagram/Note
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAttachImageFile}
                  style={{ display: 'none' }}
                />
              </label>
              {queryLoading ? (
                <button
                  type="button"
                  onClick={handleStopQuery}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '10px 14px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.accentDanger}`,
                    backgroundColor: 'transparent',
                    color: tokens.accentDanger,
                    fontWeight: 600,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  <Square size={12} />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  style={{
                    padding: '10px 16px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: tokens.accentBrass,
                    color: tokens.textOnAccent,
                    fontWeight: 600,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  {attachedImage ? 'Analyze Image' : 'Ask'}
                </button>
              )}
            </form>

            {attachedImage && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${tokens.borderHairline}`,
                  backgroundColor: tokens.bgSurface,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  fontSize: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Attached image: <strong>{attachedImage.label}</strong> ({attachedImage.mimeType})</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachedImage(null)
                      setMultimodalConsentChecked(false)
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: tokens.textMuted,
                      cursor: 'pointer',
                      fontSize: '12px',
                    }}
                  >
                    Remove
                  </button>
                </div>
                <PortolanCheckbox
                  size="sm"
                  accent="brass"
                  checked={multimodalConsentChecked}
                  onChange={setMultimodalConsentChecked}
                  label={
                    <span style={{ color: tokens.textSecondary }}>
                      I explicitly consent to sending this image to the configured vision provider (external cloud providers require consent).
                    </span>
                  }
                />
              </div>
            )}

            {queryError && (
              <div style={{ padding: '10px 12px', borderRadius: '6px', border: '1px solid #E06C75', color: '#E06C75', fontSize: '12px' }}>
                {queryError}
              </div>
            )}

            {queryResponse ? (
              <div
                style={{
                  padding: '16px',
                  borderRadius: '8px',
                  border: `1px solid ${tokens.borderHairline}`,
                  backgroundColor: tokens.bgSurface,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass }}>
                      {queryResponse.intent?.intent}
                    </span>
                    <span style={{ fontSize: '11px', color: tokens.textMuted }}>
                      Mode: {queryResponse.synthesisMode}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => {
                        if (navigator?.clipboard?.writeText) {
                          void navigator.clipboard.writeText(String(queryResponse.answer ?? ''))
                          setCopiedAnswer(true)
                          setTimeout(() => setCopiedAnswer(false), 1800)
                        }
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 9px',
                        borderRadius: '5px',
                        border: `1px solid ${tokens.borderMuted}`,
                        backgroundColor: tokens.bgMain,
                        color: tokens.textSecondary,
                        fontSize: '11px',
                        cursor: 'pointer',
                      }}
                    >
                      {copiedAnswer ? <Check size={11} /> : <Copy size={11} />}
                      <span>{copiedAnswer ? 'Copied' : 'Copy'}</span>
                    </button>
                    {lastSubmittedQuery && (
                      <button
                        type="button"
                        disabled={queryLoading}
                        onClick={() => void runAsk(lastSubmittedQuery)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '4px 9px',
                          borderRadius: '5px',
                          border: `1px solid ${tokens.borderMuted}`,
                          backgroundColor: tokens.bgMain,
                          color: tokens.textSecondary,
                          fontSize: '11px',
                          cursor: 'pointer',
                        }}
                      >
                        <RotateCcw size={11} />
                        <span>Retry</span>
                      </button>
                    )}
                    {queryResponse.intent?.targetSurface && queryResponse.intent.targetSurface !== 'COMPANION' && (
                      <button
                        type="button"
                        onClick={() => onNavigateSurface(queryResponse.intent.targetSurface)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '5px',
                          border: `1px solid ${tokens.borderMuted}`,
                          backgroundColor: tokens.bgMain,
                          color: tokens.textPrimary,
                          fontSize: '11px',
                          cursor: 'pointer',
                        }}
                      >
                        Open {queryResponse.intent.targetSurface}
                      </button>
                    )}
                  </div>
                </div>

                <pre
                  style={{
                    margin: 0,
                    whiteSpace: 'pre-wrap',
                    fontFamily: tokens.fontSans,
                    fontSize: '13px',
                    lineHeight: 1.55,
                    color: tokens.textPrimary,
                  }}
                >
                  {queryResponse.answer}
                </pre>

                {Array.isArray(queryResponse.groundedCitations) && queryResponse.groundedCitations.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontSize: '11.5px', fontWeight: 600, color: tokens.textSecondary }}>
                      Verified Source Citations
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {queryResponse.groundedCitations.map((cit: any, idx: number) => {
                        const docId = cit.documentId ?? cit.fileName ?? cit.title
                        const page = typeof cit.pageNumber === 'number' && cit.pageNumber > 0 ? cit.pageNumber : 1
                        return (
                          <button
                            key={`${docId ?? 'cit'}-${idx}`}
                            type="button"
                            onClick={() => {
                              if (docId && onOpenDocumentAtPage) {
                                onOpenDocumentAtPage(String(docId), page, cit.excerpt)
                              }
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '5px 9px',
                              borderRadius: '6px',
                              border: `1px solid ${tokens.borderMuted}`,
                              backgroundColor: tokens.bgMain,
                              color: tokens.accentTelemetry,
                              fontSize: '11px',
                              cursor: docId && onOpenDocumentAtPage ? 'pointer' : 'default',
                              textAlign: 'left',
                            }}
                          >
                            <FileText size={12} />
                            <span>
                              {cit.title || cit.fileName || 'Document'} · p.{page}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ) : Array.isArray(queryResponse.citations) && queryResponse.citations.length > 0 ? (
                  <div style={{ fontSize: '11.5px', color: tokens.textMuted }}>
                    <strong>Citations:</strong> {queryResponse.citations.join(' • ')}
                  </div>
                ) : null}

                {conversationHistory.length > 1 && (
                  <div style={{ borderTop: `1px solid ${tokens.borderHairline}`, paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 600, color: tokens.textMuted }}>
                      Recent History ({conversationHistory.length})
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {conversationHistory.slice(0, 6).map((item, idx) => (
                        <button
                          key={`${item.timestamp}-${idx}`}
                          type="button"
                          onClick={() => setQueryResponse(item.response)}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '5px',
                            border: `1px solid ${tokens.borderHairline}`,
                            backgroundColor: tokens.bgMain,
                            color: tokens.textSecondary,
                            fontSize: '11px',
                            cursor: 'pointer',
                            maxWidth: '220px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.query}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div
                style={{
                  padding: '20px',
                  borderRadius: '8px',
                  border: `1px solid ${tokens.borderHairline}`,
                  backgroundColor: tokens.bgSurface,
                  fontSize: '13px',
                  color: tokens.textMuted,
                }}
              >
                Ask a question in deterministic Mode 0. All answers are grounded in your local SQLite records with explicit citations.
              </div>
            )}
          </div>
        )}

        {/* TAB 2: KNOWLEDGE & COLLISIONS */}
        {activeTab === 'KNOWLEDGE' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {stateLoading ? (
              <div style={{ fontSize: '13px', color: tokens.textMuted }}>Loading knowledge state...</div>
            ) : (
              <>
                {((stateData?.summary?.totalSkills ?? 0) > 0 ||
                  (stateData?.graph?.nodes?.length ?? 0) > 0 ||
                  (stateData?.summary?.contradictoryCount ?? 0) > 0) && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
                    <div style={{ padding: '12px', borderRadius: '8px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgSurface }}>
                      <div style={{ fontSize: '11px', color: tokens.textMuted }}>Tracked Skills</div>
                      <div style={{ fontSize: '20px', fontWeight: 700 }}>{stateData?.summary?.totalSkills ?? 0}</div>
                    </div>
                    <div style={{ padding: '12px', borderRadius: '8px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgSurface }}>
                      <div style={{ fontSize: '11px', color: tokens.textMuted }}>Graph Nodes / Edges</div>
                      <div style={{ fontSize: '20px', fontWeight: 700 }}>
                        {stateData?.graph?.nodes?.length ?? 0} / {stateData?.graph?.edges?.length ?? 0}
                      </div>
                    </div>
                    <div style={{ padding: '12px', borderRadius: '8px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgSurface }}>
                      <div style={{ fontSize: '11px', color: tokens.textMuted }}>Contradictions</div>
                      <div style={{ fontSize: '20px', fontWeight: 700, color: tokens.accentDanger }}>
                        {stateData?.summary?.contradictoryCount ?? 0}
                      </div>
                    </div>
                  </div>
                )}

                <h2 style={{ margin: '4px 0 0 0', fontSize: '14px', fontWeight: 600 }}>
                  Cross-Workspace Knowledge Collisions
                </h2>
                {collisions.length === 0 ? (
                  <div style={{ padding: '14px', borderRadius: '8px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgSurface, fontSize: '12.5px', color: tokens.textMuted }}>
                    No cross-workspace collisions discovered yet. Add courses, DSA topics, projects, or radar opportunities to surface connections.
                  </div>
                ) : (
                  collisions.map((col) => (
                    <div
                      key={col.id}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '8px',
                        border: `1px solid ${tokens.borderHairline}`,
                        backgroundColor: tokens.bgSurface,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: '240px' }}>
                        <div style={{ fontSize: '13px', fontWeight: 600 }}>
                          {col.leftRef.title} ↔ {col.rightRef.title}{' '}
                          <span style={{ fontSize: '10.5px', fontFamily: tokens.fontMono, color: tokens.accentBrass }}>
                            [{col.status}]
                          </span>
                        </div>
                        <div style={{ fontSize: '12px', color: tokens.textMuted, marginTop: '3px' }}>
                          {col.rationale}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => void handleRespondCollision(col.id, 'ACCEPTED')}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '5px',
                            border: `1px solid ${tokens.borderMuted}`,
                            backgroundColor: tokens.bgMain,
                            color: '#81B29A',
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          Accept Link
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRespondCollision(col.id, 'DISMISSED')}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '5px',
                            border: `1px solid ${tokens.borderMuted}`,
                            backgroundColor: tokens.bgMain,
                            color: tokens.textMuted,
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))
                )}

                {knowledgeState.length > 0 && (
                  <>
                    <h2 style={{ margin: '8px 0 0 0', fontSize: '14px', fontWeight: 600 }}>
                      Engineering Knowledge State (Sample)
                    </h2>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '8px' }}>
                      {knowledgeState.slice(0, 8).map((item) => (
                        <div
                          key={item.skillId}
                          style={{
                            padding: '10px 12px',
                            borderRadius: '6px',
                            border: `1px solid ${tokens.borderHairline}`,
                            backgroundColor: tokens.bgSurface,
                            fontSize: '12px',
                          }}
                        >
                          <div style={{ fontWeight: 600 }}>{item.skillName}</div>
                          <div style={{ color: tokens.textMuted, fontSize: '11px', marginTop: '2px' }}>
                            {item.effectiveLevel} • Uncertainty: {item.uncertainty}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 3: PERSONAL MEMORY */}
        {activeTab === 'MEMORY' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <form
              onSubmit={handleSaveMemory}
              style={{
                padding: '14px',
                borderRadius: '8px',
                border: `1px solid ${tokens.borderHairline}`,
                backgroundColor: tokens.bgSurface,
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <select
                  value={memCategory}
                  onChange={(e) => setMemCategory(e.target.value as PersonalMemoryCategory)}
                  style={{
                    padding: '6px 8px',
                    borderRadius: '5px',
                    border: `1px solid ${tokens.borderMuted}`,
                    backgroundColor: tokens.bgMain,
                    color: tokens.textPrimary,
                    fontSize: '12px',
                  }}
                >
                  {PERSONAL_MEMORY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <select
                  value={memScope}
                  onChange={(e) => setMemScope(e.target.value as PersonalMemoryScope)}
                  style={{
                    padding: '6px 8px',
                    borderRadius: '5px',
                    border: `1px solid ${tokens.borderMuted}`,
                    backgroundColor: tokens.bgMain,
                    color: tokens.textPrimary,
                    fontSize: '12px',
                  }}
                >
                  {(['GLOBAL', 'STUDY', 'DSA', 'PROJECTS', 'RADAR', 'CAREER'] as const).map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
                <PortolanCheckbox
                  size="sm"
                  accent="brass"
                  checked={memSessionOnly}
                  onChange={setMemSessionOnly}
                  label={<span style={{ fontSize: '12px', color: tokens.textSecondary }}>Temporary Session Context</span>}
                />
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  value={memContent}
                  onChange={(e) => setMemContent(e.target.value)}
                  placeholder="Save a learning preference, career goal, or study constraint..."
                  style={{
                    flex: 1,
                    padding: '8px 10px',
                    borderRadius: '5px',
                    border: `1px solid ${tokens.borderMuted}`,
                    backgroundColor: tokens.bgMain,
                    color: tokens.textPrimary,
                    fontSize: '12.5px',
                  }}
                />
                <button
                  type="submit"
                  style={{
                    padding: '8px 14px',
                    borderRadius: '5px',
                    border: 'none',
                    backgroundColor: tokens.accentBrass,
                    color: '#101214',
                    fontWeight: 600,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  Save Memory
                </button>
              </div>
            </form>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => void handleClearTemp()}
                style={{
                  padding: '6px 10px',
                  borderRadius: '5px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgSurface,
                  color: tokens.textSecondary,
                  fontSize: '11.5px',
                  cursor: 'pointer',
                }}
              >
                Clear Temporary Session Context
              </button>
              <button
                type="button"
                onClick={() => void handleExportMemories()}
                style={{
                  padding: '6px 10px',
                  borderRadius: '5px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgSurface,
                  color: tokens.textSecondary,
                  fontSize: '11.5px',
                  cursor: 'pointer',
                }}
              >
                Export Active Memories (JSON)
              </button>
            </div>

            {exportPreview && (
              <pre
                style={{
                  padding: '10px',
                  borderRadius: '6px',
                  border: `1px solid ${tokens.borderHairline}`,
                  backgroundColor: tokens.bgSurface,
                  fontSize: '11px',
                  maxHeight: '180px',
                  overflowY: 'auto',
                }}
              >
                {exportPreview}
              </pre>
            )}

            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, marginBottom: '6px' }}>
                Category Controls (click to disable/enable)
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {categoryPrefs.map((pref) => (
                  <button
                    key={pref.category}
                    type="button"
                    onClick={() => void handleToggleCategory(pref.category, !pref.disabled)}
                    style={{
                      padding: '4px 8px',
                      borderRadius: '4px',
                      border: `1px solid ${pref.disabled ? '#E06C75' : tokens.borderMuted}`,
                      backgroundColor: tokens.bgSurface,
                      color: pref.disabled ? '#E06C75' : tokens.textSecondary,
                      fontSize: '10.5px',
                      cursor: 'pointer',
                    }}
                  >
                    {pref.category}: {pref.disabled ? 'DISABLED' : 'ACTIVE'}
                  </button>
                ))}
              </div>
            </div>

            {memories.length === 0 ? (
              <div style={{ padding: '14px', borderRadius: '8px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgSurface, fontSize: '12.5px', color: tokens.textMuted }}>
                No personal memories saved yet.
              </div>
            ) : (
              memories.map((mem) => (
                <div
                  key={mem.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.borderHairline}`,
                    backgroundColor: tokens.bgSurface,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  {editingMemoryId === mem.id ? (
                    <form
                      onSubmit={handleSaveCorrection}
                      style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
                    >
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <select
                          aria-label="Correction category"
                          value={editMemCategory}
                          onChange={(e) => setEditMemCategory(e.target.value as PersonalMemoryCategory)}
                          style={{
                            padding: '5px 8px',
                            borderRadius: '5px',
                            border: `1px solid ${tokens.borderMuted}`,
                            backgroundColor: tokens.bgMain,
                            color: tokens.textPrimary,
                            fontSize: '11.5px',
                          }}
                        >
                          {PERSONAL_MEMORY_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Correction scope"
                          value={editMemScope}
                          onChange={(e) => setEditMemScope(e.target.value as PersonalMemoryScope)}
                          style={{
                            padding: '5px 8px',
                            borderRadius: '5px',
                            border: `1px solid ${tokens.borderMuted}`,
                            backgroundColor: tokens.bgMain,
                            color: tokens.textPrimary,
                            fontSize: '11.5px',
                          }}
                        >
                          {(['GLOBAL', 'STUDY', 'DSA', 'PROJECTS', 'RADAR', 'CAREER'] as const).map((sc) => (
                            <option key={sc} value={sc}>
                              {sc}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        aria-label="Edit memory content"
                        value={editMemContent}
                        onChange={(e) => setEditMemContent(e.target.value)}
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          padding: '7px 10px',
                          borderRadius: '5px',
                          border: `1px solid ${tokens.borderMuted}`,
                          backgroundColor: tokens.bgMain,
                          color: tokens.textPrimary,
                          fontSize: '12.5px',
                        }}
                      />
                      {editMemError && (
                        <div style={{ fontSize: '11.5px', color: '#E06C75' }}>{editMemError}</div>
                      )}
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="submit"
                          style={{
                            padding: '5px 10px',
                            borderRadius: '4px',
                            border: 'none',
                            backgroundColor: tokens.accentBrass,
                            color: '#101214',
                            fontWeight: 600,
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          Save Correction
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelEditMemory}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '4px',
                            border: `1px solid ${tokens.borderMuted}`,
                            backgroundColor: tokens.bgMain,
                            color: tokens.textSecondary,
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: mem.disabled ? '#E06C75' : tokens.accentBrass }}>
                          {mem.category} • {mem.scope} • {mem.retentionPolicy}
                          {mem.disabled ? ' • [DISABLED]' : ''}
                        </div>
                        <div style={{ fontSize: '12.5px', marginTop: '3px', opacity: mem.disabled ? 0.65 : 1 }}>{mem.content}</div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => handleStartEditMemory(mem)}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '4px',
                            border: `1px solid ${tokens.borderMuted}`,
                            backgroundColor: tokens.bgMain,
                            color: tokens.accentBrass,
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleMemoryDisabled(mem)}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '4px',
                            border: `1px solid ${tokens.borderMuted}`,
                            backgroundColor: tokens.bgMain,
                            color: tokens.textSecondary,
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          {mem.disabled ? 'Enable' : 'Disable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMemory(mem.id)}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '4px',
                            border: `1px solid ${tokens.borderMuted}`,
                            backgroundColor: tokens.bgMain,
                            color: '#E06C75',
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 4: WORKFLOWS & REFLECTION */}
        {activeTab === 'WORKFLOWS' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {(
                [
                  ['EXAM_PREP', 'A: Exam Prep'],
                  ['THEORY_TO_PROJECT', 'B: Theory → Project'],
                  ['OPPORTUNITY_PREP', 'C: Opportunity Prep'],
                  ['RESUME_TO_INTERVIEW', 'D: Resume → Interview'],
                  ['WEEKLY_REFLECTION', 'E: Weekly Reflection'],
                ] as const
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => void handleRunWorkflow(kind)}
                  style={tabButtonStyle(selectedWorkflow === kind)}
                >
                  {label}
                </button>
              ))}
            </div>

            {workflowLoading ? (
              <div style={{ fontSize: '13px', color: tokens.textMuted }}>Running workflow...</div>
            ) : workflowResult ? (
              <pre
                style={{
                  margin: 0,
                  padding: '14px',
                  borderRadius: '8px',
                  border: `1px solid ${tokens.borderHairline}`,
                  backgroundColor: tokens.bgSurface,
                  fontSize: '12px',
                  whiteSpace: 'pre-wrap',
                  overflowX: 'auto',
                }}
              >
                {JSON.stringify(workflowResult, null, 2)}
              </pre>
            ) : (
              <div style={{ padding: '16px', borderRadius: '8px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgSurface, fontSize: '12.5px', color: tokens.textMuted }}>
                Select any workflow above to generate a deterministic, evidence-grounded plan.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
