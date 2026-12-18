import React, { useEffect, useState, useCallback } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import type { SurfaceMode } from '../studio/InstrumentSpine.js'
import { getDesktopBridge } from '../../bridge.js'
import type { CompassDisposition, DailyCompassSummary } from '@portolan/domain'
import { Compass, ArrowRight, Clock, X, ArrowUp, CheckCircle2, User, AlertTriangle, Check, RotateCcw, BookOpen } from 'lucide-react'
import { MeridianAvatar } from '../brand/MeridianAvatar.js'

export interface DailyCompassViewProps {
  readonly tokens: FolioThemeTokens
  readonly onNavigateSurface: (surface: SurfaceMode) => void
  readonly onOpenPassportModal: () => void
}

export const DailyCompassView: React.FC<DailyCompassViewProps> = ({
  tokens,
  onNavigateSurface,
  onOpenPassportModal,
}) => {
  const [summary, setSummary] = useState<DailyCompassSummary | null>(null)
  const [domainLabel, setDomainLabel] = useState<string | null>(null)
  const [availableMinutesInput, setAvailableMinutesInput] = useState<string>('')
  const [appliedMinutes, setAppliedMinutes] = useState<number | undefined>(undefined)
  const [loading, setLoading] = useState(true)

  const loadCompass = useCallback(async (overrideMinutes?: number) => {
    const bridge = getDesktopBridge()
    if (!bridge) {
      setLoading(false)
      return
    }
    try {
      if (bridge.getDailyCompass) {
        const mins = overrideMinutes !== undefined ? overrideMinutes : appliedMinutes
        setSummary(
          await bridge.getDailyCompass(
            mins !== undefined && Number.isFinite(mins) && mins >= 0
              ? { availableMinutesToday: mins }
              : undefined
          )
        )
      }
      if (bridge.getPersonalCompass) {
        const p = await bridge.getPersonalCompass()
        setDomainLabel(p.engineeringDomain || p.branch || null)
      }
    } finally {
      setLoading(false)
    }
  }, [appliedMinutes])

  const handleApplyMinutes = () => {
    const trimmed = availableMinutesInput.trim()
    if (!trimmed) {
      setAppliedMinutes(undefined)
      void loadCompass(undefined)
      return
    }
    const parsed = Number(trimmed)
    if (Number.isFinite(parsed) && parsed >= 0) {
      setAppliedMinutes(parsed)
      void loadCompass(parsed)
    }
  }

  useEffect(() => {
    void loadCompass()
  }, [loadCompass])

  const handleDisposition = async (itemId: string, disposition: CompassDisposition) => {
    const bridge = getDesktopBridge()
    if (!bridge?.setDailyCompassDisposition) return
    await bridge.setDailyCompassDisposition(itemId, disposition)
    await loadCompass()
  }

  return (
    <div
      id="daily-compass-view"
      style={{
        height: '100%',
        overflowY: 'auto',
        padding: '28px 36px',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
        fontFamily: tokens.fontSans,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ maxWidth: '900px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {/* Approved Hero Banner ("Your course today") */}
        <div
          style={{
            padding: '22px 24px',
            borderRadius: '12px',
            border: `1px solid ${tokens.borderMuted}`,
            backgroundColor: tokens.bgSurface,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '18px',
            flexWrap: 'wrap',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '260px', flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: tokens.accentBrass, letterSpacing: '0.02em' }}>
                Daily Compass
              </span>
              {domainLabel && (
                <span
                  style={{
                    fontSize: '11px',
                    fontFamily: tokens.fontMono,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    border: `1px solid ${tokens.borderMuted}`,
                    color: tokens.textSecondary,
                  }}
                >
                  {domainLabel}
                </span>
              )}
            </div>
            <h1 style={{ margin: 0, fontFamily: tokens.fontFolio, fontSize: '28px', fontWeight: 600, lineHeight: 1.15 }}>
              Your course today
            </h1>
            <p style={{ margin: 0, fontSize: '13px', color: tokens.textSecondary }}>
              A focused plan for steady progress, from study to next step.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                id="compass-primary-cta"
                onClick={() => {
                  const top = summary?.recommendations.find((r) => r.disposition !== 'COMPLETED' && r.disposition !== 'DISMISSED')
                  onNavigateSurface(top ? top.targetSurface : 'COURSES')
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: tokens.accentBrass,
                  color: tokens.textOnAccent,
                  fontSize: '13.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <BookOpen size={16} />
                <span>Start study session</span>
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                onClick={onOpenPassportModal}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '9px 14px',
                  borderRadius: '8px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgMain,
                  color: tokens.textPrimary,
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <User size={14} /> Engineering Passport
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <MeridianAvatar state="GUIDING" variant="avatar" size={64} tokens={tokens} />
          </div>
        </div>

        {/* Genuine Progress Summary (Zero streaks, zero fabricated scores) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '12px',
          }}
        >
          <div style={{ padding: '14px', borderRadius: '8px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgSurface }}>
            <div style={{ fontSize: '11px', color: tokens.textMuted, marginBottom: '4px' }}>Tracked Skills</div>
            <div style={{ fontSize: '22px', fontWeight: 700 }}>
              {summary?.genuineProgress.totalTrackedSkills ?? 0}
            </div>
          </div>
          <div style={{ padding: '14px', borderRadius: '8px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgSurface }}>
            <div style={{ fontSize: '11px', color: tokens.textMuted, marginBottom: '4px' }}>Independent Demonstrations</div>
            <div style={{ fontSize: '22px', fontWeight: 700, color: '#56B6C2' }}>
              {summary?.genuineProgress.independentOrHigherCount ?? 0}
            </div>
          </div>
          <div style={{ padding: '14px', borderRadius: '8px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgSurface }}>
            <div style={{ fontSize: '11px', color: tokens.textMuted, marginBottom: '4px' }}>Delayed Retained (&ge;7d)</div>
            <div style={{ fontSize: '22px', fontWeight: 700, color: '#81B29A' }}>
              {summary?.genuineProgress.retainedCount ?? 0}
            </div>
          </div>
          <div style={{ padding: '14px', borderRadius: '8px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgSurface }}>
            <div style={{ fontSize: '11px', color: tokens.textMuted, marginBottom: '4px' }}>Allocated Time</div>
            <div style={{ fontSize: '22px', fontWeight: 700, color: '#D4A373' }}>
              {summary?.timeBudget.allocatedMinutes ?? 0}m
              {summary?.timeBudget.availableMinutesToday !== null && summary?.timeBudget.availableMinutesToday !== undefined
                ? ` / ${summary.timeBudget.availableMinutesToday}m`
                : ''}
            </div>
            <div style={{ marginTop: '6px', display: 'flex', gap: '6px', alignItems: 'center' }}>
              <input
                type="number"
                min={0}
                placeholder="Budget (min)"
                value={availableMinutesInput}
                onChange={(e) => setAvailableMinutesInput(e.target.value)}
                aria-label="Available minutes today"
                style={{
                  width: '96px',
                  padding: '3px 6px',
                  borderRadius: '4px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgMain,
                  color: tokens.textPrimary,
                  fontSize: '11px',
                }}
              />
              <button
                type="button"
                onClick={handleApplyMinutes}
                style={{
                  padding: '3px 8px',
                  borderRadius: '4px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgMain,
                  color: tokens.textSecondary,
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                Apply
              </button>
            </div>
          </div>
        </div>

        {/* Time Conflicts Notice */}
        {summary && summary.timeConflicts.length > 0 && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '8px',
              border: '1px solid rgba(224, 108, 117, 0.45)',
              backgroundColor: 'rgba(224, 108, 117, 0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#E06C75' }}>
              <AlertTriangle size={14} /> Time Budget &amp; Schedule Conflicts
            </div>
            {summary.timeConflicts.map((c, idx) => (
              <div key={`${c.kind}_${idx}`} style={{ fontSize: '12px', color: tokens.textSecondary }}>
                {c.message}
              </div>
            ))}
          </div>
        )}

        {/* Recommendations */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <h2 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: tokens.textSecondary }}>
            Recommended Focus
          </h2>

          {loading ? (
            <div style={{ fontSize: '13px', color: tokens.textMuted }}>Loading Daily Compass...</div>
          ) : !summary || summary.recommendations.length === 0 ? (
            <div
              id="daily-compass-empty"
              style={{
                padding: '24px',
                borderRadius: '8px',
                border: `1px solid ${tokens.borderHairline}`,
                backgroundColor: tokens.bgSurface,
                fontSize: '13px',
                color: tokens.textSecondary,
              }}
            >
              <div style={{ fontWeight: 600, color: tokens.textPrimary, marginBottom: '6px' }}>
                Your Daily Compass is clear
              </div>
              <div>
                Add a course PDF in Courses, create flashcards in Ada Study Folio, or set learning goals in
                your Engineering Passport to generate grounded daily priorities.
              </div>
            </div>
          ) : (
            summary.recommendations.map((rec) => (
              <div
                key={rec.id}
                style={{
                  padding: '14px 16px',
                  borderRadius: '8px',
                  border: `1px solid ${rec.disposition === 'PRIORITIZED' ? '#D4A373' : tokens.borderHairline}`,
                  backgroundColor: tokens.bgSurface,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '14px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                    <CheckCircle2 size={14} color="#D4A373" />
                    <span style={{ fontWeight: 600, fontSize: '13.5px', color: tokens.textPrimary }}>
                      {rec.title}
                    </span>
                    <span style={{ fontSize: '10.5px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                      ~{rec.estimatedMinutes}m
                    </span>
                    {rec.fitsInBudget === false && (
                      <span style={{ fontSize: '10px', fontFamily: tokens.fontMono, color: '#E06C75' }}>
                        DEFERRED (OVER BUDGET)
                      </span>
                    )}
                    {rec.disposition !== 'PENDING' && (
                      <span style={{ fontSize: '10px', fontFamily: tokens.fontMono, color: tokens.accentBrass }}>
                        {rec.disposition}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '12px', color: tokens.textMuted }}>{rec.rationale}</div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {rec.disposition !== 'ACCEPTED' && rec.disposition !== 'COMPLETED' && (
                    <button
                      type="button"
                      title="Accept"
                      aria-label={`Accept ${rec.title}`}
                      onClick={() => void handleDisposition(rec.id, 'ACCEPTED')}
                      style={{
                        padding: '5px 8px',
                        borderRadius: '5px',
                        border: `1px solid ${tokens.borderMuted}`,
                        backgroundColor: tokens.bgMain,
                        color: '#56B6C2',
                        fontSize: '11px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                      }}
                    >
                      <Check size={12} /> Accept
                    </button>
                  )}
                  {rec.disposition !== 'COMPLETED' && (
                    <button
                      type="button"
                      title="Complete"
                      aria-label={`Complete ${rec.title}`}
                      onClick={() => void handleDisposition(rec.id, 'COMPLETED')}
                      style={{
                        padding: '5px 8px',
                        borderRadius: '5px',
                        border: `1px solid ${tokens.borderMuted}`,
                        backgroundColor: tokens.bgMain,
                        color: '#81B29A',
                        fontSize: '11px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                      }}
                    >
                      <CheckCircle2 size={12} /> Complete
                    </button>
                  )}
                  {rec.disposition !== 'PENDING' && (
                    <button
                      type="button"
                      title="Reopen"
                      aria-label={`Reopen ${rec.title}`}
                      onClick={() => void handleDisposition(rec.id, 'PENDING')}
                      style={{
                        padding: '5px 8px',
                        borderRadius: '5px',
                        border: `1px solid ${tokens.borderMuted}`,
                        backgroundColor: tokens.bgMain,
                        color: tokens.textSecondary,
                        fontSize: '11px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                      }}
                    >
                      <RotateCcw size={12} /> Reopen
                    </button>
                  )}
                  <button
                    type="button"
                    title="Prioritize"
                    aria-label={`Prioritize ${rec.title}`}
                    onClick={() => void handleDisposition(rec.id, 'PRIORITIZED')}
                    style={{
                      padding: '5px 8px',
                      borderRadius: '5px',
                      border: `1px solid ${tokens.borderMuted}`,
                      backgroundColor: tokens.bgMain,
                      color: tokens.textSecondary,
                      fontSize: '11px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                    }}
                  >
                    <ArrowUp size={12} /> Prioritize
                  </button>
                  <button
                    type="button"
                    title="Postpone"
                    aria-label={`Postpone ${rec.title}`}
                    onClick={() => void handleDisposition(rec.id, 'POSTPONED')}
                    style={{
                      padding: '5px 8px',
                      borderRadius: '5px',
                      border: `1px solid ${tokens.borderMuted}`,
                      backgroundColor: tokens.bgMain,
                      color: tokens.textSecondary,
                      fontSize: '11px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                    }}
                  >
                    <Clock size={12} /> Postpone
                  </button>
                  <button
                    type="button"
                    title="Dismiss"
                    aria-label={`Dismiss ${rec.title}`}
                    onClick={() => void handleDisposition(rec.id, 'DISMISSED')}
                    style={{
                      padding: '5px 8px',
                      borderRadius: '5px',
                      border: `1px solid ${tokens.borderMuted}`,
                      backgroundColor: tokens.bgMain,
                      color: tokens.textMuted,
                      fontSize: '11px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                  >
                    <X size={12} />
                  </button>
                  {rec.targetSurface !== 'COMPASS' && (
                    <button
                      type="button"
                      onClick={() => onNavigateSurface(rec.targetSurface)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '5px',
                        border: 'none',
                        backgroundColor: tokens.accentBrass,
                        color: '#101214',
                        fontWeight: 600,
                        fontSize: '11.5px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      Open <ArrowRight size={12} />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
