import React, { useState } from 'react'
import {
  Compass,
  BookOpen,
  Code2,
  FolderGit2,
  Briefcase,
  Sparkles,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
} from 'lucide-react'
import {
  CODEX_LAYOUT,
  resolveThemeTokens,
  type FolioTheme,
  type FolioThemeTokens,
} from './telemetryCodexTokens.js'
import { PortolanLogo } from '../brand/PortolanLogo.js'
import { MeridianAvatar } from '../brand/MeridianAvatar.js'

export type SurfaceMode =
  | 'COMPASS'
  | 'MAP'
  | 'COURSES'
  | 'LIBRARY'
  | 'DISCOVERY'
  | 'SESSIONS'
  | 'ADA_FOLIO'
  | 'DSA'
  | 'PROJECTS'
  | 'RADAR'
  | 'CAREER'
  | 'COMPANION'

export interface InstrumentSpineProps {
  readonly activeSurface: SurfaceMode
  readonly folioTheme: FolioTheme
  readonly tokens?: FolioThemeTokens
  readonly isDialogueFlapOpen: boolean
  readonly isWalActive?: boolean
  readonly isIpcConnected?: boolean
  readonly reducedMotion?: boolean
  readonly onSelectSurface: (surface: SurfaceMode) => void
  readonly onToggleFolioTheme: () => void
  readonly onToggleDialogueFlap: () => void
  readonly onOpenSettings?: () => void
}

const COURSE_SURFACES = new Set<SurfaceMode>(['COURSES', 'LIBRARY', 'DISCOVERY', 'SESSIONS', 'ADA_FOLIO'])
const CAREER_SURFACES = new Set<SurfaceMode>(['CAREER', 'RADAR'])
const COMPANION_SURFACES = new Set<SurfaceMode>(['COMPANION', 'MAP'])

