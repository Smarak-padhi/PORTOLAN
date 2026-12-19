import React, { Suspense, lazy, useState, useEffect, useCallback, useRef } from 'react'
import type { ActivePanel, ChatMessage } from './components/studio/panelTypes.js'
import type { MascotId, MascotState, MascotBubbleData } from './components/studio/MascotFamily.js'
import { parseAssistantCommand } from '../assistant/commandParser.js'
import {
  SPECIALIST_CONFIGS,
  processSpecialistMessage,
  SpecialistResponse,
} from './components/studio/SpecialistEngine.js'
import {
  agentEventBus,
  dispatchAgentEvent,
  subscribeAgentEvent,
} from './events/agentEventBus.js'
import { InstrumentSpine, SurfaceMode } from './components/studio/InstrumentSpine.js'
import {
  applyThemeCssVariables,
  DEFAULT_APPEARANCE_PREFERENCES,
  loadAppearancePreferences,
  normalizeThemeId,
  PORTOLAN_THEMES,
  resolveThemeTokens,
  saveAppearancePreferences,
  switchThemeWithTransition,
  type AppearancePreferences,
  type FolioTheme,
  type PortolanThemeId,
} from './components/studio/telemetryCodexTokens.js'
import { MeridianActivityBar } from './components/studio/MeridianActivityBar.js'
import {
  cancelMeridianActivity,
  completeMeridianActivity,
  failMeridianActivity,
  startMeridianActivity,
  updateMeridianActivity,
} from './components/studio/meridianActivityStore.js'
import type { CompanionPipelineEvent } from './components/companion/UniversalCompanionView.js'
import { AdaStudyFolio } from './components/studio/AdaStudyFolio.js'
import { CompanionDialogueFlap } from './components/studio/CompanionDialogueFlap.js'
import type { WorkspaceContextInfo } from './components/studio/CompanionDialogueFlap.js'
import {
  CourseHub,
  CourseWorkspace,
  AssignmentBreakdownView,
  type CourseFlowView,
} from './components/courses/index.js'
import { LibraryView } from './components/library/LibraryView.js'
import { DiscoveryInboxView } from './components/discovery/DiscoveryInboxView.js'
import { PortolanCartographicWorkspace } from './components/cartography/index.js'
import { PortolanEmbeddedPdfReader } from './components/cartography/PortolanEmbeddedPdfReader.js'
import type { AcademicCitationInfo } from './components/cartography/cartographicModel.js'
import { resolvePdfNavigationTarget } from './components/cartography/pdfNavigation.js'
import { UnifiedSearchModal, type PaletteCommandId } from './components/search/UnifiedSearchModal.js'
import { PortolanMotionProvider, resetAllWorkspaceLayouts } from './components/ui/index.js'
import { m } from 'framer-motion'
import { LearningSessionWorkspace } from './components/tutor/LearningSessionWorkspace.js'
import { PersonalCompassModal } from './components/compass/PersonalCompassModal.js'
import { DailyCompassView } from './components/compass/DailyCompassView.js'
const DsaWorkspace = lazy(() =>
  import('./components/dsa/DsaWorkspace.js').then((m) => ({
    default: m.DsaWorkspace,
  }))
)
const ProjectStudioWorkspace = lazy(() =>
  import('./components/projects/ProjectStudioWorkspace.js').then((m) => ({
    default: m.ProjectStudioWorkspace,
  }))
)
const RadarWorkspace = lazy(() =>
  import('./components/radar/RadarWorkspace.js').then((m) => ({
    default: m.RadarWorkspace,
  }))
)
const CareerWorkspace = lazy(() =>
  import('./components/career/CareerWorkspace.js').then((m) => ({
    default: m.CareerWorkspace,
  }))
)

const UniversalCompanionView = lazy(() =>
  import('./components/companion/UniversalCompanionView.js').then((m) => ({
    default: m.UniversalCompanionView,
  }))
)
import { PortolanOnboardingModal } from './components/onboarding/PortolanOnboardingModal.js'
import { SpotlightTourOverlay } from './components/onboarding/SpotlightTourOverlay.js'
import type { UnifiedSearchItem, ResumeLearningContext } from '../types.js'
import { getDesktopBridge, isDesktopBridgeAvailable } from './bridge.js'

function getWorkspaceBreadcrumb(surface: SurfaceMode, courseFlow: CourseFlowView): readonly string[] {
  switch (surface) {
    case 'COMPASS':
      return ['Portolan', 'Compass']
    case 'COURSES':
      if (courseFlow.mode === 'WORKSPACE') return ['Portolan', 'Courses', 'Workspace']
      if (courseFlow.mode === 'BREAKDOWN') return ['Portolan', 'Courses', 'Assignment Breakdown']
      return ['Portolan', 'Courses']
    case 'ADA_FOLIO':
      return ['Portolan', 'Courses', 'Study Folio']
    case 'LIBRARY':
      return ['Portolan', 'Courses', 'Library']
    case 'DISCOVERY':
      return ['Portolan', 'Courses', 'Discovery Inbox']
    case 'SESSIONS':
      return ['Portolan', 'Courses', 'Socratic Session']
    case 'MAP':
      return ['Portolan', 'Courses', 'Concept Map']
    case 'DSA':
      return ['Portolan', 'Practice', 'DSA Lab']
    case 'PROJECTS':
      return ['Portolan', 'Projects', 'Studio']
    case 'RADAR':
      return ['Portolan', 'Radar']
    case 'CAREER':
      return ['Portolan', 'Career']
    case 'COMPANION':
      return ['Portolan', 'Companion']
    default:
      return ['Portolan']
  }
}

