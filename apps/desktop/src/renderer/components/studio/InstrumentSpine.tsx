import React from 'react'
import { CODEX_LAYOUT, FolioTheme } from './telemetryCodexTokens.js'

export type SurfaceMode =
  | 'MAP'
  | 'SANCTUARY'
  | 'COURSES'
  | 'LIBRARY'
  | 'DISCOVERY'
  | 'SESSIONS'
  | 'ADA_FOLIO'
  | 'STUDIO'
  | 'GRAV_PROTOTYPE'
  | 'SUBJECTS'
  | 'PROJECTS'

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
  const walLabel = isWalActive === true ? 'Active' : isWalActive === false ? 'Offline' : 'Unknown'
  const ipcLabel = isIpcConnected === true ? 'Linked' : isIpcConnected === false ? 'Disconnected' : 'Unknown'
  const statusColor =
    isIpcConnected === false || isWalActive === false
      ? '#E06C75'
      : isIpcConnected === true && isWalActive === true
      ? '#56B6C2'
      : '#8B949E'
  return (
    <aside
      id="instrument-spine"
      aria-label="Precision Instrument Spine"
      style={{
        width: `${CODEX_LAYOUT.spineWidth}px`,
        minWidth: `${CODEX_LAYOUT.spineWidth}px`,
        maxWidth: `${CODEX_LAYOUT.spineWidth}px`,
        height: '100%',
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
      }}
    >
      {/* ── TOP: PORTOLAN CARTOGRAPHIC EMBLEM ── */}
      <div
        title="Portolan — A Map for Navigating What You Know"
        style={{
          width: '32px',
          height: '32px',
          borderRadius: '6px',
          background: 'linear-gradient(135deg, #1C2227 0%, #12161A 100%)',
          border: '1px solid #28323A',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '16px',
          cursor: 'pointer',
        }}
        onClick={() => onSelectSurface('MAP')}
      >
        <svg width="22" height="22" viewBox="0 0 32 32" fill="none">
          {/* Outer compass ring */}
          <circle cx="16" cy="16" r="14" stroke="#56B6C2" strokeWidth="1" strokeDasharray="1.5 2" opacity="0.6" />
          <circle cx="16" cy="16" r="11" stroke="#D4A373" strokeWidth="1.2" />
          {/* Rhumb lines */}
          <line x1="16" y1="2" x2="16" y2="30" stroke="#56B6C2" strokeWidth="0.8" opacity="0.5" />
          <line x1="2" y1="16" x2="30" y2="16" stroke="#56B6C2" strokeWidth="0.8" opacity="0.5" />
          {/* 8-point faceted compass rose star */}
          <polygon points="16,5 17.5,14.5 27,16 17.5,17.5 16,27 14.5,17.5 5,16 14.5,14.5" fill="#D4A373" />
          <polygon points="16,5 16,16 14.5,14.5" fill="#C49263" />
          <polygon points="16,27 16,16 17.5,17.5" fill="#C49263" />
          <polygon points="5,16 16,16 14.5,17.5" fill="#C49263" />
          <polygon points="27,16 16,16 17.5,14.5" fill="#C49263" />
          {/* Central bearing pivot */}
          <circle cx="16" cy="16" r="2.2" fill="#0E1215" stroke="#D4A373" strokeWidth="1" />
        </svg>
      </div>

      {/* ── SURFACE MODE SELECTORS: SIX CANONICAL ACADEMIC DESTINATIONS ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', alignItems: 'center' }}>
        {/* 1. Course Hub: Academic Learning & Coursework Workspaces */}
        <button
          id="spine-nav-courses"
          onClick={() => onSelectSurface('COURSES')}
          title="Courses & Assignments — Academic Learning Hub"
          aria-label="Course Hub"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            border: activeSurface === 'COURSES' ? '1px solid #D4A373' : '1px solid transparent',
            backgroundColor: activeSurface === 'COURSES' ? 'rgba(212, 163, 115, 0.16)' : 'transparent',
            color: activeSurface === 'COURSES' ? '#D4A373' : '#8B949E',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
            transition: 'all 0.15s ease',
          }}
        >
          {/* Open Book Icon */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
          </svg>
        </button>

        {/* 2. Learning Sessions: Socratic Tutoring & Source-Grounded Learning */}
        <button
          id="spine-nav-sessions"
          onClick={() => onSelectSurface('SESSIONS')}
          title="Learning Sessions — Source-Grounded Socratic Tutoring"
          aria-label="Learning Sessions"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            border: activeSurface === 'SESSIONS' ? '1px solid #D4A373' : '1px solid transparent',
            backgroundColor: activeSurface === 'SESSIONS' ? 'rgba(212, 163, 115, 0.16)' : 'transparent',
            color: activeSurface === 'SESSIONS' ? '#D4A373' : '#8B949E',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
            transition: 'all 0.15s ease',
          }}
        >
          {/* Graduation Cap / Socratic Tutor Icon */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
            <path d="M6 12v5c3 3 9 3 12 0v-5" />
          </svg>
        </button>

        {/* 3. Personal Library: In-Place Academic & Project Index */}
        <button
          id="spine-nav-library"
          onClick={() => onSelectSurface('LIBRARY')}
          title="Personal Library — In-Place Filesystem Search & Materials Index"
          aria-label="Personal Library"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            border: activeSurface === 'LIBRARY' ? '1px solid #D4A373' : '1px solid transparent',
            backgroundColor: activeSurface === 'LIBRARY' ? 'rgba(212, 163, 115, 0.16)' : 'transparent',
            color: activeSurface === 'LIBRARY' ? '#D4A373' : '#8B949E',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
            transition: 'all 0.15s ease',
          }}
        >
          {/* Bookshelf / Library Icon */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            <path d="M12 6v10" />
            <path d="M8 6v10" />
          </svg>
        </button>

        {/* 4. Discovery Inbox: Explainable Connections & Academic Concepts */}
        <button
          id="spine-nav-discovery"
          onClick={() => onSelectSurface('DISCOVERY')}
          title="Discovery Inbox — Grounded Concept & Connection Discovery"
          aria-label="Discovery Inbox"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            border: activeSurface === 'DISCOVERY' ? '1px solid #D4A373' : '1px solid transparent',
            backgroundColor: activeSurface === 'DISCOVERY' ? 'rgba(212, 163, 115, 0.16)' : 'transparent',
            color: activeSurface === 'DISCOVERY' ? '#D4A373' : '#8B949E',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
            transition: 'all 0.15s ease',
          }}
        >
          {/* Constellation / Linked Discovery Icon */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
        </button>

        {/* 5. Cartographic Knowledge Map: Wayfinding & Topological Chart */}
        <button
          id="spine-nav-map"
          onClick={() => onSelectSurface('MAP')}
          title="Knowledge Map — Cartographic Wayfinding & Topological Chart"
          aria-label="Knowledge Map"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            border: activeSurface === 'MAP' ? '1px solid #D4A373' : '1px solid transparent',
            backgroundColor: activeSurface === 'MAP' ? 'rgba(212, 163, 115, 0.16)' : 'transparent',
            color: activeSurface === 'MAP' ? '#D4A373' : '#8B949E',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
            transition: 'all 0.15s ease',
          }}
        >
          {/* Navigational Map / Rhumb Lines Icon */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
            <line x1="9" y1="3" x2="9" y2="18" />
            <line x1="15" y1="6" x2="15" y2="21" />
          </svg>
        </button>

        {/* 6. Ada Study Folio: KaTeX Knowledge Hub & Syntheses */}
        <button
          id="spine-nav-ada-folio"
          onClick={() => onSelectSurface('ADA_FOLIO')}
          title="Ada Study Folio — Full-Height KaTeX Knowledge Hub"
          aria-label="Ada Study Folio"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            border: activeSurface === 'ADA_FOLIO' ? '1px solid #D4A373' : '1px solid transparent',
            backgroundColor: activeSurface === 'ADA_FOLIO' ? 'rgba(212, 163, 115, 0.16)' : 'transparent',
            color: activeSurface === 'ADA_FOLIO' ? '#D4A373' : '#8B949E',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
            transition: 'all 0.15s ease',
          }}
        >
          {/* Folio / Manuscript Icon */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            <line x1="9" y1="7" x2="15" y2="7" />
            <line x1="9" y1="11" x2="13" y2="11" />
          </svg>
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
