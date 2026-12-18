import React from 'react'

export function sanitizeUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href
    }
    return null
  } catch {
    return null
  }
}

/**
 * SafeTextContent renders model output strictly as plain text nodes.
 * It never evaluates HTML or executes scripts (dangerouslySetInnerHTML is prohibited).
 * Unsafe URL schemes (javascript:, file:, data:) are neutralized.
 */
export const SafeTextContent: React.FC<{
  readonly content: string
  readonly onLinkClick?: ((url: string) => void) | undefined
}> = ({ content, onLinkClick }) => {
  const urlRegex = /(https?:\/\/[^\s]+)/g
  const parts = content.split(urlRegex)

  return (
    <span className="safe-text-node">
      {parts.map((part, index) => {
        if (/^https?:\/\//i.test(part)) {
          const safeHref = sanitizeUrl(part)
          if (safeHref) {
            return (
              <a
                key={index}
                href={safeHref}
                onClick={(e) => {
                  e.preventDefault()
                  if (onLinkClick) {
                    onLinkClick(safeHref)
                  }
                }}
                rel="noopener noreferrer"
                style={{ color: '#4A89C8', textDecoration: 'underline', cursor: 'pointer' }}
              >
                {part}
              </a>
            )
          }
        }
        return <React.Fragment key={index}>{part}</React.Fragment>
      })}
    </span>
  )
}
