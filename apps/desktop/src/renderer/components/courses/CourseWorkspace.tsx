/**
 * REBASE-IMPLEMENTATION-003: First Student Workflow
 * Course Workspace — Assignments List, Ingestion Flow, and Keyword Search
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'
import { PortolanCheckbox } from '../ui/index.js'
import {
  completeMeridianActivity,
  failMeridianActivity,
  startMeridianActivity,
} from '../studio/meridianActivityStore.js'
import type {
  CourseRecord,
  CourseDocumentRecord,
  StudentAssignmentPlan,
  CourseSearchResult,
  SearchResultItem,
  DocumentExtractionStatus,
} from '../../../types.js'
import {
  ArrowLeft,
  Upload,
  FileText,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Trash2,
  ChevronRight,
  ExternalLink,
  Loader2,
  X,
  FileCheck,
  Sparkles,
  FolderOpen,
} from 'lucide-react'

export interface CourseWorkspaceProps {
  readonly courseId: string
  readonly tokens: FolioThemeTokens
  readonly onBack: () => void
  readonly onOpenAssignment: (documentId: string) => void
  readonly onViewOnMap?: () => void
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

export const CourseWorkspace: React.FC<CourseWorkspaceProps> = ({
  courseId,
  tokens,
  onBack,
  onOpenAssignment,
  onViewOnMap,
}) => {
  const [course, setCourse] = useState<CourseRecord | null>(null)
  const [documents, setDocuments] = useState<readonly CourseDocumentRecord[]>([])
  const [ocrRunningDocId, setOcrRunningDocId] = useState<string | null>(null)
  const [visionDoc, setVisionDoc] = useState<CourseDocumentRecord | null>(null)
  const [visionPrompt, setVisionPrompt] = useState('Explain the diagram, equations, or handwritten notes on this page.')
  const [visionImage, setVisionImage] = useState<{ mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; dataBase64: string; label: string } | null>(null)
  const [visionConsent, setVisionConsent] = useState(false)
  const [visionResult, setVisionResult] = useState<string | null>(null)
  const [visionError, setVisionError] = useState<string | null>(null)
  const [visionRunning, setVisionRunning] = useState(false)
  const [plansByDocId, setPlansByDocId] = useState<Record<string, StudentAssignmentPlan>>({})
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'ASSIGNMENTS' | 'SEARCH' | 'NOTES'>('ASSIGNMENTS')

  // Notes state
  const [courseNotes, setCourseNotes] = useState<any[]>([])
  const [newNoteTitle, setNewNoteTitle] = useState('')
  const [newNoteContent, setNewNoteContent] = useState('')
  const [isSavingNote, setIsSavingNote] = useState(false)

  // Search state
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<readonly SearchResultItem[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  // Ingestion state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [importFilePath, setImportFilePath] = useState('')
  const [isIngesting, setIsIngesting] = useState(false)
  const [ingestionError, setIngestionError] = useState<string | null>(null)
  const [ingestionStatusText, setIngestionStatusText] = useState<string | null>(null)

  // Document deletion modal
  const [docToDelete, setDocToDelete] = useState<CourseDocumentRecord | null>(null)
  const [isDeletingDoc, setIsDeletingDoc] = useState(false)

  // Load course details, documents, and student milestone plans
  const loadWorkspaceData = useCallback(async () => {
    try {
      setLoading(true)
      const bridge = getDesktopBridge()
      if (!bridge) return

      // Load course
      let currentCourse: CourseRecord | null = null
      if (bridge.getCourse) {
        currentCourse = await bridge.getCourse(courseId)
        setCourse(currentCourse)
      }

      // Record recent course activity
      if (bridge.recordActivity && currentCourse) {
        bridge.recordActivity({
          activityType: 'COURSE',
          entityId: currentCourse.id,
          title: `${currentCourse.code}: ${currentCourse.title}`,
          subtitle: currentCourse.term,
          courseId: currentCourse.id,
        }).catch(() => {})
      }

      // Load documents
      if (bridge.listCourseDocuments) {
        const docs = await bridge.listCourseDocuments(courseId)
        setDocuments(docs)

        // Load assignment plans for each document
        if (bridge.getAssignmentPlan) {
          const plansMap: Record<string, StudentAssignmentPlan> = {}
          for (const doc of docs) {
            const plan = await bridge.getAssignmentPlan(doc.id)
            if (plan) {
              plansMap[doc.id] = plan
            }
          }
          setPlansByDocId(plansMap)
        }
      }

      // Load course notes
      if (bridge.listIdeas) {
        const allNotes = await bridge.listIdeas({ collection: 'STUDY_NOTE' })
        const cTitle = currentCourse?.title?.toLowerCase() || ''
        const cCode = currentCourse?.code?.toLowerCase() || ''
        const filtered = allNotes.filter((n: any) => {
          const s = (n.subject || '').toLowerCase()
          return s === cTitle || s === cCode || (n.tags || []).includes(cCode)
        })
        setCourseNotes(filtered)
      }
    } catch (err) {
      console.error('Failed to load course workspace data:', err)
    } finally {
      setLoading(false)
    }
  }, [courseId])

  // Handle Note Creation
  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newNoteTitle.trim() || !newNoteContent.trim()) return
    const bridge = getDesktopBridge()
    if (!bridge?.saveIdea) return

    try {
      setIsSavingNote(true)
      const saved = await bridge.saveIdea({
        title: newNoteTitle.trim(),
        originalText: newNoteContent.trim(),
        collection: 'STUDY_NOTE',
        subject: course?.title || 'General',
        tags: [course?.code || 'course', 'study-note'],
      })
      if (bridge.recordActivity) {
        await bridge.recordActivity({
          activityType: 'NOTE',
          entityId: saved.id,
          title: newNoteTitle.trim(),
          subtitle: `Note • ${course?.code || ''}`,
          courseId,
        })
      }
      setNewNoteTitle('')
      setNewNoteContent('')
      await loadWorkspaceData()
    } catch (err) {
      console.warn('Failed to save study note:', err)
    } finally {
      setIsSavingNote(false)
    }
  }

  useEffect(() => {
    loadWorkspaceData()
  }, [loadWorkspaceData])

  // Link Local Coursework Folder
  const handlePickAndLinkFolder = async () => {
    try {
      const bridge = getDesktopBridge()
      if (!bridge?.library?.selectFolder || !bridge?.linkCourseFolder) return
      const res = await bridge.library.selectFolder()
      if (res && !res.cancelled && res.folderPath) {
        await bridge.linkCourseFolder(courseId, res.folderPath)
        await loadWorkspaceData()
      }
    } catch (err) {
      console.error('Failed to link folder:', err)
    }
  }

  // Native PDF File Picker
  const handlePickFile = async () => {
    try {
      setIngestionError(null)
      const bridge = getDesktopBridge()
      if (bridge?.pickPdfFile) {
        const res = await bridge.pickPdfFile()
        if (!res.canceled && res.filePath) {
          setImportFilePath(res.filePath)
          setIsImportModalOpen(true)
        }
      } else {
        setIsImportModalOpen(true)
      }
    } catch (err: any) {
      setIngestionError(err.message || 'File picker failed')
    }
  }

  // Execute PDF Ingestion
  const handleExecuteImport = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!importFilePath.trim()) {
      setIngestionError('Please select or specify a valid PDF file path.')
      return
    }

    const actId = startMeridianActivity({
      kind: 'Resource import',
      label: `Importing document into ${course?.title || 'course'}`,
      progressPct: null,
    })
    try {
      setIsIngesting(true)
      setIngestionError(null)
      setIngestionStatusText('Extracting pages and indexing text with SQLite FTS5...')

      const bridge = getDesktopBridge()
      if (!bridge?.ingestCourseDocument) {
        throw new Error('ingestCourseDocument bridge unavailable')
      }

      const res = await bridge.ingestCourseDocument({
        courseId,
        filePath: importFilePath.trim(),
      })

      if (!res.success) {
        throw new Error(res.errorMessage || 'Ingestion failed')
      }

      completeMeridianActivity(actId, 'Document imported & indexed')
      setIsImportModalOpen(false)
      setImportFilePath('')
      setIngestionStatusText(null)
      loadWorkspaceData()
    } catch (err: any) {
      failMeridianActivity(actId, err?.message || 'Document import failed')
      setIngestionError(err.message || 'Failed to import assignment PDF')
    } finally {
      setIsIngesting(false)
    }
  }

  // Delete Document
  const handleDeleteDocument = async () => {
    if (!docToDelete) return
    try {
      setIsDeletingDoc(true)
      const bridge = getDesktopBridge()
      if (bridge?.deleteCourseDocument) {
        await bridge.deleteCourseDocument(docToDelete.id)
      }
      setDocToDelete(null)
      loadWorkspaceData()
    } catch (err) {
      console.error('Delete document failed:', err)
    } finally {
      setIsDeletingDoc(false)
    }
  }

  // Execute Course-Level Keyword Search
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!searchQuery.trim()) {
      setSearchResults([])
      setHasSearched(false)
      return
    }

    try {
      setIsSearching(true)
      setHasSearched(true)
      const bridge = getDesktopBridge()
      if (bridge?.searchCourseDocuments) {
        const res = await bridge.searchCourseDocuments({
          courseId,
          query: searchQuery.trim(),
          limit: 25,
        })
        setSearchResults(res.results || [])
      }
    } catch (err) {
      console.error('Search failed:', err)
    } finally {
      setIsSearching(false)
    }
  }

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
      }}
    >
      {/* ── HEADER ── */}
      <header
        style={{
          padding: '18px 32px 14px 32px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: tokens.bgSurface,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button
            onClick={onBack}
            title="Return to Course Hub"
            aria-label="Back to Course Hub"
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
              fontFamily: tokens.fontSans,
              cursor: 'pointer',
              transition: 'color 0.15s ease',
            }}
            onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.color = tokens.textPrimary)}
            onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.color = tokens.textSecondary)}
          >
            <ArrowLeft size={14} />
            <span>Courses</span>
          </button>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span
                style={{
                  fontSize: '15px',
                  fontWeight: 700,
                  fontFamily: tokens.fontMono,
                  color: courseColor,
                  letterSpacing: '0.04em',
                }}
              >
                {course?.code || 'Loading...'}
              </span>
              <h1
                style={{
                  margin: 0,
                  fontSize: '17px',
                  fontWeight: 600,
                  fontFamily: tokens.fontSans,
                  color: tokens.textPrimary,
                }}
              >
                {course?.title || ''}
              </h1>
              {course?.term && (
                <span
                  style={{
                    fontSize: '11px',
                    color: tokens.textSecondary,
                    backgroundColor: tokens.bgElevated,
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontFamily: tokens.fontSans,
                  }}
                >
                  {course.term}
                </span>
              )}
              {course?.department && (
                <span
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 600,
                    color: tokens.accentBrass,
                    backgroundColor: 'rgba(212, 163, 115, 0.12)',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontFamily: tokens.fontMono,
                  }}
                >
                  {course.department}
                </span>
              )}
            </div>

            {/* Connected Coursework Folder */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
              {course?.folderPath ? (
                <>
                  <span
                    style={{
                      fontSize: '11px',
                      color: tokens.textSecondary,
                      fontFamily: tokens.fontMono,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      maxWidth: '380px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={course.folderPath}
                  >
                    <FolderOpen size={11} color={tokens.accentBrass} />
                    <span>{course.folderPath}</span>
                  </span>
                  <button
                    onClick={() => {
                      getDesktopBridge()?.library?.revealFile?.(course.folderPath!)
                    }}
                    title="Reveal in File Explorer"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: tokens.accentBrass,
                      cursor: 'pointer',
                      fontSize: '11px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '3px',
                      padding: '1px 4px',
                    }}
                  >
                    <ExternalLink size={10} />
                    <span>Reveal</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={handlePickAndLinkFolder}
                  style={{
                    background: 'none',
                    border: `1px dashed ${tokens.borderMuted}`,
                    borderRadius: '4px',
                    color: tokens.textSecondary,
                    cursor: 'pointer',
                    fontSize: '11px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '2px 8px',
                  }}
                >
                  <FolderOpen size={11} />
                  <span>Link Local Coursework Folder</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Navigation Tabs */}
          <div
            style={{
              display: 'flex',
              backgroundColor: tokens.bgElevated,
              padding: '3px',
              borderRadius: '6px',
              border: `1px solid ${tokens.borderMuted}`,
            }}
          >
            <button
              onClick={() => setActiveTab('ASSIGNMENTS')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 12px',
                backgroundColor: activeTab === 'ASSIGNMENTS' ? tokens.bgSurface : 'transparent',
                color: activeTab === 'ASSIGNMENTS' ? tokens.textPrimary : tokens.textMuted,
                border: 'none',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: activeTab === 'ASSIGNMENTS' ? 600 : 400,
                cursor: 'pointer',
              }}
            >
              <FileText size={13} />
              <span>Assignments ({documents.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('SEARCH')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 12px',
                backgroundColor: activeTab === 'SEARCH' ? tokens.bgSurface : 'transparent',
                color: activeTab === 'SEARCH' ? tokens.textPrimary : tokens.textMuted,
                border: 'none',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: activeTab === 'SEARCH' ? 600 : 400,
                cursor: 'pointer',
              }}
            >
              <Search size={13} />
              <span>Course Search</span>
            </button>
            <button
              onClick={() => setActiveTab('NOTES')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 12px',
                backgroundColor: activeTab === 'NOTES' ? tokens.bgSurface : 'transparent',
                color: activeTab === 'NOTES' ? tokens.textPrimary : tokens.textMuted,
                border: 'none',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: activeTab === 'NOTES' ? 600 : 400,
                cursor: 'pointer',
              }}
            >
              <span>📝</span>
              <span>Study Notes ({courseNotes.length})</span>
            </button>
          </div>

          {/* View on Knowledge Map Button */}
          {onViewOnMap && (
            <button
              onClick={onViewOnMap}
              title="View this course on Portolan Knowledge Map"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                backgroundColor: tokens.bgElevated,
                color: tokens.accentBrass,
                border: `1px solid ${tokens.accentBrass}`,
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <span>🗺️</span>
              <span>View on Map</span>
            </button>
          )}

          {/* Import Assignment Button */}
          <button
            id="workspace-import-pdf-btn"
            onClick={handlePickFile}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              backgroundColor: tokens.accentBrass,
              color: '#0B0D0F',
              border: 'none',
              borderRadius: '6px',
              fontWeight: 600,
              fontSize: '12.5px',
              fontFamily: tokens.fontSans,
              cursor: 'pointer',
            }}
          >
            <Upload size={14} />
            <span>Import Assignment PDF</span>
          </button>
        </div>
      </header>

      {/* ── BODY ── */}
      <main
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '24px 32px',
          boxSizing: 'border-box',
        }}
      >
        {activeTab === 'ASSIGNMENTS' ? (
          <div>
            {loading ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '200px',
                  color: tokens.textMuted,
                  fontSize: '13px',
                }}
              >
                Loading assignments...
              </div>
            ) : documents.length === 0 ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '320px',
                  backgroundColor: tokens.bgSurface,
                  border: `1px dashed ${tokens.borderMuted}`,
                  borderRadius: '10px',
                  padding: '32px',
                  textAlign: 'center',
                }}
              >
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    backgroundColor: tokens.bgElevated,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '14px',
                  }}
                >
                  <FileText size={22} color={tokens.accentBrass} />
                </div>
                <h3
                  style={{
                    margin: '0 0 6px 0',
                    fontSize: '16px',
                    fontWeight: 600,
                    color: tokens.textPrimary,
                  }}
                >
                  No assignments imported for this course
                </h3>
                <p
                  style={{
                    margin: '0 0 18px 0',
                    fontSize: '13px',
                    color: tokens.textSecondary,
                    maxWidth: '400px',
                    lineHeight: 1.5,
                  }}
                >
                  Import an assignment specification PDF. Portolan will extract its pages, index its contents, and
                  produce a structured, evidence-grounded breakdown.
                </p>
                <button
                  onClick={handlePickFile}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 16px',
                    backgroundColor: tokens.accentBrass,
                    color: '#0B0D0F',
                    border: 'none',
                    borderRadius: '6px',
                    fontWeight: 600,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  <Upload size={15} />
                  <span>Select Assignment PDF</span>
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {documents.map((doc) => {
                  const plan = plansByDocId[doc.id]
                  const totalMilestones = plan?.milestones?.length ?? 0
                  const completedMilestones = plan?.milestones?.filter((m) => m.completed)?.length ?? 0
                  const progressPct =
                    totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0

                  return (
                    <div
                      key={doc.id}
                      id={`assignment-card-${doc.id}`}
                      style={{
                        backgroundColor: tokens.bgSurface,
                        border: `1px solid ${tokens.borderMuted}`,
                        borderRadius: '8px',
                        padding: '18px 22px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        transition: 'border-color 0.15s ease',
                      }}
                    >
                      {/* Left: Document Info */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                        <div
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '6px',
                            backgroundColor: tokens.bgElevated,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <FileText size={20} color={courseColor} />
                        </div>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <h3
                              style={{
                                margin: 0,
                                fontSize: '15px',
                                fontWeight: 600,
                                color: tokens.textPrimary,
                              }}
                            >
                              {doc.fileName}
                            </h3>

                            {/* Extraction Status Badge */}
                            {doc.extractionStatus === 'INDEXED' && (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  fontSize: '11px',
                                  fontWeight: 500,
                                  color: '#98C379',
                                  backgroundColor: 'rgba(152, 195, 121, 0.12)',
                                  padding: '2px 7px',
                                  borderRadius: '4px',
                                }}
                              >
                                <CheckCircle2 size={12} />
                                <span>Indexed ({doc.pageCount} pages)</span>
                              </span>
                            )}
                            {doc.extractionStatus === 'EXTRACTING' && (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  fontSize: '11px',
                                  fontWeight: 500,
                                  color: '#61AFEF',
                                  backgroundColor: 'rgba(97, 175, 239, 0.12)',
                                  padding: '2px 7px',
                                  borderRadius: '4px',
                                }}
                              >
                                <Loader2 size={12} className="animate-spin" />
                                <span>Extracting...</span>
                              </span>
                            )}
                            {doc.extractionStatus === 'NO_EXTRACTABLE_TEXT' && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '11px',
                                    fontWeight: 500,
                                    color: '#E5C07B',
                                    backgroundColor: 'rgba(229, 192, 123, 0.12)',
                                    padding: '2px 7px',
                                    borderRadius: '4px',
                                  }}
                                >
                                  <AlertTriangle size={12} />
                                  <span>Scanned PDF (No text)</span>
                                </span>
                                <button
                                  type="button"
                                  disabled={ocrRunningDocId === doc.id}
                                  onClick={async (e) => {
                                    e.stopPropagation()
                                    const bridge = getDesktopBridge()
                                    if (!bridge?.ocrReindexDocument) return
                                    setOcrRunningDocId(doc.id)
                                    const ocrActId = startMeridianActivity({
                                      kind: 'Local OCR',
                                      label: `Running offline OCR on ${doc.fileName}`,
                                      progressPct: null,
                                    })
                                    try {
                                      const res = await bridge.ocrReindexDocument(doc.id)
                                      if (res.success) {
                                        completeMeridianActivity(ocrActId, `OCR complete: ${doc.fileName}`)
                                        if (bridge.listCourseDocuments) {
                                          const refreshed = await bridge.listCourseDocuments(courseId)
                                          setDocuments(refreshed)
                                        }
                                      } else {
                                        failMeridianActivity(ocrActId, `OCR failed: ${doc.fileName}`)
                                      }
                                    } catch {
                                      failMeridianActivity(ocrActId, `OCR failed: ${doc.fileName}`)
                                    } finally {
                                      setOcrRunningDocId(null)
                                    }
                                  }}
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    padding: '2px 8px',
                                    borderRadius: '4px',
                                    border: `1px solid ${tokens.accentBrass}`,
                                    backgroundColor: 'transparent',
                                    color: tokens.accentBrass,
                                    cursor: ocrRunningDocId === doc.id ? 'wait' : 'pointer',
                                  }}
                                >
                                  {ocrRunningDocId === doc.id ? 'Running OCR…' : 'Run Local OCR'}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setVisionDoc(doc)
                                    setVisionResult(null)
                                    setVisionError(null)
                                  }}
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    padding: '2px 8px',
                                    borderRadius: '4px',
                                    border: `1px solid ${tokens.borderMuted}`,
                                    backgroundColor: 'transparent',
                                    color: tokens.textSecondary,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Vision Analyze
                                </button>
                              </span>
                            )}
                            {doc.extractionStatus === 'FAILED' && (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  fontSize: '11px',
                                  fontWeight: 500,
                                  color: '#E06C75',
                                  backgroundColor: 'rgba(224, 108, 117, 0.12)',
                                  padding: '2px 7px',
                                  borderRadius: '4px',
                                }}
                              >
                                <AlertTriangle size={12} />
                                <span>Failed</span>
                              </span>
                            )}
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '12px',
                              marginTop: '6px',
                              fontSize: '12px',
                              color: tokens.textSecondary,
                            }}
                          >
                            <span>{formatBytes(doc.fileSizeBytes)}</span>
                            <span>•</span>
                            <span>Added {new Date(doc.createdAt).toLocaleDateString()}</span>
                            {doc.errorMessage && (
                              <>
                                <span>•</span>
                                <span style={{ color: '#E06C75' }}>{doc.errorMessage}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Milestone Progress & Actions */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                        {/* Milestone progress pill if plan exists */}
                        {plan && totalMilestones > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span
                                style={{
                                  fontSize: '11.5px',
                                  fontWeight: 600,
                                  color:
                                    plan.status === 'COMPLETED'
                                      ? '#98C379'
                                      : plan.status === 'IN_PROGRESS'
                                      ? '#61AFEF'
                                      : tokens.textMuted,
                                }}
                              >
                                {plan.status === 'COMPLETED'
                                  ? 'Completed'
                                  : plan.status === 'IN_PROGRESS'
                                  ? 'In Progress'
                                  : 'Not Started'}
                              </span>
                              <span style={{ fontSize: '11px', color: tokens.textSecondary }}>
                                ({completedMilestones}/{totalMilestones} milestones)
                              </span>
                            </div>

                            {/* Progress bar */}
                            <div
                              style={{
                                width: '120px',
                                height: '5px',
                                backgroundColor: tokens.bgElevated,
                                borderRadius: '3px',
                                overflow: 'hidden',
                              }}
                            >
                              <div
                                style={{
                                  width: `${progressPct}%`,
                                  height: '100%',
                                  backgroundColor: plan.status === 'COMPLETED' ? '#98C379' : tokens.accentBrass,
                                  transition: 'width 0.2s ease',
                                }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span style={{ fontSize: '11.5px', color: tokens.textMuted }}>No plan yet</span>
                        )}

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <button
                            id={`open-breakdown-btn-${doc.id}`}
                            onClick={() => onOpenAssignment(doc.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '6px 14px',
                              backgroundColor: tokens.bgElevated,
                              border: `1px solid ${tokens.borderMuted}`,
                              borderRadius: '6px',
                              color: tokens.textPrimary,
                              fontWeight: 600,
                              fontSize: '12px',
                              cursor: 'pointer',
                              transition: 'border-color 0.15s ease',
                            }}
                            onMouseEnter={(e) =>
                              ((e.currentTarget as HTMLElement).style.borderColor = tokens.accentBrass)
                            }
                            onMouseLeave={(e) =>
                              ((e.currentTarget as HTMLElement).style.borderColor = tokens.borderMuted)
                            }
                          >
                            <Sparkles size={13} color={tokens.accentBrass} />
                            <span>Breakdown</span>
                            <ChevronRight size={14} color={tokens.textMuted} />
                          </button>

                          <button
                            title="Delete Assignment"
                            aria-label={`Delete ${doc.fileName}`}
                            onClick={() => setDocToDelete(doc)}
                            style={{
                              backgroundColor: 'transparent',
                              border: 'none',
                              color: tokens.textMuted,
                              cursor: 'pointer',
                              padding: '6px',
                              borderRadius: '4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                            onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.color = '#E06C75')}
                            onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.color = tokens.textMuted)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'SEARCH' ? (
          /* ── COURSE SEARCH TAB ── */
          <div>
            <form onSubmit={handleSearch} style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
              <div style={{ flex: 1, position: 'relative' }}>
                <Search
                  size={15}
                  color={tokens.textMuted}
                  style={{ position: 'absolute', left: '12px', top: '10px' }}
                />
                <input
                  type="text"
                  placeholder="Search keywords, concepts, or requirements across all course PDFs..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px 8px 36px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textPrimary,
                    fontSize: '13px',
                    fontFamily: tokens.fontSans,
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={isSearching}
                style={{
                  padding: '8px 16px',
                  backgroundColor: tokens.accentBrass,
                  color: '#0B0D0F',
                  border: 'none',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '12.5px',
                  cursor: isSearching ? 'not-allowed' : 'pointer',
                }}
              >
                {isSearching ? 'Searching...' : 'Search'}
              </button>
            </form>

            {isSearching ? (
              <div style={{ textAlign: 'center', padding: '40px', color: tokens.textMuted, fontSize: '13px' }}>
                Searching indexed document chunks...
              </div>
            ) : hasSearched && searchResults.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '40px',
                  backgroundColor: tokens.bgSurface,
                  borderRadius: '8px',
                  border: `1px solid ${tokens.borderMuted}`,
                }}
              >
                <p style={{ margin: 0, fontSize: '13px', color: tokens.textSecondary }}>
                  No matches found for "{searchQuery}". Try different keywords.
                </p>
              </div>
            ) : searchResults.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ fontSize: '12px', color: tokens.textMuted }}>
                  Found {searchResults.length} matching sections:
                </div>
                {searchResults.map((item) => (
                  <div
                    key={item.chunkId}
                    onClick={() => onOpenAssignment(item.documentId)}
                    style={{
                      backgroundColor: tokens.bgSurface,
                      border: `1px solid ${tokens.borderMuted}`,
                      borderRadius: '6px',
                      padding: '14px 18px',
                      cursor: 'pointer',
                    }}
                    onMouseEnter={(e) =>
                      ((e.currentTarget as HTMLElement).style.borderColor = tokens.accentBrass)
                    }
                    onMouseLeave={(e) =>
                      ((e.currentTarget as HTMLElement).style.borderColor = tokens.borderMuted)
                    }
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: 600, color: tokens.textPrimary }}>
                          {item.fileName}
                        </span>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 600,
                            fontFamily: tokens.fontMono,
                            backgroundColor: 'rgba(212, 163, 115, 0.14)',
                            color: tokens.accentBrass,
                            padding: '2px 6px',
                            borderRadius: '4px',
                          }}
                        >
                          Page {item.pageNumber}
                        </span>
                      </div>
                      <span style={{ fontSize: '11px', color: tokens.textMuted }}>Click to view assignment</span>
                    </div>

                    <div
                      style={{
                        fontSize: '12.5px',
                        color: tokens.textSecondary,
                        lineHeight: 1.5,
                        fontFamily: tokens.fontSans,
                      }}
                      dangerouslySetInnerHTML={{ __html: item.snippet }}
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          /* ── COURSE STUDY NOTES TAB ── */
          <div>
            {/* Create Study Note Form */}
            <div
              style={{
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderMuted}`,
                borderRadius: '8px',
                padding: '20px',
                marginBottom: '24px',
              }}
            >
              <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 600, color: tokens.textPrimary }}>
                📝 Create Course Study Note
              </h3>
              <form onSubmit={handleCreateNote} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <input
                  type="text"
                  value={newNoteTitle}
                  onChange={(e) => setNewNoteTitle(e.target.value)}
                  placeholder={`Note title (e.g. "${course?.code || 'Course'} Week 2: Key Theorems & Proofs")`}
                  style={{
                    padding: '8px 12px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textPrimary,
                    fontSize: '13px',
                    outline: 'none',
                  }}
                />
                <textarea
                  value={newNoteContent}
                  onChange={(e) => setNewNoteContent(e.target.value)}
                  placeholder="Study notes, personal summary, formulas (supports LaTeX math with $...$ and $$...$$)..."
                  rows={4}
                  style={{
                    padding: '8px 12px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textPrimary,
                    fontSize: '13px',
                    outline: 'none',
                    resize: 'vertical',
                    fontFamily: tokens.fontSans,
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="submit"
                    disabled={isSavingNote || !newNoteTitle.trim() || !newNoteContent.trim()}
                    style={{
                      padding: '8px 16px',
                      backgroundColor: tokens.accentBrass,
                      color: '#0B0D0F',
                      border: 'none',
                      borderRadius: '6px',
                      fontWeight: 600,
                      fontSize: '12.5px',
                      cursor: isSavingNote || !newNoteTitle.trim() || !newNoteContent.trim() ? 'not-allowed' : 'pointer',
                      opacity: isSavingNote || !newNoteTitle.trim() || !newNoteContent.trim() ? 0.6 : 1,
                    }}
                  >
                    {isSavingNote ? 'Saving...' : 'Save Study Note'}
                  </button>
                </div>
              </form>
            </div>

            {/* Notes List */}
            {courseNotes.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '40px',
                  backgroundColor: tokens.bgSurface,
                  borderRadius: '8px',
                  border: `1px solid ${tokens.borderMuted}`,
                }}
              >
                <p style={{ margin: 0, fontSize: '13px', color: tokens.textSecondary }}>
                  No study notes created for this course yet. Write your first note above to capture lecture takeaways,
                  proofs, and assignment tips.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ fontSize: '12px', color: tokens.textMuted }}>
                  {courseNotes.length} study note{courseNotes.length === 1 ? '' : 's'} recorded:
                </div>
                {courseNotes.map((note) => (
                  <div
                    key={note.id}
                    style={{
                      backgroundColor: tokens.bgSurface,
                      border: `1px solid ${tokens.borderMuted}`,
                      borderRadius: '6px',
                      padding: '16px 20px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '14px', fontWeight: 600, color: tokens.textPrimary }}>
                        {note.title}
                      </span>
                      <span style={{ fontSize: '11px', color: tokens.textMuted }}>
                        {note.updatedAt ? new Date(note.updatedAt).toLocaleDateString() : ''}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: '12.5px',
                        color: tokens.textSecondary,
                        lineHeight: 1.6,
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {note.originalText || note.text}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ── IMPORT PDF MODAL ── */}
      {isImportModalOpen && (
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
          onClick={() => !isIngesting && setIsImportModalOpen(false)}
        >
          <div
            style={{
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${tokens.borderMuted}`,
              borderRadius: '8px',
              width: '460px',
              maxWidth: '90vw',
              padding: '24px',
              boxShadow: tokens.shadowFlap,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '16px',
              }}
            >
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: tokens.textPrimary }}>
                Import Assignment PDF
              </h3>
              <button
                disabled={isIngesting}
                onClick={() => setIsImportModalOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: tokens.textMuted,
                  cursor: isIngesting ? 'not-allowed' : 'pointer',
                  padding: '4px',
                }}
              >
                <X size={16} />
              </button>
            </div>

            {ingestionError && (
              <div
                style={{
                  padding: '8px 12px',
                  backgroundColor: 'rgba(224, 108, 117, 0.12)',
                  border: '1px solid rgba(224, 108, 117, 0.3)',
                  borderRadius: '4px',
                  color: '#E06C75',
                  fontSize: '12px',
                  marginBottom: '14px',
                }}
              >
                {ingestionError}
              </div>
            )}

            <form onSubmit={handleExecuteImport} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: tokens.textSecondary,
                    marginBottom: '6px',
                  }}
                >
                  Assignment PDF Path
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    placeholder="C:\Users\...\assignment1.pdf"
                    value={importFilePath}
                    onChange={(e) => setImportFilePath(e.target.value)}
                    disabled={isIngesting}
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      backgroundColor: tokens.bgElevated,
                      border: `1px solid ${tokens.borderMuted}`,
                      borderRadius: '6px',
                      color: tokens.textPrimary,
                      fontSize: '12.5px',
                      fontFamily: tokens.fontMono,
                      boxSizing: 'border-box',
                      outline: 'none',
                    }}
                  />
                  <button
                    type="button"
                    disabled={isIngesting}
                    onClick={async () => {
                      const bridge = getDesktopBridge()
                      if (bridge?.pickPdfFile) {
                        const res = await bridge.pickPdfFile()
                        if (!res.canceled && res.filePath) {
                          setImportFilePath(res.filePath)
                        }
                      }
                    }}
                    style={{
                      padding: '8px 12px',
                      backgroundColor: tokens.bgElevated,
                      border: `1px solid ${tokens.borderMuted}`,
                      borderRadius: '6px',
                      color: tokens.textSecondary,
                      fontSize: '12px',
                      cursor: isIngesting ? 'not-allowed' : 'pointer',
                    }}
                  >
                    Browse
                  </button>
                </div>
              </div>

              {ingestionStatusText && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '12px',
                    color: tokens.accentBrass,
                  }}
                >
                  <Loader2 size={14} className="animate-spin" />
                  <span>{ingestionStatusText}</span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  disabled={isIngesting}
                  onClick={() => setIsImportModalOpen(false)}
                  style={{
                    padding: '7px 14px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textSecondary,
                    fontSize: '12.5px',
                    cursor: isIngesting ? 'not-allowed' : 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isIngesting}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 16px',
                    backgroundColor: tokens.accentBrass,
                    border: 'none',
                    borderRadius: '6px',
                    color: '#0B0D0F',
                    fontWeight: 600,
                    fontSize: '12.5px',
                    cursor: isIngesting ? 'not-allowed' : 'pointer',
                    opacity: isIngesting ? 0.7 : 1,
                  }}
                >
                  {isIngesting && <Loader2 size={13} className="animate-spin" />}
                  <span>{isIngesting ? 'Ingesting...' : 'Import & Index'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DELETE DOCUMENT MODAL ── */}
      {visionDoc && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 60,
            padding: '16px',
          }}
          onClick={() => setVisionDoc(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '520px',
              borderRadius: '10px',
              border: `1px solid ${tokens.borderHairline}`,
              backgroundColor: tokens.bgSurface,
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>
                Multimodal Vision Analysis — {visionDoc.fileName}
              </h3>
              <button
                type="button"
                onClick={() => setVisionDoc(null)}
                style={{ background: 'transparent', border: 'none', color: tokens.textMuted, cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return
                const reader = new FileReader()
                reader.onload = () => {
                  const res = typeof reader.result === 'string' ? reader.result : ''
                  const b64 = res.includes(',') ? res.split(',')[1] ?? '' : res
                  if (b64) {
                    setVisionImage({
                      mimeType: (file.type || 'image/png') as 'image/png' | 'image/jpeg' | 'image/webp',
                      dataBase64: b64,
                      label: file.name,
                    })
                  }
                }
                reader.readAsDataURL(file)
              }}
            />
            <textarea
              value={visionPrompt}
              onChange={(e) => setVisionPrompt(e.target.value)}
              rows={3}
              style={{
                width: '100%',
                padding: '8px',
                borderRadius: '6px',
                border: `1px solid ${tokens.borderMuted}`,
                backgroundColor: tokens.bgMain,
                color: tokens.textPrimary,
                fontSize: '12.5px',
              }}
            />
            <PortolanCheckbox
              size="sm"
              accent="brass"
              checked={visionConsent}
              onChange={setVisionConsent}
              label={
                <span style={{ fontSize: '12px', color: tokens.textSecondary }}>
                  Explicitly consent to sending this page image to the configured vision provider.
                </span>
              }
            />
            {visionError && (
              <div style={{ fontSize: '12px', color: '#E06C75' }}>{visionError}</div>
            )}
            {visionResult && (
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '12px', maxHeight: '220px', overflowY: 'auto', padding: '10px', borderRadius: '6px', backgroundColor: tokens.bgMain }}>
                {visionResult}
              </pre>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                disabled={visionRunning || !visionImage}
                onClick={async () => {
                  const bridge = getDesktopBridge()
                  if (!bridge?.aiAnalyzeMultimodal || !visionImage) return
                  setVisionRunning(true)
                  setVisionError(null)
                  try {
                    const out = await bridge.aiAnalyzeMultimodal({
                      prompt: visionPrompt,
                      images: [visionImage],
                      documentId: visionDoc.id,
                      multimodalConsent: visionConsent,
                    })
                    setVisionResult(out.text)
                  } catch (err) {
                    setVisionError(err instanceof Error ? err.message : 'Vision analysis failed.')
                  } finally {
                    setVisionRunning(false)
                  }
                }}
                style={{
                  padding: '8px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: tokens.accentBrass,
                  color: '#101214',
                  fontWeight: 600,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                {visionRunning ? 'Analyzing…' : 'Run Vision Analysis'}
              </button>
            </div>
          </div>
        </div>
      )}

      {docToDelete && (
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
          onClick={() => !isDeletingDoc && setDocToDelete(null)}
        >
          <div
            style={{
              backgroundColor: tokens.bgSurface,
              border: `1px solid rgba(224, 108, 117, 0.4)`,
              borderRadius: '8px',
              width: '400px',
              maxWidth: '90vw',
              padding: '24px',
              boxShadow: tokens.shadowFlap,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <AlertTriangle size={20} color="#E06C75" />
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: tokens.textPrimary }}>
                Delete Assignment?
              </h3>
            </div>

            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: tokens.textSecondary, lineHeight: 1.5 }}>
              Are you sure you want to delete <strong>{docToDelete.fileName}</strong>?
            </p>

            <div
              style={{
                padding: '10px 14px',
                backgroundColor: 'rgba(224, 108, 117, 0.1)',
                border: '1px solid rgba(224, 108, 117, 0.25)',
                borderRadius: '6px',
                marginBottom: '20px',
                fontSize: '12px',
                color: '#E06C75',
              }}
            >
              This will remove the extracted text, search index, AI analysis, and saved milestones for this assignment.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                disabled={isDeletingDoc}
                onClick={() => setDocToDelete(null)}
                style={{
                  padding: '7px 14px',
                  backgroundColor: tokens.bgElevated,
                  border: `1px solid ${tokens.borderMuted}`,
                  borderRadius: '6px',
                  color: tokens.textSecondary,
                  fontSize: '12.5px',
                  cursor: isDeletingDoc ? 'not-allowed' : 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingDoc}
                onClick={handleDeleteDocument}
                style={{
                  padding: '7px 16px',
                  backgroundColor: '#E06C75',
                  border: 'none',
                  borderRadius: '6px',
                  color: '#FFFFFF',
                  fontWeight: 600,
                  fontSize: '12.5px',
                  cursor: isDeletingDoc ? 'not-allowed' : 'pointer',
                }}
              >
                {isDeletingDoc ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
