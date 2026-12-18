import React, { useCallback, useEffect, useState } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import type { PortolanDesktopBridge } from '../../../types.js'
import { PortolanCheckbox, ResizableSplitPane } from '../ui/index.js'

export interface CareerWorkspaceProps {
  readonly tokens: FolioThemeTokens
  readonly profileId?: string | null
  readonly onNavigateSurface?: (surface: 'DSA' | 'COURSES' | 'PROJECTS' | 'RADAR' | 'CAREER') => void
}

type CareerTab = 'NAVIGATOR' | 'ROADMAP' | 'RESUME' | 'ALIGNMENT' | 'INTERVIEW'

function getBridge(): PortolanDesktopBridge | undefined {
  return window.portolanDesktop || window.gravitasDesktop
}

const PROVENANCE_BADGES: Record<string, { label: string; color: string }> = {
  VERIFIED_PROJECT: { label: 'Verified Project', color: '#81B29A' },
  DEMONSTRATED_SKILL: { label: 'Demonstrated Skill', color: '#56B6C2' },
  STUDENT_PROVIDED: { label: 'Student Provided', color: '#D4A373' },
  AI_ASSISTED: { label: 'AI-Assisted (Not Mastery)', color: '#E07A5F' },
  UNVERIFIED_CLAIM: { label: 'Unverified Import', color: '#E07A5F' },
}

