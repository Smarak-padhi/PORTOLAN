import React, { useCallback, useEffect, useRef, useState } from 'react'
import { RotateCcw, Maximize2, Minimize2 } from 'lucide-react'

export const WORKSPACE_LAYOUT_RESET_EVENT = 'portolan:reset-workspace-layouts'

export function getSplitStorageKey(layoutId: string, profileId?: string | null): string {
  return `portolan_split_${profileId || 'default'}_${layoutId}`
}

export function resetAllWorkspaceLayouts(profileId?: string | null): void {
  try {
    if (typeof localStorage !== 'undefined') {
      const prefix = `portolan_split_${profileId || 'default'}_`
      const keysToRemove: string[] = []
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && key.startsWith(prefix)) keysToRemove.push(key)
      }
      for (const k of keysToRemove) localStorage.removeItem(k)
    }
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WORKSPACE_LAYOUT_RESET_EVENT))
  }
}

export interface ResizableSplitPaneProps {
  layoutId: string
  profileId?: string | null
  direction?: 'horizontal' | 'vertical'
  defaultRatio?: number
  minPrimaryPx?: number
  minSecondaryPx?: number
  primary: React.ReactNode
  secondary: React.ReactNode
  primaryLabel?: string
  secondaryLabel?: string
  collapsible?: boolean
  style?: React.CSSProperties
}

function clampRatio(
  ratio: number,
  containerSize: number,
  minPrimaryPx: number,
  minSecondaryPx: number,
  fallbackRatio: number
): number {
  if (!Number.isFinite(ratio)) return fallbackRatio
  if (containerSize <= 0) return Math.min(0.85, Math.max(0.15, ratio))
  const safeMinPrimary = Math.min(minPrimaryPx, containerSize * 0.45)
  const safeMinSecondary = Math.min(minSecondaryPx, containerSize * 0.45)
  const minR = safeMinPrimary / containerSize
  const maxR = Math.max(minR, (containerSize - safeMinSecondary) / containerSize)
  return Math.min(maxR, Math.max(minR, ratio))
}

