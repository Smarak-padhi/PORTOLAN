/**
 * Portolan — Unified Offline Search Modal (Phase 4)
 *
 * Fast, keyboard-navigable universal search across:
 * - Courses
 * - Documents & Library Files
 * - Personal Study Notes
 * - Assignment Milestones
 * - Extracted Chunks & Citations
 *
 * 100% offline, zero cloud calls, zero vector DB dependencies.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'
import type {
  UnifiedSearchItem,
  UnifiedSearchResult,
  UnifiedResultType,
} from '../../../types.js'

export interface UnifiedSearchModalProps {
  readonly isOpen: boolean
  readonly tokens: FolioThemeTokens
  readonly onClose: () => void
  readonly onSelectResult: (item: UnifiedSearchItem) => void
}

export const UnifiedSearchModal: React.FC<UnifiedSearchModalProps> = ({
  isOpen,
  tokens,
  onClose,
  onSelectResult,
}) => {
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<UnifiedResultType | 'all'>('all')
  const [searchResult, setSearchResult] = useState<UnifiedSearchResult | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(0)

  const inputRef = useRef<HTMLInputElement | null>(null)
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null)

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50)
      setSelectedIndex(0)
    } else {
      setQuery('')
      setSearchResult(null)
    }
  }, [isOpen])

  // Execute search
  const performSearch = useCallback(async (q: string) => {
    const trimmed = q.trim()
    if (!trimmed) {
      setSearchResult(null)
      setIsLoading(false)
      return
    }

    const bridge = getDesktopBridge()
    if (!bridge?.searchUnified) {
      setIsLoading(false)
      return
    }

    try {
      setIsLoading(true)
      const res = await bridge.searchUnified({ query: trimmed, limitPerCategory: 8 })
      setSearchResult(res)
      setSelectedIndex(0)
    } catch (err) {
      console.warn('Unified search failed:', err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  // Debounced input handler
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setQuery(val)
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }
    debounceTimerRef.current = setTimeout(() => {
      performSearch(val)
    }, 150)
  }

  // Filtered items based on active category
  const displayedItems = (searchResult?.items || []).filter((item) => {
    if (activeCategory === 'all') return true
    return item.type === activeCategory
  })

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose()
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (displayedItems.length > 0 ? (prev + 1) % displayedItems.length : 0))
      return
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (displayedItems.length > 0 ? (prev - 1 + displayedItems.length) % displayedItems.length : 0))
      return
    }

    if (e.key === 'Enter') {
      e.preventDefault()
      if (displayedItems[selectedIndex]) {
        onSelectResult(displayedItems[selectedIndex])
        onClose()
      }
    }
  }

  if (!isOpen) return null

  const typeConfig: Record<UnifiedResultType, { label: string; icon: string; color: string; bg: string }> = {
    course: { label: 'Course', icon: '🎓', color: '#A78BFA', bg: 'rgba(167, 139, 250, 0.15)' },
    document: { label: 'Document', icon: '📄', color: '#60A5FA', bg: 'rgba(96, 165, 250, 0.15)' },
    note: { label: 'Note', icon: '📝', color: '#FBBF24', bg: 'rgba(251, 191, 36, 0.15)' },
    milestone: { label: 'Milestone', icon: '🎯', color: '#34D399', bg: 'rgba(52, 211, 153, 0.15)' },
    citation: { label: 'Citation', icon: '🔍', color: '#38BDF8', bg: 'rgba(56, 189, 248, 0.15)' },
    project: { label: 'Project', icon: '🛠️', color: '#E2A336', bg: 'rgba(226, 163, 54, 0.15)' },
    dsa: { label: 'DSA', icon: '🧩', color: '#F472B6', bg: 'rgba(244, 114, 182, 0.15)' },
    opportunity: { label: 'Radar', icon: '📡', color: '#2DD4BF', bg: 'rgba(45, 212, 191, 0.15)' },
    career: { label: 'Career', icon: '💼', color: '#FB923C', bg: 'rgba(251, 146, 60, 0.15)' },
    memory: { label: 'Memory', icon: '🧠', color: '#C084FC', bg: 'rgba(192, 132, 252, 0.15)' },
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '12vh',
        zIndex: 2000,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        style={{
          width: '680px',
          maxWidth: '92vw',
          maxHeight: '75vh',
          backgroundColor: '#111418',
          border: '1px solid #28323A',
          borderRadius: '10px',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(212, 163, 115, 0.2)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '16px 20px',
            borderBottom: '1px solid #21262D',
            gap: '12px',
          }}
        >
          <span style={{ fontSize: '18px', color: '#D4A373' }}>🔍</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={handleInputChange}
            placeholder="Search courses, documents, personal notes, milestones, citations..."
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              color: tokens.textPrimary,
              fontSize: '16px',
              outline: 'none',
            }}
          />
          {query && (
            <button
              onClick={() => {
                setQuery('')
                setSearchResult(null)
                inputRef.current?.focus()
              }}
              style={{
                background: 'none',
                border: 'none',
                color: tokens.textMuted,
                cursor: 'pointer',
                fontSize: '14px',
              }}
            >
              ✕
            </button>
          )}
          <span
            style={{
              fontSize: '11px',
              padding: '2px 6px',
              borderRadius: '4px',
              backgroundColor: '#1E232A',
              color: tokens.textMuted,
              border: '1px solid #30363D',
            }}
          >
            ESC to close
          </span>
        </div>

        {/* Category Filter Pills */}
        <div
          style={{
            display: 'flex',
            gap: '6px',
            padding: '10px 20px',
            backgroundColor: '#0D1014',
            borderBottom: '1px solid #1E232A',
            overflowX: 'auto',
          }}
        >
          {(['all', 'course', 'document', 'note', 'milestone', 'citation', 'project', 'dsa', 'opportunity', 'career', 'memory'] as const).map((cat) => {
            const isCatActive = activeCategory === cat
            const count = cat === 'all' ? searchResult?.totalMatches ?? 0 : searchResult?.breakdown[cat] ?? 0
            const label =
              cat === 'all'
                ? 'All'
                : cat === 'dsa'
                ? 'DSA'
                : cat === 'opportunity'
                ? 'Radar'
                : cat === 'career'
                ? 'Career'
                : cat === 'memory'
                ? 'Memory'
                : typeConfig[cat].label + 's'

            return (
              <button
                key={cat}
                onClick={() => {
                  setActiveCategory(cat)
                  setSelectedIndex(0)
                }}
                style={{
                  padding: '4px 10px',
                  borderRadius: '14px',
                  border: isCatActive ? '1px solid #D4A373' : '1px solid #21262D',
                  backgroundColor: isCatActive ? 'rgba(212, 163, 115, 0.15)' : '#161B22',
                  color: isCatActive ? '#D4A373' : tokens.textSecondary,
                  fontSize: '11px',
                  fontWeight: isCatActive ? 600 : 400,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                }}
              >
                <span>{label}</span>
                {searchResult && <span style={{ opacity: 0.7 }}>({count})</span>}
              </button>
            )
          })}
        </div>

        {/* Results Container */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '8px 12px',
            minHeight: '220px',
            maxHeight: '440px',
          }}
        >
          {isLoading && (
            <div style={{ textAlign: 'center', padding: '36px 0', color: tokens.textMuted, fontSize: '13px' }}>
              Searching your personal academic library...
            </div>
          )}

          {!isLoading && query && displayedItems.length === 0 && (
            <div style={{ textAlign: 'center', padding: '36px 0', color: tokens.textMuted, fontSize: '13px' }}>
              No matches found for &quot;{query}&quot;. Try searching course codes (e.g. CS101), concepts, or document titles.
            </div>
          )}

          {!isLoading && !query && (
            <div style={{ padding: '24px 16px', color: tokens.textMuted, fontSize: '12px' }}>
              <div style={{ fontWeight: 600, color: tokens.textSecondary, marginBottom: '8px' }}>
                Universal Academic Search
              </div>
              <ul style={{ margin: 0, paddingLeft: '18px', lineHeight: '1.8' }}>
                <li>Type a <strong>course code or title</strong> (e.g., &quot;CS201&quot;, &quot;Operating Systems&quot;)</li>
                <li>Find <strong>documents & lecture slides</strong> indexed from your folders</li>
                <li>Search your personal <strong>study notes and formulas</strong></li>
                <li>Jump straight to <strong>assignment deliverables & milestones</strong></li>
                <li>Locate exact <strong>citations & excerpts</strong> with page numbers</li>
              </ul>
              <div style={{ marginTop: '12px', fontStyle: 'italic', color: '#D4A373' }}>
                ⚡ 100% offline & local. Zero data leaves your computer.
              </div>
            </div>
          )}

          {!isLoading &&
            displayedItems.map((item, idx) => {
              const isSelected = idx === selectedIndex
              const conf = typeConfig[item.type]

              return (
                <div
                  key={`${item.type}_${item.id}_${idx}`}
                  onClick={() => {
                    onSelectResult(item)
                    onClose()
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  style={{
                    padding: '10px 14px',
                    borderRadius: '6px',
                    backgroundColor: isSelected ? 'rgba(212, 163, 115, 0.12)' : 'transparent',
                    border: isSelected ? '1px solid rgba(212, 163, 115, 0.4)' : '1px solid transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    marginBottom: '4px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: '3px',
                          backgroundColor: conf.bg,
                          color: conf.color,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <span>{conf.icon}</span>
                        <span>{conf.label}</span>
                      </span>
                      <span
                        style={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: isSelected ? '#D4A373' : tokens.textPrimary,
                        }}
                      >
                        {item.title}
                      </span>
                    </div>

                    {item.pageNumber ? (
                      <span style={{ fontSize: '11px', color: tokens.textMuted }}>
                        Page {item.pageNumber}
                      </span>
                    ) : item.entityRef ? (
                      <span style={{ fontSize: '10px', color: tokens.textMuted, fontFamily: 'monospace' }}>
                        {item.entityRef}
                      </span>
                    ) : null}
                  </div>

                  {item.subtitle && (
                    <div style={{ fontSize: '11px', color: tokens.textMuted, paddingLeft: '2px' }}>
                      {item.subtitle}
                    </div>
                  )}

                  {item.snippet && (
                    <div
                      style={{
                        fontSize: '11px',
                        color: tokens.textSecondary,
                        backgroundColor: '#090B0D',
                        padding: '4px 8px',
                        borderRadius: '4px',
                        fontFamily: 'monospace',
                        marginTop: '2px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.snippet}
                    </div>
                  )}
                </div>
              )
            })}
        </div>

        {/* Footer */}
        {searchResult && (
          <div
            style={{
              padding: '8px 20px',
              backgroundColor: '#0D1014',
              borderTop: '1px solid #1E232A',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '11px',
              color: tokens.textMuted,
            }}
          >
            <span>
              {searchResult.totalMatches} matches found in {Math.round(searchResult.executionTimeMs)}ms
            </span>
            <span>Use ↑↓ to navigate • ↵ to select</span>
          </div>
        )}
      </div>
    </div>
  )
}