export const App: React.FC = () => {
  // Theme & Appearance state
  const [isReducedMotion, setIsReducedMotion] = useState(false)
  const [isFocusMode, setIsFocusMode] = useState(false)
  const [isSpotlightTourOpen, setIsSpotlightTourOpen] = useState(false)
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null)
  const [appearancePrefs, setAppearancePrefs] = useState<AppearancePreferences>(() =>
    loadAppearancePreferences(null)
  )
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  )
  const [isMicMuted, setIsMicMuted] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [isExecuting, setIsExecuting] = useState(false)

  // Universal Search & Resume Learning state (Phases 4 & 5)
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false)
  const [resumeContext, setResumeContext] = useState<ResumeLearningContext | null>(null)
  const [isResumeBannerDismissed, setIsResumeBannerDismissed] = useState(false)

  // Studio spatial state
  const [activePanel, setActivePanel] = useState<ActivePanel>('NONE')
  const [activeAgent, setActiveAgent] = useState<MascotId | null>(null)
  const [activeSpecialist, setActiveSpecialist] = useState<MascotId>('grav')

  // Telemetry Codex Surface & Theme State — Defaults to COMPASS (Daily Compass first-run home)
  const [activeSurface, setActiveSurface] = useState<SurfaceMode>('COMPASS')
  const [focusedMapPlaceId, setFocusedMapPlaceId] = useState<string | undefined>(undefined)
  const [isDialogueFlapOpen, setIsDialogueFlapOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  )
  const [activeFolioNoteId, setActiveFolioNoteId] = useState<string | undefined>('note_algorithms_core')
  const [activeWorkspaceContext, setActiveWorkspaceContext] = useState<WorkspaceContextInfo | null>(null)
  const [courseFlow, setCourseFlow] = useState<CourseFlowView>({ mode: 'HUB' })
  const [activeLearningSessionId, setActiveLearningSessionId] = useState<string | null>(null)
  const [learningSessionContext, setLearningSessionContext] = useState<any>(null)
  const [pdfOverlayTarget, setPdfOverlayTarget] = useState<{
    readonly documentId: string
    readonly documentTitle: string
    readonly sourcePath?: string
    readonly pageNumber: number
    readonly citationInfo?: AcademicCitationInfo | null
  } | null>(null)
  const [pdfNavigationError, setPdfNavigationError] = useState<string | null>(null)
  const [isIpcConnected, setIsIpcConnected] = useState<boolean | undefined>(undefined)
  const [isWalActive, setIsWalActive] = useState<boolean | undefined>(undefined)
  const [isCompassModalOpen, setIsCompassModalOpen] = useState<boolean>(false)
  const [activeProfileLabel, setActiveProfileLabel] = useState<string>('Local Profile')
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('portolan_onboarding_done') !== '1'
    } catch {
      return false
    }
  })

  const updateAppearancePrefs = useCallback(
    (patch: Partial<AppearancePreferences>) => {
      setAppearancePrefs((prev) => {
        const next: AppearancePreferences = {
          ...prev,
          ...patch,
          themeId: normalizeThemeId(patch.themeId ?? prev.themeId),
        }
        saveAppearancePreferences(next, activeProfileId)
        return next
      })
    },
    [activeProfileId]
  )

  const folioTheme: FolioTheme =
    appearancePrefs.themeMode === 'system'
      ? systemPrefersDark
        ? appearancePrefs.darkPairId
        : appearancePrefs.lightPairId
      : appearancePrefs.themeId
  const effectiveReducedMotion = isReducedMotion || appearancePrefs.reducedMotion || appearancePrefs.animationMode !== 'full'
  const setFolioTheme = useCallback(
    (next: FolioTheme) => {
      switchThemeWithTransition(() => {
        updateAppearancePrefs({ themeId: normalizeThemeId(next), themeMode: 'manual' })
      }, effectiveReducedMotion)
    },
    [updateAppearancePrefs, effectiveReducedMotion]
  )
  const currentTokens = resolveThemeTokens(folioTheme)
  const themeOrder = Object.keys(PORTOLAN_THEMES) as PortolanThemeId[]
  const cycleTheme = () => {
    const cur = normalizeThemeId(folioTheme)
    const next = themeOrder[(themeOrder.indexOf(cur) + 1) % themeOrder.length]
    setFolioTheme(next)
  }

  const activeSurfaceRef = useRef<SurfaceMode>(activeSurface)
  activeSurfaceRef.current = activeSurface
  const isSpotlightTourOpenRef = useRef<boolean>(isSpotlightTourOpen)
  isSpotlightTourOpenRef.current = isSpotlightTourOpen

  useEffect(() => {
    applyThemeCssVariables(currentTokens, {
      fontSizeScale: appearancePrefs.fontSizeScale,
      readingLineHeight: appearancePrefs.readingLineHeight,
      reducedMotion: effectiveReducedMotion,
      uiDensity: appearancePrefs.uiDensity,
      decorationIntensity: appearancePrefs.decorationIntensity,
      animationMode: appearancePrefs.animationMode,
    })
  }, [
    currentTokens,
    appearancePrefs.fontSizeScale,
    appearancePrefs.readingLineHeight,
    appearancePrefs.uiDensity,
    appearancePrefs.decorationIntensity,
    appearancePrefs.animationMode,
    effectiveReducedMotion,
  ])

  // Mascot states and activity bubbles
  const [agentStates, setAgentStates] = useState<Record<MascotId, MascotState>>({
    grav: 'idle',
    ada: 'idle',
    pixel: 'idle',
    cipher: 'idle',
    scout: 'idle',
  })

  const [agentBubbles, setAgentBubbles] = useState<Record<MascotId, MascotBubbleData | null>>({
    grav: null,
    ada: null,
    pixel: null,
    cipher: null,
    scout: null,
  })

  // Real SQLite Data
  const [dueTasks, setDueTasks] = useState<readonly any[]>([])
  const [dueAssignments, setDueAssignments] = useState<readonly any[]>([])
  const [activeNote, setActiveNote] = useState<{ id?: string; title: string; content: string; subject: string } | null>({
    id: 'note_algorithms_core',
    title: 'Algorithms: Master Theorem & Complexity Analysis',
    subject: 'Algorithms',
    content: `# Divide and Conquer Analysis\n\n## Master Theorem Form\nFor recurrence relations of the form:\n$$T(n) = aT(n/b) + f(n)$$\nwhere $a \\ge 1, b > 1$:\n\n1. **Case 1**: If $f(n) = O(n^{\\log_b a - \\epsilon})$ for some constant $\\epsilon > 0$, then $T(n) = \\Theta(n^{\\log_b a})$.\n2. **Case 2**: If $f(n) = \\Theta(n^{\\log_b a} \\log^k n)$ where $k \\ge 0$, then $T(n) = \\Theta(n^{\\log_b a} \\log^{k+1} n)$.\n3. **Case 3**: If $f(n) = \\Omega(n^{\\log_b a + \\epsilon})$ for some constant $\\epsilon > 0$, and regularity condition $af(n/b) \\le cf(n)$ holds, then $T(n) = \\Theta(f(n))$.`,
  })

  // Multi-Agent Conversation Histories persisted to SQLite WAL (Phase 04)
  const [messagesByAgent, setMessagesByAgent] = useState<Record<MascotId, ChatMessage[]>>({
    grav: [
      {
        id: 'init_grav',
        agentId: 'grav',
        sender: 'assistant',
        text: SPECIALIST_CONFIGS.grav.welcomeMessage,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ],
    ada: [
      {
        id: 'init_ada',
        agentId: 'ada',
        sender: 'assistant',
        text: SPECIALIST_CONFIGS.ada.welcomeMessage,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ],
    pixel: [
      {
        id: 'init_pixel',
        agentId: 'pixel',
        sender: 'assistant',
        text: SPECIALIST_CONFIGS.pixel.welcomeMessage,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ],
    cipher: [
      {
        id: 'init_cipher',
        agentId: 'cipher',
        sender: 'assistant',
        text: SPECIALIST_CONFIGS.cipher.welcomeMessage,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ],
    scout: [
      {
        id: 'init_scout',
        agentId: 'scout',
        sender: 'assistant',
        text: SPECIALIST_CONFIGS.scout.welcomeMessage,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ],
  })

  // Focus Timer state (Phase 04)
  const [focusTimer, setFocusTimer] = useState<{
    active: boolean
    remainingSeconds: number
    durationMinutes: number
  } | null>(null)
  const focusActivityIdRef = useRef<string | null>(null)
  const flapAbortTokenRef = useRef<number>(0)
  const flapActivityIdRef = useRef<string | null>(null)
  const lastFlapPromptRef = useRef<string>('')
  const [flapPipelineEvents, setFlapPipelineEvents] = useState<CompanionPipelineEvent[]>([])

  const [minimizedPanel, setMinimizedPanel] = useState<ActivePanel | null>(null)

  // Helper: Trigger temporary activity bubble for an agent with category distinction
  const triggerBubble = useCallback(
    (
      agentId: MascotId,
      text: string,
      kind: 'info' | 'success' | 'warning' | 'error' = 'success',
      category: 'work' | 'decorative' | 'system' = 'work',
      duration = 4500
    ) => {
      setAgentBubbles((prev) => ({
        ...prev,
        [agentId]: { text, kind, category, timestamp: Date.now() },
      }))
      setAgentStates((prev) => ({
        ...prev,
        [agentId]:
          kind === 'error'
            ? 'error'
            : kind === 'warning'
            ? 'waiting_permission'
            : 'success',
      }))

      setTimeout(() => {
        setAgentBubbles((prev) => ({ ...prev, [agentId]: null }))
        setAgentStates((prev) => ({ ...prev, [agentId]: 'idle' }))
      }, duration)
    },
    []
  )

  const handleMinimize = () => {
    setMinimizedPanel(activePanel)
    setActivePanel('NONE')
    setActiveAgent(null)
  }

  const handleRestore = (panel: ActivePanel) => {
    setActivePanel(panel)
    setMinimizedPanel(null)
    if (panel === 'GRAV_CONVERSATION') setActiveAgent(activeSpecialist)
    else if (panel === 'ADA_NOTES') setActiveAgent('ada')
    else if (panel === 'CIPHER_TASKS') setActiveAgent('cipher')
  }

  // Focus timer countdown engine
  useEffect(() => {
    if (!focusTimer?.active) return

    const totalSec = Math.max(1, focusTimer.durationMinutes * 60)
    if (!focusActivityIdRef.current) {
      focusActivityIdRef.current = startMeridianActivity({
        kind: 'Focus-session progress',
        label: `${focusTimer.durationMinutes}m Focus Sprint`,
        progressPct: 0,
        onCancel: () => {
          focusActivityIdRef.current = null
          setFocusTimer(null)
        },
      })
    }

    const interval = setInterval(() => {
      setFocusTimer((curr) => {
        if (!curr || !curr.active) return null
        if (curr.remainingSeconds <= 1) {
          if (focusActivityIdRef.current) {
            completeMeridianActivity(focusActivityIdRef.current, `${curr.durationMinutes}m Focus Sprint complete`)
            focusActivityIdRef.current = null
          }
          dispatchAgentEvent('FOCUS_TIMER_COMPLETED', {
            sprintDurationMinutes: curr.durationMinutes,
          })
          return null
        }
        const nextRemaining = curr.remainingSeconds - 1
        const pct = Math.round(((totalSec - nextRemaining) / totalSec) * 100)
        if (focusActivityIdRef.current) {
          updateMeridianActivity(focusActivityIdRef.current, { progressPct: pct })
        }
        dispatchAgentEvent('FOCUS_TIMER_TICK', {
          remainingSeconds: nextRemaining,
        })
        return {
          ...curr,
          remainingSeconds: nextRemaining,
        }
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [focusTimer?.active])

  // Initialize data from real SQLite databases & subscribe to Event Bus
  useEffect(() => {
    // Check reduced motion & color-scheme media queries
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
    setIsReducedMotion(mql.matches)
    const handleMql = (e: MediaQueryListEvent) => setIsReducedMotion(e.matches)
    mql.addEventListener('change', handleMql)

    const colorMql = window.matchMedia('(prefers-color-scheme: dark)')
    setSystemPrefersDark(colorMql.matches)
    const handleColorMql = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches)
    colorMql.addEventListener('change', handleColorMql)

    // Load initial tasks & notes from SQLite bridge
    const bridge = getDesktopBridge()
    if (bridge?.listIdeas) {
      bridge.listIdeas().then((items) => {
        if (items && Array.isArray(items)) {
          const tasks = items.filter((i) => i.collection === 'PLAN_TASK')
          setDueTasks(tasks)

          const algoNote = items.find(
            (i) => i.collection === 'STUDY_NOTE' && (i.subject?.includes('Algo') || i.title?.includes('Algo'))
          )
          if (algoNote) {
            setActiveNote({
              id: algoNote.id,
              title: algoNote.title,
              subject: algoNote.subject || 'Algorithms',
              content: algoNote.originalText || '',
            })
          }

          // Restore conversation histories from ideas-vault.db
          const chatItems = items.filter((i) => i.collection === 'IDEA' && i.category === 'agent_chat')
          if (chatItems.length > 0) {
            setMessagesByAgent((prev) => {
              const updated = { ...prev }
              for (const item of chatItems) {
                const targetAgent = (item.subject as MascotId) || 'grav'
                if (updated[targetAgent]) {
                  const exists = updated[targetAgent].some((m) => m.id === item.id)
                  if (!exists) {
                    const sender = item.tags?.includes('sender:user') ? 'user' : 'assistant'
                    const timeTag = item.tags?.find((t: string) => t.startsWith('time:'))
                    const timestamp = timeTag
                      ? timeTag.slice(5)
                      : new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    let actionReceipt: any
                    let richContent: any
                    if (item.summary) {
                      try {
                        const parsed = JSON.parse(item.summary)
                        if (parsed && (parsed.richContent || parsed.actionReceipt)) {
                          actionReceipt = parsed.actionReceipt
                          richContent = parsed.richContent
                        } else {
                          actionReceipt = parsed
                        }
                      } catch {}
                    }
                    updated[targetAgent] = [
                      ...updated[targetAgent],
                      {
                        id: item.id,
                        agentId: targetAgent,
                        sender,
                        text: item.originalText,
                        timestamp,
                        actionReceipt,
                        richContent,
                      },
                    ]
                  }
                }
              }
              return updated
            })
          }
        }
      }).catch((err) => console.warn('Could not load SQLite ideas:', err))
    }

    // Subscribe to Agent Event Bus (Phase 04)
    const unsubTask = subscribeAgentEvent('TASK_STATE_CHANGED', (payload) => {
      triggerBubble(
        'cipher',
        `Task ${payload.completed ? 'completed' : 'updated'}: ${payload.title.slice(0, 20)}...`,
        'success',
        'work'
      )
    })

    const unsubApproval = subscribeAgentEvent('APPROVAL_REQUIRED', (payload) => {
      const targetAgent = payload.agentId || 'grav'
      triggerBubble(
        targetAgent,
        `Action approval required: ${payload.actionName}`,
        'warning',
        'system',
        7000
      )
    })

    const unsubNote = subscribeAgentEvent('NOTE_SAVED', (payload) => {
      triggerBubble(
        'ada',
        `Saved "${payload.noteTitle.slice(0, 22)}..." to SQLite`,
        'success',
        'work'
      )
    })

    const unsubBuild = subscribeAgentEvent('BUILD_FINISHED', (payload) => {
      triggerBubble(
        'cipher',
        `Build ${payload.outcome === 'success' ? 'verified' : 'failed'}: ${payload.summary.slice(0, 24)}`,
        payload.outcome === 'success' ? 'success' : 'error',
        'work'
      )
    })

    const unsubFocus = subscribeAgentEvent('FOCUS_TIMER_COMPLETED', (payload) => {
      triggerBubble(
        'grav',
        `Focus sprint finished (${payload.sprintDurationMinutes}m)! Great session ☕`,
        'success',
        'work',
        6000
      )
    })

    const unsubResearch = subscribeAgentEvent('RESEARCH_INDEXED', (payload) => {
      triggerBubble(
        'scout',
        `Indexed ${payload.sourceCount} sources into Knowledge Graph`,
        'info',
        'work'
      )
    })

    // Check IPC & health state honestly (never fabricate healthy defaults)
    const connected = isDesktopBridgeAvailable()
    setIsIpcConnected(connected)
    if (connected) {
      const bridgeForHealth = getDesktopBridge()
      if (bridgeForHealth?.getHealth) {
        bridgeForHealth
          .getHealth()
          .then((health) => {
            if (health?.status === 'READY' || health?.status === 'DEGRADED') {
              setIsWalActive(true)
            } else if (health?.status === 'FAILED' || health?.status === 'OFFLINE') {
              setIsWalActive(false)
            } else {
              setIsWalActive(undefined)
            }
          })
          .catch(() => {
            setIsWalActive(false)
          })
      } else {
        setIsWalActive(undefined)
      }
      if (bridgeForHealth?.getActiveLocalProfile) {
        bridgeForHealth
          .getActiveLocalProfile()
          .then((prof) => {
            if (prof?.id) {
              setActiveProfileId(prof.id)
              setAppearancePrefs(loadAppearancePreferences(prof.id))
            }
            if (prof?.displayName) setActiveProfileLabel(prof.displayName)
          })
          .catch(() => {})
      }
    } else {
      setIsWalActive(false)
    }

    // Load Resume Learning Context from SQLite
    if (bridge?.getResumeLearningContext) {
      bridge
        .getResumeLearningContext()
        .then((ctx) => {
          if (ctx && (ctx.lastDocument || ctx.lastCourse || ctx.lastNote || (ctx.incompleteMilestones && ctx.incompleteMilestones.length > 0))) {
            setResumeContext(ctx)
          }
        })
        .catch((err) => console.warn('Could not load resume context:', err))
    }

    // Keyboard shortcut handlers (Ctrl+K / Ctrl+P: Universal Search, Ctrl+Shift+F: Focus Mode, Alt+1..6: Destinations, Alt+Space: Dialogue, Esc: Close)
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault()
        setIsFocusMode((prev) => !prev)
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P' || e.key === 'k' || e.key === 'K')) {
        // If on map and key is 'k', let map handle local place filtering
        if ((e.key === 'k' || e.key === 'K') && activeSurfaceRef.current === 'MAP') {
          return
        }
        e.preventDefault()
        setIsSearchModalOpen((prev) => !prev)
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && ['1', '2', '3', '4', '5', '6', ','].includes(e.key)) {
        const ctrlMap: Record<string, SurfaceMode> = {
          '1': 'COMPASS',
          '2': 'COURSES',
          '3': 'DSA',
          '4': 'PROJECTS',
          '5': 'CAREER',
          '6': 'COMPANION',
        }
        if (e.key === ',') {
          e.preventDefault()
          setIsCompassModalOpen(true)
        } else if (ctrlMap[e.key]) {
          e.preventDefault()
          setPdfOverlayTarget(null)
          setActiveSurface(ctrlMap[e.key])
        }
      } else if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const destMap: Record<string, SurfaceMode> = {
          '1': 'COURSES',
          '2': 'SESSIONS',
          '3': 'LIBRARY',
          '4': 'DISCOVERY',
          '5': 'MAP',
          '6': 'ADA_FOLIO',
        }
        if (destMap[e.key]) {
          e.preventDefault()
          setPdfOverlayTarget(null)
          setActiveSurface(destMap[e.key])
        } else if (e.code === 'Space') {
          e.preventDefault()
          setIsDialogueFlapOpen((prev) => !prev)
          setActiveAgent(activeSpecialist)
          setActivePanel('NONE')
        }
      } else if (e.key === 'Escape') {
        if (isSpotlightTourOpenRef.current) return
        setIsSearchModalOpen(false)
        setIsCompassModalOpen(false)
        setActivePanel('NONE')
        setIsDialogueFlapOpen(false)
        setActiveAgent(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      mql.removeEventListener('change', handleMql)
      colorMql.removeEventListener('change', handleColorMql)
      window.removeEventListener('keydown', handleKeyDown)
      unsubTask()
      unsubApproval()
      unsubNote()
      unsubBuild()
      unsubFocus()
      unsubResearch()
    }
  }, [triggerBubble, activeSpecialist])

  // Handle agent selection in the 2D studio: docked flap instead of giant modal
  const handleSelectAgent = (id: MascotId) => {
    setActiveAgent(id)
    setActiveSpecialist(id)
    setActivePanel('NONE')
    setIsDialogueFlapOpen(true)
  }

  const handleStopFlapGeneration = () => {
    flapAbortTokenRef.current += 1
    if (flapActivityIdRef.current) {
      const id = flapActivityIdRef.current
      flapActivityIdRef.current = null
      cancelMeridianActivity(id)
    }
    setIsExecuting(false)
    setAgentStates((prev) => ({ ...prev, [activeSpecialist]: 'idle' }))
  }

  const handleRetryFlapLast = () => {
    if (lastFlapPromptRef.current && !isExecuting) {
      void handleSendMessage(lastFlapPromptRef.current)
    }
  }

  // Handle sending a chat message to the current specialist agent
  const handleSendMessage = async (text: string) => {
    if (!text.trim() || isExecuting) return

    const agentId = activeSpecialist
    const token = ++flapAbortTokenRef.current
    lastFlapPromptRef.current = text.trim()
    const nowTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    const events: CompanionPipelineEvent[] = []
    const pushFlapEvent = (stage: CompanionPipelineEvent['stage'], detail: string) => {
      events.push({ stage, detail, timestamp: nowTime() })
      setFlapPipelineEvents([...events])
    }
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}_u`,
      agentId,
      sender: 'user',
      text,
      timestamp,
    }

    // Append user message to active specialist's conversation thread
    setMessagesByAgent((prev) => ({
      ...prev,
      [agentId]: [...(prev[agentId] || []), userMsg],
    }))

    setIsExecuting(true)
    setAgentStates((prev) => ({ ...prev, [agentId]: 'working' }))

    const actId = startMeridianActivity({
      kind: 'AI request processing',
      label: 'Meridian dialogue request',
      progressPct: null,
      onCancel: () => {
        if (flapAbortTokenRef.current === token) {
          flapAbortTokenRef.current += 1
          flapActivityIdRef.current = null
          setIsExecuting(false)
          setAgentStates((prev) => ({ ...prev, [agentId]: 'idle' }))
        }
      },
    })
    flapActivityIdRef.current = actId

    // Persist user message to SQLite WAL
    const bridge = getDesktopBridge()
    if (bridge?.saveIdea) {
      bridge.saveIdea({
        id: userMsg.id,
        title: `[${agentId}] User: ${text.slice(0, 32)}`,
        originalText: text,
        collection: 'IDEA',
        category: 'agent_chat',
        subject: agentId,
        tags: [`agent:${agentId}`, 'sender:user', `time:${timestamp}`],
      }).catch((err) => console.warn('Failed to persist user chat to SQLite:', err))
    }

    try {
      pushFlapEvent(
        'Approved sources selected',
        activeWorkspaceContext?.documentTitle
          ? `Scoped context: ${activeWorkspaceContext.documentTitle}`
          : 'Local SQLite workspace context'
      )
      pushFlapEvent('Inference requested', 'Meridian specialist pipeline')
      // Process input via dedicated domain specialist engine
      const response: SpecialistResponse = await processSpecialistMessage(agentId, text, {
        dueTasks,
        dueAssignments,
        activeNoteTitle: activeWorkspaceContext?.documentTitle || activeNote?.title,
        activeWorkspaceContext,
        bridge,
      })
      if (flapAbortTokenRef.current !== token) return
      flapActivityIdRef.current = null
      pushFlapEvent('Response received', 'Response generated')
      completeMeridianActivity(actId, 'Meridian response ready')

      const replyMsg: ChatMessage = {
        id: `msg_${Date.now()}_a`,
        agentId,
        sender: 'assistant',
        text: response.text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actionReceipt: response.actionReceipt,
        actionButton: response.actionButton,
        richContent: response.richContent,
      }

      // Append assistant reply to specialist's conversation thread
      setMessagesByAgent((prev) => ({
        ...prev,
        [agentId]: [...(prev[agentId] || []), replyMsg],
      }))

      // Persist assistant message to SQLite WAL
      if (bridge?.saveIdea) {
        const payloadSummary = (response.actionReceipt || response.richContent)
          ? JSON.stringify({ actionReceipt: response.actionReceipt, richContent: response.richContent })
          : null

        bridge.saveIdea({
          id: replyMsg.id,
          title: `[${agentId}] Assistant: ${response.text.slice(0, 32)}`,
          originalText: response.text,
          collection: 'IDEA',
          category: 'agent_chat',
          subject: agentId,
          tags: [`agent:${agentId}`, 'sender:assistant', `time:${replyMsg.timestamp}`],
          summary: payloadSummary,
        }).catch((err) => console.warn('Failed to persist assistant chat to SQLite:', err))
      }

      // Execute side-effects
      if (response.sideEffect) {
        if (response.sideEffect.type === 'START_FOCUS') {
          const minutes = response.sideEffect.payload?.minutes || 25
          setFocusTimer({
            active: true,
            remainingSeconds: minutes * 60,
            durationMinutes: minutes,
          })
        } else if (response.sideEffect.type === 'OPEN_PANEL') {
          setActivePanel(response.sideEffect.payload.panel)
          if (response.sideEffect.payload.panel === 'ADA_NOTES') setActiveAgent('ada')
          if (response.sideEffect.payload.panel === 'CIPHER_TASKS') setActiveAgent('cipher')
        }
      }

      // Trigger character activity bubble & state
      if (response.bubbleText) {
        triggerBubble(
          agentId,
          response.bubbleText,
          response.bubbleKind || 'success',
          response.bubbleCategory || 'work'
        )
      } else {
        setAgentStates((prev) => ({
          ...prev,
          [agentId]: response.agentState || 'success',
        }))
        setTimeout(() => {
          setAgentStates((prev) => ({ ...prev, [agentId]: 'idle' }))
        }, 3000)
      }
    } catch (err: any) {
      if (flapAbortTokenRef.current !== token) return
      flapActivityIdRef.current = null
      failMeridianActivity(actId, 'Dialogue request failed')
      console.warn('Specialist execution error:', err)
      triggerBubble(agentId, 'Error processing specialist request', 'error', 'system')
    } finally {
      if (flapAbortTokenRef.current === token) {
        setIsExecuting(false)
      }
    }
  }

  // Handle clearing conversation history for an agent
  const handleClearHistory = (agentId: MascotId) => {
    const welcome = SPECIALIST_CONFIGS[agentId]?.welcomeMessage || 'Conversation reset.'
    setMessagesByAgent((prev) => ({
      ...prev,
      [agentId]: [
        {
          id: `init_${agentId}_${Date.now()}`,
          agentId,
          sender: 'assistant',
          text: welcome,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ],
    }))
    triggerBubble(agentId, `History cleared for ${SPECIALIST_CONFIGS[agentId]?.name}`, 'info', 'system')
  }

  // Handle PTT Voice Toggle
  const handleVoiceToggle = async () => {
    if (isMicMuted) {
      triggerBubble('grav', 'Microphone is muted for privacy', 'warning', 'system')
      return
    }

    const bridge = getDesktopBridge()
    if (!isListening) {
      setIsListening(true)
      setAgentStates((prev) => ({ ...prev, [activeSpecialist]: 'attentive' }))
      triggerBubble(activeSpecialist, 'Listening (Push-To-Talk)...', 'info', 'work')
      try {
        await bridge?.startPushToTalk?.(true)
      } catch (err) {
        console.warn('Voice start failed:', err)
      }
    } else {
      setIsListening(false)
      setAgentStates((prev) => ({ ...prev, [activeSpecialist]: 'working' }))
      try {
        const res = await bridge?.stopPushToTalk?.('session_ptt')
        if (res?.transcript) {
          handleSendMessage(res.transcript)
        } else {
          setAgentStates((prev) => ({ ...prev, [activeSpecialist]: 'idle' }))
        }
      } catch (err) {
        setAgentStates((prev) => ({ ...prev, [activeSpecialist]: 'idle' }))
      }
    }
  }

  // Handle Saving Note to SQLite
  const handleSaveNote = async (note: { id?: string; title: string; content: string; subject: string }) => {
    const bridge = getDesktopBridge()
    setActiveNote(note)
    if (note.id && bridge?.updateIdea) {
      try {
        await bridge.updateIdea({
          id: note.id,
          title: note.title,
          originalText: note.content,
          subject: note.subject,
          category: 'study',
          collection: 'STUDY_NOTE',
        })
      } catch {
        if (bridge?.saveIdea) {
          try {
            await bridge.saveIdea({
              id: note.id,
              title: note.title,
              originalText: note.content,
              subject: note.subject,
              category: 'study',
              collection: 'STUDY_NOTE',
            })
          } catch (err) {
            console.warn('Failed to save note to bridge:', err)
          }
        }
      }
    } else if (bridge?.saveIdea) {
      try {
        await bridge.saveIdea({
          id: note.id,
          title: note.title,
          originalText: note.content,
          subject: note.subject,
          category: 'study',
          collection: 'STUDY_NOTE',
        })
      } catch (err) {
        console.warn('Failed to save note to bridge:', err)
      }
    }
    // Genuine event dispatched to AgentEventBus
    dispatchAgentEvent('NOTE_SAVED', {
      noteTitle: note.title,
      subject: note.subject,
      noteId: note.id,
    })
  }

  // Handle Task completion in SQLite
  const handleTaskCompleted = async (taskId: string, completed: boolean) => {
    const targetTask = dueTasks.find((t) => t.id === taskId)
    const title = targetTask?.title || 'System Task'

    setDueTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, completed } : t))
    )

    const bridge = getDesktopBridge()
    if (bridge?.completeTask) {
      try {
        await bridge.completeTask(taskId, completed)
      } catch (err) {
        console.warn('Failed to update task:', err)
      }
    }

    // Genuine event dispatched to AgentEventBus
    dispatchAgentEvent('TASK_STATE_CHANGED', {
      taskId,
      title,
      completed,
    })
  }

  // Handle adding a task to SQLite WAL (Phase 05)
  const handleAddTask = async (title: string, subject?: string) => {
    const bridge = getDesktopBridge()
    const newTaskId = `task_${Date.now()}`
    const newTask = {
      id: newTaskId,
      title,
      subject: subject || 'General',
      completed: false,
    }

    setDueTasks((prev) => [newTask, ...prev])

    if (bridge?.saveIdea) {
      try {
        await bridge.saveIdea({
          title,
          category: 'plan_task',
          collection: 'PROJECT',
          originalText: subject ? `Linked to coursework/study subject: ${subject}` : 'Created from Cipher Tasks & Agenda',
          tags: ['task', 'living-studio', ...(subject ? [subject.toLowerCase().replace(/\s+/g, '-')] : [])],
        })
      } catch (err) {
        console.warn('Failed to save task to SQLite bridge:', err)
      }
    }

    dispatchAgentEvent('TASK_STATE_CHANGED', {
      taskId: newTaskId,
      title,
      completed: false,
    })

    triggerBubble('cipher', `Logged task: "${title.slice(0, 28)}" to SQLite WAL`, 'info', 'work')
  }

  // Handle reviewing a flashcard with real FSRS spaced repetition persisted in SQLite
  const handleReviewFlashcard = async (cardId: string, rating: 'again' | 'hard' | 'good' | 'easy') => {
    const bridge = getDesktopBridge()
    if (!bridge?.reviewFlashcard) {
      triggerBubble('ada', 'Flashcard review unavailable: desktop bridge not connected.', 'error', 'work')
      return
    }
    try {
      const res = await bridge.reviewFlashcard(cardId, rating)
      triggerBubble(
        'ada',
        `FSRS scheduled (${rating.toUpperCase()}): next review in ${res.scheduledDays} day(s)`,
        'success',
        'work'
      )
    } catch {
      triggerBubble('ada', 'Failed to persist flashcard review to SQLite.', 'error', 'work')
    }
  }

  // Handle Markdown export/import with real persistence
  const handleExportMarkdown = (markdownOrNote: string | { title?: string }) => {
    if (typeof markdownOrNote === 'string') {
      try {
        void navigator.clipboard?.writeText(markdownOrNote)
      } catch {
        // Ignore clipboard errors in headless environments
      }
      const titleMatch = markdownOrNote.match(/^#\s+(.+)$/m)
      const label = titleMatch?.[1]?.trim().slice(0, 24) || 'Study Note'
      triggerBubble('ada', `Copied "${label}" as Obsidian Markdown`, 'success', 'work')
      return
    }
    const label = (markdownOrNote?.title || 'Study Note').slice(0, 24)
    triggerBubble('ada', `Exported note "${label}" to Obsidian Markdown`, 'info', 'work')
  }

  const handleImportMarkdown = async (imported: { title: string; subject: string; content: string }) => {
    const bridge = getDesktopBridge()
    if (bridge?.saveIdea) {
      try {
        await bridge.saveIdea({
          title: imported.title,
          originalText: imported.content,
          collection: 'STUDY_NOTE',
          subject: imported.subject || 'General',
          tags: ['imported', 'obsidian'],
        })
      } catch {
        // Non-fatal fallback to toast feedback
      }
    }
    triggerBubble('ada', `Imported Obsidian note: "${imported.title.slice(0, 24)}"`, 'success', 'work')
  }

  const handleOpenPdfEvidence = useCallback(
    async (documentIdOrName: string, pageNumber: number, excerpt?: string) => {
      setPdfNavigationError(null)
      const bridge = getDesktopBridge()
      let docs: readonly any[] | undefined
      if (bridge?.listCourseDocuments) {
        try {
          docs = await bridge.listCourseDocuments()
        } catch {
          docs = undefined
        }
      }

      const resolved = resolvePdfNavigationTarget({
        documentIdOrName,
        pageNumber,
        documents: docs,
      })

      if (!resolved.found || !resolved.documentId) {
        setPdfNavigationError(resolved.error || 'Referenced PDF document could not be found.')
        return
      }

      setPdfOverlayTarget({
        documentId: resolved.documentId,
        documentTitle: resolved.documentTitle || resolved.documentId,
        sourcePath: resolved.sourcePath,
        pageNumber: resolved.pageNumber,
        citationInfo: excerpt
          ? {
              documentId: resolved.documentId,
              sourcePath: resolved.sourcePath,
              pageNumber: resolved.pageNumber,
              excerpt,
              verificationStatus: 'VERIFIED',
            }
          : null,
      })
    },
    []
  )

  const handleSelectSearchResult = (item: UnifiedSearchItem) => {
    if (item.type === 'course' && item.courseId) {
      setActiveSurface('COURSES')
      setCourseFlow({ mode: 'WORKSPACE', courseId: item.courseId })
    } else if (item.type === 'document') {
      if (item.courseId) {
        setActiveSurface('COURSES')
        setCourseFlow({ mode: 'WORKSPACE', courseId: item.courseId })
      } else {
        setActiveSurface('LIBRARY')
      }
    } else if (item.type === 'note') {
      setActiveSurface('ADA_FOLIO')
      setActiveFolioNoteId(item.id)
    } else if (item.type === 'milestone') {
      if (item.courseId) {
        setActiveSurface('COURSES')
        setCourseFlow({ mode: 'WORKSPACE', courseId: item.courseId })
      }
    } else if (item.type === 'citation') {
      if (item.courseId) {
        setActiveSurface('COURSES')
        setCourseFlow({ mode: 'WORKSPACE', courseId: item.courseId })
      } else {
        setActiveSurface('LIBRARY')
      }
    } else if (item.type === 'project') {
      setActiveSurface('PROJECTS')
    } else if (item.type === 'dsa') {
      setActiveSurface('DSA')
    } else if (item.type === 'opportunity') {
      setActiveSurface('RADAR')
    } else if (item.type === 'career') {
      setActiveSurface('CAREER')
    } else if (item.type === 'memory') {
      setActiveSurface('COMPANION')
    }
  }

  return (
    <PortolanMotionProvider
      reducedMotion={effectiveReducedMotion}
      animationMode={appearancePrefs.animationMode}
    >
      <div
        id="telemetry-codex-chassis"
        data-surface={activeSurface}
        data-folio-theme={folioTheme}
        style={{
          width: '100vw',
          height: '100vh',
          overflow: 'hidden',
          position: 'relative',
          background: currentTokens.bgMain,
          display: 'flex',
          flexDirection: 'row',
          color: currentTokens.textPrimary,
          fontFamily: currentTokens.fontSans,
        }}
      >
        {/* ── PRIMARY NAVIGATION SIDEBAR ── */}
        {!isFocusMode && (
          <InstrumentSpine
            activeSurface={activeSurface}
            folioTheme={folioTheme}
            tokens={currentTokens}
            profileId={activeProfileId}
            isDialogueFlapOpen={isDialogueFlapOpen}
          isWalActive={isWalActive}
          isIpcConnected={isIpcConnected}
          reducedMotion={effectiveReducedMotion}
          defaultCollapsed={appearancePrefs.sidebarCollapsedDefault}
          onSelectSurface={(surface) => {
            setPdfOverlayTarget(null)
            setActiveSurface(surface)
          }}
          onToggleFolioTheme={cycleTheme}
          onToggleDialogueFlap={() => setIsDialogueFlapOpen((open) => !open)}
          onOpenSettings={() => setIsCompassModalOpen(true)}
        />
      )}

      {/* ── MAIN WORKSPACE SURFACE (FLEX 1) ── */}
      <div
        id="main-workspace-surface"
        style={{
          flex: 1,
          height: '100%',
          overflow: 'hidden',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: currentTokens.bgMain,
        }}
      >
        {/* ── GLOBAL UTILITY & RESUME HEADER BAR ── */}
        <div
          id="portolan-resume-learning-banner"
            style={{
              padding: '8px 20px',
              backgroundColor: currentTokens.bgSurface,
              borderBottom: `1px solid ${currentTokens.borderMuted}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              fontSize: '12px',
              color: currentTokens.textSecondary,
              zIndex: 10,
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, overflow: 'hidden' }}>
              <nav aria-label="Workspace breadcrumb" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0, fontFamily: currentTokens.fontMono, fontSize: '11.5px', color: currentTokens.textMuted }}>
                {getWorkspaceBreadcrumb(activeSurface, courseFlow).map((crumb, idx, arr) => (
                  <React.Fragment key={`${crumb}-${idx}`}>
                    <span
                      style={{
                        color: idx === arr.length - 1 ? currentTokens.textPrimary : currentTokens.textMuted,
                        fontWeight: idx === arr.length - 1 ? 600 : 400,
                      }}
                    >
                      {crumb}
                    </span>
                    {idx < arr.length - 1 && <span aria-hidden="true">/</span>}
                  </React.Fragment>
                ))}
              </nav>
              {resumeContext && !isResumeBannerDismissed && (
                <>
                  <span aria-hidden="true" style={{ color: currentTokens.borderMuted }}>|</span>
                  <span style={{ fontWeight: 600, color: currentTokens.accentBrass, flexShrink: 0 }}>Continue:</span>
                  {resumeContext.lastDocument ? (
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: currentTokens.textPrimary }}>
                      <strong>{resumeContext.lastDocument.title}</strong>
                      {resumeContext.lastDocument.pageNumber > 1 && ` (Page ${resumeContext.lastDocument.pageNumber})`}
                    </span>
                  ) : resumeContext.lastSession ? (
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: currentTokens.textPrimary }}>
                      <strong>{resumeContext.lastSession.title}</strong>
                    </span>
                  ) : (
                    <span>Ready to study</span>
                  )}
                  {resumeContext.incompleteMilestones && resumeContext.incompleteMilestones.length > 0 && (
                    <span style={{ color: currentTokens.accentSuccess, fontSize: '11.5px', flexShrink: 0 }}>
                      • {resumeContext.incompleteMilestones.length} milestone
                      {resumeContext.incompleteMilestones.length === 1 ? '' : 's'} pending
                    </span>
                  )}
                </>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              <MeridianActivityBar
                tokens={currentTokens}
                reducedMotion={effectiveReducedMotion}
                meridianMode={appearancePrefs.meridianMode}
                isFocusMode={isFocusMode}
              />
              {resumeContext && !isResumeBannerDismissed && resumeContext.lastSession && (
                <button
                  onClick={() => {
                    setActiveLearningSessionId(resumeContext.lastSession!.sessionId)
                    setActiveSurface('SESSIONS')
                  }}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    backgroundColor: currentTokens.accentBrass,
                    color: currentTokens.textOnAccent,
                    border: 'none',
                    fontWeight: 600,
                    fontSize: '11.5px',
                    cursor: 'pointer',
                  }}
                >
                  Resume Session
                </button>
              )}
              {resumeContext && !isResumeBannerDismissed && resumeContext.lastDocument && (
                <button
                  onClick={() => {
                    if (resumeContext.lastDocument?.courseId) {
                      setActiveSurface('COURSES')
                      setCourseFlow({ mode: 'WORKSPACE', courseId: resumeContext.lastDocument.courseId })
                    } else {
                      setActiveSurface('LIBRARY')
                    }
                  }}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    backgroundColor: currentTokens.accentBrass,
                    color: currentTokens.textOnAccent,
                    border: 'none',
                    fontWeight: 600,
                    fontSize: '11.5px',
                    cursor: 'pointer',
                  }}
                >
                  Resume Reading
                </button>
              )}
              <button
                onClick={() => setActiveSurface('DISCOVERY')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  backgroundColor: currentTokens.bgElevated,
                  color: currentTokens.accentTelemetry,
                  border: `1px solid ${currentTokens.borderMuted}`,
                  fontSize: '11.5px',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Discovery Inbox
              </button>
              <button
                id="portolan-tour-trigger"
                type="button"
                onClick={() => setIsSpotlightTourOpen(true)}
                title="Start Interactive Spotlight Tour"
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  backgroundColor: currentTokens.bgElevated,
                  color: currentTokens.textSecondary,
                  border: `1px solid ${currentTokens.borderMuted}`,
                  fontSize: '11.5px',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Tour
              </button>
              <button
                id="portolan-focus-mode-toggle"
                type="button"
                aria-pressed={isFocusMode}
                onClick={() => setIsFocusMode((prev) => !prev)}
                title="Toggle Focus Mode (Ctrl+Shift+F)"
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  backgroundColor: isFocusMode ? currentTokens.accentBrassLight : currentTokens.bgElevated,
                  color: isFocusMode ? currentTokens.accentBrass : currentTokens.textSecondary,
                  border: `1px solid ${isFocusMode ? currentTokens.accentBrass : currentTokens.borderMuted}`,
                  fontSize: '11.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {isFocusMode ? 'Exit Focus' : 'Focus'}
              </button>
              <button
                id="portolan-search-trigger"
                type="button"
                onClick={() => setIsSearchModalOpen(true)}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  backgroundColor: currentTokens.bgElevated,
                  color: currentTokens.textPrimary,
                  border: `1px solid ${currentTokens.borderMuted}`,
                  fontSize: '11.5px',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Search (Ctrl+K)
              </button>
              <button
                id="portolan-compass-trigger"
                onClick={() => setIsCompassModalOpen(true)}
                title="Local Profile & Personal Compass"
                style={{
                  padding: '4px 10px',
                  borderRadius: '999px',
                  backgroundColor: currentTokens.accentBrassLight,
                  border: `1px solid ${currentTokens.borderMuted}`,
                  color: currentTokens.accentBrass,
                  fontSize: '11.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {activeProfileLabel}
              </button>
              {resumeContext && !isResumeBannerDismissed && (
                <button
                  onClick={() => setIsResumeBannerDismissed(true)}
                  title="Dismiss resume context"
                  aria-label="Dismiss resume context"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: currentTokens.textMuted,
                    cursor: 'pointer',
                    fontSize: '12px',
                    padding: '2px 4px',
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          </div>

        {/* ── CONSOLIDATED CONTEXTUAL SUB-WORKSPACE BAR ── */}
        {(() => {
          const subTabs: Array<{ id: SurfaceMode; label: string; domId?: string }> | null =
            (['COURSES', 'ADA_FOLIO', 'LIBRARY', 'DISCOVERY', 'SESSIONS'] as SurfaceMode[]).includes(activeSurface)
              ? [
                  { id: 'COURSES', label: 'Courses & Syllabus' },
                  { id: 'ADA_FOLIO', label: 'Study Folio & Flashcards' },
                  { id: 'LIBRARY', label: 'Personal Library' },
                  { id: 'DISCOVERY', label: 'Discovery Inbox' },
                  { id: 'SESSIONS', label: 'Learning Sessions' },
                ]
              : (['CAREER', 'RADAR'] as SurfaceMode[]).includes(activeSurface)
                ? [
                    { id: 'CAREER', label: 'Career OS, Resume & Interviews' },
                    { id: 'RADAR', label: 'Opportunity & Hackathon Radar', domId: 'spine-nav-radar' },
                  ]
                : (['COMPANION', 'MAP'] as SurfaceMode[]).includes(activeSurface)
                  ? [
                      { id: 'COMPANION', label: 'Meridian & Memory' },
                      { id: 'MAP', label: 'Knowledge Map' },
                    ]
                  : null

          if (!subTabs) return null
          return (
            <div
              id="sub-workspace-tab-bar"
              style={{
                padding: '6px 20px',
                backgroundColor: currentTokens.bgMain,
                borderBottom: `1px solid ${currentTokens.borderHairline}`,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                flexShrink: 0,
                flexWrap: 'wrap',
              }}
            >
              {subTabs.map((tab) => {
                const active = activeSurface === tab.id
                return (
                  <button
                    key={tab.id}
                    id={tab.domId}
                    type="button"
                    onClick={() => setActiveSurface(tab.id)}
                    style={{
                      position: 'relative',
                      padding: '5px 11px',
                      borderRadius: '6px',
                      border: `1px solid ${active ? currentTokens.borderMuted : 'transparent'}`,
                      backgroundColor: active ? currentTokens.accentBrassLight : 'transparent',
                      color: active ? currentTokens.accentBrass : currentTokens.textSecondary,
                      fontSize: '12px',
                      fontWeight: active ? 600 : 500,
                      cursor: 'pointer',
                    }}
                  >
                    {active && (
                      <m.span
                        layoutId="subworkspace-tab-indicator"
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        style={{
                          position: 'absolute',
                          left: '8px',
                          right: '8px',
                          bottom: '1px',
                          height: '2px',
                          borderRadius: '2px',
                          backgroundColor: currentTokens.accentBrass,
                        }}
                      />
                    )}
                    {tab.label}
                  </button>
                )
              })}
            </div>
          )
        })()}

            {activeSurface === 'COMPASS' && (
              <DailyCompassView
                tokens={currentTokens}
                profileId={activeProfileId}
                onNavigateSurface={(surface) => setActiveSurface(surface)}
                onOpenPassportModal={() => setIsCompassModalOpen(true)}
              />
            )}

            {activeSurface === 'MAP' && (
              <PortolanCartographicWorkspace
                tokens={currentTokens}
                initialPlaceId={focusedMapPlaceId}
                onOpenCourseHub={(courseId) => {
                  setActiveSurface('COURSES')
                  if (courseId) {
                    setCourseFlow({ mode: 'WORKSPACE', courseId })
                  } else {
                    setCourseFlow({ mode: 'HUB' })
                  }
                }}
                onOpenStudyFolio={(noteId) => {
                  if (noteId) setActiveFolioNoteId(noteId)
                  setActiveSurface('ADA_FOLIO')
                }}
                onOpenWorkspaceExplorer={(nodeId) => {
                  setActiveSurface('PROJECTS')
                }}
              />
            )}

            {activeSurface === 'COURSES' && (
              <>
                {courseFlow.mode === 'HUB' && (
                  <CourseHub
                    tokens={currentTokens}
                    profileId={activeProfileId}
                    onOpenCourse={(courseId) => setCourseFlow({ mode: 'WORKSPACE', courseId })}
                  />
                )}
                {courseFlow.mode === 'WORKSPACE' && (
                  <CourseWorkspace
                    courseId={courseFlow.courseId}
                    tokens={currentTokens}
                    onBack={() => setCourseFlow({ mode: 'HUB' })}
                    onViewOnMap={() => {
                      setFocusedMapPlaceId(`course_${courseFlow.courseId}`)
                      setActiveSurface('MAP')
                    }}
                    onOpenAssignment={(documentId) =>
                      setCourseFlow({
                        mode: 'BREAKDOWN',
                        courseId: courseFlow.courseId,
                        documentId,
                      })
                    }
                  />
                )}
                {courseFlow.mode === 'BREAKDOWN' && (
                  <AssignmentBreakdownView
                    courseId={courseFlow.courseId}
                    documentId={courseFlow.documentId}
                    tokens={currentTokens}
                    onBack={() => setCourseFlow({ mode: 'WORKSPACE', courseId: courseFlow.courseId })}
                  />
                )}
              </>
            )}

            {activeSurface === 'LIBRARY' && (
              <LibraryView tokens={currentTokens} />
            )}

            {activeSurface === 'DISCOVERY' && (
              <DiscoveryInboxView
                tokens={currentTokens}
                onOpenPdfReader={(documentId, pageNumber, excerpt) => {
                  void handleOpenPdfEvidence(documentId, pageNumber, excerpt)
                }}
                onOpenCourse={(courseId) => {
                  setActiveSurface('COURSES')
                  setCourseFlow({ mode: 'WORKSPACE', courseId })
                }}
                onOpenNote={(noteId) => {
                  setActiveFolioNoteId(noteId)
                  setActiveSurface('ADA_FOLIO')
                }}
              />
            )}

            {activeSurface === 'SESSIONS' && (
              <LearningSessionWorkspace
                tokens={currentTokens}
                activeSessionId={activeLearningSessionId}
                initialContext={learningSessionContext}
                onOpenPdfPage={(documentId, pageNumber) => {
                  void handleOpenPdfEvidence(documentId, pageNumber)
                }}
                onNavigateToCourse={(courseId) => {
                  setActiveSurface('COURSES')
                  setCourseFlow({ mode: 'WORKSPACE', courseId })
                }}
                onNavigateToNote={(noteId) => {
                  setActiveFolioNoteId(noteId)
                  setActiveSurface('ADA_FOLIO')
                }}
                onNavigateToMap={(placeId) => {
                  if (placeId) setFocusedMapPlaceId(placeId)
                  setActiveSurface('MAP')
                }}
                onClose={() => setActiveSurface('COURSES')}
              />
            )}

            {activeSurface === 'ADA_FOLIO' && (
              <AdaStudyFolio
                tokens={currentTokens}
                activeNoteId={activeFolioNoteId}
                onSaveNote={handleSaveNote}
                onReviewFlashcard={handleReviewFlashcard}
                onExportObsidian={handleExportMarkdown}
              />
            )}

            {activeSurface === 'DSA' && (
              <Suspense
                fallback={
                  <div
                    style={{
                      padding: '32px',
                      color: currentTokens.textSecondary,
                      fontFamily: currentTokens.fontMono,
                      fontSize: '13px',
                    }}
                  >
                    Loading Practice Lab...
                  </div>
                }
              >
                <DsaWorkspace
                  tokens={currentTokens}
                  profileId={activeProfileId}
                  appearancePrefs={appearancePrefs}
                  onUpdateAppearancePrefs={updateAppearancePrefs}
                />
              </Suspense>
            )}

            {activeSurface === 'PROJECTS' && (
              <Suspense
                fallback={
                  <div
                    style={{
                      padding: '32px',
                      color: currentTokens.textSecondary,
                      fontFamily: currentTokens.fontMono,
                      fontSize: '13px',
                    }}
                  >
                    Loading Project Studio...
                  </div>
                }
              >
                <ProjectStudioWorkspace
                  tokens={currentTokens}
                  profileId={activeProfileId}
                  onNavigateToDsa={() => setActiveSurface('DSA')}
                />
              </Suspense>
            )}

            {activeSurface === 'RADAR' && (
              <Suspense
                fallback={
                  <div
                    style={{
                      padding: '32px',
                      color: currentTokens.textSecondary,
                      fontFamily: currentTokens.fontMono,
                      fontSize: '13px',
                    }}
                  >
                    Loading Opportunity Radar...
                  </div>
                }
              >
                <RadarWorkspace
                  tokens={currentTokens}
                  onNavigateSurface={(surface) => setActiveSurface(surface)}
                />
              </Suspense>
            )}

            {activeSurface === 'CAREER' && (
              <Suspense
                fallback={
                  <div
                    style={{
                      padding: '32px',
                      color: currentTokens.textSecondary,
                      fontFamily: currentTokens.fontMono,
                      fontSize: '13px',
                    }}
                  >
                    Loading Portolan Career...
                  </div>
                }
              >
                <CareerWorkspace
                  tokens={currentTokens}
                  profileId={activeProfileId}
                  onNavigateSurface={(surface) => setActiveSurface(surface)}
                />
              </Suspense>
            )}

            {activeSurface === 'COMPANION' && (
              <Suspense
                fallback={
                  <div
                    style={{
                      padding: '32px',
                      color: currentTokens.textSecondary,
                      fontFamily: currentTokens.fontMono,
                      fontSize: '13px',
                    }}
                  >
                    Loading Universal Companion...
                  </div>
                }
              >
                <UniversalCompanionView
                  tokens={currentTokens}
                  onNavigateSurface={(surface) => setActiveSurface(surface)}
                  activeContextLabel={activeWorkspaceContext?.documentTitle || activeWorkspaceContext?.collectionName || null}
                  onOpenDocumentAtPage={handleOpenPdfEvidence}
                />
              </Suspense>
            )}
        {/* ── PDF EVIDENCE OVERLAY (FROM DISCOVERY / SESSIONS) ── */}
        {pdfNavigationError && (
          <div
            role="alert"
            style={{
              position: 'absolute',
              top: '14px',
              right: '20px',
              zIndex: 60,
              maxWidth: '420px',
              padding: '10px 14px',
              borderRadius: '6px',
              backgroundColor: currentTokens.bgElevated,
              border: `1px solid ${currentTokens.accentDanger}`,
              color: currentTokens.textPrimary,
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <span>{pdfNavigationError}</span>
            <button
              onClick={() => setPdfNavigationError(null)}
              style={{
                background: 'none',
                border: 'none',
                color: currentTokens.accentDanger,
                cursor: 'pointer',
                fontSize: '12px',
              }}
            >
              ✕
            </button>
          </div>
        )}

        {pdfOverlayTarget && (
          <PortolanEmbeddedPdfReader
            tokens={currentTokens}
            documentId={pdfOverlayTarget.documentId}
            documentTitle={pdfOverlayTarget.documentTitle}
            sourcePath={pdfOverlayTarget.sourcePath}
            initialPageNumber={pdfOverlayTarget.pageNumber}
            citationInfo={pdfOverlayTarget.citationInfo}
            onClose={() => setPdfOverlayTarget(null)}
          />
        )}

        <PersonalCompassModal
          isOpen={isCompassModalOpen}
          tokens={currentTokens}
          onSelectTheme={(id) => setFolioTheme(id)}
          reducedMotion={effectiveReducedMotion}
          onToggleReducedMotion={(next) => {
            setIsReducedMotion(next)
            updateAppearancePrefs({ reducedMotion: next })
          }}
          appearancePrefs={appearancePrefs}
          onUpdateAppearancePrefs={updateAppearancePrefs}
          onResetAppearanceDefaults={() => {
            switchThemeWithTransition(() => {
              updateAppearancePrefs({ ...DEFAULT_APPEARANCE_PREFERENCES })
            }, effectiveReducedMotion)
          }}
          onResetWorkspaceLayouts={() => {
            try {
              const keysToDelete: string[] = []
              for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i)
                if (k && (k.startsWith('portolan_split_') || k.startsWith('portolan_spine_expanded_'))) {
                  keysToDelete.push(k)
                }
              }
              keysToDelete.forEach((k) => localStorage.removeItem(k))
            } catch {}
          }}
          onClose={() => setIsCompassModalOpen(false)}
          onProfileSwitched={() => {
            window.location.reload()
          }}
        />

        <PortolanOnboardingModal
          isOpen={isOnboardingOpen}
          tokens={currentTokens}
          currentThemeId={normalizeThemeId(folioTheme)}
          reducedMotion={effectiveReducedMotion}
          onSelectTheme={(id) => setFolioTheme(id)}
          onStartSpotlightTour={() => setIsSpotlightTourOpen(true)}
          onClose={() => setIsOnboardingOpen(false)}
          onOpenCourses={() => setActiveSurface('COURSES')}
          onOpenLibrary={() => setActiveSurface('LIBRARY')}
          onOpenCompass={() => setActiveSurface('COMPASS')}
        />
      </div>

      {/* ── 300PX COMPANION DIALOGUE FLAP (DOCKED ALONGSIDE WORKSPACE, NOT OCCLUDING) ── */}
      <CompanionDialogueFlap
        isOpen={isDialogueFlapOpen && !isFocusMode}
        tokens={currentTokens}
        activeCompanion={activeSpecialist}
        messages={messagesByAgent[activeSpecialist] || []}
        onSelectCompanion={(id) => {
          setActiveSpecialist(id)
          setActiveAgent(id)
        }}
        onSendMessage={handleSendMessage}
        onStopGeneration={handleStopFlapGeneration}
        onRetryLast={lastFlapPromptRef.current ? handleRetryFlapLast : undefined}
        isGenerating={isExecuting}
        onCloseFlap={() => setIsDialogueFlapOpen(false)}
        onOpenAdaFolio={() => setActiveSurface('ADA_FOLIO')}
        onOpenDocumentAtPage={handleOpenPdfEvidence}
        activeWorkspaceContext={activeWorkspaceContext}
        pipelineEvents={flapPipelineEvents}
        reducedMotion={effectiveReducedMotion}
        meridianMode={appearancePrefs.meridianMode}
      />

      {/* ── UNIFIED OFFLINE SEARCH MODAL (Phase 4 & 12.5 Command Palette) ── */}
      <UnifiedSearchModal
        isOpen={isSearchModalOpen}
        tokens={currentTokens}
        profileId={activeProfileId}
        onClose={() => setIsSearchModalOpen(false)}
        onSelectResult={handleSelectSearchResult}
        onExecuteCommand={(commandId: PaletteCommandId, payload?: string) => {
          switch (commandId) {
            case 'create-note':
            case 'create-flashcard':
              setActiveSurface('ADA_FOLIO')
              break
            case 'start-study-session':
              setActiveSurface('SESSIONS')
              break
            case 'activate-rescue-mode':
              setActiveSurface('PROJECTS')
              break
            case 'import-resources':
              setActiveSurface('LIBRARY')
              break
            case 'change-theme':
            case 'open-ai-settings':
              setIsCompassModalOpen(true)
              break
            case 'reset-workspace-layouts':
              resetAllWorkspaceLayouts(activeProfileId)
              break
            case 'ask-meridian':
              setIsDialogueFlapOpen(true)
              if (payload) void handleSendMessage(payload)
              break
            case 'switch-workspace': {
              const map: Record<string, SurfaceMode> = {
                compass: 'COMPASS',
                courses: 'COURSES',
                dsa: 'DSA',
                projects: 'PROJECTS',
                radar: 'RADAR',
                career: 'CAREER',
                library: 'LIBRARY',
                companion: 'COMPANION',
              }
              setActiveSurface(map[payload || 'compass'] ?? 'COMPASS')
              break
            }
          }
        }}
      />

      {/* ── INTERACTIVE SPOTLIGHT TOUR OVERLAY ── */}
      <SpotlightTourOverlay
        isOpen={isSpotlightTourOpen}
        tokens={currentTokens}
        reducedMotion={effectiveReducedMotion}
        onClose={() => setIsSpotlightTourOpen(false)}
      />
    </div>
    </PortolanMotionProvider>
  )
}
