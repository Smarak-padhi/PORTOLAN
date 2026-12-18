import React, { useId } from 'react'
import { m } from 'framer-motion'
import { usePortolanMotion } from './PortolanMotion.js'

export interface PortolanCheckboxProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: React.ReactNode
  ariaLabel?: string
  disabled?: boolean
  id?: string
  size?: 'sm' | 'md'
  accent?: 'brass' | 'success'
  style?: React.CSSProperties
  onClick?: (e: React.MouseEvent) => void
  dataTestId?: string
}

export function PortolanCheckbox({
  checked,
  onChange,
  label,
  ariaLabel,
  disabled = false,
  id,
  size = 'md',
  accent = 'success',
  style,
  onClick,
  dataTestId,
}: PortolanCheckboxProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const { isDisabled, transition } = usePortolanMotion()
  const boxPx = size === 'sm' ? 15 : 18
  const fillColor =
    accent === 'success'
      ? 'var(--portolan-accent-success, #4ADE80)'
      : 'var(--portolan-accent-brass, #E8B86D)'

  return (
    <label
      htmlFor={inputId}
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: label ? '8px' : '0px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        userSelect: 'none',
        position: 'relative',
        ...style,
      }}
    >
      <input
        id={inputId}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        data-testid={dataTestId}
        onChange={(e) => onChange(e.target.checked)}
        style={{
          position: 'absolute',
          opacity: 0,
          width: boxPx,
          height: boxPx,
          margin: 0,
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      />
      <m.span
        aria-hidden="true"
        animate={{
          backgroundColor: checked ? fillColor : 'var(--portolan-bg-surface, #141C2E)',
          borderColor: checked ? fillColor : 'var(--portolan-border-muted, #24314D)',
          scale: 1,
        }}
        whileTap={disabled || isDisabled ? undefined : { scale: 0.9 }}
        transition={transition('micro')}
        style={{
          width: boxPx,
          height: boxPx,
          borderRadius: 4,
          borderWidth: 1.5,
          borderStyle: 'solid',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          boxSizing: 'border-box',
        }}
      >
        <svg
          width={boxPx - 5}
          height={boxPx - 5}
          viewBox="0 0 12 10"
          fill="none"
          style={{ display: 'block', overflow: 'visible' }}
        >
          <m.path
            d="M1.5 5.2L4.5 8.2L10.5 1.8"
            stroke="var(--portolan-text-on-accent, #0B101B)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={false}
            animate={{
              pathLength: checked ? 1 : 0,
              opacity: checked ? 1 : 0,
            }}
            transition={transition('micro')}
          />
        </svg>
      </m.span>
      {label != null && (
        <span
          style={{
            fontSize: '12.5px',
            color: 'var(--portolan-text-primary, #F4F1EA)',
            lineHeight: 1.35,
          }}
        >
          {label}
        </span>
      )}
    </label>
  )
}
