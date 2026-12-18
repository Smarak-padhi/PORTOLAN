import React, { useEffect, useState, useCallback, useMemo } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import type { SurfaceMode } from '../studio/InstrumentSpine.js'
import { getDesktopBridge } from '../../bridge.js'
import type { CompassDisposition, DailyCompassSummary } from '@portolan/domain'
import {
  ArrowDown,
  ArrowRight,
  Clock,
  X,
  ArrowUp,
  CheckCircle2,
  User,
  AlertTriangle,
  Check,
  RotateCcw,
  BookOpen,
  GripVertical,
} from 'lucide-react'
import { MeridianAvatar } from '../brand/MeridianAvatar.js'
import {
  PortolanCheckbox,
  SelectiveShinyButton,
  PortolanToast,
  type PortolanToastItem,
} from '../ui/index.js'

export interface DailyCompassViewProps {
  readonly tokens: FolioThemeTokens
  readonly profileId?: string | null
  readonly onNavigateSurface: (surface: SurfaceMode) => void
  readonly onOpenPassportModal: () => void
}

function getOrderStorageKey(profileId?: string | null): string {
  return `portolan_compass_order_${profileId || 'default'}`
}

function getDurationStorageKey(profileId?: string | null): string {
  return `portolan_compass_duration_${profileId || 'default'}`
}

function loadStoredOrder(profileId?: string | null): string[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(getOrderStorageKey(profileId))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveStoredOrder(order: string[], profileId?: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(getOrderStorageKey(profileId), JSON.stringify(order))
  } catch {}
}

