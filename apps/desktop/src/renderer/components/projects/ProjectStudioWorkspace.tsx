import React, { useCallback, useEffect, useMemo, useState } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'
import { PortolanCheckbox, ResizableSplitPane } from '../ui/index.js'
import type {
  ArchitectureDecisionRecord,
  CodebaseWalkthroughAnswer,
  CodeTour,
  DefenseAssessment,
  DefenseQuestion,
  DesignMentorMode,
  DesignMentorSession,
  ImplementationBrief,
  PersonalizedProjectRecommendation,
  ProjectPortfolioRecord,
  ProjectProvenance,
  StudioProjectRecord,
  ProjectRescueDiagnosis,
  ProjectVariationKind,
  RepoIndexSummary,
} from '@portolan/domain'

export interface ProjectStudioWorkspaceProps {
  readonly tokens: FolioThemeTokens
  readonly profileId?: string | null
  readonly onNavigateToDsa?: () => void
}

type StudioTab = 'DISCOVERY' | 'PLAN' | 'MENTOR' | 'REPO' | 'DEFENSE'

const DISCIPLINES = [
  'ALL',
  'CS',
  'AI_ML',
  'DATA_SCIENCE',
  'CYBERSECURITY',
  'IOT_EMBEDDED',
  'ELECTRONICS',
  'WEB_MOBILE',
] as const

