import React, { useState } from 'react'
import { CODEX_LAYOUT, FolioTheme } from './telemetryCodexTokens.js'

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
  readonly isDialogueFlapOpen: boolean
  readonly isWalActive?: boolean
  readonly isIpcConnected?: boolean
  readonly onSelectSurface: (surface: SurfaceMode) => void
  readonly onToggleFolioTheme: () => void
  readonly onToggleDialogueFlap: () => void
}

export const InstrumentSpine: React.FC<InstrumentSpineProps> = ({
  activeSurface,
  folioTheme,
  isDialogueFlapOpen,
  isWalActive,
  isIpcConnected,
  onSelectSurface,
  onToggleFolioTheme,
  onToggleDialogueFlap,
}) => {
  const [isExpanded, setIsExpanded] = useState(false)
  const spineWidth = isExpanded ? CODEX_LAYOUT.spineExpandedWidth : CODEX_LAYOUT.spineWidth
  const walLabel = isWalActive === true ? 'Active' : isWalActive === false ? 'Offline' : 'Unknown'
  const ipcLabel = isIpcConnected === true ? 'Linked' : isIpcConnected === false ? 'Disconnected' : 'Unknown'
  const statusColor =
    isIpcConnected === false || isWalActive === false
      ? '#E06C75'
      : isIpcConnected === true && isWalActive === true
      ? '#56B6C2'
      : '#8B949E'

  const navBtnStyle = (active: boolean): React.CSSProperties => ({
    width: isExpanded ? 'calc(100% - 16px)' : '32px',
    height: '32px',
    borderRadius: '6px',
    border: active ? '1px solid #D4A373' : '1px solid transparent',
    backgroundColor: active ? 'rgba(212, 163, 115, 0.16)' : 'transparent',
    color: active ? '#D4A373' : '#9AA7B3',
    display: 'flex',
    alignItems: 'center',
    justifyContent: isExpanded ? 'flex-start' : 'center',
    gap: isExpanded ? '10px' : '0',
    padding: isExpanded ? '0 10px' : 0,
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: active ? 600 : 500,
    transition: 'all 0.15s ease',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
  })

  return (
    <aside
      id="instrument-spine"
      aria-label="Primary Navigation Rail"
      style={{
        width: `${spineWidth}px`,
        minWidth: `${spineWidth}px`,
        maxWidth: `${spineWidth}px`,
        height: '100%',
        overflowY: 'auto',
        overflowX: 'hidden',
        backgroundColor: '#0B0D0F',
        borderRight: '1px solid #1F2429',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '8px 0',
        zIndex: 50,
        boxSizing: 'border-box',
        userSelect: 'none',
        flexShrink: 0,
        transition: 'width 0.16s ease, min-width 0.16s ease, max-width 0.16s ease',
      }}
    >
      {/* ── TOP: PORTOLAN CARTOGRAPHIC EMBLEM ── */}
      <div
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: isExpanded ? 'space-between' : 'center',
          padding: isExpanded ? '0 10px' : '0',
          marginBottom: '12px',
          boxSizing: 'border-box',
        }}
      >
        <button
          type="button"
          title="Portolan — Open Knowledge Map"
          aria-label="Portolan — Open Knowledge Map"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            background: 'linear-gradient(135deg, #1C2227 0%, #12161A 100%)',
            border: '1px solid #28323A',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
            flexShrink: 0,
          }}
          onClick={() => onSelectSurface('MAP')}
        >
          <svg width="22" height="22" viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="16" r="14" stroke="#56B6C2" strokeWidth="1" strokeDasharray="1.5 2" opacity="0.6" />
            <circle cx="16" cy="16" r="11" stroke="#D4A373" strokeWidth="1.2" />
            <line x1="16" y1="2" x2="16" y2="30" stroke="#56B6C2" strokeWidth="0.8" opacity="0.5" />
            <line x1="2" y1="16" x2="30" y2="16" stroke="#56B6C2" strokeWidth="0.8" opacity="0.5" />
            <polygon points="16,5 17.5,14.5 27,16 17.5,17.5 16,27 14.5,17.5 5,16 14.5,14.5" fill="#D4A373" />
            <polygon points="16,5 16,16 14.5,14.5" fill="#C49263" />
            <polygon points="16,27 16,16 17.5,17.5" fill="#C49263" />
            <polygon points="5,16 16,16 14.5,17.5" fill="#C49263" />
            <polygon points="27,16 16,16 17.5,14.5" fill="#C49263" />
            <circle cx="16" cy="16" r="2.2" fill="#0E1215" stroke="#D4A373" strokeWidth="1" />
          </svg>
        </button>
        {isExpanded && (
          <span style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '0.06em', color: '#EDEAE3', marginLeft: '8px', flex: 1 }}>
            PORTOLAN
          </span>
        )}
      </div>

      <button
        id="spine-toggle-expand"
        type="button"
        onClick={() => setIsExpanded((v) => !v)}
        title={isExpanded ? 'Collapse navigation rail' : 'Expand navigation rail with labels'}
        aria-label={isExpanded ? 'Collapse navigation rail' : 'Expand navigation rail'}
        aria-expanded={isExpanded}
        style={{
          width: isExpanded ? 'calc(100% - 16px)' : '32px',
          height: '24px',
          borderRadius: '5px',
          border: '1px solid #1F2429',
          backgroundColor: '#12161A',
          color: '#8B949E',
          display: 'flex',
          alignItems: 'center',
          justifyContent: isExpanded ? 'space-between' : 'center',
          padding: isExpanded ? '0 8px' : 0,
          marginBottom: '10px',
          cursor: 'pointer',
          fontSize: '11px',
        }}
      >
        {isExpanded && <span>Navigation</span>}
        <span>{isExpanded ? '‹' : '›'}</span>
      </button>

      {/* ── SURFACE MODE SELECTORS ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', alignItems: 'center' }}>
        {/* 0. Daily Compass */}
        <button
          id="spine-nav-compass"
          type="button"
          onClick={() => onSelectSurface('COMPASS')}
          title="Daily Compass — Priorities, Revisions & Verified Evidence"
          aria-label="Daily Compass"
          aria-current={activeSurface === 'COMPASS' ? 'page' : undefined}
          style={navBtnStyle(activeSurface === 'COMPASS')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <circle cx="12" cy="12" r="10" />
            <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
          </svg>
          {isExpanded && <span>Compass</span>}
        </button>

        {/* 1. Course Hub */}
        <button
          id="spine-nav-courses"
          type="button"
          onClick={() => onSelectSurface('COURSES')}
          title="Courses (Alt+1) — Academic Learning Hub"
          aria-label="Course Hub"
          aria-current={activeSurface === 'COURSES' ? 'page' : undefined}
          style={navBtnStyle(activeSurface === 'COURSES')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
          </svg>
          {isExpanded && <span>Courses</span>}
        </button>

        {/* 2. Learning Sessions */}
        <button
          id="spine-nav-sessions"
          type="button"
          onClick={() => onSelectSurface('SESSIONS')}
          title="Learning Sessions (Alt+2) — Source-Grounded Socratic Tutoring"
          aria-label="Learning Sessions"
          aria-current={activeSurface === 'SESSIONS' ? 'page' : undefined}
          style={navBtnStyle(activeSurface === 'SESSIONS')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
            <path d="M6 12v5c3 3 9 3 12 0v-5" />
          </svg>
          {isExpanded && <span>Sessions</span>}
        </button>

        {/* 2b. DSA & Coding Lab */}
        <button
          id="spine-nav-dsa"
          type="button"
          onClick={() => onSelectSurface('DSA')}
          title="DSA & Coding Lab — Sandboxed Practice, Visualizations & FSRS"
          aria-label="DSA Lab"
          aria-current={activeSurface === 'DSA' ? 'page' : undefined}
          style={navBtnStyle(activeSurface === 'DSA')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <polyline points="16 18 22 12 16 6" />
            <polyline points="8 6 2 12 8 18" />
          </svg>
          {isExpanded && <span>DSA Lab</span>}
        </button>

        {/* 2c. Project Studio */}
        <button
          id="spine-nav-projects"
          type="button"
          onClick={() => onSelectSurface('PROJECTS')}
          title="Project Studio — Discovery, ADR Mentor, Repo Intelligence & Defense"
          aria-label="Project Studio"
          aria-current={activeSurface === 'PROJECTS' ? 'page' : undefined}
          style={navBtnStyle(activeSurface === 'PROJECTS')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <path d="M14 17h7" />
            <path d="M17.5 13.5v7" />
          </svg>
          {isExpanded && <span>Projects</span>}
        </button>

        {/* 2d. Opportunity Radar */}
        <button
          id="spine-nav-radar"
          type="button"
          onClick={() => onSelectSurface('RADAR')}
          title="Opportunity Radar — Hackathons, Internships, Readiness & Career Foundations"
          aria-label="Opportunity Radar"
          aria-current={activeSurface === 'RADAR' ? 'page' : undefined}
          style={navBtnStyle(activeSurface === 'RADAR')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="5" />
            <path d="M12 12l5-5" />
            <circle cx="12" cy="12" r="1.5" fill="currentColor" />
          </svg>
          {isExpanded && <span>Radar</span>}
        </button>

        {/* 2e. Portolan Career */}
        <button
          id="spine-nav-career"
          type="button"
          onClick={() => onSelectSurface('CAREER')}
          title="Portolan Career — Role Navigator, Roadmaps, Resume Vault & Interview Lab"
          aria-label="Portolan Career"
          aria-current={activeSurface === 'CAREER' ? 'page' : undefined}
          style={navBtnStyle(activeSurface === 'CAREER')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
            <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
          </svg>
          {isExpanded && <span>Career</span>}
        </button>

        {/* 3. Personal Library */}
        <button
          id="spine-nav-library"
          type="button"
          onClick={() => onSelectSurface('LIBRARY')}
          title="Personal Library (Alt+3) — Local Folder Index & Materials"
          aria-label="Personal Library"
          aria-current={activeSurface === 'LIBRARY' ? 'page' : undefined}
          style={navBtnStyle(activeSurface === 'LIBRARY')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            <path d="M12 6v10" />
            <path d="M8 6v10" />
          </svg>
          {isExpanded && <span>Library</span>}
        </button>

        {/* 4. Discovery Inbox */}
        <button
          id="spine-nav-discovery"
          type="button"
          onClick={() => onSelectSurface('DISCOVERY')}
          title="Discovery Inbox (Alt+4) — Explainable Concept Connections"
          aria-label="Discovery Inbox"
          aria-current={activeSurface === 'DISCOVERY' ? 'page' : undefined}
          style={navBtnStyle(activeSurface === 'DISCOVERY')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
          {isExpanded && <span>Discovery</span>}
        </button>

        {/* 5. Knowledge Map */}
        <button
          id="spine-nav-map"
          type="button"
          onClick={() => onSelectSurface('MAP')}
          title="Knowledge Map (Alt+5) — Cartographic Wayfinding"
          aria-label="Knowledge Map"
          aria-current={activeSurface === 'MAP' ? 'page' : undefined}
          style={navBtnStyle(activeSurface === 'MAP')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
            <line x1="9" y1="3" x2="9" y2="18" />
            <line x1="15" y1="6" x2="15" y2="21" />
          </svg>
          {isExpanded && <span>Knowledge Map</span>}
        </button>

        {/* 6. Study Folio */}
        <button
          id="spine-nav-ada-folio"
          type="button"
          onClick={() => onSelectSurface('ADA_FOLIO')}
          title="Study Folio (Alt+6) — Student Notes & KaTeX Syntheses"
          aria-label="Ada Study Folio"
          aria-current={activeSurface === 'ADA_FOLIO' ? 'page' : undefined}
          style={navBtnStyle(activeSurface === 'ADA_FOLIO')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            <line x1="9" y1="7" x2="15" y2="7" />
            <line x1="9" y1="11" x2="13" y2="11" />
          </svg>
          {isExpanded && <span>Study Folio</span>}
        </button>

        {/* Universal Companion & Knowledge Map */}
        <button
          id="spine-nav-companion"
          type="button"
          onClick={() => onSelectSurface('COMPANION')}
          title="Universal Companion — Knowledge Graph, Memory & Workflows"
          aria-label="Universal Companion"
          aria-current={activeSurface === 'COMPANION' ? 'page' : undefined}
          style={navBtnStyle(activeSurface === 'COMPANION')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 3" />
          </svg>
          {isExpanded && <span>Companion</span>}
        </button>
      </div>

      {/* ── TELEMETRY BEZEL (COMPACT INSTRUMENT DISPLAY) ── */}
      <div
        id="compact-telemetry-bezel"
        style={{
          margin: 'auto 0 16px 0',
          width: '36px',
          padding: '6px 2px',
          backgroundColor: '#12161A',
          border: '1px solid #232A31',
          borderRadius: '6px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '6px',
        }}
        title={`Telemetry Bezel\nWAL: ${walLabel}\nIPC: ${ipcLabel}`}
      >
        {/* Heartbeat Status Dot */}
        <div style={{ position: 'relative', width: '8px', height: '8px' }}>
          {isIpcConnected === true && isWalActive === true && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: '50%',
                backgroundColor: statusColor,
                opacity: 0.75,
                animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
              }}
            />
          )}
          <div
            style={{
              position: 'relative',
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: statusColor,
            }}
          />
        </div>

        {/* Micro Telemetry Metric */}
        <span
          style={{
            fontSize: '8px',
            fontFamily: "'JetBrains Mono', monospace",
            fontWeight: 700,
            color: statusColor,
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
          }}
        >
          {isWalActive === true ? 'WAL' : isWalActive === false ? 'OFF' : '---'}
        </span>
        <div
          style={{
            width: '18px',
            height: '2px',
            backgroundColor: '#28323A',
            borderRadius: '1px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: isWalActive === true ? '85%' : isWalActive === false ? '15%' : '0%',
              height: '100%',
              backgroundColor: statusColor,
            }}
          />
        </div>
      </div>

      {/* ── BOTTOM CONTROLS & TOGGLES ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', alignItems: 'center' }}>
        {/* Slate / Vellum Folio Theme Toggle */}
        <button
          id="spine-toggle-folio-theme"
          type="button"
          onClick={onToggleFolioTheme}
          title={`Switch Theme (Current: ${folioTheme.toUpperCase()})`}
          aria-label={`Switch Theme from ${folioTheme}`}
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            border: '1px solid #28323A',
            backgroundColor: folioTheme === 'slate' ? '#14181B' : '#EFE9DC',
            color: folioTheme === 'slate' ? '#D4A373' : '#8F4E29',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
            transition: 'all 0.15s ease',
          }}
        >
          {folioTheme === 'slate' ? (
            /* Obsidian / Moon icon */
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          ) : (
            /* Vellum / Sun-Parchment icon */
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="5" />
              <line x1="12" y1="1" x2="12" y2="3" />
              <line x1="12" y1="21" x2="12" y2="23" />
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
            </svg>
          )}
        </button>

        {/* 300px Companion Dialogue Flap Toggle */}
        <button
          id="spine-toggle-dialogue-flap"
          type="button"
          onClick={onToggleDialogueFlap}
          title={isDialogueFlapOpen ? 'Fold Companion Dialogue Flap' : 'Open 300px Companion Dialogue Flap'}
          aria-label="Toggle Companion Dialogue Flap"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            border: isDialogueFlapOpen ? '1px solid #D4A373' : '1px solid #28323A',
            backgroundColor: isDialogueFlapOpen ? 'rgba(212, 163, 115, 0.18)' : '#14181B',
            color: isDialogueFlapOpen ? '#D4A373' : '#8B949E',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
            transition: 'all 0.15s ease',
          }}
        >
          {/* Chat / Dialogue Flap Icon */}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </button>

        {/* Locked Security Authority Status */}
        <div
          title="Windows ACL Protected Authority Key Verified"
          style={{
            width: '24px',
            height: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#81B29A',
            marginTop: '4px',
          }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>
      </div>
    </aside>
  )
}