export const CareerWorkspace: React.FC<CareerWorkspaceProps> = ({ tokens, profileId, onNavigateSurface }) => {
  const [activeTab, setActiveTab] = useState<CareerTab>('NAVIGATOR')
  const [loading, setLoading] = useState(true)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [overview, setOverview] = useState<any | null>(null)
  const [recommendations, setRecommendations] = useState<any[]>([])
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null)
  const [interestsInput, setInterestsInput] = useState('')

  // Roadmap builder state
  const [goalKind, setGoalKind] = useState('INTERNSHIP')
  const [targetTimeline, setTargetTimeline] = useState('6_MONTHS')

  // Resume Vault state
  const [newClaimSection, setNewClaimSection] = useState('EXPERIENCE')
  const [newClaimStatement, setNewClaimStatement] = useState('')
  const [untrustedFormat, setUntrustedFormat] = useState('MARKDOWN')
  const [untrustedRaw, setUntrustedRaw] = useState('')
  const [importPreview, setImportPreview] = useState<any | null>(null)
  const [pdfTemplate, setPdfTemplate] = useState<'classic-technical' | 'compact-engineering'>('classic-technical')
  const [lastExportResult, setLastExportResult] = useState<any | null>(null)
  const [jsonResumePreview, setJsonResumePreview] = useState<string | null>(null)

  // Job Alignment state
  const [selectedOpportunityId, setSelectedOpportunityId] = useState('')
  const [jdRoleTitle, setJdRoleTitle] = useState('')
  const [jdCompanyName, setJdCompanyName] = useState('')
  const [jdText, setJdText] = useState('')
  const [alignmentResult, setAlignmentResult] = useState<any | null>(null)
  const [approvedEntryIds, setApprovedEntryIds] = useState<Record<string, boolean>>({})

  // Interview Lab state
  const [catalog, setCatalog] = useState<any | null>(null)
  const [interviewMode, setInterviewMode] = useState('PROJECT_DEEP_DIVE')
  const [practiceMode, setPracticeMode] = useState<'GUIDED' | 'MOCK' | 'INDEPENDENT_ASSESSMENT'>('GUIDED')
  const [activeSession, setActiveSession] = useState<any | null>(null)
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({})
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('')
  const [selectedSqlExerciseId, setSelectedSqlExerciseId] = useState<string>('')
  const [sqlDraft, setSqlDraft] = useState<string>('')
  const [sqlRunResult, setSqlRunResult] = useState<any | null>(null)

  const refreshAll = useCallback(async () => {
    const bridge = getBridge()
    if (!bridge?.careerOverview) {
      setLoading(false)
      return
    }
    try {
      setErrorMessage(null)
      const [ov, recs, cat] = await Promise.all([
        bridge.careerOverview(),
        bridge.careerRecommendRoles ? bridge.careerRecommendRoles({}) : Promise.resolve([]),
        bridge.careerInterviewCatalog ? bridge.careerInterviewCatalog() : Promise.resolve(null),
      ])
      setOverview(ov)
      setRecommendations(Array.isArray(recs) ? recs : [])
      if (cat) {
        setCatalog(cat)
        if (cat.systemsDesignScenarios?.length > 0) {
          setSelectedScenarioId((prev) => prev || cat.systemsDesignScenarios[0].id)
        }
        if (cat.sqlExercises?.length > 0) {
          setSelectedSqlExerciseId((prev) => {
            if (!prev) {
              setSqlDraft((draft) => draft || 'SELECT 1;')
              return cat.sqlExercises[0].id
            }
            return prev
          })
        }
      }
      if (ov?.roleCatalogue?.length > 0) {
        setSelectedRoleId((prev) => prev || ov.roleCatalogue[0].id)
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to load Career workspace')
    } finally {
      setLoading(false)
    }
  }, [])

  const runAction = useCallback(async (fn: () => Promise<void>) => {
    try {
      setErrorMessage(null)
      await fn()
    } catch (err: any) {
      setErrorMessage(err?.message || 'Operation failed')
    }
  }, [])

  useEffect(() => {
    void refreshAll()
  }, [refreshAll])

  const cardStyle: React.CSSProperties = {
    padding: '14px 16px',
    borderRadius: '8px',
    border: `1px solid ${tokens.borderHairline}`,
    backgroundColor: tokens.bgSurface,
  }

  const btnPrimaryStyle: React.CSSProperties = {
    padding: '7px 12px',
    borderRadius: '6px',
    border: 'none',
    backgroundColor: tokens.accentBrass,
    color: '#101214',
    fontWeight: 600,
    fontSize: '12px',
    cursor: 'pointer',
  }

  const btnSecondaryStyle: React.CSSProperties = {
    padding: '6px 10px',
    borderRadius: '6px',
    border: `1px solid ${tokens.borderMuted}`,
    backgroundColor: tokens.bgMain,
    color: tokens.textPrimary,
    fontSize: '12px',
    cursor: 'pointer',
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 10px',
    borderRadius: '6px',
    border: `1px solid ${tokens.borderMuted}`,
    backgroundColor: tokens.bgMain,
    color: tokens.textPrimary,
    fontFamily: tokens.fontSans,
    fontSize: '12.5px',
    boxSizing: 'border-box',
  }

  const handleRecommendWithInterests = () =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerRecommendRoles) return
      const interests = interestsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      const recs = await bridge.careerRecommendRoles(interests.length > 0 ? { interests } : {})
      setRecommendations(recs)
      setStatusMessage('Updated role recommendations from your exploratory interests and verified evidence.')
    })

  const handleBuildAndSaveRoadmap = (roleId: string) =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerBuildRoadmap || !bridge?.careerSaveRoadmap) return
      const built = await bridge.careerBuildRoadmap({
        roleId,
        goalKind,
        targetTimeline,
      })
      await bridge.careerSaveRoadmap(built)
      setStatusMessage(`Saved personalized roadmap for ${built.goal.targetRoleTitle}.`)
      setActiveTab('ROADMAP')
      await refreshAll()
    })

  const handlePauseResumeRoadmap = (roadmapId: string, action: 'PAUSE' | 'RESUME') =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerPauseResumeRoadmap) return
      await bridge.careerPauseResumeRoadmap(roadmapId, action)
      setStatusMessage(action === 'PAUSE' ? 'Roadmap paused without penalty.' : 'Roadmap resumed.')
      await refreshAll()
    })

  const handleMilestoneStatus = (roadmapId: string, milestoneId: string, status: string) =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerUpdateMilestoneStatus) return
      await bridge.careerUpdateMilestoneStatus(roadmapId, milestoneId, status)
      await refreshAll()
    })

  const handleAddManualClaim = () =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerSaveClaim || !newClaimStatement.trim()) return
      await bridge.careerSaveClaim({
        section: newClaimSection,
        statement: newClaimStatement.trim(),
        provenance: 'STUDENT_PROVIDED',
        verifiedByStudent: true,
      })
      setNewClaimStatement('')
      setStatusMessage('Added student-provided claim to Resume Vault.')
      await refreshAll()
    })

  const handleConfirmClaim = (claimId: string) =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerConfirmClaim) return
      await bridge.careerConfirmClaim(claimId)
      setStatusMessage('Claim confirmed by student.')
      await refreshAll()
    })

  const handleDeleteClaim = (claimId: string) =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerDeleteClaim) return
      await bridge.careerDeleteClaim(claimId)
      setStatusMessage('Claim removed from Resume Vault.')
      await refreshAll()
    })

  const handleImportVerified = () =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerImportVerifiedClaims) return
      const res = await bridge.careerImportVerifiedClaims()
      setStatusMessage(`Imported ${res.importedCount} verified claims (${res.skippedCount} already present).`)
      await refreshAll()
    })

  const handlePreviewUntrusted = () =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerUntrustedPreviewImport || !untrustedRaw.trim()) return
      const preview = await bridge.careerUntrustedPreviewImport(untrustedRaw, untrustedFormat)
      setImportPreview(preview)
      setStatusMessage('Preview generated. Claims are NOT saved until you explicitly confirm them.')
    })

  const handleConfirmImported = () =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerCommitImportedClaims || !importPreview?.extractedClaims?.length) return
      await bridge.careerCommitImportedClaims(importPreview.extractedClaims, true)
      setImportPreview(null)
      setUntrustedRaw('')
      setStatusMessage('Confirmed imported claims saved as STUDENT_PROVIDED.')
      await refreshAll()
    })

  const handleSaveResumeVersion = () =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerSaveResumeVersion) return
      const ver = await bridge.careerSaveResumeVersion({ templateId: pdfTemplate })
      setStatusMessage(`Saved Resume Version ${ver.label}.`)
      await refreshAll()
    })

  const handleExportJsonResume = () =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerExportJsonResume) return
      const data = await bridge.careerExportJsonResume()
      setJsonResumePreview(JSON.stringify(data, null, 2))
      setStatusMessage('Exported JSON Resume preview.')
    })

  const handleExportPdf = () =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerExportPdfResume) return
      const res = await bridge.careerExportPdfResume({ templateId: pdfTemplate })
      setLastExportResult(res)
      setStatusMessage(`PDF exported to ${res.filePath}`)
    })

  const handleAnalyzeAlignment = () =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerAnalyzeJobAlignment) return
      const res = await bridge.careerAnalyzeJobAlignment({
        opportunityId: selectedOpportunityId || undefined,
        roleTitle: jdRoleTitle || undefined,
        companyName: jdCompanyName || undefined,
        jobDescriptionText: jdText || undefined,
      })
      setAlignmentResult(res)
      const initialApproved: Record<string, boolean> = {}
      for (const entry of res.tailoringDiff?.entries || []) {
        initialApproved[entry.claimId] = entry.changed
      }
      setApprovedEntryIds(initialApproved)
      setStatusMessage('Analyzed job alignment against verified claims.')
      await refreshAll()
    })

  const handleApproveTailoring = () =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerApproveTailoringDiff || !alignmentResult?.tailoringDiff) return
      const approvedEntries = (alignmentResult.tailoringDiff.entries || [])
        .filter((e: any) => approvedEntryIds[e.claimId])
        .map((e: any) => ({
          claimId: e.claimId,
          proposedStatement: e.suggestedFraming,
          approved: true,
        }))
      const version = await bridge.careerApproveTailoringDiff({
        roleTitle: alignmentResult.alignment.roleTitle,
        opportunityId: alignmentResult.alignment.opportunityId,
        approvedEntries,
      })
      setStatusMessage(`Saved tailored resume version: ${version.label}`)
      await refreshAll()
    })

  const handleStartInterview = () =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerInterviewStart) return
      const session = await bridge.careerInterviewStart({
        roleId: selectedRoleId || 'backend-engineer',
        mode: interviewMode,
        practiceMode,
        questionCount: 3,
      })
      setActiveSession(session)
      setStatusMessage(`Started ${practiceMode} interview session (${interviewMode}).`)
    })

  const handleSubmitInterviewAnswer = (questionId: string) =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerInterviewSubmitAnswer || !activeSession) return
      const responseText = answerDrafts[questionId] || ''
      if (!responseText.trim()) return
      const res = await bridge.careerInterviewSubmitAnswer({
        sessionId: activeSession.id,
        questionId,
        responseText,
        assistanceLevel: practiceMode === 'GUIDED' ? 1 : 0,
      })
      setActiveSession(res.session)
      setStatusMessage(
        `Evaluated response (${res.feedback.overallScore}/100, evidence: ${res.feedback.recommendedEvidenceLevel}).`
      )
      await refreshAll()
    })

  const handleRunSql = () =>
    runAction(async () => {
      const bridge = getBridge()
      if (!bridge?.careerRunSqlExercise || !selectedSqlExerciseId) return
      const res = await bridge.careerRunSqlExercise(selectedSqlExerciseId, sqlDraft)
      setSqlRunResult(res)
      setStatusMessage(res.result.passed ? 'SQL query passed expected output!' : 'SQL query executed — inspect feedback.')
      await refreshAll()
    })

  const roles: any[] = overview?.roleCatalogue || []
  const selectedRole = roles.find((r) => r.id === selectedRoleId) || roles[0] || null
  const roadmaps: any[] = overview?.roadmaps || []
  const claims: any[] = overview?.claims || []
  const versions: any[] = overview?.versions || []
  const placement = overview?.placementSummary || null
  const opportunities: any[] = overview?.opportunities || []
  const selectedScenario =
    catalog?.systemsDesignScenarios?.find((s: any) => s.id === selectedScenarioId) || null
  const selectedSqlExercise =
    catalog?.sqlExercises?.find((e: any) => e.id === selectedSqlExerciseId) || null

  return (
    <div
      id="career-workspace"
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
      <div style={{ maxWidth: '1080px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>Career &amp; Placement</h1>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: tokens.textMuted }}>
              Role exploration, roadmaps, resume provenance, and interview practice.
            </p>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', borderBottom: `1px solid ${tokens.borderHairline}`, paddingBottom: '10px' }}>
          {(
            [
              ['NAVIGATOR', 'Career Navigator'],
              ['ROADMAP', 'Roadmap & Placement'],
              ['RESUME', 'Resume Vault & PDF'],
              ['ALIGNMENT', 'Job Alignment'],
              ['INTERVIEW', 'Interview Lab'],
            ] as [CareerTab, string][]
          ).map(([tabId, label]) => {
            const active = activeTab === tabId
            return (
              <button
                key={tabId}
                id={`career-tab-${tabId.toLowerCase()}`}
                type="button"
                onClick={() => setActiveTab(tabId)}
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: active ? `1px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderHairline}`,
                  backgroundColor: active ? tokens.bgElevated : tokens.bgSurface,
                  color: active ? tokens.accentBrass : tokens.textSecondary,
                  fontWeight: active ? 600 : 500,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                {label}
              </button>
            )
          })}
        </div>

        {statusMessage && (
          <div style={{ ...cardStyle, borderColor: tokens.accentBrass, fontSize: '12.5px', color: tokens.textPrimary }}>
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div style={{ ...cardStyle, borderColor: tokens.accentDanger, fontSize: '12.5px', color: tokens.accentDanger }}>
            {errorMessage}
          </div>
        )}

        {loading ? (
          <div style={{ fontSize: '13px', color: tokens.textMuted }}>Loading Portolan Career...</div>
        ) : (
          <>
            {/* TAB 1: CAREER NAVIGATOR */}
            {activeTab === 'NAVIGATOR' && (
              <div style={{ minHeight: '520px' }}>
                <ResizableSplitPane
                  layoutId="career-navigator-split"
                  profileId={profileId}
                  direction="horizontal"
                  defaultRatio={0.42}
                  minPrimaryPx={260}
                  minSecondaryPx={320}
                  primaryLabel="Roles"
                  secondaryLabel="Role Details"
                  primary={
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingRight: '10px' }}>
                      <div style={cardStyle}>
                        <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '6px' }}>Exploratory Interests</div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input
                            type="text"
                            placeholder="e.g. distributed systems, embedded, ML"
                            value={interestsInput}
                            onChange={(e) => setInterestsInput(e.target.value)}
                            style={inputStyle}
                          />
                          <button type="button" style={btnSecondaryStyle} onClick={() => void handleRecommendWithInterests()}>
                            Recommend
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {(recommendations.length > 0 ? recommendations.map((r) => ({ ...r.role, _rec: r })) : roles).map(
                          (role: any) => {
                            const active = selectedRole?.id === role.id
                            return (
                              <button
                                key={role.id}
                                type="button"
                                onClick={() => setSelectedRoleId(role.id)}
                                style={{
                                  ...cardStyle,
                                  textAlign: 'left',
                                  cursor: 'pointer',
                                  borderColor: active ? tokens.accentBrass : tokens.borderHairline,
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                  <span style={{ fontWeight: 600, fontSize: '13.5px', color: tokens.textPrimary }}>
                                    {role.title}
                                  </span>
                                  <span style={{ fontSize: '10.5px', fontFamily: tokens.fontMono, color: tokens.accentBrass }}>
                                    {role.domain}
                                  </span>
                                </div>
                                {role._rec?.reasons?.[0] && (
                                  <div style={{ fontSize: '12px', color: tokens.textMuted, marginTop: '4px' }}>
                                    {role._rec.reasons[0]}
                                  </div>
                                )}
                              </button>
                            )
                          }
                        )}
                      </div>
                    </div>
                  }
                  secondary={
                    selectedRole ? (
                      <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '12px', marginLeft: '10px' }}>
                    <div>
                      <div style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass }}>
                        {selectedRole.domain}
                      </div>
                      <h2 style={{ margin: '2px 0 6px', fontSize: '17px' }}>{selectedRole.title}</h2>
                      <p style={{ margin: 0, fontSize: '13px', color: tokens.textSecondary }}>{selectedRole.summary}</p>
                    </div>

                    <div>
                      <div style={{ fontWeight: 600, fontSize: '12.5px', marginBottom: '4px' }}>Beginner-Safe Path</div>
                      <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', color: tokens.textSecondary }}>
                        {selectedRole.beginnerPath?.map((step: string, i: number) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <div style={{ fontWeight: 600, fontSize: '12.5px', marginBottom: '4px' }}>Core Skills &amp; Prerequisites</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {selectedRole.skillRequirements?.map((s: any) => (
                          <span
                            key={s.skillId}
                            style={{
                              fontSize: '11px',
                              padding: '3px 8px',
                              borderRadius: '4px',
                              border: `1px solid ${tokens.borderMuted}`,
                              color: tokens.textSecondary,
                            }}
                          >
                            {s.skillName} ({s.importance})
                          </span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontWeight: 600, fontSize: '12.5px', marginBottom: '4px' }}>Market Uncertainties</div>
                      <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12px', color: tokens.textMuted }}>
                        {selectedRole.regionalMarketUncertainties?.map((note: string, i: number) => (
                          <li key={i}>{note}</li>
                        ))}
                      </ul>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', paddingTop: '8px', borderTop: `1px solid ${tokens.borderHairline}` }}>
                      <select value={goalKind} onChange={(e) => setGoalKind(e.target.value)} style={{ ...inputStyle, width: 'auto' }}>
                        <option value="EXPLORATION">Exploration</option>
                        <option value="INTERNSHIP">Internship</option>
                        <option value="GRADUATE_ROLE">Graduate Role</option>
                        <option value="RESEARCH">Research</option>
                        <option value="SKILL_FOUNDATION">Skill Foundation</option>
                      </select>
                      <select value={targetTimeline} onChange={(e) => setTargetTimeline(e.target.value)} style={{ ...inputStyle, width: 'auto' }}>
                        <option value="3_MONTHS">3 Months</option>
                        <option value="6_MONTHS">6 Months</option>
                        <option value="12_MONTHS">12 Months</option>
                        <option value="FLEXIBLE">Flexible</option>
                      </select>
                      <button
                        type="button"
                        style={btnPrimaryStyle}
                        onClick={() => void handleBuildAndSaveRoadmap(selectedRole.id)}
                      >
                        Build &amp; Save Personalized Roadmap
                      </button>
                    </div>
                  </div>
                    ) : (
                      <div style={{ ...cardStyle, marginLeft: '10px', color: tokens.textMuted }}>
                        Select a role to view its beginner-safe path and skills.
                      </div>
                    )
                  }
                />
              </div>
            )}

            {/* TAB 2: ROADMAP & PLACEMENT */}
            {activeTab === 'ROADMAP' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {placement &&
                  (placement.activeGoalCount > 0 ||
                    placement.latestResumeVersionCount > 0 ||
                    placement.completedInterviewCount > 0 ||
                    placement.averageIndependentScore !== null) && (
                  <div style={{ ...cardStyle, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
                    <div>
                      <div style={{ fontSize: '11px', color: tokens.textMuted }}>Active Goals</div>
                      <div style={{ fontSize: '18px', fontWeight: 700 }}>{placement.activeGoalCount}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', color: tokens.textMuted }}>Resume Versions</div>
                      <div style={{ fontSize: '18px', fontWeight: 700 }}>{placement.latestResumeVersionCount}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', color: tokens.textMuted }}>Completed Interviews</div>
                      <div style={{ fontSize: '18px', fontWeight: 700 }}>{placement.completedInterviewCount}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', color: tokens.textMuted }}>Avg Independent Score</div>
                      <div style={{ fontSize: '18px', fontWeight: 700, color: tokens.accentTelemetry }}>
                        {placement.averageIndependentScore !== null ? `${placement.averageIndependentScore}%` : 'N/A'}
                      </div>
                    </div>
                  </div>
                )}

                {roadmaps.length === 0 ? (
                  <div style={cardStyle}>
                    No saved career roadmaps yet. Select a role in <strong>Career Navigator</strong> to build one.
                  </div>
                ) : (
                  roadmaps.map((rm: any) => (
                    <div key={rm.id} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '15px' }}>{rm.roleTitle}</div>
                          <div style={{ fontSize: '12px', color: tokens.textMuted }}>
                            Status: {rm.status} · {rm.weeklyHours}h/week · ~{rm.estimatedTotalWeeks} weeks
                          </div>
                        </div>
                        <button
                          type="button"
                          style={btnSecondaryStyle}
                          onClick={() => void handlePauseResumeRoadmap(rm.id, rm.status === 'PAUSED' ? 'RESUME' : 'PAUSE')}
                        >
                          {rm.status === 'PAUSED' ? 'Resume Roadmap' : 'Pause Roadmap'}
                        </button>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {rm.milestones?.map((ms: any) => (
                          <div
                            key={ms.id}
                            style={{
                              padding: '10px 12px',
                              borderRadius: '6px',
                              border: `1px solid ${tokens.borderHairline}`,
                              backgroundColor: tokens.bgMain,
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '10px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <div style={{ flex: 1 }}>
                              <div style={{ fontWeight: 600, fontSize: '13px' }}>{ms.title}</div>
                              <div style={{ fontSize: '12px', color: tokens.textMuted }}>{ms.rationale}</div>
                            </div>
                            <select
                              value={ms.status}
                              onChange={(e) => void handleMilestoneStatus(rm.id, ms.id, e.target.value)}
                              style={{ ...inputStyle, width: 'auto' }}
                            >
                              <option value="PENDING">PENDING</option>
                              <option value="IN_PROGRESS">IN_PROGRESS</option>
                              <option value="COMPLETED">COMPLETED</option>
                              <option value="PAUSED">PAUSED</option>
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 3: RESUME VAULT & PDF */}
            {activeTab === 'RESUME' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button type="button" style={btnPrimaryStyle} onClick={() => void handleImportVerified()}>
                      Import Verified Projects &amp; Evidence
                    </button>
                    <button type="button" style={btnSecondaryStyle} onClick={() => void handleSaveResumeVersion()}>
                      Save Snapshot Version ({versions.length})
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <select
                      value={pdfTemplate}
                      onChange={(e) => setPdfTemplate(e.target.value as any)}
                      style={{ ...inputStyle, width: 'auto' }}
                    >
                      <option value="classic-technical">Classic Technical</option>
                      <option value="compact-engineering">Compact Engineering</option>
                    </select>
                    <button type="button" style={btnSecondaryStyle} onClick={() => void handleExportJsonResume()}>
                      Export JSON Resume
                    </button>
                    <button type="button" style={btnPrimaryStyle} onClick={() => void handleExportPdf()}>
                      Export Local PDF
                    </button>
                  </div>
                </div>

                {lastExportResult && (
                  <div style={{ ...cardStyle, fontSize: '12.5px' }}>
                    <div>
                      <strong>PDF Exported:</strong> {lastExportResult.filePath} ({lastExportResult.byteLength} bytes)
                    </div>
                    <div style={{ color: lastExportResult.verification?.hasSelectableText ? '#81B29A' : '#E07A5F' }}>
                      Selectable text verified: {String(Boolean(lastExportResult.verification?.hasSelectableText))} (
                      {lastExportResult.verification?.pageCount ?? 0} page(s))
                    </div>
                  </div>
                )}

                {jsonResumePreview && (
                  <pre
                    style={{
                      ...cardStyle,
                      fontFamily: tokens.fontMono,
                      fontSize: '11.5px',
                      maxHeight: '220px',
                      overflowY: 'auto',
                      margin: 0,
                    }}
                  >
                    {jsonResumePreview}
                  </pre>
                )}

                {/* Add manual claim */}
                <div style={{ ...cardStyle, display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <select value={newClaimSection} onChange={(e) => setNewClaimSection(e.target.value)} style={{ ...inputStyle, width: '150px' }}>
                    <option value="SUMMARY">SUMMARY</option>
                    <option value="EXPERIENCE">EXPERIENCE</option>
                    <option value="PROJECT">PROJECT</option>
                    <option value="SKILL">SKILL</option>
                    <option value="EDUCATION">EDUCATION</option>
                    <option value="ACHIEVEMENT">ACHIEVEMENT</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Add a truthful student-provided resume bullet..."
                    value={newClaimStatement}
                    onChange={(e) => setNewClaimStatement(e.target.value)}
                    style={{ ...inputStyle, flex: 1, minWidth: '240px' }}
                  />
                  <button type="button" style={btnSecondaryStyle} onClick={() => void handleAddManualClaim()}>
                    Add Claim
                  </button>
                </div>

                {/* Claims list */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {claims.map((c: any) => {
                    const badge = PROVENANCE_BADGES[c.provenance] || { label: c.provenance, color: tokens.textMuted }
                    return (
                      <div key={c.id} style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px' }}>
                            <span style={{ fontSize: '10.5px', fontFamily: tokens.fontMono, color: badge.color }}>
                              [{badge.label}]
                            </span>
                            <span style={{ fontSize: '10.5px', color: tokens.textMuted }}>{c.section}</span>
                          </div>
                          <div style={{ fontSize: '13px' }}>{c.statement}</div>
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          {!c.verifiedByStudent && (
                            <button
                              type="button"
                              style={btnSecondaryStyle}
                              onClick={() => void handleConfirmClaim(c.id)}
                            >
                              Confirm
                            </button>
                          )}
                          <button
                            type="button"
                            style={btnSecondaryStyle}
                            onClick={() => void handleDeleteClaim(c.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Untrusted Resume Import Preview */}
                <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontWeight: 600, fontSize: '13px' }}>Import Untrusted Resume (Preview &amp; Confirm Gate)</div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <select value={untrustedFormat} onChange={(e) => setUntrustedFormat(e.target.value)} style={{ ...inputStyle, width: '180px' }}>
                      <option value="MARKDOWN">Markdown</option>
                      <option value="PLAIN_TEXT">Plain Text</option>
                      <option value="JSON_RESUME">JSON Resume</option>
                    </select>
                    <button type="button" style={btnSecondaryStyle} onClick={() => void handlePreviewUntrusted()}>
                      Parse Preview (No Auto-Save)
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    placeholder="Paste existing resume text, Markdown, or JSON Resume..."
                    value={untrustedRaw}
                    onChange={(e) => setUntrustedRaw(e.target.value)}
                    style={inputStyle}
                  />
                  {importPreview && (
                    <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: tokens.bgMain, border: `1px solid ${tokens.accentBrass}` }}>
                      <div style={{ fontSize: '12px', marginBottom: '6px' }}>
                        Extracted {importPreview.extractedClaims?.length ?? 0} unverified claims. Warnings:{' '}
                        {importPreview.warnings?.join(' ') || 'None'}
                      </div>
                      <button type="button" style={btnPrimaryStyle} onClick={() => void handleConfirmImported()}>
                        Confirm &amp; Save Extracted Claims as Student-Provided
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: JOB ALIGNMENT */}
            {activeTab === 'ALIGNMENT' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontWeight: 600, fontSize: '13.5px' }}>Analyze Job Description or Radar Opportunity</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px' }}>
                    <select
                      value={selectedOpportunityId}
                      onChange={(e) => setSelectedOpportunityId(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="">-- Optional: Pick Radar Opportunity --</option>
                      {opportunities.map((o: any) => (
                        <option key={o.id} value={o.id}>
                          {o.sourceFacts?.title} ({o.sourceFacts?.organizer})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Role Title"
                      value={jdRoleTitle}
                      onChange={(e) => setJdRoleTitle(e.target.value)}
                      style={inputStyle}
                    />
                    <input
                      type="text"
                      placeholder="Company Name"
                      value={jdCompanyName}
                      onChange={(e) => setJdCompanyName(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <textarea
                    rows={5}
                    placeholder="Paste job description requirements..."
                    value={jdText}
                    onChange={(e) => setJdText(e.target.value)}
                    style={inputStyle}
                  />
                  <div>
                    <button type="button" style={btnPrimaryStyle} onClick={() => void handleAnalyzeAlignment()}>
                      Analyze Alignment &amp; Tailoring Diff
                    </button>
                  </div>
                </div>

                {alignmentResult?.alignment && (
                  <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ fontWeight: 700, fontSize: '14px' }}>{alignmentResult.alignment.honestSummary}</div>
                    <div>
                      <strong>Genuine Gaps ({alignmentResult.alignment.genuineGaps?.length ?? 0}):</strong>
                      <ul style={{ margin: '4px 0 0', paddingLeft: '18px', fontSize: '12.5px', color: tokens.textSecondary }}>
                        {alignmentResult.alignment.genuineGaps?.map((g: any, i: number) => (
                          <li key={i}>
                            [{g.severity}] {g.requirement} — {g.suggestedAction}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {alignmentResult.tailoringDiff?.entries?.length > 0 && (
                      <div>
                        <strong>Inspectable Tailoring Diff (Zero Invented Claims):</strong>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                          {alignmentResult.tailoringDiff.entries.map((entry: any) => (
                            <div
                              key={entry.claimId}
                              style={{
                                display: 'flex',
                                gap: '8px',
                                alignItems: 'flex-start',
                                padding: '8px',
                                borderRadius: '6px',
                                backgroundColor: tokens.bgMain,
                                border: `1px solid ${tokens.borderHairline}`,
                                fontSize: '12px',
                              }}
                            >
                              <PortolanCheckbox
                                size="sm"
                                accent="brass"
                                checked={Boolean(approvedEntryIds[entry.claimId])}
                                ariaLabel={`Approve tailoring suggestion for ${entry.suggestedFraming}`}
                                onChange={(checked) =>
                                  setApprovedEntryIds((prev) => ({
                                    ...prev,
                                    [entry.claimId]: checked,
                                  }))
                                }
                              />
                              <div>
                                <div>{entry.suggestedFraming}</div>
                                <div style={{ color: tokens.textMuted }}>{entry.rationale}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          style={{ ...btnPrimaryStyle, marginTop: '8px' }}
                          onClick={() => void handleApproveTailoring()}
                        >
                          Approve Selected Diffs &amp; Save Tailored Resume Version
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: INTERVIEW LAB */}
            {activeTab === 'INTERVIEW' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ ...cardStyle, display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <select
                    value={interviewMode}
                    onChange={(e) => setInterviewMode(e.target.value)}
                    style={{ ...inputStyle, width: 'auto' }}
                  >
                    {(catalog?.modes || ['PROJECT_DEEP_DIVE']).map((m: string) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={practiceMode}
                    onChange={(e) => setPracticeMode(e.target.value as any)}
                    style={{ ...inputStyle, width: 'auto' }}
                  >
                    <option value="GUIDED">GUIDED (No Mastery Promotion)</option>
                    <option value="MOCK">MOCK</option>
                    <option value="INDEPENDENT_ASSESSMENT">INDEPENDENT_ASSESSMENT</option>
                  </select>
                  <button type="button" style={btnPrimaryStyle} onClick={() => void handleStartInterview()}>
                    Start Interview Session
                  </button>
                </div>

                {activeSession && (
                  <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ fontWeight: 700, fontSize: '14px' }}>
                      Active Session: {activeSession.mode} ({activeSession.practiceMode})
                    </div>
                    {activeSession.questions?.map((q: any) => {
                      const fb = activeSession.feedbacks?.find((f: any) => f.questionId === q.id)
                      return (
                        <div key={q.id} style={{ padding: '10px', borderRadius: '6px', backgroundColor: tokens.bgMain, border: `1px solid ${tokens.borderHairline}` }}>
                          <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '6px' }}>{q.prompt}</div>
                          <textarea
                            rows={3}
                            placeholder="Write your response..."
                            value={answerDrafts[q.id] || ''}
                            onChange={(e) => setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                            style={inputStyle}
                          />
                          <div style={{ marginTop: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <button type="button" style={btnSecondaryStyle} onClick={() => void handleSubmitInterviewAnswer(q.id)}>
                              Submit Answer
                            </button>
                            {fb && (
                              <span style={{ fontSize: '12px', color: '#56B6C2' }}>
                                Score: {fb.overallScore}/100 · Evidence: {fb.recommendedEvidenceLevel}
                              </span>
                            )}
                          </div>
                          {fb && (
                            <div style={{ marginTop: '8px', fontSize: '12px', color: tokens.textSecondary, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              {fb.strengths?.length > 0 && (
                                <div>
                                  <strong style={{ color: '#81B29A' }}>Strengths:</strong> {fb.strengths.join(' ')}
                                </div>
                              )}
                              {fb.gaps?.length > 0 && (
                                <div>
                                  <strong style={{ color: '#E07A5F' }}>Gaps:</strong> {fb.gaps.join(' ')}
                                </div>
                              )}
                              {fb.nextSteps?.length > 0 && (
                                <div>
                                  <strong>Next Steps:</strong> {fb.nextSteps.join(' ')}
                                </div>
                              )}
                              {fb.integrityAudit?.flags?.length > 0 && (
                                <div style={{ color: '#E07A5F' }}>
                                  <strong>Integrity Audit:</strong> {fb.integrityAudit.flags.join(' ')}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* Systems Design Counterfactuals */}
                {catalog?.systemsDesignScenarios?.length > 0 && (
                  <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontWeight: 600, fontSize: '13.5px' }}>Systems Design Counterfactuals</div>
                    <select
                      value={selectedScenarioId}
                      onChange={(e) => setSelectedScenarioId(e.target.value)}
                      style={inputStyle}
                    >
                      {catalog.systemsDesignScenarios.map((s: any) => (
                        <option key={s.id} value={s.id}>
                          {s.title} ({s.difficulty})
                        </option>
                      ))}
                    </select>
                    {selectedScenario && (
                      <div style={{ fontSize: '12.5px', color: tokens.textSecondary }}>
                        <p style={{ margin: '4px 0' }}>{selectedScenario.prompt}</p>
                        <div>
                          <strong>Counterfactuals:</strong>
                          <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
                            {selectedScenario.counterfactuals?.map((cf: any, i: number) => (
                              <li key={i}>
                                <strong>{cf.constraintChange}:</strong> {cf.architecturalImpact}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Local SQL Practice Runner */}
                {catalog?.sqlExercises?.length > 0 && (
                  <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontWeight: 600, fontSize: '13.5px' }}>Local SQL Practice Runner (Read-Only Sandbox)</div>
                    <select
                      value={selectedSqlExerciseId}
                      onChange={(e) => setSelectedSqlExerciseId(e.target.value)}
                      style={inputStyle}
                    >
                      {catalog.sqlExercises.map((ex: any) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.title} ({ex.difficulty})
                        </option>
                      ))}
                    </select>
                    {selectedSqlExercise && (
                      <div style={{ fontSize: '12.5px', color: tokens.textSecondary }}>{selectedSqlExercise.prompt}</div>
                    )}
                    <textarea
                      rows={4}
                      value={sqlDraft}
                      onChange={(e) => setSqlDraft(e.target.value)}
                      style={{ ...inputStyle, fontFamily: tokens.fontMono }}
                    />
                    <div>
                      <button type="button" style={btnPrimaryStyle} onClick={() => void handleRunSql()}>
                        Run SQL Query
                      </button>
                    </div>
                    {sqlRunResult && (
                      <div style={{ fontSize: '12px', color: sqlRunResult.result?.passed ? '#81B29A' : '#E07A5F' }}>
                        {sqlRunResult.result?.passed
                          ? `Passed (${sqlRunResult.result.rowCount} rows)`
                          : sqlRunResult.result?.error || sqlRunResult.result?.feedbackNotes?.join(' ')}
                      </div>
                    )}
                  </div>
                )}

                {/* Interview & SQL Practice History */}
                {(overview?.interviewSessions?.length > 0 || overview?.sqlAttempts?.length > 0) && (
                  <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontWeight: 600, fontSize: '13.5px' }}>Interview &amp; SQL Practice History</div>
                    {overview?.interviewSessions?.slice(0, 5).map((s: any) => (
                      <div key={s.id} style={{ fontSize: '12px', color: tokens.textSecondary }}>
                        <strong>{s.mode}</strong> ({s.practiceMode}) — {s.feedbacks?.length ?? 0}/{s.questions?.length ?? 0} answered ·{' '}
                        {s.completedAt ? 'Completed' : 'In Progress'}
                      </div>
                    ))}
                    {overview?.sqlAttempts?.slice(0, 5).map((a: any) => (
                      <div key={a.id} style={{ fontSize: '12px', color: a.passed ? '#81B29A' : '#E07A5F' }}>
                        SQL [{a.exerciseId}]: {a.passed ? 'PASS' : 'FAIL'} ({a.rowCount} rows)
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
