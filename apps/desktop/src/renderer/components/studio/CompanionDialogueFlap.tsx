import React, { useState, useRef, useEffect } from 'react'
import { FolioThemeTokens, CODEX_LAYOUT } from './telemetryCodexTokens.js'
import { renderMarkdownWithMath } from '../../utils/markdown.js'
import type { ChatMessage } from './panelTypes.js'
import { MascotId } from './MascotFamily.js'
import { SPECIALIST_CONFIGS, RichContentPayload } from './SpecialistEngine.js'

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
  readonly onSelectCompanion: (companion: MascotId) => void
  readonly onSendMessage: (text: string) => void
  readonly onCloseFlap: () => void
  readonly onOpenAdaFolio?: () => void
  readonly onOpenRichContent?: (content: RichContentPayload) => void
  readonly activeWorkspaceContext?: WorkspaceContextInfo | null
}

interface CompanionMeta {
  readonly id: MascotId
  readonly name: string
  readonly title: string
  readonly roleTagline: string
  readonly accentColor: string
  readonly iconPath: string
}

const COMPANIONS: readonly CompanionMeta[] = [
  {
    id: 'grav',
    name: 'Grav',
    title: 'Astrolabe Lynx',
    roleTagline: 'Companion & Coordinator',
    accentColor: '#F4A261',
    iconPath: 'assets/grav/grav-head-icon-24.png',
  },
  {
    id: 'ada',
    name: 'Ada',
    title: 'Origami Owl',
    roleTagline: 'Study & Coursework Specialist',
    accentColor: '#81B29A',
    iconPath: 'assets/ada/ada-head-icon-24.png',
  },
  {
    id: 'pixel',
    name: 'Pixel',
    title: 'Prismatic Chameleon',
    roleTagline: 'Visual & UI Design Specialist',
    accentColor: '#FF7B72',
    iconPath: 'assets/pixel/pixel-head-icon-24.png',
  },
  {
    id: 'cipher',
    name: 'Cipher',
    title: 'Mechanical Beetle',
    roleTagline: 'Backend, Systems & DB Specialist',
    accentColor: '#4A89C8',
    iconPath: 'assets/cipher/cipher-head-icon-24.png',
  },
  {
    id: 'scout',
    name: 'Scout',
    title: 'Explorer Jerboa',
    roleTagline: 'Research & Source Specialist',
    accentColor: '#E9C46A',
    iconPath: 'assets/scout/scout-head-icon-24.png',
  },
]

const DEFAULT_FLAP_WIDTH = 320
const MIN_FLAP_WIDTH = 260
const MIN_WORKSPACE_WIDTH = 440

