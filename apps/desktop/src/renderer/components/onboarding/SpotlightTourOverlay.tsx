import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { MeridianAvatar } from '../brand/MeridianAvatar.js'

export interface SpotlightTourStep {
  readonly id: string
  readonly selector: string
  readonly title: string
  readonly description: string
  readonly placement: 'right' | 'bottom' | 'left' | 'top'
}

export const SPOTLIGHT_TOUR_STEPS: readonly SpotlightTourStep[] = [
  {
    id: 'spine',
    selector: '#instrument-spine',
    title: '6-Workspace Instrument Spine',
    description:
      'Switch between Daily Compass, Courses, Practice Lab, Project Studio, Career & Radar, and Companion from the left navigation rail.',
    placement: 'right',
  },
  {
    id: 'compass',
    selector: '#portolan-compass-trigger',
    title: 'Local Profile & Personal Compass',
    description:
      'Manage isolated SQLite profiles, your Academic Passport, learning evidence, AI providers, and appearance preferences.',
    placement: 'bottom',
  },
  {
    id: 'search',
    selector: '#portolan-search-trigger',
    title: 'Universal Offline Search (Ctrl+K)',
    description:
      'Search across notes, PDFs, courses, DSA problems, projects, and memory instantaneously with local FTS5.',
    placement: 'bottom',
  },
  {
    id: 'dialogue-flap',
    selector: '#spine-toggle-dialogue-flap',
    title: 'Meridian Companion Flap (Alt+Space)',
    description:
      'Open the docked Socratic companion flap anytime without leaving your current study folio or code editor.',
    placement: 'right',
  },
  {
    id: 'daily-compass',
    selector: '#daily-compass-view',
    title: 'Daily Compass Home',
    description:
      'Your single calm starting point each day — showing what is due, what you were working on, and one clear next action.',
    placement: 'top',
  },
]

export interface SpotlightTourOverlayProps {
  readonly isOpen: boolean
  readonly tokens: FolioThemeTokens
  readonly reducedMotion?: boolean
  readonly onClose: () => void
  readonly steps?: readonly SpotlightTourStep[]
}

interface HighlightRect {
  readonly top: number
  readonly left: number
  readonly width: number
  readonly height: number
}

export function resolveSpotlightTourKeyAction(
  key: string,
  stepIndex: number,
  totalSteps: number
): 'close' | 'prev' | 'next' | 'none' {
  if (key === 'Escape') return 'close'
  if (key === 'ArrowLeft') return 'prev'
  if (key === 'ArrowRight') {
    return stepIndex < totalSteps - 1 ? 'next' : 'close'
  }
  return 'none'
}

