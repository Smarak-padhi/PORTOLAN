import React, { useState, useEffect } from 'react'
import { FolioThemeTokens } from './telemetryCodexTokens.js'
import { renderMarkdownWithMath } from '../../utils/markdown.js'
import { getDesktopBridge } from '../../bridge.js'
import {
  StudyFlashcard,
  exportToObsidianMarkdown,
} from './KnowledgeHubEngine.js'

export interface StudyNote {
  readonly id: string
  readonly title: string
  readonly subject: string
  readonly content: string
  readonly lastModified: string
  readonly tags: readonly string[]
  readonly isSample?: boolean
}

export interface AdaStudyFolioProps {
  readonly tokens: FolioThemeTokens
  readonly activeNoteId?: string
  readonly onSaveNote: (note: { id: string; title: string; content: string; subject: string }) => Promise<void>
  readonly onReviewFlashcard?: (cardId: string, rating: 'again' | 'hard' | 'good' | 'easy') => Promise<void> | void
  readonly onExportObsidian?: (markdown: string) => void
}

export const AdaStudyFolio: React.FC<AdaStudyFolioProps> = ({
  tokens,
  activeNoteId,
  onSaveNote,
  onReviewFlashcard,
  onExportObsidian,
}) => {
  const [notes, setNotes] = useState<StudyNote[]>([])
  const [selectedNoteId, setSelectedNoteId] = useState<string>(activeNoteId || '')
  const [notesLoaded, setNotesLoaded] = useState<boolean>(false)
  const [viewMode, setViewMode] = useState<'preview' | 'edit' | 'split'>('preview')
  const [isRailCollapsed, setIsRailCollapsed] = useState<boolean>(false)
  const [isStudyingFlashcards, setIsStudyingFlashcards] = useState<boolean>(false)
  const [flashcardIndex, setFlashcardIndex] = useState<number>(0)
  const [isAnswerRevealed, setIsAnswerRevealed] = useState<boolean>(false)
  const [dbFlashcards, setDbFlashcards] = useState<StudyFlashcard[] | null>(null)
  const [flashcardFilter, setFlashcardFilter] = useState<'all' | 'due'>('all')
  const [isCreatingCard, setIsCreatingCard] = useState<boolean>(false)
  const [newCardSubject, setNewCardSubject] = useState<string>('General')
  const [newCardFront, setNewCardFront] = useState<string>('')
  const [newCardBack, setNewCardBack] = useState<string>('')
  const [isEditingCard, setIsEditingCard] = useState<boolean>(false)
  const [editCardSubject, setEditCardSubject] = useState<string>('')
  const [editCardFront, setEditCardFront] = useState<string>('')
  const [editCardBack, setEditCardBack] = useState<string>('')
  const [flashcardStatus, setFlashcardStatus] = useState<string>('')

  // Current note being inspected (null when user has no notes yet)
  const currentNote: StudyNote | null = notes.find((n) => n.id === selectedNoteId) || notes[0] || null
  const [editTitle, setEditTitle] = useState<string>(currentNote?.title || '')
  const [editContent, setEditContent] = useState<string>(currentNote?.content || '')
  const [saveStatus, setSaveStatus] = useState<string>('Saved locally')

  const refreshFlashcards = async (mode: 'all' | 'due' = flashcardFilter) => {
    const bridge = getDesktopBridge()
    const loader = mode === 'due' ? bridge?.listDueFlashcards : bridge?.listFlashcards
    if (!loader) return
    try {
      const cards = await loader()
      setDbFlashcards(
        (cards || []).map((c) => ({
          id: c.id,
          subject: c.subject,
          topic: c.subject,
          question: c.front,
          solution: c.back,
          front: c.front,
          back: c.back,
          intervalDays: Math.max(1, c.scheduledDays || 1),
          easeFactor: Math.max(1.3, 2.5 - c.difficulty * 0.1),
          reviewCount: c.reps,
          nextReviewAt: c.dueAt,
        }))
      )
    } catch {
      setDbFlashcards([])
    }
  }

  // Load persisted study notes strictly from SQLite on mount (never mix synthetic defaults)
  useEffect(() => {
    const bridge = getDesktopBridge()
    if (bridge?.listIdeas) {
      bridge
        .listIdeas({ collection: 'STUDY_NOTE' })
        .then((savedIdeas) => {
          if (savedIdeas && savedIdeas.length > 0) {
            const mapped: StudyNote[] = savedIdeas.map((idea) => ({
              id: idea.id,
              title: idea.title,
              subject: idea.subject || 'General',
              content: idea.originalText || (idea as any).text || '',
              lastModified: idea.updatedAt || idea.createdAt || 'Saved',
              tags: idea.tags || [],
              isSample: false,
            }))
            setNotes(mapped)
          } else {
            setNotes([])
          }
          setNotesLoaded(true)
        })
        .catch(() => {
          setNotes([])
          setNotesLoaded(true)
        })
    } else {
      setNotesLoaded(true)
    }

    refreshFlashcards('all')
  }, [])

  useEffect(() => {
    if (activeNoteId && notes.some((n) => n.id === activeNoteId)) {
      setSelectedNoteId(activeNoteId)
    } else if (!selectedNoteId && notes.length > 0) {
      setSelectedNoteId(notes[0].id)
    }
  }, [activeNoteId, notes, selectedNoteId])

  useEffect(() => {
    if (!currentNote) {
      setEditTitle('')
      setEditContent('')
      setSaveStatus('No note selected')
      return
    }
    setEditTitle(currentNote.title)
    setEditContent(currentNote.content)
    setSaveStatus(currentNote.isSample ? 'Sample Template (Unsaved)' : 'Saved locally')

    // Record recent note activity only for real persisted notes
    const bridge = getDesktopBridge()
    if (bridge?.recordActivity && !currentNote.isSample) {
      bridge
        .recordActivity({
          activityType: 'NOTE',
          entityId: currentNote.id,
          title: currentNote.title,
          subtitle: `Note • ${currentNote.subject}`,
        })
        .catch(() => {})
    }
  }, [currentNote?.id])

  const handleContentChange = (newContent: string) => {
    setEditContent(newContent)
    setSaveStatus('Unsaved edits...')
  }

  const handleManualSave = async () => {
    if (!currentNote) return
    setSaveStatus('Saving...')
    const updatedNotes = notes.map((n) =>
      n.id === currentNote.id ? { ...n, title: editTitle, content: editContent, lastModified: 'Just now', isSample: false } : n
    )
    setNotes(updatedNotes)
    await onSaveNote({
      id: currentNote.id,
      title: editTitle,
      content: editContent,
      subject: currentNote.subject,
    })

    const bridge = getDesktopBridge()
    if (bridge?.recordActivity) {
      bridge
        .recordActivity({
          activityType: 'NOTE',
          entityId: currentNote.id,
          title: editTitle,
          subtitle: `Note • ${currentNote.subject}`,
        })
        .catch(() => {})
    }
    setSaveStatus('Saved locally')
  }

  const handleCreateNewNote = async () => {
    const newId = `note_${Date.now()}`
    const newNote: StudyNote = {
      id: newId,
      title: 'Untitled Study Note',
      subject: currentNote?.subject || 'General',
      content: '# Untitled Study Note\n\nWrite your lecture notes, formula derivations, or study insights here...\n\n$$\\int_{-\\infty}^{\\infty} e^{-x^2} dx = \\sqrt{\\pi}$$',
      lastModified: 'Just now',
      tags: ['study-note'],
      isSample: false,
    }
    setNotes((prev) => [newNote, ...prev.filter((n) => !n.isSample)])
    setSelectedNoteId(newId)
    setViewMode('edit')

    const bridge = getDesktopBridge()
    if (bridge?.saveIdea) {
      try {
        const saved = await bridge.saveIdea({
          id: newId,
          title: newNote.title,
          originalText: newNote.content,
          collection: 'STUDY_NOTE',
          subject: newNote.subject,
          tags: ['study-note'],
        })
        if (saved?.id && saved.id !== newId) {
          setNotes((prev) => prev.map((n) => (n.id === newId ? { ...n, id: saved.id } : n)))
          setSelectedNoteId(saved.id)
        }
      } catch {}
    }
  }

  const handleDeleteCurrentNote = async () => {
    if (!currentNote) return
    if (!window.confirm(`Delete note "${currentNote.title}"?`)) return
    const idToDelete = currentNote.id
    const remaining = notes.filter((n) => n.id !== idToDelete)
    setNotes(remaining)
    setSelectedNoteId(remaining.length > 0 ? remaining[0].id : '')

    if (!currentNote.isSample) {
      const bridge = getDesktopBridge()
      if (bridge?.deleteIdea) {
        await bridge.deleteIdea(idToDelete, true).catch(() => {})
      }
    }
  }

  const handleExport = () => {
    if (!currentNote) return
    const rawMarkdown = exportToObsidianMarkdown(
      {
        id: currentNote.id,
        title: editTitle,
        subject: currentNote.subject,
        content: editContent,
      },
      [...currentNote.tags]
    )
    if (onExportObsidian) {
      onExportObsidian(rawMarkdown)
    } else {
      navigator.clipboard?.writeText(rawMarkdown)
      setSaveStatus('Obsidian Markdown Copied')
    }
  }

  // Active flashcard deck (strictly real SQLite FSRS cards; honest empty array when none exist)
  const activeDeck: StudyFlashcard[] =
    dbFlashcards && dbFlashcards.length > 0 ? dbFlashcards : []
  const currentCard = activeDeck[flashcardIndex] || activeDeck[0]

  const handleCardRating = async (rating: 'again' | 'hard' | 'good' | 'easy') => {
    if (!currentCard) return
    const bridge = getDesktopBridge()
    if (onReviewFlashcard) {
      await onReviewFlashcard(currentCard.id, rating)
    } else if (bridge?.reviewFlashcard) {
      await bridge.reviewFlashcard(currentCard.id, rating).catch(() => {})
    }
    await refreshFlashcards(flashcardFilter)
    setIsAnswerRevealed(false)
    if (flashcardIndex + 1 < activeDeck.length) {
      setFlashcardIndex(flashcardIndex + 1)
    } else {
      setFlashcardIndex(0)
    }
  }

  const handleCreateFlashcard = async (e: React.FormEvent) => {
    e.preventDefault()
    const front = newCardFront.trim()
    const back = newCardBack.trim()
    if (!front || !back) return
    const bridge = getDesktopBridge()
    if (bridge?.createFlashcard) {
      await bridge.createFlashcard({
        front,
        back,
        subject: newCardSubject.trim() || currentNote?.subject || 'General',
      })
      setNewCardFront('')
      setNewCardBack('')
      setIsCreatingCard(false)
      setFlashcardStatus('Flashcard created')
      await refreshFlashcards(flashcardFilter)
      setFlashcardIndex(0)
    }
  }

  const handleSaveCardEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentCard) return
    const bridge = getDesktopBridge()
    if (bridge?.editFlashcard) {
      await bridge.editFlashcard(currentCard.id, {
        front: editCardFront.trim(),
        back: editCardBack.trim(),
        subject: editCardSubject.trim() || 'General',
      })
      setIsEditingCard(false)
      setFlashcardStatus('Flashcard updated')
      await refreshFlashcards(flashcardFilter)
    }
  }

  const handleDeleteCurrentCard = async () => {
    if (!currentCard) return
    if (!window.confirm('Delete this flashcard?')) return
    const bridge = getDesktopBridge()
    if (bridge?.deleteFlashcard) {
      await bridge.deleteFlashcard(currentCard.id)
      setIsEditingCard(false)
      setIsAnswerRevealed(false)
      setFlashcardStatus('Flashcard deleted')
      await refreshFlashcards(flashcardFilter)
      setFlashcardIndex(0)
    }
  }

  return (
    <div
      id="ada-study-folio"
      style={{
        flex: 1,
        height: '100%',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
        display: 'flex',
        flexDirection: 'row',
        overflow: 'hidden',
        boxSizing: 'border-box',
        fontFamily: tokens.fontSans,
      }}
    >
      {/* ── LEFT INDEX & CHAPTER RAIL (230px) ── */}
      {!isRailCollapsed && (
        <aside
          id="ada-folio-rail"
          style={{
            width: '240px',
            minWidth: '240px',
            maxWidth: '240px',
            height: '100%',
            backgroundColor: tokens.bgSurface,
            borderRight: `1px solid ${tokens.borderHairline}`,
            display: 'flex',
            flexDirection: 'column',
            boxSizing: 'border-box',
            flexShrink: 0,
          }}
        >
          {/* Rail Header */}
          <div
            style={{
              padding: '16px',
              borderBottom: `1px solid ${tokens.borderHairline}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass, fontWeight: 700 }}>
                ADA STUDY FOLIO
              </div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: tokens.textPrimary }}>
                Curriculum Index
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                onClick={handleCreateNewNote}
                title="Create New Study Note"
                style={{
                  backgroundColor: tokens.bgElevated,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.accentBrass,
                  cursor: 'pointer',
                  fontSize: '11px',
                  padding: '3px 8px',
                  fontWeight: 600,
                  fontFamily: tokens.fontMono,
                }}
              >
                + New
              </button>
              <button
                onClick={() => setIsRailCollapsed(true)}
                title="Collapse Index Rail"
                style={{
                  backgroundColor: 'transparent',
                  border: 'none',
                  color: tokens.textMuted,
                  cursor: 'pointer',
                  fontSize: '14px',
                  padding: '4px',
                }}
              >
                ◀
              </button>
            </div>
          </div>

          {/* Flashcard Study Launcher Button */}
          <div style={{ padding: '12px 14px', borderBottom: `1px solid ${tokens.borderHairline}` }}>
            <button
              id="ada-flashcard-deck-btn"
              onClick={() => {
                setIsStudyingFlashcards(!isStudyingFlashcards)
                setIsAnswerRevealed(false)
              }}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '6px',
                backgroundColor: isStudyingFlashcards ? tokens.accentBrass : tokens.bgElevated,
                color: isStudyingFlashcards ? (tokens.name === 'slate' ? '#101214' : '#FFFFFF') : tokens.textPrimary,
                border: `1px solid ${tokens.borderHairline}`,
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontFamily: tokens.fontMono,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="2" y="7" width="16" height="14" rx="2" />
                  <path d="M6 3h14a2 2 0 0 1 2 2v12" />
                </svg>
                <span>{isStudyingFlashcards ? 'Exit Deck' : 'Active Recall Deck'}</span>
              </div>
              <span
                style={{
                  backgroundColor: tokens.accentTelemetryBg,
                  color: tokens.accentTelemetry,
                  padding: '1px 6px',
                  borderRadius: '10px',
                  fontSize: '10px',
                }}
              >
                {activeDeck.length} cards
              </span>
            </button>
          </div>

          {/* Notes by Chapter */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
            <div style={{ fontSize: '10px', fontFamily: tokens.fontMono, color: tokens.textMuted, marginBottom: '8px', textTransform: 'uppercase' }}>
              Persisted Manuscripts
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {notes.length === 0 && notesLoaded && (
                <div style={{ padding: '12px', fontSize: '12px', color: tokens.textMuted, lineHeight: 1.5 }}>
                  <div>No personal study notes saved yet.</div>
                  <button
                    onClick={handleCreateNewNote}
                    style={{
                      marginTop: '8px',
                      padding: '4px 8px',
                      borderRadius: '4px',
                      backgroundColor: tokens.bgElevated,
                      border: `1px solid ${tokens.borderHairline}`,
                      color: tokens.accentBrass,
                      fontSize: '11px',
                      cursor: 'pointer',
                    }}
                  >
                    + New Study Note
                  </button>
                </div>
              )}
              {notes.map((note) => {
                const isSelected = Boolean(currentNote && note.id === currentNote.id) && !isStudyingFlashcards
                return (
                  <button
                    key={note.id}
                    onClick={() => {
                      setSelectedNoteId(note.id)
                      setIsStudyingFlashcards(false)
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: '6px',
                      backgroundColor: isSelected ? tokens.bgElevated : 'transparent',
                      border: `1px solid ${isSelected ? tokens.borderFocus : 'transparent'}`,
                      color: isSelected ? tokens.textPrimary : tokens.textSecondary,
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '10px', fontFamily: tokens.fontMono, color: tokens.accentBrass }}>
                        {note.subject}
                      </span>
                      <span style={{ fontSize: '9.5px', color: tokens.textMuted }}>
                        {(() => {
                          const parsed = Date.parse(note.lastModified)
                          if (!isNaN(parsed) && note.lastModified.includes('T')) {
                            return new Date(parsed).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          }
                          return note.lastModified.length > 16 ? note.lastModified.slice(0, 16) : note.lastModified
                        })()}
                      </span>
                    </div>
                    <div style={{ fontSize: '12.5px', fontWeight: 600, lineHeight: 1.3 }}>
                      {note.title.replace(/^[^:]+:\s*/, '')}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </aside>
      )}

      {/* ── EXPAND RAIL BUTTON (WHEN COLLAPSED) ── */}
      {isRailCollapsed && (
        <button
          onClick={() => setIsRailCollapsed(false)}
          title="Expand Curriculum Index Rail"
          style={{
            width: '24px',
            height: '100%',
            backgroundColor: tokens.bgSurface,
            borderRight: `1px solid ${tokens.borderHairline}`,
            borderLeft: 'none',
            borderTop: 'none',
            borderBottom: 'none',
            color: tokens.textMuted,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '12px',
            padding: 0,
          }}
        >
          ▶
        </button>
      )}

      {/* ── MAIN READING FOLIO OR FLASHCARD SURFACE ── */}
      <main
        style={{
          flex: 1,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          backgroundColor: tokens.bgMain,
        }}
      >
        {isStudyingFlashcards ? (
          /* ── ACTIVE RECALL FLASHCARD DECK INTERFACE ── */
          <div
            id="ada-flashcard-stage"
            style={{
              flex: 1,
              padding: '32px 40px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '16px',
              overflowY: 'auto',
            }}
          >
            {/* Deck Filter & CRUD Toolbar */}
            <div
              style={{
                width: '100%',
                maxWidth: '680px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  id="ada-flashcards-all-btn"
                  onClick={() => {
                    setFlashcardFilter('all')
                    setFlashcardIndex(0)
                    setIsAnswerRevealed(false)
                    refreshFlashcards('all')
                  }}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.borderHairline}`,
                    backgroundColor: flashcardFilter === 'all' ? tokens.accentBrass : tokens.bgSurface,
                    color: flashcardFilter === 'all' ? (tokens.name === 'slate' ? '#101214' : '#FFFFFF') : tokens.textSecondary,
                    fontSize: '11px',
                    fontFamily: tokens.fontMono,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  All Cards
                </button>
                <button
                  id="ada-flashcards-due-btn"
                  onClick={() => {
                    setFlashcardFilter('due')
                    setFlashcardIndex(0)
                    setIsAnswerRevealed(false)
                    refreshFlashcards('due')
                  }}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.borderHairline}`,
                    backgroundColor: flashcardFilter === 'due' ? tokens.accentBrass : tokens.bgSurface,
                    color: flashcardFilter === 'due' ? (tokens.name === 'slate' ? '#101214' : '#FFFFFF') : tokens.textSecondary,
                    fontSize: '11px',
                    fontFamily: tokens.fontMono,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Due Now
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {flashcardStatus && (
                  <span style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                    {flashcardStatus}
                  </span>
                )}
                <button
                  id="ada-flashcards-new-btn"
                  onClick={() => {
                    setIsCreatingCard((v) => !v)
                    setIsEditingCard(false)
                    setNewCardSubject(currentNote?.subject || 'General')
                  }}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.borderHairline}`,
                    backgroundColor: tokens.bgElevated,
                    color: tokens.accentBrass,
                    fontSize: '11.5px',
                    fontFamily: tokens.fontMono,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {isCreatingCard ? 'Cancel' : '+ New Card'}
                </button>
              </div>
            </div>

            {isCreatingCard && (
              <form
                id="ada-flashcard-create-form"
                onSubmit={handleCreateFlashcard}
                style={{
                  width: '100%',
                  maxWidth: '680px',
                  backgroundColor: tokens.bgSurface,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '12px',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ fontSize: '12px', fontFamily: tokens.fontMono, fontWeight: 700, color: tokens.accentBrass }}>
                  NEW FLASHCARD
                </div>
                <input
                  type="text"
                  placeholder="Subject (e.g., Algorithms)"
                  value={newCardSubject}
                  onChange={(e) => setNewCardSubject(e.target.value)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.borderHairline}`,
                    backgroundColor: tokens.bgMain,
                    color: tokens.textPrimary,
                    fontSize: '12.5px',
                  }}
                />
                <textarea
                  placeholder="Front / Question (supports Markdown & KaTeX)"
                  value={newCardFront}
                  onChange={(e) => setNewCardFront(e.target.value)}
                  rows={2}
                  required
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.borderHairline}`,
                    backgroundColor: tokens.bgMain,
                    color: tokens.textPrimary,
                    fontSize: '12.5px',
                    resize: 'vertical',
                  }}
                />
                <textarea
                  placeholder="Back / Solution"
                  value={newCardBack}
                  onChange={(e) => setNewCardBack(e.target.value)}
                  rows={3}
                  required
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.borderHairline}`,
                    backgroundColor: tokens.bgMain,
                    color: tokens.textPrimary,
                    fontSize: '12.5px',
                    resize: 'vertical',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    type="submit"
                    style={{
                      padding: '6px 14px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: tokens.accentBrass,
                      color: tokens.name === 'slate' ? '#101214' : '#FFFFFF',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Save Flashcard
                  </button>
                </div>
              </form>
            )}

            <div
              style={{
                width: '100%',
                maxWidth: '680px',
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '12px',
                padding: '32px',
                boxShadow: tokens.shadowSubtle,
                display: 'flex',
                flexDirection: 'column',
                gap: '18px',
                boxSizing: 'border-box',
              }}
            >
            {activeDeck.length === 0 || !currentCard ? (
              <div style={{ textAlign: 'center', padding: '16px 0', color: tokens.textSecondary }}>
                <div style={{ fontSize: '14px', fontWeight: 600, color: tokens.textPrimary, marginBottom: '6px' }}>
                  {flashcardFilter === 'due' ? 'No flashcards due right now' : 'No flashcards in your deck yet'}
                </div>
                <div style={{ fontSize: '12px', color: tokens.textMuted }}>
                  {flashcardFilter === 'due'
                    ? 'Switch to All Cards or create a new card to continue studying.'
                    : 'Create flashcards from your courses or study notes to begin spaced-repetition review.'}
                </div>
              </div>
            ) : isEditingCard ? (
              <form
                id="ada-flashcard-edit-form"
                onSubmit={handleSaveCardEdit}
                style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
              >
                <div style={{ fontSize: '12px', fontFamily: tokens.fontMono, fontWeight: 700, color: tokens.accentBrass }}>
                  EDIT FLASHCARD
                </div>
                <input
                  type="text"
                  value={editCardSubject}
                  onChange={(e) => setEditCardSubject(e.target.value)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.borderHairline}`,
                    backgroundColor: tokens.bgMain,
                    color: tokens.textPrimary,
                    fontSize: '12.5px',
                  }}
                />
                <textarea
                  value={editCardFront}
                  onChange={(e) => setEditCardFront(e.target.value)}
                  rows={2}
                  required
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.borderHairline}`,
                    backgroundColor: tokens.bgMain,
                    color: tokens.textPrimary,
                    fontSize: '12.5px',
                  }}
                />
                <textarea
                  value={editCardBack}
                  onChange={(e) => setEditCardBack(e.target.value)}
                  rows={3}
                  required
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.borderHairline}`,
                    backgroundColor: tokens.bgMain,
                    color: tokens.textPrimary,
                    fontSize: '12.5px',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setIsEditingCard(false)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: `1px solid ${tokens.borderHairline}`,
                      backgroundColor: 'transparent',
                      color: tokens.textSecondary,
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    style={{
                      padding: '6px 14px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: tokens.accentBrass,
                      color: tokens.name === 'slate' ? '#101214' : '#FFFFFF',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            ) : (
              <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass, fontWeight: 700 }}>
                  ACTIVE RECALL • CARD {flashcardIndex + 1} OF {activeDeck.length} ({currentCard.subject})
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                    Interval: {currentCard.intervalDays}d
                  </span>
                  <button
                    id="ada-flashcard-edit-btn"
                    onClick={() => {
                      setEditCardSubject(currentCard.subject)
                      setEditCardFront(currentCard.question)
                      setEditCardBack(currentCard.solution)
                      setIsEditingCard(true)
                    }}
                    style={{
                      padding: '3px 8px',
                      borderRadius: '4px',
                      border: `1px solid ${tokens.borderHairline}`,
                      backgroundColor: tokens.bgElevated,
                      color: tokens.textSecondary,
                      fontSize: '10.5px',
                      fontFamily: tokens.fontMono,
                      cursor: 'pointer',
                    }}
                  >
                    Edit
                  </button>
                  <button
                    id="ada-flashcard-delete-btn"
                    onClick={handleDeleteCurrentCard}
                    style={{
                      padding: '3px 8px',
                      borderRadius: '4px',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      backgroundColor: 'rgba(239, 68, 68, 0.1)',
                      color: '#EF4444',
                      fontSize: '10.5px',
                      fontFamily: tokens.fontMono,
                      cursor: 'pointer',
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>

              {/* Question with KaTeX Math Rendering */}
              <div
                style={{
                  fontSize: '17px',
                  fontFamily: tokens.fontFolio,
                  fontWeight: 600,
                  lineHeight: 1.5,
                  color: tokens.textPrimary,
                }}
                dangerouslySetInnerHTML={{
                  __html: renderMarkdownWithMath(currentCard.question),
                }}
              />

              {/* Flip / Reveal Solution Area */}
              {isAnswerRevealed ? (
                <div
                  style={{
                    borderTop: `1px solid ${tokens.borderHairline}`,
                    paddingTop: '18px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '16px',
                  }}
                >
                  <div
                    style={{
                      fontSize: '14.5px',
                      fontFamily: tokens.fontFolio,
                      lineHeight: 1.6,
                      color: tokens.textPrimary,
                    }}
                    dangerouslySetInnerHTML={{
                      __html: renderMarkdownWithMath(currentCard.solution),
                    }}
                  />

                  {/* FSRS Spaced Repetition Buttons */}
                  <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '10px' }}>
                    <button
                      onClick={() => handleCardRating('again')}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '6px',
                        border: '1px solid #E76F51',
                        backgroundColor: 'rgba(231, 111, 81, 0.12)',
                        color: '#E76F51',
                        fontFamily: tokens.fontMono,
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Again
                    </button>
                    <button
                      onClick={() => handleCardRating('hard')}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '6px',
                        border: '1px solid #F4A261',
                        backgroundColor: 'rgba(244, 162, 97, 0.12)',
                        color: '#F4A261',
                        fontFamily: tokens.fontMono,
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Hard
                    </button>
                    <button
                      onClick={() => handleCardRating('good')}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '6px',
                        border: '1px solid #56B6C2',
                        backgroundColor: 'rgba(86, 182, 194, 0.12)',
                        color: '#56B6C2',
                        fontFamily: tokens.fontMono,
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Good
                    </button>
                    <button
                      onClick={() => handleCardRating('easy')}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '6px',
                        border: '1px solid #81B29A',
                        backgroundColor: 'rgba(129, 178, 154, 0.12)',
                        color: '#81B29A',
                        fontFamily: tokens.fontMono,
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Easy
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  id="ada-reveal-card-btn"
                  onClick={() => setIsAnswerRevealed(true)}
                  style={{
                    margin: '16px auto 0 auto',
                    padding: '10px 24px',
                    borderRadius: '6px',
                    backgroundColor: tokens.accentBrass,
                    color: tokens.name === 'slate' ? '#101214' : '#FFFFFF',
                    border: 'none',
                    fontWeight: 600,
                    fontSize: '13px',
                    cursor: 'pointer',
                    fontFamily: tokens.fontSans,
                  }}
                >
                  Reveal Solution (KaTeX Math)
                </button>
              )}
              </>
            )}
            </div>
          </div>
        ) : !currentNote ? (
          <div
            id="ada-folio-empty-state"
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '40px',
              textAlign: 'center',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 600, color: tokens.textPrimary }}>
              No study notes yet
            </div>
            <div style={{ fontSize: '12.5px', color: tokens.textMuted, maxWidth: '420px', lineHeight: 1.5 }}>
              Create your first study note to write Markdown and KaTeX derivations stored locally in SQLite.
            </div>
            <button
              onClick={handleCreateNewNote}
              style={{
                marginTop: '4px',
                padding: '8px 16px',
                borderRadius: '6px',
                backgroundColor: tokens.accentBrass,
                color: tokens.name === 'slate' ? '#101214' : '#FFFFFF',
                border: 'none',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: tokens.fontMono,
              }}
            >
              + Create Study Note
            </button>
          </div>
        ) : (
          /* ── FULL-HEIGHT STUDY FOLIO READING/EDIT SURFACE ── */
          <>
            {/* Folio Control Bar */}
            <div
              style={{
                padding: '12px 28px',
                borderBottom: `1px solid ${tokens.borderHairline}`,
                backgroundColor: tokens.bgSurface,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span
                  style={{
                    fontSize: '11px',
                    fontFamily: tokens.fontMono,
                    padding: '2px 8px',
                    borderRadius: '4px',
                    backgroundColor: tokens.tagBg,
                    color: tokens.tagText,
                    fontWeight: 600,
                  }}
                >
                  {currentNote?.subject || 'General'}
                </span>
                {currentNote?.isSample && (
                  <span style={{ fontSize: '10px', fontFamily: tokens.fontMono, color: '#D4A373' }}>
                    SAMPLE TEMPLATE
                  </span>
                )}
                <span style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                  {saveStatus}
                </span>
              </div>

              {/* View Mode & Export Actions */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div
                  style={{
                    display: 'flex',
                    backgroundColor: tokens.bgElevated,
                    borderRadius: '6px',
                    padding: '2px',
                    border: `1px solid ${tokens.borderHairline}`,
                  }}
                >
                  <button
                    id="ada-viewmode-preview"
                    onClick={() => setViewMode('preview')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '4px',
                      fontSize: '11.5px',
                      fontFamily: tokens.fontMono,
                      border: 'none',
                      backgroundColor: viewMode === 'preview' ? tokens.accentBrass : 'transparent',
                      color: viewMode === 'preview' ? (tokens.name === 'slate' ? '#101214' : '#FFFFFF') : tokens.textSecondary,
                      cursor: 'pointer',
                    }}
                  >
                    Read
                  </button>
                  <button
                    id="ada-viewmode-edit"
                    onClick={() => setViewMode('edit')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '4px',
                      fontSize: '11.5px',
                      fontFamily: tokens.fontMono,
                      border: 'none',
                      backgroundColor: viewMode === 'edit' ? tokens.accentBrass : 'transparent',
                      color: viewMode === 'edit' ? (tokens.name === 'slate' ? '#101214' : '#FFFFFF') : tokens.textSecondary,
                      cursor: 'pointer',
                    }}
                  >
                    Edit
                  </button>
                  <button
                    id="ada-viewmode-split"
                    onClick={() => setViewMode('split')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '4px',
                      fontSize: '11.5px',
                      fontFamily: tokens.fontMono,
                      border: 'none',
                      backgroundColor: viewMode === 'split' ? tokens.accentBrass : 'transparent',
                      color: viewMode === 'split' ? (tokens.name === 'slate' ? '#101214' : '#FFFFFF') : tokens.textSecondary,
                      cursor: 'pointer',
                    }}
                  >
                    Split
                  </button>
                </div>

                <button
                  id="ada-save-wal-btn"
                  onClick={handleManualSave}
                  title="Save note locally"
                  style={{
                    padding: '5px 12px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.borderHairline}`,
                    backgroundColor: tokens.bgElevated,
                    color: tokens.accentBrass,
                    fontSize: '11.5px',
                    fontFamily: tokens.fontSans,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Save Note
                </button>

                <button
                  id="ada-export-obsidian-btn"
                  onClick={handleExport}
                  title="Export Obsidian-compatible Markdown with YAML frontmatter"
                  style={{
                    padding: '5px 12px',
                    borderRadius: '6px',
                    border: `1px solid ${tokens.borderHairline}`,
                    backgroundColor: tokens.bgElevated,
                    color: tokens.textSecondary,
                    fontSize: '11.5px',
                    fontFamily: tokens.fontMono,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <span>Obsidian</span>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="7" y1="17" x2="17" y2="7" />
                    <polyline points="7 7 17 7 17 17" />
                  </svg>
                </button>

                <button
                  id="ada-delete-note-btn"
                  onClick={handleDeleteCurrentNote}
                  title="Delete this study note"
                  style={{
                    padding: '5px 10px',
                    borderRadius: '6px',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    color: '#EF4444',
                    fontSize: '11.5px',
                    fontFamily: tokens.fontMono,
                    cursor: 'pointer',
                  }}
                >
                  Delete
                </button>
              </div>
            </div>

            {/* Folio Document Content Area */}
            <div
              style={{
                flex: 1,
                display: 'flex',
                overflow: 'hidden',
              }}
            >
              {/* Editor Pane (Edit or Split) */}
              {(viewMode === 'edit' || viewMode === 'split') && (
                <div
                  style={{
                    flex: 1,
                    height: '100%',
                    padding: '24px',
                    borderRight: viewMode === 'split' ? `1px solid ${tokens.borderHairline}` : 'none',
                    backgroundColor: tokens.codeBg,
                    boxSizing: 'border-box',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => {
                      setEditTitle(e.target.value)
                      setSaveStatus('Unsaved edits...')
                    }}
                    style={{
                      width: '100%',
                      backgroundColor: 'transparent',
                      color: tokens.textPrimary,
                      fontSize: '18px',
                      fontFamily: tokens.fontFolio,
                      fontWeight: 600,
                      border: 'none',
                      borderBottom: `1px solid ${tokens.borderHairline}`,
                      paddingBottom: '8px',
                      outline: 'none',
                    }}
                  />
                  <textarea
                    id="ada-folio-editor"
                    value={editContent}
                    onChange={(e) => handleContentChange(e.target.value)}
                    style={{
                      flex: 1,
                      width: '100%',
                      backgroundColor: 'transparent',
                      color: tokens.textPrimary,
                      fontFamily: tokens.fontMono,
                      fontSize: '13px',
                      lineHeight: 1.6,
                      border: 'none',
                      outline: 'none',
                      resize: 'none',
                    }}
                  />
                </div>
              )}

              {/* Reading / Preview Pane (Preview or Split) */}
              {(viewMode === 'preview' || viewMode === 'split') && (
                <div
                  id="ada-folio-reading-surface"
                  style={{
                    flex: 1,
                    height: '100%',
                    overflowY: 'auto',
                    padding: '36px 44px',
                    boxSizing: 'border-box',
                    backgroundColor: tokens.bgMain,
                  }}
                >
                  <div
                    style={{
                      maxWidth: '68ch',
                      margin: '0 auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '20px',
                    }}
                  >
                    {/* Rendered Markdown with KaTeX math */}
                    <div
                      className="folio-reading-content"
                      style={{
                        fontFamily: tokens.fontFolio,
                        fontSize: '15.5px',
                        lineHeight: 1.75,
                        color: tokens.textPrimary,
                      }}
                      dangerouslySetInnerHTML={{
                        __html: renderMarkdownWithMath(editContent),
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  )
}
