import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import type {
  AssistanceLevel,
  DsaAttemptRecord,
  DsaDifficulty,
  DsaExecutionResult,
  DsaProblem,
  DsaTopic,
  ExternalPlatformId,
  ExternalProblemLink,
} from '@portolan/domain'
import type { AppearancePreferences, FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { AlgorithmVisualizer, pickVisualizerForTopic } from './AlgorithmVisualizer.js'
import { PrimmParsonsPanel } from './PrimmParsonsPanel.js'
import { PortolanCheckbox, ResizableSplitPane } from '../ui/index.js'
import {
  cancelMeridianActivity,
  completeMeridianActivity,
  failMeridianActivity,
  startMeridianActivity,
} from '../studio/meridianActivityStore.js'

function renderInlineCode(text: string, tokens: FolioThemeTokens): React.ReactNode {
  const parts = text.split(/(`[^`]+`)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          style={{
            fontFamily: tokens.fontMono,
            fontSize: '0.9em',
            padding: '1px 5px',
            borderRadius: '4px',
            backgroundColor: tokens.codeBg,
            border: `1px solid ${tokens.codeBorder}`,
            color: tokens.accentBrass,
          }}
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>
  })
}

const DsaCodeEditor = lazy(() => import('./DsaCodeEditor.js'))

interface DsaWorkspaceProps {
  tokens: FolioThemeTokens
  profileId?: string | null
  appearancePrefs?: AppearancePreferences
  onUpdateAppearancePrefs?: (patch: Partial<AppearancePreferences>) => void
}

interface CoachingResponse {
  complexity: {
    heuristicCategory: string
    astObservations: string[]
    empiricalGrowthRatio: number | null
    disclaimer: string
  }
  mistakes: string[]
  mentorFeedback: string
  optimizationRecommended: boolean
}

interface ReviewItem {
  problemId: string
  title: string
  due: string
  reps: number
  lapses: number
}

interface MistakeObs {
  category: string
  count: number
  lastProblemId: string
}

type WorkspaceTab = 'PRACTICE' | 'VISUALIZE' | 'REVIEWS' | 'EXTERNAL'

export const DsaWorkspace: React.FC<DsaWorkspaceProps> = ({
  tokens,
  profileId,
  appearancePrefs,
  onUpdateAppearancePrefs,
}) => {
  const [topics, setTopics] = useState<DsaTopic[]>([])
  const [problems, setProblems] = useState<DsaProblem[]>([])
  const [runtimeAvailable, setRuntimeAvailable] = useState<boolean>(true)
  const [selectedTopicId, setSelectedTopicId] = useState<string>('ALL')
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | DsaDifficulty | 'APPLIED'>('ALL')
  const [selectedProblemId, setSelectedProblemId] = useState<string>('')

  const [code, setCode] = useState<string>('')
  const [editorTheme, setEditorTheme] = useState<'match' | 'dark' | 'light'>(
    appearancePrefs?.editorTheme ?? 'match'
  )
  const [editorFontSize, setEditorFontSize] = useState<number>(
    appearancePrefs?.editorFontSize ?? 13.5
  )

  useEffect(() => {
    if (appearancePrefs?.editorTheme) {
      setEditorTheme(appearancePrefs.editorTheme)
    }
    if (typeof appearancePrefs?.editorFontSize === 'number') {
      setEditorFontSize(appearancePrefs.editorFontSize)
    }
  }, [appearancePrefs?.editorTheme, appearancePrefs?.editorFontSize])
  const [revealedHints, setRevealedHints] = useState<number>(0)
  const [showReference, setShowReference] = useState<boolean>(false)
  const [assistanceLevel, setAssistanceLevel] = useState<AssistanceLevel>(0)

  const [running, setRunning] = useState<boolean>(false)
  const [execution, setExecution] = useState<DsaExecutionResult | null>(null)
  const [coaching, setCoaching] = useState<CoachingResponse | null>(null)
  const [lastSubmitInfo, setLastSubmitInfo] = useState<string>('')
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('PRACTICE')

  const [attempts, setAttempts] = useState<DsaAttemptRecord[]>([])
  const [mistakes, setMistakes] = useState<MistakeObs[]>([])
  const [dueReviews, setDueReviews] = useState<Array<{ problemId: string; title: string; dueAt: string }>>([])
  const [allReviews, setAllReviews] = useState<ReviewItem[]>([])
  const [externalLinks, setExternalLinks] = useState<ExternalProblemLink[]>([])

  const [extPlatform, setExtPlatform] = useState<ExternalPlatformId>('leetcode')
  const [extTitle, setExtTitle] = useState('')
  const [extUrl, setExtUrl] = useState('')
  const [extStatus, setExtStatus] = useState<'TODO' | 'SOLVED_SELF_REPORTED' | 'NEEDS_REVIEW'>('TODO')
  const [extError, setExtError] = useState('')
  const [cfHandle, setCfHandle] = useState('')
  const [cfResults, setCfResults] = useState<Array<{ id: number; name: string; verdict?: string; url: string }>>([])
  const [trustedLocalCodeOptIn, setTrustedLocalCodeOptIn] = useState(false)
  const [editorLanguage, setEditorLanguage] = useState<'python' | 'javascript' | 'cpp'>('python')
  const [draftSaveState, setDraftSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const activeRunTokenRef = useRef<number>(0)
  const activeActivityIdRef = useRef<string | null>(null)
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const api = (window as any).portolanDesktop

  const refreshSidebarData = async (probId?: string) => {
    if (!api?.dsaListAttempts) return
    try {
      const [atts, mst, revs, exts] = await Promise.all([
        api.dsaListAttempts(probId),
        api.dsaListMistakes(),
        api.dsaListReviews(),
        api.dsaListExternal(),
      ])
      setAttempts(atts || [])
      setMistakes(mst || [])
      setDueReviews(revs?.due || [])
      setAllReviews(revs?.all || [])
      setExternalLinks(exts || [])
    } catch {}
  }

  useEffect(() => {
    if (!api?.dsaGetCurriculum) return
    void api.dsaGetCurriculum().then((res: any) => {
      const loadedTopics: DsaTopic[] = res?.topics || []
      const loadedProblems: DsaProblem[] = res?.problems || []
      setTopics(loadedTopics)
      setProblems(loadedProblems)
      setRuntimeAvailable(Boolean(res?.runtimeAvailable))
      if (loadedProblems.length > 0 && !selectedProblemId) {
        setSelectedProblemId(loadedProblems[0].id)
      }
      void refreshSidebarData(loadedProblems[0]?.id)
    })
  }, [])

  const filteredProblems = useMemo(() => {
    return problems.filter((p) => {
      if (selectedTopicId !== 'ALL' && p.topicId !== selectedTopicId) return false
      if (difficultyFilter === 'APPLIED') return Boolean(p.isAppliedTransfer)
      if (difficultyFilter !== 'ALL' && p.difficulty !== difficultyFilter) return false
      return true
    })
  }, [problems, selectedTopicId, difficultyFilter])

  const selectedProblem = useMemo(
    () => problems.find((p) => p.id === selectedProblemId) ?? filteredProblems[0] ?? null,
    [problems, selectedProblemId, filteredProblems]
  )

  useEffect(() => {
    if (!selectedProblem) return
    setRevealedHints(0)
    setShowReference(false)
    setAssistanceLevel(0)
    setExecution(null)
    setCoaching(null)
    setLastSubmitInfo('')
    if (api?.dsaGetDraft) {
      void api.dsaGetDraft(selectedProblem.id).then((res: { code: string | null }) => {
        setCode(res?.code ?? selectedProblem.starterCodePython)
      })
      if (api?.dsaGetDisclosure) {
        void api.dsaGetDisclosure(selectedProblem.id).then((disc: { maxAssistanceLevel?: number; hintsRevealed?: number; solutionRevealed?: boolean } | null) => {
          if (disc) {
            setRevealedHints(disc.hintsRevealed ?? 0)
            setShowReference(Boolean(disc.solutionRevealed))
            setAssistanceLevel((disc.maxAssistanceLevel ?? 0) as AssistanceLevel)
          }
        })
      }
      void refreshSidebarData(selectedProblem.id)
    } else {
      setCode(selectedProblem.starterCodePython)
    }
  }, [selectedProblem?.id])

  const persistDraft = async (problemId: string, nextCode: string) => {
    try {
      localStorage.setItem(`portolan_dsa_draft_${profileId ?? 'default'}_${problemId}_${editorLanguage}`, nextCode)
    } catch {}
    if (api?.dsaSaveDraft && editorLanguage === 'python') {
      try {
        await api.dsaSaveDraft(problemId, nextCode)
      } catch {}
    }
    setDraftSaveState('saved')
  }

  const handleSaveDraft = async (nextCode: string, immediate = false) => {
    setCode(nextCode)
    if (!selectedProblem) return
    setDraftSaveState('saving')
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current)
      autosaveTimerRef.current = null
    }
    if (immediate) {
      await persistDraft(selectedProblem.id, nextCode)
      return
    }
    const targetProblemId = selectedProblem.id
    autosaveTimerRef.current = setTimeout(() => {
      void persistDraft(targetProblemId, nextCode)
    }, 450)
  }

  const handleCancelRun = () => {
    activeRunTokenRef.current += 1
    if (activeActivityIdRef.current) {
      const id = activeActivityIdRef.current
      activeActivityIdRef.current = null
      cancelMeridianActivity(id)
    }
    setRunning(false)
    setLastSubmitInfo('Test run cancelled by user.')
  }

  const handleRun = async () => {
    if (!selectedProblem || !api?.dsaRunCode || running || editorLanguage !== 'python') return
    const runToken = ++activeRunTokenRef.current
    setRunning(true)
    setLastSubmitInfo('')
    const actId = startMeridianActivity({
      kind: 'Test execution',
      label: `Running tests: ${selectedProblem.title}`,
      progressPct: null,
      onCancel: () => {
        if (activeRunTokenRef.current === runToken) {
          activeRunTokenRef.current += 1
          activeActivityIdRef.current = null
          setRunning(false)
          setLastSubmitInfo('Test run cancelled by user.')
        }
      },
    })
    activeActivityIdRef.current = actId
    try {
      const res = await api.dsaRunCode(selectedProblem.id, code, 3000, trustedLocalCodeOptIn)
      if (activeRunTokenRef.current !== runToken) return
      activeActivityIdRef.current = null
      setExecution(res.execution)
      setCoaching(res.coaching)
      completeMeridianActivity(actId, `${res.execution.passedCount}/${res.execution.totalCount} tests passed`)
    } catch (err) {
      if (activeRunTokenRef.current !== runToken) return
      activeActivityIdRef.current = null
      failMeridianActivity(actId, 'Test execution failed')
      setLastSubmitInfo(`Run failed: ${String(err)}`)
    } finally {
      if (activeRunTokenRef.current === runToken) {
        setRunning(false)
      }
    }
  }

  const handleSubmit = async () => {
    if (!selectedProblem || !api?.dsaSubmitAttempt || running || editorLanguage !== 'python') return
    const runToken = ++activeRunTokenRef.current
    setRunning(true)
    const actId = startMeridianActivity({
      kind: 'Test execution',
      label: `Submitting solution: ${selectedProblem.title}`,
      progressPct: null,
      onCancel: () => {
        if (activeRunTokenRef.current === runToken) {
          activeRunTokenRef.current += 1
          activeActivityIdRef.current = null
          setRunning(false)
          setLastSubmitInfo('Submission cancelled by user.')
        }
      },
    })
    activeActivityIdRef.current = actId
    try {
      const res = await api.dsaSubmitAttempt({
        problemId: selectedProblem.id,
        code,
        assistanceLevel,
        trustedLocalCodeOptIn,
      })
      if (activeRunTokenRef.current !== runToken) return
      activeActivityIdRef.current = null
      setExecution(res.execution)
      setCoaching(res.coaching)
      setLastSubmitInfo(
        `Saved attempt -> Learning Evidence: ${res.evidenceLevel}${
          res.fsrsReview ? ` | Next FSRS review: ${res.fsrsReview.due.slice(0, 10)}` : ''
        }`
      )
      completeMeridianActivity(actId, `Submitted: ${res.evidenceLevel}`)
      await refreshSidebarData(selectedProblem.id)
    } catch (err) {
      if (activeRunTokenRef.current !== runToken) return
      activeActivityIdRef.current = null
      failMeridianActivity(actId, 'Submission failed')
      setLastSubmitInfo(`Submit failed: ${String(err)}`)
    } finally {
      if (activeRunTokenRef.current === runToken) {
        setRunning(false)
      }
    }
  }

  const handleRevealHint = () => {
    if (!selectedProblem) return
    const nextCount = Math.min(selectedProblem.progressiveHints.length, revealedHints + 1)
    const nextLevel = Math.max(assistanceLevel, nextCount > 1 ? 2 : 1) as AssistanceLevel
    setRevealedHints(nextCount)
    setAssistanceLevel(nextLevel)
    if (api?.dsaRecordDisclosure) {
      void api.dsaRecordDisclosure({
        problemId: selectedProblem.id,
        assistanceLevel: nextLevel,
        hintsRevealed: nextCount,
      })
    }
  }

  const handleRevealSolution = () => {
    if (!selectedProblem) return
    setShowReference(true)
    setAssistanceLevel(3)
    if (api?.dsaRecordDisclosure) {
      void api.dsaRecordDisclosure({
        problemId: selectedProblem.id,
        assistanceLevel: 3,
        solutionRevealed: true,
      })
    }
  }

  const handlePrimmParsonsComplete = (kind: 'primm' | 'parsons', passed: boolean) => {
    if (!selectedProblem || !api?.recordEvidenceAttempt) return
    const evidenceLevel = !passed ? 'EXPOSED' : kind === 'primm' ? 'RECOGNIZED' : 'RECALLED'
    void api.recordEvidenceAttempt({
      skillId: `dsa_${selectedProblem.topicId}`,
      skillName: `DSA: ${selectedProblem.topicId.replace(/-/g, ' ')}`,
      domain: 'dsa',
      evidenceLevel,
      assistanceLevel: kind === 'parsons' ? 1 : 0,
      outcome: passed ? 'PASS' : 'FAIL',
      sourceKind: 'DSA',
      artifactRef: `${selectedProblem.id}:${kind}`,
      assessmentContext: `DSA ${kind.toUpperCase()} activity on ${selectedProblem.title}`,
      verifiedAt: new Date().toISOString(),
    })
  }

  const handleSaveExternal = async (e: React.FormEvent) => {
    e.preventDefault()
    setExtError('')
    if (!api?.dsaSaveExternal) return
    try {
      await api.dsaSaveExternal({
        platform: extPlatform,
        title: extTitle,
        url: extUrl,
        topicId: selectedTopicId === 'ALL' ? 'arrays-strings' : selectedTopicId,
        selfReportedStatus: extStatus,
      })
      setExtTitle('')
      setExtUrl('')
      await refreshSidebarData(selectedProblem?.id)
    } catch (err) {
      setExtError(String(err))
    }
  }

  const handleFetchCodeforces = async () => {
    if (!cfHandle.trim() || !api?.dsaFetchCodeforces) return
    setExtError('')
    try {
      const subs = await api.dsaFetchCodeforces(cfHandle.trim())
      setCfResults(subs || [])
    } catch (err) {
      setExtError(String(err))
    }
  }

  const selectStyle: React.CSSProperties = {
    width: '100%',
    borderRadius: '6px',
    border: `1px solid ${tokens.borderHairline}`,
    padding: '6px 8px',
    fontSize: '12px',
    backgroundColor: tokens.bgMain,
    color: tokens.textPrimary,
  }

  const btnStyle: React.CSSProperties = {
    padding: '5px 10px',
    borderRadius: '6px',
    border: `1px solid ${tokens.borderHairline}`,
    backgroundColor: tokens.bgElevated,
    color: tokens.textPrimary,
    cursor: 'pointer',
    fontSize: '12px',
  }

  const cardStyle: React.CSSProperties = {
    borderRadius: '8px',
    border: `1px solid ${tokens.borderHairline}`,
    backgroundColor: tokens.bgSurface,
    padding: '12px',
  }

  return (
    <div
      data-testid="dsa-workspace"
      style={{
        height: '100%',
        width: '100%',
        display: 'flex',
        flexDirection: 'row',
        overflow: 'hidden',
        fontSize: '12px',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
      }}
    >
      {/* Left Roadmap & Problem Selector */}
      <aside
        aria-label="DSA Curriculum Roadmap"
        style={{
          width: '280px',
          flexShrink: 0,
          borderRight: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgSurface,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div style={{ padding: '12px', borderBottom: `1px solid ${tokens.borderHairline}`, display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
            <h2 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>DSA & Coding Lab</h2>
            <span
              style={{
                fontSize: '10px',
                padding: '2px 6px',
                borderRadius: '4px',
                border: `1px solid ${runtimeAvailable ? tokens.accentSuccess : tokens.accentWarning}`,
                color: runtimeAvailable ? tokens.accentSuccess : tokens.accentWarning,
              }}
            >
              {runtimeAvailable ? 'Python Ready' : 'Unavailable'}
            </span>
          </div>

          <select
            aria-label="Filter by ability level"
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value as any)}
            style={selectStyle}
          >
            <option value="ALL">All Levels ({problems.length} problems)</option>
            <option value="BEGINNER">Beginner</option>
            <option value="INTERMEDIATE">Intermediate</option>
            <option value="ADVANCED">Advanced</option>
            <option value="APPLIED">Applied Engineering Transfer</option>
          </select>

          <select
            aria-label="Filter by curriculum topic"
            value={selectedTopicId}
            onChange={(e) => setSelectedTopicId(e.target.value)}
            style={selectStyle}
          >
            <option value="ALL">All 19 Curriculum Topics</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.order}. {t.title}
              </option>
            ))}
          </select>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {filteredProblems.map((p) => {
            const active = selectedProblem?.id === p.id
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedProblemId(p.id)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  borderRadius: '6px',
                  padding: '8px 10px',
                  border: `1px solid ${active ? tokens.accentBrass : 'transparent'}`,
                  backgroundColor: active ? tokens.accentBrassLight : 'transparent',
                  color: tokens.textPrimary,
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginTop: '3px', color: tokens.textSecondary }}>
                  <span>{p.difficulty}</span>
                  {p.isAppliedTransfer && <span style={{ color: tokens.accentTelemetry }}>Applied</span>}
                </div>
              </button>
            )
          })}
        </div>
      </aside>

      {/* Main Workspace */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
        <header
          style={{
            padding: '10px 16px',
            borderBottom: `1px solid ${tokens.borderHairline}`,
            backgroundColor: tokens.bgSurface,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} role="tablist" aria-label="DSA Workspace Views">
            {(
              [
                ['PRACTICE', 'Problem & Editor'],
                ['VISUALIZE', 'PRIMM & Visualizer'],
                ['REVIEWS', `FSRS Queue (${dueReviews.length})`],
                ['EXTERNAL', `External (${externalLinks.length})`],
              ] as Array<[WorkspaceTab, string]>
            ).map(([tab, label]) => (
              <button
                key={tab}
                role="tab"
                aria-selected={activeTab === tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                style={{
                  padding: '5px 10px',
                  borderRadius: '6px',
                  border: `1px solid ${activeTab === tab ? tokens.accentBrass : tokens.borderHairline}`,
                  backgroundColor: activeTab === tab ? tokens.accentBrassLight : tokens.bgElevated,
                  color: activeTab === tab ? tokens.accentBrass : tokens.textSecondary,
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 500,
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        {activeTab === 'PRACTICE' && selectedProblem && (
          <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <ResizableSplitPane
              layoutId="dsa-main-split"
              profileId={profileId}
              direction="horizontal"
              defaultRatio={0.46}
              minPrimaryPx={240}
              minSecondaryPx={320}
              primaryLabel="Problem Statement"
              secondaryLabel="Editor & Tests"
              primary={
                <section style={{ padding: '16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', height: '100%', boxSizing: 'border-box' }}>
                  <div>
                    <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', color: tokens.accentBrass }}>
                      {selectedProblem.topicId.replace(/-/g, ' ')} · {selectedProblem.difficulty}
                    </div>
                    <h1 style={{ fontSize: '18px', fontWeight: 600, margin: '4px 0' }}>{selectedProblem.title}</h1>
                    <p style={{ margin: 0, color: tokens.textSecondary }}>
                      <strong>Objective:</strong> {renderInlineCode(selectedProblem.learningObjective, tokens)}
                    </p>
                  </div>

                  <p style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                    {renderInlineCode(selectedProblem.statement, tokens)}
                  </p>

                  <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ fontWeight: 600 }}>Contract & Constraints</div>
                    <div>Input: {renderInlineCode(selectedProblem.inputContract, tokens)}</div>
                    <div>Output: {renderInlineCode(selectedProblem.outputContract, tokens)}</div>
                    <ul style={{ margin: '4px 0 0 16px', padding: 0, color: tokens.textSecondary }}>
                      {selectedProblem.constraints.map((c, idx) => (
                        <li key={idx}>{renderInlineCode(c, tokens)}</li>
                      ))}
                    </ul>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontWeight: 600 }}>Examples</div>
                    {selectedProblem.examples.map((ex, idx) => (
                      <pre
                        key={idx}
                        style={{
                          margin: 0,
                          padding: '8px 10px',
                          borderRadius: '6px',
                          fontFamily: tokens.fontMono,
                          fontSize: '11px',
                          overflowX: 'auto',
                          backgroundColor: tokens.codeBg,
                          border: `1px solid ${tokens.codeBorder}`,
                        }}
                      >
                        Input: {ex.input}
                        {'\n'}Output: {ex.output}
                        {ex.explanation ? `\nWhy: ${ex.explanation}` : ''}
                      </pre>
                    ))}
                  </div>

                  <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontWeight: 600 }}>Adaptive Hints (Level {assistanceLevel}/3)</span>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={handleRevealHint}
                          disabled={revealedHints >= selectedProblem.progressiveHints.length}
                          style={{ ...btnStyle, opacity: revealedHints >= selectedProblem.progressiveHints.length ? 0.45 : 1 }}
                        >
                          Hint ({revealedHints}/{selectedProblem.progressiveHints.length})
                        </button>
                        <button type="button" onClick={handleRevealSolution} style={btnStyle}>
                          Show Reference
                        </button>
                      </div>
                    </div>
                    {selectedProblem.progressiveHints.slice(0, revealedHints).map((h, i) => (
                      <div key={i} style={{ padding: '8px', borderRadius: '6px', fontSize: '11px', backgroundColor: tokens.accentTelemetryBg }}>
                        <strong>Hint {i + 1}:</strong> {renderInlineCode(h, tokens)}
                      </div>
                    ))}
                    {showReference && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ fontSize: '11px', color: tokens.accentWarning }}>
                          Viewing reference solution caps this attempt at Guided level in Learning Evidence.
                        </div>
                        <pre style={{ margin: 0, padding: '8px', borderRadius: '6px', fontFamily: tokens.fontMono, fontSize: '11px', overflowX: 'auto', backgroundColor: tokens.codeBg, border: `1px solid ${tokens.codeBorder}` }}>
                          {selectedProblem.referenceSolutionPython}
                        </pre>
                        <p style={{ margin: 0, fontSize: '11px', color: tokens.textSecondary }}>
                          Optimal: {selectedProblem.complexityDiscussion.optimalTime} time, {selectedProblem.complexityDiscussion.optimalSpace} space — {selectedProblem.complexityDiscussion.notes}
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              }
              secondary={
                <section style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%', boxSizing: 'border-box', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', flexShrink: 0 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <span style={{ fontWeight: 600 }}>Native Python 3 (Trusted Local Code — Best-Effort Isolation)</span>
                      <PortolanCheckbox
                        size="sm"
                        accent="brass"
                        checked={trustedLocalCodeOptIn}
                        onChange={setTrustedLocalCodeOptIn}
                        label={
                          <span style={{ fontSize: '11px', color: tokens.textSecondary }}>
                            Enable Trusted Local Code execution (audit hooks are best-effort, not an OS sandbox)
                          </span>
                        }
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <select
                        aria-label="Editor language"
                        value={editorLanguage}
                        onChange={(e) => setEditorLanguage(e.target.value as 'python' | 'javascript' | 'cpp')}
                        style={{ ...btnStyle, padding: '3px 6px' }}
                      >
                        <option value="python">Python 3 (Executable)</option>
                        <option value="javascript">JavaScript (Syntax Only)</option>
                        <option value="cpp">C++ (Syntax Only)</option>
                      </select>
                      <span
                        data-testid="dsa-execution-mode-indicator"
                        style={{
                          fontSize: '10.5px',
                          fontFamily: tokens.fontMono,
                          padding: '2px 7px',
                          borderRadius: '999px',
                          border: `1px solid ${editorLanguage === 'python' ? tokens.accentTelemetry : tokens.borderMuted}`,
                          color: editorLanguage === 'python' ? tokens.accentTelemetry : tokens.textMuted,
                          backgroundColor: editorLanguage === 'python' ? tokens.accentTelemetryBg : 'transparent',
                        }}
                      >
                        {editorLanguage === 'python'
                          ? 'Trusted Local Code · Python 3'
                          : 'Syntax-Highlighting Only · No Execution'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSaveDraft(selectedProblem.starterCodePython, true)}
                        style={btnStyle}
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        disabled={running || editorLanguage !== 'python'}
                        onClick={() => void handleRun()}
                        title={editorLanguage === 'python' ? 'Run Python tests (Ctrl+Enter)' : 'Execution requires Python 3'}
                        style={{
                          ...btnStyle,
                          borderColor: tokens.accentTelemetry,
                          color: tokens.accentTelemetry,
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          opacity: editorLanguage !== 'python' ? 0.5 : 1,
                        }}
                      >
                        {running ? 'Running...' : 'Run Tests'}
                      </button>
                      {running && (
                        <button
                          type="button"
                          onClick={handleCancelRun}
                          style={{ ...btnStyle, borderColor: tokens.accentDanger, color: tokens.accentDanger, fontWeight: 600 }}
                        >
                          Cancel Run
                        </button>
                      )}
                      <select
                        aria-label="Editor theme"
                        value={editorTheme}
                        onChange={(e) => {
                          const next = e.target.value as 'match' | 'dark' | 'light'
                          setEditorTheme(next)
                          onUpdateAppearancePrefs?.({ editorTheme: next })
                        }}
                        style={{ ...btnStyle, padding: '3px 6px' }}
                      >
                        <option value="match">Theme: Match App</option>
                        <option value="dark">Theme: Dark</option>
                        <option value="light">Theme: Light</option>
                      </select>
                      <select
                        aria-label="Editor font size"
                        value={editorFontSize}
                        onChange={(e) => {
                          const next = Number(e.target.value)
                          setEditorFontSize(next)
                          onUpdateAppearancePrefs?.({ editorFontSize: next })
                        }}
                        style={{ ...btnStyle, padding: '3px 6px' }}
                      >
                        <option value={12}>12px</option>
                        <option value={13.5}>13.5px</option>
                        <option value={15}>15px</option>
                        <option value={17}>17px</option>
                        {![12, 13.5, 15, 17].includes(editorFontSize) && (
                          <option value={editorFontSize}>{editorFontSize}px</option>
                        )}
                      </select>
                      <button
                        type="button"
                        disabled={running || editorLanguage !== 'python'}
                        onClick={() => void handleSubmit()}
                        title={editorLanguage === 'python' ? 'Submit & record evidence (Ctrl+Shift+Enter)' : 'Execution requires Python 3'}
                        style={{
                          ...btnStyle,
                          borderColor: tokens.accentSuccess,
                          color: tokens.accentSuccess,
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          opacity: editorLanguage !== 'python' ? 0.5 : 1,
                        }}
                      >
                        Submit & Record Evidence
                      </button>
                      <span style={{ fontSize: '10.5px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                        {draftSaveState === 'saving'
                          ? 'Saving draft...'
                          : draftSaveState === 'saved'
                          ? 'Draft autosaved'
                          : 'Ctrl+Enter Run · Ctrl+F Find'}
                      </span>
                    </div>
                  </div>

                  <div style={{ flex: 1, minHeight: 0 }}>
                    <ResizableSplitPane
                      layoutId="dsa-editor-split"
                      profileId={profileId}
                      direction="vertical"
                      defaultRatio={0.62}
                      minPrimaryPx={160}
                      minSecondaryPx={100}
                      primaryLabel="Code Editor"
                      secondaryLabel="Test Output"
                      primary={
                        <div
                          onKeyDown={(e) => {
                            if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'Enter') {
                              e.preventDefault()
                              void handleSubmit()
                            } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                              e.preventDefault()
                              void handleRun()
                            }
                          }}
                          style={{ width: '100%', height: '100%', minHeight: 0 }}
                        >
                          <Suspense
                            fallback={
                              <div style={{ padding: '16px', fontFamily: tokens.fontMono, fontSize: '12px', color: tokens.textMuted }}>
                                Loading code editor...
                              </div>
                            }
                          >
                            <DsaCodeEditor
                              value={code}
                              onChange={(next) => void handleSaveDraft(next)}
                              language={editorLanguage}
                              tokens={tokens}
                              editorTheme={editorTheme}
                              fontSize={editorFontSize}
                              ariaLabel={`${editorLanguage} solution editor`}
                            />
                          </Suspense>
                        </div>
                      }
                      secondary={
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto', paddingTop: '6px', height: '100%', boxSizing: 'border-box' }}>
                          {lastSubmitInfo && (
                            <div style={{ padding: '8px 10px', borderRadius: '6px', border: `1px solid ${tokens.accentSuccess}`, color: tokens.accentSuccess, fontSize: '11px' }}>
                              {lastSubmitInfo}
                            </div>
                          )}

                          {execution && (
                            <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                                <span style={{ color: execution.passed ? tokens.accentSuccess : tokens.accentDanger }}>
                                  {execution.passed
                                    ? `All ${execution.passedCount}/${execution.totalCount} Tests Passed`
                                    : `${execution.passedCount}/${execution.totalCount} Tests Passed`}
                                </span>
                                <span style={{ color: tokens.textSecondary }}>{execution.durationMs} ms</span>
                              </div>
                              {execution.stderr && (
                                <pre style={{ margin: 0, padding: '8px', borderRadius: '6px', fontFamily: tokens.fontMono, fontSize: '11px', color: tokens.accentDanger, overflowX: 'auto' }}>
                                  {execution.stderr}
                                </pre>
                              )}
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                {execution.results.map((r) => (
                                  <div
                                    key={r.testId}
                                    style={{
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      gap: '8px',
                                      borderRadius: '4px',
                                      padding: '5px 8px',
                                      fontFamily: tokens.fontMono,
                                      fontSize: '11px',
                                      backgroundColor: tokens.bgMain,
                                      border: `1px solid ${r.passed ? tokens.accentSuccess : tokens.accentDanger}`,
                                    }}
                                  >
                                    <span>{r.testId}: {r.passed ? 'PASS' : 'FAIL'}</span>
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {r.error ? r.error : `got ${JSON.stringify(r.actual)} (expected ${JSON.stringify(r.expected)})`}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {coaching && (
                            <div
                              data-testid="dsa-optimization-mentor"
                              style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '6px' }}
                            >
                              <div style={{ fontWeight: 600, color: tokens.accentBrass }}>
                                Optimization & Complexity Mentor {coaching.optimizationRecommended ? '(Optimization Suggested)' : ''}
                              </div>
                              <p style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{coaching.mentorFeedback}</p>
                              <div style={{ fontSize: '11px', color: tokens.textSecondary }}>
                                Heuristic cue: {coaching.complexity.heuristicCategory}
                                {coaching.complexity.empiricalGrowthRatio !== null
                                  ? ` (empirical 2xN growth=${coaching.complexity.empiricalGrowthRatio.toFixed(2)}x)`
                                  : ''}
                                . {coaching.complexity.disclaimer}
                              </div>
                            </div>
                          )}

                          {!lastSubmitInfo && !execution && !coaching && (
                            <div style={{ fontSize: '11.5px', color: tokens.textMuted, padding: '8px 4px' }}>
                              Run tests (Ctrl+Enter) or Submit to view test output and complexity feedback here.
                            </div>
                          )}
                        </div>
                      }
                    />
                  </div>
                </section>
              }
            />
          </div>
        )}

        {activeTab === 'VISUALIZE' && selectedProblem && (
          <div style={{ flex: 1, padding: '16px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '16px', alignItems: 'start' }}>
            <AlgorithmVisualizer initialKind={pickVisualizerForTopic(selectedProblem.topicId)} />
            <PrimmParsonsPanel problem={selectedProblem} onActivityComplete={handlePrimmParsonsComplete} />
          </div>
        )}

        {activeTab === 'REVIEWS' && (
          <div style={{ flex: 1, padding: '16px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '16px', alignItems: 'start' }}>
            <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontWeight: 600, fontSize: '14px' }}>FSRS Spaced Algorithm Revision</div>
              {allReviews.length === 0 ? (
                <p style={{ margin: 0, color: tokens.textSecondary }}>
                  No DSA problems scheduled yet. Solve and submit a problem to start FSRS spaced review.
                </p>
              ) : (
                allReviews.map((rev) => (
                  <div
                    key={rev.problemId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      borderRadius: '6px',
                      border: `1px solid ${tokens.borderHairline}`,
                      padding: '8px',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 500 }}>{rev.title}</div>
                      <div style={{ fontSize: '11px', color: tokens.textSecondary }}>
                        Due: {rev.due.slice(0, 10)} · Reps: {rev.reps} · Lapses: {rev.lapses}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      {([1, 2, 3, 4] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={async () => {
                            await api?.dsaReviewFsrs?.(rev.problemId, rev.title, g)
                            await refreshSidebarData(selectedProblem?.id)
                          }}
                          style={{ ...btnStyle, padding: '3px 7px', fontSize: '11px' }}
                        >
                          {g === 1 ? 'Again' : g === 2 ? 'Hard' : g === 3 ? 'Good' : 'Easy'}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontWeight: 600, fontSize: '14px' }}>Attempt History & Mistake Intelligence</div>
              {mistakes.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {mistakes.map((m) => (
                    <span
                      key={m.category}
                      style={{
                        padding: '2px 8px',
                        borderRadius: '4px',
                        border: `1px solid ${tokens.accentWarning}`,
                        color: tokens.accentWarning,
                        fontSize: '11px',
                      }}
                    >
                      {m.category}: {m.count}
                    </span>
                  ))}
                </div>
              )}
              {attempts.length === 0 ? (
                <p style={{ margin: 0, color: tokens.textSecondary }}>No recorded attempts for this problem yet.</p>
              ) : (
                attempts.slice(0, 12).map((a) => (
                  <div
                    key={a.id}
                    style={{
                      borderRadius: '6px',
                      border: `1px solid ${tokens.borderHairline}`,
                      padding: '8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span>
                      {a.problemId} · {a.passedCount}/{a.totalCount} · {a.durationMs}ms
                    </span>
                    <span style={{ color: a.passed ? tokens.accentSuccess : tokens.accentDanger }}>
                      {a.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'EXTERNAL' && (
          <div style={{ flex: 1, padding: '16px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '16px', alignItems: 'start' }}>
            <form
              onSubmit={(e) => void handleSaveExternal(e)}
              style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' }}
            >
              <div style={{ fontWeight: 600, fontSize: '14px' }}>Save External Practice Link (No Scraping)</div>
              <select
                aria-label="External platform"
                value={extPlatform}
                onChange={(e) => setExtPlatform(e.target.value as ExternalPlatformId)}
                style={selectStyle}
              >
                <option value="leetcode">LeetCode (Manual Deep-Link)</option>
                <option value="codeforces">Codeforces</option>
                <option value="atcoder">AtCoder</option>
                <option value="cses">CSES</option>
                <option value="neetcode">NeetCode</option>
                <option value="takeuforward">takeUforward</option>
              </select>
              <input
                type="text"
                required
                placeholder="Problem Title (e.g. Two Sum)"
                value={extTitle}
                onChange={(e) => setExtTitle(e.target.value)}
                style={selectStyle}
              />
              <input
                type="url"
                required
                placeholder="https://leetcode.com/problems/two-sum/"
                value={extUrl}
                onChange={(e) => setExtUrl(e.target.value)}
                style={selectStyle}
              />
              <select
                aria-label="Self-reported status"
                value={extStatus}
                onChange={(e) => setExtStatus(e.target.value as any)}
                style={selectStyle}
              >
                <option value="TODO">To Do</option>
                <option value="SOLVED_SELF_REPORTED">Solved (Self-Reported)</option>
                <option value="NEEDS_REVIEW">Needs Review</option>
              </select>
              <button
                type="submit"
                style={{ ...btnStyle, alignSelf: 'flex-start', borderColor: tokens.accentTelemetry, color: tokens.accentTelemetry, fontWeight: 600 }}
              >
                Save External Problem
              </button>
              {extError && <div style={{ color: tokens.accentDanger, fontSize: '11px' }}>{extError}</div>}

              <div style={{ paddingTop: '10px', borderTop: `1px solid ${tokens.borderHairline}`, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontWeight: 600 }}>Official Codeforces Public API Sync (1 req/2s)</div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    placeholder="Codeforces handle"
                    value={cfHandle}
                    onChange={(e) => setCfHandle(e.target.value)}
                    style={{ ...selectStyle, flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => void handleFetchCodeforces()}
                    style={btnStyle}
                  >
                    Fetch Recent
                  </button>
                </div>
                {cfResults.map((s) => (
                  <div key={s.id} style={{ fontSize: '11px', display: 'flex', justifyContent: 'space-between' }}>
                    <span>{s.name}</span>
                    <span>{s.verdict}</span>
                  </div>
                ))}
              </div>
            </form>

            <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontWeight: 600, fontSize: '14px' }}>Saved External Problems</div>
              {externalLinks.length === 0 ? (
                <p style={{ margin: 0, color: tokens.textSecondary }}>No external problems saved yet.</p>
              ) : (
                externalLinks.map((link) => (
                  <div
                    key={link.id}
                    style={{
                      borderRadius: '6px',
                      border: `1px solid ${tokens.borderHairline}`,
                      padding: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        [{link.platform}] {link.title}
                      </div>
                      <div style={{ fontSize: '11px', color: tokens.textSecondary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {link.selfReportedStatus} · {link.provenanceOrigin}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await api?.dsaDeleteExternal?.(link.id)
                        await refreshSidebarData(selectedProblem?.id)
                      }}
                      style={{ ...btnStyle, padding: '3px 8px', fontSize: '11px' }}
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
