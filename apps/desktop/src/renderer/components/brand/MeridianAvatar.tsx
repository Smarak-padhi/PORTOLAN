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
  readonly staticMode?: boolean
  readonly minimized?: boolean
  readonly showPennant?: boolean
  readonly label?: string
}

const STATE_STATUS_TEXT: Record<MeridianState, string> = {
  IDLE: 'Ready',
  THINKING: 'Processing...',
  GUIDING: 'Guiding',
  STUDYING: 'Studying',
  EXPLAINING: 'Explaining',
  CELEBRATING: 'Milestone reached',
  UNCERTAIN: 'Needs verification',
  OFFLINE: 'Offline (Mode 0)',
  RESTING: 'Resting',
  HIDDEN: 'Quiet mode',
}

function getRingTransform(state: MeridianState): string {
  switch (state) {
    case 'THINKING':
      return 'rotate(14deg)'
    case 'GUIDING':
      return 'rotate(-8deg)'
    case 'STUDYING':
      return 'rotate(6deg)'
    case 'EXPLAINING':
      return 'rotate(-4deg)'
    case 'CELEBRATING':
      return 'rotate(0deg) scale(1.03)'
    case 'UNCERTAIN':
      return 'rotate(-11deg)'
    default:
      return 'rotate(0deg)'
  }
}

function getGazeOffset(state: MeridianState): { dx: number; dy: number } {
  switch (state) {
    case 'GUIDING':
      return { dx: 1.8, dy: -1.2 }
    case 'STUDYING':
      return { dx: 1.2, dy: 1.8 }
    case 'EXPLAINING':
      return { dx: -1.0, dy: -0.5 }
    case 'THINKING':
      return { dx: -1.4, dy: -1.4 }
    default:
      return { dx: 0, dy: 0 }
  }
}

/**
 * Meridian — Living Antique Brass Armillary Sphere Companion
 *
 * Preserves the approved silhouette:
 * - Intersecting celestial navigation rings
 * - Compact tripod base
 * - Dark circular face with two cream expressive eyes
 * - Optional small midnight-blue celestial pennant
 *
 * Motion discipline:
 * - Subtle ring realignment, gaze shift, reading posture, and occasional natural blink.
 * - Never continuously spins or bounces.
 * - Pauses cleanly when hidden, minimized, static, or reduced-motion.
 */
export const MeridianAvatar: React.FC<MeridianAvatarProps> = ({
  state,
  tokens,
  variant = 'avatar',
  size,
  reducedMotion = false,
  staticMode = false,
  minimized = false,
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

  const motionPaused = reducedMotion || staticMode || minimized || state === 'OFFLINE' || state === 'RESTING'
  const shouldBlink =
    !motionPaused &&
    variant !== 'icon' &&
    state !== 'CELEBRATING' &&
    state !== 'UNCERTAIN'

  const gaze = motionPaused ? { dx: 0, dy: 0 } : getGazeOffset(state)
  const ringTransform = motionPaused ? 'rotate(0deg)' : getRingTransform(state)
  const faceTransform =
    !motionPaused && state === 'STUDYING'
      ? 'translate(0px, 1.2px)'
      : !motionPaused && state === 'GUIDING'
      ? 'translate(0.8px, -0.8px)'
      : 'translate(0px, 0px)'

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
      <g
        style={{
          transformOrigin: '64px 58px',
          transform: `translate(${gaze.dx}px, ${gaze.dy}px)`,
          transition: motionPaused ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
          animation: shouldBlink ? 'meridianNaturalBlink 5.8s ease-in-out infinite' : undefined,
        }}
      >
        <rect x="55" y="53" width="4.8" height="11" rx="2.4" fill={eyeColor} />
        <rect x="69" y="53" width="4.8" height="11" rx="2.4" fill={eyeColor} />
      </g>
    )
  }

  return (
    <span
      role="img"
      aria-label={label ?? `Meridian (${STATE_STATUS_TEXT[state]})`}
      data-meridian-state={state}
      data-meridian-motion={motionPaused ? 'paused' : 'active'}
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
          style={{
            transformOrigin: '64px 57px',
            transform: ringTransform,
            transition: motionPaused ? 'none' : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
            animation:
              state === 'THINKING' && !motionPaused
                ? 'meridianRingSlow 340ms cubic-bezier(0.22, 1, 0.36, 1) forwards'
                : undefined,
          }}
        >
          {/* Tilted ecliptic & equatorial rings */}
          <ellipse cx="64" cy="57" rx="34" ry="13" transform="rotate(-22 64 57)" stroke={brassHighlight} strokeWidth="3.2" />
          <ellipse cx="64" cy="57" rx="33" ry="12" transform="rotate(18 64 57)" stroke={brass} strokeWidth="2.6" />
        </g>

        {/* Dark circular face */}
        <g
          style={{
            transform: faceTransform,
            transition: motionPaused ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <circle cx="64" cy="58" r="20" fill={faceFill} stroke={brassHighlight} strokeWidth="2" />
          {variant !== 'icon' && renderEyes()}
        </g>

        {/* Subtle guiding star cue */}
        {state === 'GUIDING' && variant !== 'icon' && (
          <path d="M107 24 L109 30 L115 32 L109 34 L107 40 L105 34 L99 32 L105 30 Z" fill={brassHighlight} />
        )}
        {/* Subtle reading cue */}
        {state === 'STUDYING' && variant !== 'icon' && (
          <path d="M84 96 Q95 91 105 96 V109 Q95 104 84 109 Z" fill={pennantFill} stroke={brassHighlight} strokeWidth="1.4" />
        )}
        {!motionPaused && (shouldBlink || state === 'THINKING') && (
          <style>{`@keyframes meridianNaturalBlink { 0%, 94%, 100% { transform: scaleY(1); } 97% { transform: scaleY(0.12); } } @keyframes meridianRingSlow { from { transform: rotate(0deg); } to { transform: rotate(14deg); } }`}</style>
        )}
      </svg>
    </span>
  )
}