export const ProjectStudioWorkspace: React.FC<ProjectStudioWorkspaceProps> = ({
  tokens,
  profileId,
  onNavigateToDsa,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('DISCOVERY')
  const [projects, setProjects] = useState<StudioProjectRecord[]>([])
  const [rescueList, setRescueList] = useState<ProjectRescueDiagnosis[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)

  const [recommendations, setRecommendations] = useState<PersonalizedProjectRecommendation[]>([])
  const [disciplineFilter, setDisciplineFilter] = useState<string>('ALL')
  const [difficultyFilter, setDifficultyFilter] = useState<string>('ALL')
  const [budgetFilter, setBudgetFilter] = useState<'FLEXIBLE' | 'ZERO'>('FLEXIBLE')
  const [selectedVariations, setSelectedVariations] = useState<Record<string, ProjectVariationKind>>({})

  // Custom project form
  const [customTitle, setCustomTitle] = useState('')
  const [customDiscipline, setCustomDiscipline] = useState('CS')
  const [customProblem, setCustomProblem] = useState('')

  // Selected project details
  const [activeProject, setActiveProject] = useState<StudioProjectRecord | null>(null)
  const [adrs, setAdrs] = useState<ArchitectureDecisionRecord[]>([])
  const [mentorSessions, setMentorSessions] = useState<DesignMentorSession[]>([])
  const [repoIndex, setRepoIndex] = useState<RepoIndexSummary | null>(null)
  const [assessments, setAssessments] = useState<DefenseAssessment[]>([])

  // Milestone completion inputs
  const [milestoneEvidence, setMilestoneEvidence] = useState<Record<string, string>>({})
  const [milestoneConfirmed, setMilestoneConfirmed] = useState<Record<string, boolean>>({})

  // Mentor state
  const [mentorMode, setMentorMode] = useState<DesignMentorMode>('MENTORSHIP')
  const [mentorConstraintsInput, setMentorConstraintsInput] = useState('')
  const [mentorChosenApproach, setMentorChosenApproach] = useState('')
  const [mentorRationale, setMentorRationale] = useState('')
  const [mentorCounterfactualResp, setMentorCounterfactualResp] = useState('')

  // Repo Intelligence & Learning state
  const [repoPathInput, setRepoPathInput] = useState('')
  const [repoScanning, setRepoScanning] = useState(false)
  const [repoLearnData, setRepoLearnData] = useState<{
    walkthrough: CodebaseWalkthroughAnswer[]
    codeTour: CodeTour
    mermaidDiagram: string
    implementationBrief: ImplementationBrief
  } | null>(null)

  // Defense & Portfolio state
  const [defenseQuestions, setDefenseQuestions] = useState<DefenseQuestion[]>([])
  const [defenseDifficulty, setDefenseDifficulty] = useState<string>('AUTO')
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>('')
  const [defenseAnswer, setDefenseAnswer] = useState('')
  const [portfolioRecord, setPortfolioRecord] = useState<ProjectPortfolioRecord | null>(null)
  const [portfolioNotes, setPortfolioNotes] = useState('')

  // Retrospective & ADR Revision state
  const [retroWorked, setRetroWorked] = useState('')
  const [retroBroke, setRetroBroke] = useState('')
  const [retroLessons, setRetroLessons] = useState('')
  const [retroNextTime, setRetroNextTime] = useState('')
  const [revisingAdrId, setRevisingAdrId] = useState<string | null>(null)
  const [adrNewApproach, setAdrNewApproach] = useState('')
  const [adrTrigger, setAdrTrigger] = useState('')
  const [adrReasoning, setAdrReasoning] = useState('')

  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const bridge = getDesktopBridge()

  const loadDiscovery = useCallback(async () => {
    if (!bridge?.projectsDiscover) return
    try {
      const res = await bridge.projectsDiscover({
        disciplineFilter: disciplineFilter === 'ALL' ? undefined : disciplineFilter,
        targetDifficulty: difficultyFilter === 'ALL' ? undefined : difficultyFilter,
        budgetConstraint: budgetFilter,
      })
      setRecommendations(res?.recommendations ?? [])
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load discovery')
    }
  }, [bridge, disciplineFilter, difficultyFilter, budgetFilter])

  const loadProjects = useCallback(async () => {
    if (!bridge?.projectsList) return
    try {
      const res = await bridge.projectsList()
      const list = res?.projects ?? []
      setProjects(list)
      setRescueList(res?.rescue ?? [])
      if (!selectedProjectId && list.length > 0) {
        setSelectedProjectId(list[0].id)
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load projects')
    }
  }, [bridge, selectedProjectId])

  const loadProjectDetail = useCallback(
    async (projectId: string) => {
      if (!bridge?.projectsGet) return
      try {
        const detail = await bridge.projectsGet(projectId)
        if (!detail) return
        setActiveProject(detail.project)
        setAdrs(detail.adrs ?? [])
        setMentorSessions(detail.mentorSessions ?? [])
        setRepoIndex(detail.repoIndex ?? null)
        setAssessments(detail.assessments ?? [])
        setRepoPathInput(detail.repoIndex?.repoPath ?? detail.project?.attachedRepoPath ?? '')

        if (detail.repoIndex && bridge.projectsRepoLearn) {
          try {
            const learn = await bridge.projectsRepoLearn(projectId)
            setRepoLearnData(learn)
          } catch {
            setRepoLearnData(null)
          }
        } else {
          setRepoLearnData(null)
        }

        if (bridge.projectsDefenseQuestions) {
          const qs = await bridge.projectsDefenseQuestions(
            projectId,
            defenseDifficulty === 'AUTO' ? undefined : defenseDifficulty
          )
          setDefenseQuestions(qs ?? [])
          if (qs?.length) {
            setSelectedQuestionId((prev) => (qs.some((q) => q.id === prev) ? prev : qs[0].id))
          } else {
            setSelectedQuestionId('')
          }
        }

        if (bridge.projectsPortfolioGet) {
          const port = await bridge.projectsPortfolioGet(projectId)
          setPortfolioRecord(port)
          setPortfolioNotes(port?.editableNotes ?? '')
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load project details')
      }
    },
    [bridge, defenseDifficulty]
  )

  useEffect(() => {
    void loadDiscovery()
  }, [loadDiscovery])

  useEffect(() => {
    void loadProjects()
  }, [loadProjects])

  useEffect(() => {
    if (selectedProjectId) {
      void loadProjectDetail(selectedProjectId)
    } else {
      setActiveProject(null)
    }
  }, [selectedProjectId, loadProjectDetail])

  const cardStyle: React.CSSProperties = useMemo(
    () => ({
      backgroundColor: tokens.bgSurface,
      border: `1px solid ${tokens.borderMuted}`,
      borderRadius: '8px',
      padding: '16px',
    }),
    [tokens]
  )

  const btnPrimaryStyle: React.CSSProperties = useMemo(
    () => ({
      backgroundColor: tokens.accentBrass,
      color: tokens.textOnAccent,
      border: 'none',
      borderRadius: '6px',
      padding: '7px 14px',
      fontSize: '12px',
      fontWeight: 600,
      cursor: 'pointer',
    }),
    [tokens]
  )

  const btnGhostStyle: React.CSSProperties = useMemo(
    () => ({
      backgroundColor: 'transparent',
      color: tokens.textSecondary,
      border: `1px solid ${tokens.borderMuted}`,
      borderRadius: '6px',
      padding: '6px 12px',
      fontSize: '12px',
      fontWeight: 500,
      cursor: 'pointer',
    }),
    [tokens]
  )

  const inputStyle: React.CSSProperties = useMemo(
    () => ({
      backgroundColor: tokens.bgMain,
      color: tokens.textPrimary,
      border: `1px solid ${tokens.borderMuted}`,
      borderRadius: '6px',
      padding: '7px 10px',
      fontSize: '12px',
      fontFamily: tokens.fontSans,
      boxSizing: 'border-box',
    }),
    [tokens]
  )

  const handleStartFromDossier = async (dossierId: string, defaultVar: ProjectVariationKind) => {
    if (!bridge?.projectsCreateFromDossier) return
    setErrorMessage(null)
    try {
      const variation = selectedVariations[dossierId] ?? defaultVar
      const created = await bridge.projectsCreateFromDossier({
        dossierId,
        variation,
        provenance: 'INDEPENDENT',
      })
      setStatusMessage(`Created project "${created.title}" (${variation}).`)
      await loadProjects()
      setSelectedProjectId(created.id)
      setActiveTab('PLAN')
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to create project')
    }
  }

  const handleCreateCustom = async () => {
    if (!bridge?.projectsCreateCustom || !customTitle.trim()) return
    setErrorMessage(null)
    try {
      const created = await bridge.projectsCreateCustom({
        title: customTitle.trim(),
        discipline: customDiscipline,
        problemSummary: customProblem.trim() || undefined,
        provenance: 'INDEPENDENT',
      })
      setCustomTitle('')
      setCustomProblem('')
      setStatusMessage(`Created custom project "${created.title}".`)
      await loadProjects()
      setSelectedProjectId(created.id)
      setActiveTab('MENTOR')
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to create custom project')
    }
  }

  const handleCompleteMilestone = async (milestoneId: string) => {
    if (!bridge?.projectsCompleteMilestone || !activeProject) return
    setErrorMessage(null)
    try {
      await bridge.projectsCompleteMilestone({
        projectId: activeProject.id,
        milestoneId,
        evidenceRef: milestoneEvidence[milestoneId] ?? '',
        manualVerificationConfirmed: Boolean(milestoneConfirmed[milestoneId]),
        aiAssistedOnly: false,
      })
      setStatusMessage('Milestone verified and recorded.')
      await loadProjectDetail(activeProject.id)
      await loadProjects()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to complete milestone')
    }
  }

  const handleStartMentor = async () => {
    if (!bridge?.projectsMentorStart || !activeProject) return
    setErrorMessage(null)
    try {
      await bridge.projectsMentorStart({
        projectId: activeProject.id,
        mode: mentorMode,
        problemStatement: activeProject.problemSummary,
        discipline: activeProject.discipline,
        usersAndConstraints: mentorConstraintsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      })
      await loadProjectDetail(activeProject.id)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to start mentor session')
    }
  }

  const activeMentorSession = mentorSessions[0] ?? null

  const handleAdvanceMentor = async (skip = false, finalizeAdr = false) => {
    if (!bridge?.projectsMentorAdvance || !activeMentorSession || !activeProject) return
    setErrorMessage(null)
    try {
      await bridge.projectsMentorAdvance({
        sessionId: activeMentorSession.id,
        usersAndConstraints: mentorConstraintsInput
          ? mentorConstraintsInput.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined,
        chosenApproachId: mentorChosenApproach || undefined,
        studentRationale: mentorRationale || undefined,
        counterfactualResponse: mentorCounterfactualResp || undefined,
        skipCurrentStep: skip,
        finalizeAdr,
      })
      await loadProjectDetail(activeProject.id)
      setStatusMessage(finalizeAdr ? 'ADR recorded to Decision Memory.' : 'Mentor step updated.')
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to advance mentor')
    }
  }

  const handleIndexRepo = async () => {
    if (!bridge?.projectsRepoIndex || !activeProject || !repoPathInput.trim()) return
    setErrorMessage(null)
    setRepoScanning(true)
    try {
      await bridge.projectsRepoIndex(activeProject.id, repoPathInput.trim())
      setStatusMessage('Repository indexed read-only.')
      await loadProjectDetail(activeProject.id)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Repository scan failed')
    } finally {
      setRepoScanning(false)
    }
  }

  const handleAssessDefense = async () => {
    if (!bridge?.projectsDefenseAssess || !activeProject || !selectedQuestionId) return
    setErrorMessage(null)
    try {
      const res = await bridge.projectsDefenseAssess(
        activeProject.id,
        selectedQuestionId,
        defenseAnswer
      )
      setDefenseAnswer('')
      setStatusMessage(`Defense assessed: ${res.overallVerdict} (${res.feedback})`)
      await loadProjectDetail(activeProject.id)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Defense assessment failed')
    }
  }

  const handleSavePortfolioNotes = async () => {
    if (!bridge?.projectsPortfolioSaveNotes || !activeProject) return
    await bridge.projectsPortfolioSaveNotes(activeProject.id, portfolioNotes)
    setStatusMessage('Portfolio notes saved.')
    await loadProjectDetail(activeProject.id)
  }

  const handleRecordRetrospective = async () => {
    if (!bridge?.projectsRecordRetrospective || !activeProject) return
    setErrorMessage(null)
    try {
      await bridge.projectsRecordRetrospective({
        projectId: activeProject.id,
        whatWorked: retroWorked,
        whatBroke: retroBroke,
        architecturalLessons: retroLessons,
        nextTimeChange: retroNextTime,
      })
      setRetroWorked('')
      setRetroBroke('')
      setRetroLessons('')
      setRetroNextTime('')
      setStatusMessage('Project retrospective recorded.')
      await loadProjectDetail(activeProject.id)
      await loadProjects()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to record retrospective')
    }
  }

  const handleDeleteProject = async () => {
    if (!bridge?.projectsDelete || !activeProject) return
    setErrorMessage(null)
    try {
      await bridge.projectsDelete(activeProject.id)
      setStatusMessage(`Deleted project "${activeProject.title}".`)
      setSelectedProjectId(null)
      setActiveProject(null)
      await loadProjects()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to delete project')
    }
  }

  const handleReviseAdr = async (adrId: string) => {
    if (!bridge?.projectsAdrRevise || !activeProject || !adrNewApproach.trim() || !adrReasoning.trim()) return
    setErrorMessage(null)
    try {
      await bridge.projectsAdrRevise({
        projectId: activeProject.id,
        adrId,
        newApproach: adrNewApproach.trim(),
        trigger: adrTrigger.trim() || 'Architecture review',
        reasoning: adrReasoning.trim(),
      })
      setRevisingAdrId(null)
      setAdrNewApproach('')
      setAdrTrigger('')
      setAdrReasoning('')
      setStatusMessage('ADR revised and history updated.')
      await loadProjectDetail(activeProject.id)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to revise ADR')
    }
  }

  const handleCopyText = async (label: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content)
      setStatusMessage(`${label} copied to clipboard.`)
    } catch {
      setErrorMessage(`Unable to copy ${label} to clipboard.`)
    }
  }

  const provenanceLabel: Record<ProjectProvenance, string> = {
    INDEPENDENT: 'Independent',
    MENTORED: 'Mentored',
    CODE_GEN_ASSISTED: 'Code-Gen Assisted',
  }

  return (
    <div
      id="project-studio-workspace"
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
        fontFamily: tokens.fontSans,
        overflow: 'hidden',
      }}
    >
      {/* Header & Workspace Switcher */}
      <div
        style={{
          padding: '14px 24px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgSurface,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 700, letterSpacing: '-0.01em' }}>
            Project Studio
          </h1>
          <div style={{ fontSize: '12px', color: tokens.textSecondary, marginTop: '2px' }}>
            Project discovery, ADRs, execution milestones, and repo walkthroughs.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {projects.length > 0 && (
            <select
              aria-label="Active Project"
              value={selectedProjectId ?? ''}
              onChange={(e) => setSelectedProjectId(e.target.value || null)}
              style={{ ...inputStyle, minWidth: '220px' }}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.status})
                </option>
              ))}
            </select>
          )}

          {(
            [
              ['DISCOVERY', '1. Discovery'],
              ['MENTOR', '2. Design Mentor & ADRs'],
              ['PLAN', '3. Execution & Rescue'],
              ['REPO', '4. Repo Intelligence'],
              ['DEFENSE', '5. Defense & Portfolio'],
            ] as const
          ).map(([tabId, label]) => (
            <button
              key={tabId}
              type="button"
              onClick={() => setActiveTab(tabId)}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: activeTab === tabId ? 700 : 500,
                cursor: 'pointer',
                border:
                  activeTab === tabId
                    ? `1px solid ${tokens.accentBrass}`
                    : `1px solid ${tokens.borderMuted}`,
                backgroundColor: activeTab === tabId ? tokens.accentBrassLight : 'transparent',
                color: activeTab === tabId ? tokens.accentBrass : tokens.textSecondary,
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Banners */}
      {(errorMessage || statusMessage) && (
        <div
          style={{
            padding: '8px 24px',
            backgroundColor: errorMessage ? 'rgba(224, 108, 117, 0.12)' : tokens.accentTelemetryBg,
            borderBottom: `1px solid ${errorMessage ? tokens.accentDanger : tokens.accentTelemetry}`,
            color: errorMessage ? tokens.accentDanger : tokens.accentTelemetry,
            fontSize: '12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{errorMessage || statusMessage}</span>
          <button
            type="button"
            onClick={() => {
              setErrorMessage(null)
              setStatusMessage(null)
            }}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
        <div style={{ maxWidth: '1120px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Project Rescue Banner */}
          {rescueList.length > 0 && (
            <div
              style={{
                ...cardStyle,
                borderColor: tokens.accentBrass,
                backgroundColor: tokens.accentBrassLight,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: tokens.accentBrass }}>
                  PROJECT RESCUE ({rescueList.length} stalled)
                </div>
                <div style={{ fontSize: '13px', marginTop: '2px' }}>
                  <strong>{rescueList[0].projectTitle}:</strong> {rescueList[0].stalledReason}{' '}
                  {rescueList[0].nextManageableAction}
                </div>
              </div>
              <button
                type="button"
                style={btnPrimaryStyle}
                onClick={() => {
                  setSelectedProjectId(rescueList[0].projectId)
                  setActiveTab('PLAN')
                }}
              >
                Open Project
              </button>
            </div>
          )}

          {/* TAB 1: DISCOVERY */}
          {activeTab === 'DISCOVERY' && (
            <>
              <div style={{ ...cardStyle, display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  aria-label="Filter Discipline"
                  value={disciplineFilter}
                  onChange={(e) => setDisciplineFilter(e.target.value)}
                  style={inputStyle}
                >
                  {DISCIPLINES.map((d) => (
                    <option key={d} value={d}>
                      Discipline: {d}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter Difficulty"
                  value={difficultyFilter}
                  onChange={(e) => setDifficultyFilter(e.target.value)}
                  style={inputStyle}
                >
                  <option value="ALL">Difficulty: ALL</option>
                  <option value="BEGINNER">BEGINNER</option>
                  <option value="INTERMEDIATE">INTERMEDIATE</option>
                  <option value="ADVANCED">ADVANCED</option>
                  <option value="RESEARCH">RESEARCH</option>
                </select>

                <select
                  aria-label="Budget Constraint"
                  value={budgetFilter}
                  onChange={(e) => setBudgetFilter(e.target.value as 'FLEXIBLE' | 'ZERO')}
                  style={inputStyle}
                >
                  <option value="FLEXIBLE">Budget: Any</option>
                  <option value="ZERO">Budget: Zero Cost ($0) Only</option>
                </select>
              </div>

              {/* Create Custom Project */}
              <div style={{ ...cardStyle, display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="text"
                  placeholder="Custom project title..."
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  style={{ ...inputStyle, flex: '1 1 200px' }}
                />
                <select
                  value={customDiscipline}
                  onChange={(e) => setCustomDiscipline(e.target.value)}
                  style={inputStyle}
                >
                  {DISCIPLINES.filter((d) => d !== 'ALL').map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Problem statement..."
                  value={customProblem}
                  onChange={(e) => setCustomProblem(e.target.value)}
                  style={{ ...inputStyle, flex: '2 1 260px' }}
                />
                <button type="button" style={btnGhostStyle} onClick={handleCreateCustom}>
                  + Create Custom Project
                </button>
              </div>

              {/* Personalized Dossiers */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: '14px' }}>
                {recommendations.map((rec) => {
                  const d = rec.dossier
                  const chosenVar = selectedVariations[d.id] ?? rec.recommendedVariation
                  return (
                    <div key={d.id} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <span
                          style={{
                            fontSize: '11px',
                            fontFamily: tokens.fontMono,
                            padding: '2px 7px',
                            borderRadius: '4px',
                            backgroundColor: tokens.tagBg,
                            color: tokens.tagText,
                          }}
                        >
                          {d.discipline} · {d.difficulty}
                        </span>
                        <span style={{ fontSize: '11px', color: tokens.accentTelemetry, fontFamily: tokens.fontMono }}>
                          Match {rec.score}
                        </span>
                      </div>

                      <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>{d.title}</h3>
                      <p style={{ margin: 0, fontSize: '12px', color: tokens.textSecondary, lineHeight: 1.5 }}>
                        {d.problem}
                      </p>

                      <div style={{ fontSize: '11px', color: tokens.textMuted }}>
                        <strong>Why:</strong> {rec.reasons[0]}
                      </div>

                      {d.dsaTransferLinks.length > 0 && (
                        <div style={{ fontSize: '11px', color: tokens.accentTelemetry }}>
                          DSA Bridge: {d.dsaTransferLinks.map((l) => l.problemId).join(', ')}{' '}
                          {onNavigateToDsa && (
                            <button
                              type="button"
                              onClick={onNavigateToDsa}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: tokens.accentBrass,
                                textDecoration: 'underline',
                                cursor: 'pointer',
                                fontSize: '11px',
                                padding: 0,
                              }}
                            >
                              Practice in DSA Lab
                            </button>
                          )}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: '6px', marginTop: 'auto', paddingTop: '6px' }}>
                        {(['LEARNING', 'PORTFOLIO', 'AMBITIOUS'] as const).map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setSelectedVariations((prev) => ({ ...prev, [d.id]: v }))}
                            style={{
                              flex: 1,
                              padding: '4px 6px',
                              fontSize: '10px',
                              fontFamily: tokens.fontMono,
                              borderRadius: '4px',
                              cursor: 'pointer',
                              border:
                                chosenVar === v
                                  ? `1px solid ${tokens.accentBrass}`
                                  : `1px solid ${tokens.borderMuted}`,
                              backgroundColor: chosenVar === v ? tokens.accentBrassLight : 'transparent',
                              color: chosenVar === v ? tokens.accentBrass : tokens.textSecondary,
                            }}
                          >
                            {v}
                          </button>
                        ))}
                      </div>

                      <div style={{ fontSize: '11px', color: tokens.textSecondary }}>
                        {d.variations[chosenVar].summary} ({d.variations[chosenVar].estimatedHours[0]}–
                        {d.variations[chosenVar].estimatedHours[1]}h)
                      </div>

                      <button
                        type="button"
                        style={btnPrimaryStyle}
                        onClick={() => handleStartFromDossier(d.id, rec.recommendedVariation)}
                      >
                        Start ({chosenVar})
                      </button>
                    </div>
                  )
                })}
              </div>
            </>
          )}

          {/* TAB 2: ENGINEERING DESIGN MENTOR & ADRs */}
          {activeTab === 'MENTOR' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {!activeProject ? (
                <div style={cardStyle}>Select or create a project from Discovery first.</div>
              ) : (
                <>
                  <div style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: '16px' }}>Engineering Design Mentor</h2>
                      <div style={{ fontSize: '12px', color: tokens.textSecondary }}>
                        10-step problem-aware architecture workflow &amp; Counterfactual Challenges
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <select
                        value={mentorMode}
                        onChange={(e) => setMentorMode(e.target.value as DesignMentorMode)}
                        style={inputStyle}
                      >
                        <option value="MENTORSHIP">Mentorship Mode (Guided)</option>
                        <option value="CONSULTING">Consulting Mode (Direct)</option>
                      </select>
                      <button type="button" style={btnPrimaryStyle} onClick={handleStartMentor}>
                        Start New Mentor Session
                      </button>
                    </div>
                  </div>

                  {activeMentorSession && (
                    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontFamily: tokens.fontMono, fontSize: '12px', color: tokens.accentBrass }}>
                          Step {activeMentorSession.currentStepIndex + 1}/10: {activeMentorSession.currentStep} (
                          {activeMentorSession.mode})
                        </span>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button type="button" style={btnGhostStyle} onClick={() => handleAdvanceMentor(true, false)}>
                            Skip Step
                          </button>
                          <button type="button" style={btnPrimaryStyle} onClick={() => handleAdvanceMentor(false, false)}>
                            Next Step
                          </button>
                          <button type="button" style={btnGhostStyle} onClick={() => handleAdvanceMentor(false, true)}>
                            Record ADR Now
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        placeholder="Users & constraints (comma-separated, e.g., offline-only, zero cost, < 64KB RAM)"
                        value={mentorConstraintsInput}
                        onChange={(e) => setMentorConstraintsInput(e.target.value)}
                        style={inputStyle}
                      />

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
                        {activeMentorSession.viableApproaches.map((ap) => (
                          <div
                            key={ap.id}
                            onClick={() => setMentorChosenApproach(ap.id)}
                            style={{
                              padding: '10px',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              border:
                                (mentorChosenApproach || activeMentorSession.chosenApproachId) === ap.id
                                  ? `1px solid ${tokens.accentBrass}`
                                  : `1px solid ${tokens.borderMuted}`,
                              backgroundColor: tokens.bgMain,
                            }}
                          >
                            <div style={{ fontWeight: 700, fontSize: '13px' }}>{ap.name}</div>
                            <div style={{ fontSize: '12px', color: tokens.textSecondary, marginTop: '4px' }}>
                              {ap.summary}
                            </div>
                            <div style={{ fontSize: '11px', color: tokens.accentTelemetry, marginTop: '6px' }}>
                              {ap.avoidsStackBiasNote}
                            </div>
                          </div>
                        ))}
                      </div>

                      <textarea
                        rows={2}
                        placeholder="Your engineering rationale for choosing this approach..."
                        value={mentorRationale}
                        onChange={(e) => setMentorRationale(e.target.value)}
                        style={inputStyle}
                      />

                      {activeMentorSession.counterfactualPrompt && (
                        <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: tokens.accentBrassLight }}>
                          <div style={{ fontSize: '12px', fontWeight: 700, color: tokens.accentBrass }}>
                            {activeMentorSession.counterfactualPrompt}
                          </div>
                          <textarea
                            rows={2}
                            placeholder="How would you revise your architecture under this counterfactual?"
                            value={mentorCounterfactualResp}
                            onChange={(e) => setMentorCounterfactualResp(e.target.value)}
                            style={{ ...inputStyle, width: '100%', marginTop: '8px' }}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Recorded ADRs */}
                  <div style={cardStyle}>
                    <h3 style={{ margin: '0 0 10px 0', fontSize: '14px' }}>
                      Engineering Decision Memory (ADRs: {adrs.length})
                    </h3>
                    {adrs.length === 0 ? (
                      <div style={{ fontSize: '12px', color: tokens.textMuted }}>No ADRs recorded yet.</div>
                    ) : (
                      adrs.map((adr) => (
                        <div
                          key={adr.id}
                          style={{
                            padding: '10px',
                            border: `1px solid ${tokens.borderMuted}`,
                            borderRadius: '6px',
                            marginBottom: '8px',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                            <div style={{ fontWeight: 700, fontSize: '13px' }}>
                              {adr.title} [{adr.status}]
                            </div>
                            <button
                              type="button"
                              style={btnGhostStyle}
                              onClick={() => setRevisingAdrId(revisingAdrId === adr.id ? null : adr.id)}
                            >
                              {revisingAdrId === adr.id ? 'Cancel' : 'Revise ADR'}
                            </button>
                          </div>
                          <div style={{ fontSize: '12px', color: tokens.textSecondary, marginTop: '4px' }}>
                            Chosen: <strong>{adr.chosenApproach}</strong> — {adr.studentReasoning}
                          </div>
                          {adr.counterfactualRevision && (
                            <div style={{ fontSize: '11px', color: tokens.accentTelemetry, marginTop: '4px' }}>
                              Counterfactual Revision: {adr.counterfactualRevision}
                            </div>
                          )}
                          {adr.revisionHistory.length > 0 && (
                            <div style={{ fontSize: '11px', color: tokens.textMuted, marginTop: '4px' }}>
                              Revisions: {adr.revisionHistory.length} (latest: {adr.revisionHistory[adr.revisionHistory.length - 1]?.trigger})
                            </div>
                          )}
                          {revisingAdrId === adr.id && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                              <input
                                type="text"
                                placeholder="New chosen approach..."
                                value={adrNewApproach}
                                onChange={(e) => setAdrNewApproach(e.target.value)}
                                style={inputStyle}
                              />
                              <input
                                type="text"
                                placeholder="Trigger / constraint change..."
                                value={adrTrigger}
                                onChange={(e) => setAdrTrigger(e.target.value)}
                                style={inputStyle}
                              />
                              <textarea
                                rows={2}
                                placeholder="Reasoning for revising this decision..."
                                value={adrReasoning}
                                onChange={(e) => setAdrReasoning(e.target.value)}
                                style={inputStyle}
                              />
                              <div>
                                <button type="button" style={btnPrimaryStyle} onClick={() => handleReviseAdr(adr.id)}>
                                  Save ADR Revision
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3: EXECUTION & RESCUE */}
          {activeTab === 'PLAN' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {rescueList.length > 0 && (
                <div style={{ ...cardStyle, borderColor: tokens.accentBrass }}>
                  <h3 style={{ margin: '0 0 8px 0', fontSize: '14px', color: tokens.accentBrass }}>
                    Project Rescue ({rescueList.length} stalled)
                  </h3>
                  {rescueList.map((r) => (
                    <div key={r.projectId} style={{ fontSize: '12px', marginBottom: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <div>
                        <strong>{r.projectTitle}</strong> ({r.daysInactive}d inactive): {r.nextManageableAction}
                      </div>
                      <button
                        type="button"
                        style={btnGhostStyle}
                        onClick={() => setSelectedProjectId(r.projectId)}
                      >
                        Resume
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {!activeProject ? (
                <div style={cardStyle}>Select or start a project from Discovery first.</div>
              ) : (
                <>
                  <div style={cardStyle}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <h2 style={{ margin: 0, fontSize: '16px' }}>{activeProject.title}</h2>
                        <div style={{ fontSize: '12px', color: tokens.textSecondary }}>
                          {activeProject.discipline} · {activeProject.difficulty} · {activeProject.variation} · Provenance:{' '}
                          <strong>{provenanceLabel[activeProject.provenance]}</strong>
                        </div>
                      </div>
                      <button type="button" style={btnGhostStyle} onClick={handleDeleteProject}>
                        Delete Project
                      </button>
                    </div>
                    <div style={{ fontSize: '12px', color: tokens.textSecondary, marginTop: '8px' }}>
                      <strong>Testing Strategy:</strong> {activeProject.testingStrategy}
                    </div>
                  </div>

                  <div style={cardStyle}>
                    <h3 style={{ margin: '0 0 10px 0', fontSize: '14px' }}>
                      Milestones (Manual Verification &amp; Evidence Required)
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {activeProject.milestones.map((m) => (
                        <div
                          key={m.id}
                          style={{
                            padding: '10px',
                            border: `1px solid ${tokens.borderMuted}`,
                            borderRadius: '6px',
                            backgroundColor: tokens.bgMain,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: '13px' }}>{m.title}</strong>
                            <span style={{ fontFamily: tokens.fontMono, fontSize: '11px', color: m.status === 'DONE' ? tokens.accentSuccess : tokens.accentBrass }}>
                              {m.status}
                            </span>
                          </div>
                          <div style={{ fontSize: '12px', color: tokens.textSecondary, marginTop: '4px' }}>
                            {m.description}
                          </div>
                          {m.status === 'DONE' ? (
                            <div style={{ fontSize: '11px', color: tokens.accentSuccess, marginTop: '6px' }}>
                              Verified Evidence: {m.evidenceRef} ({m.completedManuallyAt?.slice(0, 10)})
                            </div>
                          ) : (
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '8px', flexWrap: 'wrap' }}>
                              <input
                                type="text"
                                placeholder="Evidence ref (commit hash, test output, file path)..."
                                value={milestoneEvidence[m.id] ?? ''}
                                onChange={(e) =>
                                  setMilestoneEvidence((prev) => ({ ...prev, [m.id]: e.target.value }))
                                }
                                style={{ ...inputStyle, flex: '1 1 220px' }}
                              />
                              <PortolanCheckbox
                                size="sm"
                                accent="success"
                                checked={Boolean(milestoneConfirmed[m.id])}
                                onChange={(checked) =>
                                  setMilestoneConfirmed((prev) => ({ ...prev, [m.id]: checked }))
                                }
                                label={
                                  <span style={{ fontSize: '11px', color: tokens.textSecondary }}>
                                    Manually verified (not AI-only)
                                  </span>
                                }
                              />
                              <button
                                type="button"
                                style={btnPrimaryStyle}
                                onClick={() => handleCompleteMilestone(m.id)}
                              >
                                Complete Milestone
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {activeProject.learningPrerequisites.length > 0 && (
                    <div style={cardStyle}>
                      <h3 style={{ margin: '0 0 8px 0', fontSize: '14px' }}>
                        Theory-to-Project Bridge &amp; Prerequisites
                      </h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {activeProject.learningPrerequisites.map((pre) => (
                          <div key={pre.id} style={{ fontSize: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                            <span>
                              [{pre.status}] {pre.conceptTitle}
                            </span>
                            {pre.dsaProblemId && onNavigateToDsa && (
                              <button type="button" style={btnGhostStyle} onClick={onNavigateToDsa}>
                                Practice in DSA Lab
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeProject.risks.length > 0 && (
                    <div style={cardStyle}>
                      <h3 style={{ margin: '0 0 8px 0', fontSize: '14px' }}>Risk Register</h3>
                      {activeProject.risks.map((risk) => (
                        <div key={risk.id} style={{ fontSize: '12px', color: tokens.textSecondary, marginBottom: '4px' }}>
                          • [{risk.status}] {risk.description} — <em>Mitigation:</em> {risk.mitigation}
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <h3 style={{ margin: 0, fontSize: '14px' }}>Project Retrospective</h3>
                    {activeProject.retrospective && (
                      <div style={{ fontSize: '12px', color: tokens.accentSuccess }}>
                        Recorded ({activeProject.retrospective.recordedAt.slice(0, 10)}): {activeProject.retrospective.architecturalLessons}
                      </div>
                    )}
                    <input
                      type="text"
                      placeholder="What worked well?"
                      value={retroWorked}
                      onChange={(e) => setRetroWorked(e.target.value)}
                      style={inputStyle}
                    />
                    <input
                      type="text"
                      placeholder="What broke or caused friction?"
                      value={retroBroke}
                      onChange={(e) => setRetroBroke(e.target.value)}
                      style={inputStyle}
                    />
                    <input
                      type="text"
                      placeholder="Key architectural lessons?"
                      value={retroLessons}
                      onChange={(e) => setRetroLessons(e.target.value)}
                      style={inputStyle}
                    />
                    <input
                      type="text"
                      placeholder="What would you change next time?"
                      value={retroNextTime}
                      onChange={(e) => setRetroNextTime(e.target.value)}
                      style={inputStyle}
                    />
                    <div>
                      <button type="button" style={btnPrimaryStyle} onClick={handleRecordRetrospective}>
                        Record Retrospective
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 4: REPOSITORY INTELLIGENCE & CODEBASE LEARNING */}
          {activeTab === 'REPO' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {!activeProject ? (
                <div style={cardStyle}>Select or start a project first.</div>
              ) : (
                <>
                  <div style={{ ...cardStyle, display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      placeholder="Local repository directory path (read-only scan)..."
                      value={repoPathInput}
                      onChange={(e) => setRepoPathInput(e.target.value)}
                      style={{ ...inputStyle, flex: '1 1 320px' }}
                    />
                    <button
                      type="button"
                      style={btnPrimaryStyle}
                      disabled={repoScanning}
                      onClick={handleIndexRepo}
                    >
                      {repoScanning ? 'Scanning...' : repoIndex ? 'Re-index Read-Only' : 'Attach & Index Read-Only'}
                    </button>
                    {repoScanning && bridge?.projectsRepoCancel && (
                      <button
                        type="button"
                        style={btnGhostStyle}
                        onClick={() => bridge.projectsRepoCancel?.(activeProject.id)}
                      >
                        Cancel Scan
                      </button>
                    )}
                  </div>

                  {repoIndex && (
                    <>
                      <div style={cardStyle}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <h3 style={{ margin: 0, fontSize: '14px' }}>Repository Facts (Read-Only)</h3>
                          {repoIndex.isStale && (
                            <span style={{ fontSize: '11px', color: tokens.accentDanger, fontWeight: 700 }}>
                              STALE: {repoIndex.staleReason || 'Re-index recommended'}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '12px', color: tokens.textSecondary, marginTop: '6px' }}>
                          Files scanned: {repoIndex.stats.filesScanned} · Secrets skipped: {repoIndex.stats.filesSkippedSecret} · Tests:{' '}
                          {repoIndex.tests.length} · Symbols: {repoIndex.symbols.length}
                          {repoIndex.gitMetadata?.isGitRepo && ` · Git branch: ${repoIndex.gitMetadata.branch ?? 'detached'}`}
                        </div>
                        <div style={{ fontSize: '12px', marginTop: '6px' }}>
                          Languages: {repoIndex.languages.map((l) => `${l.language} (${l.fileCount})`).join(', ') || 'None'}
                        </div>
                        <div style={{ fontSize: '12px', marginTop: '4px' }}>
                          Frameworks:{' '}
                          {repoIndex.frameworks.map((f) => `${f.name} [${f.confidence}]`).join(', ') || 'None detected'}
                        </div>
                      </div>

                      {repoLearnData && (
                        <div style={{ minHeight: '340px' }}>
                          <ResizableSplitPane
                            layoutId="project-repo-split"
                            profileId={profileId}
                            direction="horizontal"
                            defaultRatio={0.52}
                            minPrimaryPx={240}
                            minSecondaryPx={240}
                            primaryLabel="Walkthrough"
                            secondaryLabel="Diagram & Tours"
                            primary={
                              <div style={{ ...cardStyle, marginRight: '8px', height: '100%', boxSizing: 'border-box', overflowY: 'auto' }}>
                                <h3 style={{ margin: '0 0 10px 0', fontSize: '14px' }}>Guided Codebase Walkthrough</h3>
                                {repoLearnData.walkthrough.map((w) => (
                                  <div key={w.questionId} style={{ marginBottom: '10px', paddingBottom: '8px', borderBottom: `1px solid ${tokens.borderHairline}` }}>
                                    <div style={{ fontSize: '12px', fontWeight: 700 }}>
                                      {w.question}{' '}
                                      <span style={{ fontSize: '10px', fontFamily: tokens.fontMono, color: tokens.accentTelemetry }}>
                                        [{w.confidence}]
                                      </span>
                                    </div>
                                    <div style={{ fontSize: '12px', color: tokens.textSecondary, marginTop: '3px' }}>{w.answer}</div>
                                  </div>
                                ))}
                              </div>
                            }
                            secondary={
                              <div style={{ ...cardStyle, marginLeft: '8px', height: '100%', boxSizing: 'border-box', overflowY: 'auto' }}>
                                <h3 style={{ margin: '0 0 8px 0', fontSize: '14px' }}>
                                  Structural Diagram (Mermaid) &amp; .tours/ Export
                                </h3>
                                <pre
                                  style={{
                                    backgroundColor: tokens.codeBg,
                                    border: `1px solid ${tokens.codeBorder}`,
                                    padding: '10px',
                                    borderRadius: '6px',
                                    fontSize: '11px',
                                    fontFamily: tokens.fontMono,
                                    overflowX: 'auto',
                                  }}
                                >
                                  {repoLearnData.mermaidDiagram}
                                </pre>
                                <div style={{ fontSize: '11px', color: tokens.textMuted, marginTop: '8px', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                  <span>
                                    CodeTour steps: {repoLearnData.codeTour.steps.length} · Bounded Brief ready (
                                    {repoLearnData.implementationBrief.markdown.length} chars)
                                  </span>
                                  <button
                                    type="button"
                                    style={btnGhostStyle}
                                    onClick={() =>
                                  handleCopyText(
                                    '.tours/ JSON',
                                    JSON.stringify(repoLearnData.codeTour, null, 2)
                                  )
                                }
                              >
                                Copy .tours/ JSON
                              </button>
                              <button
                                type="button"
                                style={btnGhostStyle}
                                onClick={() =>
                                  handleCopyText(
                                    'Implementation Brief',
                                    repoLearnData.implementationBrief.markdown
                                  )
                                }
                              >
                                Copy Bounded Brief
                              </button>
                            </div>
                          </div>
                            }
                          />
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 5: PROJECT DEFENSE & PORTFOLIO */}
          {activeTab === 'DEFENSE' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {!activeProject ? (
                <div style={cardStyle}>Select or start a project first.</div>
              ) : (
                <>
                  <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <h3 style={{ margin: 0, fontSize: '14px' }}>Grounded Project Defense</h3>
                      <select
                        value={defenseDifficulty}
                        onChange={(e) => setDefenseDifficulty(e.target.value)}
                        style={inputStyle}
                      >
                        <option value="AUTO">Difficulty: Project Default</option>
                        <option value="BEGINNER">Difficulty: BEGINNER</option>
                        <option value="INTERMEDIATE">Difficulty: INTERMEDIATE</option>
                        <option value="ADVANCED">Difficulty: ADVANCED</option>
                        <option value="RESEARCH">Difficulty: RESEARCH</option>
                      </select>
                    </div>
                    <select
                      value={selectedQuestionId}
                      onChange={(e) => setSelectedQuestionId(e.target.value)}
                      style={inputStyle}
                    >
                      {defenseQuestions.map((q) => (
                        <option key={q.id} value={q.id}>
                          [{q.topic} · {q.difficulty}] {q.prompt}
                        </option>
                      ))}
                    </select>
                    {defenseQuestions.find((q) => q.id === selectedQuestionId) && (
                      <div style={{ fontSize: '13px', fontWeight: 600 }}>
                        {defenseQuestions.find((q) => q.id === selectedQuestionId)?.prompt}
                      </div>
                    )}
                    <textarea
                      rows={4}
                      placeholder="Defend your architecture, trade-offs, failure modes, and implementation..."
                      value={defenseAnswer}
                      onChange={(e) => setDefenseAnswer(e.target.value)}
                      style={inputStyle}
                    />
                    <div>
                      <button type="button" style={btnPrimaryStyle} onClick={handleAssessDefense}>
                        Submit Defense Response
                      </button>
                    </div>
                  </div>

                  {assessments.length > 0 && (
                    <div style={cardStyle}>
                      <h3 style={{ margin: '0 0 8px 0', fontSize: '14px' }}>Defense History ({assessments.length})</h3>
                      {assessments.map((a) => (
                        <div key={a.id} style={{ padding: '8px 0', borderBottom: `1px solid ${tokens.borderHairline}`, fontSize: '12px' }}>
                          <strong>{a.topic}</strong> — {a.overallVerdict} (C:{a.conceptualScore} R:{a.reasoningScore} T:{a.tradeoffScore} I:{a.implementationScore} J:{a.independentJudgmentScore})
                          <div style={{ color: tokens.textSecondary }}>{a.feedback}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {portfolioRecord && (
                    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <h3 style={{ margin: 0, fontSize: '14px' }}>
                        Engineering Portfolio Record (Inspectable &amp; Editable)
                      </h3>
                      <div style={{ fontSize: '12px', color: tokens.textSecondary }}>
                        Provenance: <strong>{provenanceLabel[portfolioRecord.provenance]}</strong> · Verified Milestones:{' '}
                        {portfolioRecord.verifiedMilestonesCompleted}/{portfolioRecord.totalMilestones} · ADRs:{' '}
                        {portfolioRecord.adrCount} · Defense Avg: {portfolioRecord.averageDefenseScore ?? 'N/A'}
                      </div>
                      <textarea
                        rows={3}
                        value={portfolioNotes}
                        onChange={(e) => setPortfolioNotes(e.target.value)}
                        placeholder="Editable engineering reflection / portfolio notes..."
                        style={inputStyle}
                      />
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button type="button" style={btnGhostStyle} onClick={handleSavePortfolioNotes}>
                          Save Portfolio Notes
                        </button>
                        <button
                          type="button"
                          style={btnGhostStyle}
                          onClick={() =>
                            handleCopyText(
                              'Portfolio JSON',
                              JSON.stringify(portfolioRecord, null, 2)
                            )
                          }
                        >
                          Export Portfolio JSON
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ProjectStudioWorkspace
