import React, { useEffect, useRef, useState } from 'react'
import { Activity, CheckCircle2, ChevronDown, X, XCircle, Ban } from 'lucide-react'
import { MeridianAvatar, type MeridianState } from '../brand/MeridianAvatar.js'
import type { FolioThemeTokens, MeridianModePref } from './telemetryCodexTokens.js'
import {
  cancelMeridianActivity,
  clearCompletedMeridianActivities,
  useMeridianActivities,
  type MeridianActivityItem,
} from './meridianActivityStore.js'

export interface MeridianActivityBarProps {
  readonly tokens: FolioThemeTokens
  readonly reducedMotion?: boolean
  readonly meridianMode?: MeridianModePref
  readonly isFocusMode?: boolean
}

function resolveMeridianBarState(
  running: readonly MeridianActivityItem[],
  latest: MeridianActivityItem | undefined
): MeridianState {
  if (running.length > 0) {
    const first = running[0]
    if (first.kind === 'AI request processing' || first.kind === 'Retrieval') return 'THINKING'
    if (first.kind === 'Focus-session progress' || first.kind === 'Document indexing') return 'STUDYING'
    return 'GUIDING'
  }
  if (latest?.status === 'Completed') return 'CELEBRATING'
  if (latest?.status === 'Failed') return 'UNCERTAIN'
  return 'IDLE'
}

export const MeridianActivityBar: React.FC<MeridianActivityBarProps> = ({
  tokens,
  reducedMotion = false,
  meridianMode = 'animated',
  isFocusMode = false,
}) => {
  const activities = useMeridianActivities()
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  const running = activities.filter((item) => item.status === 'running')
  const latest = activities[0]

  useEffect(() => {
    if (!isOpen) return
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen])

  // Respect Quiet / Hidden Meridian mode and Focus Mode
  if (meridianMode === 'hidden') {
    return null
  }
  if (isFocusMode && running.length === 0) {
    return null
  }

  const primary = running[0] ?? latest
  const avatarState = resolveMeridianBarState(running, latest)
  const summaryText =
    running.length > 1
      ? `${running[0].kind} (+${running.length - 1})`
      : running.length === 1
      ? `${running[0].kind}${running[0].progressPct !== null ? ` · ${running[0].progressPct}%` : ''}`
      : latest
      ? `${latest.kind}: ${latest.status}`
      : 'Meridian Ready'

  return (
    <div
      ref={containerRef}
      id="meridian-activity-bar"
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={`Meridian activity: ${summaryText}`}
        onClick={() => setIsOpen((prev) => !prev)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '4px 10px',
          borderRadius: '6px',
          backgroundColor: running.length > 0 ? tokens.accentTelemetryBg : tokens.bgElevated,
          border: `1px solid ${running.length > 0 ? tokens.accentTelemetry : tokens.borderMuted}`,
          color: running.length > 0 ? tokens.accentTelemetry : tokens.textSecondary,
          fontSize: '11.5px',
          fontWeight: 500,
          cursor: 'pointer',
          maxWidth: '240px',
        }}
      >
        <MeridianAvatar
          state={avatarState}
          variant="icon"
          size={15}
          tokens={tokens}
          reducedMotion={reducedMotion}
          staticMode={meridianMode === 'static'}
          showPennant={false}
        />
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {summaryText}
        </span>
        <ChevronDown size={12} aria-hidden="true" style={{ flexShrink: 0, opacity: 0.75 }} />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Meridian Background & Active Operations"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            right: 0,
            width: '320px',
            maxHeight: '340px',
            overflowY: 'auto',
            backgroundColor: tokens.bgSurface,
            border: `1px solid ${tokens.borderMuted}`,
            borderRadius: '8px',
            boxShadow: tokens.shadowFlap,
            padding: '10px 12px',
            zIndex: 60,
            color: tokens.textPrimary,
            fontFamily: tokens.fontSans,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600 }}>
              <Activity size={13} style={{ color: tokens.accentTelemetry }} />
              <span>Observable Operations</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {activities.some((a) => a.status !== 'running') && (
                <button
                  type="button"
                  onClick={() => clearCompletedMeridianActivities()}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: tokens.textMuted,
                    fontSize: '11px',
                    cursor: 'pointer',
                  }}
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                aria-label="Close activity popover"
                onClick={() => setIsOpen(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: tokens.textMuted,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  padding: '2px',
                }}
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {activities.length === 0 ? (
            <div style={{ fontSize: '11.5px', color: tokens.textMuted, padding: '8px 2px', lineHeight: 1.5 }}>
              No active operations. Indexing, local OCR, imports, tests, and AI requests appear here only while running.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {activities.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: '8px 9px',
                    borderRadius: '6px',
                    backgroundColor: tokens.bgMain,
                    border: `1px solid ${tokens.borderHairline}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ fontSize: '11.5px', fontWeight: 600, color: tokens.textPrimary }}>
                      {item.kind}
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '10.5px',
                        fontFamily: tokens.fontMono,
                        color:
                          item.status === 'Completed'
                            ? tokens.accentSuccess
                            : item.status === 'Failed'
                            ? tokens.accentDanger
                            : item.status === 'Cancelled'
                            ? tokens.textMuted
                            : tokens.accentTelemetry,
                      }}
                    >
                      {item.status === 'Completed' && <CheckCircle2 size={11} />}
                      {item.status === 'Failed' && <XCircle size={11} />}
                      {item.status === 'Cancelled' && <Ban size={11} />}
                      {item.status === 'running'
                        ? item.progressPct !== null
                          ? `${item.progressPct}%`
                          : 'Running'
                        : item.status}
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: tokens.textSecondary, wordBreak: 'break-word' }}>
                    {item.label}
                  </div>
                  {item.status === 'running' && item.progressPct !== null && (
                    <div
                      role="progressbar"
                      aria-valuenow={item.progressPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      style={{
                        height: '4px',
                        borderRadius: '999px',
                        backgroundColor: tokens.bgElevated,
                        overflow: 'hidden',
                        marginTop: '2px',
                      }}
                    >
                      <div
                        style={{
                          width: `${item.progressPct}%`,
                          height: '100%',
                          backgroundColor: tokens.accentTelemetry,
                        }}
                      />
                    </div>
                  )}
                  {item.status === 'running' && item.cancellable && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2px' }}>
                      <button
                        type="button"
                        onClick={() => cancelMeridianActivity(item.id)}
                        style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          border: `1px solid ${tokens.borderMuted}`,
                          backgroundColor: 'transparent',
                          color: tokens.accentDanger,
                          fontSize: '10.5px',
                          cursor: 'pointer',
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
