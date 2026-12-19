import React, { useState, useRef, useEffect } from 'react'
import { Copy, Check, RotateCcw, Square, ChevronDown, ChevronRight, X } from 'lucide-react'
import { FolioThemeTokens, CODEX_LAYOUT, type MeridianModePref } from './telemetryCodexTokens.js'
import { renderMarkdownWithMath } from '../../utils/markdown.js'
import { getDesktopBridge } from '../../bridge.js'
import type { ChatMessage } from './panelTypes.js'
import { MascotId } from './MascotFamily.js'
import { MeridianAvatar, type MeridianState } from '../brand/MeridianAvatar.js'
import { SPECIALIST_CONFIGS, RichContentPayload } from './SpecialistEngine.js'
import type { CompanionPipelineEvent } from '../companion/UniversalCompanionView.js'

export interface WorkspaceContextInfo {
  readonly nodeId?: string
  readonly collectionName?: string
  readonly collectionType?: 'SUBJECT' | 'PROJECT'
  readonly documentTitle?: string
  readonly verified?: boolean
  readonly verifiedAt?: string
  readonly persistedContent?: string
}

export interface CompanionDialogueFlapProps {
  readonly isOpen: boolean
  readonly tokens: FolioThemeTokens
  readonly activeCompanion: MascotId
  readonly messages: readonly ChatMessage[]
  readonly onSelectCompanion?: (companion: MascotId) => void
  readonly onSendMessage: (text: string) => void
  readonly onStopGeneration?: () => void
  readonly onRetryLast?: () => void
  readonly isGenerating?: boolean
  readonly onCloseFlap: () => void
  readonly onOpenAdaFolio?: () => void
  readonly onOpenRichContent?: (content: RichContentPayload) => void
  readonly onOpenDocumentAtPage?: (documentIdOrName: string, pageNumber: number, excerpt?: string) => void
  readonly activeWorkspaceContext?: WorkspaceContextInfo | null
  readonly pipelineEvents?: readonly CompanionPipelineEvent[]
  readonly reducedMotion?: boolean
  readonly meridianMode?: MeridianModePref
}

const MERIDIAN_META = {
  name: 'Meridian',
  title: 'Engineering Companion',
  roleTagline: 'Grounded study, code, and engineering guidance',
} as const

const DEFAULT_FLAP_WIDTH = 320
const MIN_FLAP_WIDTH = 260
const MIN_WORKSPACE_WIDTH = 440

