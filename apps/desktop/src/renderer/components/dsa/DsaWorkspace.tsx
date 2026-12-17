import React, { useEffect, useMemo, useState } from 'react'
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
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { AlgorithmVisualizer, pickVisualizerForTopic } from './AlgorithmVisualizer.js'
import { PrimmParsonsPanel } from './PrimmParsonsPanel.js'
import { PYODIDE_DISK_ESTIMATE_MB } from '../../../dsa/pyodideWorkerAdapter.js'

interface DsaWorkspaceProps {
  tokens: FolioThemeTokens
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

export const DsaWorkspace: React.FC<DsaWorkspaceProps> = ({ tokens }) => {
  const [topics, setTopics] = useState<DsaTopic[]>([])
  const [problems, setProblems] = useState<DsaProblem[]>([])
  const [runtimeAvailable, setRuntimeAvailable] = useState<boolean>(true)
  const [selectedTopicId, setSelectedTopicId] = useState<string>('ALL')
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | DsaDifficulty | 'APPLIED'>('ALL')
  const [selectedProblemId, setSelectedProblemId] = useState<string>('')

  const [code, setCode] = useState<string>('')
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
  const [pyodideOptIn, setPyodideOptIn] = useState(false)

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
      void refreshSidebarData(selectedProblem.id)
    } else {
      setCode(selectedProblem.starterCodePython)
    }
  }, [selectedProblem?.id])

  const handleSaveDraft = async (nextCode: string) => {
    setCode(nextCode)
    if (selectedProblem && api?.dsaSaveDraft) {
      try {
        await api.dsaSaveDraft(selectedProblem.id, nextCode)
      } catch {}
    }
  }

  const handleRun = async () => {
    if (!selectedProblem || !api?.dsaRunCode || running) return
    setRunning(true)
    setLastSubmitInfo('')
    try {
      const res = await api.dsaRunCode(selectedProblem.id, code, 3000)
      setExecution(res.execution)
      setCoaching(res.coaching)
    } catch (err) {
      setLastSubmitInfo(`Run failed: ${String(err)}`)
    } finally {
      setRunning(false)
    }
  }

  const handleSubmit = async () => {
    if (!selectedProblem || !api?.dsaSubmitAttempt || running) return
    setRunning(true)
    try {
      const res = await api.dsaSubmitAttempt({
        problemId: selectedProblem.id,
        code,
        assistanceLevel,
      })
      setExecution(res.execution)
      setCoaching(res.coaching)
      setLastSubmitInfo(
        `Saved attempt -> Learning Evidence: ${res.evidenceLevel}${
          res.fsrsReview ? ` | Next FSRS review: ${res.fsrsReview.due.slice(0, 10)}` : ''
        }`
      )
      await refreshSidebarData(selectedProblem.id)
    } catch (err) {
      setLastSubmitInfo(`Submit failed: ${String(err)}`)
    } finally {
      setRunning(false)
    }
  }

  const handleRevealHint = () => {
    if (!selectedProblem) return
    const nextCount = Math.min(selectedProblem.progressiveHints.length, revealedHints + 1)
    setRevealedHints(nextCount)
    setAssistanceLevel((prev) => Math.max(prev, nextCount > 1 ? 2 : 1) as AssistanceLevel)
  }

  const handleRevealSolution = () => {
    setShowReference(true)
    setAssistanceLevel(3)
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

  return (
    <div
      data-testid="dsa-workspace"
      className="h-full w-full flex overflow-hidden text-xs"
      style={{ backgroundColor: tokens.bgMain, color: tokens.textPrimary }}
    >
      {/* Left Roadmap & Problem Selector */}
      <aside
        aria-label="DSA Curriculum Roadmap"
        className="w-72 shrink-0 border-r flex flex-col overflow-hidden"
        style={{ borderColor: tokens.borderHairline, backgroundColor: tokens.bgSurface }}
      >
        <div className="p-3 border-b space-y-2" style={{ borderColor: tokens.borderHairline }}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">DSA & Coding Lab</h2>
            <span
              className="text-[10px] px-1.5 py-0.5 rounded border"
              style={{
                borderColor: runtimeAvailable ? '#22c55e' : '#f59e0b',
                color: runtimeAvailable ? '#4ade80' : '#fbbf24',
              }}
            >
              {runtimeAvailable ? 'Python Sandbox Ready' : 'Python Unavailable'}
            </span>
          </div>

          <select
            aria-label="Filter by ability level"
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value as any)}
            className="w-full rounded border px-2 py-1 text-xs bg-transparent"
            style={{ borderColor: tokens.borderHairline, color: tokens.textPrimary }}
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
            className="w-full rounded border px-2 py-1 text-xs bg-transparent"
            style={{ borderColor: tokens.borderHairline, color: tokens.textPrimary }}
          >
            <option value="ALL">All 19 Curriculum Topics</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.order}. {t.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredProblems.map((p) => {
            const active = selectedProblem?.id === p.id
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedProblemId(p.id)}
                className="w-full text-left rounded px-2.5 py-2 border transition-colors"
                style={{
                  borderColor: active ? '#D4A373' : 'transparent',
                  backgroundColor: active ? 'rgba(212, 163, 115, 0.14)' : 'transparent',
                }}
              >
                <div className="font-medium truncate">{p.title}</div>
                <div className="flex items-center justify-between text-[10px] mt-0.5" style={{ color: tokens.textSecondary }}>
                  <span>{p.difficulty}</span>
                  {p.isAppliedTransfer && <span style={{ color: '#38bdf8' }}>Applied</span>}
                </div>
              </button>
            )
          })}
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header
          className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: tokens.borderHairline, backgroundColor: tokens.bgSurface }}
        >
          <div className="flex items-center gap-1.5" role="tablist" aria-label="DSA Workspace Views">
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
                className="px-2.5 py-1 rounded border text-xs font-medium"
                style={{
                  borderColor: activeTab === tab ? '#D4A373' : tokens.borderHairline,
                  color: activeTab === tab ? '#D4A373' : tokens.textSecondary,
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-[11px]" style={{ color: tokens.textSecondary }}>
            <input
              type="checkbox"
              checked={pyodideOptIn}
              onChange={(e) => setPyodideOptIn(e.target.checked)}
            />
            Optional Pyodide WASM (~{PYODIDE_DISK_ESTIMATE_MB} MB on demand)
          </label>
        </header>

        {activeTab === 'PRACTICE' && selectedProblem && (
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0 overflow-hidden">
            {/* Problem Statement & Coaching */}
            <section className="p-4 overflow-y-auto border-r space-y-3" style={{ borderColor: tokens.borderHairline }}>
              <div>
                <div className="text-[11px] uppercase tracking-wider" style={{ color: '#D4A373' }}>
                  {selectedProblem.topicId.replace(/-/g, ' ')} · {selectedProblem.difficulty}
                </div>
                <h1 className="text-base font-semibold mt-0.5">{selectedProblem.title}</h1>
                <p className="mt-1 text-xs" style={{ color: tokens.textSecondary }}>
                  <strong>Objective:</strong> {selectedProblem.learningObjective}
                </p>
              </div>

              <p className="whitespace-pre-wrap leading-relaxed">{selectedProblem.statement}</p>

              <div className="rounded border p-2.5 space-y-1" style={{ borderColor: tokens.borderHairline }}>
                <div className="font-semibold">Contract & Constraints</div>
                <div>Input: {selectedProblem.inputContract}</div>
                <div>Output: {selectedProblem.outputContract}</div>
                <ul className="list-disc pl-4" style={{ color: tokens.textSecondary }}>
                  {selectedProblem.constraints.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold">Examples</div>
                {selectedProblem.examples.map((ex, idx) => (
                  <pre
                    key={idx}
                    className="p-2 rounded font-mono text-[11px] overflow-x-auto"
                    style={{ backgroundColor: 'rgba(15, 23, 42, 0.5)' }}
                  >
                    Input: {ex.input}
                    {'\n'}Output: {ex.output}
                    {ex.explanation ? `\nWhy: ${ex.explanation}` : ''}
                  </pre>
                ))}
              </div>

              {/* Adaptive Assistance Controls */}
              <div className="rounded border p-2.5 space-y-2" style={{ borderColor: tokens.borderHairline }}>
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Adaptive Hints (Level {assistanceLevel}/3)</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleRevealHint}
                      disabled={revealedHints >= selectedProblem.progressiveHints.length}
                      className="px-2 py-0.5 rounded border disabled:opacity-40"
                      style={{ borderColor: tokens.borderHairline }}
                    >
                      Hint ({revealedHints}/{selectedProblem.progressiveHints.length})
                    </button>
                    <button
                      type="button"
                      onClick={handleRevealSolution}
                      className="px-2 py-0.5 rounded border"
                      style={{ borderColor: tokens.borderHairline }}
                    >
                      Show Reference
                    </button>
                  </div>
                </div>
                {selectedProblem.progressiveHints.slice(0, revealedHints).map((h, i) => (
                  <div key={i} className="p-2 rounded text-[11px]" style={{ backgroundColor: 'rgba(56, 189, 248, 0.1)' }}>
                    <strong>Hint {i + 1}:</strong> {h}
                  </div>
                ))}
                {showReference && (
                  <div className="space-y-1">
                    <div className="text-[11px]" style={{ color: '#fbbf24' }}>
                      Viewing reference solution caps this attempt at Guided level in Learning Evidence.
                    </div>
                    <pre className="p-2 rounded font-mono text-[11px] overflow-x-auto" style={{ backgroundColor: 'rgba(15, 23, 42, 0.7)' }}>
                      {selectedProblem.referenceSolutionPython}
                    </pre>
                    <p className="text-[11px]" style={{ color: tokens.textSecondary }}>
                      Optimal: {selectedProblem.complexityDiscussion.optimalTime} time, {selectedProblem.complexityDiscussion.optimalSpace} space — {selectedProblem.complexityDiscussion.notes}
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Code Editor, Test Results & Optimization Mentor */}
            <section className="p-4 flex flex-col min-h-0 overflow-y-auto space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Python 3 Sandbox (Explicit Run Only)</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSaveDraft(selectedProblem.starterCodePython)}
                    className="px-2 py-1 rounded border"
                    style={{ borderColor: tokens.borderHairline }}
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => void handleRun()}
                    className="px-3 py-1 rounded border font-medium"
                    style={{ borderColor: '#38bdf8', color: '#38bdf8' }}
                  >
                    {running ? 'Running...' : 'Run Tests'}
                  </button>
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => void handleSubmit()}
                    className="px-3 py-1 rounded border font-medium"
                    style={{ borderColor: '#22c55e', color: '#4ade80' }}
                  >
                    Submit & Record Evidence
                  </button>
                </div>
              </div>

              <textarea
                aria-label="Python solution editor"
                value={code}
                onChange={(e) => void handleSaveDraft(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault()
                    void handleRun()
                  }
                  if (e.key === 'Tab') {
                    e.preventDefault()
                    const el = e.currentTarget
                    const start = el.selectionStart
                    const end = el.selectionEnd
                    const next = code.slice(0, start) + '    ' + code.slice(end)
                    void handleSaveDraft(next)
                    requestAnimationFrame(() => {
                      el.selectionStart = el.selectionEnd = start + 4
                    })
                  }
                }}
                spellCheck={false}
                className="w-full h-56 rounded border p-3 font-mono text-xs resize-y bg-transparent"
                style={{ borderColor: tokens.borderHairline, color: tokens.textPrimary }}
              />

              {lastSubmitInfo && (
                <div className="p-2 rounded border text-[11px]" style={{ borderColor: '#22c55e', color: '#4ade80' }}>
                  {lastSubmitInfo}
                </div>
              )}

              {execution && (
                <div className="rounded border p-2.5 space-y-2" style={{ borderColor: tokens.borderHairline }}>
                  <div className="flex items-center justify-between font-semibold">
                    <span style={{ color: execution.passed ? '#4ade80' : '#f87171' }}>
                      {execution.passed
                        ? `All ${execution.passedCount}/${execution.totalCount} Tests Passed`
                        : `${execution.passedCount}/${execution.totalCount} Tests Passed`}
                    </span>
                    <span style={{ color: tokens.textSecondary }}>{execution.durationMs} ms</span>
                  </div>
                  {execution.stderr && (
                    <pre className="p-2 rounded font-mono text-[11px] text-red-400 overflow-x-auto">
                      {execution.stderr}
                    </pre>
                  )}
                  <div className="space-y-1">
                    {execution.results.map((r) => (
                      <div
                        key={r.testId}
                        className="flex items-center justify-between rounded px-2 py-1 font-mono text-[11px]"
                        style={{ backgroundColor: r.passed ? 'rgba(34,197,94,0.1)' : 'rgba(248,113,113,0.1)' }}
                      >
                        <span>
                          {r.testId}: {r.passed ? 'PASS' : 'FAIL'}
                        </span>
                        <span className="truncate max-w-xs">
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
                  className="rounded border p-2.5 space-y-1.5"
                  style={{ borderColor: tokens.borderHairline }}
                >
                  <div className="font-semibold" style={{ color: '#D4A373' }}>
                    Optimization & Complexity Mentor {coaching.optimizationRecommended ? '(Optimization Suggested)' : ''}
                  </div>
                  <p className="whitespace-pre-wrap">{coaching.mentorFeedback}</p>
                  <div className="text-[11px]" style={{ color: tokens.textSecondary }}>
                    Heuristic cue: {coaching.complexity.heuristicCategory}
                    {coaching.complexity.empiricalGrowthRatio !== null
                      ? ` (empirical 2xN growth=${coaching.complexity.empiricalGrowthRatio.toFixed(2)}x)`
                      : ''}
                    . {coaching.complexity.disclaimer}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'VISUALIZE' && selectedProblem && (
          <div className="flex-1 p-4 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-4">
            <AlgorithmVisualizer initialKind={pickVisualizerForTopic(selectedProblem.topicId)} />
            <PrimmParsonsPanel problem={selectedProblem} />
          </div>
        )}

        {activeTab === 'REVIEWS' && (
          <div className="flex-1 p-4 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded border p-3 space-y-2" style={{ borderColor: tokens.borderHairline }}>
              <div className="font-semibold text-sm">FSRS Spaced Algorithm Revision</div>
              {allReviews.length === 0 ? (
                <p style={{ color: tokens.textSecondary }}>
                  No DSA problems scheduled yet. Solve and submit a problem to start FSRS spaced review.
                </p>
              ) : (
                allReviews.map((rev) => (
                  <div
                    key={rev.problemId}
                    className="flex items-center justify-between gap-2 rounded border p-2"
                    style={{ borderColor: tokens.borderHairline }}
                  >
                    <div>
                      <div className="font-medium">{rev.title}</div>
                      <div className="text-[11px]" style={{ color: tokens.textSecondary }}>
                        Due: {rev.due.slice(0, 10)} · Reps: {rev.reps} · Lapses: {rev.lapses}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      {([1, 2, 3, 4] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={async () => {
                            await api?.dsaReviewFsrs?.(rev.problemId, rev.title, g)
                            await refreshSidebarData(selectedProblem?.id)
                          }}
                          className="px-2 py-0.5 rounded border text-[11px]"
                          style={{ borderColor: tokens.borderHairline }}
                        >
                          {g === 1 ? 'Again' : g === 2 ? 'Hard' : g === 3 ? 'Good' : 'Easy'}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="rounded border p-3 space-y-2" style={{ borderColor: tokens.borderHairline }}>
              <div className="font-semibold text-sm">Attempt History & Mistake Intelligence</div>
              {mistakes.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {mistakes.map((m) => (
                    <span
                      key={m.category}
                      className="px-2 py-0.5 rounded border text-[11px]"
                      style={{ borderColor: '#f59e0b', color: '#fbbf24' }}
                    >
                      {m.category}: {m.count}
                    </span>
                  ))}
                </div>
              )}
              {attempts.length === 0 ? (
                <p style={{ color: tokens.textSecondary }}>No recorded attempts for this problem yet.</p>
              ) : (
                attempts.slice(0, 12).map((a) => (
                  <div
                    key={a.id}
                    className="rounded border p-2 flex items-center justify-between"
                    style={{ borderColor: tokens.borderHairline }}
                  >
                    <span>
                      {a.problemId} · {a.passedCount}/{a.totalCount} · {a.durationMs}ms
                    </span>
                    <span style={{ color: a.passed ? '#4ade80' : '#f87171' }}>
                      {a.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'EXTERNAL' && (
          <div className="flex-1 p-4 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={(e) => void handleSaveExternal(e)}
              className="rounded border p-3 space-y-2"
              style={{ borderColor: tokens.borderHairline }}
            >
              <div className="font-semibold text-sm">Save External Practice Link (No Scraping)</div>
              <select
                aria-label="External platform"
                value={extPlatform}
                onChange={(e) => setExtPlatform(e.target.value as ExternalPlatformId)}
                className="w-full rounded border px-2 py-1 bg-transparent"
                style={{ borderColor: tokens.borderHairline }}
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
                className="w-full rounded border px-2 py-1 bg-transparent"
                style={{ borderColor: tokens.borderHairline }}
              />
              <input
                type="url"
                required
                placeholder="https://leetcode.com/problems/two-sum/"
                value={extUrl}
                onChange={(e) => setExtUrl(e.target.value)}
                className="w-full rounded border px-2 py-1 bg-transparent"
                style={{ borderColor: tokens.borderHairline }}
              />
              <select
                aria-label="Self-reported status"
                value={extStatus}
                onChange={(e) => setExtStatus(e.target.value as any)}
                className="w-full rounded border px-2 py-1 bg-transparent"
                style={{ borderColor: tokens.borderHairline }}
              >
                <option value="TODO">To Do</option>
                <option value="SOLVED_SELF_REPORTED">Solved (Self-Reported)</option>
                <option value="NEEDS_REVIEW">Needs Review</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1 rounded border font-medium"
                style={{ borderColor: '#38bdf8', color: '#38bdf8' }}
              >
                Save External Problem
              </button>
              {extError && <div className="text-red-400 text-[11px]">{extError}</div>}

              <div className="pt-3 border-t space-y-2" style={{ borderColor: tokens.borderHairline }}>
                <div className="font-semibold">Official Codeforces Public API Sync (1 req/2s)</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Codeforces handle"
                    value={cfHandle}
                    onChange={(e) => setCfHandle(e.target.value)}
                    className="flex-1 rounded border px-2 py-1 bg-transparent"
                    style={{ borderColor: tokens.borderHairline }}
                  />
                  <button
                    type="button"
                    onClick={() => void handleFetchCodeforces()}
                    className="px-2.5 py-1 rounded border"
                    style={{ borderColor: tokens.borderHairline }}
                  >
                    Fetch Recent
                  </button>
                </div>
                {cfResults.map((s) => (
                  <div key={s.id} className="text-[11px] flex justify-between">
                    <span>{s.name}</span>
                    <span>{s.verdict}</span>
                  </div>
                ))}
              </div>
            </form>

            <div className="rounded border p-3 space-y-2" style={{ borderColor: tokens.borderHairline }}>
              <div className="font-semibold text-sm">Saved External Problems</div>
              {externalLinks.length === 0 ? (
                <p style={{ color: tokens.textSecondary }}>No external problems saved yet.</p>
              ) : (
                externalLinks.map((link) => (
                  <div
                    key={link.id}
                    className="rounded border p-2 flex items-center justify-between gap-2"
                    style={{ borderColor: tokens.borderHairline }}
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">
                        [{link.platform}] {link.title}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: tokens.textSecondary }}>
                        {link.selfReportedStatus} · {link.provenanceOrigin}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await api?.dsaDeleteExternal?.(link.id)
                        await refreshSidebarData(selectedProblem?.id)
                      }}
                      className="px-2 py-0.5 rounded border text-[11px]"
                      style={{ borderColor: tokens.borderHairline }}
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
