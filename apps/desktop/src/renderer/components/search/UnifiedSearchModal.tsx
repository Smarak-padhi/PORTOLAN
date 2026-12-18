/**
 * Portolan — Universal Command Palette & Offline Search Modal
 *
 * Supports:
 * - Recent resources (profile-scoped)
 * - Offline unified search across courses, documents, notes, milestones, citations, projects, DSA, radar, career, memory
 * - Application commands (`Create note`, `Create flashcard`, `Start study session`, `Activate Rescue Mode`,
 *   `Import resources`, `Change theme`, `Open AI settings`, `Switch workspace`, `Reset workspace layouts`)
 * - Optional prefixes: `>` commands, `@` courses/workspaces, `#` concepts, `?` Ask Meridian
 * - Full keyboard navigation, Escape dismissal, and focus restoration
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import {
  Briefcase,
  Brain,
  Compass,
  FileText,
  GraduationCap,
  Layers,
  MessageSquare,
  Palette,
  PlusCircle,
  Puzzle,
  Quote,
  Radar,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Target,
  Terminal,
  Upload,
  Wrench,
  X,
} from 'lucide-react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'
import type {
  UnifiedSearchItem,
  UnifiedSearchResult,
  UnifiedResultType,
} from '../../../types.js'

export type PaletteCommandId =
  | 'create-note'
  | 'create-flashcard'
  | 'start-study-session'
  | 'activate-rescue-mode'
  | 'import-resources'
  | 'change-theme'
  | 'open-ai-settings'
  | 'switch-workspace'
  | 'reset-workspace-layouts'
  | 'ask-meridian'

export interface PaletteCommand {
  readonly id: PaletteCommandId
  readonly title: string
  readonly subtitle: string
  readonly shortcut?: string
  readonly payload?: string
}

const APPLICATION_COMMANDS: readonly PaletteCommand[] = [
  {
    id: 'create-note',
    title: 'Create note',
    subtitle: 'Open Study Folio and start a new personal note',
  },
  {
    id: 'create-flashcard',
    title: 'Create flashcard',
    subtitle: 'Add a new spaced-repetition card to your deck',
  },
  {
    id: 'start-study-session',
    title: 'Start study session',
    subtitle: 'Begin a focused FSRS & Socratic learning session',
  },
  {
    id: 'activate-rescue-mode',
    title: 'Activate Rescue Mode',
    subtitle: 'Switch Compass to minimum-viable catch-up triage',
  },
  {
    id: 'import-resources',
    title: 'Import resources',
    subtitle: 'Add local PDFs, notes, or syllabus files to Library',
  },
  {
    id: 'change-theme',
    title: 'Change theme',
    subtitle: 'Open Personal Compass appearance & theme selector',
  },
  {
    id: 'open-ai-settings',
    title: 'Open AI settings',
    subtitle: 'Configure Mode 0 offline, local Ollama, or BYOK providers',
  },
  {
    id: 'switch-workspace',
    title: 'Switch workspace',
    subtitle: 'Jump to Compass, Courses, DSA, Projects, Radar, Career, or Library',
  },
  {
    id: 'reset-workspace-layouts',
    title: 'Reset workspace layouts',
    subtitle: 'Restore default split pane proportions across all workspaces',
  },
]

const WORKSPACE_QUICK_ITEMS: readonly { id: string; title: string; subtitle: string }[] = [
  { id: 'compass', title: 'Daily Compass', subtitle: 'Workspace · Daily plan & priorities' },
  { id: 'courses', title: 'Courses & Folio', subtitle: 'Workspace · Syllabi, PDFs & study notes' },
  { id: 'dsa', title: 'DSA Lab', subtitle: 'Workspace · Algorithms, PRIMM & code editor' },
  { id: 'projects', title: 'Project Studio', subtitle: 'Workspace · Design Mentor, ADRs & repos' },
  { id: 'radar', title: 'Opportunity Radar', subtitle: 'Workspace · Internships, hackathons & prep' },
  { id: 'career', title: 'Career Hub', subtitle: 'Workspace · Roadmaps, SQL & resume vault' },
  { id: 'library', title: 'Library', subtitle: 'Workspace · Indexed files & sources' },
  { id: 'companion', title: 'Meridian Companion', subtitle: 'Workspace · Knowledge graph & memory' },
]

function getRecentStorageKey(profileId?: string | null): string {
  return `portolan_palette_recent_${profileId || 'default'}`
}

function loadRecentItems(profileId?: string | null): UnifiedSearchItem[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(getRecentStorageKey(profileId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.slice(0, 8) : []
  } catch {
    return []
  }
}

function saveRecentItem(item: UnifiedSearchItem, profileId?: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return
    const existing = loadRecentItems(profileId).filter(
      (entry) => !(entry.id === item.id && entry.type === item.type)
    )
    const next = [item, ...existing].slice(0, 8)
    localStorage.setItem(getRecentStorageKey(profileId), JSON.stringify(next))
  } catch {}
}

type PaletteEntry =
  | { kind: 'item'; item: UnifiedSearchItem; isRecent?: boolean }
  | { kind: 'command'; command: PaletteCommand }
  | { kind: 'workspace'; workspaceId: string; title: string; subtitle: string }
  | { kind: 'ask-meridian'; prompt: string }

export interface UnifiedSearchModalProps {
  readonly isOpen: boolean
  readonly tokens: FolioThemeTokens
  readonly profileId?: string | null
  readonly onClose: () => void
  readonly onSelectResult: (item: UnifiedSearchItem) => void
  readonly onExecuteCommand?: (commandId: PaletteCommandId, payload?: string) => void
}

export const UnifiedSearchModal: React.FC<UnifiedSearchModalProps> = ({
  isOpen,
  tokens,
  profileId,
  onClose,
  onSelectResult,
  onExecuteCommand,
}) => {
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<UnifiedResultType | 'all'>('all')
  const [searchResult, setSearchResult] = useState<UnifiedSearchResult | null>(null)
  const [recentItems, setRecentItems] = useState<UnifiedSearchItem[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(0)

  const inputRef = useRef<HTMLInputElement | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const restoreFocusAndClose = useCallback(() => {
    const prev = previousFocusRef.current
    onClose()
    if (prev && typeof prev.focus === 'function') {
      setTimeout(() => {
        try {
          prev.focus()
        } catch {}
      }, 0)
    }
  }, [onClose])

  // Focus input when opened & capture previous focus
  useEffect(() => {
    if (isOpen) {
      if (typeof document !== 'undefined') {
        previousFocusRef.current = document.activeElement as HTMLElement | null
      }
      setRecentItems(loadRecentItems(profileId))
      const t = setTimeout(() => inputRef.current?.focus(), 20)
      setSelectedIndex(0)
      return () => clearTimeout(t)
    } else {
      setQuery('')
      setSearchResult(null)
      setActiveCategory('all')
    }
  }, [isOpen, profileId])

  const parsedQuery = useMemo(() => {
    const trimmed = query.trim()
    if (trimmed.startsWith('>')) {
      return { prefix: '>' as const, term: trimmed.slice(1).trim() }
    }
    if (trimmed.startsWith('@')) {
      return { prefix: '@' as const, term: trimmed.slice(1).trim() }
    }
    if (trimmed.startsWith('#')) {
      return { prefix: '#' as const, term: trimmed.slice(1).trim() }
    }
    if (trimmed.startsWith('?')) {
      return { prefix: '?' as const, term: trimmed.slice(1).trim() }
    }
    return { prefix: null, term: trimmed }
  }, [query])

  // Execute search
  const performSearch = useCallback(async (rawQuery: string) => {
    const trimmed = rawQuery.trim()
    const cleanTerm =
      trimmed.startsWith('>') || trimmed.startsWith('@') || trimmed.startsWith('#') || trimmed.startsWith('?')
        ? trimmed.slice(1).trim()
        : trimmed

    if (!cleanTerm || trimmed.startsWith('>') || trimmed.startsWith('?')) {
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
      const res = await bridge.searchUnified({ query: cleanTerm, limitPerCategory: 8 })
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
    setSelectedIndex(0)
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }
    debounceTimerRef.current = setTimeout(() => {
      performSearch(val)
    }, 140)
  }

  // Build unified list of palette entries
  const paletteEntries = useMemo<PaletteEntry[]>(() => {
    const { prefix, term } = parsedQuery
    const lowerTerm = term.toLowerCase()

    if (prefix === '?') {
      return [
        {
          kind: 'ask-meridian',
          prompt: term || 'Summarize my current focus and next priority',
        },
      ]
    }

    if (prefix === '>') {
      const matchingCommands = APPLICATION_COMMANDS.filter(
        (cmd) =>
          !lowerTerm ||
          cmd.title.toLowerCase().includes(lowerTerm) ||
          cmd.subtitle.toLowerCase().includes(lowerTerm)
      )
      return matchingCommands.map((command) => ({ kind: 'command', command }))
    }

    if (prefix === '@') {
      const wsEntries: PaletteEntry[] = WORKSPACE_QUICK_ITEMS.filter(
        (ws) => !lowerTerm || ws.title.toLowerCase().includes(lowerTerm) || ws.subtitle.toLowerCase().includes(lowerTerm)
      ).map((ws) => ({ kind: 'workspace', workspaceId: ws.id, title: ws.title, subtitle: ws.subtitle }))

      const courseItems: PaletteEntry[] = (searchResult?.items || [])
        .filter((item) => item.type === 'course')
        .map((item) => ({ kind: 'item', item }))
      return [...wsEntries, ...courseItems]
    }

    if (prefix === '#') {
      const conceptTypes = new Set<UnifiedResultType>(['note', 'memory', 'dsa', 'citation'])
      return (searchResult?.items || [])
        .filter((item) => conceptTypes.has(item.type))
        .map((item) => ({ kind: 'item', item }))
    }

    // No prefix: show recent + commands when empty, or matching commands + search results when typing
    if (!term) {
      const recentEntries: PaletteEntry[] = recentItems.map((item) => ({
        kind: 'item',
        item,
        isRecent: true,
      }))
      const commandEntries: PaletteEntry[] = APPLICATION_COMMANDS.map((command) => ({
        kind: 'command',
        command,
      }))
      return [...recentEntries, ...commandEntries]
    }

    const matchingCommands: PaletteEntry[] =
      activeCategory === 'all'
        ? APPLICATION_COMMANDS.filter(
            (cmd) =>
              cmd.title.toLowerCase().includes(lowerTerm) ||
              cmd.subtitle.toLowerCase().includes(lowerTerm)
          ).map((command) => ({ kind: 'command', command }))
        : []

    const matchingWorkspaces: PaletteEntry[] =
      activeCategory === 'all'
        ? WORKSPACE_QUICK_ITEMS.filter((ws) => ws.title.toLowerCase().includes(lowerTerm)).map((ws) => ({
            kind: 'workspace',
            workspaceId: ws.id,
            title: ws.title,
            subtitle: ws.subtitle,
          }))
        : []

    const filteredSearchItems: PaletteEntry[] = (searchResult?.items || [])
      .filter((item) => (activeCategory === 'all' ? true : item.type === activeCategory))
      .map((item) => ({ kind: 'item', item }))

    return [...matchingCommands, ...matchingWorkspaces, ...filteredSearchItems]
  }, [parsedQuery, recentItems, searchResult, activeCategory])

  const activateEntry = useCallback(
    (entry: PaletteEntry) => {
      if (entry.kind === 'item') {
        saveRecentItem(entry.item, profileId)
        onSelectResult(entry.item)
        restoreFocusAndClose()
        return
      }
      if (entry.kind === 'command') {
        if (entry.command.id === 'switch-workspace' && !entry.command.payload) {
          setQuery('@')
          setSelectedIndex(0)
          return
        }
        onExecuteCommand?.(entry.command.id, entry.command.payload)
        restoreFocusAndClose()
        return
      }
      if (entry.kind === 'workspace') {
        onExecuteCommand?.('switch-workspace', entry.workspaceId)
        restoreFocusAndClose()
        return
      }
      if (entry.kind === 'ask-meridian') {
        onExecuteCommand?.('ask-meridian', entry.prompt)
        restoreFocusAndClose()
      }
    },
    [onExecuteCommand, onSelectResult, profileId, restoreFocusAndClose]
  )

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      restoreFocusAndClose()
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (paletteEntries.length > 0 ? (prev + 1) % paletteEntries.length : 0))
      return
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) =>
        paletteEntries.length > 0 ? (prev - 1 + paletteEntries.length) % paletteEntries.length : 0
      )
      return
    }

    if (e.key === 'Enter') {
      e.preventDefault()
      const entry = paletteEntries[selectedIndex]
      if (entry) {
        activateEntry(entry)
      }
    }
  }

  if (!isOpen) return null

  const typeConfig: Record<
    UnifiedResultType,
    { label: string; Icon: React.FC<{ size?: number }>; color: string; bg: string }
  > = {
    course: {
      label: 'Course',
      Icon: GraduationCap,
      color: 'var(--portolan-accent-telemetry, #7CA8E8)',
      bg: 'var(--portolan-accent-telemetry-bg, rgba(124, 168, 232, 0.14))',
    },
    document: {
      label: 'Document',
      Icon: FileText,
      color: 'var(--portolan-accent-link, #7CA8E8)',
      bg: 'var(--portolan-accent-telemetry-bg, rgba(124, 168, 232, 0.14))',
    },
    note: {
      label: 'Note',
      Icon: StickyNote,
      color: 'var(--portolan-accent-warning, #FBBF24)',
      bg: 'var(--portolan-accent-brass-light, rgba(232, 184, 109, 0.14))',
    },
    milestone: {
      label: 'Milestone',
      Icon: Target,
      color: 'var(--portolan-accent-success, #4ADE80)',
      bg: 'var(--portolan-accent-telemetry-bg, rgba(124, 168, 232, 0.14))',
    },
    citation: {
      label: 'Citation',
      Icon: Quote,
      color: 'var(--portolan-accent-telemetry, #7CA8E8)',
      bg: 'var(--portolan-accent-telemetry-bg, rgba(124, 168, 232, 0.14))',
    },
    project: {
      label: 'Project',
      Icon: Wrench,
      color: 'var(--portolan-accent-brass, #E8B86D)',
      bg: 'var(--portolan-accent-brass-light, rgba(232, 184, 109, 0.14))',
    },
    dsa: {
      label: 'DSA',
      Icon: Puzzle,
      color: 'var(--portolan-accent-brass, #E8B86D)',
      bg: 'var(--portolan-accent-brass-light, rgba(232, 184, 109, 0.14))',
    },
    opportunity: {
      label: 'Radar',
      Icon: Radar,
      color: 'var(--portolan-accent-success, #4ADE80)',
      bg: 'var(--portolan-accent-telemetry-bg, rgba(124, 168, 232, 0.14))',
    },
    career: {
      label: 'Career',
      Icon: Briefcase,
      color: 'var(--portolan-accent-warning, #FBBF24)',
      bg: 'var(--portolan-accent-brass-light, rgba(232, 184, 109, 0.14))',
    },
    memory: {
      label: 'Memory',
      Icon: Brain,
      color: 'var(--portolan-accent-telemetry, #7CA8E8)',
      bg: 'var(--portolan-accent-telemetry-bg, rgba(124, 168, 232, 0.14))',
    },
  }

  const getCommandIcon = (id: PaletteCommandId) => {
    switch (id) {
      case 'create-note':
        return PlusCircle
      case 'create-flashcard':
        return Sparkles
      case 'start-study-session':
        return Compass
      case 'activate-rescue-mode':
        return ShieldAlert
      case 'import-resources':
        return Upload
      case 'change-theme':
        return Palette
      case 'open-ai-settings':
        return Settings
      case 'switch-workspace':
        return Layers
      case 'reset-workspace-layouts':
        return RotateCcw
      case 'ask-meridian':
        return MessageSquare
    }
  }

  return (
    <div
      role="presentation"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '11vh',
        zIndex: 2000,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) restoreFocusAndClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Universal Command Palette and Search"
        style={{
          width: '680px',
          maxWidth: '92vw',
          maxHeight: '76vh',
          backgroundColor: tokens.bgSurface,
          border: `1px solid ${tokens.borderMuted}`,
          borderRadius: '10px',
          boxShadow: tokens.shadowFlap,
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
            padding: '14px 18px',
            borderBottom: `1px solid ${tokens.borderHairline}`,
            gap: '12px',
          }}
        >
          <Search size={17} style={{ color: tokens.accentBrass, flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={handleInputChange}
            placeholder="Search or type > command, @ workspace, # concept, ? Ask Meridian..."
            aria-label="Search resources or run commands"
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              color: tokens.textPrimary,
              fontSize: '15px',
              outline: 'none',
            }}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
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
                display: 'inline-flex',
                alignItems: 'center',
                padding: '2px',
              }}
            >
              <X size={15} />
            </button>
          )}
          <span
            style={{
              fontSize: '11px',
              padding: '2px 7px',
              borderRadius: '4px',
              backgroundColor: tokens.bgElevated,
              color: tokens.textMuted,
              border: `1px solid ${tokens.borderMuted}`,
              fontFamily: tokens.fontMono,
            }}
          >
            ESC
          </span>
        </div>

        {/* Category Filter Pills */}
        <div
          style={{
            display: 'flex',
            gap: '6px',
            padding: '9px 18px',
            backgroundColor: tokens.bgSpine,
            borderBottom: `1px solid ${tokens.borderHairline}`,
            overflowX: 'auto',
          }}
        >
          {(
            [
              'all',
              'course',
              'document',
              'note',
              'milestone',
              'citation',
              'project',
              'dsa',
              'opportunity',
              'career',
              'memory',
            ] as const
          ).map((cat) => {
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
                type="button"
                onClick={() => {
                  setActiveCategory(cat)
                  setSelectedIndex(0)
                }}
                style={{
                  padding: '4px 10px',
                  borderRadius: '14px',
                  border: isCatActive ? `1px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderHairline}`,
                  backgroundColor: isCatActive ? tokens.accentBrassLight : tokens.bgSurface,
                  color: isCatActive ? tokens.accentBrass : tokens.textSecondary,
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
            <div style={{ textAlign: 'center', padding: '32px 0', color: tokens.textMuted, fontSize: '13px' }}>
              Searching your local library...
            </div>
          )}

          {!isLoading && parsedQuery.term && paletteEntries.length === 0 && (
            <div style={{ textAlign: 'center', padding: '32px 0', color: tokens.textMuted, fontSize: '13px' }}>
              No matches found for &quot;{query}&quot;. Try &gt; for commands, @ for workspaces, or ? to ask Meridian.
            </div>
          )}

          {!isLoading &&
            paletteEntries.map((entry, idx) => {
              const isSelected = idx === selectedIndex
              if (entry.kind === 'ask-meridian') {
                return (
                  <div
                    key="ask-meridian"
                    onClick={() => activateEntry(entry)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '6px',
                      backgroundColor: isSelected ? tokens.accentBrassLight : 'transparent',
                      border: isSelected ? `1px solid ${tokens.borderFocus}` : '1px solid transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      marginBottom: '4px',
                    }}
                  >
                    <MessageSquare size={15} style={{ color: tokens.accentBrass }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: tokens.textPrimary }}>
                        Ask Meridian: &quot;{entry.prompt}&quot;
                      </div>
                      <div style={{ fontSize: '11px', color: tokens.textMuted }}>
                        Send prompt to Meridian dialogue flap
                      </div>
                    </div>
                  </div>
                )
              }

              if (entry.kind === 'command') {
                const CmdIcon = getCommandIcon(entry.command.id)
                return (
                  <div
                    key={`cmd_${entry.command.id}`}
                    onClick={() => activateEntry(entry)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    style={{
                      padding: '9px 14px',
                      borderRadius: '6px',
                      backgroundColor: isSelected ? tokens.accentBrassLight : 'transparent',
                      border: isSelected ? `1px solid ${tokens.borderFocus}` : '1px solid transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      marginBottom: '3px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: '4px',
                          backgroundColor: tokens.accentBrassLight,
                          color: tokens.accentBrass,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          flexShrink: 0,
                        }}
                      >
                        <Terminal size={11} />
                        <span>Command</span>
                      </span>
                      <CmdIcon size={14} />
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: 600,
                            color: isSelected ? tokens.accentBrass : tokens.textPrimary,
                          }}
                        >
                          {entry.command.title}
                        </div>
                        <div style={{ fontSize: '11px', color: tokens.textMuted }}>{entry.command.subtitle}</div>
                      </div>
                    </div>
                  </div>
                )
              }

              if (entry.kind === 'workspace') {
                return (
                  <div
                    key={`ws_${entry.workspaceId}`}
                    onClick={() => activateEntry(entry)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    style={{
                      padding: '9px 14px',
                      borderRadius: '6px',
                      backgroundColor: isSelected ? tokens.accentBrassLight : 'transparent',
                      border: isSelected ? `1px solid ${tokens.borderFocus}` : '1px solid transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      marginBottom: '3px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: '4px',
                        backgroundColor: tokens.accentTelemetryBg,
                        color: tokens.accentTelemetry,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Layers size={11} />
                      <span>Workspace</span>
                    </span>
                    <div>
                      <div
                        style={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: isSelected ? tokens.accentBrass : tokens.textPrimary,
                        }}
                      >
                        {entry.title}
                      </div>
                      <div style={{ fontSize: '11px', color: tokens.textMuted }}>{entry.subtitle}</div>
                    </div>
                  </div>
                )
              }

              const { item, isRecent } = entry
              const conf = typeConfig[item.type]
              const TypeIcon = conf.Icon

              return (
                <div
                  key={`${item.type}_${item.id}_${idx}`}
                  onClick={() => activateEntry(entry)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  style={{
                    padding: '10px 14px',
                    borderRadius: '6px',
                    backgroundColor: isSelected ? tokens.accentBrassLight : 'transparent',
                    border: isSelected ? `1px solid ${tokens.borderFocus}` : '1px solid transparent',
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
                          borderRadius: '4px',
                          backgroundColor: conf.bg,
                          color: conf.color,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <TypeIcon size={11} />
                        <span>{isRecent ? `Recent · ${conf.label}` : conf.label}</span>
                      </span>
                      <span
                        style={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: isSelected ? tokens.accentBrass : tokens.textPrimary,
                        }}
                      >
                        {item.title}
                      </span>
                    </div>

                    {item.pageNumber ? (
                      <span style={{ fontSize: '11px', color: tokens.textMuted }}>Page {item.pageNumber}</span>
                    ) : item.entityRef ? (
                      <span style={{ fontSize: '10px', color: tokens.textMuted, fontFamily: tokens.fontMono }}>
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
                        backgroundColor: tokens.codeBg,
                        border: `1px solid ${tokens.codeBorder}`,
                        padding: '4px 8px',
                        borderRadius: '4px',
                        fontFamily: tokens.fontMono,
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
        <div
          style={{
            padding: '8px 18px',
            backgroundColor: tokens.bgSpine,
            borderTop: `1px solid ${tokens.borderHairline}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '11px',
            color: tokens.textMuted,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <ShieldCheck size={12} style={{ color: tokens.accentSuccess }} />
            {searchResult
              ? `${searchResult.totalMatches} matches in ${Math.round(searchResult.executionTimeMs)}ms · Local offline`
              : 'Prefixes: > commands · @ workspaces · # concepts · ? Ask Meridian'}
          </span>
          <span>↑↓ navigate · ↵ select</span>
        </div>
      </div>
    </div>
  )
}
