import React from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'

export type MeridianState =
  | 'IDLE'
  | 'THINKING'
  | 'GUIDING'
  | 'STUDYING'
  | 'EXPLAINING'
  | 'CELEBRATING'
  | 'UNCERTAIN'
  | 'OFFLINE'
  | 'RESTING'
  | 'HIDDEN'

export interface MeridianAvatarProps {
  readonly state: MeridianState
  readonly tokens?: FolioThemeTokens
  readonly variant?: 'hero' | 'avatar' | 'icon'
  readonly size?: number
  readonly reducedMotion?: boolean
  readonly showPennant?: boolean
  readonly label?: string
}

const STATE_STATUS_TEXT: Record<MeridianState, string> = {
  IDLE: 'Ready',
  THINKING: 'Thinking...',
  GUIDING: 'Guiding',
  STUDYING: 'Studying',
  EXPLAINING: 'Explaining',
  CELEBRATING: 'Milestone reached',
  UNCERTAIN: 'Needs verification',
  OFFLINE: 'Offline (Mode 0)',
  RESTING: 'Resting',
  HIDDEN: 'Quiet mode',
}

/**
 * Meridian — Living Antique Brass Armillary Sphere Companion
 *
 * Preserves the approved silhouette:
 * - Intersecting celestial navigation rings
 * - Compact tripod base
 * - Dark circular face with two cream expressive eyes
 * - Optional small midnight-blue celestial pennant
 */
export const MeridianAvatar: React.FC<MeridianAvatarProps> = ({
  state,
  tokens,
  variant = 'avatar',
  size,
  reducedMotion = false,
  showPennant = true,
  label,
}) => {
  if (state === 'HIDDEN') {
    return null
  }

  const px = size ?? (variant === 'hero' ? 96 : variant === 'icon' ? 24 : 52)
  const brass = variant === 'icon' ? 'currentColor' : tokens?.isDark === false ? '#A36A2B' : '#D4A373'
  const brassHighlight = variant === 'icon' ? 'currentColor' : '#E8B86D'
  const faceFill = variant === 'icon' ? 'currentColor' : '#101521'
  const eyeColor = variant === 'icon' ? '#0B101B' : '#F4F1EA'
  const pennantFill = '#1D3B72'
  const animateThinking = state === 'THINKING' && !reducedMotion

  const renderEyes = () => {
    if (state === 'RESTING') {
      return (
        <>
          <path d="M54 60 Q58 63 62 60" stroke={eyeColor} strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d="M68 60 Q72 63 76 60" stroke={eyeColor} strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </>
      )
    }
    if (state === 'CELEBRATING') {
      return (
        <>
          <path d="M54 61 Q58 55 62 61" stroke={eyeColor} strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d="M68 61 Q72 55 76 61" stroke={eyeColor} strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </>
      )
    }
    if (state === 'UNCERTAIN') {
      return (
        <>
          <rect x="55" y="54" width="4.5" height="9" rx="2.2" fill={eyeColor} />
          <rect x="69" y="57" width="4.5" height="5" rx="2.2" fill={eyeColor} />
        </>
      )
    }
    if (state === 'OFFLINE') {
      return (
        <>
          <rect x="55" y="56" width="4.5" height="7" rx="2.2" fill={eyeColor} opacity="0.65" />
          <rect x="69" y="56" width="4.5" height="7" rx="2.2" fill={eyeColor} opacity="0.65" />
        </>
      )
    }
    return (
      <>
        <rect x="55" y="53" width="4.8" height="11" rx="2.4" fill={eyeColor} />
        <rect x="69" y="53" width="4.8" height="11" rx="2.4" fill={eyeColor} />
      </>
    )
  }

  return (
    <span
      role="img"
      aria-label={label ?? `Meridian (${STATE_STATUS_TEXT[state]})`}
      data-meridian-state={state}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${px}px`,
        height: `${px}px`,
        flexShrink: 0,
      }}
    >
      <svg width={px} height={px} viewBox="0 0 128 128" fill="none">
        {/* Compact tripod base */}
        <path d="M64 90 V106" stroke={brass} strokeWidth="4.5" strokeLinecap="round" />
        <path d="M48 106 H80" stroke={brass} strokeWidth="4" strokeLinecap="round" />
        <path d="M51 106 L39 119 M77 106 L89 119 M64 106 V117" stroke={brass} strokeWidth="4" strokeLinecap="round" />

        {/* Optional midnight-blue celestial pennant */}
        {showPennant && variant !== 'icon' && (
          <g>
            <path d="M23 56 V84 L29 79 L35 84 V56 Z" fill={pennantFill} stroke={brassHighlight} strokeWidth="1.3" />
            <circle cx="29" cy="67" r="2.1" fill={brassHighlight} />
          </g>
        )}

        {/* Outer celestial meridian ring */}
        <circle cx="64" cy="57" r="35" stroke={brass} strokeWidth="4" />
        <g
          style={
            animateThinking
              ? {
                  transformOrigin: '64px 57px',
                  animation: 'meridianRingSlow 3.6s linear infinite',
                }
              : undefined
          }
        >
          {/* Tilted ecliptic & equatorial rings */}
          <ellipse cx="64" cy="57" rx="34" ry="13" transform="rotate(-22 64 57)" stroke={brassHighlight} strokeWidth="3.2" />
          <ellipse cx="64" cy="57" rx="33" ry="12" transform="rotate(18 64 57)" stroke={brass} strokeWidth="2.6" />
        </g>

        {/* Dark circular face */}
        <circle cx="64" cy="58" r="20" fill={faceFill} stroke={brassHighlight} strokeWidth="2" />
        {variant !== 'icon' && renderEyes()}

        {/* Subtle guiding star cue */}
        {state === 'GUIDING' && variant !== 'icon' && (
          <path d="M107 24 L109 30 L115 32 L109 34 L107 40 L105 34 L99 32 L105 30 Z" fill={brassHighlight} />
        )}
        {/* Subtle reading cue */}
        {state === 'STUDYING' && variant !== 'icon' && (
          <path d="M84 96 Q95 91 105 96 V109 Q95 104 84 109 Z" fill={pennantFill} stroke={brassHighlight} strokeWidth="1.4" />
        )}
        {animateThinking && (
          <style>{`@keyframes meridianRingSlow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
        )}
      </svg>
    </span>
  )
}
