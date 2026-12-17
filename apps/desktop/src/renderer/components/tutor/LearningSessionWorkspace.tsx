/**
 * Portolan — Learning Session Workspace
 *
 * Implements Phase 2: Restrained Three-Pane Socratic Workspace:
 * 1. Left: Learning Context (Course metadata, objective, Socratic mode switcher, saved notes)
 * 2. Center: Socratic Tutor Dialogue (Messages, grounding basis badges, clickable citations, steering chips)
 * 3. Right: Source & Evidence Panel (Active excerpt, attached documents, related notes, knowledge links)
 *
 * Fully integrated with SQLite persistence, Resume Learning, and direct PDF Reader jumps.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { renderMarkdownWithMath } from '../studio/FloatingPanels.js'
import { getDesktopBridge } from '../../bridge.js'
import type {
  LearningSessionRecord,
  LearningSessionMessageRecord,
  LearningSessionMode,
  GroundingBasis,
  TutorHelpLevel,
  TutorCitation,
  SourceReference,
} from '../../../types.js'
import {
  GraduationCap,
  Sparkles,
  BookOpen,
  Send,
  Compass,
  Layers,
  Zap,
  Terminal,
  Share2,
  FileText,
  Bookmark,
  Check,
  AlertCircle,
  RotateCcw,
  Square,
  ChevronRight,
  ExternalLink,
  Plus,
  Play,
  Pause,
  Archive,
  Search,
} from 'lucide-react'

export interface LearningSessionWorkspaceProps {
  readonly tokens: FolioThemeTokens
  readonly activeSessionId?: string | null
  readonly initialContext?: {
    readonly courseId?: string
    readonly courseName?: string
    readonly documentId?: string
    readonly fileName?: string
    readonly pageNumber?: number
    readonly excerpt?: string
    readonly topic?: string
    readonly noteId?: string
  } | null
  readonly onOpenPdfPage?: (documentId: string, pageNumber: number) => void
  readonly onNavigateToCourse?: (courseId: string) => void
  readonly onNavigateToNote?: (noteId: string) => void
  readonly onNavigateToMap?: (placeId?: string) => void
  readonly onClose?: () => void
}

const MODE_CONFIGS: Record<
  LearningSessionMode,
  { label: string; tag: string; icon: any; description: string }
> = {
  CONCEPT: {
    label: 'Mode A: Understand a Concept',
    tag: 'Concept',
    icon: Compass,
    description: 'Break difficult theories into intuitive components with Socratic comprehension checks.',
  },
  GUIDED_PROBLEM: {
    label: 'Mode B: Guided Problem Solving',
    tag: 'Guided Problem',
    icon: Layers,
    description: 'Step-by-step guidance with hints and analogous worked examples without giving away answers.',
  },
  DEBUG_CODE: {
    label: 'Mode C: Debug My Code',
    tag: 'Debug Code',
    icon: Terminal,
    description: 'Trace root causes and invariants without auto-executing or rewriting whole files.',
  },
  EXAM_PREP: {
    label: 'Mode D: Exam Preparation',
    tag: 'Exam Prep',
    icon: Zap,
    description: 'Practice questions with feedback, active recall, and misconception diagnostics.',
  },
  CONNECT_TOPICS: {
    label: 'Mode E: Connect What I Learned',
    tag: 'Connect Topics',
    icon: Share2,
    description: 'Discover and explain relationships across courses, theorems, and assignments.',
  },
}

export const LearningSessionWorkspace: React.FC<LearningSessionWorkspaceProps> = ({
  tokens,
  activeSessionId,
  initialContext,
  onOpenPdfPage,
  onNavigateToCourse,
  onNavigateToNote,
  onNavigateToMap,
  onClose,
}) => {
  const [sessions, setSessions] = useState<LearningSessionRecord[]>([])
  const [currentSession, setCurrentSession] = useState<LearningSessionRecord | null>(null)
  const [messages, setMessages] = useState<LearningSessionMessageRecord[]>([])
  const [inputText, setInputText] = useState('')
  const [activeHelpLevel, setActiveHelpLevel] = useState<TutorHelpLevel>('NUDGE')
  const [independentPracticeMode, setIndependentPracticeMode] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submittingElapsedSec, setSubmittingElapsedSec] = useState(0)
  const [lastRetrievedSources, setLastRetrievedSources] = useState<readonly TutorCitation[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null)
  const [savedNoteSuccess, setSavedNoteSuccess] = useState<string | null>(null)
  const [isLeftPaneCollapsed, setIsLeftPaneCollapsed] = useState(false)
  const [isRightPaneCollapsed, setIsRightPaneCollapsed] = useState(false)
  const [localAiStatus, setLocalAiStatus] = useState<{
    checking: boolean
    daemonAvailable: boolean
    models: readonly string[]
    configuredModel: string
  }>({ checking: true, daemonAvailable: false, models: [], configuredModel: '' })
  const [selectedModel, setSelectedModel] = useState<string>('')

  const refreshLocalAiStatus = useCallback(async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.getLocalAiStatus) {
      setLocalAiStatus({ checking: false, daemonAvailable: false, models: [], configuredModel: '' })
      return
    }
    try {
      const st = await bridge.getLocalAiStatus()
      setLocalAiStatus({
        checking: false,
        daemonAvailable: st.daemonAvailable,
        models: st.models || [],
        configuredModel: st.configuredModel || '',
      })
      setSelectedModel((prev) => {
        if (prev && (st.models || []).includes(prev)) return prev
        return (st.models && st.models[0]) || st.configuredModel || ''
      })
    } catch {
      setLocalAiStatus({ checking: false, daemonAvailable: false, models: [], configuredModel: '' })
    }
  }, [])

  useEffect(() => {
    refreshLocalAiStatus()
  }, [refreshLocalAiStatus])

  // Modals / Panels
  const [showNewSessionModal, setShowNewSessionModal] = useState(false)
  const [newSessionTitle, setNewSessionTitle] = useState('')
  const [newSessionObjective, setNewSessionObjective] = useState('')
  const [newSessionMode, setNewSessionMode] = useState<LearningSessionMode>('CONCEPT')

  // Inline Note Capture
  const [isCapturingNote, setIsCapturingNote] = useState(false)
  const [noteCaptureText, setNoteCaptureText] = useState('')
  const [noteCaptureTitle, setNoteCaptureTitle] = useState('')

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Load existing sessions on mount
  const loadSessions = useCallback(async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.listLearningSessions) return
    try {
      const list = await bridge.listLearningSessions()
      setSessions(list || [])

      if (activeSessionId) {
        const found = (list || []).find((s: LearningSessionRecord) => s.id === activeSessionId)
        if (found) {
          setCurrentSession(found)
          return
        }
      }

      if (list && list.length > 0 && !currentSession) {
        setCurrentSession(list[0])
      }
    } catch (err: any) {
      console.error('Failed to load learning sessions:', err)
    }
  }, [activeSessionId, currentSession])

  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  // Load messages whenever currentSession changes
  useEffect(() => {
    if (!currentSession) {
      setMessages([])
      return
    }

    const bridge = getDesktopBridge()
    if (!bridge?.getLearningSessionMessages) return

    bridge.getLearningSessionMessages(currentSession.id)
      .then((msgs: LearningSessionMessageRecord[]) => {
        setMessages(msgs || [])
      })
      .catch((err: any) => {
        console.error('Failed to load session messages:', err)
      })
  }, [currentSession])

  // Auto-scroll to bottom of messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isSubmitting])

  // Handle Create Session
  const handleCreateSession = async () => {
    if (!newSessionTitle.trim() || !newSessionObjective.trim()) return
    const bridge = getDesktopBridge()
    if (!bridge?.createLearningSession) return

    const sourceRefs: SourceReference[] = []
    if (initialContext?.documentId && initialContext?.fileName) {
      sourceRefs.push({
        type: 'DOCUMENT',
        id: initialContext.documentId,
        title: initialContext.fileName,
        documentId: initialContext.documentId,
        pageNumber: initialContext.pageNumber,
        excerpt: initialContext.excerpt,
        courseId: initialContext.courseId,
      })
    }

    try {
      const created = await bridge.createLearningSession({
        title: newSessionTitle.trim(),
        learningObjective: newSessionObjective.trim(),
        mode: newSessionMode,
        courseId: initialContext?.courseId || null,
        courseName: initialContext?.courseName || null,
        sourceReferences: sourceRefs,
      })

      setSessions((prev) => [created, ...prev])
      setCurrentSession(created)
      setShowNewSessionModal(false)
      setNewSessionTitle('')
      setNewSessionObjective('')
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to create session')
    }
  }

  // Handle Send Message or Trigger Student Action
  const handleSendMessage = useCallback(
    async (textToSend?: string, studentAction?: any, requestedDirectSolution?: boolean) => {
      if (!currentSession) return
      const text = (textToSend || inputText).trim()
      if (!text && !studentAction) return
      if (isSubmitting) return

      const bridge = getDesktopBridge()
      if (!bridge?.queryLearningSession) {
        setErrorMessage('Learning session engine unavailable in desktop environment.')
        return
      }

      const reqId = `squery_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
      setActiveRequestId(reqId)
      setErrorMessage(null)
      setIsSubmitting(true)
      if (!textToSend) setInputText('')

      const queryMsg = text || `[Requested ${studentAction}]`

      try {
        const result = await bridge.queryLearningSession({
          sessionId: currentSession.id,
          studentMessage: queryMsg,
          mode: currentSession.mode,
          helpLevel: activeHelpLevel,
          studentAction,
          model: selectedModel || undefined,
          requestId: reqId,
          requestedDirectSolution,
          independentPracticeMode,
        })

        if (!result.success) {
          if (result.errorCode === 'CANCELLED') {
            setMessages((prev) => [
              ...prev,
              {
                id: `msg_canc_${Date.now()}`,
                sessionId: currentSession.id,
                role: 'system_transition',
                content: '_Request cancelled. Your previous notes and messages remain saved._',
                groundingBasis: 'INSUFFICIENT_CONTEXT',
                citations: [],
                timestamp: new Date().toISOString(),
              },
            ])
          } else if (result.errorCode === 'MODEL_NOT_FOUND') {
            setErrorMessage(
              `The selected local AI model isn't installed in Ollama yet. Pull a model locally or continue using your course PDFs and Study Folio offline.`
            )
            refreshLocalAiStatus()
          } else if (result.errorCode === 'MODEL_UNAVAILABLE') {
            setErrorMessage(
              'Local AI (Ollama) is currently offline. Start Ollama locally to resume AI tutoring — all your course PDFs, Knowledge Map, and Study Folio remain 100% usable.'
            )
            refreshLocalAiStatus()
          } else if (result.errorCode === 'TIMEOUT') {
            setErrorMessage(
              'The local model took too long to respond (cold startup can take ~60–90 seconds). Try sending again or cancel anytime.'
            )
          } else {
            setErrorMessage(result.errorMessage || 'Unable to reach the local AI tutor right now.')
          }
        } else {
          setLastRetrievedSources(result.retrievedSources ?? [])
          // Re-fetch authoritative messages from SQLite
          const refreshed = await bridge.getLearningSessionMessages(currentSession.id)
          setMessages(refreshed || [])
        }
      } catch (err: any) {
        setErrorMessage(err.message || 'Unable to communicate with the local AI tutor.')
      } finally {
        setIsSubmitting(false)
        setActiveRequestId(null)
      }
    },
    [currentSession, inputText, isSubmitting, activeHelpLevel, selectedModel, refreshLocalAiStatus]
  )

  // Handle Cancel Query
  useEffect(() => {
    if (!isSubmitting) {
      setSubmittingElapsedSec(0)
      return
    }
    const started = Date.now()
    const timer = setInterval(() => {
      setSubmittingElapsedSec(Math.floor((Date.now() - started) / 1000))
    }, 1000)
    return () => clearInterval(timer)
  }, [isSubmitting])

  const handleCancel = async () => {
    if (!activeRequestId) return
    const bridge = getDesktopBridge()
    if (bridge?.cancelTutorQuery) {
      await bridge.cancelTutorQuery(activeRequestId)
    }
    setIsSubmitting(false)
    setActiveRequestId(null)
  }

  // Handle Save Note from session
  const handleSaveNote = async (content: string, origin: 'STUDENT_AUTHORED' | 'AI_EXPLANATION', title?: string) => {
    if (!currentSession) return
    const bridge = getDesktopBridge()
    if (!bridge?.saveSessionNote) return

    try {
      const res = await bridge.saveSessionNote({
        sessionId: currentSession.id,
        title: title || `${currentSession.title} — Key Note`,
        content,
        origin,
        subject: currentSession.courseName || undefined,
      })

      if (res?.success) {
        setSavedNoteSuccess('Note saved to personal Study Folio.')
        setTimeout(() => setSavedNoteSuccess(null), 3500)
        // Refresh session
        const refreshedSession = await bridge.getLearningSession(currentSession.id)
        if (refreshedSession) setCurrentSession(refreshedSession)
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save note')
    }
  }

  // Render Grounding Basis Badge
  const renderGroundingBadge = (basis: GroundingBasis) => {
    switch (basis) {
      case 'SOURCE_GROUNDED':
        return (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 6px',
              borderRadius: '4px',
              backgroundColor: 'rgba(6, 182, 212, 0.15)',
              color: '#06B6D4',
              fontSize: '10px',
              fontWeight: 600,
            }}
            title="Directly grounded in your indexed course documents"
          >
            <BookOpen size={10} />
            Source Grounded
          </span>
        )
      case 'MIXED':
        return (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 6px',
              borderRadius: '4px',
              backgroundColor: 'rgba(99, 102, 241, 0.15)',
              color: '#818CF8',
              fontSize: '10px',
              fontWeight: 600,
            }}
            title="Combines verified course excerpts with general theoretical explanation"
          >
            <Layers size={10} />
            Mixed Grounding
          </span>
        )
      case 'INSUFFICIENT_CONTEXT':
        return (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 6px',
              borderRadius: '4px',
              backgroundColor: 'rgba(245, 158, 11, 0.15)',
              color: '#F59E0B',
              fontSize: '10px',
              fontWeight: 600,
            }}
            title="Context was insufficient; tutor explicitly highlighted the information gap"
          >
            <AlertCircle size={10} />
            Insufficient Context
          </span>
        )
      case 'GENERAL_KNOWLEDGE':
      default:
        return (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 6px',
              borderRadius: '4px',
              backgroundColor: 'rgba(148, 163, 184, 0.15)',
              color: '#94A3B8',
              fontSize: '10px',
              fontWeight: 600,
            }}
            title="Derived from foundational computer science principles"
          >
            <Compass size={10} />
            General Knowledge
          </span>
        )
    }
  }

  return (
    <div
      id="learning-session-workspace"
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
        fontFamily: tokens.fontSans,
        overflow: 'hidden',
      }}
    >
      {/* ── TOP HEADER ── */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 16px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgSurface,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '6px',
              backgroundColor: 'rgba(212, 163, 115, 0.15)',
              color: tokens.accentBrass,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <GraduationCap size={16} />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '14px', fontWeight: 600, color: tokens.textPrimary }}>
                {currentSession ? currentSession.title : 'Learning Sessions'}
              </span>
              {currentSession?.courseName && (
                <span
                  style={{
                    fontSize: '11px',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    backgroundColor: tokens.bgMain,
                    border: `1px solid ${tokens.borderMuted}`,
                    color: tokens.textSecondary,
                  }}
                >
                  {currentSession.courseName}
                </span>
              )}
              {currentSession && (
                <span
                  style={{
                    fontSize: '10px',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    backgroundColor: currentSession.status === 'ACTIVE' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(148, 163, 184, 0.15)',
                    color: currentSession.status === 'ACTIVE' ? '#22C55E' : tokens.textMuted,
                    fontWeight: 600,
                  }}
                >
                  {currentSession.status}
                </span>
              )}
            </div>

            {currentSession && (
              <div style={{ fontSize: '11px', color: tokens.textMuted, marginTop: '2px' }}>
                Objective: {currentSession.learningObjective} • {MODE_CONFIGS[currentSession.mode]?.label}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/* Honest Local AI Status & Model Selector */}
          <div
            id="sessions-local-ai-status"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 8px',
              borderRadius: '6px',
              border: `1px solid ${tokens.borderMuted}`,
              backgroundColor: tokens.bgMain,
              fontSize: '11px',
              color: isSubmitting
                ? tokens.accentBrass
                : !localAiStatus.daemonAvailable
                ? tokens.textMuted
                : localAiStatus.models.length === 0
                ? '#F59E0B'
                : '#10B981',
            }}
            title="Click to refresh local Ollama status"
          >
            <button
              type="button"
              onClick={refreshLocalAiStatus}
              style={{
                background: 'none',
                border: 'none',
                color: 'inherit',
                fontSize: '11px',
                fontWeight: 600,
                padding: 0,
                cursor: 'pointer',
              }}
            >
              {isSubmitting
                ? submittingElapsedSec >= 4
                  ? `● Warming local model… (${submittingElapsedSec}s)`
                  : '● Loading / Thinking'
                : localAiStatus.checking
                ? '○ Checking AI...'
                : !localAiStatus.daemonAvailable
                ? '○ Local AI Offline'
                : localAiStatus.models.length === 0
                ? '◐ No Model Installed'
                : '● Local AI Ready'}
            </button>
            {localAiStatus.daemonAvailable && localAiStatus.models.length > 0 && (
              <select
                aria-label="Local AI model"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                style={{
                  backgroundColor: 'transparent',
                  color: tokens.textSecondary,
                  border: 'none',
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                {localAiStatus.models.map((mName) => (
                  <option key={mName} value={mName} style={{ backgroundColor: tokens.bgSurface, color: tokens.textPrimary }}>
                    {mName}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            onClick={() => setShowNewSessionModal(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 10px',
              borderRadius: '5px',
              border: `1px solid ${tokens.borderMuted}`,
              backgroundColor: tokens.bgMain,
              color: tokens.textPrimary,
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            <Plus size={12} />
            <span>New Session</span>
          </button>

          {currentSession && (
            <button
              onClick={() => {
                const nextStatus = currentSession.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE'
                const bridge = getDesktopBridge()
                bridge?.updateLearningSession?.(currentSession.id, { status: nextStatus })
                  .then((updated: any) => {
                    if (updated) setCurrentSession(updated)
                  })
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 10px',
                borderRadius: '5px',
                border: `1px solid ${tokens.borderMuted}`,
                backgroundColor: tokens.bgMain,
                color: tokens.textPrimary,
                fontSize: '11px',
                cursor: 'pointer',
              }}
            >
              {currentSession.status === 'ACTIVE' ? <Pause size={12} /> : <Play size={12} />}
              <span>{currentSession.status === 'ACTIVE' ? 'Pause' : 'Resume'}</span>
            </button>
          )}

          {/* Panel toggles for focused reading mode */}
          <button
            onClick={() => setIsLeftPaneCollapsed((prev) => !prev)}
            title={isLeftPaneCollapsed ? 'Expand Context Panel' : 'Collapse Context Panel'}
            style={{
              padding: '6px 8px',
              borderRadius: '5px',
              border: `1px solid ${tokens.borderMuted}`,
              backgroundColor: isLeftPaneCollapsed ? 'rgba(212, 163, 115, 0.15)' : tokens.bgMain,
              color: isLeftPaneCollapsed ? tokens.accentBrass : tokens.textSecondary,
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            {isLeftPaneCollapsed ? '⊞ Modes' : '⊟ Modes'}
          </button>

          <button
            onClick={() => setIsRightPaneCollapsed((prev) => !prev)}
            title={isRightPaneCollapsed ? 'Expand Sources Panel' : 'Collapse Sources Panel'}
            style={{
              padding: '6px 8px',
              borderRadius: '5px',
              border: `1px solid ${tokens.borderMuted}`,
              backgroundColor: isRightPaneCollapsed ? 'rgba(212, 163, 115, 0.15)' : tokens.bgMain,
              color: isRightPaneCollapsed ? tokens.accentBrass : tokens.textSecondary,
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            {isRightPaneCollapsed ? '⊞ Sources' : '⊟ Sources'}
          </button>

          {onClose && (
            <button
              onClick={onClose}
              style={{
                padding: '6px',
                borderRadius: '5px',
                border: 'none',
                backgroundColor: 'transparent',
                color: tokens.textMuted,
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          )}
        </div>
      </header>

      {/* ── THREE-PANE MAIN WORKSPACE ── */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {/* ── PANE 1: LEARNING CONTEXT (LEFT - 260px) ── */}
        {!isLeftPaneCollapsed && (
          <aside
            style={{
              width: '260px',
              minWidth: '240px',
              borderRight: `1px solid ${tokens.borderHairline}`,
              backgroundColor: tokens.bgSurface,
              display: 'flex',
              flexDirection: 'column',
              overflowY: 'auto',
              padding: '12px',
            }}
          >
          <div style={{ fontSize: '11px', fontWeight: 700, color: tokens.textMuted, textTransform: 'uppercase', marginBottom: '8px' }}>
            Socratic Learning Modes
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '16px' }}>
            {(Object.keys(MODE_CONFIGS) as LearningSessionMode[]).map((m) => {
              const cfg = MODE_CONFIGS[m]
              const Icon = cfg.icon
              const isSelected = currentSession?.mode === m

              return (
                <button
                  key={m}
                  onClick={() => {
                    if (!currentSession) return
                    const bridge = getDesktopBridge()
                    bridge?.updateLearningSession?.(currentSession.id, { mode: m })
                      .then((updated: any) => {
                        if (updated) setCurrentSession(updated)
                      })
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: isSelected ? '1px solid #D4A373' : `1px solid ${tokens.borderHairline}`,
                    backgroundColor: isSelected ? 'rgba(212, 163, 115, 0.12)' : 'transparent',
                    color: isSelected ? tokens.accentBrass : tokens.textSecondary,
                    fontSize: '11px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  title={cfg.description}
                >
                  <Icon size={14} />
                  <span>{cfg.label}</span>
                </button>
              )
            })}
          </div>

          <div style={{ fontSize: '11px', fontWeight: 700, color: tokens.textMuted, textTransform: 'uppercase', marginBottom: '8px' }}>
            Sessions ({sessions.length})
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', overflowY: 'auto', flex: 1 }}>
            {sessions.map((s) => {
              const isCurrent = s.id === currentSession?.id
              return (
                <div
                  key={s.id}
                  onClick={() => setCurrentSession(s)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    backgroundColor: isCurrent ? tokens.bgMain : 'transparent',
                    border: isCurrent ? `1px solid ${tokens.borderMuted}` : '1px solid transparent',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: isCurrent ? 600 : 400, color: tokens.textPrimary }}>
                    {s.title}
                  </div>
                  <div style={{ fontSize: '10px', color: tokens.textMuted, marginTop: '2px' }}>
                    {s.courseName || 'General'} • {s.mode}
                  </div>
                </div>
              )
            })}
          </div>
        </aside>
        )}

        {/* ── PANE 2: TUTOR DIALOGUE WORKSPACE (CENTER - FLEX) ── */}
        <main
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            backgroundColor: tokens.bgMain,
          }}
        >
          {/* Notifications / Alerts */}
          {errorMessage && (
            <div
              style={{
                padding: '8px 12px',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                borderBottom: '1px solid #EF4444',
                color: '#F87171',
                fontSize: '11px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span>{errorMessage}</span>
              <button
                onClick={() => setErrorMessage(null)}
                style={{ background: 'none', border: 'none', color: '#F87171', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
          )}

          {savedNoteSuccess && (
            <div
              style={{
                padding: '8px 12px',
                backgroundColor: 'rgba(34, 197, 94, 0.15)',
                borderBottom: '1px solid #22C55E',
                color: '#4ADE80',
                fontSize: '11px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Check size={12} />
              <span>{savedNoteSuccess}</span>
            </div>
          )}

          {/* Messages Stream */}
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '16px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            {messages.length === 0 ? (
              <div
                style={{
                  margin: 'auto',
                  maxWidth: '480px',
                  textAlign: 'center',
                  padding: '30px 20px',
                  color: tokens.textMuted,
                }}
              >
                <GraduationCap size={36} style={{ margin: '0 auto 12px', color: tokens.accentBrass, opacity: 0.8 }} />
                <h3 style={{ fontSize: '15px', color: tokens.textPrimary, marginBottom: '6px' }}>
                  {currentSession ? currentSession.title : 'Ready to Start Learning'}
                </h3>
                <p style={{ fontSize: '12px', lineHeight: 1.5, marginBottom: '14px' }}>
                  {currentSession
                    ? `Objective: "${currentSession.learningObjective}". The tutor will guide your reasoning without solving assignments for you.`
                    : 'Select or create a learning session to begin source-grounded Socratic tutoring.'}
                </p>

                {currentSession && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center' }}>
                    <button
                      onClick={() => handleSendMessage(`Can you explain ${currentSession.learningObjective} simply?`)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '16px',
                        backgroundColor: tokens.bgSurface,
                        border: `1px solid ${tokens.borderMuted}`,
                        color: tokens.textSecondary,
                        fontSize: '11px',
                        cursor: 'pointer',
                      }}
                    >
                      "Explain the core concept"
                    </button>
                    <button
                      onClick={() => handleSendMessage(`What are the key prerequisites for ${currentSession.learningObjective}?`)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '16px',
                        backgroundColor: tokens.bgSurface,
                        border: `1px solid ${tokens.borderMuted}`,
                        color: tokens.textSecondary,
                        fontSize: '11px',
                        cursor: 'pointer',
                      }}
                    >
                      "What are the prerequisites?"
                    </button>
                  </div>
                )}
              </div>
            ) : (
              messages.map((m) => {
                const isStudent = m.role === 'student'
                const isTransition = m.role === 'system_transition'

                if (isTransition) {
                  return (
                    <div
                      key={m.id}
                      style={{
                        textAlign: 'center',
                        fontSize: '11px',
                        color: tokens.textMuted,
                        padding: '4px 0',
                        fontStyle: 'italic',
                      }}
                    >
                      {m.content}
                    </div>
                  )
                }

                return (
                  <div
                    key={m.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: isStudent ? 'flex-end' : 'flex-start',
                      maxWidth: '100%',
                    }}
                  >
                    <div
                      style={{
                        maxWidth: '85%',
                        borderRadius: isStudent ? '12px 12px 2px 12px' : '12px 12px 12px 2px',
                        padding: '12px 14px',
                        backgroundColor: isStudent ? 'rgba(212, 163, 115, 0.14)' : tokens.bgSurface,
                        border: isStudent ? '1px solid rgba(212, 163, 115, 0.3)' : `1px solid ${tokens.borderHairline}`,
                        color: tokens.textPrimary,
                        fontSize: '12px',
                        lineHeight: 1.5,
                      }}
                    >
                      {/* Header Info */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          marginBottom: '6px',
                          fontSize: '10px',
                          color: tokens.textMuted,
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{isStudent ? 'You' : 'Socratic Tutor'}</span>
                        {!isStudent && renderGroundingBadge(m.groundingBasis)}
                      </div>

                      {/* Content */}
                      <div
                        className="portolan-markdown"
                        style={{ lineHeight: 1.55 }}
                        dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(m.content) }}
                      />

                      {/* Retrieved Context fallback when model omitted inline citation markers */}
                      {!isStudent &&
                        (!m.citations || m.citations.length === 0) &&
                        m.id === messages[messages.length - 1]?.id &&
                        lastRetrievedSources.length > 0 && (
                          <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: `1px solid ${tokens.borderHairline}` }}>
                            <div style={{ fontSize: '10px', color: tokens.textMuted, marginBottom: '4px' }}>
                              Retrieved Course Context (uncited by model):
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                              {lastRetrievedSources.map((cite, cIdx) => {
                                const targetDoc = cite.documentId || cite.fileName
                                return (
                                  <button
                                    key={cIdx}
                                    onClick={() => onOpenPdfPage?.(targetDoc, cite.pageNumber)}
                                    title={cite.textSnippet ? `Page ${cite.pageNumber}: "${cite.textSnippet}"` : `Open ${cite.fileName} p.${cite.pageNumber}`}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '2px 8px',
                                      borderRadius: '4px',
                                      backgroundColor: tokens.bgMain,
                                      border: `1px solid ${tokens.borderMuted}`,
                                      color: tokens.textSecondary,
                                      fontSize: '10px',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    <BookOpen size={10} />
                                    <span>{cite.fileName} (p. {cite.pageNumber})</span>
                                    <ExternalLink size={9} />
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )}

                      {/* Citations if any */}
                      {m.citations && m.citations.length > 0 && (
                        <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: `1px solid ${tokens.borderHairline}` }}>
                          <div style={{ fontSize: '10px', color: tokens.textMuted, marginBottom: '4px' }}>
                            Verified Source Citations:
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                            {m.citations.map((cite, cIdx) => {
                              const matchedRef = currentSession.sourceReferences.find(
                                (r) =>
                                  r.documentId &&
                                  r.title &&
                                  (r.title.toLowerCase() === cite.fileName.toLowerCase() ||
                                    r.title.toLowerCase().includes(cite.fileName.toLowerCase()))
                              )
                              const targetDoc = cite.documentId || matchedRef?.documentId || cite.fileName
                              return (
                                <button
                                  key={cIdx}
                                  onClick={() => onOpenPdfPage?.(targetDoc, cite.pageNumber)}
                                  title={
                                    cite.textSnippet
                                      ? `Page ${cite.pageNumber} excerpt: "${cite.textSnippet}"`
                                      : `Open ${cite.fileName} at page ${cite.pageNumber}`
                                  }
                                  style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  backgroundColor: tokens.bgMain,
                                  border: `1px solid ${tokens.borderMuted}`,
                                  color: tokens.accentBrass,
                                  fontSize: '10px',
                                  cursor: 'pointer',
                                }}
                              >
                                  <BookOpen size={10} />
                                  <span>{cite.fileName} (p. {cite.pageNumber})</span>
                                  <ExternalLink size={9} />
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* Turn Actions */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          marginTop: '8px',
                          justifyContent: 'flex-end',
                        }}
                      >
                        {!isStudent && (
                          <button
                            onClick={() => handleSaveNote(m.content, 'AI_EXPLANATION', `Explanation: ${currentSession?.learningObjective}`)}
                            title="Save explanation into personal study notes"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              background: 'none',
                              border: 'none',
                              color: tokens.textMuted,
                              fontSize: '10px',
                              cursor: 'pointer',
                              padding: 0,
                            }}
                          >
                            <Bookmark size={11} />
                            <span>Bookmark Explanation</span>
                          </button>
                        )}
                        {isStudent && (
                          <button
                            onClick={() => handleSaveNote(m.content, 'STUDENT_AUTHORED', `Question: ${m.content.slice(0, 30)}`)}
                            title="Save as student note"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              background: 'none',
                              border: 'none',
                              color: tokens.textMuted,
                              fontSize: '10px',
                              cursor: 'pointer',
                              padding: 0,
                            }}
                          >
                            <FileText size={11} />
                            <span>Save to Notes</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}

            {isSubmitting && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 14px',
                  backgroundColor: tokens.bgSurface,
                  borderRadius: '8px',
                  width: 'fit-content',
                  fontSize: '11px',
                  color: tokens.textSecondary,
                }}
              >
                <span>
                  {submittingElapsedSec >= 4
                    ? `Warming local model on first request (up to ~90s)… ${submittingElapsedSec}s`
                    : 'Tutor is formulating Socratic response...'}
                </span>
                <button
                  onClick={handleCancel}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    border: '1px solid #EF4444',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    color: '#EF4444',
                    fontSize: '10px',
                    cursor: 'pointer',
                  }}
                >
                  <Square size={9} />
                  <span>Stop</span>
                </button>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* ── STEERING CONTROLS (ACTION CHIPS) ── */}
          <div
            style={{
              padding: '6px 14px',
              borderTop: `1px solid ${tokens.borderHairline}`,
              backgroundColor: tokens.bgSurface,
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '6px',
            }}
          >
            <button
              onClick={() => handleSendMessage('', 'HINT')}
              disabled={isSubmitting || !currentSession}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 8px',
                borderRadius: '12px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderMuted}`,
                color: tokens.textSecondary,
                fontSize: '10px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              💡 Give me a hint
            </button>
            <button
              onClick={() => handleSendMessage('Please explain the full solution directly.', 'WORKED_SOLUTION', true)}
              disabled={isSubmitting || !currentSession || independentPracticeMode}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 8px',
                borderRadius: '12px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderMuted}`,
                color: tokens.textSecondary,
                fontSize: '10px',
                cursor: independentPracticeMode ? 'not-allowed' : 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Explain Directly (Stage 7)
            </button>
            <button
              type="button"
              onClick={() => setIndependentPracticeMode((v) => !v)}
              aria-pressed={independentPracticeMode}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 8px',
                borderRadius: '12px',
                backgroundColor: independentPracticeMode ? 'rgba(86, 182, 194, 0.16)' : tokens.bgMain,
                border: `1px solid ${independentPracticeMode ? '#56B6C2' : tokens.borderMuted}`,
                color: independentPracticeMode ? '#56B6C2' : tokens.textSecondary,
                fontSize: '10px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {independentPracticeMode ? 'Independent Practice (No AI: ON)' : 'Independent Practice (No AI)'}
            </button>
            <button
              onClick={() => handleSendMessage('', 'SIMPLER')}
              disabled={isSubmitting || !currentSession}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 8px',
                borderRadius: '12px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderMuted}`,
                color: tokens.textSecondary,
                fontSize: '10px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              🌱 Explain simpler
            </button>
            <button
              onClick={() => handleSendMessage('', 'EXAMPLE')}
              disabled={isSubmitting || !currentSession}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 8px',
                borderRadius: '12px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderMuted}`,
                color: tokens.textSecondary,
                fontSize: '10px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              🔍 Give an example
            </button>
            <button
              onClick={() => handleSendMessage('', 'DEEPER')}
              disabled={isSubmitting || !currentSession}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 8px',
                borderRadius: '12px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderMuted}`,
                color: tokens.textSecondary,
                fontSize: '10px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              🔬 Go deeper
            </button>
            <button
              onClick={() => handleSendMessage('', 'WORKED_SOLUTION')}
              disabled={isSubmitting || !currentSession}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 8px',
                borderRadius: '12px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderMuted}`,
                color: tokens.textSecondary,
                fontSize: '10px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              📝 Worked example (analogous)
            </button>
            <button
              onClick={() => handleSendMessage('', 'CHALLENGE')}
              disabled={isSubmitting || !currentSession}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 8px',
                borderRadius: '12px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderMuted}`,
                color: tokens.textSecondary,
                fontSize: '10px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              ⚔️ Challenge explanation
            </button>
          </div>

          {/* ── INPUT BOX ── */}
          <div
            style={{
              padding: '12px 14px',
              borderTop: `1px solid ${tokens.borderHairline}`,
              backgroundColor: tokens.bgSurface,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                gap: '8px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderMuted}`,
                borderRadius: '8px',
                padding: '8px 12px',
              }}
            >
              <textarea
                ref={textareaRef}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSendMessage()
                  }
                }}
                disabled={isSubmitting || !currentSession}
                placeholder={
                  currentSession
                    ? `Ask in ${MODE_CONFIGS[currentSession.mode]?.tag} mode (Enter to send, Shift+Enter for newline)...`
                    : 'Select a session first...'
                }
                style={{
                  flex: 1,
                  minHeight: '44px',
                  maxHeight: '130px',
                  backgroundColor: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: tokens.textPrimary,
                  fontSize: '12px',
                  fontFamily: tokens.fontSans,
                  resize: 'none',
                  lineHeight: 1.4,
                }}
              />

              <button
                onClick={() => handleSendMessage()}
                disabled={!inputText.trim() || isSubmitting || !currentSession}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: !inputText.trim() || isSubmitting ? tokens.borderMuted : tokens.accentBrass,
                  color: !inputText.trim() || isSubmitting ? tokens.textMuted : '#14181B',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: !inputText.trim() || isSubmitting ? 'not-allowed' : 'pointer',
                }}
              >
                <Send size={12} />
                <span>Ask</span>
              </button>
            </div>
          </div>
        </main>

        {/* ── PANE 3: SOURCE & EVIDENCE PANEL (RIGHT - 300px) ── */}
        {!isRightPaneCollapsed && (
          <aside
            style={{
              width: '300px',
              minWidth: '260px',
              borderLeft: `1px solid ${tokens.borderHairline}`,
              backgroundColor: tokens.bgSurface,
              display: 'flex',
              flexDirection: 'column',
              overflowY: 'auto',
              padding: '14px',
            }}
          >
          <div style={{ fontSize: '11px', fontWeight: 700, color: tokens.textMuted, textTransform: 'uppercase', marginBottom: '8px' }}>
            Attached Source Materials
          </div>

          {currentSession?.sourceReferences && currentSession.sourceReferences.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              {currentSession.sourceReferences.map((ref, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    backgroundColor: tokens.bgMain,
                    border: `1px solid ${tokens.borderHairline}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 600, color: tokens.textPrimary }}>
                      {ref.title}
                    </span>
                    {ref.pageNumber && (
                      <span style={{ fontSize: '10px', color: tokens.accentBrass }}>
                        Page {ref.pageNumber}
                      </span>
                    )}
                  </div>

                  {ref.excerpt && (
                    <div
                      style={{
                        fontSize: '10px',
                        color: tokens.textMuted,
                        fontStyle: 'italic',
                        lineHeight: 1.4,
                        marginBottom: '6px',
                      }}
                    >
                      "{ref.excerpt.slice(0, 120)}..."
                    </div>
                  )}

                  {ref.documentId && ref.pageNumber && onOpenPdfPage && (
                    <button
                      onClick={() => onOpenPdfPage(ref.documentId!, ref.pageNumber!)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 6px',
                        borderRadius: '4px',
                        backgroundColor: 'transparent',
                        border: `1px solid ${tokens.borderMuted}`,
                        color: tokens.accentBrass,
                        fontSize: '10px',
                        cursor: 'pointer',
                      }}
                    >
                      <BookOpen size={10} />
                      <span>Open in PDF Reader</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: '11px', color: tokens.textMuted, fontStyle: 'italic', marginBottom: '16px' }}>
              No primary documents attached. Relevant excerpts will be dynamically retrieved via FTS5.
            </div>
          )}

          {/* Quick Note Action */}
          <div style={{ fontSize: '11px', fontWeight: 700, color: tokens.textMuted, textTransform: 'uppercase', marginBottom: '8px' }}>
            Session Knowledge Capture
          </div>

          {isCapturingNote ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '10px', backgroundColor: tokens.bgMain, border: `1px solid ${tokens.borderMuted}`, borderRadius: '6px', marginBottom: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#D4A373', textTransform: 'uppercase' }}>Student Synthesis</span>
                <button
                  onClick={() => setIsCapturingNote(false)}
                  style={{ background: 'none', border: 'none', color: tokens.textMuted, fontSize: '10px', cursor: 'pointer' }}
                >
                  Cancel
                </button>
              </div>
              <input
                value={noteCaptureTitle}
                onChange={(e) => setNoteCaptureTitle(e.target.value)}
                placeholder="Note title..."
                style={{ backgroundColor: tokens.bgSurface, border: `1px solid ${tokens.borderHairline}`, color: tokens.textPrimary, fontSize: '11px', padding: '6px 8px', borderRadius: '4px', outline: 'none' }}
              />
              <textarea
                value={noteCaptureText}
                onChange={(e) => setNoteCaptureText(e.target.value)}
                placeholder="Enter your personal synthesis, reflection, or takeaway..."
                rows={3}
                style={{ backgroundColor: tokens.bgSurface, border: `1px solid ${tokens.borderHairline}`, color: tokens.textPrimary, fontSize: '11px', padding: '6px 8px', borderRadius: '4px', resize: 'vertical', outline: 'none' }}
              />
              <button
                onClick={async () => {
                  if (noteCaptureText.trim()) {
                    await handleSaveNote(noteCaptureText.trim(), 'STUDENT_AUTHORED', noteCaptureTitle.trim() || `${currentSession?.title} — Personal Reflection`)
                    setNoteCaptureText('')
                    setNoteCaptureTitle('')
                    setIsCapturingNote(false)
                  }
                }}
                style={{ alignSelf: 'flex-end', padding: '5px 10px', borderRadius: '4px', backgroundColor: '#D4A373', color: '#0E1215', fontSize: '10px', fontWeight: 600, border: 'none', cursor: 'pointer' }}
              >
                Save Synthesis Note
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                setNoteCaptureTitle(`${currentSession?.title || 'Session'} — Personal Reflection`)
                setIsCapturingNote(true)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 10px',
                borderRadius: '6px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderMuted}`,
                color: tokens.textPrimary,
                fontSize: '11px',
                cursor: 'pointer',
                marginBottom: '14px',
              }}
            >
              <Plus size={12} />
              <span>Write Personal Note</span>
            </button>
          )}

          {currentSession?.savedNoteIds && currentSession.savedNoteIds.length > 0 && (
            <div>
              <div style={{ fontSize: '10px', color: tokens.textMuted, marginBottom: '4px' }}>
                Saved Notes ({currentSession.savedNoteIds.length}):
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {currentSession.savedNoteIds.map((nId) => (
                  <button
                    key={nId}
                    onClick={() => onNavigateToNote?.(nId)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 6px',
                      borderRadius: '4px',
                      backgroundColor: 'transparent',
                      border: 'none',
                      color: tokens.accentBrass,
                      fontSize: '11px',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <FileText size={11} />
                    <span>{nId}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
        )}
      </div>

      {/* ── NEW SESSION MODAL ── */}
      {showNewSessionModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
          }}
        >
          <div
            style={{
              width: '420px',
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${tokens.borderMuted}`,
              borderRadius: '8px',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <h4 style={{ fontSize: '14px', fontWeight: 600, color: tokens.textPrimary, margin: 0 }}>
              Start New Learning Session
            </h4>

            <div>
              <label style={{ fontSize: '11px', color: tokens.textMuted, display: 'block', marginBottom: '4px' }}>
                Session Title
              </label>
              <input
                type="text"
                value={newSessionTitle}
                onChange={(e) => setNewSessionTitle(e.target.value)}
                placeholder="e.g. Master Theorem Recurrences"
                style={{
                  width: '100%',
                  padding: '6px 8px',
                  backgroundColor: tokens.bgMain,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.textPrimary,
                  fontSize: '12px',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '11px', color: tokens.textMuted, display: 'block', marginBottom: '4px' }}>
                Primary Learning Objective
              </label>
              <textarea
                value={newSessionObjective}
                onChange={(e) => setNewSessionObjective(e.target.value)}
                placeholder="What concept, theorem, or assignment problem do you want to master?"
                style={{
                  width: '100%',
                  minHeight: '60px',
                  padding: '6px 8px',
                  backgroundColor: tokens.bgMain,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.textPrimary,
                  fontSize: '12px',
                  boxSizing: 'border-box',
                  resize: 'none',
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '11px', color: tokens.textMuted, display: 'block', marginBottom: '4px' }}>
                Starting Socratic Mode
              </label>
              <select
                value={newSessionMode}
                onChange={(e) => setNewSessionMode(e.target.value as LearningSessionMode)}
                style={{
                  width: '100%',
                  padding: '6px 8px',
                  backgroundColor: tokens.bgMain,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.textPrimary,
                  fontSize: '12px',
                  boxSizing: 'border-box',
                }}
              >
                <option value="CONCEPT">Mode A: Understand a Concept</option>
                <option value="GUIDED_PROBLEM">Mode B: Guided Problem Solving</option>
                <option value="DEBUG_CODE">Mode C: Debug My Code</option>
                <option value="EXAM_PREP">Mode D: Exam Preparation</option>
                <option value="CONNECT_TOPICS">Mode E: Connect What I Learned</option>
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
              <button
                onClick={() => setShowNewSessionModal(false)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '5px',
                  border: `1px solid ${tokens.borderHairline}`,
                  backgroundColor: 'transparent',
                  color: tokens.textMuted,
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleCreateSession}
                disabled={!newSessionTitle.trim() || !newSessionObjective.trim()}
                style={{
                  padding: '6px 14px',
                  borderRadius: '5px',
                  border: 'none',
                  backgroundColor: tokens.accentBrass,
                  color: '#14181B',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: !newSessionTitle.trim() || !newSessionObjective.trim() ? 'not-allowed' : 'pointer',
                }}
              >
                Start Session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
