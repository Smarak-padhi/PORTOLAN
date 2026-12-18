import React, { useCallback, useEffect, useState } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import type { PortolanDesktopBridge } from '../../../types.js'
import { PortolanCheckbox } from '../ui/index.js'

export interface RadarWorkspaceProps {
  readonly tokens: FolioThemeTokens
  readonly onNavigateSurface?: (surface: 'DSA' | 'COURSES' | 'PROJECTS' | 'RADAR') => void
}

type RadarTab =
  | 'OPPORTUNITIES'
  | 'READINESS'
  | 'HACKATHON'
  | 'APPLICATIONS'
  | 'SOURCES'
  | 'CAREER'

function getBridge(): PortolanDesktopBridge | undefined {
  return window.portolanDesktop || window.gravitasDesktop
}

const OPPORTUNITY_KINDS = [
  'ALL',
  'HACKATHON',
  'INTERNSHIP',
  'GRADUATE_JOB',
  'RESEARCH_INTERNSHIP',
  'FELLOWSHIP',
  'SCHOLARSHIP',
  'OPEN_SOURCE_PROGRAM',
  'TECHNICAL_COMPETITION',
  'WORKSHOP',
  'CONFERENCE',
  'MENTORSHIP_PROGRAM',
]

const APPLICATION_STATUSES = [
  'DISCOVERED',
  'SAVED',
  'CONSIDERING',
  'PREPARING',
  'APPLIED',
  'INTERVIEWING',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
  'EXPIRED',
  'ARCHIVED',
]