export const CompanionDialogueFlap: React.FC<CompanionDialogueFlapProps> = ({
  isOpen,
  tokens,
  activeCompanion,
  messages,
  onSendMessage,
  onStopGeneration,
  onRetryLast,
  isGenerating = false,
  onCloseFlap,
  onOpenAdaFolio,
  onOpenRichContent,
  onOpenDocumentAtPage,
  activeWorkspaceContext,
  pipelineEvents = [],
  reducedMotion = false,
  meridianMode = 'animated',
}) => {
  const [inputText, setInputText] = useState('')
  const [meridianQuiet, setMeridianQuiet] = useState(false)
  const [providerStatus, setProviderStatus] = useState<'Mode 0 Offline' | 'Ollama' | 'BYOK'>('Mode 0 Offline')
  const [contextChipDismissed, setContextChipDismissed] = useState(false)
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null)
  const [activityDrawerOpen, setActivityDrawerOpen] = useState(false)
  const isAiConnected = providerStatus !== 'Mode 0 Offline'
  const [windowWidth, setWindowWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  )
  const [preferredWidth, setPreferredWidth] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('gravitas_dialogue_flap_width')
        if (saved) {
          const val = parseInt(saved, 10)
          if (!isNaN(val) && val >= MIN_FLAP_WIDTH && val <= 600) {
            return val
          }
        }
      } catch {}
    }
    return DEFAULT_FLAP_WIDTH
  })
  const [isResizing, setIsResizing] = useState(false)
  const streamEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Track window width for dynamic bounds and compact fallback at <= 1120px (e.g. 1024x640)
  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Auto scroll to latest message when messages update or flap opens
  useEffect(() => {
    if (isOpen) {
      streamEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, isOpen])

  // Detect active AI provider status (Mode 0 Offline / Ollama / BYOK)
  useEffect(() => {
    if (!isOpen) return
    const bridge = getDesktopBridge() as any
    if (!bridge) return
    const detect = async () => {
      try {
        if (bridge.getLocalAiStatus) {
          const local = await bridge.getLocalAiStatus()
          if (local?.daemonAvailable && Array.isArray(local.models) && local.models.length > 0) {
            setProviderStatus('Ollama')
            return
          }
        }
        if (bridge.aiListProviders) {
          const providers = await bridge.aiListProviders()
          if (Array.isArray(providers) && providers.some((p: any) => p.enabled && p.consented)) {
            setProviderStatus('BYOK')
            return
          }
        }
      } catch {}
      setProviderStatus('Mode 0 Offline')
    }
    void detect()
  }, [isOpen])

  // Reset dismissed context chip when workspace context changes
  useEffect(() => {
    setContextChipDismissed(false)
  }, [activeWorkspaceContext?.collectionName, activeWorkspaceContext?.documentTitle])

  // Auto-expand multiline composer
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(130, Math.max(34, el.scrollHeight))}px`
  }, [inputText])

  // Focus input and handle Escape key to close flap
  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus()

      const handleGlobalKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onCloseFlap()
        }
      }
      window.addEventListener('keydown', handleGlobalKeyDown)
      return () => window.removeEventListener('keydown', handleGlobalKeyDown)
    }
  }, [isOpen, activeCompanion, onCloseFlap])

  // Dynamic maximum width calculation: leaves at least minWorkspaceWidth (440px) and spine (44px)
  const spineWidth = CODEX_LAYOUT.spineWidth
  const maxDynamicWidth = Math.max(
    MIN_FLAP_WIDTH,
    Math.min(520, windowWidth - spineWidth - MIN_WORKSPACE_WIDTH)
  )

  const isCompact = windowWidth <= 1120
  const effectiveWidth = isCompact
    ? Math.min(260, maxDynamicWidth)
    : Math.min(Math.max(preferredWidth, MIN_FLAP_WIDTH), maxDynamicWidth)

  // Drag-to-resize mouse listeners
  useEffect(() => {
    if (!isResizing) return

    const handleMouseMove = (e: MouseEvent) => {
      // Panel is docked at right, so dragging cursor leftwards increases flap width
      const rawWidth = window.innerWidth - e.clientX
      const clamped = Math.min(Math.max(rawWidth, MIN_FLAP_WIDTH), maxDynamicWidth)
      setPreferredWidth(clamped)
    }

    const handleMouseUp = (e: MouseEvent) => {
      setIsResizing(false)
      const rawWidth = window.innerWidth - e.clientX
      const clamped = Math.min(Math.max(rawWidth, MIN_FLAP_WIDTH), maxDynamicWidth)
      try {
        localStorage.setItem('gravitas_dialogue_flap_width', String(clamped))
      } catch {}
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isResizing, maxDynamicWidth])

  if (!isOpen) return null

  const currentConfig = SPECIALIST_CONFIGS[activeCompanion]

  const handleSend = () => {
    if (!inputText.trim()) return
    onSendMessage(inputText.trim())
    setInputText('')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleResetWidth = () => {
    const reset = Math.min(DEFAULT_FLAP_WIDTH, maxDynamicWidth)
    setPreferredWidth(reset)
    try {
      localStorage.setItem('gravitas_dialogue_flap_width', String(reset))
    } catch {}
  }

  const handleSeparatorKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      const next = Math.min(effectiveWidth + 16, maxDynamicWidth)
      setPreferredWidth(next)
      try { localStorage.setItem('gravitas_dialogue_flap_width', String(next)) } catch {}
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      const next = Math.max(effectiveWidth - 16, MIN_FLAP_WIDTH)
      setPreferredWidth(next)
      try { localStorage.setItem('gravitas_dialogue_flap_width', String(next)) } catch {}
    } else if (e.key === 'Home') {
      e.preventDefault()
      setPreferredWidth(MIN_FLAP_WIDTH)
      try { localStorage.setItem('gravitas_dialogue_flap_width', String(MIN_FLAP_WIDTH)) } catch {}
    } else if (e.key === 'End') {
      e.preventDefault()
      setPreferredWidth(maxDynamicWidth)
      try { localStorage.setItem('gravitas_dialogue_flap_width', String(maxDynamicWidth)) } catch {}
    }
  }

  return (
    <aside
      id="companion-dialogue-flap"
      data-companion={activeCompanion}
      data-compact={isCompact ? 'true' : 'false'}
      data-width={effectiveWidth}
      aria-label="Meridian Dialogue Flap"
      style={{
        position: 'relative',
        width: `${effectiveWidth}px`,
        minWidth: `${effectiveWidth}px`,
        maxWidth: `${effectiveWidth}px`,
        height: '100%',
        backgroundColor: tokens.bgSurface,
        borderLeft: `1px solid ${tokens.borderHairline}`,
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        flexShrink: 0,
        zIndex: 40,
        boxShadow: tokens.shadowFlap,
        transition: isResizing ? 'none' : 'width 0.15s cubic-bezier(0.16, 1, 0.3, 1)',
        userSelect: isResizing ? 'none' : 'text',
      }}
    >
      {/* ── RESIZABLE DIVIDER DRAG HANDLE (GATE B) ── */}
      <div
        id="dialogue-flap-resize-handle"
        role="separator"
        aria-orientation="vertical"
        aria-valuenow={effectiveWidth}
        aria-valuemin={MIN_FLAP_WIDTH}
        aria-valuemax={maxDynamicWidth}
        aria-label="Resize Companion Dialogue Flap"
        tabIndex={0}
        onMouseDown={(e) => {
          e.preventDefault()
          setIsResizing(true)
        }}
        onDoubleClick={handleResetWidth}
        onKeyDown={handleSeparatorKeyDown}
        title="Drag to resize flap • Double-click to reset (320px) • Left/Right arrows adjust width"
        style={{
          position: 'absolute',
          left: '-4px',
          top: 0,
          bottom: 0,
          width: '8px',
          cursor: 'col-resize',
          zIndex: 50,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          outline: 'none',
        }}
      >
        <div
          style={{
            width: '2px',
            height: '48px',
            borderRadius: '2px',
            backgroundColor: isResizing
              ? tokens.accentBrass
              : 'rgba(244, 162, 97, 0.25)',
            boxShadow: isResizing ? `0 0 6px ${tokens.accentBrass}` : 'none',
            transition: 'background-color 0.15s ease, box-shadow 0.15s ease',
          }}
        />
      </div>
      {/* ── 1. MERIDIAN IDENTITY & HONEST CONNECTION STATUS ── */}
      <header
        style={{
          padding: isCompact ? '8px 12px' : '12px 14px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: tokens.bgElevated,
          gap: '8px',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          {!meridianQuiet && meridianMode !== 'hidden' && (
            <MeridianAvatar
              state={isGenerating ? 'THINKING' : isAiConnected ? 'IDLE' : 'OFFLINE'}
              tokens={tokens}
              variant="avatar"
              size={isCompact ? 34 : 44}
              reducedMotion={reducedMotion}
              staticMode={meridianMode === 'static'}
            />
          )}
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <div
              style={{
                fontSize: isCompact ? '13px' : '14px',
                fontWeight: 700,
                color: tokens.textPrimary,
                fontFamily: tokens.fontFolio,
                lineHeight: 1.2,
              }}
            >
              Meridian
            </div>
            <div
              style={{
                fontSize: '11px',
                color: tokens.textSecondary,
                fontFamily: tokens.fontSans,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              Your learning and career companion
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setMeridianQuiet((q) => !q)}
            title={meridianQuiet ? 'Show Meridian' : 'Quiet Mode (Hide Meridian)'}
            style={{
              background: 'none',
              border: `1px solid ${tokens.borderHairline}`,
              borderRadius: '6px',
              padding: '2px 6px',
              fontSize: '10px',
              color: tokens.textMuted,
              cursor: 'pointer',
            }}
          >
            {meridianQuiet ? 'Show' : 'Quiet'}
          </button>
          <div
            id="flap-model-status-pill"
            data-testid="flap-provider-badge"
            title={
              providerStatus === 'Mode 0 Offline'
                ? 'Mode 0 Offline (Deterministic Local)'
                : providerStatus === 'Ollama'
                ? 'Local Ollama Connected'
                : 'BYOK Cloud Provider Consented'
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 8px',
              borderRadius: '999px',
              backgroundColor: tokens.bgMain,
              border: `1px solid ${tokens.borderHairline}`,
              fontSize: '10px',
              fontFamily: tokens.fontMono,
              color: tokens.textSecondary,
              whiteSpace: 'nowrap',
            }}
          >
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                backgroundColor: isAiConnected ? tokens.accentSuccess : tokens.accentBrass,
              }}
            />
            <span>{providerStatus}</span>
          </div>
          <button
            id="flap-close-btn"
            type="button"
            onClick={onCloseFlap}
            title="Fold Dialogue Flap (Esc)"
            aria-label="Fold Dialogue Flap"
            style={{
              backgroundColor: 'transparent',
              border: 'none',
              color: tokens.textMuted,
              cursor: 'pointer',
              padding: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '4px',
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </header>

      {/* ── 2B. ACTIVE WORKSPACE CONTEXT CHIP (GATE C) ── */}
      {activeWorkspaceContext && (
        <div
          id="flap-workspace-context-chip"
          style={{
            padding: '5px 12px',
            backgroundColor:
              tokens.name === 'slate'
                ? 'rgba(244, 162, 97, 0.08)'
                : 'rgba(180, 100, 40, 0.06)',
            borderBottom: `1px solid ${tokens.borderHairline}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '10px',
            fontFamily: tokens.fontMono,
            gap: '6px',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              minWidth: 0,
            }}
          >
            <span style={{ color: tokens.accentBrass, fontWeight: 700 }}>
              {activeWorkspaceContext.collectionType || 'WORKSPACE'}:
            </span>
            <span style={{ color: tokens.textPrimary, fontWeight: 600 }}>
              {activeWorkspaceContext.collectionName}
            </span>
            {activeWorkspaceContext.documentTitle && (
              <span
                style={{
                  color: tokens.textSecondary,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                / {activeWorkspaceContext.documentTitle}
              </span>
            )}
          </div>
          <span
            title="Backend-verified scoping: companion only references documents actually loaded by backend. Offline deterministic execution."
            style={{
              color: '#81B29A',
              fontSize: '9px',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              gap: '3px',
            }}
          >
            <span
              style={{
                width: '5px',
                height: '5px',
                borderRadius: '50%',
                backgroundColor: '#81B29A',
              }}
            />
            {activeWorkspaceContext.verified ? 'Verified Scoped' : 'Scoped'}
          </span>
        </div>
      )}

      {/* ── 3. SPECIALIST ACTION SHORTCUT (FOLIO / WAL LINKS) ── */}
      <div
        style={{
          padding: '6px 12px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.name === 'slate' ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.03)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexShrink: 0,
        }}
      >
        <span
          style={{
            fontSize: '9.5px',
            fontFamily: tokens.fontMono,
            color: tokens.textMuted,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
          }}
        >
          Workspace Link
        </span>
        {activeCompanion === 'ada' && onOpenAdaFolio && (
          <button
            id="flap-open-ada-folio-btn"
            onClick={onOpenAdaFolio}
            style={{
              fontSize: '10px',
              fontFamily: tokens.fontMono,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              backgroundColor: 'rgba(129, 178, 154, 0.15)',
              border: '1px solid rgba(129, 178, 154, 0.35)',
              color: '#81B29A',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <span>Open Study Folio →</span>
          </button>
        )}
        {activeCompanion === 'cipher' && (
          <button
            id="flap-cipher-wal-btn"
            onClick={() => onSendMessage('Inspect SQLite WAL status')}
            style={{
              fontSize: '10px',
              fontFamily: tokens.fontMono,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              backgroundColor: 'rgba(74, 137, 200, 0.15)',
              border: '1px solid rgba(74, 137, 200, 0.35)',
              color: '#4A89C8',
              cursor: 'pointer',
            }}
          >
            Inspect SQLite WAL
          </button>
        )}
        {activeCompanion === 'grav' && (
          <button
            id="flap-grav-focus-btn"
            onClick={() => onSendMessage('Start 25m Focus')}
            style={{
              fontSize: '10px',
              fontFamily: tokens.fontMono,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              backgroundColor: 'rgba(244, 162, 97, 0.15)',
              border: '1px solid rgba(244, 162, 97, 0.35)',
              color: '#F4A261',
              cursor: 'pointer',
            }}
          >
            25m Focus Sprint
          </button>
        )}
        {activeCompanion === 'pixel' && (
          <button
            id="flap-pixel-tokens-btn"
            onClick={() => onSendMessage('Audit studio design tokens')}
            style={{
              fontSize: '10px',
              fontFamily: tokens.fontMono,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              backgroundColor: 'rgba(255, 123, 114, 0.15)',
              border: '1px solid rgba(255, 123, 114, 0.35)',
              color: '#FF7B72',
              cursor: 'pointer',
            }}
          >
            Audit Design Tokens
          </button>
        )}
        {activeCompanion === 'scout' && (
          <button
            id="flap-scout-index-btn"
            onClick={() => onSendMessage('Index all local study notes')}
            style={{
              fontSize: '10px',
              fontFamily: tokens.fontMono,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              backgroundColor: 'rgba(233, 196, 106, 0.15)',
              border: '1px solid rgba(233, 196, 106, 0.35)',
              color: '#E9C46A',
              cursor: 'pointer',
            }}
          >
            Index Study Notes
          </button>
        )}
      </div>

      {/* ── 4. CONVERSATION STREAM (SCROLLABLE) ── */}
      <div
        id="flap-conversation-stream"
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: isCompact ? '12px 10px' : '14px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        {messages.length === 0 && (
          <div
            style={{
              padding: '16px 12px',
              textAlign: 'center',
              color: tokens.textMuted,
              fontSize: '11.5px',
              fontFamily: tokens.fontSans,
              lineHeight: 1.6,
            }}
          >
            <div
              style={{
                fontSize: '12px',
                fontWeight: 600,
                color: tokens.accentBrass,
                marginBottom: '6px',
                fontFamily: tokens.fontMono,
              }}
            >
              {MERIDIAN_META.name} is online
            </div>
            {currentConfig?.welcomeMessage || `Ready to assist with ${MERIDIAN_META.roleTagline}.`}
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.sender === 'user'
          return (
            <div
              key={msg.id}
              className={`flap-bubble-${isUser ? 'user' : 'companion'}`}
              style={{
                alignSelf: isUser ? 'flex-end' : 'flex-start',
                maxWidth: isUser ? '86%' : '92%',
                backgroundColor: isUser
                  ? tokens.name === 'slate'
                    ? 'rgba(212, 163, 115, 0.14)'
                    : 'rgba(158, 84, 44, 0.12)'
                  : tokens.bgElevated,
                border: `1px solid ${
                  isUser
                    ? tokens.borderFocus
                    : tokens.borderMuted
                }`,
                borderRadius: isUser ? '10px 10px 2px 10px' : '10px 10px 10px 2px',
                padding: isCompact ? '8px 10px' : '9px 12px',
                fontSize: isCompact ? '12px' : '12.5px',
                lineHeight: 1.5,
                color: tokens.textPrimary,
                fontFamily: tokens.fontSans,
                boxShadow: isUser ? 'none' : tokens.shadowSubtle,
              }}
            >
              <div
                style={{
                  fontSize: '9px',
                  fontFamily: tokens.fontMono,
                  color: tokens.accentBrass,
                  marginBottom: '4px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '6px',
                }}
              >
                <span>{isUser ? 'You' : `${MERIDIAN_META.name} • ${MERIDIAN_META.title}`}</span>
                {msg.timestamp && (
                  <span style={{ color: tokens.textMuted, fontWeight: 400 }}>{msg.timestamp}</span>
                )}
              </div>

              <div
                style={{
                  overflowWrap: 'break-word',
                  wordBreak: 'break-word',
                }}
                dangerouslySetInnerHTML={{
                  __html: renderMarkdownWithMath(msg.text),
                }}
              />

              {/* Action Receipt (honest, non-hyped) */}
              {msg.actionReceipt && (
                <div
                  style={{
                    marginTop: '6px',
                    padding: '6px 8px',
                    borderRadius: '4px',
                    backgroundColor: tokens.name === 'slate' ? 'rgba(0,0,0,0.25)' : 'rgba(0,0,0,0.04)',
                    border: `1px solid ${tokens.borderHairline}`,
                    fontSize: '10px',
                    fontFamily: tokens.fontMono,
                  }}
                >
                  <div style={{ fontWeight: 600, color: tokens.textPrimary, marginBottom: '2px' }}>
                    {msg.actionReceipt.title}
                  </div>
                  <div style={{ color: tokens.textMuted, fontSize: '9px', lineHeight: 1.3 }}>
                    {msg.actionReceipt.details}
                  </div>
                </div>
              )}

              {/* Rich Content Preview Card with [ Open in workspace ↗ ] */}
              {msg.richContent && (
                <div
                  className="flap-rich-preview-card"
                  style={{
                    marginTop: '8px',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    backgroundColor: tokens.bgSurface,
                    border: `1px solid ${tokens.borderMuted}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span
                      style={{
                        fontSize: '9px',
                        fontFamily: tokens.fontMono,
                        fontWeight: 700,
                        color: tokens.accentBrass,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                      }}
                    >
                      {msg.richContent.badge || 'Expanded Document'}
                    </span>
                    <span style={{ fontSize: '9px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                      Workspace View
                    </span>
                  </div>

                  <div style={{ fontSize: '11.5px', fontWeight: 600, color: tokens.textPrimary }}>
                    {msg.richContent.title}
                  </div>

                  {msg.richContent.summary && (
                    <div style={{ fontSize: '11px', color: tokens.textSecondary, lineHeight: 1.4 }}>
                      {msg.richContent.summary}
                    </div>
                  )}

                  {msg.richContent.metrics && msg.richContent.metrics.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', margin: '2px 0' }}>
                      {msg.richContent.metrics.map((m, idx) => (
                        <div
                          key={idx}
                          style={{
                            fontSize: '9px',
                            fontFamily: tokens.fontMono,
                            padding: '2px 6px',
                            borderRadius: '4px',
                            backgroundColor: tokens.bgSurface,
                            border: `1px solid ${tokens.borderHairline}`,
                            color: tokens.textPrimary,
                          }}
                        >
                          <span style={{ color: tokens.textMuted }}>{m.label}: </span>
                          <span style={{ fontWeight: 600 }}>{m.value}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    id={`flap-open-workspace-${msg.richContent.id}`}
                    onClick={() => onOpenRichContent?.(msg.richContent!)}
                    style={{
                      marginTop: '2px',
                      width: '100%',
                      padding: '6px 10px',
                      borderRadius: '5px',
                      backgroundColor: tokens.accentBrassLight,
                      border: `1px solid ${tokens.borderFocus}`,
                      color: tokens.accentBrass,
                      fontSize: '11px',
                      fontFamily: tokens.fontMono,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      transition: 'background-color 0.15s ease',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = tokens.selectionBg
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = tokens.accentBrassLight
                    }}
                  >
                    <span>Open in workspace</span>
                    <span style={{ fontSize: '13px' }}>↗</span>
                  </button>
                </div>
              )}

              {!isUser && (
                <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator?.clipboard?.writeText) {
                        void navigator.clipboard.writeText(msg.text)
                        setCopiedMsgId(msg.id)
                        setTimeout(() => setCopiedMsgId(null), 1600)
                      }
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 7px',
                      borderRadius: '4px',
                      border: `1px solid ${tokens.borderHairline}`,
                      backgroundColor: 'transparent',
                      color: tokens.textMuted,
                      fontSize: '10px',
                      cursor: 'pointer',
                    }}
                  >
                    {copiedMsgId === msg.id ? <Check size={10} /> : <Copy size={10} />}
                    <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                  </button>
                  {onRetryLast && (
                    <button
                      type="button"
                      onClick={onRetryLast}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '2px 7px',
                        borderRadius: '4px',
                        border: `1px solid ${tokens.borderHairline}`,
                        backgroundColor: 'transparent',
                        color: tokens.textMuted,
                        fontSize: '10px',
                        cursor: 'pointer',
                      }}
                    >
                      <RotateCcw size={10} />
                      <span>Retry</span>
                    </button>
                  )}
                  {activeWorkspaceContext?.documentTitle && onOpenDocumentAtPage && (
                    <button
                      type="button"
                      onClick={() => onOpenDocumentAtPage(activeWorkspaceContext.documentTitle!, 1)}
                      style={{
                        padding: '2px 7px',
                        borderRadius: '4px',
                        border: `1px solid ${tokens.borderHairline}`,
                        backgroundColor: 'transparent',
                        color: tokens.accentTelemetry,
                        fontSize: '10px',
                        cursor: 'pointer',
                      }}
                    >
                      Open {activeWorkspaceContext.documentTitle}
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
        <div ref={streamEndRef} />
      </div>

      {/* ── 5. DYNAMIC SPECIALIST QUICK PROMPTS ── */}
      {currentConfig?.quickPrompts && currentConfig.quickPrompts.length > 0 && (
        <div
          id="flap-quick-prompts"
          style={{
            padding: isCompact ? '6px 8px' : '8px 10px',
            borderTop: `1px solid ${tokens.borderHairline}`,
            display: 'flex',
            gap: '6px',
            overflowX: 'auto',
            backgroundColor: tokens.bgElevated,
            flexShrink: 0,
          }}
        >
          {currentConfig.quickPrompts.slice(0, 4).map((item, idx) => (
            <button
              key={idx}
              onClick={() => onSendMessage(item.prompt)}
              title={item.prompt}
              style={{
                fontSize: '9.5px',
                fontFamily: tokens.fontMono,
                padding: '3px 7px',
                borderRadius: '4px',
                backgroundColor: tokens.bgSurface,
                color: tokens.textSecondary,
                border: `1px solid ${tokens.borderHairline}`,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                transition: 'border-color 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = tokens.accentBrass
                e.currentTarget.style.color = tokens.textPrimary
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = tokens.borderHairline
                e.currentTarget.style.color = tokens.textSecondary
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* ── 6. INPUT PROMPT BAR (MULTILINE AUTO-EXPAND & ENTER TO SEND) ── */}
      <footer
        style={{
          padding: isCompact ? '8px 10px' : '10px 12px',
          borderTop: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgElevated,
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          flexShrink: 0,
        }}
      >
        {((activeWorkspaceContext?.collectionName || activeWorkspaceContext?.documentTitle) && !contextChipDismissed) || pipelineEvents.length > 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
            {!contextChipDismissed && (activeWorkspaceContext?.documentTitle || activeWorkspaceContext?.collectionName) ? (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 7px',
                  borderRadius: '999px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgSurface,
                  color: tokens.textSecondary,
                  fontSize: '10px',
                  maxWidth: '210px',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeWorkspaceContext?.documentTitle || activeWorkspaceContext?.collectionName}
                </span>
                <button
                  type="button"
                  aria-label="Remove context chip"
                  onClick={() => setContextChipDismissed(true)}
                  style={{ background: 'transparent', border: 'none', color: tokens.textMuted, cursor: 'pointer', display: 'inline-flex', padding: 0 }}
                >
                  <X size={10} />
                </button>
              </span>
            ) : <span />}
            {pipelineEvents.length > 0 && (
              <button
                type="button"
                onClick={() => setActivityDrawerOpen((o) => !o)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  background: 'transparent',
                  border: 'none',
                  color: tokens.textMuted,
                  fontSize: '10px',
                  cursor: 'pointer',
                }}
              >
                {activityDrawerOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                <span>View activity ({pipelineEvents.length})</span>
              </button>
            )}
          </div>
        ) : null}

        {activityDrawerOpen && pipelineEvents.length > 0 && (
          <div
            style={{
              padding: '6px 8px',
              borderRadius: '6px',
              border: `1px solid ${tokens.borderHairline}`,
              backgroundColor: tokens.bgSurface,
              fontSize: '10.5px',
              display: 'flex',
              flexDirection: 'column',
              gap: '3px',
            }}
          >
            {pipelineEvents.map((ev, idx) => (
              <div key={`${ev.stage}-${idx}`} style={{ color: tokens.textSecondary }}>
                <strong style={{ color: tokens.accentTelemetry }}>{ev.stage}:</strong> {ev.detail}
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-end' }}>
          <textarea
            ref={inputRef}
            id="flap-input-field"
            rows={1}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Message ${MERIDIAN_META.name}... (Shift+Enter newline)`}
            style={{
              flex: 1,
              minHeight: '34px',
              maxHeight: '130px',
              resize: 'none',
              backgroundColor: tokens.bgSurface,
              color: tokens.textPrimary,
              border: `1px solid ${tokens.borderHairline}`,
              borderRadius: '6px',
              padding: isCompact ? '6px 8px' : '7px 10px',
              fontSize: isCompact ? '11.5px' : '12px',
              fontFamily: tokens.fontSans,
              lineHeight: 1.4,
              outline: 'none',
            }}
          />
          {isGenerating && onStopGeneration ? (
            <button
              type="button"
              onClick={onStopGeneration}
              aria-label="Stop generation"
              style={{
                backgroundColor: 'transparent',
                color: tokens.accentDanger,
                border: `1px solid ${tokens.accentDanger}`,
                borderRadius: '6px',
                padding: '7px 10px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Square size={11} />
              <span>Stop</span>
            </button>
          ) : (
            <button
              id="flap-send-btn"
              onClick={handleSend}
              aria-label={`Send to ${MERIDIAN_META.name}`}
              style={{
                backgroundColor: tokens.accentBrass,
                color: tokens.textOnAccent,
                border: 'none',
                borderRadius: '6px',
                padding: isCompact ? '7px 10px' : '7px 12px',
                fontSize: '11.5px',
                fontWeight: 700,
                cursor: 'pointer',
                fontFamily: tokens.fontMono,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              Send
            </button>
          )}
        </div>
      </footer>
    </aside>
  )
}
