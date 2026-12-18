import React, { useCallback, useEffect, useState } from 'react'
import type {
  DiscoveredResourceItem,
  ResourceImportPreview,
  ResourceSourceKind,
  SyllabusImportPreview,
  UnitStudySequence,
  UniversitySyllabus,
} from '@portolan/domain'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { PortolanCheckbox, ResizableSplitPane } from '../ui/index.js'

interface AcademicIntelligencePanelProps {
  readonly tokens: FolioThemeTokens
  readonly courses: readonly { id: string; code: string; title: string }[]
  readonly profileId?: string | null
}

export const AcademicIntelligencePanel: React.FC<AcademicIntelligencePanelProps> = ({
  tokens,
  courses,
  profileId,
}) => {
  const [subTab, setSubTab] = useState<'SYLLABUS' | 'NAVIGATOR'>('SYLLABUS')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  const [courseCode, setCourseCode] = useState('')
  const [courseName, setCourseName] = useState('')
  const [university, setUniversity] = useState('')
  const [semester, setSemester] = useState('')
  const [rawSyllabus, setRawSyllabus] = useState('')
  const [syllabusPreview, setSyllabusPreview] = useState<SyllabusImportPreview | null>(null)
  const [savedSyllabi, setSavedSyllabi] = useState<UniversitySyllabus[]>([])
  const [unitPlan, setUnitPlan] = useState<UnitStudySequence | null>(null)

  const [sourceKind, setSourceKind] = useState<ResourceSourceKind>('LOCAL_DIR')
  const [targetInput, setTargetInput] = useState('')
  const [selectedCourseId, setSelectedCourseId] = useState('')
  const [discovering, setDiscovering] = useState(false)
  const [resourcePreview, setResourcePreview] = useState<ResourceImportPreview | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [savedResources, setSavedResources] = useState<DiscoveredResourceItem[]>([])
  const [gdriveStatus, setGdriveStatus] = useState<{
    connected: boolean
    scope: string
    accountHint?: string
    liveAuthorized: boolean
  } | null>(null)

  const api = typeof window !== 'undefined' ? (window as any).portolanDesktop : undefined

  const loadAcademicData = useCallback(async () => {
    if (!api?.academicListSyllabi) return
    try {
      const [syl, res, gd] = await Promise.all([
        api.academicListSyllabi(),
        api.academicListResources(),
        api.academicGdriveStatus(),
      ])
      setSavedSyllabi(syl || [])
      setSavedResources(res || [])
      setGdriveStatus(gd || null)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load academic intelligence data.')
    }
  }, [api])

  useEffect(() => {
    void loadAcademicData()
  }, [loadAcademicData])

  const handleParseSyllabus = async () => {
    if (!api?.academicParseSyllabusPreview) return
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const preview = await api.academicParseSyllabusPreview({
        rawText: rawSyllabus,
        courseCode: courseCode.trim() || undefined,
        courseName: courseName.trim() || undefined,
        university: university.trim() || undefined,
        semester: semester.trim() || undefined,
      })
      setSyllabusPreview(preview)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Syllabus parsing failed.')
    }
  }

  const handleSaveSyllabus = async () => {
    if (!api?.academicSaveSyllabus || !syllabusPreview) return
    setErrorMsg(null)
    try {
      await api.academicSaveSyllabus(syllabusPreview.syllabus)
      setStatusMsg(`Saved syllabus "${syllabusPreview.syllabus.courseCode || ''} ${syllabusPreview.syllabus.courseTitle}".`)
      setSyllabusPreview(null)
      await loadAcademicData()
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save syllabus.')
    }
  }

  const handleBuildUnitPlan = async (syllabusId: string, unitNumber: number) => {
    if (!api?.academicBuildUnitPlan) return
    setErrorMsg(null)
    try {
      const plan = await api.academicBuildUnitPlan(syllabusId, unitNumber)
      setUnitPlan(plan)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to generate unit study sequence.')
    }
  }

  const handleDiscoverResources = async () => {
    if (!api?.academicDiscoverResources) return
    setErrorMsg(null)
    setStatusMsg(null)
    setDiscovering(true)
    try {
      const preview: ResourceImportPreview = await api.academicDiscoverResources({
        discoveryId: 'ui_discovery',
        sourceKind,
        target: targetInput,
      })
      setResourcePreview(preview)
      setSelectedIds(
        new Set(
          preview.items
            .filter((it) => it.accessPermission !== 'RESTRICTED')
            .map((it) => it.id)
        )
      )
    } catch (err: any) {
      setErrorMsg(err?.message || 'Resource discovery failed.')
    } finally {
      setDiscovering(false)
    }
  }

  const handleCancelDiscovery = async () => {
    if (!api?.academicCancelDiscovery) return
    await api.academicCancelDiscovery('ui_discovery')
    setDiscovering(false)
    setStatusMsg('Discovery cancelled.')
  }

  const handleApproveResources = async () => {
    if (!api?.academicApproveResources || !resourcePreview) return
    setErrorMsg(null)
    try {
      const chosen = resourcePreview.items.filter((it) => selectedIds.has(it.id))
      const res = await api.academicApproveResources({
        items: chosen,
        courseId: selectedCourseId || undefined,
        indexLocalFiles: true,
      })
      setStatusMsg(`Imported ${res.saved.length} resource(s) (${res.duplicateCount} duplicate(s) skipped).`)
      setResourcePreview(null)
      await loadAcademicData()
    } catch (err: any) {
      setErrorMsg(err?.message || 'Resource approval failed.')
    }
  }

  const togglePreviewItem = (itemId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(itemId)) next.delete(itemId)
      else next.add(itemId)
      return next
    })
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '6px 9px',
    borderRadius: '6px',
    border: `1px solid ${tokens.borderHairline}`,
    backgroundColor: tokens.bgMain,
    color: tokens.textPrimary,
    fontSize: '12px',
    boxSizing: 'border-box',
  }

  const btnStyle: React.CSSProperties = {
    padding: '6px 12px',
    borderRadius: '6px',
    border: `1px solid ${tokens.borderHairline}`,
    backgroundColor: tokens.bgElevated,
    color: tokens.textPrimary,
    cursor: 'pointer',
    fontSize: '12px',
  }

  return (
    <section
      data-testid="academic-intelligence-panel"
      style={{
        marginBottom: '24px',
        padding: '16px',
        borderRadius: '8px',
        border: `1px solid ${tokens.borderHairline}`,
        backgroundColor: tokens.bgSurface,
        color: tokens.textPrimary,
        fontSize: '12px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
        <div>
          <strong style={{ fontSize: '14px' }}>Academic Intelligence & Resource Navigator</strong>
          <div style={{ fontSize: '11px', color: tokens.textSecondary }}>
            Preview-first syllabus parsing, unit study sequences, local/web/Drive resource discovery
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            data-testid="acad-tab-syllabus"
            onClick={() => setSubTab('SYLLABUS')}
            style={{
              ...btnStyle,
              borderColor: subTab === 'SYLLABUS' ? tokens.accentBrass : tokens.borderHairline,
              color: subTab === 'SYLLABUS' ? tokens.accentBrass : tokens.textSecondary,
            }}
          >
            Syllabus Intelligence ({savedSyllabi.length})
          </button>
          <button
            type="button"
            data-testid="acad-tab-navigator"
            onClick={() => setSubTab('NAVIGATOR')}
            style={{
              ...btnStyle,
              borderColor: subTab === 'NAVIGATOR' ? tokens.accentBrass : tokens.borderHairline,
              color: subTab === 'NAVIGATOR' ? tokens.accentBrass : tokens.textSecondary,
            }}
          >
            Resource Navigator ({savedResources.length})
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" style={{ padding: '8px 10px', marginBottom: '10px', borderRadius: '6px', border: '1px solid #E06C75', color: '#E06C75' }}>
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div style={{ padding: '8px 10px', marginBottom: '10px', borderRadius: '6px', border: '1px solid #56B6C2', color: '#56B6C2' }}>
          {statusMsg}
        </div>
      )}

      {subTab === 'SYLLABUS' && (
        <div style={{ minHeight: '280px' }}>
          <ResizableSplitPane
            layoutId="academic-syllabus-split"
            profileId={profileId}
            direction="horizontal"
            defaultRatio={0.5}
            minPrimaryPx={240}
            minSecondaryPx={240}
            primaryLabel="Syllabus Input"
            secondaryLabel="Saved Syllabi"
            primary={
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingRight: '10px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '8px' }}>
              <input
                type="text"
                aria-label="Syllabus course code"
                placeholder="Course Code (e.g. CS301)"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                style={inputStyle}
              />
              <input
                type="text"
                aria-label="Syllabus course name"
                placeholder="Course Name (e.g. Operating Systems)"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <input
                type="text"
                aria-label="University"
                placeholder="University (optional)"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                style={inputStyle}
              />
              <input
                type="text"
                aria-label="Semester"
                placeholder="Semester (e.g. Sem 5)"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                style={inputStyle}
              />
            </div>
            <textarea
              aria-label="Syllabus raw text"
              placeholder="Paste syllabus markdown or text (Unit 1: Process Scheduling...)..."
              value={rawSyllabus}
              onChange={(e) => setRawSyllabus(e.target.value)}
              rows={5}
              style={{ ...inputStyle, fontFamily: tokens.fontMono }}
            />
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => void handleParseSyllabus()}
                style={{ ...btnStyle, borderColor: tokens.accentTelemetry, color: tokens.accentTelemetry, fontWeight: 600 }}
              >
                Preview Syllabus Extraction
              </button>
              {syllabusPreview && (
                <button
                  type="button"
                  onClick={() => void handleSaveSyllabus()}
                  style={{ ...btnStyle, borderColor: tokens.accentSuccess, color: tokens.accentSuccess, fontWeight: 600 }}
                >
                  Approve & Save Syllabus
                </button>
              )}
            </div>

            {syllabusPreview && (
              <div style={{ padding: '8px', borderRadius: '6px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain }}>
                <div style={{ fontWeight: 600 }}>
                  Preview: {syllabusPreview.syllabus.courseCode || 'COURSE'} — {syllabusPreview.syllabus.courseTitle} ({syllabusPreview.syllabus.units.length} units)
                </div>
                {syllabusPreview.warnings.map((w, i) => (
                  <div key={i} style={{ fontSize: '11px', color: tokens.accentWarning }}>
                    {w}
                  </div>
                ))}
                {syllabusPreview.syllabus.units.map((u, idx) => (
                  <div key={u.id} style={{ marginTop: '4px', fontSize: '11px' }}>
                    Unit {u.unitNumber ?? idx + 1}: {u.title} ({u.topics.length} topics, {u.provenance})
                  </div>
                ))}
              </div>
            )}
          </div>
            }
            secondary={
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingLeft: '10px' }}>
                <div style={{ fontWeight: 600 }}>Saved Syllabi & Unit Study Sequences</div>
            {savedSyllabi.length === 0 ? (
              <div style={{ color: tokens.textSecondary }}>No saved syllabi yet. Paste a syllabus to preview and save.</div>
            ) : (
              savedSyllabi.map((s) => (
                <div key={s.id} style={{ padding: '8px', borderRadius: '6px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>
                      {s.courseCode || 'COURSE'} · {s.courseTitle}
                    </strong>
                    <button
                      type="button"
                      onClick={() => void api?.academicDeleteSyllabus?.(s.id).then(loadAcademicData)}
                      style={{ ...btnStyle, padding: '2px 7px', fontSize: '11px' }}
                    >
                      Remove
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                    {s.units.map((u, idx) => {
                      const uNum = u.unitNumber ?? idx + 1
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => void handleBuildUnitPlan(s.id, uNum)}
                          style={{ ...btnStyle, padding: '3px 8px', fontSize: '11px' }}
                        >
                          Plan Unit {uNum}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))
            )}

            {unitPlan && (
              <div style={{ padding: '8px', borderRadius: '6px', border: `1px solid ${tokens.accentBrass}`, backgroundColor: tokens.bgMain }}>
                <div style={{ fontWeight: 600 }}>Unit Study Sequence: {unitPlan.unitTitle}</div>
                <ol style={{ margin: '6px 0 0 18px', padding: 0, fontSize: '11px' }}>
                  {unitPlan.steps.map((st) => (
                    <li key={st.order}>
                      <strong>{st.stage}:</strong> {st.title} (target: {st.targetEvidenceLevel})
                    </li>
                  ))}
                </ol>
              </div>
            )}
              </div>
            }
          />
        </div>
      )}

      {subTab === 'NAVIGATOR' && (
        <div style={{ minHeight: '280px' }}>
          <ResizableSplitPane
            layoutId="academic-navigator-split"
            profileId={profileId}
            direction="horizontal"
            defaultRatio={0.5}
            minPrimaryPx={240}
            minSecondaryPx={240}
            primaryLabel="Resource Discovery"
            secondaryLabel="Approved Resources"
            primary={
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingRight: '10px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '8px' }}>
              <select
                aria-label="Resource source kind"
                value={sourceKind}
                onChange={(e) => setSourceKind(e.target.value as ResourceSourceKind)}
                style={inputStyle}
              >
                <option value="LOCAL_DIR">Local Directory</option>
                <option value="LOCAL_FILE">Local File</option>
                <option value="DIRECT_PDF_URL">Direct PDF URL</option>
                <option value="EDUCATIONAL_WEBPAGE">Educational Webpage</option>
                <option value="DEVNOTE_CANDIDATE">Devnote / Portal Link</option>
                <option value="GOOGLE_DRIVE_LINK">Google Drive Link</option>
              </select>
              <input
                type="text"
                aria-label="Resource path or URL"
                placeholder="Path inside profile or https://..."
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <select
                aria-label="Target course for import"
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                style={{ ...inputStyle, flex: 1 }}
              >
                <option value="">Reference only (no course link)</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={discovering}
                onClick={() => void handleDiscoverResources()}
                style={{ ...btnStyle, borderColor: tokens.accentTelemetry, color: tokens.accentTelemetry, fontWeight: 600 }}
              >
                {discovering ? 'Discovering...' : 'Discover Preview'}
              </button>
              {discovering && (
                <button type="button" onClick={() => void handleCancelDiscovery()} style={btnStyle}>
                  Cancel
                </button>
              )}
            </div>

            {resourcePreview && (
              <div style={{ padding: '8px', borderRadius: '6px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <strong>
                    Preview: {resourcePreview.totalFiles} item(s) ({resourcePreview.estimatedStorageMb} MB)
                  </strong>
                  <button
                    type="button"
                    onClick={() => void handleApproveResources()}
                    style={{ ...btnStyle, borderColor: tokens.accentSuccess, color: tokens.accentSuccess, fontWeight: 600 }}
                  >
                    Approve Selected
                  </button>
                </div>
                {resourcePreview.warnings.map((w, i) => (
                  <div key={i} style={{ fontSize: '11px', color: tokens.accentWarning, marginBottom: '4px' }}>
                    {w}
                  </div>
                ))}
                {resourcePreview.items.map((it) => (
                  <div key={it.id} style={{ marginTop: '4px' }}>
                    <PortolanCheckbox
                      size="sm"
                      accent="brass"
                      checked={selectedIds.has(it.id)}
                      disabled={it.accessPermission === 'RESTRICTED'}
                      onChange={() => togglePreviewItem(it.id)}
                      label={
                        <span style={{ fontSize: '11px', color: tokens.textPrimary }}>
                          [{it.sourceKind}] {it.title} ({it.accessPermission})
                        </span>
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            <div style={{ padding: '8px', borderRadius: '6px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 600 }}>Google Drive Adapter (drive.readonly)</span>
                {gdriveStatus?.connected ? (
                  <button
                    type="button"
                    onClick={() => void api?.academicGdriveRevoke?.().then(loadAcademicData)}
                    style={{ ...btnStyle, padding: '2px 8px', fontSize: '11px' }}
                  >
                    Revoke Access
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void api?.academicGdriveConnect?.({ accountHint: 'readonly-local' }).then(loadAcademicData)}
                    style={{ ...btnStyle, padding: '2px 8px', fontSize: '11px' }}
                  >
                    Configure OAuth Metadata
                  </button>
                )}
              </div>
              <div style={{ fontSize: '11px', color: tokens.textSecondary, marginTop: '4px' }}>
                Status: {gdriveStatus?.connected ? `Configured (${gdriveStatus.scope})` : 'Not connected (public/shared links retained as references)'}
              </div>
            </div>
              </div>
            }
            secondary={
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingLeft: '10px' }}>
                <div style={{ fontWeight: 600 }}>Approved & Saved Resources</div>
            {savedResources.length === 0 ? (
              <div style={{ color: tokens.textSecondary }}>No imported resources yet. Discover a local folder, PDF URL, or educational webpage to preview.</div>
            ) : (
              savedResources.map((r) => (
                <div key={r.id} style={{ padding: '8px', borderRadius: '6px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      [{r.sourceKind}] {r.title}
                    </div>
                    <div style={{ fontSize: '11px', color: tokens.textSecondary }}>
                      {r.accessPermission} · {r.provenance}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void api?.academicDeleteResource?.(r.id).then(loadAcademicData)}
                    style={{ ...btnStyle, padding: '2px 7px', fontSize: '11px' }}
                  >
                    Remove
                  </button>
                </div>
              ))
            )}
          </div>
            }
          />
        </div>
      )}
    </section>
  )
}
