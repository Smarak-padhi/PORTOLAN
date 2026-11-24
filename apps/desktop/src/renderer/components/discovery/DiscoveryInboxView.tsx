/**
 * Portolan — Student-Controlled Discovery Inbox
 *
 * Implements Phases 4, 6 & 7:
 * - Explainable connection suggestions review (Accept / Dismiss)
 * - Grounded evidence inspection with direct jump to PDF reader
 * - Cross-course concept discovery
 * - Discovered academic topics catalog
 *
 * 100% offline, student-controlled, zero hallucination.
 */

import React, { useState, useEffect, useCallback } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'
import type {
  ConnectionSuggestion,
  DiscoveredTopic,
  CrossCourseConcept,
  SuggestionEvidenceItem,
} from '../../../types.js'

export interface DiscoveryInboxViewProps {
  readonly tokens: FolioThemeTokens
  readonly onOpenPdfReader?: (documentId: string, pageNumber: number, excerpt?: string) => void
  readonly onOpenCourse?: (courseId: string) => void
  readonly onOpenNote?: (noteId: string) => void
}

type DiscoveryTab = 'SUGGESTIONS' | 'ACCEPTED' | 'CROSS_COURSE' | 'TOPICS'

export const DiscoveryInboxView: React.FC<DiscoveryInboxViewProps> = ({
  tokens,
  onOpenPdfReader,
  onOpenCourse,
  onOpenNote,
}) => {
  const [activeTab, setActiveTab] = useState<DiscoveryTab>('SUGGESTIONS')
  const [suggestions, setSuggestions] = useState<readonly ConnectionSuggestion[]>([])
  const [acceptedSuggestions, setAcceptedSuggestions] = useState<readonly ConnectionSuggestion[]>([])
  const [crossCourseConcepts, setCrossCourseConcepts] = useState<readonly CrossCourseConcept[]>([])
  const [topics, setTopics] = useState<readonly DiscoveredTopic[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isScanning, setIsScanning] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [selectedCourseFilter, setSelectedCourseFilter] = useState<string>('ALL')

  const loadDiscoveryData = useCallback(async () => {
    const bridge = getDesktopBridge()
    if (!bridge) return
    setIsLoading(true)

    try {
      if (bridge.listConnectionSuggestions) {
        const pending = await bridge.listConnectionSuggestions({ reviewState: 'PENDING', status: 'PENDING' })
        setSuggestions(pending)
        const accepted = await bridge.listConnectionSuggestions({ reviewState: 'ACCEPTED', status: 'ACCEPTED' })
        setAcceptedSuggestions(accepted)
      }
      if (bridge.getCrossCourseConcepts) {
        const cross = await bridge.getCrossCourseConcepts()
        setCrossCourseConcepts(cross)
      }
      if (bridge.listDiscoveredTopics) {
        const topList = await bridge.listDiscoveredTopics()
        setTopics(topList)
      }
    } catch (err) {
      console.error('Failed to load discovery data:', err)
      setStatusMessage('Error loading discovery records.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDiscoveryData()
  }, [loadDiscoveryData])

  const handleScanLibrary = async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.discoverTopics || !bridge.generateConnectionSuggestions) {
      setStatusMessage('Discovery engine bridge is not available.')
      return
    }

    try {
      setIsScanning(true)
      setStatusMessage('Scanning library documents and personal notes for academic concepts...')
      const discovered = await bridge.discoverTopics({ minOccurrences: 1 })
      setStatusMessage(`Extracted ${discovered.length} academic concepts. Generating explainable suggestions...`)
      const newSuggestions = await bridge.generateConnectionSuggestions({ minConfidence: 0.65 })
      setStatusMessage(`Discovery pass complete! Found ${newSuggestions.length} connection candidate(s).`)
      await loadDiscoveryData()
    } catch (err) {
      console.error('Discovery pass failed:', err)
      setStatusMessage('Discovery scan failed.')
    } finally {
      setIsScanning(false)
      setTimeout(() => setStatusMessage(null), 5000)
    }
  };

  const handleAcceptSuggestion = async (suggestionId: string) => {
    const bridge = getDesktopBridge()
    if (!bridge?.acceptConnectionSuggestion) return

    try {
      const res = await bridge.acceptConnectionSuggestion(suggestionId)
      if (res.success) {
        setStatusMessage('Connection accepted and linked into your knowledge map!')
        await loadDiscoveryData()
      } else {
        setStatusMessage(`Failed to accept: ${res.error || 'Unknown error'}`)
      }
    } catch (err) {
      console.error('Failed to accept suggestion:', err)
    } finally {
      setTimeout(() => setStatusMessage(null), 4000)
    }
  }

  const handleDismissSuggestion = async (suggestionId: string) => {
    const bridge = getDesktopBridge()
    if (!bridge?.dismissConnectionSuggestion) return

    try {
      await bridge.dismissConnectionSuggestion(suggestionId)
      setStatusMessage('Suggestion dismissed. It will not be suggested again.')
      await loadDiscoveryData()
    } catch (err) {
      console.error('Failed to dismiss suggestion:', err)
    } finally {
      setTimeout(() => setStatusMessage(null), 4000)
    }
  }

  const filteredSuggestions = suggestions.filter((s) => {
    if (selectedCourseFilter === 'ALL') return true
    return s.sourceCourseId === selectedCourseFilter || s.targetCourseId === selectedCourseFilter
  })

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: '#0D1117',
        color: tokens.textPrimary,
        fontFamily: tokens.fontSans,
        overflow: 'hidden',
      }}
    >
      {/* ── Header ── */}
      <div
        style={{
          padding: '16px 24px',
          borderBottom: '1px solid #21262D',
          backgroundColor: '#161B22',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '18px' }}>🧭</span>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>
              Knowledge Discovery & Explainable Connections
            </h2>
            <span
              style={{
                fontSize: '11px',
                padding: '2px 8px',
                borderRadius: '12px',
                backgroundColor: '#1F2937',
                color: '#9CA3AF',
                border: '1px solid #374151',
              }}
            >
              100% Local & Evidence-Grounded
            </span>
          </div>
          <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: tokens.textMuted }}>
            Discover meaningful connections across your library with verifiable explanations and direct evidence.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={handleScanLibrary}
            disabled={isScanning}
            style={{
              padding: '6px 14px',
              backgroundColor: isScanning ? '#374151' : '#D4A373',
              color: isScanning ? '#9CA3AF' : '#0B0D0F',
              border: 'none',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 600,
              cursor: isScanning ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            {isScanning ? 'Scanning Library...' : '⚡ Scan for Connections'}
          </button>
        </div>
      </div>

      {/* ── Status Banner ── */}
      {statusMessage && (
        <div
          style={{
            padding: '8px 24px',
            backgroundColor: '#1F2937',
            borderBottom: '1px solid #374151',
            fontSize: '12px',
            color: '#E5E7EB',
          }}
        >
          {statusMessage}
        </div>
      )}

      {/* ── Navigation Tabs ── */}
      <div
        style={{
          display: 'flex',
          borderBottom: '1px solid #21262D',
          padding: '0 24px',
          backgroundColor: '#0D1117',
        }}
      >
        <button
          onClick={() => setActiveTab('SUGGESTIONS')}
          style={{
            padding: '10px 16px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'SUGGESTIONS' ? '2px solid #D4A373' : '2px solid transparent',
            color: activeTab === 'SUGGESTIONS' ? '#D4A373' : tokens.textMuted,
            fontWeight: 600,
            fontSize: '13px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>Suggestions Inbox</span>
          {suggestions.length > 0 && (
            <span
              style={{
                fontSize: '10px',
                padding: '1px 6px',
                borderRadius: '10px',
                backgroundColor: '#D4A373',
                color: '#0B0D0F',
                fontWeight: 700,
              }}
            >
              {suggestions.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('ACCEPTED')}
          style={{
            padding: '10px 16px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'ACCEPTED' ? '2px solid #D4A373' : '2px solid transparent',
            color: activeTab === 'ACCEPTED' ? '#D4A373' : tokens.textMuted,
            fontWeight: 600,
            fontSize: '13px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>Accepted Connections</span>
          {acceptedSuggestions.length > 0 && (
            <span
              style={{
                fontSize: '10px',
                padding: '1px 6px',
                borderRadius: '10px',
                backgroundColor: '#238636',
                color: '#FFFFFF',
              }}
            >
              {acceptedSuggestions.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('CROSS_COURSE')}
          style={{
            padding: '10px 16px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'CROSS_COURSE' ? '2px solid #D4A373' : '2px solid transparent',
            color: activeTab === 'CROSS_COURSE' ? '#D4A373' : tokens.textMuted,
            fontWeight: 600,
            fontSize: '13px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>Cross-Course Concepts</span>
          {crossCourseConcepts.length > 0 && (
            <span
              style={{
                fontSize: '10px',
                padding: '1px 6px',
                borderRadius: '10px',
                backgroundColor: '#388BFD',
                color: '#FFFFFF',
              }}
            >
              {crossCourseConcepts.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('TOPICS')}
          style={{
            padding: '10px 16px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'TOPICS' ? '2px solid #D4A373' : '2px solid transparent',
            color: activeTab === 'TOPICS' ? '#D4A373' : tokens.textMuted,
            fontWeight: 600,
            fontSize: '13px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>Extracted Academic Topics</span>
          {topics.length > 0 && (
            <span
              style={{
                fontSize: '10px',
                padding: '1px 6px',
                borderRadius: '10px',
                backgroundColor: '#30363D',
                color: '#8B949E',
              }}
            >
              {topics.length}
            </span>
          )}
        </button>
      </div>

      {/* ── Content View ── */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
        {isLoading && (
          <div style={{ textAlign: 'center', padding: '40px', color: tokens.textMuted }}>
            Loading discovery records...
          </div>
        )}

        {/* ── Tab: SUGGESTIONS INBOX ── */}
        {!isLoading && activeTab === 'SUGGESTIONS' && (
          <div>
            {filteredSuggestions.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '60px 20px',
                  backgroundColor: '#161B22',
                  borderRadius: '8px',
                  border: '1px dashed #30363D',
                }}
              >
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>🌱</div>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '16px' }}>No Pending Connection Suggestions</h3>
                <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: tokens.textMuted, maxWidth: '420px', marginInline: 'auto' }}>
                  Click &ldquo;Scan for Connections&rdquo; above to discover relationships across your imported course documents, notes, and milestones.
                </p>
                <button
                  onClick={handleScanLibrary}
                  disabled={isScanning}
                  style={{
                    padding: '6px 14px',
                    backgroundColor: '#D4A373',
                    color: '#0B0D0F',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Start Discovery Scan
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ fontSize: '12px', color: tokens.textMuted, display: 'flex', justifyContent: 'space-between' }}>
                  <span>Review {filteredSuggestions.length} connection candidate(s). Every suggestion is grounded in source evidence.</span>
                  <span>Suggestions remain tentative until accepted.</span>
                </div>

                {filteredSuggestions.map((sugg) => (
                  <SuggestionCard
                    key={sugg.id}
                    suggestion={sugg}
                    tokens={tokens}
                    onAccept={() => handleAcceptSuggestion(sugg.id)}
                    onDismiss={() => handleDismissSuggestion(sugg.id)}
                    onOpenPdfReader={onOpenPdfReader}
                    onOpenCourse={onOpenCourse}
                    onOpenNote={onOpenNote}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Tab: ACCEPTED CONNECTIONS ── */}
        {!isLoading && activeTab === 'ACCEPTED' && (
          <div>
            {acceptedSuggestions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: tokens.textMuted }}>
                No connections have been accepted yet. Reviewed connections will appear here.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {acceptedSuggestions.map((sugg) => (
                  <div
                    key={sugg.id}
                    style={{
                      padding: '14px 18px',
                      borderRadius: '8px',
                      backgroundColor: '#161B22',
                      border: '1px solid #238636',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#238636', color: '#FFF', fontWeight: 600 }}>
                          ACCEPTED BY STUDENT
                        </span>
                        <span
                          style={{
                            fontSize: '10.5px',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            backgroundColor: '#D2992222',
                            color: '#E3B341',
                            border: '1px solid #D2992255',
                            fontWeight: 500,
                          }}
                        >
                          Origin: {sugg.origin === 'SOURCE_BACKED' ? 'Source Backed' : sugg.origin === 'USER_AUTHORED' ? 'User Authored' : 'System Derived'}
                        </span>
                        <span style={{ fontWeight: 600, fontSize: '13px' }}>
                          {sugg.sourceTitle} ➔ {sugg.targetTitle}
                        </span>
                      </div>
                      <span style={{ fontSize: '11px', color: tokens.textMuted }}>
                        Relationship: <strong>{sugg.suggestedRelationship}</strong>
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#8B949E' }}>{sugg.explanation}</div>
                    <div style={{ fontSize: '11px', color: '#6E7681', fontStyle: 'italic' }}>
                      Linked to knowledge map as an active rhumb line. True system derivation preserved.
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Tab: CROSS-COURSE CONCEPTS ── */}
        {!isLoading && activeTab === 'CROSS_COURSE' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ fontSize: '12px', color: tokens.textMuted }}>
              The following academic concepts appear across multiple courses, bridging disparate subjects:
            </div>
            {crossCourseConcepts.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: tokens.textMuted }}>
                No multi-course concepts identified yet. Import materials across 2 or more courses to discover cross-course links.
              </div>
            ) : (
              crossCourseConcepts.map((c) => (
                <div
                  key={c.normalizedName}
                  style={{
                    padding: '16px 20px',
                    borderRadius: '8px',
                    backgroundColor: '#161B22',
                    border: '1px solid #30363D',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '15px', fontWeight: 600, color: '#58A6FF' }}>{c.topicName}</span>
                      <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#1F2937', color: '#D4A373' }}>
                        {c.category}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {c.courseIds.map((cid) => (
                        <span key={cid} style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '10px', backgroundColor: '#388BFD22', color: '#58A6FF', border: '1px solid #388BFD44' }}>
                          Course: {cid}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div style={{ fontSize: '12px', color: tokens.textMuted }}>
                    Appears in {c.sharedDocumentCount} document(s) and {c.sharedNoteCount} personal note(s) across {c.courseIds.length} course environments.
                  </div>
                  {c.occurrences.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
                      {c.occurrences.slice(0, 4).map((occ, idx) => (
                        <div
                          key={idx}
                          style={{
                            fontSize: '11px',
                            padding: '4px 10px',
                            borderRadius: '4px',
                            backgroundColor: '#0D1117',
                            border: '1px solid #30363D',
                          }}
                        >
                          {occ.sourceKind}: {occ.sourceTitle} {occ.pageNumber ? `(p. ${occ.pageNumber})` : ''}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* ── Tab: EXTRACTED TOPICS ── */}
        {!isLoading && activeTab === 'TOPICS' && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
              {topics.map((t) => (
                <div
                  key={t.id}
                  style={{
                    padding: '12px 16px',
                    borderRadius: '6px',
                    backgroundColor: '#161B22',
                    border: '1px solid #30363D',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 600, fontSize: '13px', color: '#D4A373' }}>{t.topicName}</span>
                    <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#21262D', color: '#8B949E' }}>
                      {t.category}
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: tokens.textMuted }}>
                    Found {t.occurrenceCount} time(s) across library materials.
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Suggestion Card Component ──────────────────────────────────────────────────

interface SuggestionCardProps {
  readonly suggestion: ConnectionSuggestion
  readonly tokens: FolioThemeTokens
  readonly onAccept: () => void
  readonly onDismiss: () => void
  readonly onOpenPdfReader?: (documentId: string, pageNumber: number, excerpt?: string) => void
  readonly onOpenCourse?: (courseId: string) => void
  readonly onOpenNote?: (noteId: string) => void
}

const SuggestionCard: React.FC<SuggestionCardProps> = ({
  suggestion,
  tokens,
  onAccept,
  onDismiss,
  onOpenPdfReader,
}) => {
  const [showEvidence, setShowEvidence] = useState(false)
  const confidencePercent = Math.round(suggestion.confidenceScore * 100)

  return (
    <div
      style={{
        padding: '18px 20px',
        borderRadius: '8px',
        backgroundColor: '#161B22',
        border: '1px solid #30363D',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              fontSize: '11px',
              padding: '2px 8px',
              borderRadius: '4px',
              backgroundColor: '#D4A37322',
              color: '#D4A373',
              border: '1px solid #D4A37344',
              fontWeight: 600,
            }}
          >
            {suggestion.suggestedRelationship.toUpperCase().replace(/_/g, ' ')}
          </span>
          <span
            style={{
              fontSize: '10.5px',
              padding: '2px 6px',
              borderRadius: '4px',
              backgroundColor:
                suggestion.origin === 'SOURCE_BACKED'
                  ? '#388BFD22'
                  : suggestion.origin === 'USER_AUTHORED'
                  ? '#23863622'
                  : '#D2992222',
              color:
                suggestion.origin === 'SOURCE_BACKED'
                  ? '#58A6FF'
                  : suggestion.origin === 'USER_AUTHORED'
                  ? '#7EE787'
                  : '#E3B341',
              border: `1px solid ${
                suggestion.origin === 'SOURCE_BACKED'
                  ? '#388BFD55'
                  : suggestion.origin === 'USER_AUTHORED'
                  ? '#23863655'
                  : '#D2992255'
              }`,
              fontWeight: 600,
            }}
          >
            Origin: {suggestion.origin === 'SOURCE_BACKED' ? 'Source Backed' : suggestion.origin === 'USER_AUTHORED' ? 'User Authored' : 'System Derived'}
          </span>
          <span style={{ fontSize: '11px', color: tokens.textMuted }}>
            Confidence: <strong style={{ color: confidencePercent >= 80 ? '#7EE787' : '#E3B341' }}>{confidencePercent}%</strong>
          </span>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={() => setShowEvidence((prev) => !prev)}
            style={{
              padding: '4px 10px',
              backgroundColor: 'transparent',
              color: tokens.textMuted,
              border: '1px solid #30363D',
              borderRadius: '4px',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            {showEvidence ? 'Hide Evidence' : 'Inspect Evidence'}
          </button>
          <button
            onClick={onDismiss}
            style={{
              padding: '4px 10px',
              backgroundColor: 'transparent',
              color: '#F85149',
              border: '1px solid #F8514944',
              borderRadius: '4px',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            Dismiss
          </button>
          <button
            onClick={onAccept}
            style={{
              padding: '4px 12px',
              backgroundColor: '#238636',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Accept Connection
          </button>
        </div>
      </div>

      {/* Nodes Pair */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '14px', fontWeight: 600 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#21262D', color: '#8B949E' }}>
            {suggestion.sourceType}
          </span>
          <span>{suggestion.sourceTitle}</span>
        </div>
        <span style={{ color: '#D4A373' }}>➔</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#21262D', color: '#8B949E' }}>
            {suggestion.targetType}
          </span>
          <span>{suggestion.targetTitle}</span>
        </div>
      </div>

      {/* Explanation */}
      <div style={{ fontSize: '13px', color: '#C9D1D9', lineHeight: 1.5 }}>
        {suggestion.explanation}
      </div>

      {/* Shared Topics Pills */}
      {suggestion.sharedTopics.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '11px', color: tokens.textMuted }}>Shared Concept:</span>
          {suggestion.sharedTopics.map((top) => (
            <span
              key={top}
              style={{
                fontSize: '11px',
                padding: '2px 8px',
                borderRadius: '12px',
                backgroundColor: '#1F2937',
                color: '#58A6FF',
                border: '1px solid #30363D',
              }}
            >
              #{top}
            </span>
          ))}
        </div>
      )}

      {/* Evidence Drawer */}
      {showEvidence && suggestion.evidence.length > 0 && (
        <div
          style={{
            padding: '12px 14px',
            backgroundColor: '#0D1117',
            borderRadius: '6px',
            border: '1px solid #21262D',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ fontSize: '11px', fontWeight: 600, color: '#8B949E' }}>
            PRIMARY SOURCE EVIDENCE:
          </div>
          {suggestion.evidence.map((ev, idx) => (
            <div
              key={idx}
              style={{
                fontSize: '11px',
                padding: '6px 10px',
                borderRadius: '4px',
                backgroundColor: '#161B22',
                border: '1px solid #30363D',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <strong>{ev.sourceTitle}</strong> {ev.pageNumber ? `(Page ${ev.pageNumber})` : ''}
                {ev.excerpt && (
                  <div style={{ color: '#8B949E', fontStyle: 'italic', marginTop: '2px' }}>
                    &ldquo;{ev.excerpt}&rdquo;
                  </div>
                )}
              </div>
              {ev.documentId && onOpenPdfReader && (
                <button
                  onClick={() => onOpenPdfReader(ev.documentId!, ev.pageNumber || 1, ev.excerpt || undefined)}
                  style={{
                    padding: '2px 8px',
                    borderRadius: '4px',
                    backgroundColor: '#30363D',
                    color: '#E5E7EB',
                    border: 'none',
                    fontSize: '10px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Open Page {ev.pageNumber || 1}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