export const SpotlightTourOverlay: React.FC<SpotlightTourOverlayProps> = ({
  isOpen,
  tokens,
  reducedMotion = false,
  onClose,
  steps = SPOTLIGHT_TOUR_STEPS,
}) => {
  const [stepIndex, setStepIndex] = useState(0)
  const [targetRect, setTargetRect] = useState<HighlightRect | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const currentStep = steps[stepIndex] ?? steps[0]

  const wasOpenRef = useRef(false)
  if (isOpen && !wasOpenRef.current && typeof document !== 'undefined') {
    const active = document.activeElement as HTMLElement | null
    if (active && active !== document.body && active !== document.documentElement) {
      previousFocusRef.current = active
    }
  }
  wasOpenRef.current = isOpen

  const handleClose = () => {
    const prev = previousFocusRef.current
    if (prev && typeof prev.focus === 'function' && prev.isConnected) {
      try {
        prev.focus({ preventScroll: true })
      } catch {}
    }
    onCloseRef.current()
    if (prev && typeof prev.focus === 'function') {
      setTimeout(() => {
        try {
          if (prev.isConnected) prev.focus({ preventScroll: true })
        } catch {}
      }, 25)
    }
  }

  useEffect(() => {
    if (!isOpen) return
    setStepIndex(0)
    if (!previousFocusRef.current && typeof document !== 'undefined') {
      previousFocusRef.current = document.activeElement as HTMLElement | null
    }
    const focusTimer = setTimeout(() => {
      try {
        dialogRef.current?.focus({ preventScroll: true })
      } catch {}
    }, 0)
    return () => clearTimeout(focusTimer)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || !currentStep || typeof document === 'undefined') {
      setTargetRect(null)
      return
    }
    let rafId = 0
    const measure = () => {
      if (rafId) cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        const el = document.querySelector(currentStep.selector)
        if (!el) {
          setTargetRect(null)
          return
        }
        const r = el.getBoundingClientRect()
        if (r.width === 0 && r.height === 0) {
          setTargetRect(null)
          return
        }
        const vw = window.innerWidth || 1280
        const vh = window.innerHeight || 720
        const top = Math.max(4, Math.min(vh - 12, r.top - 4))
        const left = Math.max(4, Math.min(vw - 12, r.left - 4))
        setTargetRect({
          top,
          left,
          width: Math.min(vw - left - 4, r.width + 8),
          height: Math.min(vh - top - 4, r.height + 8),
        })
      })
    }
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)

    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(() => measure())
      const targetEl = document.querySelector(currentStep.selector)
      if (targetEl) ro.observe(targetEl)
      if (document.body) ro.observe(document.body)
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
      ro?.disconnect()
    }
  }, [isOpen, currentStep])

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return
    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveSpotlightTourKeyAction(e.key, stepIndex, steps.length)
      if (action === 'none') return
      e.preventDefault()
      e.stopPropagation()
      if (action === 'close') {
        handleClose()
      } else if (action === 'next') {
        setStepIndex((i) => Math.min(steps.length - 1, i + 1))
      } else if (action === 'prev') {
        setStepIndex((i) => Math.max(0, i - 1))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, stepIndex, steps.length])

  if (!isOpen || !currentStep) return null

  const computeCardPosition = (): React.CSSProperties => {
    if (!targetRect || typeof window === 'undefined') {
      return {
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
      }
    }
    const vw = window.innerWidth || 1280
    const vh = window.innerHeight || 800
    const cardW = 360
    const cardH = 220

    let top = targetRect.top + targetRect.height + 14
    let left = targetRect.left

    if (currentStep.placement === 'right') {
      top = Math.min(vh - cardH - 16, Math.max(16, targetRect.top))
      left = Math.min(vw - cardW - 16, targetRect.left + targetRect.width + 14)
    } else if (currentStep.placement === 'left') {
      top = Math.min(vh - cardH - 16, Math.max(16, targetRect.top))
      left = Math.max(16, targetRect.left - cardW - 14)
    } else if (currentStep.placement === 'top') {
      top = Math.max(16, targetRect.top - cardH - 14)
      left = Math.min(vw - cardW - 16, Math.max(16, targetRect.left))
    } else {
      top = Math.min(vh - cardH - 16, targetRect.top + targetRect.height + 14)
      left = Math.min(vw - cardW - 16, Math.max(16, targetRect.left + targetRect.width / 2 - cardW / 2))
    }

    return { top: `${top}px`, left: `${left}px` }
  }

  return (
    <div
      ref={dialogRef}
      id="portolan-spotlight-tour"
      role="dialog"
      tabIndex={-1}
      aria-modal="true"
      aria-label={`Interactive Spotlight Tour: ${currentStep.title}`}
      style={{
        outline: 'none',
        position: 'fixed',
        inset: 0,
        zIndex: 110,
        backgroundColor: targetRect ? 'transparent' : 'rgba(8, 12, 21, 0.72)',
        pointerEvents: 'auto',
      }}
    >
      {targetRect && (
        <div
          aria-hidden="true"
          data-spotlight-selector={currentStep.selector}
          style={{
            position: 'fixed',
            top: `${targetRect.top}px`,
            left: `${targetRect.left}px`,
            width: `${targetRect.width}px`,
            height: `${targetRect.height}px`,
            borderRadius: '10px',
            border: `2px solid ${tokens.accentBrass}`,
            boxShadow: '0 0 0 9999px rgba(8, 12, 21, 0.72)',
            transition: reducedMotion ? 'none' : 'all 220ms ease',
            pointerEvents: 'none',
          }}
        />
      )}

      <div
        style={{
          position: 'fixed',
          width: '360px',
          maxWidth: 'calc(100vw - 32px)',
          backgroundColor: tokens.bgSurface,
          border: `1px solid ${tokens.accentBrass}`,
          borderRadius: '12px',
          padding: '18px',
          color: tokens.textPrimary,
          fontFamily: tokens.fontSans,
          boxShadow: tokens.shadowFlap,
          ...computeCardPosition(),
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
          <span style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass }}>
            SPOTLIGHT TOUR · {stepIndex + 1} / {steps.length}
          </span>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Skip tour"
            style={{
              background: 'transparent',
              border: 'none',
              color: tokens.textMuted,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '12px',
            }}
          >
            Skip <X size={14} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', marginBottom: '14px' }}>
          <MeridianAvatar
            state="GUIDING"
            variant="avatar"
            size={48}
            tokens={tokens}
            reducedMotion={reducedMotion}
          />
          <div style={{ minWidth: 0 }}>
            <h3 style={{ margin: '0 0 6px 0', fontFamily: tokens.fontFolio, fontSize: '17px', fontWeight: 600 }}>
              {currentStep.title}
            </h3>
            <p style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.55, color: tokens.textSecondary }}>
              {currentStep.description}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: `1px solid ${tokens.borderMuted}`,
              backgroundColor: 'transparent',
              color: stepIndex === 0 ? tokens.textMuted : tokens.textSecondary,
              cursor: stepIndex === 0 ? 'default' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '12px',
            }}
          >
            <ArrowLeft size={13} /> Back
          </button>
          <button
            type="button"
            onClick={() => {
              if (stepIndex < steps.length - 1) {
                setStepIndex((i) => i + 1)
              } else {
                handleClose()
              }
            }}
            style={{
              padding: '6px 14px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: tokens.accentBrass,
              color: tokens.textOnAccent,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '12px',
            }}
          >
            {stepIndex < steps.length - 1 ? (
              <>
                Next <ArrowRight size={13} />
              </>
            ) : (
              'Finish Tour'
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