export const CompanionDialogueFlap: React.FC<CompanionDialogueFlapProps> = ({
  isOpen,
  tokens,
  activeCompanion,
  messages,
  onSelectCompanion,
  onSendMessage,
  onCloseFlap,
  onOpenAdaFolio,
  onOpenRichContent,
  activeWorkspaceContext,
}) => {
  const [inputText, setInputText] = useState('')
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
  const inputRef = useRef<HTMLInputElement>(null)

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

  const currentMeta = COMPANIONS.find((c) => c.id === activeCompanion) || COMPANIONS[0]
  const currentConfig = SPECIALIST_CONFIGS[activeCompanion]

  const handleSend = () => {
    if (!inputText.trim()) return
    onSendMessage(inputText.trim())
    setInputText('')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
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
      aria-label={`${currentMeta.name} Dialogue Flap`}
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
      {/* ── 1. COMPANION SELECTION TABS (5 COMPANIONS) ── */}
      <nav
        aria-label="Companion Tabs"
        style={{
          display: 'flex',
          backgroundColor: tokens.bgElevated,
          borderBottom: `1px solid ${tokens.borderHairline}`,
          padding: '6px 8px 0 8px',
          gap: '4px',
          overflowX: 'auto',
          flexShrink: 0,
        }}
      >
        {COMPANIONS.map((companion) => {
          const isActive = companion.id === activeCompanion
          return (
            <button
              key={companion.id}
              id={`flap-tab-${companion.id}`}
              onClick={() => onSelectCompanion(companion.id)}
              title={`${companion.name} (${companion.title})`}
              aria-selected={isActive}
              style={{
                flex: 1,
                minWidth: isCompact ? '42px' : '48px',
                padding: isCompact ? '4px 2px' : '6px 4px',
                borderRadius: '6px 6px 0 0',
                fontSize: isCompact ? '10px' : '11px',
                fontFamily: tokens.fontMono,
                fontWeight: isActive ? 700 : 500,
                border: 'none',
                borderBottom: isActive ? `2px solid ${companion.accentColor}` : '2px solid transparent',
                backgroundColor: isActive
                  ? tokens.name === 'slate'
                    ? 'rgba(255, 255, 255, 0.06)'
                    : 'rgba(0, 0, 0, 0.05)'
                  : 'transparent',
                color: isActive ? tokens.textPrimary : tokens.textMuted,
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '2px',
                transition: 'all 0.15s ease',
              }}
            >
              <img
                src={companion.iconPath}
                width={isCompact ? 18 : 20}
                height={isCompact ? 18 : 20}
                alt={companion.name}
                style={{
                  objectFit: 'contain',
                  filter: isActive ? `drop-shadow(0 0 3px ${companion.accentColor}66)` : 'grayscale(30%)',
                }}
              />
              <span style={{ fontSize: '10px', letterSpacing: '0.02em' }}>{companion.name}</span>
            </button>
          )
        })}

        {/* Close / Fold Button */}
        <button
          id="flap-close-btn"
          onClick={onCloseFlap}
          title="Fold Dialogue Flap (Esc)"
          aria-label="Fold Dialogue Flap"
          style={{
            backgroundColor: 'transparent',
            border: 'none',
            color: tokens.textMuted,
            cursor: 'pointer',
            padding: '4px 6px',
            alignSelf: 'center',
            marginBottom: '4px',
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
      </nav>

      {/* ── 2. ACTIVE COMPANION IDENTITY & HONEST MODEL STATUS ── */}
      <header
        style={{
          padding: isCompact ? '8px 12px' : '10px 14px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: tokens.bgElevated,
          gap: '8px',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <div
            style={{
              width: isCompact ? '28px' : '32px',
              height: isCompact ? '28px' : '32px',
              borderRadius: '6px',
              border: `1px solid ${currentMeta.accentColor}55`,
              backgroundColor: tokens.name === 'slate' ? '#12161A' : '#EFE9DC',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <img
              src={currentMeta.iconPath}
              width={isCompact ? 22 : 24}
              height={isCompact ? 22 : 24}
              alt={currentMeta.name}
              style={{ objectFit: 'contain' }}
            />
          </div>
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <div
              style={{
                fontSize: isCompact ? '12px' : '13px',
                fontWeight: 700,
                color: tokens.textPrimary,
                fontFamily: tokens.fontSans,
                lineHeight: 1.2,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {currentMeta.name}{' '}
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 500,
                  color: tokens.textMuted,
                  fontFamily: tokens.fontMono,
                }}
              >
                ({currentMeta.title})
              </span>
            </div>
            <div
              style={{
                fontSize: isCompact ? '9px' : '10px',
                color: tokens.textSecondary,
                fontFamily: tokens.fontMono,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {currentMeta.roleTagline}
            </div>
          </div>
        </div>

        {/* Honest Model Inference Status (Never fabricate live inference) */}
        <div
          id="flap-model-status-pill"
          title="Inference Engine: Deterministic Local Assistant (Offline)"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '2px 6px',
            borderRadius: '10px',
            backgroundColor: tokens.name === 'slate' ? '#101418' : '#E4DDD0',
            border: `1px solid ${tokens.borderHairline}`,
            fontSize: '9px',
            fontFamily: tokens.fontMono,
            color: tokens.textMuted,
            whiteSpace: 'nowrap',
            flexShrink: 0,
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
          <span>Offline • Local</span>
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
            <span style={{ color: currentMeta.accentColor, fontWeight: 700 }}>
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
                color: currentMeta.accentColor,
                marginBottom: '6px',
                fontFamily: tokens.fontMono,
              }}
            >
              {currentMeta.name} is online
            </div>
            {currentConfig?.welcomeMessage || `Ready to assist with ${currentMeta.roleTagline}.`}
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
                    : `${currentMeta.accentColor}33`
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
                  color: isUser ? tokens.accentBrass : currentMeta.accentColor,
                  marginBottom: '4px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '6px',
                }}
              >
                <span>{isUser ? 'You' : `${currentMeta.name} • ${currentMeta.title}`}</span>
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
                    backgroundColor: tokens.name === 'slate' ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.05)',
                    border: `1px solid ${currentMeta.accentColor}44`,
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
                        color: currentMeta.accentColor,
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
                      backgroundColor: `${currentMeta.accentColor}1F`,
                      border: `1px solid ${currentMeta.accentColor}55`,
                      color: currentMeta.accentColor,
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
                      e.currentTarget.style.backgroundColor = `${currentMeta.accentColor}33`
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = `${currentMeta.accentColor}1F`
                    }}
                  >
                    <span>Open in workspace</span>
                    <span style={{ fontSize: '13px' }}>↗</span>
                  </button>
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
                e.currentTarget.style.borderColor = currentMeta.accentColor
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

      {/* ── 6. INPUT PROMPT BAR (AUTOFOCUS & ENTER TO SEND) ── */}
      <footer
        style={{
          padding: isCompact ? '8px 10px' : '10px 12px',
          borderTop: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgElevated,
          display: 'flex',
          gap: '6px',
          flexShrink: 0,
        }}
      >
        <input
          ref={inputRef}
          id="flap-input-field"
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Message ${currentMeta.name}...`}
          style={{
            flex: 1,
            backgroundColor: tokens.bgSurface,
            color: tokens.textPrimary,
            border: `1px solid ${tokens.borderHairline}`,
            borderRadius: '6px',
            padding: isCompact ? '6px 8px' : '7px 10px',
            fontSize: isCompact ? '11.5px' : '12px',
            fontFamily: tokens.fontSans,
            outline: 'none',
          }}
        />
        <button
          id="flap-send-btn"
          onClick={handleSend}
          aria-label={`Send to ${currentMeta.name}`}
          style={{
            backgroundColor: currentMeta.accentColor,
            color: tokens.name === 'slate' ? '#101214' : '#FFFFFF',
            border: 'none',
            borderRadius: '6px',
            padding: isCompact ? '0 10px' : '0 12px',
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
      </footer>
    </aside>
  )
}
