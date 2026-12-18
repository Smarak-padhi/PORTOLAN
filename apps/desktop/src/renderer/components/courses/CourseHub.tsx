/**
 * REBASE-IMPLEMENTATION-003: First Student Workflow
 * Course Hub — Course Listing, Creation, Editing, and Deletion
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import type { CourseWithStats, CourseRecord, DiscoveredAcademicSubject } from '../../../types.js'
import { getDesktopBridge } from '../../bridge.js'
import { AcademicIntelligencePanel } from './AcademicIntelligencePanel.js'
import {
  GraduationCap,
  Plus,
  Search,
  BookOpen,
  Edit3,
  Trash2,
  FileText,
  AlertTriangle,
  X,
  Check,
  FolderOpen,
  Sparkles,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react'

export interface CourseHubProps {
  readonly tokens: FolioThemeTokens
  readonly profileId?: string | null
  readonly onOpenCourse: (courseId: string) => void
}

const PRESET_COLORS = [
  '#D4A373', // Brass / Parchment
  '#56B6C2', // Cyan / Telemetry
  '#98C379', // Emerald Sage
  '#E06C75', // Crimson Coral
  '#C678DD', // Purple Orchid
  '#E5C07B', // Warm Amber
  '#61AFEF', // Cerulean Blue
  '#7F8C8D', // Slate Gray
]

export const CourseHub: React.FC<CourseHubProps> = ({ tokens, profileId, onOpenCourse }) => {
  const [courses, setCourses] = useState<readonly CourseWithStats[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Discovered academic subjects
  const [discoveredSubjects, setDiscoveredSubjects] = useState<readonly DiscoveredAcademicSubject[]>([])
  const [isDiscovering, setIsDiscovering] = useState(false)
  const [dismissedDiscovery, setDismissedDiscovery] = useState(false)
  const [addingSubjectId, setAddingSubjectId] = useState<string | null>(null)

  // Modal states
  const [isCourseModalOpen, setIsCourseModalOpen] = useState(false)
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null)
  const [modalCode, setModalCode] = useState('')
  const [modalTitle, setModalTitle] = useState('')
  const [modalTerm, setModalTerm] = useState('')
  const [modalDepartment, setModalDepartment] = useState('')
  const [modalFolderPath, setModalFolderPath] = useState('')
  const [modalColor, setModalColor] = useState(PRESET_COLORS[0])
  const [modalError, setModalError] = useState<string | null>(null)

  const [courseToDelete, setCourseToDelete] = useState<CourseWithStats | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Load courses with document statistics
  const loadCourses = useCallback(async () => {
    try {
      setLoading(true)
      setErrorMessage(null)
      const bridge = getDesktopBridge()
      if (bridge?.listCoursesWithStats) {
        const list = await bridge.listCoursesWithStats()
        setCourses(list)
      } else if (bridge?.listCourses) {
        const list = await bridge.listCourses()
        setCourses(list.map((c) => ({ ...c, documentCount: 0 })))
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to load courses')
    } finally {
      setLoading(false)
    }
  }, [])

  // Discover local coursework folders
  const loadDiscoveredSubjects = useCallback(async () => {
    try {
      setIsDiscovering(true)
      const bridge = getDesktopBridge()
      if (bridge?.discoverAcademicSubjects) {
        const discovered = await bridge.discoverAcademicSubjects()
        setDiscoveredSubjects(discovered || [])
      }
    } catch (err) {
      console.warn('Academic discovery skipped or failed:', err)
    } finally {
      setIsDiscovering(false)
    }
  }, [])

  useEffect(() => {
    loadCourses()
    loadDiscoveredSubjects()
  }, [loadCourses, loadDiscoveredSubjects])

  const unimportedDiscoveredSubjects = useMemo(() => {
    if (dismissedDiscovery) return []
    const existingCodes = new Set(courses.map((c) => c.code.toUpperCase().replace(/\s+/g, '')))
    const existingTitles = new Set(courses.map((c) => c.title.toLowerCase().trim()))
    return discoveredSubjects.filter((d) => {
      const codeKey = d.code.toUpperCase().replace(/\s+/g, '')
      const titleKey = d.title.toLowerCase().trim()
      return !existingCodes.has(codeKey) && !existingTitles.has(titleKey)
    })
  }, [courses, discoveredSubjects, dismissedDiscovery])

  const handleQuickAddSubject = async (subject: DiscoveredAcademicSubject) => {
    try {
      setAddingSubjectId(subject.id)
      const bridge = getDesktopBridge()
      if (!bridge?.createCourse) throw new Error('createCourse not supported')
      await bridge.createCourse({
        code: subject.code,
        title: subject.title,
        term: subject.term || 'Semester 5 (2026-2027)',
        department: subject.department || 'CSE',
        folderPath: subject.folderPath,
        color: PRESET_COLORS[courses.length % PRESET_COLORS.length],
      })
      await loadCourses()
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to add discovered subject')
    } finally {
      setAddingSubjectId(null)
    }
  }

  const filteredCourses = useMemo(() => {
    if (!searchQuery.trim()) return courses
    const q = searchQuery.toLowerCase().trim()
    return courses.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        (c.term && c.term.toLowerCase().includes(q))
    )
  }, [courses, searchQuery])

  // Open modal for Create
  const handleOpenCreateModal = () => {
    setEditingCourseId(null)
    setModalCode('')
    setModalTitle('')
    setModalTerm('')
    setModalDepartment('CSE')
    setModalFolderPath('')
    setModalColor(PRESET_COLORS[courses.length % PRESET_COLORS.length])
    setModalError(null)
    setIsCourseModalOpen(true)
  }

  // Open modal for Edit
  const handleOpenEditModal = (course: CourseWithStats, e: React.MouseEvent) => {
    e.stopPropagation()
    setEditingCourseId(course.id)
    setModalCode(course.code)
    setModalTitle(course.title)
    setModalTerm(course.term || '')
    setModalDepartment(course.department || '')
    setModalFolderPath(course.folderPath || '')
    setModalColor(course.color || PRESET_COLORS[0])
    setModalError(null)
    setIsCourseModalOpen(true)
  }

  // Save Course (Create or Edit)
  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!modalCode.trim()) {
      setModalError('Course code is required (e.g. CS 106B)')
      return
    }
    if (!modalTitle.trim()) {
      setModalError('Course title is required (e.g. Programming Abstractions)')
      return
    }

    try {
      const bridge = getDesktopBridge()
      if (!bridge) throw new Error('Desktop bridge unavailable')

      if (editingCourseId) {
        if (!bridge.updateCourse) throw new Error('updateCourse not supported')
        await bridge.updateCourse(editingCourseId, {
          code: modalCode.trim(),
          title: modalTitle.trim(),
          term: modalTerm.trim() || undefined,
          department: modalDepartment.trim() || undefined,
          folderPath: modalFolderPath.trim() || undefined,
          color: modalColor,
        })
      } else {
        if (!bridge.createCourse) throw new Error('createCourse not supported')
        await bridge.createCourse({
          code: modalCode.trim(),
          title: modalTitle.trim(),
          term: modalTerm.trim() || undefined,
          department: modalDepartment.trim() || undefined,
          folderPath: modalFolderPath.trim() || undefined,
          color: modalColor,
        })
      }

      setIsCourseModalOpen(false)
      loadCourses()
    } catch (err: any) {
      setModalError(err.message || 'Failed to save course')
    }
  }

  // Confirm and Execute Delete
  const handleDeleteCourse = async () => {
    if (!courseToDelete) return
    try {
      setIsDeleting(true)
      const bridge = getDesktopBridge()
      if (bridge?.deleteCourse) {
        await bridge.deleteCourse(courseToDelete.id)
      }
      setCourseToDelete(null)
      loadCourses()
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to delete course')
    } finally {
      setIsDeleting(false)
    }
  }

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
          padding: '24px 32px 16px 32px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: tokens.bgSurface,
          flexShrink: 0,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <GraduationCap size={22} color={tokens.accentBrass} />
            <h1
              style={{
                margin: 0,
                fontSize: '20px',
                fontWeight: 600,
                fontFamily: tokens.fontSans,
                letterSpacing: '-0.01em',
              }}
            >
              Course Hub
            </h1>
          </div>
          <p
            style={{
              margin: '4px 0 0 0',
              fontSize: '13px',
              color: tokens.textSecondary,
              fontFamily: tokens.fontSans,
            }}
          >
            Manage active courses, import assignment PDFs, and explore evidence-grounded breakdowns.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Search bar */}
          <div
            style={{
              position: 'relative',
              width: '260px',
            }}
          >
            <Search
              size={15}
              color={tokens.textMuted}
              style={{ position: 'absolute', left: '10px', top: '9px', pointerEvents: 'none' }}
            />
            <input
              type="text"
              placeholder="Search courses..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 10px 6px 32px',
                backgroundColor: tokens.bgElevated,
                border: `1px solid ${tokens.borderMuted}`,
                borderRadius: '6px',
                color: tokens.textPrimary,
                fontSize: '12.5px',
                fontFamily: tokens.fontSans,
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* New Course Button */}
          <button
            id="hub-new-course-btn"
            onClick={handleOpenCreateModal}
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
              transition: 'opacity 0.15s ease',
            }}
            onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.opacity = '0.9')}
            onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.opacity = '1')}
          >
            <Plus size={15} />
            <span>New Course</span>
          </button>
        </div>
      </header>

      {/* ── BODY / COURSE GRID ── */}
      <main
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '28px 32px',
          boxSizing: 'border-box',
        }}
      >
        {errorMessage && (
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
            <span>{errorMessage}</span>
          </div>
        )}

        {/* ── ACADEMIC INTELLIGENCE & RESOURCE NAVIGATOR (PHASE 8) ── */}
        <AcademicIntelligencePanel tokens={tokens} courses={courses} profileId={profileId} />

        {/* ── DISCOVERED ACADEMIC COURSEWORK TRAY ── */}
        {unimportedDiscoveredSubjects.length > 0 && (
          <section
            aria-label="Discovered Coursework"
            style={{
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${tokens.accentBrass}44`,
              borderRadius: '8px',
              padding: '16px 20px',
              marginBottom: '24px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '14px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <Sparkles size={16} color={tokens.accentBrass} />
                <span style={{ fontSize: '13px', fontWeight: 600, color: tokens.textPrimary, fontFamily: tokens.fontSans }}>
                  Discovered Coursework on this PC ({unimportedDiscoveredSubjects.length} subjects found)
                </span>
                <span style={{ fontSize: '12px', color: tokens.textSecondary, fontFamily: tokens.fontSans }}>
                  — 1-click add to create subject workspaces linked to your coursework
                </span>
              </div>
              <button
                onClick={() => setDismissedDiscovery(true)}
                title="Dismiss suggestions"
                style={{
                  background: 'none',
                  border: 'none',
                  color: tokens.textMuted,
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={14} />
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                gap: '12px',
              }}
            >
              {unimportedDiscoveredSubjects.map((sub) => (
                <div
                  key={sub.id}
                  style={{
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderHairline}`,
                    borderRadius: '6px',
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, fontFamily: tokens.fontMono, color: tokens.accentBrass }}>
                        {sub.code}
                      </span>
                      <span style={{ fontSize: '10.5px', color: tokens.textMuted, fontFamily: tokens.fontSans }}>
                        {sub.pdfCount} {sub.pdfCount === 1 ? 'PDF' : 'PDFs'} · {sub.fileCount} {sub.fileCount === 1 ? 'file' : 'files'}
                      </span>
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: tokens.textPrimary, fontFamily: tokens.fontSans, marginBottom: '6px' }}>
                      {sub.title}
                    </div>
                    {/* Category badges */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {sub.detectedCategories.hasSyllabus && (
                        <span style={{ fontSize: '10px', backgroundColor: 'rgba(86, 182, 194, 0.15)', color: '#56B6C2', padding: '1px 5px', borderRadius: '3px' }}>
                          Syllabus / Plan
                        </span>
                      )}
                      {sub.detectedCategories.hasAssignments && (
                        <span style={{ fontSize: '10px', backgroundColor: 'rgba(212, 163, 115, 0.15)', color: tokens.accentBrass, padding: '1px 5px', borderRadius: '3px' }}>
                          Assignments
                        </span>
                      )}
                      {sub.detectedCategories.hasNotes && (
                        <span style={{ fontSize: '10px', backgroundColor: 'rgba(152, 195, 121, 0.15)', color: '#98C379', padding: '1px 5px', borderRadius: '3px' }}>
                          Notes / Slides
                        </span>
                      )}
                      {sub.detectedCategories.hasLabs && (
                        <span style={{ fontSize: '10px', backgroundColor: 'rgba(198, 120, 221, 0.15)', color: '#C678DD', padding: '1px 5px', borderRadius: '3px' }}>
                          Labs / Code
                        </span>
                      )}
                      {sub.detectedCategories.hasQuestionPapers && (
                        <span style={{ fontSize: '10px', backgroundColor: 'rgba(224, 108, 117, 0.15)', color: '#E06C75', padding: '1px 5px', borderRadius: '3px' }}>
                          PYQs / Midsem
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => handleQuickAddSubject(sub)}
                    disabled={addingSubjectId === sub.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '6px 10px',
                      backgroundColor: tokens.bgMain,
                      color: tokens.accentBrass,
                      border: `1px solid ${tokens.borderMuted}`,
                      borderRadius: '6px',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      cursor: addingSubjectId === sub.id ? 'not-allowed' : 'pointer',
                      opacity: addingSubjectId === sub.id ? 0.7 : 1,
                    }}
                  >
                    <Plus size={13} />
                    <span>{addingSubjectId === sub.id ? 'Adding Workspace...' : 'Add Subject Workspace'}</span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {loading ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '240px',
              color: tokens.textMuted,
              fontFamily: tokens.fontSans,
              fontSize: '13px',
              gap: '8px',
            }}
          >
            <span>Loading courses...</span>
          </div>
        ) : filteredCourses.length === 0 ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '340px',
              backgroundColor: tokens.bgSurface,
              border: `1px dashed ${tokens.borderMuted}`,
              borderRadius: '10px',
              padding: '32px',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                backgroundColor: tokens.bgElevated,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '14px',
              }}
            >
              <BookOpen size={24} color={tokens.accentBrass} />
            </div>
            <h3
              style={{
                margin: '0 0 6px 0',
                fontSize: '16px',
                fontFamily: tokens.fontSans,
                fontWeight: 600,
                color: tokens.textPrimary,
              }}
            >
              {searchQuery ? 'No matching courses found' : 'No courses created yet'}
            </h3>
            <p
              style={{
                margin: '0 0 20px 0',
                fontSize: '13px',
                color: tokens.textSecondary,
                fontFamily: tokens.fontSans,
                maxWidth: '420px',
                lineHeight: 1.5,
              }}
            >
              {searchQuery
                ? `No courses matched "${searchQuery}". Clear your search or create a new course.`
                : 'Create your first course to begin importing assignment PDFs, extracting deliverables, and structuring study milestones.'}
            </p>
            {!searchQuery && (
              <button
                onClick={handleOpenCreateModal}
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
                  fontFamily: tokens.fontSans,
                  cursor: 'pointer',
                }}
              >
                <Plus size={16} />
                <span>Create Your First Course</span>
              </button>
            )}
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
              gap: '20px',
            }}
          >
            {filteredCourses.map((course) => {
              const accent = course.color || tokens.accentBrass
              return (
                <div
                  key={course.id}
                  id={`course-card-${course.id}`}
                  onClick={() => onOpenCourse(course.id)}
                  style={{
                    backgroundColor: tokens.bgSurface,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '8px',
                    padding: '20px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    position: 'relative',
                    overflow: 'hidden',
                    transition: 'border-color 0.15s ease, transform 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    const el = e.currentTarget as HTMLElement
                    el.style.borderColor = accent
                    el.style.transform = 'translateY(-2px)'
                  }}
                  onMouseLeave={(e) => {
                    const el = e.currentTarget as HTMLElement
                    el.style.borderColor = tokens.borderMuted
                    el.style.transform = 'translateY(0)'
                  }}
                >
                  {/* Top colored accent stripe */}
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      height: '3px',
                      backgroundColor: accent,
                    }}
                  />

                  {/* Header: Code & Action Buttons */}
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        marginBottom: '8px',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '14px',
                          fontWeight: 700,
                          fontFamily: tokens.fontMono,
                          color: accent,
                          letterSpacing: '0.04em',
                        }}
                      >
                        {course.code}
                      </span>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <button
                          title="Edit Course"
                          aria-label={`Edit ${course.code}`}
                          onClick={(e) => handleOpenEditModal(course, e)}
                          style={{
                            backgroundColor: 'transparent',
                            border: 'none',
                            color: tokens.textMuted,
                            cursor: 'pointer',
                            padding: '4px',
                            borderRadius: '4px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.color = tokens.textPrimary)}
                          onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.color = tokens.textMuted)}
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          title="Delete Course"
                          aria-label={`Delete ${course.code}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            setCourseToDelete(course)
                          }}
                          style={{
                            backgroundColor: 'transparent',
                            border: 'none',
                            color: tokens.textMuted,
                            cursor: 'pointer',
                            padding: '4px',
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

                    <h2
                      style={{
                        margin: '0 0 10px 0',
                        fontSize: '15.5px',
                        fontWeight: 600,
                        fontFamily: tokens.fontSans,
                        color: tokens.textPrimary,
                        lineHeight: 1.35,
                      }}
                    >
                      {course.title}
                    </h2>
                  </div>

                  {/* Footer: Term and Assignment Count Badges */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginTop: '16px',
                      paddingTop: '12px',
                      borderTop: `1px solid ${tokens.borderHairline}`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span
                        style={{
                          fontSize: '11.5px',
                          color: tokens.textSecondary,
                          fontFamily: tokens.fontSans,
                        }}
                      >
                        {course.term || 'No term specified'}
                      </span>
                      {course.department && (
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 600,
                            color: tokens.accentBrass,
                            backgroundColor: 'rgba(212, 163, 115, 0.12)',
                            padding: '1px 5px',
                            borderRadius: '3px',
                            fontFamily: tokens.fontMono,
                          }}
                        >
                          {course.department}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {course.folderPath && (
                        <span
                          title={`Connected Folder: ${course.folderPath}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11px',
                            color: tokens.textSecondary,
                            backgroundColor: tokens.bgElevated,
                            padding: '3px 6px',
                            borderRadius: '4px',
                          }}
                        >
                          <FolderOpen size={11} color={tokens.accentBrass} />
                          <span>Connected</span>
                        </span>
                      )}

                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '11.5px',
                          fontWeight: 500,
                          fontFamily: tokens.fontSans,
                          color: course.documentCount > 0 ? tokens.accentBrass : tokens.textMuted,
                          backgroundColor: tokens.bgElevated,
                          padding: '3px 8px',
                          borderRadius: '4px',
                        }}
                      >
                        <FileText size={12} />
                        <span>
                          {course.documentCount} {course.documentCount === 1 ? 'assignment' : 'assignments'}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>

      {/* ── CREATE / EDIT COURSE MODAL ── */}
      {isCourseModalOpen && (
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
          onClick={() => setIsCourseModalOpen(false)}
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
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '18px',
              }}
            >
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, fontFamily: tokens.fontSans }}>
                {editingCourseId ? 'Edit Course' : 'Create New Course'}
              </h3>
              <button
                onClick={() => setIsCourseModalOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: tokens.textMuted,
                  cursor: 'pointer',
                  padding: '4px',
                }}
              >
                <X size={16} />
              </button>
            </div>

            {modalError && (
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
                {modalError}
              </div>
            )}

            <form onSubmit={handleSaveCourse} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: tokens.textSecondary,
                    marginBottom: '6px',
                    fontFamily: tokens.fontSans,
                  }}
                >
                  Course Code <span style={{ color: '#E06C75' }}>*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. CS 106B, EE 282"
                  value={modalCode}
                  onChange={(e) => setModalCode(e.target.value)}
                  autoFocus
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '6px',
                    color: tokens.textPrimary,
                    fontSize: '13px',
                    fontFamily: tokens.fontMono,
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: tokens.textSecondary,
                    marginBottom: '6px',
                    fontFamily: tokens.fontSans,
                  }}
                >
                  Course Title <span style={{ color: '#E06C75' }}>*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Programming Abstractions"
                  value={modalTitle}
                  onChange={(e) => setModalTitle(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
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

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: tokens.textSecondary,
                    marginBottom: '6px',
                    fontFamily: tokens.fontSans,
                  }}
                >
                  Academic Term (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Fall 2026, Semester 5"
                  value={modalTerm}
                  onChange={(e) => setModalTerm(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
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

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: tokens.textSecondary,
                    marginBottom: '6px',
                    fontFamily: tokens.fontSans,
                  }}
                >
                  Department / Subject Area (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. CSE, ECE, MATH"
                  value={modalDepartment}
                  onChange={(e) => setModalDepartment(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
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

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: tokens.textSecondary,
                    marginBottom: '6px',
                    fontFamily: tokens.fontSans,
                  }}
                >
                  Connected Coursework Folder (optional)
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    placeholder="e.g. C:\Users\...\Desktop\(AAD) ALGORITHMS..."
                    value={modalFolderPath}
                    onChange={(e) => setModalFolderPath(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      backgroundColor: tokens.bgElevated,
                      border: `1px solid ${tokens.borderMuted}`,
                      borderRadius: '6px',
                      color: tokens.textPrimary,
                      fontSize: '12px',
                      fontFamily: tokens.fontMono,
                      boxSizing: 'border-box',
                      outline: 'none',
                    }}
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await getDesktopBridge()?.library?.selectFolder?.()
                      if (res && !res.cancelled && res.folderPath) {
                        setModalFolderPath(res.folderPath)
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '8px 12px',
                      backgroundColor: tokens.bgElevated,
                      border: `1px solid ${tokens.borderMuted}`,
                      borderRadius: '6px',
                      color: tokens.textSecondary,
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    <FolderOpen size={13} />
                    <span>Browse</span>
                  </button>
                </div>
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: tokens.textSecondary,
                    marginBottom: '8px',
                    fontFamily: tokens.fontSans,
                  }}
                >
                  Course Color Accent
                </label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {PRESET_COLORS.map((color) => {
                    const isSelected = modalColor.toLowerCase() === color.toLowerCase()
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setModalColor(color)}
                        style={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '50%',
                          backgroundColor: color,
                          border: isSelected ? '2px solid #FFFFFF' : '2px solid transparent',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: 0,
                        }}
                      >
                        {isSelected && <Check size={14} color="#0B0D0F" strokeWidth={3} />}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  marginTop: '10px',
                }}
              >
                <button
                  type="button"
                  onClick={() => setIsCourseModalOpen(false)}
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
                  {editingCourseId ? 'Save Changes' : 'Create Course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DELETE CONFIRMATION MODAL ── */}
      {courseToDelete && (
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
          onClick={() => !isDeleting && setCourseToDelete(null)}
        >
          <div
            style={{
              backgroundColor: tokens.bgSurface,
              border: `1px solid rgba(224, 108, 117, 0.4)`,
              borderRadius: '8px',
              width: '420px',
              maxWidth: '90vw',
              padding: '24px',
              boxShadow: tokens.shadowFlap,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <AlertTriangle size={20} color="#E06C75" />
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: tokens.textPrimary }}>
                Delete Course: {courseToDelete.code}?
              </h3>
            </div>

            <p
              style={{
                margin: '0 0 16px 0',
                fontSize: '13px',
                color: tokens.textSecondary,
                lineHeight: 1.5,
              }}
            >
              Are you sure you want to delete <strong>{courseToDelete.title}</strong>?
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
                lineHeight: 1.4,
              }}
            >
              <strong>Data Loss Warning:</strong> This will permanently delete all {courseToDelete.documentCount}{' '}
              imported assignment documents, all AI analyses, and all student milestone progress associated with this
              course. This action cannot be undone.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setCourseToDelete(null)}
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
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteCourse}
                style={{
                  padding: '7px 16px',
                  backgroundColor: '#E06C75',
                  border: 'none',
                  borderRadius: '6px',
                  color: '#FFFFFF',
                  fontWeight: 600,
                  fontSize: '12.5px',
                  cursor: isDeleting ? 'not-allowed' : 'pointer',
                  opacity: isDeleting ? 0.7 : 1,
                }}
              >
                {isDeleting ? 'Deleting...' : 'Delete Course'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
