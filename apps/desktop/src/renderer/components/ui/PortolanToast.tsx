import React, { useEffect, useRef } from 'react'
import { AnimatePresence, m } from 'framer-motion'
import { Undo2, X } from 'lucide-react'
import { usePortolanMotion } from './PortolanMotion.js'

export interface PortolanToastItem {
  id: string
  message: string
  actionLabel?: string
  onAction?: () => void
  tone?: 'info' | 'success' | 'warning'
  durationMs?: number
}

export interface PortolanToastProps {
  toast: PortolanToastItem | null
  onDismiss: (id: string) => void
}

export function PortolanToast({ toast, onDismiss }: PortolanToastProps) {
  const { isDisabled, transition } = usePortolanMotion()
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    if (!toast) return
    const ms = toast.durationMs ?? 5500
    if (ms <= 0) return
    timerRef.current = window.setTimeout(() => {
      onDismiss(toast.id)
    }, ms)
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [toast, onDismiss])

  const pauseTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const accentColor =
    toast?.tone === 'success'
      ? 'var(--portolan-accent-success, #4ADE80)'
      : toast?.tone === 'warning'
        ? 'var(--portolan-accent-warning, #FBBF24)'
        : 'var(--portolan-accent-brass, #E8B86D)'

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      style={{
        position: 'fixed',
        bottom: '20px',
        right: '20px',
        zIndex: 1200,
        pointerEvents: 'none',
      }}
    >
      <AnimatePresence mode="wait">
        {toast && (
          <m.div
            key={toast.id}
            role="status"
            onMouseEnter={pauseTimer}
            onFocus={pauseTimer}
            initial={isDisabled ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={isDisabled ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={transition('state')}
            style={{
              pointerEvents: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 12px',
              minWidth: '240px',
              maxWidth: '400px',
              borderRadius: '8px',
              background: 'var(--portolan-bg-elevated, #1C2740)',
              border: '1px solid var(--portolan-border-muted, #24314D)',
              borderLeft: `3px solid ${accentColor}`,
              boxShadow: 'var(--portolan-shadow-flap, -4px 0 18px rgba(0, 0, 0, 0.5))',
              color: 'var(--portolan-text-primary, #F4F1EA)',
              fontSize: '12.5px',
            }}
          >
            <span style={{ flex: 1, lineHeight: 1.4 }}>{toast.message}</span>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.()
                  onDismiss(toast.id)
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 8px',
                  borderRadius: '5px',
                  border: '1px solid var(--portolan-border-muted, #24314D)',
                  background: 'var(--portolan-accent-brass-light, rgba(232, 184, 109, 0.14))',
                  color: 'var(--portolan-accent-brass, #E8B86D)',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <Undo2 size={12} />
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => onDismiss(toast.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '3px',
                borderRadius: '4px',
                border: 'none',
                background: 'transparent',
                color: 'var(--portolan-text-muted, #7E8FA8)',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <X size={13} />
            </button>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}
