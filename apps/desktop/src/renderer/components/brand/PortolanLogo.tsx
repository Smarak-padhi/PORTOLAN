import React from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'

export interface PortolanLogoProps {
  readonly tokens: FolioThemeTokens
  readonly size?: number
  readonly showWordmark?: boolean
  readonly showTagline?: boolean
}

/**
 * Approved Sail-and-Compass "P" Brand Mark & Wordmark
 * - Compass needle + circular pivot forming the vertical stem
 * - Two sail shapes forming the bowl of P
 */
export const PortolanLogo: React.FC<PortolanLogoProps> = ({
  tokens,
  size = 28,
  showWordmark = true,
  showTagline = false,
}) => {
  const needleColor = tokens.isDark ? '#E8B86D' : '#8F4B18'
  const sailColor = tokens.isDark ? '#F4F1EA' : '#171512'
  const pivotCutColor = tokens.bgSpine

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 128 128"
        fill="none"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <path d="M40 10 L49 52 L40 118 L31 52 Z" fill={needleColor} />
        <circle cx="40" cy="52" r="5.5" fill={pivotCutColor} />
        <path d="M46 22 C74 22 96 34 102 52 C82 54 62 56 49 62 C50 48 49 34 46 22 Z" fill={sailColor} />
        <path d="M49 68 C67 60 85 57 101 56 C91 74 71 84 44 86 C46 79 48 73 49 68 Z" fill={sailColor} opacity="0.92" />
      </svg>
      {showWordmark && (
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span
            style={{
              fontFamily: tokens.fontDisplay,
              fontSize: Math.max(13, Math.round(size * 0.56)),
              fontWeight: 600,
              letterSpacing: '0.16em',
              color: tokens.textPrimary,
              lineHeight: 1.1,
              whiteSpace: 'nowrap',
            }}
          >
            PORTOLAN
          </span>
          {showTagline && (
            <span
              style={{
                fontFamily: tokens.fontFolio,
                fontStyle: 'italic',
                fontSize: '11.5px',
                color: needleColor,
                lineHeight: 1.2,
              }}
            >
              Chart your own course.
            </span>
          )}
        </div>
      )}
    </div>
  )
}
