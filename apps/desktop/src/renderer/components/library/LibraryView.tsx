/**
 * G3-PERSONAL-LIBRARY-IMPLEMENTATION-001
 * Personal Library Workspace UI.
 *
 * Implements:
 * 1. Folder Root management & preview modal (explicit scan trigger).
 * 2. In-place file discovery and browsing.
 * 3. SQLite FTS5 search with type filtering and snippet highlights.
 * 4. Safe open and reveal actions with path authorization guards.
 * 5. Live scan progress with non-destructive cancellation.
 */

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'
import type {
  LibraryFolderRoot,
  LibraryFileRecord,
  LibraryFileType,
  LibraryScanPreview,
  LibraryScanProgress,
  LibrarySearchResultItem,
} from '../../../library/types.js'
import type { CourseRecord } from '../../../types.js'

export interface SnippetSegment {
  readonly text: string
  readonly isMatch: boolean
}

/**
 * Safely parses an FTS5 snippet containing <mark> tags into plain text segments
 * and match segments, preventing HTML injection/XSS (SEC-001).
 */
export function parseSnippetSegments(snippet: string): readonly SnippetSegment[] {
  if (!snippet) return []

  const segments: SnippetSegment[] = []
  const markStart = '<mark>'
  const markEnd = '</mark>'
  let cursor = 0

  while (cursor < snippet.length) {
    const startIndex = snippet.indexOf(markStart, cursor)
    if (startIndex === -1) {
      const remaining = snippet.slice(cursor)
      if (remaining) {
        segments.push({ text: remaining, isMatch: false })
      }
      break
    }

    if (startIndex > cursor) {
      segments.push({ text: snippet.slice(cursor, startIndex), isMatch: false })
    }

    const endIndex = snippet.indexOf(markEnd, startIndex + markStart.length)
    if (endIndex === -1) {
      // Unclosed <mark>: treat the remaining text as matched
      segments.push({ text: snippet.slice(startIndex + markStart.length), isMatch: true })
      break
    }

    const matchText = snippet.slice(startIndex + markStart.length, endIndex)
    if (matchText) {
      segments.push({ text: matchText, isMatch: true })
    }

    cursor = endIndex + markEnd.length
  }

  return segments
}

/**
 * Renders an FTS5 snippet safely using native React text nodes and styled <mark> tags.
 * Untrusted document content is never executed as HTML.
 */
export const SafeSnippetView: React.FC<{ readonly snippet: string }> = ({ snippet }) => {
  const segments = useMemo(() => parseSnippetSegments(snippet), [snippet])

  return (
    <span>
      {segments.map((seg, idx) =>
        seg.isMatch ? (
          <mark
            key={idx}
            style={{
              backgroundColor: 'rgba(212, 163, 115, 0.3)',
              color: 'var(--portolan-accent-brass, #E8B86D)',
              borderRadius: '2px',
              padding: '1px 3px',
              fontWeight: 600,
            }}
          >
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        )
      )}
    </span>
  )
}

export interface LibraryViewProps {
  readonly tokens: FolioThemeTokens
}

