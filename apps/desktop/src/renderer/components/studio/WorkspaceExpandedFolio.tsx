import React from 'react'
import { FolioThemeTokens } from './telemetryCodexTokens.js'
import { renderMarkdownWithMath } from '../../utils/markdown.js'
import { RichContentPayload } from './SpecialistEngine.js'
import { ArrowLeft, BookOpen, ExternalLink, Check, Copy, Sparkles, FileText, BarChart2 } from 'lucide-react'

export interface WorkspaceExpandedFolioProps {
  readonly document: RichContentPayload
  readonly tokens: FolioThemeTokens
  readonly onClose: () => void
}

export const WorkspaceExpandedFolio: React.FC<WorkspaceExpandedFolioProps> = ({
  document,
  tokens,
  onClose,
}) => {
  const [copied, setCopied] = React.useState(false)

  const handleCopy = () => {
    navigator.clipboard?.writeText(document.fullContent)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const getIcon = () => {
    switch (document.type) {
      case 'derivation':
        return <BookOpen size={16} color={tokens.accentBrass} />
      case 'table':
        return <BarChart2 size={16} color="#FF7B72" />
      default:
        return <FileText size={16} color={tokens.accentBrass} />
    }
  }

  return (
    <div
      id="workspace-expanded-folio"
      data-document-type={document.type}
      aria-label={`Expanded Workspace: ${document.title}`}
      style={{
        flex: 1,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* ── TOP NAV BAR & CONTROLS ── */}
      <header
        style={{
          height: '52px',
          padding: '0 24px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgSurface,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          zIndex: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
          {/* Back to Studio Button */}
          <button
            id="workspace-folio-close-btn"
            onClick={onClose}
            aria-label="Return to Living Studio"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '6px',
              backgroundColor: tokens.name === 'slate' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)',
              border: `1px solid ${tokens.borderHairline}`,
              color: tokens.textPrimary,
              fontSize: '12px',
              fontFamily: tokens.fontMono,
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <ArrowLeft size={14} />
            <span>Return to Studio</span>
          </button>

          <div style={{ width: '1px', height: '20px', backgroundColor: tokens.borderHairline }} />

          {/* Breadcrumbs and Title */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {getIcon()}
              <span
                style={{
                  fontSize: '13px',
                  fontWeight: 700,
                  fontFamily: tokens.fontSans,
                  color: tokens.textPrimary,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {document.title}
              </span>
            </div>
            {document.badge && (
              <span
                style={{
                  fontSize: '10px',
                  fontFamily: tokens.fontMono,
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: '10px',
                  backgroundColor: tokens.tagBg,
                  color: tokens.tagText,
                  border: `1px solid ${tokens.borderHairline}`,
                  whiteSpace: 'nowrap',
                }}
              >
                {document.badge}
              </span>
            )}
          </div>
        </div>

        {/* Right Action Tools */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <button
            onClick={handleCopy}
            title="Copy document content"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 10px',
              borderRadius: '6px',
              backgroundColor: 'transparent',
              border: `1px solid ${tokens.borderHairline}`,
              color: tokens.textSecondary,
              fontSize: '11px',
              fontFamily: tokens.fontMono,
              cursor: 'pointer',
            }}
          >
            {copied ? <Check size={12} color="#81B29A" /> : <Copy size={12} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </header>

      {/* ── EXPANDED FOLIO DOCUMENT BODY ── */}
      <main
        id="workspace-folio-content"
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          padding: '28px 36px',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            maxWidth: '920px',
            margin: '0 auto',
            lineHeight: 1.65,
            fontSize: '13.5px',
            fontFamily: tokens.fontSans,
          }}
        >
          {/* Document Header Card */}
          <div
            style={{
              padding: '16px 20px',
              marginBottom: '24px',
              borderRadius: '8px',
              backgroundColor: tokens.bgElevated,
              border: `1px solid ${tokens.borderHairline}`,
              borderLeft: `4px solid ${tokens.accentBrass}`,
            }}
          >
            <div
              style={{
                fontSize: '10.5px',
                fontFamily: tokens.fontMono,
                color: tokens.accentBrass,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                marginBottom: '4px',
                fontWeight: 600,
              }}
            >
              Verified Specialist Artifact
            </div>
            <h1
              style={{
                margin: '0 0 6px 0',
                fontSize: '18px',
                fontWeight: 700,
                color: tokens.textPrimary,
                fontFamily: tokens.fontFolio,
              }}
            >
              {document.title}
            </h1>
            {document.subtitle && (
              <div
                style={{
                  fontSize: '12px',
                  color: tokens.textSecondary,
                  fontFamily: tokens.fontSans,
                }}
              >
                {document.subtitle}
              </div>
            )}
          </div>

          {/* Rendered Mathematical Derivation or Table */}
          <div
            className="folio-rich-body"
            style={{
              color: tokens.textPrimary,
            }}
            dangerouslySetInnerHTML={{
              __html: renderMarkdownWithMath(document.fullContent),
            }}
          />
        </div>
      </main>

      {/* ── FOOTER STATUS BAR ── */}
      <footer
        style={{
          height: '36px',
          padding: '0 24px',
          borderTop: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgSurface,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '11px',
          fontFamily: tokens.fontMono,
          color: tokens.textMuted,
          flexShrink: 0,
        }}
      >
        <span>Companion dialogue active in right flap • Local-first deterministic evaluation</span>
        <button
          onClick={onClose}
          style={{
            background: 'transparent',
            border: 'none',
            color: tokens.accentBrass,
            cursor: 'pointer',
            fontSize: '11px',
            fontFamily: tokens.fontMono,
            fontWeight: 600,
          }}
        >
          Close view [Esc]
        </button>
      </footer>
    </div>
  )
}
