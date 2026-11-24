/**
 * REBASE-IMPLEMENTATION-003: First Student Workflow
 * Assignment Breakdown View — Evidence-Grounded Analysis & Interactive Student Milestones
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'
import type {
  CourseRecord,
  CourseDocumentRecord,
  AssignmentAnalysis,
  StudentAssignmentPlan,
  StudentMilestoneItem,
  AssignmentStatus,
  DocumentChunkRecord,
  TutorContextAnchor,
} from '../../../types.js'
import { SocraticTutorDrawer } from './SocraticTutorDrawer.js'
import {
  ArrowLeft,
  Sparkles,
  GraduationCap,
  CheckCircle2,
  Circle,
  Clock,
  AlertTriangle,
  FileText,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Edit3,
  RotateCcw,
  BookOpen,
  HelpCircle,
  ShieldAlert,
  Loader2,
  X,
  ExternalLink,
  Layers,
  ListTodo,
} from 'lucide-react'

export interface AssignmentBreakdownViewProps {
  readonly courseId: string
  readonly documentId: string
  readonly tokens: FolioThemeTokens
  readonly onBack: () => void
}

export const AssignmentBreakdownView: React.FC<AssignmentBreakdownViewProps> = ({
  courseId,
  documentId,
  tokens,
  onBack,
}) => {
  const [course, setCourse] = useState<CourseRecord | null>(null)
  const [document, setDocument] = useState<CourseDocumentRecord | null>(null)
  const [analysis, setAnalysis] = useState<AssignmentAnalysis | null>(null)
  const [plan, setPlan] = useState<StudentAssignmentPlan | null>(null)
  const [chunks, setChunks] = useState<readonly DocumentChunkRecord[]>([])

  const [loading, setLoading] = useState(true)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState<string | null>(null)

  // Document page drawer state
  const [isPageDrawerOpen, setIsPageDrawerOpen] = useState(false)
  const [selectedPageNumber, setSelectedPageNumber] = useState<number>(1)

  // Socratic Tutor drawer state
  const [isTutorOpen, setIsTutorOpen] = useState(false)
  const [tutorAnchor, setTutorAnchor] = useState<TutorContextAnchor | null>(null)

  // Milestone edit modal
  const [editingMilestone, setEditingMilestone] = useState<StudentMilestoneItem | null>(null)
  const [isAddMilestoneModalOpen, setIsAddMilestoneModalOpen] = useState(false)
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('')
  const [newMilestoneDesc, setNewMilestoneDesc] = useState('')
  const [newMilestoneRationale, setNewMilestoneRationale] = useState('')

  // Section toggle collapse state
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({})

  const toggleSection = (sectionKey: string) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey],
    }))
  }

  // Open source page in slide-over inspector (G3-REBASE-IMPLEMENTATION-004: DEF-003)
  const handleOpenSourcePage = useCallback((pageNumber: number) => {
    if (pageNumber > 0) {
      setSelectedPageNumber(pageNumber)
      setIsPageDrawerOpen(true)
    }
  }, [])

  // Load all initial data: Course, Document, Analysis, Student Plan, and Chunks
  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const bridge = getDesktopBridge()
      if (!bridge) return

      // Load course & document
      if (bridge.getCourse) {
        const c = await bridge.getCourse(courseId)
        setCourse(c)
      }
      if (bridge.getCourseDocument) {
        const d = await bridge.getCourseDocument(documentId)
        setDocument(d)
      }

      // Load analysis
      let existingAnalysis: AssignmentAnalysis | null = null
      if (bridge.getAssignmentAnalysis) {
        existingAnalysis = await bridge.getAssignmentAnalysis(documentId)
        setAnalysis(existingAnalysis)
      }

      // Load or initialize student plan
      if (bridge.getAssignmentPlan) {
        const existingPlan = await bridge.getAssignmentPlan(documentId)
        if (existingPlan) {
          setPlan(existingPlan)
        } else if (existingAnalysis && existingAnalysis.suggestedMilestones?.length) {
          // Seed initial plan from analysis suggested milestones
          const seededMilestones: StudentMilestoneItem[] = existingAnalysis.suggestedMilestones.map((sm, idx) => ({
            id: sm.id,
            suggestedOrder: idx + 1,
            title: sm.title,
            description: sm.description,
            rationale: sm.goal || undefined,
            completed: false,
            classification: 'suggested',
          }))

          if (bridge.saveAssignmentPlan) {
            const newPlan = await bridge.saveAssignmentPlan({
              documentId,
              courseId,
              status: 'NOT_STARTED',
              milestones: seededMilestones,
            })
            setPlan(newPlan)
          }
        }
      }

      // Load raw chunks for page inspector
      if (bridge.getDocumentChunks) {
        const docChunks = await bridge.getDocumentChunks(documentId)
        setChunks(docChunks)
      }
    } catch (err: any) {
      console.error('Failed to load assignment data:', err)
      setAnalysisError(err.message || 'Failed to load assignment')
    } finally {
      setLoading(false)
    }
  }, [courseId, documentId])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Run or Regenerate Assignment Analysis
  const handleRunAnalysis = async (forceRefresh = false) => {
    try {
      setIsAnalyzing(true)
      setAnalysisError(null)

      const bridge = getDesktopBridge()
      if (!bridge?.analyzeAssignment) {
        throw new Error('analyzeAssignment bridge unavailable')
      }

      const res = await bridge.analyzeAssignment({
        documentId,
        forceRefresh,
      })

      if (!res.success || !res.analysis) {
        throw new Error(res.error || 'Analysis failed to generate')
      }

      setAnalysis(res.analysis)

      // If no student plan exists, seed it with the new milestones
      if (!plan && bridge.saveAssignmentPlan && res.analysis.suggestedMilestones?.length) {
        const seeded: StudentMilestoneItem[] = res.analysis.suggestedMilestones.map((sm, idx) => ({
          id: sm.id,
          suggestedOrder: idx + 1,
          title: sm.title,
          description: sm.description,
          rationale: sm.goal || undefined,
          completed: false,
          classification: 'suggested',
        }))
        const newPlan = await bridge.saveAssignmentPlan({
          documentId,
          courseId,
          status: 'NOT_STARTED',
          milestones: seeded,
        })
        setPlan(newPlan)
      }
    } catch (err: any) {
      setAnalysisError(err.message || 'Failed to analyze assignment')
    } finally {
      setIsAnalyzing(false)
    }
  }

  // Save student milestone changes to SQLite
  const savePlanUpdate = async (updatedMilestones: StudentMilestoneItem[], statusOverride?: AssignmentStatus) => {
    try {
      const bridge = getDesktopBridge()
      if (!bridge?.saveAssignmentPlan) return

      const completedCount = updatedMilestones.filter((m) => m.completed).length
      let newStatus: AssignmentStatus = statusOverride ?? plan?.status ?? 'NOT_STARTED'

      if (!statusOverride) {
        if (completedCount === updatedMilestones.length && updatedMilestones.length > 0) {
          newStatus = 'COMPLETED'
        } else if (completedCount > 0) {
          newStatus = 'IN_PROGRESS'
        }
      }

      const saved = await bridge.saveAssignmentPlan({
        documentId,
        courseId,
        status: newStatus,
        milestones: updatedMilestones,
      })
      setPlan(saved)
    } catch (err) {
      console.error('Failed to save milestone plan update:', err)
    }
  }

  // Toggle milestone completion
  const handleToggleMilestone = (milestoneId: string) => {
    if (!plan) return
    const updated = plan.milestones.map((m) => {
      if (m.id === milestoneId) {
        const nextCompleted = !m.completed
        return {
          ...m,
          completed: nextCompleted,
          completedAt: nextCompleted ? new Date().toISOString() : undefined,
        }
      }
      return m
    })
    savePlanUpdate(updated)
  }

  // Change Assignment Status dropdown
  const handleChangeStatus = (newStatus: AssignmentStatus) => {
    if (!plan) return
    savePlanUpdate([...plan.milestones], newStatus)
  }

  // Move Milestone Up/Down
  const handleMoveMilestone = (index: number, direction: 'UP' | 'DOWN') => {
    if (!plan) return
    const targetIndex = direction === 'UP' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= plan.milestones.length) return

    const reordered = [...plan.milestones]
    const temp = reordered[index]
    reordered[index] = reordered[targetIndex]
    reordered[targetIndex] = temp

    // Update suggestedOrder values
    const withUpdatedOrders = reordered.map((m, idx) => ({
      ...m,
      suggestedOrder: idx + 1,
    }))

    savePlanUpdate(withUpdatedOrders)
  }

  // Delete Milestone
  const handleDeleteMilestone = (milestoneId: string) => {
    if (!plan) return
    const filtered = plan.milestones.filter((m) => m.id !== milestoneId)
    const withUpdatedOrders = filtered.map((m, idx) => ({
      ...m,
      suggestedOrder: idx + 1,
    }))
    savePlanUpdate(withUpdatedOrders)
  }

  // Add Custom Milestone
  const handleAddCustomMilestone = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMilestoneTitle.trim() || !plan) return

    const newMilestone: StudentMilestoneItem = {
      id: `custom_${Date.now()}`,
      suggestedOrder: plan.milestones.length + 1,
      title: newMilestoneTitle.trim(),
      description: newMilestoneDesc.trim(),
      rationale: newMilestoneRationale.trim() || undefined,
      completed: false,
      classification: 'custom',
    }

    savePlanUpdate([...plan.milestones, newMilestone])
    setNewMilestoneTitle('')
    setNewMilestoneDesc('')
    setNewMilestoneRationale('')
    setIsAddMilestoneModalOpen(false)
  }

  // Save Inline Edit Milestone
  const handleSaveMilestoneEdit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingMilestone || !plan) return

    const updated = plan.milestones.map((m) => {
      if (m.id === editingMilestone.id) {
        return editingMilestone
      }
      return m
    })

    savePlanUpdate(updated)
    setEditingMilestone(null)
  }

  // Reset to original AI suggested milestones
  const handleResetToAiMilestones = () => {
    if (!analysis?.suggestedMilestones?.length) return
    if (!window.confirm('Reset all milestones to the original AI breakdown suggestions? Any custom milestones will be removed.')) {
      return
    }

    const resetMilestones: StudentMilestoneItem[] = analysis.suggestedMilestones.map((sm, idx) => ({
      id: sm.id,
      suggestedOrder: idx + 1,
      title: sm.title,
      description: sm.description,
      rationale: sm.goal || undefined,
      completed: false,
      classification: 'suggested',
    }))

    savePlanUpdate(resetMilestones, 'NOT_STARTED')
  }

  // Check if analysis is stale (document updated_at > analysis created_at)
  const isStale = useMemo(() => {
    if (!document || !analysis) return false
    const analysisDate = (analysis as any).createdAt || analysis.metadata?.analyzedAt
    if (!analysisDate) return false
    return new Date(document.updatedAt).getTime() > new Date(analysisDate).getTime()
  }, [document, analysis])

  // Progress calculations
  const totalMilestones = plan?.milestones?.length ?? 0
  const completedMilestones = plan?.milestones?.filter((m) => m.completed)?.length ?? 0
  const progressPct = totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0

  // Chunks grouped by page for page inspector drawer
  const pagesList = useMemo(() => {
    const pagesMap = new Map<number, string[]>()
    for (const chunk of chunks) {
      const p = chunk.pageNumber
      if (!pagesMap.has(p)) pagesMap.set(p, [])
      pagesMap.get(p)!.push(chunk.content)
    }
    return Array.from(pagesMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([pageNumber, contentList]) => ({
        pageNumber,
        text: contentList.join('\n\n'),
      }))
  }, [chunks])

  const courseColor = course?.color || tokens.accentBrass

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
        height: '100%',
        overflow: 'hidden',
        boxSizing: 'border-box',
        position: 'relative',
      }}
    >
      {/* ── TOP BAR ── */}
      <header
        style={{
          padding: '16px 32px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: tokens.bgSurface,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <button
            onClick={onBack}
            title="Return to Course Workspace"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 10px',
              backgroundColor: tokens.bgElevated,
              border: `1px solid ${tokens.borderMuted}`,
              borderRadius: '6px',
              color: tokens.textSecondary,
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={14} />
            <span>{course?.code || 'Workspace'}</span>
          </button>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  fontSize: '14px',
                  fontWeight: 700,
                  fontFamily: tokens.fontMono,
                  color: courseColor,
                }}
              >
                {course?.code}
              </span>
              <span style={{ color: tokens.textMuted }}>•</span>
              <h1
                style={{
                  margin: 0,
                  fontSize: '16px',
                  fontWeight: 600,
                  fontFamily: tokens.fontSans,
                  color: tokens.textPrimary,
                }}
              >
                {document?.fileName || 'Assignment Breakdown'}
              </h1>
            </div>
          </div>
        </div>

        {/* Right Header: Progress, Status Selector, and Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {/* Milestone Progress Bar */}
          {plan && totalMilestones > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '11px', fontWeight: 600, color: tokens.textPrimary }}>
                  {progressPct}% Completed
                </div>
                <div style={{ fontSize: '10px', color: tokens.textMuted }}>
                  {completedMilestones} of {totalMilestones} milestones
                </div>
              </div>
              <div
                style={{
                  width: '90px',
                  height: '6px',
                  backgroundColor: tokens.bgElevated,
                  borderRadius: '3px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${progressPct}%`,
                    height: '100%',
                    backgroundColor: progressPct === 100 ? '#98C379' : tokens.accentBrass,
                    transition: 'width 0.2s ease',
                  }}
                />
              </div>
            </div>
          )}

          {/* Status Dropdown */}
          {plan && (
            <select
              value={plan.status}
              onChange={(e) => handleChangeStatus(e.target.value as AssignmentStatus)}
              style={{
                padding: '6px 10px',
                backgroundColor: tokens.bgElevated,
                border: `1px solid ${tokens.borderMuted}`,
                borderRadius: '6px',
                color:
                  plan.status === 'COMPLETED'
                    ? '#98C379'
                    : plan.status === 'IN_PROGRESS'
                    ? '#61AFEF'
                    : tokens.textSecondary,
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              <option value="NOT_STARTED">Not Started</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
            </select>
          )}

          {/* Socratic Tutor Button */}
          <button
            onClick={() => {
              setTutorAnchor(null)
              setIsTutorOpen(true)
            }}
            title="Open Socratic Tutor for guidance, concepts & debugging"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              backgroundColor: tokens.accentBrassLight,
              border: `1px solid ${tokens.accentBrass}`,
              borderRadius: '6px',
              color: tokens.accentBrass,
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <GraduationCap size={14} />
            <span>Socratic Tutor</span>
          </button>

          {/* View Source PDF Pages Button */}
          {chunks.length > 0 && (
            <button
              onClick={() => setIsPageDrawerOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                backgroundColor: tokens.bgElevated,
                border: `1px solid ${tokens.borderMuted}`,
                borderRadius: '6px',
                color: tokens.textSecondary,
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              <FileText size={13} />
              <span>Inspect Source ({pagesList.length} pages)</span>
            </button>
          )}

          {/* Regenerate Button */}
          {analysis && (
            <button
              disabled={isAnalyzing}
              onClick={() => handleRunAnalysis(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                backgroundColor: 'transparent',
                border: `1px solid ${tokens.borderMuted}`,
                borderRadius: '6px',
                color: tokens.textSecondary,
                fontSize: '12px',
                cursor: isAnalyzing ? 'not-allowed' : 'pointer',
              }}
            >
              {isAnalyzing ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
              <span>{isAnalyzing ? 'Analyzing...' : 'Regenerate'}</span>
            </button>
          )}
        </div>
      </header>

      {/* ── STALE ANALYSIS ALERT BANNER ── */}
      {isStale && (
        <div
          style={{
            padding: '10px 32px',
            backgroundColor: 'rgba(229, 192, 123, 0.12)',
            borderBottom: '1px solid rgba(229, 192, 123, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '12.5px',
            color: '#E5C07B',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={15} />
            <span>The source assignment document was updated after this breakdown was generated.</span>
          </div>
          <button
            onClick={() => handleRunAnalysis(true)}
            style={{
              padding: '4px 10px',
              backgroundColor: tokens.accentBrass,
              color: '#0B0D0F',
              border: 'none',
              borderRadius: '4px',
              fontWeight: 600,
              fontSize: '11.5px',
              cursor: 'pointer',
            }}
          >
            Regenerate Now
          </button>
        </div>
      )}

      {/* ── MAIN CONTENT AREA ── */}
      <main
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '24px 32px',
          boxSizing: 'border-box',
        }}
      >
        {analysisError && (
          <div
            style={{
              padding: '12px 16px',
              backgroundColor: 'rgba(224, 108, 117, 0.12)',
              border: '1px solid rgba(224, 108, 117, 0.3)',
              borderRadius: '6px',
              color: '#E06C75',
              fontSize: '13px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <AlertTriangle size={16} />
            <span>{analysisError}</span>
          </div>
        )}

        {loading ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '300px',
              color: tokens.textMuted,
              fontSize: '13px',
            }}
          >
            Loading assignment breakdown...
          </div>
        ) : !analysis ? (
          /* ── NOT YET ANALYZED STATE ── */
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '380px',
              backgroundColor: tokens.bgSurface,
              border: `1px dashed ${tokens.borderMuted}`,
              borderRadius: '10px',
              padding: '32px',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '50%',
                backgroundColor: tokens.bgElevated,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '16px',
              }}
            >
              <Sparkles size={24} color={tokens.accentBrass} />
            </div>

            <h2 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: 600, color: tokens.textPrimary }}>
              Break Down Assignment
            </h2>

            <p
              style={{
                margin: '0 0 24px 0',
                fontSize: '13.5px',
                color: tokens.textSecondary,
                maxWidth: '520px',
                lineHeight: 1.55,
              }}
            >
              Transform <strong>{document?.fileName}</strong> into an evidence-grounded study roadmap. The Assignment
              Breaker identifies deliverables, requirements, constraints, concepts to learn, and suggested milestones
              strictly grounded in the PDF text, without solving the code for you.
            </p>

            {document?.extractionStatus === 'NO_EXTRACTABLE_TEXT' ? (
              <div
                style={{
                  padding: '12px 18px',
                  backgroundColor: 'rgba(229, 192, 123, 0.12)',
                  border: '1px solid rgba(229, 192, 123, 0.3)',
                  borderRadius: '6px',
                  color: '#E5C07B',
                  fontSize: '12.5px',
                  maxWidth: '460px',
                  lineHeight: 1.4,
                }}
              >
                <strong>Scanned PDF Detected:</strong> This document does not contain extractable digital text.
                Please import a text-searchable assignment PDF to enable AI analysis.
              </div>
            ) : (
              <button
                id="generate-breakdown-btn"
                disabled={isAnalyzing}
                onClick={() => handleRunAnalysis(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 22px',
                  backgroundColor: tokens.accentBrass,
                  color: '#0B0D0F',
                  border: 'none',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '13.5px',
                  cursor: isAnalyzing ? 'not-allowed' : 'pointer',
                  opacity: isAnalyzing ? 0.75 : 1,
                  boxShadow: tokens.shadowSubtle,
                }}
              >
                {isAnalyzing ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                <span>{isAnalyzing ? 'Analyzing Assignment PDF...' : 'Break Down Assignment'}</span>
              </button>
            )}
          </div>
        ) : (
          /* ── STRUCTURED BREAKDOWN CONTENT ── */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* ── 1. ASSIGNMENT OVERVIEW ── */}
            <section
              style={{
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderMuted}`,
                borderRadius: '8px',
                padding: '24px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                <div>
                  <h2 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: 600, color: tokens.textPrimary }}>
                    {analysis.overview.assignmentTitle || document?.fileName}
                  </h2>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                    {analysis.overview.assignmentType && (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          backgroundColor: tokens.bgElevated,
                          color: tokens.accentBrass,
                          padding: '3px 8px',
                          borderRadius: '4px',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {analysis.overview.assignmentType}
                      </span>
                    )}

                    {analysis.overview.submissionDeadline && (
                      <span
                        role={analysis.overview.submissionDeadline.evidence?.pageNumber ? 'button' : undefined}
                        tabIndex={analysis.overview.submissionDeadline.evidence?.pageNumber ? 0 : undefined}
                        onClick={() => {
                          const p = analysis.overview.submissionDeadline?.evidence?.pageNumber
                          if (p) handleOpenSourcePage(p)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            const p = analysis.overview.submissionDeadline?.evidence?.pageNumber
                            if (p) {
                              e.preventDefault()
                              handleOpenSourcePage(p)
                            }
                          }
                        }}
                        title={
                          analysis.overview.submissionDeadline.evidence?.pageNumber
                            ? `Open source Page ${analysis.overview.submissionDeadline.evidence.pageNumber} in Inspector`
                            : undefined
                        }
                        style={{
                          fontSize: '11px',
                          backgroundColor: tokens.bgElevated,
                          color: tokens.textPrimary,
                          padding: '3px 8px',
                          borderRadius: '4px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          cursor: analysis.overview.submissionDeadline.evidence?.pageNumber ? 'pointer' : 'default',
                        }}
                      >
                        <Clock size={12} color={tokens.textMuted} />
                        <span>Deadline: {analysis.overview.submissionDeadline.value}</span>
                        {analysis.overview.submissionDeadline.explicit && (
                          <span style={{ color: '#98C379', fontSize: '10px' }}>(Explicit)</span>
                        )}
                        {analysis.overview.submissionDeadline.evidence?.pageNumber && (
                          <ExternalLink size={10} color={tokens.textMuted} />
                        )}
                      </span>
                    )}

                    <span
                      style={{
                        fontSize: '11px',
                        backgroundColor: tokens.bgElevated,
                        color: analysis.overview.confidenceScore >= 0.8 ? '#98C379' : '#E5C07B',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <CheckCircle2 size={12} />
                      <span>{Math.round(analysis.overview.confidenceScore * 100)}% Grounded</span>
                    </span>

                    {analysis.overview.confidenceRationale && (
                      <span
                        style={{
                          fontSize: '11px',
                          backgroundColor: tokens.bgElevated,
                          color: tokens.textSecondary,
                          padding: '3px 8px',
                          borderRadius: '4px',
                        }}
                      >
                        {analysis.overview.confidenceRationale}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div
                style={{
                  fontSize: '13.5px',
                  color: tokens.textSecondary,
                  lineHeight: 1.6,
                  fontFamily: tokens.fontSans,
                  whiteSpace: 'pre-line',
                }}
              >
                {analysis.overview.summary}
              </div>
            </section>

            {/* ── 2. INTERACTIVE STUDENT MILESTONES (ACTION PLAN) ── */}
            <section
              style={{
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderMuted}`,
                borderRadius: '8px',
                padding: '24px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '16px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ListTodo size={18} color={tokens.accentBrass} />
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: tokens.textPrimary }}>
                    Action Plan & Milestones
                  </h3>
                  <span style={{ fontSize: '12px', color: tokens.textMuted }}>
                    ({completedMilestones}/{totalMilestones} completed)
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    onClick={() => setIsAddMilestoneModalOpen(true)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '5px 10px',
                      backgroundColor: tokens.bgElevated,
                      border: `1px solid ${tokens.borderMuted}`,
                      borderRadius: '5px',
                      color: tokens.textPrimary,
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={13} />
                    <span>Add Milestone</span>
                  </button>

                  <button
                    onClick={handleResetToAiMilestones}
                    title="Reset to AI suggestions"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '5px 8px',
                      backgroundColor: 'transparent',
                      border: 'none',
                      color: tokens.textMuted,
                      fontSize: '11px',
                      cursor: 'pointer',
                    }}
                  >
                    <RotateCcw size={12} />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              <p style={{ margin: '0 0 16px 0', fontSize: '12.5px', color: tokens.textSecondary, lineHeight: 1.4 }}>
                Milestones are suggested steps derived from assignment deliverables and requirements. Check off items as you make progress, or customize steps to match your plan.
              </p>

              {plan?.milestones && plan.milestones.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {plan.milestones.map((milestone, idx) => {
                    const isCompleted = milestone.completed
                    return (
                      <div
                        key={milestone.id}
                        style={{
                          backgroundColor: isCompleted ? 'rgba(152, 195, 121, 0.05)' : tokens.bgElevated,
                          border: `1px solid ${isCompleted ? 'rgba(152, 195, 121, 0.25)' : tokens.borderMuted}`,
                          borderRadius: '6px',
                          padding: '14px 16px',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '12px',
                          transition: 'background-color 0.15s ease',
                        }}
                      >
                        {/* Checkbox */}
                        <button
                          onClick={() => handleToggleMilestone(milestone.id)}
                          aria-label={`Mark milestone ${milestone.title} as ${isCompleted ? 'incomplete' : 'complete'}`}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: isCompleted ? '#98C379' : tokens.textMuted,
                            cursor: 'pointer',
                            padding: '2px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginTop: '2px',
                          }}
                        >
                          {isCompleted ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                        </button>

                        {/* Title & Description */}
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: 600,
                                fontFamily: tokens.fontMono,
                                color: isCompleted ? tokens.textMuted : tokens.accentBrass,
                              }}
                            >
                              Step {idx + 1}
                            </span>

                            <h4
                              style={{
                                margin: 0,
                                fontSize: '14px',
                                fontWeight: 600,
                                color: isCompleted ? tokens.textMuted : tokens.textPrimary,
                                textDecoration: isCompleted ? 'line-through' : 'none',
                              }}
                            >
                              {milestone.title}
                            </h4>

                            <span
                              style={{
                                fontSize: '10px',
                                backgroundColor: tokens.bgSurface,
                                color: tokens.textMuted,
                                padding: '1px 6px',
                                borderRadius: '3px',
                              }}
                            >
                              {milestone.classification === 'custom' ? 'Custom' : 'Suggested'}
                            </span>
                          </div>

                          <p
                            style={{
                              margin: '4px 0 0 0',
                              fontSize: '12.5px',
                              color: isCompleted ? tokens.textMuted : tokens.textSecondary,
                              lineHeight: 1.45,
                            }}
                          >
                            {milestone.description}
                          </p>

                          {milestone.rationale && (
                            <div
                              style={{
                                marginTop: '6px',
                                fontSize: '11.5px',
                                color: tokens.textMuted,
                                fontStyle: 'italic',
                              }}
                            >
                              Why: {milestone.rationale}
                            </div>
                          )}
                        </div>

                        {/* Actions (Tutor, Move, Edit, Delete) */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          <button
                            onClick={() => {
                              setTutorAnchor({
                                type: 'MILESTONE',
                                id: milestone.id,
                                title: milestone.title,
                                excerpt: milestone.description,
                              })
                              setIsTutorOpen(true)
                            }}
                            title="Discuss this milestone with Socratic Tutor"
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '3px 7px',
                              borderRadius: '4px',
                              border: `1px solid ${tokens.borderHairline}`,
                              backgroundColor: tokens.bgElevated,
                              color: tokens.accentBrass,
                              fontSize: '11px',
                              fontWeight: 500,
                              cursor: 'pointer',
                            }}
                          >
                            <GraduationCap size={12} />
                            <span>Ask Tutor</span>
                          </button>

                          <button
                            disabled={idx === 0}
                            onClick={() => handleMoveMilestone(idx, 'UP')}
                            title="Move Up"
                            style={{
                              background: 'none',
                              border: 'none',
                              color: idx === 0 ? 'transparent' : tokens.textMuted,
                              cursor: idx === 0 ? 'default' : 'pointer',
                              padding: '2px',
                            }}
                          >
                            <ChevronUp size={14} />
                          </button>
                          <button
                            disabled={idx === plan.milestones.length - 1}
                            onClick={() => handleMoveMilestone(idx, 'DOWN')}
                            title="Move Down"
                            style={{
                              background: 'none',
                              border: 'none',
                              color: idx === plan.milestones.length - 1 ? 'transparent' : tokens.textMuted,
                              cursor: idx === plan.milestones.length - 1 ? 'default' : 'pointer',
                              padding: '2px',
                            }}
                          >
                            <ChevronDown size={14} />
                          </button>
                          <button
                            onClick={() => setEditingMilestone(milestone)}
                            title="Edit Milestone"
                            style={{
                              background: 'none',
                              border: 'none',
                              color: tokens.textMuted,
                              cursor: 'pointer',
                              padding: '2px',
                            }}
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            onClick={() => handleDeleteMilestone(milestone.id)}
                            title="Delete Milestone"
                            style={{
                              background: 'none',
                              border: 'none',
                              color: tokens.textMuted,
                              cursor: 'pointer',
                              padding: '2px',
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '20px', color: tokens.textMuted, fontSize: '13px' }}>
                  No milestones defined. Click "Add Milestone" to create your action plan.
                </div>
              )}
            </section>

            {/* ── 3. DELIVERABLES ── */}
            <section
              style={{
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderMuted}`,
                borderRadius: '8px',
                padding: '24px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                }}
                onClick={() => toggleSection('deliverables')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Layers size={18} color={tokens.accentBrass} />
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: tokens.textPrimary }}>
                    Deliverables ({analysis.deliverables.length})
                  </h3>
                </div>
                <button style={{ background: 'none', border: 'none', color: tokens.textMuted, cursor: 'pointer' }}>
                  {collapsedSections['deliverables'] ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                </button>
              </div>

              {!collapsedSections['deliverables'] && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '16px' }}>
                  {analysis.deliverables.map((del) => (
                    <div
                      key={del.id}
                      style={{
                        backgroundColor: tokens.bgElevated,
                        border: `1px solid ${tokens.borderMuted}`,
                        borderRadius: '6px',
                        padding: '16px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              fontFamily: tokens.fontMono,
                              color: tokens.accentBrass,
                            }}
                          >
                            {del.id}
                          </span>
                          <h4 style={{ margin: 0, fontSize: '14.5px', fontWeight: 600, color: tokens.textPrimary }}>
                            {del.title}
                          </h4>
                        </div>

                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 600,
                            padding: '2px 6px',
                            borderRadius: '3px',
                            backgroundColor: del.classification === 'explicit' ? 'rgba(152, 195, 121, 0.15)' : 'rgba(212, 163, 115, 0.15)',
                            color: del.classification === 'explicit' ? '#98C379' : tokens.accentBrass,
                          }}
                        >
                          {del.classification === 'explicit' ? 'Explicit' : 'Inferred'}
                        </span>
                      </div>

                      <p style={{ margin: '0 0 10px 0', fontSize: '13px', color: tokens.textSecondary, lineHeight: 1.5 }}>
                        {del.description}
                      </p>

                      {del.submissionFormat && (
                        <div style={{ fontSize: '12px', color: tokens.textMuted, marginBottom: '10px' }}>
                          <strong>Format:</strong> {del.submissionFormat}
                        </div>
                      )}

                      {/* Source Evidence Callout — Clickable to open Page Inspector (G3-REBASE-IMPLEMENTATION-004: DEF-003) */}
                      {del.evidence && del.evidence.length > 0 && (
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => handleOpenSourcePage(del.evidence[0].pageNumber)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              handleOpenSourcePage(del.evidence[0].pageNumber)
                            }
                          }}
                          title={`Open source Page ${del.evidence[0].pageNumber} in Inspector`}
                          style={{
                            backgroundColor: tokens.bgSurface,
                            borderLeft: `3px solid ${del.evidence[0].verified ? '#98C379' : tokens.accentBrass}`,
                            borderRadius: '0 4px 4px 0',
                            padding: '8px 12px',
                            fontSize: '12px',
                            cursor: 'pointer',
                            transition: 'background-color 0.15s ease',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontWeight: 600, color: tokens.accentBrass }}>
                                Page {del.evidence[0].pageNumber}
                              </span>
                              <span style={{ color: tokens.textMuted }}>•</span>
                              <span style={{ color: del.evidence[0].verified ? '#98C379' : tokens.textMuted, fontSize: '11px' }}>
                                {del.evidence[0].verified ? '✓ Verified in source text' : 'Unverified quote'}
                              </span>
                            </div>
                            <span style={{ fontSize: '10.5px', color: tokens.textMuted, display: 'flex', alignItems: 'center', gap: '3px' }}>
                              <span>Inspect Page</span>
                              <ExternalLink size={11} />
                            </span>
                          </div>
                          <div style={{ color: tokens.textSecondary, fontStyle: 'italic', fontFamily: tokens.fontMono, fontSize: '11.5px' }}>
                            "{del.evidence[0].excerpt}"
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* ── 4. REQUIREMENTS & CONSTRAINTS ── */}
            <section
              style={{
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderMuted}`,
                borderRadius: '8px',
                padding: '24px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                }}
                onClick={() => toggleSection('requirements')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldAlert size={18} color={tokens.accentBrass} />
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: tokens.textPrimary }}>
                    Requirements & Constraints ({analysis.requirements.length + analysis.constraints.length})
                  </h3>
                </div>
                <button style={{ background: 'none', border: 'none', color: tokens.textMuted, cursor: 'pointer' }}>
                  {collapsedSections['requirements'] ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                </button>
              </div>

              {!collapsedSections['requirements'] && (
                <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  {/* Requirements Sub-list */}
                  <div>
                    <h4 style={{ margin: '0 0 10px 0', fontSize: '13px', fontWeight: 600, color: tokens.accentBrass, textTransform: 'uppercase' }}>
                      Functional Requirements
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {analysis.requirements.map((req) => (
                        <div
                          key={req.id}
                          style={{
                            backgroundColor: tokens.bgElevated,
                            border: `1px solid ${tokens.borderMuted}`,
                            borderRadius: '6px',
                            padding: '12px 14px',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass, fontWeight: 700 }}>
                                {req.id}
                              </span>
                              <span style={{ fontSize: '11px', color: tokens.textMuted }}>
                                [{req.category}]
                              </span>
                              {req.importance && (
                                <span style={{ fontSize: '10.5px', color: req.importance === 'mandatory' ? '#E06C75' : tokens.textMuted }}>
                                  ({req.importance})
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                onClick={() => {
                                  setTutorAnchor({
                                    type: 'REQUIREMENT',
                                    id: req.id,
                                    title: `[${req.id}] ${req.statement}`,
                                    excerpt: req.evidence?.[0]?.excerpt,
                                  })
                                  setIsTutorOpen(true)
                                }}
                                title="Ask Socratic Tutor about this requirement"
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '3px',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  border: `1px solid ${tokens.borderHairline}`,
                                  backgroundColor: tokens.bgSurface,
                                  color: tokens.accentBrass,
                                  fontSize: '10px',
                                  fontWeight: 500,
                                  cursor: 'pointer',
                                }}
                              >
                                <GraduationCap size={11} />
                                <span>Ask Tutor</span>
                              </button>
                              <span style={{ fontSize: '10px', color: tokens.textMuted }}>
                                {req.classification}
                              </span>
                            </div>
                          </div>
                          <p style={{ margin: '0 0 6px 0', fontSize: '12.5px', color: tokens.textSecondary, lineHeight: 1.45 }}>
                            {req.statement}
                          </p>
                          {req.evidence && req.evidence.length > 0 && (
                            <div
                              role="button"
                              tabIndex={0}
                              onClick={() => handleOpenSourcePage(req.evidence[0].pageNumber)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault()
                                  handleOpenSourcePage(req.evidence[0].pageNumber)
                                }
                              }}
                              title={`Open source Page ${req.evidence[0].pageNumber} in Inspector`}
                              style={{
                                marginTop: '6px',
                                padding: '6px 10px',
                                backgroundColor: tokens.bgSurface,
                                borderLeft: `2px solid ${req.evidence[0].verified ? '#98C379' : tokens.accentBrass}`,
                                borderRadius: '0 4px 4px 0',
                                fontSize: '11px',
                                color: tokens.textSecondary,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '6px',
                              }}
                            >
                              <div style={{ fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                <span style={{ fontWeight: 600, color: tokens.accentBrass, fontStyle: 'normal' }}>
                                  Page {req.evidence[0].pageNumber}:
                                </span>{' '}
                                "{req.evidence[0].excerpt}"
                              </div>
                              <ExternalLink size={11} color={tokens.textMuted} style={{ flexShrink: 0 }} />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Constraints Sub-list */}
                  {analysis.constraints.length > 0 && (
                    <div>
                      <h4 style={{ margin: '0 0 10px 0', fontSize: '13px', fontWeight: 600, color: '#E06C75', textTransform: 'uppercase' }}>
                        Restrictions & Constraints
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {analysis.constraints.map((con) => (
                          <div
                            key={con.id}
                            style={{
                              backgroundColor: 'rgba(224, 108, 117, 0.04)',
                              border: '1px solid rgba(224, 108, 117, 0.2)',
                              borderRadius: '6px',
                              padding: '12px 14px',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: '#E06C75', fontWeight: 700 }}>
                                  {con.id}
                                </span>
                                <span style={{ fontSize: '11px', color: tokens.textMuted }}>
                                  [{con.type}]
                                </span>
                              </div>
                              <span style={{ fontSize: '10px', color: tokens.textMuted }}>
                                {con.classification}
                              </span>
                            </div>
                            <p style={{ margin: '0 0 6px 0', fontSize: '12.5px', color: tokens.textSecondary, lineHeight: 1.45 }}>
                              {con.description}
                            </p>
                            {con.evidence && con.evidence.length > 0 && (
                              <div
                                role="button"
                                tabIndex={0}
                                onClick={() => handleOpenSourcePage(con.evidence[0].pageNumber)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault()
                                    handleOpenSourcePage(con.evidence[0].pageNumber)
                                  }
                                }}
                                title={`Open source Page ${con.evidence[0].pageNumber} in Inspector`}
                                style={{
                                  marginTop: '6px',
                                  padding: '6px 10px',
                                  backgroundColor: tokens.bgSurface,
                                  borderLeft: '2px solid #E06C75',
                                  borderRadius: '0 4px 4px 0',
                                  fontSize: '11px',
                                  color: tokens.textSecondary,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '6px',
                                }}
                              >
                                <div style={{ fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  <span style={{ fontWeight: 600, color: '#E06C75', fontStyle: 'normal' }}>
                                    Page {con.evidence[0].pageNumber}:
                                  </span>{' '}
                                  "{con.evidence[0].excerpt}"
                                </div>
                                <ExternalLink size={11} color={tokens.textMuted} style={{ flexShrink: 0 }} />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* ── 5. CONCEPTS TO LEARN & PREREQUISITES ── */}
            <section
              style={{
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderMuted}`,
                borderRadius: '8px',
                padding: '24px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                }}
                onClick={() => toggleSection('concepts')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <BookOpen size={18} color={tokens.accentBrass} />
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: tokens.textPrimary }}>
                    Concepts to Learn & Prerequisites ({analysis.conceptsToLearn.length + analysis.prerequisites.length})
                  </h3>
                </div>
                <button style={{ background: 'none', border: 'none', color: tokens.textMuted, cursor: 'pointer' }}>
                  {collapsedSections['concepts'] ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                </button>
              </div>

              {!collapsedSections['concepts'] && (
                <div style={{ marginTop: '16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                  {/* Concepts */}
                  {analysis.conceptsToLearn.map((concept, idx) => (
                    <div
                      key={`concept-${idx}`}
                      style={{
                        backgroundColor: tokens.bgElevated,
                        border: `1px solid ${tokens.borderMuted}`,
                        borderRadius: '6px',
                        padding: '14px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '10.5px', fontWeight: 600, color: tokens.accentBrass, textTransform: 'uppercase' }}>
                          Core Concept
                        </span>
                        <button
                          onClick={() => {
                            setTutorAnchor({
                              type: 'CONCEPT',
                              title: concept.name,
                              excerpt: concept.whyItMatters,
                            })
                            setIsTutorOpen(true)
                          }}
                          title="Explore concept with Socratic Tutor"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '3px',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            border: `1px solid ${tokens.borderHairline}`,
                            backgroundColor: tokens.bgSurface,
                            color: tokens.accentBrass,
                            fontSize: '10px',
                            fontWeight: 500,
                            cursor: 'pointer',
                          }}
                        >
                          <GraduationCap size={11} />
                          <span>Ask Tutor</span>
                        </button>
                      </div>
                      <h4 style={{ margin: '4px 0 6px 0', fontSize: '14px', fontWeight: 600, color: tokens.textPrimary }}>
                        {concept.name}
                      </h4>
                      <p style={{ margin: '0 0 6px 0', fontSize: '12.5px', color: tokens.textSecondary, lineHeight: 1.4 }}>
                        {concept.whyItMatters}
                      </p>
                      {concept.prerequisiteConcepts && concept.prerequisiteConcepts.length > 0 && (
                        <div style={{ fontSize: '11px', color: tokens.textMuted, marginTop: '4px' }}>
                          <strong>Related prerequisites:</strong> {concept.prerequisiteConcepts.join(', ')}
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Prerequisites */}
                  {analysis.prerequisites.map((prereq, idx) => (
                    <div
                      key={`prereq-${idx}`}
                      style={{
                        backgroundColor: tokens.bgElevated,
                        border: `1px solid ${tokens.borderMuted}`,
                        borderRadius: '6px',
                        padding: '14px',
                      }}
                    >
                      <span style={{ fontSize: '10.5px', fontWeight: 600, color: tokens.textSecondary, textTransform: 'uppercase' }}>
                        Assumed Prerequisite
                      </span>
                      <h4 style={{ margin: '4px 0 6px 0', fontSize: '14px', fontWeight: 600, color: tokens.textPrimary }}>
                        {prereq.topic}
                      </h4>
                      <p style={{ margin: '0 0 6px 0', fontSize: '12.5px', color: tokens.textSecondary, lineHeight: 1.4 }}>
                        {prereq.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* ── 6. AMBIGUITIES & QUESTIONS FOR INSTRUCTOR ── */}
            {analysis.ambiguities && analysis.ambiguities.length > 0 && (
              <section
                style={{
                  backgroundColor: tokens.bgSurface,
                  border: `1px solid ${tokens.borderMuted}`,
                  borderRadius: '8px',
                  padding: '24px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    cursor: 'pointer',
                  }}
                  onClick={() => toggleSection('ambiguities')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <HelpCircle size={18} color="#E5C07B" />
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: tokens.textPrimary }}>
                      Ambiguities & Questions for Office Hours ({analysis.ambiguities.length})
                    </h3>
                  </div>
                  <button style={{ background: 'none', border: 'none', color: tokens.textMuted, cursor: 'pointer' }}>
                    {collapsedSections['ambiguities'] ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                  </button>
                </div>

                {!collapsedSections['ambiguities'] && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}>
                    {analysis.ambiguities.map((item, idx) => (
                      <div
                        key={`ambiguity-${idx}`}
                        style={{
                          backgroundColor: 'rgba(229, 192, 123, 0.05)',
                          border: '1px solid rgba(229, 192, 123, 0.25)',
                          borderRadius: '6px',
                          padding: '14px',
                        }}
                      >
                        <h4 style={{ margin: '0 0 4px 0', fontSize: '14px', fontWeight: 600, color: '#E5C07B' }}>
                          ❓ {item.description}
                        </h4>
                        <p style={{ margin: '0 0 6px 0', fontSize: '12.5px', color: tokens.textSecondary, lineHeight: 1.45 }}>
                          <strong>Impact:</strong> {item.impact}
                        </p>
                        {item.suggestedQuestionForInstructor && (
                          <div style={{ fontSize: '12px', color: tokens.textPrimary, backgroundColor: tokens.bgSurface, padding: '8px 12px', borderRadius: '4px' }}>
                            <strong>Suggested inquiry:</strong> {item.suggestedQuestionForInstructor}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>

      {/* ── SOURCE DOCUMENT DRAWER / INSPECTOR ── */}
      {isPageDrawerOpen && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            width: '460px',
            backgroundColor: tokens.bgSurface,
            borderLeft: `1px solid ${tokens.borderMuted}`,
            boxShadow: tokens.shadowFlap,
            display: 'flex',
            flexDirection: 'column',
            zIndex: 100,
          }}
        >
          {/* Drawer Header */}
          <div
            style={{
              padding: '16px 20px',
              borderBottom: `1px solid ${tokens.borderHairline}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileText size={16} color={tokens.accentBrass} />
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: tokens.textPrimary }}>
                Extracted PDF Pages
              </h3>
            </div>
            <button
              onClick={() => setIsPageDrawerOpen(false)}
              style={{ background: 'none', border: 'none', color: tokens.textMuted, cursor: 'pointer' }}
            >
              <X size={16} />
            </button>
          </div>

          {/* Page Selector Tabs */}
          <div
            style={{
              display: 'flex',
              gap: '6px',
              padding: '10px 16px',
              borderBottom: `1px solid ${tokens.borderHairline}`,
              overflowX: 'auto',
              flexShrink: 0,
            }}
          >
            {pagesList.map((p) => {
              const isSelected = selectedPageNumber === p.pageNumber
              return (
                <button
                  key={p.pageNumber}
                  onClick={() => setSelectedPageNumber(p.pageNumber)}
                  style={{
                    padding: '4px 10px',
                    backgroundColor: isSelected ? tokens.accentBrass : tokens.bgElevated,
                    color: isSelected ? '#0B0D0F' : tokens.textSecondary,
                    border: 'none',
                    borderRadius: '4px',
                    fontSize: '11.5px',
                    fontWeight: isSelected ? 700 : 500,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Page {p.pageNumber}
                </button>
              )
            })}
          </div>

          {/* Page Content Body */}
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '20px',
              fontFamily: tokens.fontMono,
              fontSize: '12px',
              lineHeight: 1.6,
              color: tokens.textSecondary,
              whiteSpace: 'pre-wrap',
            }}
          >
            {pagesList.find((p) => p.pageNumber === selectedPageNumber)?.text || 'No text on this page.'}
          </div>
        </div>
      )}

      {/* ── ADD CUSTOM MILESTONE MODAL ── */}
      {isAddMilestoneModalOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
          onClick={() => setIsAddMilestoneModalOpen(false)}
        >
          <div
            style={{
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${tokens.borderMuted}`,
              borderRadius: '8px',
              width: '420px',
              maxWidth: '90vw',
              padding: '24px',
              boxShadow: tokens.shadowFlap,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: tokens.textPrimary }}>
                Add Custom Milestone
              </h3>
              <button
                onClick={() => setIsAddMilestoneModalOpen(false)}
                style={{ background: 'none', border: 'none', color: tokens.textMuted, cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAddCustomMilestone} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', color: tokens.textSecondary, marginBottom: '6px' }}>
                  Milestone Title *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Set up local Git repository and starter Makefile"
                  value={newMilestoneTitle}
                  onChange={(e) => setNewMilestoneTitle(e.target.value)}
                  autoFocus
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textPrimary,
                    fontSize: '13px',
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: tokens.textSecondary, marginBottom: '6px' }}>
                  Description
                </label>
                <textarea
                  placeholder="Specific tasks or criteria to accomplish in this step"
                  value={newMilestoneDesc}
                  onChange={(e) => setNewMilestoneDesc(e.target.value)}
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textPrimary,
                    fontSize: '12.5px',
                    boxSizing: 'border-box',
                    outline: 'none',
                    resize: 'vertical',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: tokens.textSecondary, marginBottom: '6px' }}>
                  Rationale (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Ensures clean compilation before implementing data structures"
                  value={newMilestoneRationale}
                  onChange={(e) => setNewMilestoneRationale(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textPrimary,
                    fontSize: '12.5px',
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setIsAddMilestoneModalOpen(false)}
                  style={{
                    padding: '7px 14px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textSecondary,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '7px 16px',
                    backgroundColor: tokens.accentBrass,
                    border: 'none',
                    borderRadius: '6px',
                    color: '#0B0D0F',
                    fontWeight: 600,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  Add Milestone
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── EDIT MILESTONE MODAL ── */}
      {editingMilestone && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
          onClick={() => setEditingMilestone(null)}
        >
          <div
            style={{
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${tokens.borderMuted}`,
              borderRadius: '8px',
              width: '420px',
              maxWidth: '90vw',
              padding: '24px',
              boxShadow: tokens.shadowFlap,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: tokens.textPrimary }}>
                Edit Milestone
              </h3>
              <button
                onClick={() => setEditingMilestone(null)}
                style={{ background: 'none', border: 'none', color: tokens.textMuted, cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveMilestoneEdit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', color: tokens.textSecondary, marginBottom: '6px' }}>
                  Milestone Title
                </label>
                <input
                  type="text"
                  value={editingMilestone.title}
                  onChange={(e) => setEditingMilestone({ ...editingMilestone, title: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textPrimary,
                    fontSize: '13px',
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: tokens.textSecondary, marginBottom: '6px' }}>
                  Description
                </label>
                <textarea
                  value={editingMilestone.description}
                  onChange={(e) => setEditingMilestone({ ...editingMilestone, description: e.target.value })}
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textPrimary,
                    fontSize: '12.5px',
                    boxSizing: 'border-box',
                    outline: 'none',
                    resize: 'vertical',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: tokens.textSecondary, marginBottom: '6px' }}>
                  Rationale (optional)
                </label>
                <input
                  type="text"
                  value={editingMilestone.rationale || ''}
                  onChange={(e) => setEditingMilestone({ ...editingMilestone, rationale: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textPrimary,
                    fontSize: '12.5px',
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setEditingMilestone(null)}
                  style={{
                    padding: '7px 14px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textSecondary,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '7px 16px',
                    backgroundColor: tokens.accentBrass,
                    border: 'none',
                    borderRadius: '6px',
                    color: '#0B0D0F',
                    fontWeight: 600,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── SOCRATIC TUTOR DRAWER ── */}
      <SocraticTutorDrawer
        isOpen={isTutorOpen}
        onClose={() => setIsTutorOpen(false)}
        courseId={courseId}
        courseCode={course?.code}
        courseName={course?.title}
        assignmentId={documentId}
        assignmentTitle={analysis?.overview?.assignmentTitle || document?.fileName}
        assignmentSummary={analysis?.overview?.summary}
        requirements={analysis?.requirements?.map((r) => ({ id: r.id, title: r.statement, description: r.statement }))}
        deliverables={analysis?.deliverables?.map((d) => ({ id: d.id, title: d.title }))}
        constraints={analysis?.constraints?.map((c) => c.description)}
        concepts={analysis?.conceptsToLearn?.map((c) => c.name)}
        anchor={tutorAnchor}
        onClearAnchor={() => setTutorAnchor(null)}
        onOpenSourcePage={handleOpenSourcePage}
        tokens={tokens}
      />
    </div>
  )
}