export const LibraryView: React.FC<LibraryViewProps> = ({ tokens }) => {
  // Folder roots state
  const [roots, setRoots] = useState<readonly LibraryFolderRoot[]>([])
  const [selectedRootId, setSelectedRootId] = useState<string | null>(null)
  const [isLoadingRoots, setIsLoadingRoots] = useState(true)

  // Files & Search state
  const [files, setFiles] = useState<readonly LibraryFileRecord[]>([])
  const [totalFiles, setTotalFiles] = useState(0)
  const [activeFilter, setActiveFilter] = useState<LibraryFileType | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [searchResults, setSearchResults] = useState<readonly LibrarySearchResultItem[]>([])
  const [totalMatches, setTotalMatches] = useState(0)
  const [isSearching, setIsSearching] = useState(false)
  const [searchExecutionMs, setSearchExecutionMs] = useState(0)

  // Preview Modal state
  const [previewData, setPreviewData] = useState<LibraryScanPreview | null>(null)
  const [previewDisplayName, setPreviewDisplayName] = useState('')
  const [previewCourseId, setPreviewCourseId] = useState('')
  const [courses, setCourses] = useState<readonly CourseRecord[]>([])
  const [isPreviewLoading, setIsPreviewLoading] = useState(false)

  // Scan progress state
  const [activeScanProgress, setActiveScanProgress] = useState<LibraryScanProgress | null>(null)

  // Notification / Alert message
  const [alertMessage, setAlertMessage] = useState<{ type: 'info' | 'error' | 'success'; text: string } | null>(null)

  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null)

  // Debounce search input
  const handleSearchInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setSearchQuery(val)
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedQuery(val.trim())
    }, 250)
  }

  // Load Courses
  const loadCourses = useCallback(async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.listCourses) return
    try {
      const data = await bridge.listCourses()
      setCourses(data)
    } catch (err) {
      console.warn('Failed to load courses for library:', err)
    }
  }, [])

  // Load Folder Roots
  const loadRoots = useCallback(async () => {
    const bridge = getDesktopBridge()?.library
    if (!bridge) return
    try {
      setIsLoadingRoots(true)
      const data = await bridge.listFolders()
      setRoots(data)
    } catch (err) {
      setAlertMessage({ type: 'error', text: `Failed to load folders: ${(err as Error).message}` })
    } finally {
      setIsLoadingRoots(false)
    }
  }, [])

  // Load Files
  const loadFiles = useCallback(async () => {
    const bridge = getDesktopBridge()?.library
    if (!bridge) return
    try {
      const res = await bridge.listFiles({
        rootId: selectedRootId || undefined,
        fileType: activeFilter,
        limit: 100,
      })
      setFiles(res.files)
      setTotalFiles(res.total)
    } catch (err) {
      console.warn('Failed to load library files:', err)
    }
  }, [selectedRootId, activeFilter])

  // Execute Search
  const executeSearch = useCallback(async (queryText: string) => {
    const bridge = getDesktopBridge()?.library
    if (!bridge || !queryText) {
      setSearchResults([])
      setTotalMatches(0)
      return
    }

    try {
      setIsSearching(true)
      const res = await bridge.search({
        query: queryText,
        fileType: activeFilter,
        rootId: selectedRootId || undefined,
      })
      setSearchResults(res.results)
      setTotalMatches(res.totalMatches)
      setSearchExecutionMs(res.executionTimeMs)
    } catch (err) {
      console.warn('Search failed:', err)
    } finally {
      setIsSearching(false)
    }
  }, [activeFilter, selectedRootId])

  // Initial load & progress subscription
  useEffect(() => {
    loadRoots()
    loadCourses()

    const bridge = getDesktopBridge()?.library
    if (bridge?.onScanProgress) {
      const unsubscribe = bridge.onScanProgress((progress) => {
        setActiveScanProgress(progress)
        if (progress.status === 'completed' || progress.status === 'failed' || progress.status === 'cancelled') {
          loadRoots()
          loadFiles()
          setTimeout(() => {
            setActiveScanProgress((prev) => (prev?.rootId === progress.rootId ? null : prev))
          }, 3000)
        }
      })
      return () => unsubscribe()
    }
  }, [loadRoots, loadFiles])

  // Refetch files or search results when filter/query changes
  useEffect(() => {
    if (debouncedQuery) {
      executeSearch(debouncedQuery)
    } else {
      setSearchResults([])
      loadFiles()
    }
  }, [debouncedQuery, activeFilter, selectedRootId, executeSearch, loadFiles])

  // Handle Pick Folder
  const handlePickFolder = async () => {
    const bridge = getDesktopBridge()?.library
    if (!bridge) return
    try {
      setIsPreviewLoading(true)
      const pickRes = await bridge.selectFolder()
      if (pickRes.cancelled || !pickRes.folderPath) {
        setIsPreviewLoading(false)
        return
      }

      const preview = await bridge.previewFolder(pickRes.folderPath)
      const parts = pickRes.folderPath.replace(/[\\/]+$/, '').split(/[\\/]/)
      const defaultName = parts[parts.length - 1] || 'Folder'
      setPreviewDisplayName(defaultName)
      setPreviewData(preview)
    } catch (err) {
      setAlertMessage({ type: 'error', text: `Folder selection error: ${(err as Error).message}` })
    } finally {
      setIsPreviewLoading(false)
    }
  }

  // Confirm Adding Folder
  const handleConfirmAddFolder = async (startScanImmediately: boolean) => {
    if (!previewData) return
    const bridge = getDesktopBridge()?.library
    if (!bridge) return

    try {
      const added = await bridge.addFolder(
        previewData.rootPath,
        previewDisplayName.trim() || undefined,
        previewCourseId ? previewCourseId : undefined
      )
      setPreviewData(null)
      setPreviewCourseId('')
      await loadRoots()

      if (startScanImmediately) {
        const scanRes = await bridge.startScan(added.id)
        if (!scanRes.success) {
          setAlertMessage({ type: 'error', text: scanRes.error || 'Failed to start scan' })
        } else {
          setAlertMessage({ type: 'success', text: `Scanning "${added.displayName}" in-place...` })
        }
      } else {
        setAlertMessage({ type: 'success', text: `Added "${added.displayName}" to Library (unscanned).` })
      }
    } catch (err) {
      setAlertMessage({ type: 'error', text: `Failed to add folder: ${(err as Error).message}` })
    }
  }

  // Relink Folder
  const handleRelinkFolder = async (rootId: string) => {
    const bridge = getDesktopBridge()?.library
    if (!bridge) return
    try {
      const pickRes = await bridge.selectFolder()
      if (pickRes.cancelled || !pickRes.folderPath) return
      const res = await bridge.relinkFolder(rootId, pickRes.folderPath)
      if (res.success) {
        setAlertMessage({ type: 'success', text: `Folder relinked successfully (${res.updatedFilesCount} files updated).` })
        await loadRoots()
        await loadFiles()
      } else {
        setAlertMessage({ type: 'error', text: res.error || 'Failed to relink folder' })
      }
    } catch (err) {
      setAlertMessage({ type: 'error', text: `Relink error: ${(err as Error).message}` })
    }
  }

  // Check Files Integrity
  const handleCheckIntegrity = async (rootId?: string) => {
    const bridge = getDesktopBridge()?.library
    if (!bridge) return
    try {
      const res = await bridge.checkIntegrity(rootId)
      if (res.missing > 0 || res.changed > 0) {
        setAlertMessage({
          type: 'info',
          text: `Integrity Check: ${res.available} intact, ${res.missing} missing on disk, ${res.changed} modified externally.`,
        })
      } else {
        setAlertMessage({ type: 'success', text: `All ${res.total} files verified available and intact on disk.` })
      }
      await loadFiles()
    } catch (err) {
      setAlertMessage({ type: 'error', text: `Integrity check failed: ${(err as Error).message}` })
    }
  }

  // Remove Folder
  const handleRemoveFolder = async (rootId: string, displayName: string) => {
    if (!window.confirm(`Remove "${displayName}" from Library index?\n\nFiles on your computer will remain completely untouched.`)) {
      return
    }

    const bridge = getDesktopBridge()?.library
    if (!bridge) return

    try {
      await bridge.removeFolder(rootId)
      if (selectedRootId === rootId) {
        setSelectedRootId(null)
      }
      await loadRoots()
      await loadFiles()
      setAlertMessage({ type: 'info', text: `Removed "${displayName}" from Library index.` })
    } catch (err) {
      setAlertMessage({ type: 'error', text: `Failed to remove folder: ${(err as Error).message}` })
    }
  }

  // Trigger Scan
  const handleTriggerScan = async (rootId: string) => {
    const bridge = getDesktopBridge()?.library
    if (!bridge) return
    try {
      const res = await bridge.startScan(rootId)
      if (!res.success) {
        setAlertMessage({ type: 'error', text: res.error || 'Failed to start scan' })
      } else {
        loadRoots()
      }
    } catch (err) {
      setAlertMessage({ type: 'error', text: `Scan error: ${(err as Error).message}` })
    }
  }

  // Cancel Scan
  const handleCancelScan = async (rootId: string) => {
    const bridge = getDesktopBridge()?.library
    if (!bridge) return
    try {
      await bridge.cancelScan(rootId)
      loadRoots()
    } catch (err) {
      console.warn('Failed to cancel scan:', err)
    }
  }

  // Open File
  const handleOpenFile = async (filePath: string) => {
    const bridge = getDesktopBridge()?.library
    if (!bridge) return
    try {
      const res = await bridge.openFile(filePath)
      if (!res.success) {
        setAlertMessage({ type: 'error', text: res.error || 'Failed to open file' })
      }
    } catch (err) {
      setAlertMessage({ type: 'error', text: `Open failed: ${(err as Error).message}` })
    }
  }

  // Reveal File
  const handleRevealFile = async (filePath: string) => {
    const bridge = getDesktopBridge()?.library
    if (!bridge) return
    try {
      const res = await bridge.revealFile(filePath)
      if (!res.success) {
        setAlertMessage({ type: 'error', text: res.error || 'Failed to reveal file' })
      }
    } catch (err) {
      setAlertMessage({ type: 'error', text: `Reveal failed: ${(err as Error).message}` })
    }
  }

  // Format bytes
  const formatSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  // Type tag color
  const getTypeBadge = (type: LibraryFileType) => {
    switch (type) {
      case 'pdf':
        return { label: 'PDF', bg: 'rgba(239, 68, 68, 0.15)', color: '#EF4444' }
      case 'notes':
        return { label: 'NOTE', bg: 'rgba(59, 130, 246, 0.15)', color: '#60A5FA' }
      case 'code':
        return { label: 'CODE', bg: 'rgba(16, 185, 129, 0.15)', color: '#34D399' }
      case 'notebook':
        return { label: 'IPYNB', bg: 'rgba(245, 158, 11, 0.15)', color: '#FBBF24' }
    }
  }

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
        overflow: 'hidden',
      }}
    >
      {/* ── HEADER ── */}
      <div
        style={{
          padding: '16px 24px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: tokens.bgElevated,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h1 style={{ fontSize: '18px', fontWeight: 700, margin: 0, color: tokens.textPrimary }}>
              Personal Library
            </h1>
            <span
              style={{
                fontSize: '11px',
                padding: '2px 8px',
                borderRadius: '4px',
                backgroundColor: tokens.accentBrassLight,
                color: 'var(--portolan-accent-brass, #E8B86D)',
                fontWeight: 600,
              }}
            >
              In-Place Index
            </span>
          </div>
          <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: tokens.textMuted }}>
            Local folders indexed in-place • Search your coursework, notes, code, and notebooks offline.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={() => handleCheckIntegrity(selectedRootId || undefined)}
            title="Verify that all indexed files still exist on disk and detect external edits"
            style={{
              padding: '8px 14px',
              backgroundColor: tokens.bgElevated,
              color: tokens.textSecondary,
              border: `1px solid ${tokens.borderMuted}`,
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>🛡️</span>
            <span>Check Integrity</span>
          </button>

          <button
            onClick={handlePickFolder}
            disabled={isPreviewLoading}
            style={{
              padding: '8px 16px',
              backgroundColor: tokens.accentBrass,
              color: tokens.textOnAccent,
              border: 'none',
              borderRadius: '6px',
              fontWeight: 600,
              fontSize: '13px',
              cursor: isPreviewLoading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 2px 4px rgba(0, 0, 0, 0.2)',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
              <line x1="12" y1="11" x2="12" y2="17" />
              <line x1="9" y1="14" x2="15" y2="14" />
            </svg>
            {isPreviewLoading ? 'Selecting...' : 'Add Folder'}
          </button>
        </div>
      </div>

      {/* ── NOTIFICATION ALERT BANNER ── */}
      {alertMessage && (
        <div
          style={{
            padding: '10px 24px',
            backgroundColor:
              alertMessage.type === 'error'
                ? 'rgba(239, 68, 68, 0.15)'
                : alertMessage.type === 'success'
                ? 'rgba(16, 185, 129, 0.15)'
                : 'rgba(59, 130, 246, 0.15)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '13px',
            color:
              alertMessage.type === 'error'
                ? tokens.accentDanger
                : alertMessage.type === 'success'
                ? tokens.accentSuccess
                : tokens.accentTelemetry,
          }}
        >
          <span>{alertMessage.text}</span>
          <button
            onClick={() => setAlertMessage(null)}
            style={{
              background: 'none',
              border: 'none',
              color: 'currentColor',
              cursor: 'pointer',
              fontSize: '14px',
              padding: '0 4px',
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* ── LIVE SCAN PROGRESS BANNER ── */}
      {activeScanProgress && (
        <div
          style={{
            padding: '12px 24px',
            backgroundColor: tokens.bgElevated,
            borderBottom: `1px solid ${tokens.borderMuted}`,
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
            <span style={{ color: tokens.accentBrass, fontWeight: 600 }}>
              Scanning Folder: {activeScanProgress.currentFile || 'Discovering files...'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ color: tokens.textMuted }}>
                {activeScanProgress.scannedFiles} / {activeScanProgress.totalFiles} files
              </span>
              <button
                onClick={() => handleCancelScan(activeScanProgress.rootId)}
                style={{
                  padding: '2px 8px',
                  borderRadius: '4px',
                  border: `1px solid ${tokens.accentDanger}`,
                  backgroundColor: tokens.bgMain,
                  color: tokens.accentDanger,
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
            </div>
          </div>
          <div style={{ width: '100%', height: '4px', backgroundColor: tokens.borderMuted, borderRadius: '2px', overflow: 'hidden' }}>
            <div
              style={{
                width: `${
                  activeScanProgress.totalFiles > 0
                    ? Math.round((activeScanProgress.scannedFiles / activeScanProgress.totalFiles) * 100)
                    : 0
                }%`,
                height: '100%',
                backgroundColor: tokens.accentBrass,
                transition: 'width 0.2s ease',
              }}
            />
          </div>
        </div>
      )}

      {/* ── REGISTERED FOLDER ROOTS BAR ── */}
      <div
        style={{
          padding: '12px 24px',
          backgroundColor: tokens.bgSpine,
          borderBottom: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          overflowX: 'auto',
        }}
      >
        <span style={{ fontSize: '11px', color: tokens.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Folders:
        </span>

        <button
          onClick={() => setSelectedRootId(null)}
          style={{
            padding: '4px 10px',
            borderRadius: '4px',
            border: selectedRootId === null ? `1px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderHairline}`,
            backgroundColor: selectedRootId === null ? tokens.accentBrassLight : tokens.bgSurface,
            color: selectedRootId === null ? tokens.accentBrass : tokens.textSecondary,
            fontSize: '12px',
            fontWeight: selectedRootId === null ? 600 : 400,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          All Folders ({roots.length})
        </button>

        {roots.map((root) => {
          const isSelected = selectedRootId === root.id
          const isScanning = root.scanStatus === 'scanning'
          const linkedCourse = root.courseId ? courses.find((c) => c.id === root.courseId) : null
          return (
            <div
              key={root.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 8px',
                borderRadius: '4px',
                border: isSelected ? `1px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderHairline}`,
                backgroundColor: isSelected ? tokens.accentBrassLight : tokens.bgSurface,
                whiteSpace: 'nowrap',
              }}
            >
              <button
                onClick={() => setSelectedRootId(root.id)}
                title={root.path}
                style={{
                  background: 'none',
                  border: 'none',
                  color: isSelected ? tokens.accentBrass : tokens.textPrimary,
                  fontSize: '12px',
                  fontWeight: isSelected ? 600 : 400,
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span>📁 {root.displayName}</span>
                {linkedCourse && (
                  <span
                    style={{
                      fontSize: '10px',
                      padding: '1px 4px',
                      borderRadius: '3px',
                      backgroundColor: 'rgba(167, 139, 250, 0.2)',
                      color: tokens.accentTelemetry,
                    }}
                  >
                    {linkedCourse.code}
                  </span>
                )}
                <span style={{ fontSize: '11px', color: tokens.textMuted }}>({root.fileCount})</span>
              </button>

              <button
                onClick={() => handleRelinkFolder(root.id)}
                title="Relink folder to a new path if moved"
                style={{
                  background: 'none',
                  border: 'none',
                  color: tokens.textMuted,
                  cursor: 'pointer',
                  fontSize: '11px',
                  padding: '2px',
                }}
              >
                🔗
              </button>

              <button
                onClick={() => (isScanning ? handleCancelScan(root.id) : handleTriggerScan(root.id))}
                title={isScanning ? 'Cancel scan' : 'Rescan folder in-place'}
                style={{
                  background: 'none',
                  border: 'none',
                  color: isScanning ? tokens.accentDanger : tokens.textMuted,
                  cursor: 'pointer',
                  fontSize: '11px',
                  padding: '2px',
                }}
              >
                {isScanning ? '⏹' : '🔄'}
              </button>

              <button
                onClick={() => handleRemoveFolder(root.id, root.displayName)}
                title="Remove folder from library index"
                style={{
                  background: 'none',
                  border: 'none',
                  color: tokens.textMuted,
                  cursor: 'pointer',
                  fontSize: '11px',
                  padding: '2px',
                }}
              >
                ✕
              </button>
            </div>
          )
        })}

        {roots.length === 0 && !isLoadingRoots && (
          <span style={{ fontSize: '12px', color: tokens.textMuted, fontStyle: 'italic' }}>
            No folders added yet. Click &quot;Add Folder&quot; to index your materials.
          </span>
        )}
      </div>

      {/* ── SEARCH & FILTER CONTROLS ── */}
      <div
        style={{
          padding: '12px 24px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          backgroundColor: tokens.bgElevated,
        }}
      >
        {/* Search Input */}
        <div style={{ position: 'relative', flex: 1, maxWidth: '600px' }}>
          <input
            type="text"
            value={searchQuery}
            onChange={handleSearchInput}
            placeholder="Search keywords, code tokens, notebook equations, lecture concepts..."
            style={{
              width: '100%',
              padding: '8px 36px 8px 12px',
              backgroundColor: tokens.bgMain,
              border: `1px solid ${tokens.borderHairline}`,
              borderRadius: '6px',
              color: tokens.textPrimary,
              fontSize: '13px',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('')
                setDebouncedQuery('')
              }}
              style={{
                position: 'absolute',
                right: '8px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: tokens.textMuted,
                cursor: 'pointer',
                fontSize: '12px',
              }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Type Filter Buttons */}
        <div style={{ display: 'flex', gap: '6px' }}>
          {(['all', 'pdf', 'notes', 'code', 'notebook'] as const).map((type) => {
            const isActive = activeFilter === type
            const labels = {
              all: 'All',
              pdf: 'PDFs',
              notes: 'Notes',
              code: 'Code',
              notebook: 'Notebooks',
            }
            return (
              <button
                key={type}
                onClick={() => setActiveFilter(type)}
                style={{
                  padding: '5px 12px',
                  borderRadius: '4px',
                  border: isActive ? `1px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderHairline}`,
                  backgroundColor: isActive ? tokens.accentBrassLight : tokens.bgSurface,
                  color: isActive ? tokens.accentBrass : tokens.textSecondary,
                  fontSize: '12px',
                  fontWeight: isActive ? 600 : 400,
                  cursor: 'pointer',
                }}
              >
                {labels[type]}
              </button>
            )
          })}
        </div>
      </div>

      {/* ── SEARCH STATS OR FILE COUNT ── */}
      <div
        style={{
          padding: '6px 24px',
          fontSize: '11px',
          color: tokens.textMuted,
          backgroundColor: tokens.bgSpine,
          borderBottom: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          justifyContent: 'space-between',
        }}
      >
        {debouncedQuery ? (
          <span>
            Found {totalMatches} search matches in {searchExecutionMs}ms
          </span>
        ) : (
          <span>
            Showing {files.length} of {totalFiles} indexed files
          </span>
        )}
        <span>FTS5 Local Index</span>
      </div>

      {/* ── CONTENT AREA: FILE LIST OR SEARCH RESULTS ── */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
        {/* If searching */}
        {debouncedQuery ? (
          <div>
            {isSearching ? (
              <div style={{ textAlign: 'center', padding: '40px', color: tokens.textMuted }}>
                Searching index...
              </div>
            ) : searchResults.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {searchResults.map((item) => {
                  const badge = getTypeBadge(item.fileType)
                  return (
                    <div
                      key={item.chunkId}
                      style={{
                        padding: '12px 16px',
                        backgroundColor: tokens.bgSurface,
                        border: `1px solid ${tokens.borderHairline}`,
                        borderRadius: '6px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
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
                              backgroundColor: badge.bg,
                              color: badge.color,
                            }}
                          >
                            {badge.label}
                          </span>
                          <span style={{ fontSize: '13px', fontWeight: 600, color: tokens.textPrimary }}>
                            {item.fileName}
                          </span>
                          {item.pageNumber !== null && (
                            <span style={{ fontSize: '11px', color: tokens.accentBrass }}>
                              {item.fileType === 'notebook' ? `Cell #${item.pageNumber}` : `Page ${item.pageNumber}`}
                            </span>
                          )}
                          {item.heading && (
                            <span style={{ fontSize: '11px', color: tokens.textMuted }}>• {item.heading}</span>
                          )}
                        </div>

                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            onClick={() => handleOpenFile(item.filePath)}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '4px',
                              border: `1px solid ${tokens.borderMuted}`,
                              backgroundColor: tokens.bgElevated,
                              color: tokens.textPrimary,
                              fontSize: '11px',
                              cursor: 'pointer',
                            }}
                          >
                            Open
                          </button>
                          <button
                            onClick={() => handleRevealFile(item.filePath)}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '4px',
                              border: `1px solid ${tokens.borderMuted}`,
                              backgroundColor: tokens.bgElevated,
                              color: tokens.textPrimary,
                              fontSize: '11px',
                              cursor: 'pointer',
                            }}
                          >
                            Reveal
                          </button>
                        </div>
                      </div>

                      {/* Snippet with highlight (Safe React Text Rendering - SEC-001) */}
                      <div
                        style={{
                          fontSize: '12px',
                          color: tokens.textSecondary,
                          lineHeight: '1.5',
                          backgroundColor: tokens.codeBg,
                          padding: '8px 12px',
                          borderRadius: '4px',
                          fontFamily: item.fileType === 'code' ? 'monospace' : 'inherit',
                        }}
                      >
                        <SafeSnippetView snippet={item.snippet} />
                      </div>

                      <div style={{ fontSize: '10px', color: tokens.textMuted }}>{item.filePath}</div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '60px', color: tokens.textMuted }}>
                No search results found for &quot;{debouncedQuery}&quot;.
              </div>
            )}
          </div>
        ) : (
          /* File List Mode */
          <div>
            {files.length > 0 ? (
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${tokens.borderHairline}`, color: tokens.textMuted }}>
                    <th style={{ padding: '8px 12px' }}>TYPE</th>
                    <th style={{ padding: '8px 12px' }}>NAME</th>
                    <th style={{ padding: '8px 12px' }}>RELATIVE PATH</th>
                    <th style={{ padding: '8px 12px' }}>SIZE</th>
                    <th style={{ padding: '8px 12px', textAlign: 'right' }}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {files.map((file) => {
                    const badge = getTypeBadge(file.fileType)
                    return (
                      <tr
                        key={file.id}
                        style={{
                          borderBottom: `1px solid ${tokens.borderHairline}`,
                          color: tokens.textPrimary,
                        }}
                      >
                        <td style={{ padding: '10px 12px' }}>
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: '3px',
                              backgroundColor: badge.bg,
                              color: badge.color,
                            }}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', fontWeight: 600 }}>
                          <span>{file.fileName}</span>
                          {file.availabilityStatus === 'missing' && (
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '2px 5px',
                                borderRadius: '3px',
                                backgroundColor: 'rgba(239, 68, 68, 0.2)',
                                color: tokens.accentDanger,
                                marginLeft: '8px',
                              }}
                            >
                              MISSING
                            </span>
                          )}
                          {file.availabilityStatus === 'changed' && (
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '2px 5px',
                                borderRadius: '3px',
                                backgroundColor: 'rgba(245, 158, 11, 0.2)',
                                color: tokens.accentWarning,
                                marginLeft: '8px',
                              }}
                            >
                              MODIFIED
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '10px 12px', color: tokens.textMuted }}>{file.relativePath}</td>
                        <td style={{ padding: '10px 12px', color: tokens.textMuted }}>
                          {formatSize(file.fileSizeBytes)}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              onClick={() => handleOpenFile(file.filePath)}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '4px',
                                border: `1px solid ${tokens.borderMuted}`,
                                backgroundColor: tokens.bgElevated,
                                color: tokens.textPrimary,
                                fontSize: '11px',
                                cursor: 'pointer',
                              }}
                            >
                              Open
                            </button>
                            <button
                              onClick={() => handleRevealFile(file.filePath)}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '4px',
                                border: `1px solid ${tokens.borderMuted}`,
                                backgroundColor: tokens.bgElevated,
                                color: tokens.textPrimary,
                                fontSize: '11px',
                                cursor: 'pointer',
                              }}
                            >
                              Reveal
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : (
              <div style={{ textAlign: 'center', padding: '80px', color: tokens.textMuted }}>
                <p style={{ fontSize: '14px', marginBottom: '8px' }}>No indexed files found.</p>
                <p style={{ fontSize: '12px' }}>
                  Select &quot;Add Folder&quot; above to scan your local folders in-place.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── PREVIEW SCOPE MODAL ── */}
      {previewData && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              width: '520px',
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${tokens.borderMuted}`,
              borderRadius: '8px',
              padding: '24px',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            <div>
              <h2 style={{ fontSize: '16px', fontWeight: 700, margin: '0 0 6px 0', color: tokens.textPrimary }}>
                Folder Scan Preview
              </h2>
              <p style={{ margin: 0, fontSize: '12px', color: tokens.textMuted, wordBreak: 'break-all' }}>
                {previewData.rootPath}
              </p>
            </div>

            {/* Display Name Input */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px', color: tokens.textSecondary }}>
                Folder Label:
              </label>
              <input
                type="text"
                value={previewDisplayName}
                onChange={(e) => setPreviewDisplayName(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  backgroundColor: tokens.bgMain,
                  border: `1px solid ${tokens.borderMuted}`,
                  borderRadius: '4px',
                  color: tokens.textPrimary,
                  fontSize: '13px',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Course Association Selector */}
            {courses.length > 0 && (
              <div>
                <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px', color: tokens.textSecondary }}>
                  Associate with Course (Optional):
                </label>
                <select
                  value={previewCourseId}
                  onChange={(e) => setPreviewCourseId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: tokens.bgMain,
                    border: `1px solid ${tokens.borderMuted}`,
                    borderRadius: '4px',
                    color: tokens.textPrimary,
                    fontSize: '13px',
                    boxSizing: 'border-box',
                  }}
                >
                  <option value="">(None — General Library)</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code}: {c.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Overlapping Warning */}
            {previewData.hasOverlappingRoot && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '4px',
                  backgroundColor: tokens.accentBrassLight,
                  border: `1px solid ${tokens.accentWarning}`,
                  color: tokens.accentWarning,
                  fontSize: '12px',
                }}
              >
                ⚠️ <strong>Overlapping root detected:</strong> This folder overlaps with existing root:
                <br />
                <code>{previewData.overlappingRootPath}</code>
              </div>
            )}

            {/* Candidate Breakdown Table */}
            <div
              style={{
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '6px',
                padding: '12px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '13px',
                  fontWeight: 600,
                  marginBottom: '8px',
                  borderBottom: `1px solid ${tokens.borderHairline}`,
                  paddingBottom: '6px',
                }}
              >
                <span>Supported Files Found</span>
                <span style={{ color: tokens.accentBrass }}>
                  {previewData.candidateCount} files ({formatSize(previewData.totalSizeBytes || 0)})
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px' }}>
                <div>📕 PDFs: {previewData.breakdown.pdf}</div>
                <div>📝 Notes (.md, .txt): {previewData.breakdown.notes}</div>
                <div>💻 Code (.py, .cpp, .c): {previewData.breakdown.code}</div>
                <div>📓 Notebooks (.ipynb): {previewData.breakdown.notebook}</div>
              </div>
              <div style={{ marginTop: '8px', fontSize: '11px', color: tokens.textMuted }}>
                Ignored: {previewData.ignoredCount} files • Unsupported: {previewData.unsupportedCount || 0}
              </div>

              {/* Sample Files Preview */}
              {previewData.sampleFiles && previewData.sampleFiles.length > 0 && (
                <div
                  style={{
                    marginTop: '10px',
                    paddingTop: '8px',
                    borderTop: `1px solid ${tokens.borderHairline}`,
                    maxHeight: '90px',
                    overflowY: 'auto',
                    fontSize: '11px',
                  }}
                >
                  <div style={{ color: tokens.textMuted, marginBottom: '4px' }}>Sample Discovered Files:</div>
                  {previewData.sampleFiles.slice(0, 5).map((sf, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        color: sf.isSupported ? tokens.textPrimary : tokens.textMuted,
                        marginBottom: '2px',
                      }}
                    >
                      <span>{sf.isSupported ? '✓' : '—'}</span>
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {sf.relativePath}
                      </span>
                      <span>{formatSize(sf.fileSizeBytes)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div
              style={{
                fontSize: '11px',
                color: 'var(--portolan-accent-brass, #E8B86D)',
                backgroundColor: tokens.accentBrassLight,
                border: `1px solid ${tokens.borderFocus}`,
                borderRadius: '4px',
                padding: '8px 10px',
              }}
            >
              🛡️ <strong>In-Place Ownership:</strong> Portolan references your files directly where they are on your drive.
              Nothing will be moved, copied, renamed, or modified.
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
              <button
                onClick={() => setPreviewData(null)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgElevated,
                  color: tokens.textPrimary,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => handleConfirmAddFolder(false)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgSurface,
                  color: tokens.textPrimary,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                Add (Scan Later)
              </button>
              <button
                onClick={() => handleConfirmAddFolder(true)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: tokens.accentBrass,
                  color: tokens.textOnAccent,
                  fontWeight: 600,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                Add & Scan Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