export function ResizableSplitPane({
  layoutId,
  profileId,
  direction = 'horizontal',
  defaultRatio = 0.5,
  minPrimaryPx = 220,
  minSecondaryPx = 220,
  primary,
  secondary,
  primaryLabel = 'Primary pane',
  secondaryLabel = 'Secondary pane',
  collapsible = true,
  style,
}: ResizableSplitPaneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const storageKey = getSplitStorageKey(layoutId, profileId)

  const [ratio, setRatio] = useState<number>(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(storageKey)
        if (raw) {
          const parsed = JSON.parse(raw) as { ratio?: number }
          if (typeof parsed.ratio === 'number' && Number.isFinite(parsed.ratio)) {
            return Math.min(0.9, Math.max(0.1, parsed.ratio))
          }
        }
      }
    } catch {}
    return defaultRatio
  })

  const [collapsed, setCollapsed] = useState<'primary' | 'secondary' | null>(null)
  const [dragging, setDragging] = useState(false)
  const [separatorFocused, setSeparatorFocused] = useState(false)

  // Reload persisted ratio if profileId or layoutId changes
  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(storageKey)
        if (raw) {
          const parsed = JSON.parse(raw) as { ratio?: number }
          if (typeof parsed.ratio === 'number' && Number.isFinite(parsed.ratio)) {
            setRatio(Math.min(0.9, Math.max(0.1, parsed.ratio)))
            return
          }
        }
      }
    } catch {}
    setRatio(defaultRatio)
  }, [storageKey, defaultRatio])

  const persistRatio = useCallback(
    (nextRatio: number) => {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(storageKey, JSON.stringify({ ratio: nextRatio }))
        }
      } catch {}
    },
    [storageKey]
  )

  const resetToDefault = useCallback(() => {
    setCollapsed(null)
    setRatio(defaultRatio)
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(storageKey)
      }
    } catch {}
  }, [defaultRatio, storageKey])

  useEffect(() => {
    const onReset = () => {
      setCollapsed(null)
      setRatio(defaultRatio)
    }
    window.addEventListener(WORKSPACE_LAYOUT_RESET_EVENT, onReset)
    return () => window.removeEventListener(WORKSPACE_LAYOUT_RESET_EVENT, onReset)
  }, [defaultRatio])

  // Safe recovery on viewport/container resize (e.g. 1280x720)
  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (!rect) return
      const size = direction === 'horizontal' ? rect.width : rect.height
      if (size <= 0) return
      setRatio((prev) => clampRatio(prev, size, minPrimaryPx, minSecondaryPx, defaultRatio))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [direction, minPrimaryPx, minSecondaryPx, defaultRatio])

  const getContainerSize = (): number => {
    const el = containerRef.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    return direction === 'horizontal' ? rect.width : rect.height
  }

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    setCollapsed(null)
    setDragging(true)
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const total = direction === 'horizontal' ? rect.width : rect.height
    if (total <= 0) return

    const onMove = (moveEvent: PointerEvent) => {
      const offset =
        direction === 'horizontal'
          ? moveEvent.clientX - rect.left
          : moveEvent.clientY - rect.top
      const next = clampRatio(offset / total, total, minPrimaryPx, minSecondaryPx, defaultRatio)
      setRatio(next)
    }

    const onUp = (upEvent: PointerEvent) => {
      setDragging(false)
      const offset =
        direction === 'horizontal'
          ? upEvent.clientX - rect.left
          : upEvent.clientY - rect.top
      const next = clampRatio(offset / total, total, minPrimaryPx, minSecondaryPx, defaultRatio)
      setRatio(next)
      persistRatio(next)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const onSeparatorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.08 : 0.03
    const decKey = direction === 'horizontal' ? 'ArrowLeft' : 'ArrowUp'
    const incKey = direction === 'horizontal' ? 'ArrowRight' : 'ArrowDown'

    if (e.key === decKey) {
      e.preventDefault()
      setCollapsed(null)
      const next = clampRatio(ratio - step, getContainerSize(), minPrimaryPx, minSecondaryPx, defaultRatio)
      setRatio(next)
      persistRatio(next)
    } else if (e.key === incKey) {
      e.preventDefault()
      setCollapsed(null)
      const next = clampRatio(ratio + step, getContainerSize(), minPrimaryPx, minSecondaryPx, defaultRatio)
      setRatio(next)
      persistRatio(next)
    } else if (e.key === 'Home') {
      e.preventDefault()
      resetToDefault()
    }
  }

  const isHorizontal = direction === 'horizontal'
  const primaryFlex =
    collapsed === 'primary'
      ? '0 0 0%'
      : collapsed === 'secondary'
        ? '1 1 0%'
        : `0 0 ${(ratio * 100).toFixed(3)}%`
  const secondaryFlex =
    collapsed === 'secondary'
      ? '0 0 0%'
      : '1 1 0%'

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: isHorizontal ? 'row' : 'column',
        width: '100%',
        height: '100%',
        minHeight: 0,
        minWidth: 0,
        overflow: 'hidden',
        position: 'relative',
        userSelect: dragging ? 'none' : undefined,
        ...style,
      }}
    >
      <div
        style={{
          flex: primaryFlex,
          minWidth: 0,
          minHeight: 0,
          overflow: 'auto',
          display: collapsed === 'primary' ? 'none' : 'flex',
          flexDirection: 'column',
        }}
      >
        {primary}
      </div>

      <div
        role="separator"
        tabIndex={0}
        aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
        aria-label={`Resize ${primaryLabel} and ${secondaryLabel}`}
        aria-valuenow={Math.round(ratio * 100)}
        aria-valuemin={10}
        aria-valuemax={90}
        title="Drag to resize · Double-click to reset · Arrow keys to nudge"
        onPointerDown={startDrag}
        onDoubleClick={resetToDefault}
        onKeyDown={onSeparatorKeyDown}
        onFocus={() => setSeparatorFocused(true)}
        onBlur={() => setSeparatorFocused(false)}
        style={{
          flex: '0 0 auto',
          width: isHorizontal ? '8px' : '100%',
          height: isHorizontal ? '100%' : '8px',
          cursor: isHorizontal ? 'col-resize' : 'row-resize',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: dragging
            ? 'var(--portolan-accent-brass-light, rgba(232, 184, 109, 0.14))'
            : 'transparent',
          position: 'relative',
          zIndex: 4,
          outline: 'none',
          boxShadow: separatorFocused
            ? 'inset 0 0 0 2px var(--portolan-accent-brass, #E8B86D)'
            : 'none',
          borderRadius: separatorFocused ? '3px' : 0,
        }}
      >
        <div
          style={{
            width: isHorizontal ? '2px' : '36px',
            height: isHorizontal ? '36px' : '2px',
            borderRadius: '2px',
            background: dragging
              ? 'var(--portolan-accent-brass, #E8B86D)'
              : 'var(--portolan-border-muted, #24314D)',
            transition: 'background-color 140ms ease',
          }}
        />
        {collapsible && (
          <div
            style={{
              position: 'absolute',
              top: isHorizontal ? '8px' : '-10px',
              right: isHorizontal ? '-10px' : '8px',
              display: 'flex',
              flexDirection: isHorizontal ? 'column' : 'row',
              gap: '2px',
              opacity: 0.72,
              zIndex: 5,
            }}
          >
            <button
              type="button"
              aria-label={collapsed ? 'Restore split layout' : `Maximize ${primaryLabel}`}
              title={collapsed ? 'Restore split' : `Maximize ${primaryLabel}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                setCollapsed((prev) => (prev === 'secondary' ? null : 'secondary'))
              }}
              style={{
                width: '18px',
                height: '18px',
                borderRadius: '4px',
                border: '1px solid var(--portolan-border-muted, #24314D)',
                background: 'var(--portolan-bg-surface, #141C2E)',
                color: 'var(--portolan-text-muted, #7E8FA8)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                padding: 0,
              }}
            >
              {collapsed ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
            </button>
            {Math.abs(ratio - defaultRatio) > 0.02 && (
              <button
                type="button"
                aria-label="Reset split layout"
                title="Reset split layout"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  resetToDefault()
                }}
                style={{
                  width: '18px',
                  height: '18px',
                  borderRadius: '4px',
                  border: '1px solid var(--portolan-border-muted, #24314D)',
                  background: 'var(--portolan-bg-surface, #141C2E)',
                  color: 'var(--portolan-text-muted, #7E8FA8)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                <RotateCcw size={10} />
              </button>
            )}
          </div>
        )}
      </div>

      <div
        style={{
          flex: secondaryFlex,
          minWidth: 0,
          minHeight: 0,
          overflow: 'auto',
          display: collapsed === 'secondary' ? 'none' : 'flex',
          flexDirection: 'column',
        }}
      >
        {secondary}
      </div>
    </div>
  )
}
