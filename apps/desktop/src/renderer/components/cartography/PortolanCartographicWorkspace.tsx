/**
 * Portolan — Cartographic Knowledge Navigation Workspace
 *
 * Implements:
 * 1. Topological vector knowledge map with pan, zoom, and coordinate linework.
 * 2. Real-time search with instant filtering and place highlighting.
 * 3. Waypoint selection with focus halo and connection isolation.
 * 4. Context Waypoint Panel displaying metadata, provenance, and host actions (Open/Reveal).
 * 5. Breadcrumb trail and reversible back/forward navigation history.
 * 6. Keyboard navigation (Tab, Arrows, Enter, Escape, Backspace).
 * 7. Zero cloud / zero AI dependency — 100% local, calm, and responsive.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'
import type {
  Place,
  Connection,
  CartographicGraph,
  PlaceType,
  PlaceFilterType,
  BreadcrumbItem,
  ViewportTransform,
} from './cartographicModel.js'
import {
  resolveCartographicGraph,
  DEFAULT_CARTOGRAPHIC_GRAPH,
} from './knowledgeGraphResolver.js'
import {
  Compass,
  GraduationCap,
  Layers,
  FileText,
  Edit3,
  FolderGit2,
  ExternalLink,
  FolderOpen,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  BookOpen,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Tag,
} from 'lucide-react'

export interface PortolanCartographicWorkspaceProps {
  readonly tokens: FolioThemeTokens
  readonly initialPlaceId?: string
  readonly onOpenCourseHub?: (courseId?: string) => void
  readonly onOpenStudyFolio?: (noteId?: string) => void
  readonly onOpenWorkspaceExplorer?: (nodeId?: string) => void
}

const TYPE_CONFIG: Record<
  PlaceType,
  { label: string; color: string; icon: React.FC<{ size?: number; color?: string }> }
> = {
  COURSE: { label: 'Course', color: '#D4A373', icon: GraduationCap },
  SUBJECT: { label: 'Subject', color: '#61AFEF', icon: Layers },
  DOCUMENT: { label: 'Document', color: '#98C379', icon: FileText },
  NOTE: { label: 'Study Note', color: '#C678DD', icon: Edit3 },
  PROJECT: { label: 'Project', color: '#E5C07B', icon: FolderGit2 },
  TOPIC: { label: 'Topic', color: '#56B6C2', icon: Compass },
}

export const PortolanCartographicWorkspace: React.FC<PortolanCartographicWorkspaceProps> = ({
  tokens,
  initialPlaceId,
  onOpenCourseHub,
  onOpenStudyFolio,
  onOpenWorkspaceExplorer,
}) => {
  // Graph state
  const [graph, setGraph] = useState<CartographicGraph>(DEFAULT_CARTOGRAPHIC_GRAPH)
  const [loading, setLoading] = useState<boolean>(true)
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(initialPlaceId ?? null)

  // Wayfinding history & breadcrumbs
  const [history, setHistory] = useState<string[]>(initialPlaceId ? [initialPlaceId] : [])
  const [historyIndex, setHistoryIndex] = useState<number>(initialPlaceId ? 0 : -1)

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [filterType, setFilterType] = useState<PlaceFilterType>('ALL')

  // Pan & Zoom transform
  const [transform, setTransform] = useState<ViewportTransform>({ x: 40, y: 30, scale: 1.0 })
  const [isDragging, setIsDragging] = useState<boolean>(false)
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 })

  // Status feedback toast
  const [actionFeedback, setActionFeedback] = useState<string | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Load knowledge graph from bridge on mount
  useEffect(() => {
    let isMounted = true
    const loadGraph = async () => {
      setLoading(true)
      const bridge = getDesktopBridge()
      const resolved = await resolveCartographicGraph(bridge)
      if (isMounted) {
        setGraph(resolved)
        setLoading(false)

        // If initialPlaceId is provided and exists, select it
        if (initialPlaceId && resolved.places.some((p) => p.id === initialPlaceId)) {
          setSelectedPlaceId(initialPlaceId)
          setHistory([initialPlaceId])
          setHistoryIndex(0)
        } else if (resolved.places.length > 0 && !selectedPlaceId) {
          // Default selection to first course or place
          const firstCourse = resolved.places.find((p) => p.placeType === 'COURSE') || resolved.places[0]
          setSelectedPlaceId(firstCourse.id)
          setHistory([firstCourse.id])
          setHistoryIndex(0)
        }
      }
    }
    loadGraph()
    return () => {
      isMounted = false
    }
  }, [initialPlaceId])

  const showFeedback = (msg: string) => {
    setActionFeedback(msg)
    setTimeout(() => setActionFeedback(null), 3500)
  }

  // Active selected place object
  const selectedPlace = useMemo(() => {
    if (!selectedPlaceId) return null
    return graph.places.find((p) => p.id === selectedPlaceId) || null
  }, [graph.places, selectedPlaceId])

  // Filtered places based on search and type pill
  const filteredPlaces = useMemo(() => {
    return graph.places.filter((place) => {
      // Type filter
      if (filterType === 'COURSES' && place.placeType !== 'COURSE') return false
      if (filterType === 'SUBJECTS' && place.placeType !== 'SUBJECT') return false
      if (filterType === 'DOCUMENTS' && place.placeType !== 'DOCUMENT') return false
      if (filterType === 'NOTES' && place.placeType !== 'NOTE') return false
      if (filterType === 'PROJECTS' && place.placeType !== 'PROJECT') return false

      // Search query
      if (!searchQuery.trim()) return true
      const q = searchQuery.toLowerCase()
      const matchTitle = place.title.toLowerCase().includes(q)
      const matchSummary = place.summary.toLowerCase().includes(q)
      const matchTags = place.tags.some((t) => t.toLowerCase().includes(q))
      const matchType = place.placeType.toLowerCase().includes(q)
      const matchPath = place.provenance.sourcePath?.toLowerCase().includes(q) ?? false

      return matchTitle || matchSummary || matchTags || matchType || matchPath
    })
  }, [graph.places, filterType, searchQuery])

  const filteredPlaceIdSet = useMemo(() => {
    return new Set(filteredPlaces.map((p) => p.id))
  }, [filteredPlaces])

  // Related connections for the selected place
  const relatedConnections = useMemo(() => {
    if (!selectedPlaceId) return []
    return graph.connections.filter(
      (c) => c.sourcePlaceId === selectedPlaceId || c.targetPlaceId === selectedPlaceId
    )
  }, [graph.connections, selectedPlaceId])

  // Set of connected place IDs to highlight
  const connectedPlaceIdSet = useMemo(() => {
    if (!selectedPlaceId) return new Set<string>()
    const set = new Set<string>([selectedPlaceId])
    relatedConnections.forEach((c) => {
      set.add(c.sourcePlaceId)
      set.add(c.targetPlaceId)
    })
    return set
  }, [selectedPlaceId, relatedConnections])

  // Navigation: Navigate to a place and push to history
  const navigateToPlace = useCallback(
    (placeId: string) => {
      if (placeId === selectedPlaceId) return
      setSelectedPlaceId(placeId)

      // Update history
      const nextHistory = history.slice(0, historyIndex + 1)
      nextHistory.push(placeId)
      setHistory(nextHistory)
      setHistoryIndex(nextHistory.length - 1)

      // Center viewport smoothly on chosen place
      const targetPlace = graph.places.find((p) => p.id === placeId)
      if (targetPlace && containerRef.current) {
        const { clientWidth, clientHeight } = containerRef.current
        setTransform({
          x: clientWidth / 2 - targetPlace.x * transform.scale,
          y: clientHeight / 2 - targetPlace.y * transform.scale,
          scale: transform.scale,
        })
      }
    },
    [selectedPlaceId, history, historyIndex, graph.places, transform.scale]
  )

  // History Back / Forward
  const canGoBack = historyIndex > 0
  const canGoForward = historyIndex < history.length - 1

  const handleGoBack = useCallback(() => {
    if (!canGoBack) return
    const prevIndex = historyIndex - 1
    const prevPlaceId = history[prevIndex]
    setHistoryIndex(prevIndex)
    setSelectedPlaceId(prevPlaceId)
  }, [canGoBack, historyIndex, history])

  const handleGoForward = useCallback(() => {
    if (!canGoForward) return
    const nextIndex = historyIndex + 1
    const nextPlaceId = history[nextIndex]
    setHistoryIndex(nextIndex)
    setSelectedPlaceId(nextPlaceId)
  }, [canGoForward, historyIndex, history])

  // Zoom handlers
  const handleZoom = (factor: number) => {
    setTransform((prev) => {
      const nextScale = Math.min(Math.max(prev.scale * factor, 0.4), 2.2)
      return { ...prev, scale: nextScale }
    })
  }

  const handleResetZoom = () => {
    setTransform({ x: 60, y: 40, scale: 1.0 })
  }

  // Pan interaction handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // Only drag with left mouse click on background
    if (e.button !== 0) return
    setIsDragging(true)
    setDragStart({ x: e.clientX - transform.x, y: e.clientY - transform.y })
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging) return
    setTransform((prev) => ({
      ...prev,
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    }))
  }

  const handleMouseUp = () => {
    setIsDragging(false)
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92
    handleZoom(zoomFactor)
  }

  // Host Actions: Open file or reveal in folder
  const handleOpenFile = async (sourcePath?: string) => {
    if (!sourcePath) {
      showFeedback('No filesystem path available for this place.')
      return
    }
    const bridge = getDesktopBridge()
    if (bridge?.library?.openFile) {
      const res = await bridge.library.openFile(sourcePath)
      if (res.success) {
        showFeedback(`Opened: ${sourcePath}`)
      } else {
        showFeedback(`Failed to open: ${res.error || 'Access denied'}`)
      }
    } else {
      showFeedback(`Local path: ${sourcePath}`)
    }
  }

  const handleRevealFile = async (sourcePath?: string) => {
    if (!sourcePath) {
      showFeedback('No filesystem path available for this place.')
      return
    }
    const bridge = getDesktopBridge()
    if (bridge?.library?.revealFile) {
      const res = await bridge.library.revealFile(sourcePath)
      if (res.success) {
        showFeedback(`Revealed in Explorer: ${sourcePath}`)
      } else {
        showFeedback(`Failed to reveal: ${res.error || 'Path not found'}`)
      }
    } else if (bridge?.openFileLocation) {
      await bridge.openFileLocation(sourcePath)
      showFeedback(`Revealed in Explorer: ${sourcePath}`)
    } else {
      showFeedback(`Path coordinate: ${sourcePath}`)
    }
  }

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept when typing in search input
      if (document.activeElement === searchInputRef.current) {
        if (e.key === 'Escape') {
          searchInputRef.current?.blur()
          setSearchQuery('')
        }
        return
      }

      // Universal search shortcut (Ctrl+K or /)
      if ((e.ctrlKey && e.key.toLowerCase() === 'k') || e.key === '/') {
        e.preventDefault()
        searchInputRef.current?.focus()
        return
      }

      // History back
      if (e.key === 'Backspace' || (e.altKey && e.key === 'ArrowLeft')) {
        e.preventDefault()
        handleGoBack()
        return
      }

      // History forward
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault()
        handleGoForward()
        return
      }

      // Escape closes selection
      if (e.key === 'Escape') {
        setSelectedPlaceId(null)
        return
      }

      // Arrow navigation between places
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault()
        if (filteredPlaces.length === 0) return

        const currentIndex = filteredPlaces.findIndex((p) => p.id === selectedPlaceId)
        let nextIndex = 0
        if (currentIndex !== -1) {
          if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
            nextIndex = (currentIndex + 1) % filteredPlaces.length
          } else {
            nextIndex = (currentIndex - 1 + filteredPlaces.length) % filteredPlaces.length
          }
        }
        navigateToPlace(filteredPlaces[nextIndex].id)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [filteredPlaces, selectedPlaceId, handleGoBack, handleGoForward, navigateToPlace])

  // Breadcrumbs construction from history
  const breadcrumbItems: BreadcrumbItem[] = useMemo(() => {
    const items: BreadcrumbItem[] = []
    const seen = new Set<string>()

    // Take the last 4 distinct places in history
    for (let i = historyIndex; i >= 0 && items.length < 4; i--) {
      const pid = history[i]
      if (!seen.has(pid)) {
        seen.add(pid)
        const p = graph.places.find((item) => item.id === pid)
        if (p) {
          items.unshift({ placeId: p.id, title: p.title, placeType: p.placeType })
        }
      }
    }
    return items
  }, [history, historyIndex, graph.places])

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
        overflow: 'hidden',
        position: 'relative',
        userSelect: 'none',
      }}
    >
      {/* ── TOP WAYFINDING & SEARCH BAR ── */}
      <header
        style={{
          height: '48px',
          backgroundColor: '#0F1316',
          borderBottom: `1px solid ${tokens.borderMuted}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 16px',
          zIndex: 30,
          flexShrink: 0,
        }}
      >
        {/* Left: Portolan Navigation Header & History Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              onClick={handleGoBack}
              disabled={!canGoBack}
              title="Navigate Back (Backspace / Alt+Left)"
              style={{
                background: 'transparent',
                border: 'none',
                color: canGoBack ? tokens.textPrimary : tokens.textMuted,
                cursor: canGoBack ? 'pointer' : 'not-allowed',
                padding: '4px',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={handleGoForward}
              disabled={!canGoForward}
              title="Navigate Forward (Alt+Right)"
              style={{
                background: 'transparent',
                border: 'none',
                color: canGoForward ? tokens.textPrimary : tokens.textMuted,
                cursor: canGoForward ? 'pointer' : 'not-allowed',
                padding: '4px',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Breadcrumb Trail */}
          <nav aria-label="Cartographic Breadcrumbs" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span
              style={{
                fontSize: '11px',
                letterSpacing: '0.12em',
                fontWeight: 600,
                color: tokens.accentBrass,
                textTransform: 'uppercase',
              }}
            >
              Chart
            </span>
            {breadcrumbItems.map((item, idx) => (
              <React.Fragment key={item.placeId + idx}>
                <span style={{ color: tokens.textMuted, fontSize: '11px' }}>/</span>
                <button
                  onClick={() => navigateToPlace(item.placeId)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: item.placeId === selectedPlaceId ? tokens.accentBrassHover : tokens.textSecondary,
                    fontSize: '12px',
                    fontWeight: item.placeId === selectedPlaceId ? 600 : 400,
                    cursor: 'pointer',
                    maxWidth: '180px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    padding: '2px 4px',
                    borderRadius: '3px',
                  }}
                  title={item.title}
                >
                  {item.title}
                </button>
              </React.Fragment>
            ))}
          </nav>
        </div>

        {/* Center: Search input */}
        <div style={{ position: 'relative', width: '320px' }}>
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: '10px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: tokens.textMuted,
            }}
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search knowledge places... (Ctrl+K)"
            style={{
              width: '100%',
              height: '28px',
              backgroundColor: '#161B1F',
              border: `1px solid ${searchQuery ? tokens.accentTelemetry : tokens.borderMuted}`,
              borderRadius: '4px',
              paddingLeft: '30px',
              paddingRight: searchQuery ? '26px' : '10px',
              color: tokens.textPrimary,
              fontSize: '12px',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              style={{
                position: 'absolute',
                right: '6px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'transparent',
                border: 'none',
                color: tokens.textMuted,
                cursor: 'pointer',
                padding: '2px',
              }}
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Right: Archetype Filter Pills & Metrics */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {(['ALL', 'COURSES', 'SUBJECTS', 'DOCUMENTS', 'NOTES', 'PROJECTS'] as PlaceFilterType[]).map((f) => (
            <button
              key={f}
              onClick={() => setFilterType(f)}
              style={{
                background: filterType === f ? '#242C33' : 'transparent',
                border: `1px solid ${filterType === f ? tokens.accentBrass : 'transparent'}`,
                color: filterType === f ? tokens.accentBrass : tokens.textSecondary,
                fontSize: '11px',
                padding: '3px 8px',
                borderRadius: '3px',
                cursor: 'pointer',
                fontWeight: filterType === f ? 600 : 400,
                textTransform: 'capitalize',
              }}
            >
              {f.toLowerCase()}
            </button>
          ))}
          <div style={{ fontSize: '11px', color: tokens.textMuted, marginLeft: '8px' }}>
            {filteredPlaces.length} places
          </div>
        </div>
      </header>

      {/* ── MAIN WORKSPACE AREA (CANVAS + CONTEXT PANEL) ── */}
      <div
        ref={containerRef}
        style={{
          flex: 1,
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          cursor: isDragging ? 'grabbing' : 'grab',
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onWheel={handleWheel}
      >
        {/* SVG CARTOGRAPHIC CHART */}
        <svg
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'all',
          }}
        >
          <defs>
            {/* Nautical arrow markers for connection rhumb lines */}
            <marker
              id="rhumb-arrow"
              viewBox="0 0 10 10"
              refX="18"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#56B6C2" opacity="0.8" />
            </marker>
            <marker
              id="rhumb-arrow-active"
              viewBox="0 0 10 10"
              refX="18"
              refY="5"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#D4A373" />
            </marker>
          </defs>

          {/* Transform group for Pan and Zoom */}
          <g transform={`translate(${transform.x}, ${transform.y}) scale(${transform.scale})`}>
            {/* Background grid markings and nautical lines */}
            <g opacity="0.15">
              {Array.from({ length: 15 }).map((_, i) => (
                <line
                  key={`grid-x-${i}`}
                  x1={i * 140}
                  y1={-200}
                  x2={i * 140}
                  y2={1200}
                  stroke="#56B6C2"
                  strokeWidth="0.8"
                  strokeDasharray="4 6"
                />
              ))}
              {Array.from({ length: 10 }).map((_, i) => (
                <line
                  key={`grid-y-${i}`}
                  x1={-200}
                  y1={i * 140}
                  x2={1800}
                  y2={i * 140}
                  stroke="#56B6C2"
                  strokeWidth="0.8"
                  strokeDasharray="4 6"
                />
              ))}
            </g>

            {/* RENDER CONNECTIONS (RHUMB LINES) */}
            {graph.connections.map((conn) => {
              const source = graph.places.find((p) => p.id === conn.sourcePlaceId)
              const target = graph.places.find((p) => p.id === conn.targetPlaceId)
              if (!source || !target) return null

              const isConnectedToSelected =
                conn.sourcePlaceId === selectedPlaceId || conn.targetPlaceId === selectedPlaceId
              const isFilteredOut =
                !filteredPlaceIdSet.has(conn.sourcePlaceId) || !filteredPlaceIdSet.has(conn.targetPlaceId)

              const strokeColor = isConnectedToSelected ? '#D4A373' : '#3A4854'
              const strokeWidth = isConnectedToSelected ? 2.2 : 1.2
              const opacity = isFilteredOut ? 0.15 : isConnectedToSelected ? 0.95 : selectedPlaceId ? 0.25 : 0.65

              // Midpoint for relationship label
              const midX = (source.x + target.x) / 2
              const midY = (source.y + target.y) / 2

              return (
                <g key={conn.id} opacity={opacity}>
                  <line
                    x1={source.x}
                    y1={source.y}
                    x2={target.x}
                    y2={target.y}
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeDasharray={conn.verified ? undefined : '4 4'}
                    markerEnd={isConnectedToSelected ? 'url(#rhumb-arrow-active)' : 'url(#rhumb-arrow)'}
                  />
                  {/* Subtle relation tag along line when selected */}
                  {isConnectedToSelected && (
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x="-38"
                        y="-10"
                        width="76"
                        height="20"
                        rx="4"
                        fill="#12161A"
                        stroke="#D4A373"
                        strokeWidth="0.8"
                      />
                      <text
                        textAnchor="middle"
                        y="4"
                        fill="#D4A373"
                        fontSize="9px"
                        fontWeight="600"
                        letterSpacing="0.06em"
                      >
                        {conn.relation}
                      </text>
                    </g>
                  )}
                </g>
              )
            })}

            {/* RENDER PLACES (ANCHORAGE NODES) */}
            {graph.places.map((place) => {
              const isSelected = place.id === selectedPlaceId
              const isConnected = connectedPlaceIdSet.has(place.id)
              const isVisibleInFilter = filteredPlaceIdSet.has(place.id)
              const config = TYPE_CONFIG[place.placeType] || TYPE_CONFIG.TOPIC
              const IconComponent = config.icon

              const opacity = !isVisibleInFilter
                ? 0.15
                : isSelected
                ? 1.0
                : selectedPlaceId
                ? isConnected
                  ? 0.9
                  : 0.35
                : 1.0

              return (
                <g
                  key={place.id}
                  transform={`translate(${place.x}, ${place.y})`}
                  opacity={opacity}
                  style={{ cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation()
                    navigateToPlace(place.id)
                  }}
                >
                  {/* Active selection bearing ring */}
                  {isSelected && (
                    <>
                      <circle cx="0" cy="0" r="42" fill="none" stroke="#D4A373" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
                      <circle cx="0" cy="0" r="36" fill="rgba(212, 163, 115, 0.12)" stroke="#D4A373" strokeWidth="1.8" />
                    </>
                  )}

                  {/* Node Badge Outer */}
                  <rect
                    x="-60"
                    y="-22"
                    width="120"
                    height="44"
                    rx="6"
                    fill="#14181B"
                    stroke={isSelected ? '#D4A373' : config.color}
                    strokeWidth={isSelected ? '2' : '1.2'}
                    filter="drop-shadow(0px 2px 6px rgba(0,0,0,0.4))"
                  />

                  {/* Left accent color bar */}
                  <rect x="-60" y="-22" width="5" height="44" rx="2" fill={config.color} />

                  {/* Type Icon & Label */}
                  <g transform="translate(-46, -6)">
                    <IconComponent size={14} color={config.color} />
                  </g>

                  {/* Place title */}
                  <text
                    x="-24"
                    y="-4"
                    fill="#EDEAE3"
                    fontSize="11px"
                    fontWeight="600"
                    style={{ pointerEvents: 'none' }}
                  >
                    {place.title.length > 14 ? place.title.slice(0, 13) + '…' : place.title}
                  </text>

                  {/* Place archetype label */}
                  <text
                    x="-24"
                    y="10"
                    fill={config.color}
                    fontSize="9px"
                    fontWeight="500"
                    letterSpacing="0.08em"
                    style={{ pointerEvents: 'none', textTransform: 'uppercase' }}
                  >
                    {config.label}
                  </text>
                </g>
              )
            })}
          </g>
        </svg>

        {/* HUD ZOOM & ORIENTATION CONTROLS (LOWER-LEFT) */}
        <div
          style={{
            position: 'absolute',
            left: '16px',
            bottom: '16px',
            backgroundColor: '#12161A',
            border: `1px solid ${tokens.borderMuted}`,
            borderRadius: '6px',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
            padding: '4px',
            zIndex: 20,
          }}
        >
          <button
            onClick={() => handleZoom(1.2)}
            title="Zoom In"
            style={{
              background: 'transparent',
              border: 'none',
              color: tokens.textSecondary,
              padding: '6px',
              borderRadius: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ZoomIn size={16} />
          </button>
          <button
            onClick={() => handleZoom(0.8)}
            title="Zoom Out"
            style={{
              background: 'transparent',
              border: 'none',
              color: tokens.textSecondary,
              padding: '6px',
              borderRadius: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ZoomOut size={16} />
          </button>
          <button
            onClick={handleResetZoom}
            title="Reset Chart View"
            style={{
              background: 'transparent',
              border: 'none',
              color: tokens.textSecondary,
              padding: '6px',
              borderRadius: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <RotateCcw size={14} />
          </button>
        </div>

        {/* ── CONTEXT WAYPOINT PANEL (RIGHT SLIDE-OUT) ── */}
        {selectedPlace && (
          <aside
            aria-label="Waypoint Context Panel"
            style={{
              width: '380px',
              height: '100%',
              backgroundColor: '#111417',
              borderLeft: `1px solid ${tokens.borderMuted}`,
              display: 'flex',
              flexDirection: 'column',
              zIndex: 25,
              flexShrink: 0,
              boxShadow: '-4px 0 16px rgba(0,0,0,0.5)',
            }}
          >
            {/* Panel Header */}
            <div
              style={{
                padding: '16px',
                borderBottom: `1px solid ${tokens.borderMuted}`,
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    backgroundColor: 'rgba(212, 163, 115, 0.1)',
                    border: `1px solid ${TYPE_CONFIG[selectedPlace.placeType].color}`,
                    fontSize: '10px',
                    fontWeight: 600,
                    color: TYPE_CONFIG[selectedPlace.placeType].color,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    marginBottom: '8px',
                  }}
                >
                  {TYPE_CONFIG[selectedPlace.placeType].label}
                </div>
                <h2
                  style={{
                    margin: 0,
                    fontSize: '16px',
                    fontWeight: 600,
                    color: tokens.textPrimary,
                    lineHeight: '1.3',
                  }}
                >
                  {selectedPlace.title}
                </h2>
              </div>
              <button
                onClick={() => setSelectedPlaceId(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: tokens.textMuted,
                  cursor: 'pointer',
                  padding: '4px',
                }}
                title="Close Context Panel (Escape)"
              >
                <X size={16} />
              </button>
            </div>

            {/* Scrollable Panel Content */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
              }}
            >
              {/* Summary / Excerpt */}
              <div>
                <div style={{ fontSize: '11px', color: tokens.textMuted, textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.06em' }}>
                  Overview
                </div>
                <div style={{ fontSize: '13px', color: tokens.textSecondary, lineHeight: '1.5' }}>
                  {selectedPlace.summary}
                </div>
              </div>

              {/* Provenance Coordinates Card */}
              <div
                style={{
                  backgroundColor: '#161B1F',
                  border: `1px solid ${tokens.borderMuted}`,
                  borderRadius: '6px',
                  padding: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                  <ShieldCheck size={14} color={tokens.accentTelemetry} />
                  <span style={{ fontSize: '11px', fontWeight: 600, color: tokens.accentTelemetry, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                    Provenance Coordinates
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: tokens.textSecondary, marginBottom: '4px' }}>
                  <strong>Origin:</strong> {selectedPlace.provenance.originType}
                </div>
                {selectedPlace.provenance.sourcePath && (
                  <div
                    style={{
                      fontSize: '11px',
                      color: tokens.textMuted,
                      wordBreak: 'break-all',
                      fontFamily: tokens.fontMono,
                      backgroundColor: '#0E1114',
                      padding: '6px',
                      borderRadius: '4px',
                      marginBottom: '8px',
                    }}
                  >
                    {selectedPlace.provenance.sourcePath}
                  </div>
                )}
                {selectedPlace.provenance.fileSizeBytes && (
                  <div style={{ fontSize: '11px', color: tokens.textMuted }}>
                    Size: {Math.round(selectedPlace.provenance.fileSizeBytes / 1024)} KB
                  </div>
                )}

                {/* Host Filesystem Action Buttons */}
                {selectedPlace.provenance.sourcePath && (
                  <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                    <button
                      onClick={() => handleOpenFile(selectedPlace.provenance.sourcePath)}
                      style={{
                        flex: 1,
                        backgroundColor: '#20272D',
                        border: `1px solid ${tokens.borderMuted}`,
                        color: tokens.textPrimary,
                        fontSize: '12px',
                        padding: '6px 10px',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                      }}
                    >
                      <ExternalLink size={13} />
                      Open File
                    </button>
                    <button
                      onClick={() => handleRevealFile(selectedPlace.provenance.sourcePath)}
                      style={{
                        flex: 1,
                        backgroundColor: '#20272D',
                        border: `1px solid ${tokens.borderMuted}`,
                        color: tokens.textPrimary,
                        fontSize: '12px',
                        padding: '6px 10px',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                      }}
                    >
                      <FolderOpen size={13} />
                      Reveal in Explorer
                    </button>
                  </div>
                )}
              </div>

              {/* Deep Surface Navigation Actions */}
              {selectedPlace.placeType === 'COURSE' && onOpenCourseHub && (
                <button
                  onClick={() => onOpenCourseHub(selectedPlace.provenance.identifier)}
                  style={{
                    backgroundColor: tokens.accentBrass,
                    border: 'none',
                    color: '#0B0D0F',
                    fontSize: '12px',
                    fontWeight: 600,
                    padding: '8px 12px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <GraduationCap size={15} />
                  Open Course Workspace
                </button>
              )}

              {selectedPlace.placeType === 'NOTE' && onOpenStudyFolio && (
                <button
                  onClick={() => onOpenStudyFolio(selectedPlace.provenance.identifier)}
                  style={{
                    backgroundColor: tokens.accentBrass,
                    border: 'none',
                    color: '#0B0D0F',
                    fontSize: '12px',
                    fontWeight: 600,
                    padding: '8px 12px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <Edit3 size={15} />
                  Edit Note in Study Folio
                </button>
              )}

              {selectedPlace.placeType === 'PROJECT' && onOpenWorkspaceExplorer && (
                <button
                  onClick={() => onOpenWorkspaceExplorer(selectedPlace.provenance.identifier)}
                  style={{
                    backgroundColor: tokens.accentBrass,
                    border: 'none',
                    color: '#0B0D0F',
                    fontSize: '12px',
                    fontWeight: 600,
                    padding: '8px 12px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <FolderGit2 size={15} />
                  Inspect Project Workspace
                </button>
              )}

              {/* Connected Waypoints Section */}
              <div>
                <div
                  style={{
                    fontSize: '11px',
                    color: tokens.textMuted,
                    textTransform: 'uppercase',
                    marginBottom: '8px',
                    letterSpacing: '0.06em',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>Connected Places</span>
                  <span>{relatedConnections.length} rhumb lines</span>
                </div>

                {relatedConnections.length === 0 ? (
                  <div style={{ fontSize: '12px', color: tokens.textMuted, fontStyle: 'italic' }}>
                    No connections recorded yet for this place.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {relatedConnections.map((conn) => {
                      const isOutgoing = conn.sourcePlaceId === selectedPlace.id
                      const otherPlaceId = isOutgoing ? conn.targetPlaceId : conn.sourcePlaceId
                      const otherPlace = graph.places.find((p) => p.id === otherPlaceId)
                      if (!otherPlace) return null
                      const otherConfig = TYPE_CONFIG[otherPlace.placeType] || TYPE_CONFIG.TOPIC
                      const OtherIcon = otherConfig.icon

                      return (
                        <div
                          key={conn.id}
                          onClick={() => navigateToPlace(otherPlace.id)}
                          style={{
                            backgroundColor: '#161B1F',
                            border: `1px solid ${tokens.borderMuted}`,
                            borderRadius: '4px',
                            padding: '10px',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                            transition: 'border-color 0.15s ease',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.borderColor = tokens.accentBrass
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.borderColor = tokens.borderMuted
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <OtherIcon size={13} color={otherConfig.color} />
                              <span style={{ fontSize: '12px', fontWeight: 600, color: tokens.textPrimary }}>
                                {otherPlace.title}
                              </span>
                            </div>
                            <span
                              style={{
                                fontSize: '9px',
                                color: tokens.accentTelemetry,
                                fontWeight: 600,
                                textTransform: 'uppercase',
                                letterSpacing: '0.04em',
                              }}
                            >
                              {conn.relation}
                            </span>
                          </div>
                          <div style={{ fontSize: '11px', color: tokens.textMuted }}>
                            {conn.explanation}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Tags */}
              {selectedPlace.tags.length > 0 && (
                <div>
                  <div style={{ fontSize: '11px', color: tokens.textMuted, textTransform: 'uppercase', marginBottom: '6px', letterSpacing: '0.06em' }}>
                    Tags
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                    {selectedPlace.tags.map((tag) => (
                      <span
                        key={tag}
                        style={{
                          backgroundColor: '#161B1F',
                          border: `1px solid ${tokens.borderMuted}`,
                          color: tokens.textSecondary,
                          fontSize: '11px',
                          padding: '2px 6px',
                          borderRadius: '3px',
                        }}
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Action feedback toast */}
        {actionFeedback && (
          <div
            style={{
              position: 'absolute',
              bottom: '24px',
              left: '50%',
              transform: 'translateX(-50%)',
              backgroundColor: '#1C2227',
              border: `1px solid ${tokens.accentBrass}`,
              color: tokens.textPrimary,
              padding: '8px 16px',
              borderRadius: '6px',
              fontSize: '12px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
              zIndex: 50,
            }}
          >
            {actionFeedback}
          </div>
        )}
      </div>
    </div>
  )
}
