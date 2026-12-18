import React, { useState } from 'react'
import { m } from 'framer-motion'
import { usePortolanMotion } from './PortolanMotion.js'

export interface SelectiveShinyButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onAnimationStart' | 'onDragStart' | 'onDragEnd' | 'onDrag'> {
  children: React.ReactNode
  variant?: 'primary' | 'milestone'
}

export function SelectiveShinyButton({
  children,
  variant = 'primary',
  disabled,
  style,
  onMouseEnter,
  onFocus,
  ...rest
}: SelectiveShinyButtonProps) {
  const { isReduced, isDisabled, transition } = usePortolanMotion()
  const [sheenKey, setSheenKey] = useState(0)

  const triggerSheen = () => {
    if (!isReduced && !disabled) {
      setSheenKey((k) => k + 1)
    }
  }

  return (
    <m.button
      type="button"
      disabled={disabled}
      whileTap={disabled || isDisabled ? undefined : { scale: 0.98 }}
      transition={transition('micro')}
      onMouseEnter={(e) => {
        triggerSheen()
        onMouseEnter?.(e)
      }}
      onFocus={(e) => {
        triggerSheen()
        onFocus?.(e)
      }}
      style={{
        position: 'relative',
        overflow: 'hidden',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        padding: '8px 16px',
        borderRadius: '7px',
        border: variant === 'milestone'
          ? '1px solid var(--portolan-accent-brass, #E8B86D)'
          : '1px solid transparent',
        background: 'var(--portolan-accent-brass, #E8B86D)',
        color: 'var(--portolan-text-on-accent, #0B101B)',
        fontWeight: 600,
        fontSize: '12.5px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        ...style,
      }}
      {...(rest as Record<string, unknown>)}
    >
      {!isReduced && !disabled && sheenKey > 0 && (
        <m.span
          key={sheenKey}
          aria-hidden="true"
          initial={{ x: '-120%', opacity: 0.0 }}
          animate={{ x: '220%', opacity: [0, 0.32, 0] }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            width: '42%',
            background:
              'linear-gradient(105deg, transparent 0%, rgba(255,255,255,0.45) 50%, transparent 100%)',
            pointerEvents: 'none',
          }}
        />
      )}
      <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        {children}
      </span>
    </m.button>
  )
}