function loadDurationOverrides(profileId?: string | null): Record<string, number> {
  try {
    if (typeof localStorage === 'undefined') return {}
    const raw = localStorage.getItem(getDurationStorageKey(profileId))
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveDurationOverrides(map: Record<string, number>, profileId?: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(getDurationStorageKey(profileId), JSON.stringify(map))
  } catch {}
}

export const DailyCompassView: React.FC<DailyCompassViewProps> = ({
  tokens,
  profileId,
  onNavigateSurface,
  onOpenPassportModal,
}) => {
  const [summary, setSummary] = useState<DailyCompassSummary | null>(null)
  const [domainLabel, setDomainLabel] = useState<string | null>(null)
  const [availableMinutesInput, setAvailableMinutesInput] = useState<string>('')
  const [appliedMinutes, setAppliedMinutes] = useState<number | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [manualOrder, setManualOrder] = useState<string[]>(() => loadStoredOrder(profileId))
  const [durationOverrides, setDurationOverrides] = useState<Record<string, number>>(() =>
    loadDurationOverrides(profileId)
  )
  const [editingDurationId, setEditingDurationId] = useState<string | null>(null)
  const [editingDurationVal, setEditingDurationVal] = useState<string>('')
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [toast, setToast] = useState<PortolanToastItem | null>(null)

  useEffect(() => {
    setManualOrder(loadStoredOrder(profileId))
    setDurationOverrides(loadDurationOverrides(profileId))
  }, [profileId])

  const loadCompass = useCallback(
    async (overrideMinutes?: number) => {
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
    },
    [appliedMinutes]
  )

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

  const handleDisposition = async (
    itemId: string,
    disposition: CompassDisposition,
    itemTitle?: string,
    previousDisposition?: CompassDisposition
  ) => {
    const bridge = getDesktopBridge()
    if (!bridge?.setDailyCompassDisposition) return
    await bridge.setDailyCompassDisposition(itemId, disposition)
    await loadCompass()

    if (disposition === 'COMPLETED' && itemTitle) {
      setToast({
        id: `complete_${itemId}_${Date.now()}`,
        message: `Completed "${itemTitle}"`,
        tone: 'success',
        actionLabel: 'Undo',
        onAction: () => {
          void handleDisposition(itemId, previousDisposition ?? 'PENDING')
        },
      })
    } else if (disposition === 'POSTPONED' && itemTitle) {
      setToast({
        id: `postpone_${itemId}_${Date.now()}`,
        message: `Postponed "${itemTitle}"`,
        tone: 'info',
        actionLabel: 'Undo',
        onAction: () => {
          void handleDisposition(itemId, previousDisposition ?? 'PENDING')
        },
      })
    }
  }

  const orderedRecommendations = useMemo(() => {
    const recs = summary?.recommendations ?? []
    if (recs.length <= 1 || manualOrder.length === 0) return recs
    const rank = new Map<string, number>()
    manualOrder.forEach((id, idx) => rank.set(id, idx))
    return [...recs].sort((a, b) => {
      const ra = rank.get(a.id)
      const rb = rank.get(b.id)
      if (ra !== undefined && rb !== undefined) return ra - rb
      if (ra !== undefined) return -1
      if (rb !== undefined) return 1
      return 0
    })
  }, [summary?.recommendations, manualOrder])

  const commitOrder = (nextIds: string[]) => {
    setManualOrder(nextIds)
    saveStoredOrder(nextIds, profileId)
  }

  const moveRecommendation = (id: string, delta: -1 | 1) => {
    const currentIds = orderedRecommendations.map((r) => r.id)
    const idx = currentIds.indexOf(id)
    if (idx < 0) return
    const targetIdx = idx + delta
    if (targetIdx < 0 || targetIdx >= currentIds.length) return
    const next = [...currentIds]
    const [moved] = next.splice(idx, 1)
    next.splice(targetIdx, 0, moved)
    commitOrder(next)
  }

  const dropRecommendationOn = (targetId: string) => {
    if (!draggedId || draggedId === targetId) return
    const currentIds = orderedRecommendations.map((r) => r.id)
    const fromIdx = currentIds.indexOf(draggedId)
    const toIdx = currentIds.indexOf(targetId)
    if (fromIdx < 0 || toIdx < 0) return
    const next = [...currentIds]
    const [moved] = next.splice(fromIdx, 1)
    next.splice(toIdx, 0, moved)
    commitOrder(next)
    setDraggedId(null)
  }

  const saveItemDuration = (id: string) => {
    const parsed = Number(editingDurationVal.trim())
    if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 480) {
      const next = { ...durationOverrides, [id]: Math.round(parsed) }
      setDurationOverrides(next)
      saveDurationOverrides(next, profileId)
    }
    setEditingDurationId(null)
  }

  const hasNonZeroProgress = Boolean(
    summary &&
      (summary.genuineProgress.totalTrackedSkills > 0 ||
        summary.genuineProgress.independentOrHigherCount > 0 ||
        summary.genuineProgress.retainedCount > 0 ||
        summary.timeBudget.allocatedMinutes > 0)
  )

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
        {/* Hero Banner ("Your course today") */}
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
              Grounded daily priorities from your courses, deadlines, and FSRS retention schedule.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '6px', flexWrap: 'wrap' }}>
              <SelectiveShinyButton
                id="compass-primary-cta"
                onClick={() => {
                  const top = orderedRecommendations.find(
                    (r) => r.disposition !== 'COMPLETED' && r.disposition !== 'DISMISSED'
                  )
                  onNavigateSurface(top ? top.targetSurface : 'COURSES')
                }}
                style={{
                  padding: '10px 18px',
                  borderRadius: '8px',
                  fontSize: '13.5px',
                  fontWeight: 700,
                }}
              >
                <BookOpen size={16} />
                <span>Start study session</span>
                <ArrowRight size={15} />
              </SelectiveShinyButton>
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

        {/* Genuine Progress Summary (only show KPI grid when populated; otherwise compact time-budget bar) */}
        {hasNonZeroProgress ? (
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
              <div style={{ fontSize: '22px', fontWeight: 700, color: tokens.accentTelemetry }}>
                {summary?.genuineProgress.independentOrHigherCount ?? 0}
              </div>
            </div>
            <div style={{ padding: '14px', borderRadius: '8px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgSurface }}>
              <div style={{ fontSize: '11px', color: tokens.textMuted, marginBottom: '4px' }}>Delayed Retained (&ge;7d)</div>
              <div style={{ fontSize: '22px', fontWeight: 700, color: tokens.accentSuccess }}>
                {summary?.genuineProgress.retainedCount ?? 0}
              </div>
            </div>
            <div style={{ padding: '14px', borderRadius: '8px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgSurface }}>
              <div style={{ fontSize: '11px', color: tokens.textMuted, marginBottom: '4px' }}>Allocated Time</div>
              <div style={{ fontSize: '22px', fontWeight: 700, color: tokens.accentBrass }}>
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
        ) : (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              border: `1px solid ${tokens.borderHairline}`,
              backgroundColor: tokens.bgSurface,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '12px', color: tokens.textSecondary }}>
              Daily time budget
              {summary?.timeBudget.availableMinutesToday !== null && summary?.timeBudget.availableMinutesToday !== undefined
                ? ` (${summary.timeBudget.availableMinutesToday}m)`
                : ''}
            </span>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <input
                type="number"
                min={0}
                placeholder="Budget (min)"
                value={availableMinutesInput}
                onChange={(e) => setAvailableMinutesInput(e.target.value)}
                aria-label="Available minutes today"
                style={{
                  width: '100px',
                  padding: '4px 8px',
                  borderRadius: '4px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgMain,
                  color: tokens.textPrimary,
                  fontSize: '11.5px',
                }}
              />
              <button
                type="button"
                onClick={handleApplyMinutes}
                style={{
                  padding: '4px 10px',
                  borderRadius: '4px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgMain,
                  color: tokens.textSecondary,
                  fontSize: '11.5px',
                  cursor: 'pointer',
                }}
              >
                Apply
              </button>
            </div>
          </div>
        )}

        {/* Time Conflicts Notice */}
        {summary && summary.timeConflicts.length > 0 && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '8px',
              border: `1px solid ${tokens.accentDanger}`,
              backgroundColor: tokens.bgSurface,
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: tokens.accentDanger }}>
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
          ) : !summary || orderedRecommendations.length === 0 ? (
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
                Add a course PDF in Courses, create flashcards in Study Folio, or set learning goals in
                your Engineering Passport to generate grounded daily priorities.
              </div>
            </div>
          ) : (
            orderedRecommendations.map((rec, idx) => {
              const isCompleted = rec.disposition === 'COMPLETED'
              const effectiveMinutes = durationOverrides[rec.id] ?? rec.estimatedMinutes

              return (
                <div
                  key={rec.id}
                  draggable
                  onDragStart={() => setDraggedId(rec.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => dropRecommendationOn(rec.id)}
                  onDragEnd={() => setDraggedId(null)}
                  style={{
                    padding: '14px 16px',
                    borderRadius: '8px',
                    border: `1px solid ${rec.disposition === 'PRIORITIZED' ? tokens.accentBrass : tokens.borderHairline}`,
                    backgroundColor: tokens.bgSurface,
                    opacity: isCompleted ? 0.72 : 1,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: 1, minWidth: '240px', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                    <span
                      aria-hidden="true"
                      title="Drag to reorder"
                      style={{
                        color: tokens.textMuted,
                        cursor: 'grab',
                        paddingTop: '2px',
                        flexShrink: 0,
                      }}
                    >
                      <GripVertical size={15} />
                    </span>

                    <div style={{ paddingTop: '2px', flexShrink: 0 }}>
                      <PortolanCheckbox
                        checked={isCompleted}
                        ariaLabel={`Mark ${rec.title} as completed`}
                        onChange={(checked) =>
                          void handleDisposition(
                            rec.id,
                            checked ? 'COMPLETED' : 'PENDING',
                            rec.title,
                            rec.disposition
                          )
                        }
                      />
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontWeight: 600,
                            fontSize: '13.5px',
                            color: tokens.textPrimary,
                            textDecoration: isCompleted ? 'line-through' : 'none',
                          }}
                        >
                          {rec.title}
                        </span>

                        {editingDurationId === rec.id ? (
                          <input
                            type="number"
                            min={5}
                            max={480}
                            autoFocus
                            aria-label={`Edit duration for ${rec.title}`}
                            value={editingDurationVal}
                            onChange={(e) => setEditingDurationVal(e.target.value)}
                            onBlur={() => saveItemDuration(rec.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveItemDuration(rec.id)
                              if (e.key === 'Escape') setEditingDurationId(null)
                            }}
                            style={{
                              width: '60px',
                              padding: '1px 5px',
                              borderRadius: '4px',
                              border: `1px solid ${tokens.borderFocus}`,
                              backgroundColor: tokens.bgMain,
                              color: tokens.textPrimary,
                              fontSize: '10.5px',
                              fontFamily: tokens.fontMono,
                            }}
                          />
                        ) : (
                          <button
                            type="button"
                            title="Click to adjust estimated duration"
                            onClick={() => {
                              setEditingDurationId(rec.id)
                              setEditingDurationVal(String(effectiveMinutes))
                            }}
                            style={{
                              fontSize: '10.5px',
                              fontFamily: tokens.fontMono,
                              color: tokens.textMuted,
                              background: 'transparent',
                              border: `1px dashed ${tokens.borderHairline}`,
                              borderRadius: '4px',
                              padding: '1px 5px',
                              cursor: 'pointer',
                            }}
                          >
                            ~{effectiveMinutes}m
                          </button>
                        )}

                        {rec.fitsInBudget === false && (
                          <span style={{ fontSize: '10px', fontFamily: tokens.fontMono, color: tokens.accentDanger }}>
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
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                    {orderedRecommendations.length > 1 && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          title="Move up"
                          aria-label={`Move ${rec.title} up`}
                          onClick={() => moveRecommendation(rec.id, -1)}
                          style={{
                            padding: '5px 6px',
                            borderRadius: '5px',
                            border: `1px solid ${tokens.borderMuted}`,
                            backgroundColor: tokens.bgMain,
                            color: idx === 0 ? tokens.textMuted : tokens.textSecondary,
                            opacity: idx === 0 ? 0.45 : 1,
                            cursor: idx === 0 ? 'not-allowed' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === orderedRecommendations.length - 1}
                          title="Move down"
                          aria-label={`Move ${rec.title} down`}
                          onClick={() => moveRecommendation(rec.id, 1)}
                          style={{
                            padding: '5px 6px',
                            borderRadius: '5px',
                            border: `1px solid ${tokens.borderMuted}`,
                            backgroundColor: tokens.bgMain,
                            color: idx === orderedRecommendations.length - 1 ? tokens.textMuted : tokens.textSecondary,
                            opacity: idx === orderedRecommendations.length - 1 ? 0.45 : 1,
                            cursor: idx === orderedRecommendations.length - 1 ? 'not-allowed' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          <ArrowDown size={12} />
                        </button>
                      </>
                    )}

                    {rec.disposition !== 'ACCEPTED' && rec.disposition !== 'COMPLETED' && (
                      <button
                        type="button"
                        title="Accept"
                        aria-label={`Accept ${rec.title}`}
                        onClick={() => void handleDisposition(rec.id, 'ACCEPTED', rec.title, rec.disposition)}
                        style={{
                          padding: '5px 8px',
                          borderRadius: '5px',
                          border: `1px solid ${tokens.borderMuted}`,
                          backgroundColor: tokens.bgMain,
                          color: tokens.accentTelemetry,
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
                        onClick={() => void handleDisposition(rec.id, 'COMPLETED', rec.title, rec.disposition)}
                        style={{
                          padding: '5px 8px',
                          borderRadius: '5px',
                          border: `1px solid ${tokens.borderMuted}`,
                          backgroundColor: tokens.bgMain,
                          color: tokens.accentSuccess,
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
                      onClick={() => void handleDisposition(rec.id, 'POSTPONED', rec.title, rec.disposition)}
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
                          color: tokens.textOnAccent,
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
              )
            })
          )}
        </div>
      </div>

      <PortolanToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}