export const InstrumentSpine: React.FC<InstrumentSpineProps> = ({
  activeSurface,
  folioTheme,
  tokens: providedTokens,
  isDialogueFlapOpen,
  isWalActive,
  isIpcConnected,
  reducedMotion = false,
  onSelectSurface,
  onToggleFolioTheme,
  onToggleDialogueFlap,
  onOpenSettings,
}) => {
  const [isExpanded, setIsExpanded] = useState(true)
  const tokens = providedTokens ?? resolveThemeTokens(folioTheme)
  const spineWidth = isExpanded ? CODEX_LAYOUT.spineExpandedWidth : CODEX_LAYOUT.spineWidth

  const statusColor =
    isIpcConnected === false || isWalActive === false
      ? tokens.accentDanger
      : isIpcConnected === true && isWalActive === true
      ? tokens.accentSuccess
      : tokens.textMuted

  const navBtnStyle = (active: boolean): React.CSSProperties => ({
    width: isExpanded ? 'calc(100% - 16px)' : '36px',
    height: '36px',
    borderRadius: '8px',
    border: active ? `1px solid ${tokens.borderMuted}` : '1px solid transparent',
    backgroundColor: active ? tokens.accentBrassLight : 'transparent',
    color: active ? tokens.accentBrass : tokens.textSecondary,
    display: 'flex',
    alignItems: 'center',
    justifyContent: isExpanded ? 'flex-start' : 'center',
    gap: isExpanded ? '10px' : '0',
    padding: isExpanded ? '0 12px' : 0,
    cursor: 'pointer',
    fontFamily: tokens.fontSans,
    fontSize: '13px',
    fontWeight: active ? 600 : 500,
    transition: reducedMotion ? 'none' : 'background-color 140ms ease, color 140ms ease, border-color 140ms ease',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
  })

  const navItems: ReadonlyArray<{
    id: string
    label: string
    surface: SurfaceMode
    active: boolean
    title: string
    icon: React.ReactNode
  }> = [
    {
      id: 'spine-nav-compass',
      label: 'Compass',
      surface: 'COMPASS',
      active: activeSurface === 'COMPASS',
      title: 'Daily Compass — What should I focus on today?',
      icon: <Compass size={17} strokeWidth={1.9} />,
    },
    {
      id: 'spine-nav-courses',
      label: 'Courses',
      surface: 'COURSES',
      active: COURSE_SURFACES.has(activeSurface),
      title: 'Courses — Syllabus, PDF Reader, Study Folio, Library & PYQs',
      icon: <BookOpen size={17} strokeWidth={1.9} />,
    },
    {
      id: 'spine-nav-dsa',
      label: 'Practice',
      surface: 'DSA',
      active: activeSurface === 'DSA',
      title: 'Practice Lab — DSA Curriculum, Editor & Mistake Intelligence',
      icon: <Code2 size={17} strokeWidth={1.9} />,
    },
    {
      id: 'spine-nav-projects',
      label: 'Projects',
      surface: 'PROJECTS',
      active: activeSurface === 'PROJECTS',
      title: 'Project Studio — Discovery, ADRs, Repo Intelligence & Defense',
      icon: <FolderGit2 size={17} strokeWidth={1.9} />,
    },
    {
      id: 'spine-nav-career',
      label: 'Career & Radar',
      surface: 'CAREER',
      active: CAREER_SURFACES.has(activeSurface),
      title: 'Career & Radar — Opportunities, Resume Vault, Interviews & SQL',
      icon: <Briefcase size={17} strokeWidth={1.9} />,
    },
    {
      id: 'spine-nav-companion',
      label: 'Companion',
      surface: 'COMPANION',
      active: COMPANION_SURFACES.has(activeSurface),
      title: 'Meridian Companion — Knowledge Map, Memory & Context Intelligence',
      icon: <Sparkles size={17} strokeWidth={1.9} />,
    },
  ]

  return (
    <aside
      id="instrument-spine"
      aria-label="Primary Navigation Sidebar"
      style={{
        width: `${spineWidth}px`,
        minWidth: `${spineWidth}px`,
        maxWidth: `${spineWidth}px`,
        height: '100%',
        overflowY: 'auto',
        overflowX: 'hidden',
        backgroundColor: tokens.bgSpine,
        borderRight: `1px solid ${tokens.borderHairline}`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '12px 0',
        zIndex: 50,
        boxSizing: 'border-box',
        userSelect: 'none',
        flexShrink: 0,
        transition: reducedMotion ? 'none' : 'width 180ms ease, min-width 180ms ease, max-width 180ms ease',
      }}
    >
      {/* ── BRAND HEADER & COLLAPSE TOGGLE ── */}
      <div
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: isExpanded ? 'space-between' : 'center',
          padding: isExpanded ? '0 12px' : '0 6px',
          marginBottom: '16px',
          boxSizing: 'border-box',
          gap: '6px',
        }}
      >
        <button
          type="button"
          onClick={() => onSelectSurface('COMPASS')}
          title="Portolan — Daily Compass"
          aria-label="Portolan Home"
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            minWidth: 0,
          }}
        >
          <PortolanLogo tokens={tokens} size={26} showWordmark={isExpanded} />
        </button>

        <button
          id="spine-toggle-expand"
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          title={isExpanded ? 'Collapse Sidebar' : 'Expand Sidebar'}
          aria-label={isExpanded ? 'Collapse Navigation Sidebar' : 'Expand Navigation Sidebar'}
          style={{
            width: '26px',
            height: '26px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: 'transparent',
            color: tokens.textMuted,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          {isExpanded ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
        </button>
      </div>

      {/* ── SIX PRIMARY WORKSPACES ── */}
      <nav
        aria-label="Primary Workspaces"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
          width: '100%',
          alignItems: 'center',
        }}
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            id={item.id}
            type="button"
            onClick={() => onSelectSurface(item.surface)}
            title={item.title}
            aria-label={item.label}
            aria-current={item.active ? 'page' : undefined}
            style={navBtnStyle(item.active)}
          >
            <span style={{ display: 'inline-flex', flexShrink: 0 }}>{item.icon}</span>
            {isExpanded && <span>{item.label}</span>}
          </button>
        ))}
      </nav>

      {/* ── BOTTOM STATUS, SETTINGS, THEME & MERIDIAN DOCK TOGGLE ── */}
      <div
        style={{
          marginTop: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          width: '100%',
          alignItems: 'center',
          paddingTop: '12px',
          borderTop: `1px solid ${tokens.borderHairline}`,
        }}
      >
        {onOpenSettings && (
          <button
            id="spine-nav-settings"
            type="button"
            onClick={onOpenSettings}
            title="Settings — Appearance, Profiles & AI Providers"
            aria-label="Settings"
            style={navBtnStyle(false)}
          >
            <Settings size={17} strokeWidth={1.9} />
            {isExpanded && <span>Settings</span>}
          </button>
        )}

        <div
          style={{
            width: isExpanded ? 'calc(100% - 16px)' : '100%',
            display: 'flex',
            flexDirection: isExpanded ? 'row' : 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '6px',
            padding: isExpanded ? '4px 4px 0' : '0',
          }}
        >
          <button
            id="spine-toggle-folio-theme"
            type="button"
            onClick={onToggleFolioTheme}
            title={`Switch Theme (Current: ${tokens.themeId})`}
            aria-label="Switch Theme"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '7px',
              border: `1px solid ${tokens.borderMuted}`,
              backgroundColor: tokens.bgSurface,
              color: tokens.accentBrass,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            {tokens.isDark ? <Moon size={15} /> : <Sun size={15} />}
          </button>

          <button
            id="spine-toggle-dialogue-flap"
            type="button"
            onClick={onToggleDialogueFlap}
            title={isDialogueFlapOpen ? 'Hide Meridian Dock' : 'Open Meridian Dock'}
            aria-label="Toggle Meridian Companion Dock"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '7px',
              border: isDialogueFlapOpen ? `1px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderMuted}`,
              backgroundColor: isDialogueFlapOpen ? tokens.accentBrassLight : tokens.bgSurface,
              color: tokens.accentBrass,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <MeridianAvatar state="IDLE" variant="icon" size={20} tokens={tokens} />
          </button>

          {isExpanded && (
            <span
              title={`Storage WAL: ${isWalActive ? 'Active' : 'Offline'} | IPC: ${isIpcConnected ? 'Linked' : 'Checking'}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '11px',
                color: tokens.textMuted,
              }}
            >
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  backgroundColor: statusColor,
                }}
              />
              {isWalActive ? 'Local Ready' : 'Offline'}
            </span>
          )}
        </div>
      </div>
    </aside>
  )
}