export const RadarWorkspace: React.FC<RadarWorkspaceProps> = ({ tokens, onNavigateSurface }) => {
  const [activeTab, setActiveTab] = useState<RadarTab>('OPPORTUNITIES')
  const [items, setItems] = useState<any[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<any | null>(null)
  const [sources, setSources] = useState<{ config: any; health: any }[]>([])
  const [roadmaps, setRoadmaps] = useState<any[]>([])
  const [careerSeed, setCareerSeed] = useState<any | null>(null)
  const [kindFilter, setKindFilter] = useState('ALL')
  const [eligFilter, setEligFilter] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSyncing, setIsSyncing] = useState(false)

  // Import modals
  const [showImportJson, setShowImportJson] = useState(false)
  const [importJsonText, setImportJsonText] = useState('')
  const [showManualForm, setShowManualForm] = useState(false)
  const [manualTitle, setManualTitle] = useState('')
  const [manualOrg, setManualOrg] = useState('')
  const [manualKind, setManualKind] = useState('HACKATHON')
  const [manualUrl, setManualUrl] = useState('')
  const [manualDeadline, setManualDeadline] = useState('')
  const [manualSkills, setManualSkills] = useState('')
  const [manualSummary, setManualSummary] = useState('')

  // Add source form
  const [srcName, setSrcName] = useState('')
  const [srcKind, setSrcKind] = useState('GREENHOUSE_ATS')
  const [srcUrl, setSrcUrl] = useState('')

  // Application confirmation
  const [confirmSubmitted, setConfirmSubmitted] = useState(false)
  const [appNotes, setAppNotes] = useState('')
  const [exportedText, setExportedText] = useState<string | null>(null)

  const loadOpportunities = useCallback(async () => {
    const bridge = getBridge()
    if (!bridge?.radarListOpportunities) return
    try {
      const res = await bridge.radarListOpportunities({
        kind: kindFilter,
        eligibility: eligFilter,
        search: searchQuery,
      })
      setItems(res?.items ?? [])
      if (!selectedId && res?.items?.length) {
        setSelectedId(res.items[0].opportunity.id)
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load opportunities')
    }
  }, [kindFilter, eligFilter, searchQuery, selectedId])

  const loadDetail = useCallback(async (oppId: string) => {
    const bridge = getBridge()
    if (!bridge?.radarGetOpportunity) return
    try {
      const d = await bridge.radarGetOpportunity(oppId)
      setDetail(d)
      setAppNotes(d?.application?.notes ?? '')
      setConfirmSubmitted(Boolean(d?.application?.confirmedByUser))
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load opportunity detail')
    }
  }, [])

  const loadSources = useCallback(async () => {
    const bridge = getBridge()
    if (!bridge?.radarListSources) return
    try {
      const list = await bridge.radarListSources()
      setSources(list ?? [])
    } catch {}
  }, [])

  const loadRoadmaps = useCallback(async () => {
    const bridge = getBridge()
    if (!bridge?.radarListRoadmaps) return
    try {
      setRoadmaps((await bridge.radarListRoadmaps()) ?? [])
    } catch {}
  }, [])

  const loadCareer = useCallback(async () => {
    const bridge = getBridge()
    if (!bridge?.radarCareerFoundations) return
    try {
      setCareerSeed(await bridge.radarCareerFoundations())
    } catch {}
  }, [])

  useEffect(() => {
    void loadOpportunities()
  }, [loadOpportunities])

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId)
    }
  }, [selectedId, loadDetail])

  useEffect(() => {
    if (activeTab === 'SOURCES') void loadSources()
    if (activeTab === 'READINESS') void loadRoadmaps()
    if (activeTab === 'CAREER') void loadCareer()
  }, [activeTab, loadSources, loadRoadmaps, loadCareer])

  const handleImportJson = async () => {
    const bridge = getBridge()
    if (!bridge?.radarImportEnvelope || !importJsonText.trim()) return
    setErrorMessage(null)
    try {
      const res = await bridge.radarImportEnvelope(importJsonText)
      setStatusMessage(`Imported ${res.addedCount} new, merged ${res.mergedCount} existing.`)
      setShowImportJson(false)
      setImportJsonText('')
      await loadOpportunities()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Envelope import failed')
    }
  }

  const handleManualImport = async () => {
    const bridge = getBridge()
    if (!bridge?.radarImportManual || !manualTitle.trim() || !manualUrl.trim()) return
    setErrorMessage(null)
    try {
      const created = await bridge.radarImportManual({
        title: manualTitle.trim(),
        organizer: manualOrg.trim() || 'Manual Entry',
        kind: manualKind,
        url: manualUrl.trim(),
        deadlineIso: manualDeadline.trim() || undefined,
        requiredSkills: manualSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        summary: manualSummary.trim() || manualTitle.trim(),
      })
      setShowManualForm(false)
      setManualTitle('')
      setManualOrg('')
      setManualUrl('')
      setManualDeadline('')
      setManualSkills('')
      setManualSummary('')
      setSelectedId(created.id)
      setStatusMessage(`Added "${created.sourceFacts.title}".`)
      await loadOpportunities()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Manual import failed')
    }
  }

  const handleExportEnvelope = async () => {
    const bridge = getBridge()
    if (!bridge?.radarExportEnvelope) return
    try {
      const env = await bridge.radarExportEnvelope()
      setExportedText(JSON.stringify(env, null, 2))
      setStatusMessage('Exported RadarFeedEnvelope v2.0 JSON below.')
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Export failed')
    }
  }

  const handleSaveSource = async () => {
    const bridge = getBridge()
    if (!bridge?.radarSaveSource || !srcName.trim() || !srcUrl.trim()) return
    setErrorMessage(null)
    try {
      await bridge.radarSaveSource({
        name: srcName.trim(),
        kind: srcKind,
        url: srcUrl.trim(),
        enabled: true,
      })
      setSrcName('')
      setSrcUrl('')
      setStatusMessage('Source saved and validated against SSRF policy.')
      await loadSources()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save source')
    }
  }

  const handleSyncAll = async () => {
    const bridge = getBridge()
    if (!bridge?.radarSyncSources) return
    setIsSyncing(true)
    setErrorMessage(null)
    try {
      const results = await bridge.radarSyncSources()
      setStatusMessage(`Sync completed across ${results.length} source(s).`)
      await loadSources()
      await loadOpportunities()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sync failed')
    } finally {
      setIsSyncing(false)
    }
  }

  const handleCancelSync = async () => {
    const bridge = getBridge()
    if (!bridge?.radarCancelSync) return
    await bridge.radarCancelSync()
    setIsSyncing(false)
    setStatusMessage('Sync cancelled.')
  }

  const handleUpdateApplication = async (nextStatus: string) => {
    const bridge = getBridge()
    if (!bridge?.radarUpdateApplication || !detail?.opportunity) return
    setErrorMessage(null)
    try {
      await bridge.radarUpdateApplication({
        opportunityId: detail.opportunity.id,
        status: nextStatus,
        confirmedByUser: confirmSubmitted,
        notes: appNotes,
      })
      setStatusMessage(`Application status updated to ${nextStatus}.`)
      await loadDetail(detail.opportunity.id)
      await loadOpportunities()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update application')
    }
  }

  const handleExportIcs = async () => {
    const bridge = getBridge()
    if (!bridge?.radarExportIcs || !detail?.opportunity) return
    try {
      const ics = await bridge.radarExportIcs(detail.opportunity.id)
      setExportedText(ics)
      setStatusMessage('Generated RFC 5545 .ics calendar event below.')
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'ICS export failed')
    }
  }

  const handleBuildRoadmap = async () => {
    const bridge = getBridge()
    if (!bridge?.radarBuildRoadmap || !detail?.opportunity) return
    try {
      await bridge.radarBuildRoadmap({ opportunityId: detail.opportunity.id })
      setStatusMessage('Reverse roadmap generated.')
      await loadRoadmaps()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to build roadmap')
    }
  }

  const handleAdjustMilestoneHours = async (roadmap: any, milestoneId: string, hours: number) => {
    const bridge = getBridge()
    if (!bridge?.radarSaveRoadmap) return
    const updated = {
      ...roadmap,
      milestones: roadmap.milestones.map((m: any) =>
        m.id === milestoneId ? { ...m, userAdjustedHours: Math.max(1, hours) } : m
      ),
    }
    await bridge.radarSaveRoadmap(updated)
    await loadRoadmaps()
  }

  const handleToggleHackChecklist = async (
    field: 'registrationChecklist' | 'teamSkillsChecklist' | 'submissionChecklist' | 'pitchChecklist',
    itemId: string
  ) => {
    const bridge = getBridge()
    if (!bridge?.radarSaveHackathonWorkspace || !detail?.hackathonWorkspace) return
    const ws = detail.hackathonWorkspace
    const updated = {
      ...ws,
      [field]: ws[field].map((i: any) => (i.id === itemId ? { ...i, completed: !i.completed } : i)),
    }
    await bridge.radarSaveHackathonWorkspace(updated)
    await loadDetail(detail.opportunity.id)
  }

  const handleExportHackathonBrief = async () => {
    const bridge = getBridge()
    if (!bridge?.radarExportHackathonBrief || !detail?.opportunity) return
    const md = await bridge.radarExportHackathonBrief(detail.opportunity.id)
    setExportedText(md)
    setStatusMessage('Exported Hackathon Command Center brief below.')
  }

  const cardStyle: React.CSSProperties = {
    backgroundColor: tokens.bgSurface,
    border: `1px solid ${tokens.borderHairline}`,
    borderRadius: '8px',
    padding: '14px',
    marginBottom: '12px',
  }

  const btnStyle = (primary = false): React.CSSProperties => ({
    padding: '6px 12px',
    borderRadius: '6px',
    border: `1px solid ${primary ? tokens.accentBrass : tokens.borderHairline}`,
    backgroundColor: primary ? tokens.accentBrass : tokens.bgElevated,
    color: primary ? '#0B0D0F' : tokens.textPrimary,
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 600,
  })

  const inputStyle: React.CSSProperties = {
    padding: '6px 10px',
    borderRadius: '6px',
    border: `1px solid ${tokens.borderHairline}`,
    backgroundColor: tokens.bgMain,
    color: tokens.textPrimary,
    fontSize: '12px',
    width: '100%',
    boxSizing: 'border-box',
  }

  const badgeStyle = (tone: 'ok' | 'warn' | 'bad' | 'neutral'): React.CSSProperties => {
    const colors = {
      ok: { bg: 'rgba(86, 182, 194, 0.16)', fg: '#56B6C2' },
      warn: { bg: 'rgba(212, 163, 115, 0.16)', fg: '#D4A373' },
      bad: { bg: 'rgba(224, 108, 117, 0.16)', fg: '#E06C75' },
      neutral: { bg: tokens.bgElevated, fg: tokens.textSecondary },
    }[tone]
    return {
      display: 'inline-block',
      padding: '2px 8px',
      borderRadius: '999px',
      fontSize: '11px',
      fontWeight: 600,
      backgroundColor: colors.bg,
      color: colors.fg,
      marginRight: '6px',
    }
  }

  return (
    <div
      id="radar-workspace"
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
      {/* Header */}
      <div
        style={{
          padding: '14px 20px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: tokens.bgSurface,
        }}
      >
        <div>
          <div style={{ fontSize: '16px', fontWeight: 700, letterSpacing: '-0.01em' }}>
            Opportunity Radar & Career Foundations
          </div>
          <div style={{ fontSize: '12px', color: tokens.textSecondary }}>
            Local-first discovery, explainable matching, Hackathon Command Center & provenance-backed prep
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" style={btnStyle()} onClick={() => setShowManualForm((v) => !v)}>
            + Manual Entry
          </button>
          <button type="button" style={btnStyle()} onClick={() => setShowImportJson((v) => !v)}>
            Import Envelope JSON
          </button>
          <button type="button" style={btnStyle()} onClick={() => void handleExportEnvelope()}>
            Export Envelope
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        style={{
          display: 'flex',
          gap: '4px',
          padding: '8px 20px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgSurface,
          overflowX: 'auto',
        }}
      >
        {(
          [
            ['OPPORTUNITIES', 'Opportunities & Match'],
            ['READINESS', 'Readiness & Roadmap'],
            ['HACKATHON', 'Hackathon Command'],
            ['APPLICATIONS', 'Applications & .ics'],
            ['SOURCES', 'Sources & Health'],
            ['CAREER', 'Career Foundations'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            style={{
              ...btnStyle(activeTab === key),
              backgroundColor: activeTab === key ? tokens.accentBrass : 'transparent',
              borderColor: activeTab === key ? tokens.accentBrass : 'transparent',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {(statusMessage || errorMessage) && (
        <div
          style={{
            padding: '8px 20px',
            fontSize: '12px',
            backgroundColor: errorMessage ? 'rgba(224,108,117,0.14)' : 'rgba(86,182,194,0.12)',
            color: errorMessage ? '#E06C75' : '#56B6C2',
            borderBottom: `1px solid ${tokens.borderHairline}`,
            display: 'flex',
            justifyContent: 'space-between',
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

      {/* Import Envelope Modal/Drawer */}
      {showImportJson && (
        <div style={{ ...cardStyle, margin: '12px 20px 0' }}>
          <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '8px' }}>
            Import RadarFeedEnvelope JSON (HACKATHON RADAR v1.0 / Portolan v2.0)
          </div>
          <textarea
            rows={5}
            value={importJsonText}
            onChange={(e) => setImportJsonText(e.target.value)}
            placeholder='{"schemaVersion":"1.0","generatedAt":"...","sourceSystem":"HACKATHON_RADAR","opportunities":[...]}'
            style={{ ...inputStyle, fontFamily: tokens.fontMono, marginBottom: '8px' }}
          />
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" style={btnStyle(true)} onClick={() => void handleImportJson()}>
              Import & Deduplicate
            </button>
            <button type="button" style={btnStyle()} onClick={() => setShowImportJson(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Manual Entry Drawer */}
      {showManualForm && (
        <div style={{ ...cardStyle, margin: '12px 20px 0' }}>
          <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '8px' }}>
            Add Manual Opportunity (Offline-Safe)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginBottom: '8px' }}>
            <input
              placeholder="Title *"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              style={inputStyle}
            />
            <input
              placeholder="Organizer"
              value={manualOrg}
              onChange={(e) => setManualOrg(e.target.value)}
              style={inputStyle}
            />
            <select
              value={manualKind}
              onChange={(e) => setManualKind(e.target.value)}
              style={inputStyle}
            >
              {OPPORTUNITY_KINDS.filter((k) => k !== 'ALL').map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
            <input
              placeholder="Official URL (https://...) *"
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              style={inputStyle}
            />
            <input
              placeholder="Deadline ISO (e.g. 2026-11-15T23:59:00Z)"
              value={manualDeadline}
              onChange={(e) => setManualDeadline(e.target.value)}
              style={inputStyle}
            />
            <input
              placeholder="Required skills (comma-separated)"
              value={manualSkills}
              onChange={(e) => setManualSkills(e.target.value)}
              style={inputStyle}
            />
          </div>
          <textarea
            rows={2}
            placeholder="Summary / notes"
            value={manualSummary}
            onChange={(e) => setManualSummary(e.target.value)}
            style={{ ...inputStyle, marginBottom: '8px' }}
          />
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" style={btnStyle(true)} onClick={() => void handleManualImport()}>
              Save Opportunity
            </button>
            <button type="button" style={btnStyle()} onClick={() => setShowManualForm(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px' }}>
        {activeTab === 'OPPORTUNITIES' && (
          <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: '16px' }}>
            {/* Left: Filter + List */}
            <div>
              <div style={{ ...cardStyle, padding: '10px' }}>
                <input
                  placeholder="Search title, organizer, tag..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ ...inputStyle, marginBottom: '8px' }}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  <select
                    value={kindFilter}
                    onChange={(e) => setKindFilter(e.target.value)}
                    style={inputStyle}
                  >
                    {OPPORTUNITY_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                  <select
                    value={eligFilter}
                    onChange={(e) => setEligFilter(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="ALL">All Eligibility</option>
                    <option value="ELIGIBLE">ELIGIBLE</option>
                    <option value="UNKNOWN_ELIGIBILITY">UNKNOWN_ELIGIBILITY</option>
                    <option value="INELIGIBLE">INELIGIBLE</option>
                  </select>
                </div>
              </div>

              {items.length === 0 ? (
                <div style={cardStyle}>
                  <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                    No opportunities cached yet
                  </div>
                  <div style={{ fontSize: '12px', color: tokens.textSecondary }}>
                    Add a manual entry, import a HACKATHON RADAR JSON envelope, or configure a source in Sources & Health.
                  </div>
                </div>
              ) : (
                items.map(({ opportunity, match, application }) => {
                  const isSelected = opportunity.id === selectedId
                  const eligTone =
                    match.eligibilityStatus === 'ELIGIBLE'
                      ? 'ok'
                      : match.eligibilityStatus === 'UNKNOWN_ELIGIBILITY'
                      ? 'warn'
                      : 'bad'
                  return (
                    <div
                      key={opportunity.id}
                      onClick={() => setSelectedId(opportunity.id)}
                      style={{
                        ...cardStyle,
                        cursor: 'pointer',
                        borderColor: isSelected ? tokens.accentBrass : tokens.borderHairline,
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
                        {opportunity.sourceFacts.title}
                      </div>
                      <div style={{ fontSize: '11px', color: tokens.textSecondary, marginBottom: '6px' }}>
                        {opportunity.sourceFacts.organizer} • {opportunity.sourceFacts.kind}
                      </div>
                      <div>
                        <span style={badgeStyle(eligTone)}>{match.eligibilityStatus}</span>
                        <span style={badgeStyle('neutral')}>Suitability {match.suitabilityScore}/100</span>
                        {opportunity.freshness.isStale && <span style={badgeStyle('warn')}>STALE</span>}
                        {application && <span style={badgeStyle('neutral')}>{application.status}</span>}
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {/* Right: Selected Detail */}
            <div>
              {!detail?.opportunity ? (
                <div style={cardStyle}>Select an opportunity to inspect matching, provenance, and readiness.</div>
              ) : (
                <>
                  <div style={cardStyle}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <h3 style={{ margin: '0 0 4px', fontSize: '16px' }}>
                          {detail.opportunity.sourceFacts.title}
                        </h3>
                        <div style={{ fontSize: '12px', color: tokens.textSecondary }}>
                          {detail.opportunity.sourceFacts.organizer} •{' '}
                          {detail.opportunity.sourceFacts.deadlineIso
                            ? `Deadline: ${detail.opportunity.sourceFacts.deadlineIso}`
                            : 'Deadline: Unspecified'}
                        </div>
                      </div>
                      <span style={badgeStyle('neutral')}>
                        {detail.opportunity.provenance.sourceReferences.length} source(s)
                      </span>
                    </div>
                    <p style={{ fontSize: '13px', lineHeight: 1.5, marginTop: '10px' }}>
                      {detail.opportunity.sourceFacts.summary}
                    </p>
                    <div style={{ fontSize: '12px', color: tokens.textSecondary }}>
                      Official URL:{' '}
                      <span style={{ fontFamily: tokens.fontMono }}>
                        {detail.opportunity.sourceFacts.officialSourceUrl ||
                          detail.opportunity.sourceFacts.canonicalUrl}
                      </span>
                    </div>
                  </div>

                  {/* Trust Warnings */}
                  {detail.opportunity.uncertainty.trustWarnings.length > 0 && (
                    <div style={cardStyle}>
                      <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '6px' }}>
                        Trust & Uncertainty Signals
                      </div>
                      {detail.opportunity.uncertainty.trustWarnings.map((w: any, idx: number) => (
                        <div key={idx} style={{ fontSize: '12px', marginBottom: '4px' }}>
                          <span
                            style={badgeStyle(
                              w.severity === 'CRITICAL' ? 'bad' : w.severity === 'WARNING' ? 'warn' : 'neutral'
                            )}
                          >
                            {w.code}
                          </span>
                          {w.message}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Explainable Match */}
                  <div style={cardStyle}>
                    <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '8px' }}>
                      Explainable Match ({detail.match.eligibilityStatus} • {detail.match.suitabilityScore}/100)
                    </div>
                    {detail.match.exclusionReasons.map((r: string, i: number) => (
                      <div key={i} style={{ fontSize: '12px', color: '#E06C75', marginBottom: '4px' }}>
                        • Exclusion: {r}
                      </div>
                    ))}
                    {detail.match.explainableReasons.map((r: string, i: number) => (
                      <div key={i} style={{ fontSize: '12px', marginBottom: '4px' }}>
                        • {r}
                      </div>
                    ))}
                    {detail.match.supportingEvidence.length > 0 && (
                      <div style={{ marginTop: '8px' }}>
                        <div style={{ fontSize: '11px', fontWeight: 600, color: tokens.textSecondary }}>
                          Supporting Portolan Evidence
                        </div>
                        {detail.match.supportingEvidence.map((ev: any, i: number) => (
                          <div key={i} style={{ fontSize: '12px', marginTop: '3px' }}>
                            <span style={badgeStyle(ev.sourceKind === 'INDEPENDENT_EVIDENCE' ? 'ok' : 'neutral')}>
                              {ev.sourceKind}
                            </span>
                            {ev.detail}
                          </div>
                        ))}
                      </div>
                    )}
                    {detail.match.missingPrerequisites.length > 0 && (
                      <div style={{ marginTop: '8px', fontSize: '12px', color: '#D4A373' }}>
                        Missing prerequisites: {detail.match.missingPrerequisites.join(', ')}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {activeTab === 'READINESS' && (
          <div>
            {detail?.readiness && detail?.sprint ? (
              <div style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14px' }}>
                      Readiness: {detail.opportunity.sourceFacts.title}
                    </div>
                    <div style={{ fontSize: '12px', color: tokens.textSecondary }}>
                      Band: {detail.readiness.readinessBand} ({detail.readiness.readinessScore}/100) —{' '}
                      {detail.readiness.summary}
                    </div>
                  </div>
                  <button type="button" style={btnStyle(true)} onClick={() => void handleBuildRoadmap()}>
                    Generate Reverse Roadmap
                  </button>
                </div>
                <div style={{ marginTop: '12px', fontWeight: 600, fontSize: '13px' }}>
                  Preparation Sprint ({detail.sprint.totalEstimatedHours}h across {detail.sprint.weeksAvailable} wk)
                </div>
                {detail.sprint.tasks.map((t: any) => (
                  <div
                    key={t.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 0',
                      borderBottom: `1px solid ${tokens.borderHairline}`,
                      fontSize: '12px',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        {t.title} ({t.estimatedHours}h)
                      </div>
                      <div style={{ color: tokens.textSecondary }}>{t.rationale}</div>
                    </div>
                    {onNavigateSurface && t.targetSurface !== 'RADAR' && (
                      <button
                        type="button"
                        style={btnStyle()}
                        onClick={() => onNavigateSurface(t.targetSurface)}
                      >
                        Open {t.targetSurface}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div style={cardStyle}>Select an opportunity first to view its readiness & prep sprint.</div>
            )}

            <div style={cardStyle}>
              <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '8px' }}>
                Saved Reverse Roadmaps (Adjustable Effort)
              </div>
              {roadmaps.length === 0 ? (
                <div style={{ fontSize: '12px', color: tokens.textSecondary }}>
                  No reverse roadmaps generated yet.
                </div>
              ) : (
                roadmaps.map((rm) => (
                  <div key={rm.id} style={{ marginBottom: '12px', paddingBottom: '10px', borderBottom: `1px solid ${tokens.borderHairline}` }}>
                    <div style={{ fontWeight: 600, fontSize: '13px' }}>
                      {rm.targetTitle} — Total: {rm.totalEstimatedHours}h ({rm.weeklyAvailableHours}h/wk)
                    </div>
                    {rm.milestones.map((m: any) => (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: '12px',
                          marginTop: '6px',
                        }}
                      >
                        <span>
                          {m.order}. {m.title} [{m.targetSurface}]
                        </span>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          Hours:
                          <input
                            type="number"
                            min={1}
                            value={m.userAdjustedHours ?? m.estimatedHours}
                            onChange={(e) =>
                              void handleAdjustMilestoneHours(rm, m.id, Number(e.target.value) || 1)
                            }
                            style={{ ...inputStyle, width: '64px' }}
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'HACKATHON' && (
          <div>
            {!detail?.hackathonWorkspace ? (
              <div style={cardStyle}>
                Select a HACKATHON opportunity to open its Hackathon Command Center.
              </div>
            ) : (
              <div style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14px' }}>
                      Hackathon Command Center: {detail.opportunity.sourceFacts.title}
                    </div>
                    <div style={{ fontSize: '12px', color: tokens.textSecondary }}>
                      {detail.hackathonWorkspace.eligibilityNotes}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    {onNavigateSurface && (
                      <button
                        type="button"
                        style={btnStyle()}
                        onClick={() => onNavigateSurface('PROJECTS')}
                      >
                        Open Project Studio
                      </button>
                    )}
                    <button
                      type="button"
                      style={btnStyle(true)}
                      onClick={() => void handleExportHackathonBrief()}
                    >
                      Export Brief (.md)
                    </button>
                  </div>
                </div>

                {(
                  [
                    ['registrationChecklist', 'Registration Checklist'],
                    ['teamSkillsChecklist', 'Team Skills Coverage'],
                    ['submissionChecklist', 'Submission Checklist'],
                    ['pitchChecklist', 'Pitch Checklist'],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field} style={{ marginTop: '10px' }}>
                    <div style={{ fontWeight: 600, fontSize: '12px', marginBottom: '4px' }}>{label}</div>
                    {detail.hackathonWorkspace[field].map((item: any) => (
                      <div key={item.id} style={{ marginBottom: '4px' }}>
                        <PortolanCheckbox
                          size="sm"
                          accent="success"
                          checked={item.completed}
                          onChange={() => void handleToggleHackChecklist(field, item.id)}
                          label={<span style={{ fontSize: '12px', color: tokens.textPrimary }}>{item.label}</span>}
                        />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'APPLICATIONS' && (
          <div>
            {!detail?.opportunity ? (
              <div style={cardStyle}>Select an opportunity to manage its application lifecycle & .ics export.</div>
            ) : (
              <div style={cardStyle}>
                <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '8px' }}>
                  Application Tracker: {detail.opportunity.sourceFacts.title}
                </div>
                <div style={{ fontSize: '12px', color: tokens.textSecondary, marginBottom: '10px' }}>
                  Current status: <strong>{detail.application?.status ?? 'DISCOVERED'}</strong>
                </div>
                <div style={{ marginBottom: '10px' }}>
                  <PortolanCheckbox
                    size="sm"
                    accent="brass"
                    checked={confirmSubmitted}
                    onChange={setConfirmSubmitted}
                    label={
                      <span style={{ fontSize: '12px', color: tokens.textPrimary }}>
                        I explicitly confirm submission (required before marking APPLIED — Portolan never auto-submits)
                      </span>
                    }
                  />
                </div>
                <textarea
                  rows={3}
                  placeholder="Application notes..."
                  value={appNotes}
                  onChange={(e) => setAppNotes(e.target.value)}
                  style={{ ...inputStyle, marginBottom: '10px' }}
                />
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
                  {APPLICATION_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      style={btnStyle(detail.application?.status === st)}
                      onClick={() => void handleUpdateApplication(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <button type="button" style={btnStyle(true)} onClick={() => void handleExportIcs()}>
                  Export Deadline Calendar (.ics)
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'SOURCES' && (
          <div>
            <div style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>
                  Configured Opportunity Sources (SSRF-Protected)
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {isSyncing ? (
                    <button type="button" style={btnStyle()} onClick={() => void handleCancelSync()}>
                      Cancel Sync
                    </button>
                  ) : (
                    <button type="button" style={btnStyle(true)} onClick={() => void handleSyncAll()}>
                      Sync Enabled Sources
                    </button>
                  )}
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 180px 1.4fr auto', gap: '8px' }}>
                <input
                  placeholder="Source Name (e.g. Codeforces)"
                  value={srcName}
                  onChange={(e) => setSrcName(e.target.value)}
                  style={inputStyle}
                />
                <select value={srcKind} onChange={(e) => setSrcKind(e.target.value)} style={inputStyle}>
                  <option value="GREENHOUSE_ATS">GREENHOUSE_ATS</option>
                  <option value="LEVER_ATS">LEVER_ATS</option>
                  <option value="ASHBY_ATS">ASHBY_ATS</option>
                  <option value="CODEFORCES_CONTEST">CODEFORCES_CONTEST</option>
                  <option value="HACKATHON_RADAR_ENVELOPE">HACKATHON_RADAR_ENVELOPE</option>
                  <option value="RSS_ATOM_FEED">RSS_ATOM_FEED</option>
                  <option value="JSON_FEED">JSON_FEED</option>
                </select>
                <input
                  placeholder="Public https:// URL"
                  value={srcUrl}
                  onChange={(e) => setSrcUrl(e.target.value)}
                  style={inputStyle}
                />
                <button type="button" style={btnStyle(true)} onClick={() => void handleSaveSource()}>
                  Add Source
                </button>
              </div>
            </div>

            {sources.map(({ config, health }) => (
              <div key={config.id} style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '13px' }}>
                      {config.name} ({config.kind})
                    </div>
                    <div style={{ fontSize: '11px', color: tokens.textSecondary, fontFamily: tokens.fontMono }}>
                      {config.url}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={badgeStyle(
                        health.operationalState === 'ACTIVE_VERIFIED'
                          ? 'ok'
                          : health.operationalState === 'DISABLED'
                          ? 'neutral'
                          : 'warn'
                      )}
                    >
                      {health.operationalState}
                    </span>
                    <button
                      type="button"
                      style={btnStyle()}
                      onClick={async () => {
                        await getBridge()?.radarToggleSource?.(config.id, !config.enabled)
                        await loadSources()
                      }}
                    >
                      {config.enabled ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: '11px', color: tokens.textSecondary, marginTop: '6px' }}>
                  Cached: {health.cachedCount} • Failures: {health.consecutiveFailures}
                  {health.lastError ? ` • Last error: ${health.lastError}` : ''}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'CAREER' && (
          <div>
            {!careerSeed ? (
              <div style={cardStyle}>Loading Career Foundations provenance seed...</div>
            ) : (
              <>
                <div style={cardStyle}>
                  <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '4px' }}>
                    Career Foundations & Resume Vault Provenance (Phase 6 Seed)
                  </div>
                  <div style={{ fontSize: '12px', color: tokens.textSecondary }}>
                    {careerSeed.integrityNotice}
                  </div>
                </div>
                {(
                  [
                    ['verifiedProjectFacts', 'Verified Project Facts', 'ok'],
                    ['demonstratedSkills', 'Independently Demonstrated Skills', 'ok'],
                    ['aiAssistedOrGuidedWork', 'Guided / AI-Assisted Work (Requires Defense)', 'warn'],
                    ['unverifiedClaims', 'Unverified Self-Reported Claims', 'neutral'],
                  ] as const
                ).map(([key, title, tone]) => (
                  <div key={key} style={cardStyle}>
                    <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '6px' }}>{title}</div>
                    {careerSeed[key].length === 0 ? (
                      <div style={{ fontSize: '12px', color: tokens.textSecondary }}>None recorded.</div>
                    ) : (
                      careerSeed[key].map((entry: any) => (
                        <div key={entry.id} style={{ fontSize: '12px', marginBottom: '6px' }}>
                          <span style={badgeStyle(tone)}>{entry.provenance}</span>
                          <strong>{entry.title}</strong> — {entry.evidenceDetail}
                        </div>
                      ))
                    )}
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {exportedText && (
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span style={{ fontWeight: 600, fontSize: '12px' }}>Exported Output</span>
              <button type="button" style={btnStyle()} onClick={() => setExportedText(null)}>
                Close
              </button>
            </div>
            <pre
              style={{
                fontFamily: tokens.fontMono,
                fontSize: '11px',
                whiteSpace: 'pre-wrap',
                margin: 0,
                maxHeight: '260px',
                overflow: 'auto',
              }}
            >
              {exportedText}
            </pre>
          </div>
        )}
      </div>
    </div>
  )
}
