/**
 * REBASE-IMPLEMENTATION-005: Socratic Tutor & Contextual Progressive Assistance
 * Socratic Tutor Drawer Component
 */

import React, { useState, useEffect, useRef, useCallback } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'
import type {
  TutorHelpLevel,
  TutorContextAnchor,
  TutorMessage,
  TutorCitation,
  TutorQueryResult,
} from '../../../types.js'
import {
  GraduationCap,
  Sparkles,
  X,
  RotateCcw,
  Send,
  Square,
  AlertCircle,
  BookOpen,
  Pin,
  Loader2,
  HelpCircle,
  Compass,
  Zap,
  Layers,
  Check,
} from 'lucide-react'

export interface SocraticTutorDrawerProps {
  readonly isOpen: boolean
  readonly onClose: () => void
  readonly courseId: string
  readonly courseCode?: string
  readonly courseName?: string
  readonly assignmentId: string
  readonly assignmentTitle?: string
  readonly assignmentSummary?: string
  readonly requirements?: readonly { readonly id: string; readonly title: string; readonly description?: string }[]
  readonly deliverables?: readonly { readonly id: string; readonly title: string }[]
  readonly constraints?: readonly string[]
  readonly concepts?: readonly string[]
  readonly anchor: TutorContextAnchor | null
  readonly onClearAnchor: () => void
  readonly onOpenSourcePage?: (pageNumber: number) => void
  readonly tokens: FolioThemeTokens
}

const LEVEL_DESCRIPTIONS: Record<TutorHelpLevel, { label: string; tag: string; description: string; icon: any }> = {
  NUDGE: {
    label: 'Level 1: Nudge',
    tag: 'L1 Nudge',
    description: 'Targeted guiding questions & small next steps to break mental blocks.',
    icon: Compass,
  },
  CONCEPT_STRATEGY: {
    label: 'Level 2: Concept & Strategy',
    tag: 'L2 Concept',
    description: 'Theoretical explanations, course note connections & architectural approaches.',
    icon: Layers,
  },
  DEEP_HELP: {
    label: 'Level 3: Deep Help',
    tag: 'L3 Deep Help',
    description: 'Analogous worked examples, debugging checklists & verification strategies.',
    icon: Zap,
  },
}

function areAnchorsEqual(
  a: TutorContextAnchor | null | undefined,
  b: TutorContextAnchor | null | undefined
): boolean {
  if (a === b) return true
  if (!a && !b) return true
  if (!a || !b) return false
  return a.type === b.type && a.id === b.id && a.title === b.title
}

export const SocraticTutorDrawer: React.FC<SocraticTutorDrawerProps> = ({
  isOpen,
  onClose,
  courseId,
  courseCode,
  courseName,
  assignmentId,
  assignmentTitle,
  assignmentSummary,
  requirements,
  deliverables,
  constraints,
  concepts,
  anchor,
  onClearAnchor,
  onOpenSourcePage,
  tokens,
}) => {
  const [messages, setMessages] = useState<TutorMessage[]>([])
  const [inputText, setInputText] = useState('')
  const [helpLevel, setHelpLevel] = useState<TutorHelpLevel>('NUDGE')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const prevAnchorRef = useRef<TutorContextAnchor | null | undefined>(undefined)

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isSubmitting])

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => textareaRef.current?.focus(), 150)
    }
  }, [isOpen])

  // Auto-grow textarea dynamically as user enters multi-line text (up to ~130px, then scroll)
  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return

    textarea.style.height = 'auto'
    const maxHeight = 130
    const minHeight = 38
    const scrollHeight = textarea.scrollHeight
    const nextHeight = Math.min(Math.max(scrollHeight, minHeight), maxHeight)
    textarea.style.height = `${nextHeight}px`
    textarea.style.overflowY = scrollHeight > maxHeight ? 'auto' : 'hidden'
  }, [inputText])

  // Detect active anchor switches and insert inline transition markers
  useEffect(() => {
    // Initial mount/open: record initial anchor without creating a transition marker
    if (prevAnchorRef.current === undefined) {
      prevAnchorRef.current = anchor
      return
    }

    if (!areAnchorsEqual(anchor, prevAnchorRef.current)) {
      prevAnchorRef.current = anchor

      // Only insert visual transition marker if there is existing conversation history
      if (messages.length > 0) {
        const anchorLabel = anchor
          ? `[${anchor.type}] ${anchor.title}`
          : 'General Assignment Context'
        const transitionContent = `Focus shifted to: ${anchorLabel}`

        setMessages((currentMessages) => {
          // Avoid duplicate consecutive transition markers
          const lastMsg = currentMessages[currentMessages.length - 1]
          if (lastMsg && lastMsg.role === 'system_transition' && lastMsg.content === transitionContent) {
            return currentMessages
          }

          const transitionMsg: TutorMessage = {
            id: `msg_trans_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            role: 'system_transition',
            content: transitionContent,
            timestamp: new Date().toISOString(),
            anchorInfo: anchorLabel,
          }
          return [...currentMessages, transitionMsg]
        })
      }
    }
  }, [anchor, messages.length])

  // Handle Send Question
  const handleSendMessage = useCallback(
    async (textToSend?: string) => {
      const text = (textToSend || inputText).trim()
      if (!text || isSubmitting) return

      const bridge = getDesktopBridge()
      if (!bridge?.queryTutor) {
        setErrorMessage('Tutor service is not available in desktop environment.')
        return
      }

      const reqId = `tutor_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
      setActiveRequestId(reqId)
      setErrorMessage(null)

      const studentMsg: TutorMessage = {
        id: `msg_std_${Date.now()}`,
        role: 'student',
        content: text,
        timestamp: new Date().toISOString(),
      }

      // Append student message immediately
      const updatedMessages = [...messages, studentMsg]
      setMessages(updatedMessages)
      setInputText('')
      setIsSubmitting(true)

      try {
        // Compile prior history - strictly student and tutor messages for LLM context
        const conversationTurns = updatedMessages.filter(
          (m): m is TutorMessage & { role: 'student' | 'tutor' } => m.role === 'student' || m.role === 'tutor'
        )
        const historyForBackend = conversationTurns.slice(0, -1).map((m) => ({
          role: m.role,
          content: m.content,
        }))

        const result: TutorQueryResult = await bridge.queryTutor({
          courseId,
          courseCode,
          courseName,
          assignmentId,
          assignmentTitle,
          assignmentSummary,
          requirements,
          deliverables,
          constraints,
          concepts,
          anchor: anchor || undefined,
          helpLevel,
          studentMessage: text,
          history: historyForBackend,
          requestId: reqId,
        })

        if (!result.success || !result.response) {
          if (result.errorCode === 'CANCELLED') {
            // Handled as cancelled
            setMessages((prev) => [
              ...prev,
              {
                id: `msg_tutor_${Date.now()}`,
                role: 'tutor',
                content: '_Tutor request was cancelled._',
                helpLevel,
                timestamp: new Date().toISOString(),
              },
            ])
          } else {
            setErrorMessage(result.errorMessage || 'Failed to get tutor response.')
          }
        } else {
          const tutorMsg: TutorMessage = {
            id: `msg_tutor_${Date.now()}`,
            role: 'tutor',
            content: result.response,
            helpLevel: result.helpLevel,
            citations: result.citations,
            timestamp: new Date().toISOString(),
          }
          setMessages((prev) => [...prev, tutorMsg])
        }
      } catch (err: any) {
        setErrorMessage(err.message || 'An unexpected error occurred while communicating with Tutor.')
      } finally {
        setIsSubmitting(false)
        setActiveRequestId(null)
      }
    },
    [
      inputText,
      isSubmitting,
      messages,
      courseId,
      courseCode,
      courseName,
      assignmentId,
      assignmentTitle,
      assignmentSummary,
      requirements,
      deliverables,
      constraints,
      concepts,
      anchor,
      helpLevel,
    ]
  )

  // Handle Stop/Cancel Generation
  const handleStopGeneration = async () => {
    if (!activeRequestId) return
    const bridge = getDesktopBridge()
    if (bridge?.cancelTutorQuery) {
      try {
        await bridge.cancelTutorQuery(activeRequestId)
      } catch (err) {
        console.warn('Failed to cancel query:', err)
      }
    }
    setIsSubmitting(false)
    setActiveRequestId(null)
  }

  // Handle Clear Conversation
  const handleClearConversation = () => {
    if (messages.length === 0) return
    if (window.confirm('Clear your Socratic Tutor conversation history for this assignment?')) {
      setMessages([])
      setErrorMessage(null)
    }
  }

  // Keyboard shortcut: Enter to send, Shift+Enter for newline
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  // Render Markdown with Citation Pill Detection
  const renderMessageContent = (content: string, citations?: readonly TutorCitation[]) => {
    const lines = content.split('\n')

    return (
      <div style={{ lineHeight: 1.6, fontSize: '13px', wordBreak: 'break-word' }}>
        {lines.map((line, lineIdx) => {
          // Empty line spacing
          if (!line.trim()) {
            return <div key={lineIdx} style={{ height: '8px' }} />
          }

          // Bullet points
          if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
            const bulletText = line.trim().substring(2)
            return (
              <div
                key={lineIdx}
                style={{
                  display: 'flex',
                  gap: '8px',
                  marginLeft: '8px',
                  marginBottom: '4px',
                }}
              >
                <span style={{ color: tokens.accentBrass }}>•</span>
                <span>{renderInlineSegments(bulletText, citations)}</span>
              </div>
            )
          }

          // Code fence lines
          if (line.trim().startsWith('```')) {
            return (
              <div
                key={lineIdx}
                style={{
                  fontFamily: tokens.fontMono,
                  fontSize: '11px',
                  color: tokens.textMuted,
                  marginTop: '4px',
                }}
              >
                {line}
              </div>
            )
          }

          return (
            <p key={lineIdx} style={{ margin: '0 0 6px 0' }}>
              {renderInlineSegments(line, citations)}
            </p>
          )
        })}
      </div>
    )
  }

  // Render Inline Segments (bold, inline code, and clickable citation pills)
  const renderInlineSegments = (text: string, citations?: readonly TutorCitation[]) => {
    // Matches [Doc, p. 2], [Doc, page 2], (Doc, p. 2), [Doc: p. 2], (Doc: page 2), [Doc, p 2], etc.
    const citationRegex = /[\[\(]([^,:\)\]]+?)(?:,|:)\s*(?:p\.?|page)\s*(\d+)[\]\)]/gi
    const parts: React.ReactNode[] = []
    let lastIndex = 0
    let match: RegExpExecArray | null

    while ((match = citationRegex.exec(text)) !== null) {
      const preText = text.substring(lastIndex, match.index)
      if (preText) {
        parts.push(renderFormattedText(preText, `pre_${lastIndex}`))
      }

      const docName = match[1].trim()
      const pageNum = parseInt(match[2], 10)

      if (!isNaN(pageNum) && pageNum > 0 && docName) {
        parts.push(
          <button
            key={`cit_${match.index}`}
            onClick={() => onOpenSourcePage?.(pageNum)}
            title={`Open ${docName} at page ${pageNum}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '1px 6px',
              margin: '0 3px',
              backgroundColor: tokens.accentBrassLight,
              border: `1px solid ${tokens.accentBrass}`,
              borderRadius: '4px',
              color: tokens.accentBrass,
              fontSize: '11px',
              fontFamily: tokens.fontMono,
              fontWeight: 600,
              cursor: onOpenSourcePage ? 'pointer' : 'default',
              verticalAlign: 'baseline',
            }}
          >
            <BookOpen size={10} />
            <span>
              {docName}, p.{pageNum}
            </span>
          </button>
        )
      } else {
        parts.push(match[0])
      }

      lastIndex = citationRegex.lastIndex
    }

    if (lastIndex < text.length) {
      parts.push(renderFormattedText(text.substring(lastIndex), `post_${lastIndex}`))
    }

    return parts.length > 0 ? parts : text
  }

  // Helper for bold and backticks in non-citation text
  const renderFormattedText = (raw: string, keyPrefix: string) => {
    // Very simple bold and code splitter
    const segments = raw.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    return segments.map((seg, idx) => {
      if (seg.startsWith('**') && seg.endsWith('**')) {
        return (
          <strong key={`${keyPrefix}_${idx}`} style={{ fontWeight: 600, color: tokens.textPrimary }}>
            {seg.slice(2, -2)}
          </strong>
        )
      }
      if (seg.startsWith('`') && seg.endsWith('`')) {
        return (
          <code
            key={`${keyPrefix}_${idx}`}
            style={{
              padding: '1px 4px',
              backgroundColor: tokens.codeBg,
              border: `1px solid ${tokens.codeBorder}`,
              borderRadius: '3px',
              fontFamily: tokens.fontMono,
              fontSize: '11px',
              color: tokens.accentBrass,
            }}
          >
            {seg.slice(1, -1)}
          </code>
        )
      }
      return seg
    })
  }

  if (!isOpen) return null

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        right: 0,
        bottom: 0,
        width: '460px',
        maxWidth: '90vw',
        backgroundColor: tokens.bgSurface,
        borderLeft: `1px solid ${tokens.borderMuted}`,
        boxShadow: tokens.shadowFlap,
        display: 'flex',
        flexDirection: 'column',
        zIndex: 100,
        boxSizing: 'border-box',
      }}
    >
      {/* ── HEADER ── */}
      <div
        style={{
          padding: '14px 18px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: tokens.bgElevated,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '6px',
              backgroundColor: tokens.accentBrassLight,
              border: `1px solid ${tokens.accentBrass}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: tokens.accentBrass,
            }}
          >
            <GraduationCap size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '13px', fontWeight: 700, color: tokens.textPrimary }}>
                Socratic Tutor
              </span>
              <span
                style={{
                  fontSize: '9px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  padding: '1px 5px',
                  borderRadius: '3px',
                  backgroundColor: tokens.accentBrassLight,
                  color: tokens.accentBrass,
                  fontFamily: tokens.fontMono,
                }}
              >
                Local AI
              </span>
            </div>
            <div style={{ fontSize: '11px', color: tokens.textMuted, fontFamily: tokens.fontMono }}>
              {courseCode ? `${courseCode} • ` : ''}
              {assignmentTitle || 'Assignment'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {messages.length > 0 && (
            <button
              onClick={handleClearConversation}
              title="Clear chat conversation"
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '6px',
                borderRadius: '4px',
                border: 'none',
                backgroundColor: 'transparent',
                color: tokens.textMuted,
                cursor: 'pointer',
              }}
            >
              <RotateCcw size={14} />
            </button>
          )}
          <button
            onClick={onClose}
            title="Close Tutor Panel"
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '6px',
              borderRadius: '4px',
              border: 'none',
              backgroundColor: 'transparent',
              color: tokens.textSecondary,
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* ── ACTIVE CONTEXT ANCHOR PILL ── */}
      {anchor && (
        <div
          style={{
            padding: '8px 16px',
            backgroundColor: tokens.accentBrassLight,
            borderBottom: `1px solid ${tokens.accentBrass}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            fontSize: '11px',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
            <Pin size={12} style={{ color: tokens.accentBrass, flexShrink: 0 }} />
            <span style={{ fontWeight: 600, color: tokens.textPrimary, whiteSpace: 'nowrap' }}>
              [{anchor.type}]:
            </span>
            <span
              style={{
                color: tokens.textPrimary,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={anchor.title}
            >
              {anchor.title}
            </span>
          </div>
          <button
            onClick={onClearAnchor}
            title="Unpin anchor (return to general assignment context)"
            style={{
              border: 'none',
              backgroundColor: 'transparent',
              color: tokens.accentBrass,
              cursor: 'pointer',
              fontSize: '11px',
              fontWeight: 600,
              padding: '2px 4px',
              borderRadius: '3px',
              display: 'flex',
              alignItems: 'center',
              gap: '2px',
            }}
          >
            <X size={12} />
            <span>Unpin</span>
          </button>
        </div>
      )}

      {/* ── PROGRESSIVE ASSISTANCE LEVEL SELECTOR ── */}
      <div
        style={{
          padding: '10px 16px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgSurface,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', gap: '6px', marginBottom: '6px' }}>
          {(['NUDGE', 'CONCEPT_STRATEGY', 'DEEP_HELP'] as const).map((levelKey) => {
            const isSelected = helpLevel === levelKey
            const info = LEVEL_DESCRIPTIONS[levelKey]
            const LevelIcon = info.icon

            return (
              <button
                key={levelKey}
                onClick={() => setHelpLevel(levelKey)}
                title={info.description}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                  padding: '6px 8px',
                  borderRadius: '6px',
                  border: isSelected ? `1px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderMuted}`,
                  backgroundColor: isSelected ? tokens.accentBrassLight : tokens.bgElevated,
                  color: isSelected ? tokens.accentBrass : tokens.textSecondary,
                  fontSize: '11px',
                  fontWeight: isSelected ? 600 : 400,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <LevelIcon size={12} />
                <span>{info.tag}</span>
              </button>
            )
          })}
        </div>
        <div style={{ fontSize: '10px', color: tokens.textMuted, lineHeight: 1.4 }}>
          {LEVEL_DESCRIPTIONS[helpLevel].description}
        </div>
      </div>

      {/* ── CONVERSATION HISTORY AREA ── */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        {/* Empty State */}
        {messages.length === 0 && !isSubmitting && (
          <div
            style={{
              padding: '24px 16px',
              textAlign: 'center',
              backgroundColor: tokens.bgElevated,
              borderRadius: '8px',
              border: `1px dashed ${tokens.borderMuted}`,
              marginTop: '16px',
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '20px',
                backgroundColor: tokens.accentBrassLight,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px auto',
                color: tokens.accentBrass,
              }}
            >
              <Sparkles size={20} />
            </div>
            <h4 style={{ margin: '0 0 6px 0', fontSize: '14px', fontWeight: 600, color: tokens.textPrimary }}>
              Your Guided Learning Workspace
            </h4>
            <p style={{ margin: '0 0 16px 0', fontSize: '12px', color: tokens.textMuted, lineHeight: 1.5 }}>
              Ask questions to understand concepts, clarify tricky requirements, plan your strategy, or debug
              issues without having solutions given away.
            </p>

            {/* Quick Starters */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', textAlign: 'left' }}>
              <div style={{ fontSize: '10px', fontWeight: 600, color: tokens.textSecondary, textTransform: 'uppercase' }}>
                Suggested Starting Points
              </div>
              {[
                'How do I break this down into the first milestone?',
                'What theoretical concepts from lecture apply here?',
                'How should I approach edge case testing?',
              ].map((suggestion, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(suggestion)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '5px',
                    border: `1px solid ${tokens.borderMuted}`,
                    backgroundColor: tokens.bgSurface,
                    color: tokens.textSecondary,
                    fontSize: '11px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>{suggestion}</span>
                  <Sparkles size={11} style={{ color: tokens.accentBrass, flexShrink: 0 }} />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Render Chat Messages */}
        {messages.map((m) => {
          if (m.role === 'system_transition') {
            return (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  margin: '6px 0',
                  padding: '0 4px',
                }}
              >
                <div style={{ flex: 1, height: '1px', backgroundColor: tokens.borderHairline }} />
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderHairline}`,
                    fontSize: '10px',
                    color: tokens.textMuted,
                    fontFamily: tokens.fontMono,
                  }}
                >
                  <Pin size={10} style={{ color: tokens.accentBrass }} />
                  <span>{m.content}</span>
                </div>
                <div style={{ flex: 1, height: '1px', backgroundColor: tokens.borderHairline }} />
              </div>
            )
          }

          const isStudent = m.role === 'student'
          return (
            <div
              key={m.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: isStudent ? 'flex-end' : 'flex-start',
              }}
            >
              {/* Message Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginBottom: '4px',
                  fontSize: '10px',
                  color: tokens.textMuted,
                  fontFamily: tokens.fontMono,
                }}
              >
                <span>{isStudent ? 'You' : 'Socratic Tutor'}</span>
                {!isStudent && m.helpLevel && (
                  <span
                    style={{
                      padding: '1px 5px',
                      borderRadius: '3px',
                      backgroundColor: tokens.accentBrassLight,
                      color: tokens.accentBrass,
                      fontSize: '9px',
                      fontWeight: 600,
                    }}
                  >
                    {LEVEL_DESCRIPTIONS[m.helpLevel].tag}
                  </span>
                )}
              </div>

              {/* Message Bubble */}
              <div
                style={{
                  maxWidth: '92%',
                  padding: '12px 14px',
                  borderRadius: isStudent ? '10px 10px 2px 10px' : '10px 10px 10px 2px',
                  backgroundColor: isStudent ? tokens.bgElevated : tokens.bgMain,
                  border: isStudent ? `1px solid ${tokens.borderMuted}` : `1px solid ${tokens.borderHairline}`,
                  color: tokens.textPrimary,
                }}
              >
                {renderMessageContent(m.content, m.citations)}
              </div>

              {/* Reflection Follow-up Chips for Tutor responses */}
              {!isStudent && (
                <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => handleSendMessage('Can you give a brief analogy for this?')}
                    style={{
                      padding: '3px 8px',
                      borderRadius: '12px',
                      border: `1px solid ${tokens.borderHairline}`,
                      backgroundColor: tokens.bgElevated,
                      color: tokens.textMuted,
                      fontSize: '10px',
                      cursor: 'pointer',
                    }}
                  >
                    💡 Request analogy
                  </button>
                  <button
                    onClick={() => handleSendMessage('What test case would verify this behavior?')}
                    style={{
                      padding: '3px 8px',
                      borderRadius: '12px',
                      border: `1px solid ${tokens.borderHairline}`,
                      backgroundColor: tokens.bgElevated,
                      color: tokens.textMuted,
                      fontSize: '10px',
                      cursor: 'pointer',
                    }}
                  >
                    🧪 Ask for test idea
                  </button>
                </div>
              )}
            </div>
          )
        })}

        {/* Loading / Thinking Indicator */}
        {isSubmitting && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              backgroundColor: tokens.bgElevated,
              borderRadius: '8px',
              border: `1px solid ${tokens.borderHairline}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Loader2 size={14} className="animate-spin" style={{ color: tokens.accentBrass }} />
              <span style={{ fontSize: '11px', color: tokens.textSecondary }}>
                Consulting course materials & reasoning...
              </span>
            </div>
            <button
              onClick={handleStopGeneration}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 8px',
                borderRadius: '4px',
                border: `1px solid ${tokens.borderMuted}`,
                backgroundColor: tokens.bgSurface,
                color: tokens.textSecondary,
                fontSize: '10px',
                cursor: 'pointer',
              }}
            >
              <Square size={10} />
              <span>Stop</span>
            </button>
          </div>
        )}

        {/* Error / Offline Banner */}
        {errorMessage && (
          <div
            style={{
              padding: '10px 14px',
              backgroundColor: 'rgba(239, 83, 80, 0.1)',
              border: '1px solid rgba(239, 83, 80, 0.3)',
              borderRadius: '6px',
              color: '#EF5350',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
            }}
          >
            <AlertCircle size={14} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ flex: 1 }}>
              <div>{errorMessage}</div>
              {errorMessage.includes('Ollama') && (
                <div style={{ fontSize: '11px', color: tokens.textMuted, marginTop: '4px' }}>
                  Please ensure local Ollama is running (`ollama serve`).
                </div>
              )}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ── INPUT AREA ── */}
      <div
        style={{
          padding: '14px 16px',
          borderTop: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgElevated,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: tokens.bgSurface,
            border: `1px solid ${tokens.borderMuted}`,
            borderRadius: '8px',
            overflow: 'hidden',
          }}
        >
          <textarea
            ref={textareaRef}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Ask in ${LEVEL_DESCRIPTIONS[helpLevel].tag} mode (e.g. "Why does my base case trigger early?")...`}
            style={{
              width: '100%',
              minHeight: '38px',
              maxHeight: '130px',
              padding: '10px 12px',
              backgroundColor: 'transparent',
              border: 'none',
              outline: 'none',
              color: tokens.textPrimary,
              fontSize: '12px',
              fontFamily: tokens.fontSans,
              resize: 'none',
              boxSizing: 'border-box',
              overflowY: 'hidden',
              lineHeight: 1.4,
            }}
          />

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 10px',
              borderTop: `1px solid ${tokens.borderHairline}`,
              backgroundColor: tokens.bgMain,
            }}
          >
            <div style={{ fontSize: '10px', color: tokens.textMuted }}>
              Press <kbd style={{ fontFamily: tokens.fontMono }}>Enter</kbd> to send, <kbd style={{ fontFamily: tokens.fontMono }}>Shift+Enter</kbd> for newline
            </div>

            <button
              onClick={() => handleSendMessage()}
              disabled={!inputText.trim() || isSubmitting}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 12px',
                borderRadius: '5px',
                border: 'none',
                backgroundColor: !inputText.trim() || isSubmitting ? tokens.borderMuted : tokens.accentBrass,
                color: !inputText.trim() || isSubmitting ? tokens.textMuted : '#14181B',
                fontSize: '11px',
                fontWeight: 600,
                cursor: !inputText.trim() || isSubmitting ? 'not-allowed' : 'pointer',
                transition: 'background-color 0.15s ease',
              }}
            >
              <Send size={12} />
              <span>Ask Tutor</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
