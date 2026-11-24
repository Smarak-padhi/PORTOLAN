import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import {
  BookOpen,
  History,
  RotateCcw,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Save,
  Edit3,
  Eye,
  X,
  ChevronRight,
  ShieldAlert,
  Columns,
  Sparkles,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react'
import { marked } from 'marked'
import katex from 'katex'
import { FolioThemeTokens } from './telemetryCodexTokens.js'
import {
  WorkspaceRepositoryCard,
  formatGitBranch,
  computeRepositoryCardState,
  type WorkspaceRepositoryCardProps,
  type RepositoryCardStatus,
} from './WorkspaceRepositoryCard.js'
import {
  TaskComposer,
  validateTaskComposerInputs,
  mapTaskErrorCodeToSafeMessage,
  computeComposerStatus,
  type TaskComposerProps,
  type TaskComposerStatus,
  type TaskComposerValidationResult,
} from './TaskComposer.js'

export {
  WorkspaceRepositoryCard,
  formatGitBranch,
  computeRepositoryCardState,
  type WorkspaceRepositoryCardProps,
  type RepositoryCardStatus,
  TaskComposer,
  validateTaskComposerInputs,
  mapTaskErrorCodeToSafeMessage,
  computeComposerStatus,
  type TaskComposerProps,
  type TaskComposerStatus,
  type TaskComposerValidationResult,
}
import type {
  CanonicalVaultDocType,
  VaultDocumentRecord,
  VaultRevisionRecord,
  HandoffPreviewPayload,
  ExportHandoffBundleResult,
  ContinuityStatusResult,
  ActiveHandoffSummary,
  GetContinuityStatusInput,
  ContinuityDiffResult,
  ContinuityFileDiff,
  AcceptContinuationResult,
  DiscardContinuationResult,
  WorkspaceRepositoryStatusResult,
} from '../../../types.js'

export const CANONICAL_VAULT_DOC_TYPES: readonly CanonicalVaultDocType[] = [
  'PROJECT.md',
  'ARCHITECTURE.md',
  'DECISIONS.md',
  'PROGRESS.md',
  'NEXT_STEPS.md',
  'AGENTS.md',
  'HANDOFF.md',
] as const

export interface ProjectMemoryVaultProps {
  readonly projectNodeId: string
  readonly projectTitle: string
  readonly tokens: FolioThemeTokens
  /** Optional AI proposal source for uncommitted draft display */
  readonly pendingAiProposal?: {
    readonly docType: CanonicalVaultDocType
    readonly proposedContent: string
    readonly proposalSummary: string
  } | null
  readonly onClearAiProposal?: () => void
}

/**
 * Strict tag and attribute allowlists for rendered Markdown and KaTeX output.
 * Ensures executable scripts, event handlers, iframes, and dangerous URIs are completely stripped.
 */
const ALLOWED_TAGS = new Set([
  'a', 'b', 'blockquote', 'br', 'code', 'dd', 'del', 'div', 'dl', 'dt',
  'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'input',
  'li', 'ol', 'p', 'pre', 's', 'span', 'strong', 'sub', 'sup',
  'table', 'tbody', 'td', 'th', 'thead', 'tr', 'ul',
  // KaTeX SVG rendering elements
  'svg', 'path',
])

const ALLOWED_ATTRIBUTES: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ['a', new Set(['href', 'title', 'target', 'rel', 'class', 'style', 'id'])],
  ['img', new Set(['src', 'alt', 'title', 'width', 'height', 'class', 'style', 'id'])],
  ['input', new Set(['type', 'checked', 'disabled', 'class', 'id'])],
  ['td', new Set(['align', 'colspan', 'rowspan', 'class', 'style', 'id'])],
  ['th', new Set(['align', 'colspan', 'rowspan', 'class', 'style', 'id'])],
  ['div', new Set(['class', 'style', 'id'])],
  ['span', new Set(['class', 'style', 'id', 'aria-hidden'])],
  ['svg', new Set(['class', 'style', 'id', 'width', 'height', 'viewbox', 'preserveaspectratio', 'aria-hidden', 'focusable', 'role'])],
  ['path', new Set(['d', 'fill', 'stroke', 'class', 'id'])],
  ['*', new Set(['class', 'style', 'id'])],
])

/**
 * Validates that a URL does not contain dangerous protocols like javascript:, vbscript:, or data: (except safe data:image).
 */
export function isSafeUrl(url: string, allowDataImage = false): boolean {
  if (!url) return false
  // Decode numeric/hex entities and strip control chars before protocol check
  const decoded = url
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/[\x00-\x20\x7F-\x9F]+/g, '')
  if (/^(?:javascript|vbscript):/i.test(decoded)) return false
  if (/^data:/i.test(decoded)) {
    if (allowDataImage && /^data:image\/(?:png|jpeg|jpg|gif|webp|svg\+xml);base64,/i.test(decoded)) {
      return true
    }
    return false
  }
  return true
}

/**
 * Robust HTML sanitizer for rendered Markdown and KaTeX output.
 * Uses DOMParser in browser/Electron runtimes to traverse and clean the DOM against a strict
 * tag and attribute allowlist, with a deterministic AST-level fallback for headless Node environments.
 */
export function sanitizeHtml(rawHtml: string): string {
  if (!rawHtml) return ''

  // 1. Browser / Electron runtime with full DOMParser
  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser()
    const doc = parser.parseFromString(rawHtml, 'text/html')

    const cleanNode = (node: Node) => {
      const toRemove: Node[] = []
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === 1) {
          // Element node
          const el = child as Element
          const tag = el.tagName.toLowerCase()
          if (!ALLOWED_TAGS.has(tag)) {
            toRemove.push(el)
          } else {
            const tagAllowed = ALLOWED_ATTRIBUTES.get(tag)
            const globalAllowed = ALLOWED_ATTRIBUTES.get('*')

            for (const attr of Array.from(el.attributes)) {
              const attrName = attr.name.toLowerCase()
              // Disallow all event handlers
              if (attrName.startsWith('on')) {
                el.removeAttribute(attr.name)
                continue
              }
              const isAttrAllowed =
                (tagAllowed && tagAllowed.has(attrName)) ||
                (globalAllowed && globalAllowed.has(attrName))
              if (!isAttrAllowed) {
                el.removeAttribute(attr.name)
                continue
              }
              if (attrName === 'href') {
                if (!isSafeUrl(attr.value, false)) {
                  el.setAttribute('href', '#')
                }
              } else if (attrName === 'src') {
                if (!isSafeUrl(attr.value, true)) {
                  el.removeAttribute('src')
                }
              }
            }
            cleanNode(el)
          }
        } else if (child.nodeType === 8) {
          // HTML comment node: strip completely
          toRemove.push(child)
        }
      }
      for (const el of toRemove) {
        el.parentElement?.removeChild(el)
      }
    }

    cleanNode(doc.body)
    return doc.body.innerHTML
  }

  // 2. Headless fallback for Node/Vitest environments where DOMParser is undefined
  const text = rawHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<\/?(?:iframe|object|embed|applet)\b[^>]*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')

  const tagRegex = /<\/?([a-zA-Z0-9:-]+)((?:\s+[^>]*)?)\/?>/g
  return text.replace(tagRegex, (match, tagName, attrsStr) => {
    const tag = tagName.toLowerCase()
    if (!ALLOWED_TAGS.has(tag)) {
      return ''
    }
    const isClosing = match.startsWith('</')
    if (isClosing) {
      return `</${tag}>`
    }

    const selfClosing = match.endsWith('/>') ? ' />' : ''
    const tagAllowed = ALLOWED_ATTRIBUTES.get(tag)
    const globalAllowed = ALLOWED_ATTRIBUTES.get('*')

    let sanitizedAttrs = ''
    const attrRegex = /([a-zA-Z0-9:-]+)(?:\s*=\s*(?:'([^']*)'|"([^"]*)"|([^\s>]+)))?/g
    let attrMatch: RegExpExecArray | null
    while ((attrMatch = attrRegex.exec(attrsStr)) !== null) {
      const attrName = attrMatch[1].toLowerCase()
      const rawVal =
        attrMatch[2] !== undefined
          ? attrMatch[2]
          : attrMatch[3] !== undefined
            ? attrMatch[3]
            : attrMatch[4] !== undefined
              ? attrMatch[4]
              : ''

      if (attrName.startsWith('on')) {
        continue
      }
      const isAllowed =
        (tagAllowed && tagAllowed.has(attrName)) ||
        (globalAllowed && globalAllowed.has(attrName))
      if (!isAllowed) {
        continue
      }

      let safeVal = rawVal
      if (attrName === 'href') {
        if (!isSafeUrl(rawVal, false)) {
          safeVal = '#'
        }
      } else if (attrName === 'src') {
        if (!isSafeUrl(rawVal, true)) {
          continue
        }
      }
      sanitizedAttrs += ` ${attrName}="${safeVal.replace(/"/g, '&quot;')}"`
    }

    return `<${tag}${sanitizedAttrs}${selfClosing}>`
  })
}

/**
 * Secure Markdown + KaTeX rendering with HTML entity escaping on fallbacks.
 */
export function renderVaultMarkdownWithMath(markdownText: string): string {
  if (!markdownText) return ''
  const mathPlaceholders: { token: string; html: string }[] = []
  let tokenCounter = 0

  // 1. Display math blocks: $$ ... $$
  let processed = markdownText.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
    const token = `KATEXVAULTBLOCK${tokenCounter++}TOKEN`
    try {
      const html = katex.renderToString(tex.trim(), { displayMode: true, throwOnError: false })
      mathPlaceholders.push({
        token,
        html: `<div class="katex-display-math" style="margin: 14px 0; overflow-x: auto; text-align: center; padding: 6px 0;">${html}</div>`,
      })
    } catch {
      const escaped = tex.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      mathPlaceholders.push({ token, html: `<code>$$${escaped}$$</code>` })
    }
    return token
  })

  // 2. Inline math expressions: $ ... $
  processed = processed.replace(/(^|[^\\])\$([^\$\n]+?)\$/g, (_, prefix, tex) => {
    const token = `KATEXVAULTINLINE${tokenCounter++}TOKEN`
    try {
      const html = katex.renderToString(tex.trim(), { displayMode: false, throwOnError: false })
      mathPlaceholders.push({
        token,
        html: `<span class="katex-inline-math" style="padding: 0 2px;">${html}</span>`,
      })
    } catch {
      const escaped = tex.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      mathPlaceholders.push({ token, html: `<code>$${escaped}$</code>` })
    }
    return `${prefix}${token}`
  })

  // 3. Configure marked custom renderer to eliminate raw dangerous HTML & enforce safe link protocols
  const renderer = new marked.Renderer()
  renderer.html = function ({ text }: any): string {
    // Preserve internal math placeholder tokens for KaTeX restoration
    if (text.includes('KATEXVAULTBLOCK') || text.includes('KATEXVAULTINLINE')) {
      return text
    }
    // Strip scripts and dangerous tags completely
    return text
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<\/?(?:iframe|object|embed|applet)\b[^>]*>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
  }
  renderer.link = function ({ href, title, tokens }: any): string {
    const text = this.parser.parseInline(tokens)
    const cleanHref = isSafeUrl(href, false) ? href : '#'
    const titleAttr = title ? ` title="${title.replace(/"/g, '&quot;')}"` : ''
    return `<a href="${cleanHref}"${titleAttr} rel="noopener noreferrer">${text}</a>`
  }
  renderer.image = function ({ href, title, text }: any): string {
    const cleanSrc = isSafeUrl(href, true) ? href : ''
    if (!cleanSrc) return ''
    const titleAttr = title ? ` title="${title.replace(/"/g, '&quot;')}"` : ''
    return `<img src="${cleanSrc}" alt="${text.replace(/"/g, '&quot;')}"${titleAttr} />`
  }

  // 4. Parse Markdown using marked
  let html = ''
  try {
    html = marked.parse(processed, { async: false, breaks: true, renderer }) as string
  } catch {
    html = processed.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  }

  // 5. Restore math placeholders safely
  for (const { token, html: mathHtml } of mathPlaceholders) {
    html = html.split(token).join(mathHtml)
  }

  // 6. Comprehensive Allowlist Sanitization
  return sanitizeHtml(html)
}

/**
 * Computes a line-by-line diff between two strings.
 */
export function computeLineDiff(original: string, modified: string): readonly { type: 'SAME' | 'ADD' | 'DEL'; line: string }[] {
  const origLines = original.split(/\r?\n/)
  const modLines = modified.split(/\r?\n/)
  const diff: { type: 'SAME' | 'ADD' | 'DEL'; line: string }[] = []

  let i = 0
  let j = 0

  while (i < origLines.length || j < modLines.length) {
    if (i < origLines.length && j < modLines.length && origLines[i] === modLines[j]) {
      diff.push({ type: 'SAME', line: origLines[i] })
      i++
      j++
    } else {
      // Lookahead matching
      let matchFound = false
      for (let look = 1; look < 5; look++) {
        if (i + look < origLines.length && origLines[i + look] === modLines[j]) {
          for (let k = 0; k < look; k++) {
            diff.push({ type: 'DEL', line: origLines[i + k] })
          }
          i += look
          matchFound = true
          break
        }
        if (j + look < modLines.length && origLines[i] === modLines[j + look]) {
          for (let k = 0; k < look; k++) {
            diff.push({ type: 'ADD', line: modLines[j + k] })
          }
          j += look
          matchFound = true
          break
        }
      }
      if (!matchFound) {
        if (i < origLines.length) {
          diff.push({ type: 'DEL', line: origLines[i] })
          i++
        }
        if (j < modLines.length) {
          diff.push({ type: 'ADD', line: modLines[j] })
          j++
        }
      }
    }
  }

  return diff
}

export type ContinuityBadgeState =
  | 'Unavailable'
  | 'Drifted'
  | 'Verified Return'
  | 'Exported'
  | 'Attention'
  | 'Ready'

export function computeContinuityBadgeState(
  status: ContinuityStatusResult | null | undefined
): ContinuityBadgeState {
  if (!status) return 'Unavailable'
  if (status.activeHandoff?.isDrifted) return 'Drifted'
  if (status.activeHandoff?.hasReceipt) return 'Verified Return'
  if (status.hasActiveHandoff) return 'Exported'
  if (!status.workingTreeClean || (status.warnings && status.warnings.length > 0) || !status.isEligible) {
    return 'Attention'
  }
  return 'Ready'
}

export interface ContinuityBadgeProps {
  readonly status: ContinuityStatusResult | null | undefined
  readonly isLoading?: boolean
  readonly onClick: () => void
  readonly tokens: FolioThemeTokens
}

export function ContinuityBadge({ status, isLoading, onClick, tokens }: ContinuityBadgeProps) {
  const badgeState = computeContinuityBadgeState(status)

  const config = useMemo(() => {
    switch (badgeState) {
      case 'Ready':
        return {
          label: 'Ready',
          dotColor: '#81B29A',
          bgColor: 'rgba(129, 178, 154, 0.12)',
          borderColor: 'rgba(129, 178, 154, 0.35)',
          textColor: '#81B29A',
          description: 'Repository is eligible for handoff with a clean worktree',
        }
      case 'Attention':
        return {
          label: 'Attention',
          dotColor: '#E0A96D',
          bgColor: 'rgba(224, 169, 109, 0.12)',
          borderColor: 'rgba(224, 169, 109, 0.35)',
          textColor: '#E0A96D',
          description: status?.warnings?.[0] || 'Dirty worktree or actionable repository warning',
        }
      case 'Exported':
        return {
          label: 'Exported',
          dotColor: '#6BA4B8',
          bgColor: 'rgba(107, 164, 184, 0.15)',
          borderColor: 'rgba(107, 164, 184, 0.4)',
          textColor: '#6BA4B8',
          description: `Active handoff ${status?.activeHandoff?.manifestId || ''} awaiting return`,
        }
      case 'Drifted':
        return {
          label: 'Drifted',
          dotColor: '#FF5A5F',
          bgColor: 'rgba(255, 90, 95, 0.15)',
          borderColor: '#FF5A5F',
          textColor: '#FF5A5F',
          description: 'Working tree HEAD has drifted from handoff baseline',
        }
      case 'Verified Return':
        return {
          label: 'Verified Return',
          dotColor: '#81B29A',
          bgColor: 'rgba(129, 178, 154, 0.18)',
          borderColor: '#81B29A',
          textColor: '#81B29A',
          description: 'Reconciliation receipt issued; awaiting manual owner acceptance',
        }
      case 'Unavailable':
      default:
        return {
          label: 'Unavailable',
          dotColor: tokens.textMuted,
          bgColor: tokens.bgElevated,
          borderColor: tokens.borderHairline,
          textColor: tokens.textMuted,
          description: 'Continuity status unavailable',
        }
    }
  }, [badgeState, status, tokens])

  return (
    <button
      id="btn-continuity-status-badge"
      onClick={onClick}
      title={`Continuity Status: ${config.label} — ${config.description}`}
      aria-label={`Continuity status: ${config.label}`}
      style={{
        padding: '3px 8px',
        backgroundColor: config.bgColor,
        border: `1px solid ${config.borderColor}`,
        borderRadius: '12px',
        fontSize: '10.5px',
        fontFamily: tokens.fontMono,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        fontWeight: 600,
        color: config.textColor,
        transition: 'all 0.15s ease',
      }}
    >
      <span
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          backgroundColor: config.dotColor,
          display: 'inline-block',
        }}
      />
      <span>{isLoading ? 'Checking...' : config.label}</span>
    </button>
  )
}

export type DiffLineType = 'addition' | 'deletion' | 'header' | 'context'

export function classifyDiffLine(line: string): DiffLineType {
  if (line.startsWith('+++') || line.startsWith('---')) return 'context'
  if (line.startsWith('+')) return 'addition'
  if (line.startsWith('-')) return 'deletion'
  if (line.startsWith('@@')) return 'header'
  return 'context'
}

export interface ContinuationAcceptanceEvaluation {
  readonly acceptable: boolean
  readonly reason?: string
}

export function evaluateContinuationAcceptance(options: {
  readonly status: ContinuityStatusResult | null | undefined
  readonly diffResult: ContinuityDiffResult | null | undefined
  readonly hasAcknowledgedReview: boolean
  readonly isDecisionPending?: boolean
  readonly isDiffLoading?: boolean
}): ContinuationAcceptanceEvaluation {
  if (options.isDecisionPending) {
    return { acceptable: false, reason: 'Decision is currently being processed.' }
  }
  if (options.isDiffLoading) {
    return { acceptable: false, reason: 'Diff is loading.' }
  }
  const activeHandoff =
    options.status?.activeHandoff ??
    (typeof options.status?.hasActiveHandoff === 'object'
      ? (options.status.hasActiveHandoff as any)
      : undefined)
  if (!activeHandoff) {
    return { acceptable: false, reason: 'No active handoff.' }
  }
  if (!activeHandoff.hasReceipt || !activeHandoff.receiptId) {
    return { acceptable: false, reason: 'Machine-verified continuity receipt is required before acceptance.' }
  }
  if (activeHandoff.isDrifted) {
    return { acceptable: false, reason: 'Working tree HEAD has drifted from handoff baseline. Acceptance disabled.' }
  }
  if (!options.diffResult || !options.diffResult.success) {
    return { acceptable: false, reason: 'Diff must be successfully loaded before acceptance.' }
  }
  if (!options.diffResult.isVerifiedSnapshot) {
    return { acceptable: false, reason: 'Returned changes do not match verified snapshot. Acceptance disabled.' }
  }
  if (options.diffResult.requiresReverification) {
    return { acceptable: false, reason: 'Receipt requires re-verification. Acceptance disabled.' }
  }
  if (options.diffResult.isAggregateTruncated) {
    return { acceptable: false, reason: 'Aggregate diff exceeds 1 MB limit. Incomplete diff cannot be accepted.' }
  }
  const hasTruncatedFile = options.diffResult.files.some((f) => f.isTruncated)
  if (hasTruncatedFile) {
    return { acceptable: false, reason: 'One or more file diffs are truncated. Incomplete diff cannot be accepted.' }
  }
  if (!options.hasAcknowledgedReview) {
    return { acceptable: false, reason: 'Explicit owner review acknowledgment is required.' }
  }
  return { acceptable: true }
}

export interface ContinuityDiffViewerProps {
  readonly diffResult: ContinuityDiffResult
  readonly tokens: FolioThemeTokens
}

export function ContinuityDiffViewer({ diffResult, tokens }: ContinuityDiffViewerProps) {
  return (
    <div
      id="continuity-diff-viewer"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        marginTop: '6px',
      }}
    >
      {/* Aggregate Truncation Warning */}
      {diffResult.isAggregateTruncated && (
        <div
          id="continuity-aggregate-truncation-alert"
          style={{
            backgroundColor: 'rgba(255, 90, 95, 0.12)',
            border: '1px solid #FF5A5F',
            borderRadius: '4px',
            padding: '8px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '11px',
            color: '#FF5A5F',
            fontFamily: tokens.fontMono,
          }}
        >
          <AlertTriangle size={15} color="#FF5A5F" />
          <span>
            AGGREGATE DIFF TRUNCATED: Diff exceeds the 1 MB aggregate ceiling. Acceptance is blocked because incomplete diffs cannot be safely verified.
          </span>
        </div>
      )}

      {/* Unverified Snapshot Warning */}
      {!diffResult.isVerifiedSnapshot && (
        <div
          id="continuity-unverified-snapshot-alert"
          style={{
            backgroundColor: 'rgba(255, 90, 95, 0.12)',
            border: '1px solid #FF5A5F',
            borderRadius: '4px',
            padding: '8px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '11px',
            color: '#FF5A5F',
            fontFamily: tokens.fontMono,
          }}
        >
          <AlertTriangle size={15} color="#FF5A5F" />
          <span>
            SNAPSHOT MISMATCH: Live worktree changes do not match the verified snapshot digest. Acceptance is blocked.
          </span>
        </div>
      )}

      {/* Requires Re-verification Warning */}
      {diffResult.requiresReverification && (
        <div
          id="continuity-reverification-alert"
          style={{
            backgroundColor: 'rgba(224, 169, 109, 0.12)',
            border: '1px solid #E0A96D',
            borderRadius: '4px',
            padding: '8px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '11px',
            color: '#E0A96D',
            fontFamily: tokens.fontMono,
          }}
        >
          <AlertTriangle size={15} color="#E0A96D" />
          <span>
            RE-VERIFICATION REQUIRED: This receipt predates cryptographic snapshot binding. Re-run reconciliation to issue a verified snapshot digest before accepting.
          </span>
        </div>
      )}

      {/* File Diff Count & Summary */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '11px',
          fontFamily: tokens.fontMono,
          color: tokens.textSecondary,
        }}
      >
        <span>
          Files Changed: <strong style={{ color: tokens.textPrimary }}>{diffResult.totalFilesCount}</strong>
        </span>
        {diffResult.snapshotDigest && (
          <span style={{ fontSize: '10px', color: tokens.textMuted }}>
            Snapshot: {diffResult.snapshotDigest.slice(0, 16)}...
          </span>
        )}
      </div>

      {/* Files List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {diffResult.files.map((file, fileIdx) => (
          <div
            key={file.path}
            id={`continuity-file-diff-${fileIdx}`}
            style={{
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${file.isTruncated ? '#FF5A5F' : tokens.borderHairline}`,
              borderRadius: '4px',
              overflow: 'hidden',
            }}
          >
            {/* File Header */}
            <div
              style={{
                backgroundColor: tokens.bgMain,
                padding: '6px 10px',
                borderBottom: `1px solid ${tokens.borderHairline}`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '11px',
                fontFamily: tokens.fontMono,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontWeight: 600, color: tokens.textPrimary }}>{file.path}</span>
                <span
                  style={{
                    padding: '1px 6px',
                    borderRadius: '3px',
                    fontSize: '9.5px',
                    fontWeight: 700,
                    backgroundColor:
                      file.status === 'ADDED'
                        ? 'rgba(129, 178, 154, 0.2)'
                        : file.status === 'DELETED'
                        ? 'rgba(255, 90, 95, 0.2)'
                        : file.status === 'MODIFIED'
                        ? 'rgba(107, 164, 184, 0.2)'
                        : 'rgba(224, 169, 109, 0.2)',
                    color:
                      file.status === 'ADDED'
                        ? '#81B29A'
                        : file.status === 'DELETED'
                        ? '#FF5A5F'
                        : file.status === 'MODIFIED'
                        ? '#6BA4B8'
                        : '#E0A96D',
                  }}
                >
                  {file.status}
                </span>
                {file.isBinary && (
                  <span
                    style={{
                      padding: '1px 6px',
                      borderRadius: '3px',
                      fontSize: '9.5px',
                      fontWeight: 700,
                      backgroundColor: 'rgba(224, 169, 109, 0.2)',
                      color: '#E0A96D',
                    }}
                  >
                    BINARY FILE
                  </span>
                )}
                {file.isTruncated && (
                  <span
                    style={{
                      padding: '1px 6px',
                      borderRadius: '3px',
                      fontSize: '9.5px',
                      fontWeight: 700,
                      backgroundColor: 'rgba(255, 90, 95, 0.2)',
                      color: '#FF5A5F',
                    }}
                  >
                    TRUNCATED (&gt; 100 KB)
                  </span>
                )}
              </div>

              {(file.oldSizeBytes !== undefined || file.newSizeBytes !== undefined) && (
                <span style={{ fontSize: '10px', color: tokens.textMuted }}>
                  {file.oldSizeBytes !== undefined ? `${file.oldSizeBytes} B` : '0 B'} &rarr;{' '}
                  {file.newSizeBytes !== undefined ? `${file.newSizeBytes} B` : '0 B'}
                </span>
              )}
            </div>

            {/* File Diff Content (Safe Plain Text, zero dangerouslySetInnerHTML) */}
            {file.isBinary ? (
              <div
                style={{
                  padding: '12px',
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  color: tokens.textMuted,
                  fontStyle: 'italic',
                }}
              >
                Binary file contents cannot be displayed as text.
              </div>
            ) : file.diffText ? (
              <pre
                id={`continuity-diff-text-${fileIdx}`}
                style={{
                  margin: 0,
                  padding: '8px 10px',
                  maxHeight: '260px',
                  overflowY: 'auto',
                  overflowX: 'auto',
                  fontSize: '10.5px',
                  fontFamily: tokens.fontMono,
                  lineHeight: 1.45,
                  backgroundColor: tokens.bgElevated,
                  whiteSpace: 'pre',
                }}
              >
                {file.diffText.split('\n').map((line, lineIdx) => {
                  const type = classifyDiffLine(line)
                  const lineStyle: React.CSSProperties = {
                    display: 'block',
                    padding: '0 4px',
                    borderRadius: '2px',
                    color:
                      type === 'addition'
                        ? '#81B29A'
                        : type === 'deletion'
                        ? '#FF5A5F'
                        : type === 'header'
                        ? '#6BA4B8'
                        : tokens.textSecondary,
                    backgroundColor:
                      type === 'addition'
                        ? 'rgba(129, 178, 154, 0.08)'
                        : type === 'deletion'
                        ? 'rgba(255, 90, 95, 0.08)'
                        : type === 'header'
                        ? 'rgba(107, 164, 184, 0.08)'
                        : 'transparent',
                  }
                  return (
                    <span key={lineIdx} style={lineStyle}>
                      {line || ' '}
                    </span>
                  )
                })}
              </pre>
            ) : (
              <div
                style={{
                  padding: '8px 12px',
                  fontSize: '10.5px',
                  fontFamily: tokens.fontMono,
                  color: tokens.textMuted,
                }}
              >
                (No text diff content)
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export interface ContinuityModalProps {
  readonly isOpen: boolean
  readonly onClose: () => void
  readonly projectNodeId: string
  readonly projectTitle: string
  readonly tokens: FolioThemeTokens
  readonly status: ContinuityStatusResult | null
  readonly isStatusLoading: boolean
  readonly onRefreshStatus: () => Promise<void>
  readonly targetProvider: 'freebuff' | 'codebuff'
  readonly onSetTargetProvider: (p: 'freebuff' | 'codebuff') => void
  readonly isPreparingHandoff: boolean
  readonly isExportingHandoff: boolean
  readonly handoffPreview: HandoffPreviewPayload | null
  readonly handoffExportResult: ExportHandoffBundleResult | null
  readonly handoffError: string | null
  readonly onPreparePreview: () => Promise<void>
  readonly onApproveAndExport: () => Promise<void>
  readonly onClearPreview: () => void
}

export function ContinuityModal({
  isOpen,
  onClose,
  projectNodeId,
  projectTitle,
  tokens,
  status,
  isStatusLoading,
  onRefreshStatus,
  targetProvider,
  onSetTargetProvider,
  isPreparingHandoff,
  isExportingHandoff,
  handoffPreview,
  handoffExportResult,
  handoffError,
  onPreparePreview,
  onApproveAndExport,
  onClearPreview,
}: ContinuityModalProps) {
  const [hasCopiedSnippet, setHasCopiedSnippet] = useState<boolean>(false)
  const [diffResult, setDiffResult] = useState<ContinuityDiffResult | null>(null)
  const [isDiffLoading, setIsDiffLoading] = useState<boolean>(false)
  const [diffError, setDiffError] = useState<string | null>(null)
  const [hasAcknowledgedReview, setHasAcknowledgedReview] = useState<boolean>(false)
  const [isDecisionPending, setIsDecisionPending] = useState<boolean>(false)
  const [decisionResult, setDecisionResult] = useState<
    | {
        type: 'ACCEPTED' | 'DISCARDED'
        decidedAt: string
        message: string
        codeApplied: false
      }
    | null
  >(null)
  const [decisionError, setDecisionError] = useState<string | null>(null)

  // Track active request ID to ignore stale out-of-order responses
  const activeDiffRequestIdRef = useRef<number>(0)

  // Reset diff & review state when projectNodeId or active handoff changes
  useEffect(() => {
    setDiffResult(null)
    setDiffError(null)
    setHasAcknowledgedReview(false)
    setDecisionResult(null)
    setDecisionError(null)
  }, [projectNodeId, status?.activeHandoff?.manifestId])

  const handleFetchDiff = useCallback(async () => {
    const manifestId = status?.activeHandoff?.manifestId
    if (!manifestId) return

    const bridge = window.gravitasDesktop
    if (!bridge || !bridge.getContinuityDiff) {
      setDiffError('Diff service unavailable on desktop bridge.')
      return
    }

    const requestId = ++activeDiffRequestIdRef.current
    setIsDiffLoading(true)
    setDiffError(null)
    setHasAcknowledgedReview(false)

    try {
      const res = await bridge.getContinuityDiff({ projectNodeId, manifestId })
      if (activeDiffRequestIdRef.current === requestId) {
        setDiffResult(res)
        if (!res.success && res.error) {
          setDiffError(res.error)
        }
      }
    } catch (err: any) {
      if (activeDiffRequestIdRef.current === requestId) {
        setDiffError(err?.message || 'Failed to retrieve diff.')
        setDiffResult(null)
      }
    } finally {
      if (activeDiffRequestIdRef.current === requestId) {
        setIsDiffLoading(false)
      }
    }
  }, [projectNodeId, status?.activeHandoff?.manifestId])

  // Auto-fetch diff when active handoff has a receipt and modal is open
  useEffect(() => {
    if (isOpen && status?.activeHandoff?.hasReceipt && !diffResult && !isDiffLoading && !decisionResult) {
      handleFetchDiff()
    }
  }, [isOpen, status?.activeHandoff?.hasReceipt, diffResult, isDiffLoading, decisionResult, handleFetchDiff])

  const acceptanceEval = useMemo(() => {
    return evaluateContinuationAcceptance({
      status,
      diffResult,
      hasAcknowledgedReview,
      isDecisionPending,
      isDiffLoading,
    })
  }, [status, diffResult, hasAcknowledgedReview, isDecisionPending, isDiffLoading])

  const handleAccept = useCallback(async () => {
    const activeHandoff = status?.activeHandoff
    if (!activeHandoff || !activeHandoff.receiptId) return

    const evaluation = evaluateContinuationAcceptance({
      status,
      diffResult,
      hasAcknowledgedReview,
      isDecisionPending,
      isDiffLoading,
    })
    if (!evaluation.acceptable) {
      setDecisionError(evaluation.reason || 'Cannot accept continuation.')
      return
    }

    const bridge = window.gravitasDesktop
    if (!bridge || !bridge.acceptContinuation) {
      setDecisionError('Accept service unavailable on desktop bridge.')
      return
    }

    setIsDecisionPending(true)
    setDecisionError(null)

    try {
      const res = await bridge.acceptContinuation({
        projectNodeId,
        manifestId: activeHandoff.manifestId,
        receiptId: activeHandoff.receiptId,
      })
      setDecisionResult({
        type: 'ACCEPTED',
        decidedAt: res.decidedAt,
        message: res.message,
        codeApplied: res.codeApplied, // strictly false
      })
      setHasAcknowledgedReview(false)
      await onRefreshStatus()
    } catch (err: any) {
      setDecisionError(err?.message || 'Failed to accept continuation.')
    } finally {
      setIsDecisionPending(false)
    }
  }, [projectNodeId, status, diffResult, hasAcknowledgedReview, isDecisionPending, isDiffLoading, onRefreshStatus])

  const handleDiscard = useCallback(async () => {
    const activeHandoff = status?.activeHandoff
    if (!activeHandoff) return

    const bridge = window.gravitasDesktop
    if (!bridge || !bridge.discardContinuation) {
      setDecisionError('Discard service unavailable on desktop bridge.')
      return
    }

    setIsDecisionPending(true)
    setDecisionError(null)

    try {
      const res = await bridge.discardContinuation({
        projectNodeId,
        manifestId: activeHandoff.manifestId,
        receiptId: activeHandoff.receiptId,
      })
      setDecisionResult({
        type: 'DISCARDED',
        decidedAt: res.decidedAt,
        message: res.message,
        codeApplied: res.codeApplied, // strictly false
      })
      setDiffResult(null)
      setHasAcknowledgedReview(false)
      await onRefreshStatus()
    } catch (err: any) {
      setDecisionError(err?.message || 'Failed to discard continuation.')
    } finally {
      setIsDecisionPending(false)
    }
  }, [projectNodeId, status, onRefreshStatus])

  // Keyboard accessibility: Escape key closes modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const handleCopySnippet = useCallback(async (snippet: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(snippet)
        setHasCopiedSnippet(true)
        setTimeout(() => setHasCopiedSnippet(false), 2500)
      }
    } catch {
      // Fallback
    }
  }, [])

  if (!isOpen) return null

  return (
    <div
      id="vault-handoff-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="continuity-modal-title"
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 130,
        padding: '24px',
      }}
    >
      <div
        style={{
          backgroundColor: tokens.bgElevated,
          border: `1px solid ${tokens.accentBrass}`,
          borderRadius: '8px',
          padding: '20px 24px',
          maxWidth: '740px',
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 8px 36px rgba(0,0,0,0.8)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        {/* Modal Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '18px' }}>🤝</span>
            <div>
              <span
                id="continuity-modal-title"
                style={{ fontSize: '14px', fontWeight: 700, fontFamily: tokens.fontSans, color: tokens.textPrimary }}
              >
                Multi-Agent Continuity Console
              </span>
              <div style={{ fontSize: '10.5px', fontFamily: tokens.fontMono, color: tokens.accentBrass }}>
                Mode B: Assisted Fallback — Human-Supervised Local Handoff
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ContinuityBadge status={status} isLoading={isStatusLoading} onClick={onRefreshStatus} tokens={tokens} />
            <button
              id="btn-handoff-close-x"
              onClick={onClose}
              aria-label="Close Continuity modal"
              style={{
                background: 'transparent',
                border: 'none',
                color: tokens.textSecondary,
                cursor: 'pointer',
                padding: '4px',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Human-Controlled Workflow Sequence & Isolation Notice */}
        <div
          style={{
            backgroundColor: tokens.bgSurface,
            border: `1px solid ${tokens.borderHairline}`,
            borderRadius: '6px',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          {/* Step Sequence */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '10.5px',
              fontFamily: tokens.fontMono,
              color: tokens.textMuted,
              paddingBottom: '6px',
              borderBottom: `1px solid ${tokens.borderHairline}`,
            }}
          >
            <span style={{ color: !handoffPreview && !handoffExportResult ? tokens.accentBrass : tokens.textPrimary, fontWeight: !handoffPreview && !handoffExportResult ? 700 : 500 }}>
              1. Review Context
            </span>
            <ChevronRight size={12} />
            <span style={{ color: handoffPreview && !handoffExportResult ? tokens.accentBrass : tokens.textPrimary, fontWeight: handoffPreview && !handoffExportResult ? 700 : 500 }}>
              2. Export Bundle
            </span>
            <ChevronRight size={12} />
            <span style={{ color: handoffExportResult ? tokens.accentBrass : tokens.textPrimary, fontWeight: handoffExportResult ? 700 : 500 }}>
              3. Run Manually
            </span>
            <ChevronRight size={12} />
            <span style={{ color: status?.activeHandoff?.hasReceipt ? '#81B29A' : tokens.textMuted }}>
              4. Reconcile Return
            </span>
          </div>

          {/* Prominent Isolation Notice */}
          <div
            style={{
              fontSize: '10px',
              fontFamily: tokens.fontMono,
              color: tokens.textMuted,
              lineHeight: 1.45,
            }}
          >
            <strong style={{ color: '#E0A96D' }}>⚠️ ISOLATION NOTICE:</strong> GRAVITAS prepares a controlled,
            redacted handoff bundle but does <strong style={{ color: tokens.textPrimary }}>NOT</strong> automatically
            launch, authenticate, or operate an external AI agent. Run the external agent manually in an isolated
            terminal or container. Machine verification does not imply owner acceptance.
          </div>
        </div>

        {/* Repository Status & Eligibility Card */}
        <div
          id="continuity-repository-status"
          style={{
            backgroundColor: tokens.bgSurface,
            border: `1px solid ${tokens.borderHairline}`,
            borderRadius: '6px',
            padding: '10px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                fontFamily: tokens.fontSans,
                color: tokens.textSecondary,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}
            >
              Repository Status & Context
            </span>
            <button
              id="btn-continuity-refresh"
              onClick={onRefreshStatus}
              disabled={isStatusLoading}
              title="Refresh Git & Continuity Status"
              style={{
                padding: '2px 8px',
                backgroundColor: 'transparent',
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '4px',
                fontSize: '10px',
                fontFamily: tokens.fontMono,
                color: tokens.textMuted,
                cursor: isStatusLoading ? 'default' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <RefreshCw size={11} className={isStatusLoading ? 'animate-spin' : ''} />
              <span>{isStatusLoading ? 'Checking...' : 'Refresh Status'}</span>
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '8px',
              fontSize: '10.5px',
              fontFamily: tokens.fontMono,
            }}
          >
            <div>
              <div style={{ color: tokens.textMuted, fontSize: '9.5px' }}>ELIGIBILITY</div>
              <div style={{ color: status?.isEligible ? '#81B29A' : '#FF5A5F', fontWeight: 600 }}>
                {status ? (status.isEligible ? '✔ Eligible' : '✖ Ineligible') : 'Checking...'}
              </div>
            </div>
            <div>
              <div style={{ color: tokens.textMuted, fontSize: '9.5px' }}>GIT BRANCH</div>
              <div style={{ color: tokens.textPrimary, fontWeight: 600 }}>
                {status?.activeBranch || '—'}
              </div>
            </div>
            <div>
              <div style={{ color: tokens.textMuted, fontSize: '9.5px' }}>HEAD COMMIT</div>
              <div style={{ color: tokens.textPrimary, fontWeight: 600 }}>
                {status?.currentHeadSha ? status.currentHeadSha.slice(0, 10) : '—'}
              </div>
            </div>
            <div>
              <div style={{ color: tokens.textMuted, fontSize: '9.5px' }}>WORKTREE</div>
              <div style={{ color: status?.workingTreeClean ? '#81B29A' : '#E0A96D', fontWeight: 600 }}>
                {status
                  ? status.workingTreeClean
                    ? '✔ Clean'
                    : `● Dirty (${status.modifiedFilesCount} modified)`
                  : 'Checking...'}
              </div>
            </div>
          </div>

          {status && status.warnings && status.warnings.length > 0 && (
            <div
              style={{
                backgroundColor: 'rgba(224, 169, 109, 0.12)',
                border: '1px solid #E0A96D',
                borderRadius: '4px',
                padding: '6px 10px',
                fontSize: '10px',
                fontFamily: tokens.fontMono,
                color: '#E0A96D',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px',
              }}
            >
              {status.warnings.map((w, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertTriangle size={12} color="#E0A96D" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Handoff Card (if present) */}
        {status?.hasActiveHandoff && status.activeHandoff && (
          <div
            id="continuity-active-handoff"
            style={{
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${status.activeHandoff.isDrifted ? '#FF5A5F' : tokens.borderHairline}`,
              borderRadius: '6px',
              padding: '10px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  fontFamily: tokens.fontSans,
                  color: tokens.textSecondary,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Active Exported Handoff
              </span>
              <span
                style={{
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  color: tokens.accentBrass,
                  fontWeight: 600,
                }}
              >
                {status.activeHandoff.manifestId}
              </span>
            </div>

            {status.activeHandoff.isDrifted && (
              <div
                id="continuity-drift-alert"
                style={{
                  backgroundColor: 'rgba(255, 90, 95, 0.12)',
                  border: '1px solid #FF5A5F',
                  borderRadius: '4px',
                  padding: '6px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '10.5px',
                  color: '#FF5A5F',
                  fontFamily: tokens.fontMono,
                }}
              >
                <AlertTriangle size={14} color="#FF5A5F" />
                <span>
                  BASELINE DRIFT DETECTED: Working tree HEAD ({status.currentHeadSha.slice(0, 8)}) differs from handoff
                  baseline ({status.activeHandoff.headSha.slice(0, 8)}). Reconciliation will fail closed.
                </span>
              </div>
            )}

            {status.activeHandoff.hasReceipt && (
              <div
                id="continuity-receipt-alert"
                style={{
                  backgroundColor: 'rgba(129, 178, 154, 0.12)',
                  border: '1px solid #81B29A',
                  borderRadius: '4px',
                  padding: '6px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '10.5px',
                  color: '#81B29A',
                  fontFamily: tokens.fontMono,
                }}
              >
                <CheckCircle2 size={14} color="#81B29A" />
                <span>
                  CONTINUITY RECEIPT PRESENT: {status.activeHandoff.receiptId} (Machine-verified compliance. Awaiting
                  manual owner acceptance.)
                </span>
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: '8px',
                fontSize: '10.5px',
                fontFamily: tokens.fontMono,
              }}
            >
              <div>
                <div style={{ color: tokens.textMuted, fontSize: '9.5px' }}>EXPORTED AT</div>
                <div style={{ color: tokens.textPrimary }}>{status.activeHandoff.createdAt.slice(0, 19).replace('T', ' ')}</div>
              </div>
              <div>
                <div style={{ color: tokens.textMuted, fontSize: '9.5px' }}>PROVIDER</div>
                <div style={{ color: tokens.textPrimary, textTransform: 'capitalize' }}>
                  {status.activeHandoff.targetProvider}
                </div>
              </div>
              <div>
                <div style={{ color: tokens.textMuted, fontSize: '9.5px' }}>BASELINE HEAD</div>
                <div style={{ color: tokens.textPrimary }}>{status.activeHandoff.headSha.slice(0, 10)}</div>
              </div>
              <div>
                <div style={{ color: tokens.textMuted, fontSize: '9.5px' }}>MILESTONE</div>
                <div style={{ color: tokens.textPrimary }}>{status.activeHandoff.milestoneId}</div>
              </div>
            </div>

            <div>
              <span style={{ fontSize: '10px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                Authorized Allowed Paths:
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '3px' }}>
                {status.activeHandoff.allowedPaths.map((p) => (
                  <span
                    key={p}
                    style={{
                      padding: '2px 6px',
                      backgroundColor: tokens.bgMain,
                      border: `1px solid ${tokens.borderHairline}`,
                      borderRadius: '3px',
                      fontSize: '10px',
                      fontFamily: tokens.fontMono,
                      color: tokens.textPrimary,
                    }}
                  >
                    {p}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Return Review & Decision Section */}
        {status?.hasActiveHandoff && status.activeHandoff && (
          <div
            id="continuity-review-decision-section"
            style={{
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${tokens.borderHairline}`,
              borderRadius: '6px',
              padding: '12px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span
                style={{
                  fontSize: '11.5px',
                  fontWeight: 700,
                  fontFamily: tokens.fontSans,
                  color: tokens.textPrimary,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Returned Changes & Owner Acceptance Decision
              </span>
              <button
                id="btn-continuity-fetch-diff"
                onClick={handleFetchDiff}
                disabled={isDiffLoading || isDecisionPending}
                style={{
                  padding: '3px 10px',
                  backgroundColor: tokens.bgElevated,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  fontSize: '10.5px',
                  fontFamily: tokens.fontMono,
                  color: tokens.textPrimary,
                  cursor: isDiffLoading || isDecisionPending ? 'default' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <RefreshCw size={11} className={isDiffLoading ? 'animate-spin' : ''} />
                <span>{isDiffLoading ? 'Loading Diff...' : diffResult ? 'Refresh Diff' : 'Review Diff'}</span>
              </button>
            </div>

            {/* Decision Result Banner (if decision was just recorded) */}
            {decisionResult && (
              <div
                id="continuity-decision-result"
                style={{
                  backgroundColor:
                    decisionResult.type === 'ACCEPTED'
                      ? 'rgba(129, 178, 154, 0.12)'
                      : 'rgba(255, 90, 95, 0.12)',
                  border: `1px solid ${decisionResult.type === 'ACCEPTED' ? '#81B29A' : '#FF5A5F'}`,
                  borderRadius: '6px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2
                    size={16}
                    color={decisionResult.type === 'ACCEPTED' ? '#81B29A' : '#FF5A5F'}
                  />
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      fontFamily: tokens.fontSans,
                      color: decisionResult.type === 'ACCEPTED' ? '#81B29A' : '#FF5A5F',
                    }}
                  >
                    Continuation Decision Recorded: {decisionResult.type}
                  </span>
                </div>
                <div style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.textPrimary }}>
                  {decisionResult.message}
                </div>
                <div style={{ fontSize: '10.5px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                  Decided at: {decisionResult.decidedAt.slice(0, 19).replace('T', ' ')} | Code Applied: <strong>false</strong>
                </div>
                <div style={{ fontSize: '10px', color: tokens.textMuted, fontStyle: 'italic' }}>
                  Zero code was automatically merged or applied. The decision has been recorded in the trusted registry and the active receipt is consumed.
                </div>
              </div>
            )}

            {/* Diff Loading Spinner */}
            {isDiffLoading && (
              <div
                id="continuity-diff-loading-message"
                style={{
                  padding: '16px',
                  textAlign: 'center',
                  color: tokens.textSecondary,
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                }}
              >
                Computing length-prefixed worktree snapshot and safe diff...
              </div>
            )}

            {/* Diff Error Banner */}
            {diffError && (
              <div
                id="continuity-diff-error-banner"
                style={{
                  backgroundColor: 'rgba(255, 90, 95, 0.12)',
                  border: '1px solid #FF5A5F',
                  borderRadius: '4px',
                  padding: '8px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '11px',
                  color: '#FF5A5F',
                  fontFamily: tokens.fontMono,
                }}
              >
                <AlertTriangle size={15} color="#FF5A5F" />
                <span>{diffError}</span>
              </div>
            )}

            {/* Diff Viewer Component */}
            {diffResult && !isDiffLoading && (
              <ContinuityDiffViewer diffResult={diffResult} tokens={tokens} />
            )}

            {/* Decision Error Banner */}
            {decisionError && (
              <div
                id="continuity-decision-error-banner"
                style={{
                  backgroundColor: 'rgba(255, 90, 95, 0.12)',
                  border: '1px solid #FF5A5F',
                  borderRadius: '4px',
                  padding: '8px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '11px',
                  color: '#FF5A5F',
                  fontFamily: tokens.fontMono,
                }}
              >
                <AlertTriangle size={15} color="#FF5A5F" />
                <span>{decisionError}</span>
              </div>
            )}

            {/* Owner Acknowledgment Checkbox & Action Buttons */}
            {!decisionResult && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  marginTop: '4px',
                  paddingTop: '10px',
                  borderTop: `1px solid ${tokens.borderHairline}`,
                }}
              >
                {/* Acknowledgment Checkbox */}
                <label
                  htmlFor="continuity-review-ack-checkbox"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                    fontSize: '11px',
                    fontFamily: tokens.fontSans,
                    color: tokens.textPrimary,
                    cursor: 'pointer',
                    lineHeight: 1.4,
                  }}
                >
                  <input
                    id="continuity-review-ack-checkbox"
                    type="checkbox"
                    checked={hasAcknowledgedReview}
                    onChange={(e) => setHasAcknowledgedReview(e.target.checked)}
                    disabled={isDecisionPending}
                    style={{ marginTop: '2px', cursor: 'pointer' }}
                  />
                  <span>
                    I have reviewed the returned changes above and understand that accepting records owner approval in the trusted decision registry, but does <strong>NOT</strong> automatically apply or merge code into the workspace.
                  </span>
                </label>

                {/* Buttons Row */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', alignItems: 'center' }}>
                  {/* Discard Button */}
                  <button
                    id="btn-continuity-discard"
                    onClick={handleDiscard}
                    disabled={isDecisionPending}
                    style={{
                      padding: '6px 14px',
                      backgroundColor: 'transparent',
                      border: `1px solid #FF5A5F`,
                      borderRadius: '4px',
                      color: '#FF5A5F',
                      fontSize: '11px',
                      fontFamily: tokens.fontMono,
                      fontWeight: 600,
                      cursor: isDecisionPending ? 'default' : 'pointer',
                      opacity: isDecisionPending ? 0.6 : 1,
                    }}
                  >
                    {isDecisionPending ? 'Processing...' : 'Discard Continuation'}
                  </button>

                  {/* Accept Button */}
                  <button
                    id="btn-continuity-accept"
                    onClick={handleAccept}
                    disabled={!acceptanceEval.acceptable}
                    title={!acceptanceEval.acceptable ? acceptanceEval.reason : 'Accept continuation'}
                    style={{
                      padding: '6px 18px',
                      backgroundColor: acceptanceEval.acceptable ? '#81B29A' : tokens.bgElevated,
                      border: `1px solid ${acceptanceEval.acceptable ? '#81B29A' : tokens.borderHairline}`,
                      borderRadius: '4px',
                      color: acceptanceEval.acceptable ? '#101214' : tokens.textMuted,
                      fontSize: '11px',
                      fontFamily: tokens.fontMono,
                      fontWeight: 700,
                      cursor: acceptanceEval.acceptable ? 'pointer' : 'not-allowed',
                      opacity: acceptanceEval.acceptable ? 1 : 0.6,
                    }}
                  >
                    {isDecisionPending ? 'Processing...' : 'Accept Continuation'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Loading state for preview preparation */}
        {isPreparingHandoff && (
          <div
            style={{
              padding: '20px',
              textAlign: 'center',
              color: tokens.textSecondary,
              fontSize: '12px',
              fontFamily: tokens.fontMono,
            }}
          >
            Inspecting git worktree and scrubbing vault secrets...
          </div>
        )}

        {/* Error banner */}
        {handoffError && (
          <div
            id="handoff-error-banner"
            style={{
              backgroundColor: 'rgba(255, 90, 95, 0.12)',
              border: '1px solid #FF5A5F',
              borderRadius: '6px',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertTriangle size={15} color="#FF5A5F" />
              <span style={{ fontSize: '11px', color: '#FF5A5F', fontFamily: tokens.fontMono }}>
                {handoffError}
              </span>
            </div>
            {handoffError.includes('ERR_WORKTREE_DRIFT') && (
              <button
                id="btn-handoff-recapture"
                onClick={onPreparePreview}
                style={{
                  padding: '4px 8px',
                  backgroundColor: tokens.bgElevated,
                  border: '1px solid #FF5A5F',
                  color: tokens.textPrimary,
                  borderRadius: '4px',
                  fontSize: '10px',
                  fontFamily: tokens.fontMono,
                  cursor: 'pointer',
                }}
              >
                Recapture Preview
              </button>
            )}
          </div>
        )}

        {/* Exported Result State (State C: Staging Complete & Launch Guidance) */}
        {handoffExportResult && (
          <div
            id="handoff-success-view"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              backgroundColor: tokens.bgSurface,
              borderRadius: '6px',
              padding: '14px',
              border: `1px solid #81B29A`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CheckCircle2 size={16} color="#81B29A" />
              <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#81B29A', fontFamily: tokens.fontSans }}>
                Continuity Package Exported Successfully
              </span>
            </div>

            <div style={{ fontSize: '11px', color: tokens.textSecondary, lineHeight: 1.5 }}>
              The redacted handoff bundle has been staged locally to:
              <div style={{ fontFamily: tokens.fontMono, color: tokens.textPrimary, marginTop: '4px', fontSize: '11.5px' }}>
                📁 {handoffExportResult.bundleDirectory}
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span style={{ fontSize: '10.5px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                  External Terminal Launch Command:
                </span>
                <button
                  id="btn-handoff-copy-snippet"
                  onClick={() => handleCopySnippet(handoffExportResult.launchSnippet)}
                  title="Copy launch snippet to clipboard"
                  style={{
                    padding: '2px 8px',
                    backgroundColor: tokens.bgMain,
                    border: `1px solid ${tokens.borderHairline}`,
                    borderRadius: '4px',
                    fontSize: '10px',
                    fontFamily: tokens.fontMono,
                    color: hasCopiedSnippet ? '#81B29A' : tokens.textPrimary,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  {hasCopiedSnippet ? <Check size={11} color="#81B29A" /> : <Copy size={11} />}
                  <span>{hasCopiedSnippet ? 'Copied!' : 'Copy Command'}</span>
                </button>
              </div>

              <pre
                id="handoff-launch-snippet"
                style={{
                  backgroundColor: tokens.bgMain,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  padding: '8px 12px',
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  color: tokens.accentBrass,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all',
                  margin: 0,
                }}
              >
                {handoffExportResult.launchSnippet}
              </pre>
            </div>

            <div style={{ fontSize: '10.5px', color: tokens.textMuted, lineHeight: 1.4 }}>
              👉 Open an independent terminal or container runner and execute the command above. When the fallback session finishes, return here to reconcile changes.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
              <button
                id="btn-handoff-done"
                onClick={() => {
                  onClearPreview()
                  onClose()
                }}
                style={{
                  padding: '6px 14px',
                  backgroundColor: tokens.accentBrass,
                  border: 'none',
                  borderRadius: '4px',
                  color: '#101214',
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Done
              </button>
            </div>
          </div>
        )}

        {/* Preview Payload State (State B: Review Handoff Preview) */}
        {handoffPreview && !handoffExportResult && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* Warnings */}
            {handoffPreview.warnings.length > 0 && (
              <div
                style={{
                  backgroundColor: 'rgba(224, 169, 109, 0.12)',
                  border: '1px solid #E0A96D',
                  borderRadius: '4px',
                  padding: '8px 12px',
                }}
              >
                {handoffPreview.warnings.map((w, idx) => (
                  <div key={idx} style={{ fontSize: '11px', color: '#E0A96D', fontFamily: tokens.fontMono }}>
                    ⚠️ {w}
                  </div>
                ))}
              </div>
            )}

            {/* 4-Pass Secret Scrubbing Indicators */}
            <div
              style={{
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '4px',
                padding: '8px 10px',
                fontSize: '10.5px',
                fontFamily: tokens.fontMono,
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '4px',
              }}
            >
              <div style={{ color: '#81B29A' }}>✔ Provider API keys sanitized</div>
              <div style={{ color: '#81B29A' }}>✔ Auth headers & tokens redacted</div>
              <div style={{ color: '#81B29A' }}>✔ Database connection URLs scrubbed</div>
              <div style={{ color: '#81B29A' }}>✔ Host paths neutralized to [USER_PROFILE]</div>
            </div>

            {/* Verification & Facts Summary */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '8px',
                fontSize: '11px',
                fontFamily: tokens.fontMono,
              }}
            >
              <div
                style={{
                  backgroundColor: tokens.bgSurface,
                  padding: '8px',
                  borderRadius: '4px',
                  border: `1px solid ${tokens.borderHairline}`,
                }}
              >
                <div style={{ color: tokens.textMuted, fontSize: '10px' }}>ACTIVE BRANCH</div>
                <div style={{ color: tokens.textPrimary, fontWeight: 600 }}>
                  {handoffPreview.manifest.project.activeBranch}
                </div>
              </div>
              <div
                style={{
                  backgroundColor: tokens.bgSurface,
                  padding: '8px',
                  borderRadius: '4px',
                  border: `1px solid ${tokens.borderHairline}`,
                }}
              >
                <div style={{ color: tokens.textMuted, fontSize: '10px' }}>HEAD SHA</div>
                <div style={{ color: tokens.textPrimary, fontWeight: 600 }}>
                  {handoffPreview.manifest.verifiedFacts.headSha.slice(0, 10)}
                </div>
              </div>
              <div
                style={{
                  backgroundColor: tokens.bgSurface,
                  padding: '8px',
                  borderRadius: '4px',
                  border: `1px solid ${tokens.borderHairline}`,
                }}
              >
                <div style={{ color: tokens.textMuted, fontSize: '10px' }}>COMPOSITE TREE HASH</div>
                <div style={{ color: tokens.textPrimary, fontWeight: 600 }}>
                  {handoffPreview.manifest.verifiedFacts.compositeTreeHash.slice(0, 12)}...
                </div>
              </div>
              <div
                style={{
                  backgroundColor: tokens.bgSurface,
                  padding: '8px',
                  borderRadius: '4px',
                  border: `1px solid ${tokens.borderHairline}`,
                }}
              >
                <div style={{ color: tokens.textMuted, fontSize: '10px' }}>ANTI-DRIFT TOKEN</div>
                <div style={{ color: tokens.accentBrass, fontWeight: 600 }}>
                  {handoffPreview.stateToken.slice(0, 12)}...
                </div>
              </div>
            </div>

            {/* File Inventory */}
            <div>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  fontFamily: tokens.fontSans,
                  color: tokens.textSecondary,
                  marginBottom: '4px',
                }}
              >
                Bundle File Inventory:
              </div>
              <div
                style={{
                  backgroundColor: tokens.bgSurface,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  padding: '6px 10px',
                  fontSize: '10.5px',
                  fontFamily: tokens.fontMono,
                }}
              >
                {handoffPreview.fileInventory.map((item) => (
                  <div key={item.path} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
                    <span style={{ color: tokens.textPrimary }}>📄 {item.path}</span>
                    <span style={{ color: tokens.textMuted }}>
                      {item.sizeBytes} B | {item.sha256.slice(0, 8)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Raw Redacted Manifest JSON Preview (WYSIWYG) */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, fontFamily: tokens.fontSans, color: tokens.textSecondary }}>
                  Exact Redacted Manifest (WYSIWYG Inspection):
                </span>
                <span style={{ fontSize: '10px', fontFamily: tokens.fontMono, color: tokens.accentBrass }}>
                  4-Pass Scrubbed
                </span>
              </div>
              <pre
                id="handoff-manifest-preview"
                style={{
                  maxHeight: '160px',
                  overflowY: 'auto',
                  backgroundColor: tokens.bgMain,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  padding: '8px 12px',
                  fontSize: '10.5px',
                  fontFamily: tokens.fontMono,
                  color: tokens.textPrimary,
                  margin: 0,
                }}
              >
                {handoffPreview.redactedManifestJson}
              </pre>
            </div>

            {/* Destination & Action Buttons */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px' }}>
              <div style={{ fontSize: '10.5px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                Staging target: <span style={{ color: tokens.textPrimary }}>{handoffPreview.bundleDestinationPath}</span>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  id="btn-handoff-cancel"
                  onClick={onClearPreview}
                  disabled={isExportingHandoff}
                  style={{
                    padding: '6px 12px',
                    backgroundColor: 'transparent',
                    border: `1px solid ${tokens.borderHairline}`,
                    borderRadius: '4px',
                    color: tokens.textSecondary,
                    fontSize: '11px',
                    fontFamily: tokens.fontMono,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  id="btn-handoff-export"
                  onClick={onApproveAndExport}
                  disabled={isExportingHandoff}
                  style={{
                    padding: '6px 16px',
                    backgroundColor: tokens.accentBrass,
                    border: 'none',
                    borderRadius: '4px',
                    color: '#101214',
                    fontSize: '11px',
                    fontFamily: tokens.fontMono,
                    fontWeight: 700,
                    cursor: isExportingHandoff ? 'default' : 'pointer',
                    opacity: isExportingHandoff ? 0.6 : 1,
                  }}
                >
                  {isExportingHandoff ? 'Exporting...' : 'Approve & Export Locally'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* State A: Ready to Prepare Preview */}
        {!handoffPreview && !handoffExportResult && !isPreparingHandoff && (
          <div
            style={{
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${tokens.borderHairline}`,
              borderRadius: '6px',
              padding: '12px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                  Target Provider:
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    id="btn-provider-freebuff"
                    onClick={() => onSetTargetProvider('freebuff')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '4px',
                      fontSize: '10.5px',
                      fontFamily: tokens.fontMono,
                      cursor: 'pointer',
                      border: `1px solid ${targetProvider === 'freebuff' ? tokens.accentBrass : tokens.borderHairline}`,
                      backgroundColor: targetProvider === 'freebuff' ? tokens.accentBrass : tokens.bgElevated,
                      color: targetProvider === 'freebuff' ? '#101214' : tokens.textPrimary,
                      fontWeight: targetProvider === 'freebuff' ? 700 : 400,
                    }}
                  >
                    Freebuff (Community / Offline Docker)
                  </button>
                  <button
                    id="btn-provider-codebuff"
                    onClick={() => onSetTargetProvider('codebuff')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '4px',
                      fontSize: '10.5px',
                      fontFamily: tokens.fontMono,
                      cursor: 'pointer',
                      border: `1px solid ${targetProvider === 'codebuff' ? tokens.accentBrass : tokens.borderHairline}`,
                      backgroundColor: targetProvider === 'codebuff' ? tokens.accentBrass : tokens.bgElevated,
                      color: targetProvider === 'codebuff' ? '#101214' : tokens.textPrimary,
                      fontWeight: targetProvider === 'codebuff' ? 700 : 400,
                    }}
                  >
                    Codebuff (Pro CLI)
                  </button>
                </div>
              </div>

              <button
                id="btn-handoff-prepare"
                onClick={onPreparePreview}
                style={{
                  padding: '6px 16px',
                  backgroundColor: tokens.accentBrass,
                  border: 'none',
                  borderRadius: '4px',
                  color: '#101214',
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Prepare & Review Handoff Preview
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export const ProjectMemoryVault: React.FC<ProjectMemoryVaultProps> = ({
  projectNodeId,
  projectTitle,
  tokens,
  pendingAiProposal,
  onClearAiProposal,
}) => {
  // Navigation & document state
  const [activeDocType, setActiveDocType] = useState<CanonicalVaultDocType>('PROJECT.md')
  const [currentDoc, setCurrentDoc] = useState<VaultDocumentRecord | null>(null)
  const [editorContent, setEditorContent] = useState<string>('')
  const [baseContent, setBaseContent] = useState<string>('')
  const [baseRevision, setBaseRevision] = useState<number>(0)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isSaving, setIsSaving] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [statusNotification, setStatusNotification] = useState<string | null>(null)

  // Document metadata list for tabs (to show rev badges)
  const [allDocs, setAllDocs] = useState<readonly VaultDocumentRecord[]>([])

  // Editor modes: 'SPLIT' | 'EDITOR_ONLY' | 'PREVIEW_ONLY'
  const [viewMode, setViewMode] = useState<'SPLIT' | 'EDITOR_ONLY' | 'PREVIEW_ONLY'>('SPLIT')

  // Unsaved changes navigation modal
  const [pendingTargetDocType, setPendingTargetDocType] = useState<CanonicalVaultDocType | null>(null)
  const [isDiscardConfirmOpen, setIsDiscardConfirmOpen] = useState<boolean>(false)

  // Optimistic concurrency conflict state
  const [conflictState, setConflictState] = useState<{
    readonly conflictingDoc: VaultDocumentRecord
    readonly myDraft: string
    readonly baseRevision: number
  } | null>(null)
  const [isConflictDiffOpen, setIsConflictDiffOpen] = useState<boolean>(false)

  // Revision history drawer & restore state
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState<boolean>(false)
  const [revisions, setRevisions] = useState<readonly VaultRevisionRecord[]>([])
  const [selectedRevisionForDiff, setSelectedRevisionForDiff] = useState<VaultRevisionRecord | null>(null)
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState<boolean>(false)
  const [revisionToRestore, setRevisionToRestore] = useState<VaultRevisionRecord | null>(null)
  const [restoreReason, setRestoreReason] = useState<string>('')
  const [isRestoring, setIsRestoring] = useState<boolean>(false)

  // Continuity Handoff & Status (Mode B: Assisted Fallback)
  const [continuityStatus, setContinuityStatus] = useState<ContinuityStatusResult | null>(null)
  const [isContinuityStatusLoading, setIsContinuityStatusLoading] = useState<boolean>(false)
  const [isHandoffModalOpen, setIsHandoffModalOpen] = useState<boolean>(false)
  const [isPreparingHandoff, setIsPreparingHandoff] = useState<boolean>(false)
  const [isExportingHandoff, setIsExportingHandoff] = useState<boolean>(false)
  const [handoffPreview, setHandoffPreview] = useState<HandoffPreviewPayload | null>(null)
  const [handoffError, setHandoffError] = useState<string | null>(null)
  const [handoffExportResult, setHandoffExportResult] = useState<ExportHandoffBundleResult | null>(null)
  const [targetProvider, setTargetProvider] = useState<'freebuff' | 'codebuff'>('freebuff')

  // Repository binding status state for task composer & continuity coordination (M3-B / M3-C2-B2)
  const [repositoryStatus, setRepositoryStatus] = useState<WorkspaceRepositoryStatusResult | null>(null)

  // Dirty detection
  const isDirty = useMemo(() => {
    return editorContent !== baseContent
  }, [editorContent, baseContent])

  const showStatus = (msg: string) => {
    setStatusNotification(msg)
    setTimeout(() => setStatusNotification(null), 4000)
  }

  const refreshContinuityStatus = useCallback(async () => {
    const bridge = window.gravitasDesktop
    if (!bridge || !bridge.getContinuityStatus) {
      setContinuityStatus(null)
      return
    }
    setIsContinuityStatusLoading(true)
    try {
      const res = await bridge.getContinuityStatus({ projectNodeId })
      setContinuityStatus(res)
    } catch {
      setContinuityStatus(null)
    } finally {
      setIsContinuityStatusLoading(false)
    }
  }, [projectNodeId])

  useEffect(() => {
    refreshContinuityStatus()
  }, [refreshContinuityStatus])

  const handlePreparePreview = useCallback(async () => {
    setIsPreparingHandoff(true)
    setHandoffError(null)

    const bridge = window.gravitasDesktop
    if (!bridge || !bridge.prepareHandoffPreview) {
      setHandoffError('Continuity service unavailable on desktop bridge.')
      setIsPreparingHandoff(false)
      return
    }

    try {
      const payload = await bridge.prepareHandoffPreview({
        projectNodeId,
        targetProvider,
      })
      setHandoffPreview(payload)
    } catch (err: any) {
      setHandoffError(err?.message || 'Failed to prepare handoff preview.')
    } finally {
      setIsPreparingHandoff(false)
    }
  }, [projectNodeId, targetProvider])

  const handleOpenHandoff = useCallback(async () => {
    setIsHandoffModalOpen(true)
    refreshContinuityStatus()
    if (!handoffPreview && !handoffExportResult) {
      handlePreparePreview()
    }
  }, [refreshContinuityStatus, handoffPreview, handoffExportResult, handlePreparePreview])

  const handleClearPreview = useCallback(() => {
    setHandoffPreview(null)
    setHandoffExportResult(null)
    setHandoffError(null)
  }, [])

  const handleApproveAndExport = useCallback(async () => {
    if (!handoffPreview) return
    setIsExportingHandoff(true)
    setHandoffError(null)

    const bridge = window.gravitasDesktop
    if (!bridge || !bridge.exportHandoffBundle) {
      setHandoffError('Export service unavailable on desktop bridge.')
      setIsExportingHandoff(false)
      return
    }

    try {
      const res = await bridge.exportHandoffBundle({
        projectNodeId,
        stateToken: handoffPreview.stateToken,
        previewNonce: handoffPreview.previewNonce,
        manifest: handoffPreview.manifest,
        targetProvider,
      })
      setHandoffExportResult(res)
      showStatus(`Continuity bundle exported to ${res.bundleDirectory}`)
      await refreshContinuityStatus()
    } catch (err: any) {
      setHandoffError(err?.message || 'Export failed.')
    } finally {
      setIsExportingHandoff(false)
    }
  }, [projectNodeId, handoffPreview, targetProvider, refreshContinuityStatus])

  // Load document list and active document
  const loadActiveDoc = useCallback(
    async (docType: CanonicalVaultDocType, skipLoadingSpinner = false) => {
      const bridge = window.gravitasDesktop
      if (!bridge) {
        setErrorMessage('GRAVITAS Desktop Bridge unavailable.')
        setIsLoading(false)
        return
      }

      if (!skipLoadingSpinner) {
        setIsLoading(true)
      }
      setErrorMessage(null)

      try {
        const [doc, docList] = await Promise.all([
          bridge.getVaultDocument({ projectNodeId, docType }),
          bridge.listVaultDocuments({ projectNodeId }),
        ])

        setAllDocs(docList)
        setCurrentDoc(doc)
        if (doc) {
          setEditorContent(doc.currentContent)
          setBaseContent(doc.currentContent)
          setBaseRevision(doc.currentRevision)
        } else {
          // Document does not yet exist
          const defaultPlaceholder = `# ${docType}\n\nProject: ${projectTitle}\n`
          setEditorContent(defaultPlaceholder)
          setBaseContent('')
          setBaseRevision(0)
        }
      } catch (err: any) {
        setErrorMessage(err?.message || 'Failed to load vault document.')
      } finally {
        setIsLoading(false)
      }
    },
    [projectNodeId, projectTitle]
  )

  // Effect: Load on projectNodeId or activeDocType change
  useEffect(() => {
    loadActiveDoc(activeDocType)
    // Clear history drawer selection on doc change
    setIsHistoryDrawerOpen(false)
    setSelectedRevisionForDiff(null)
    setConflictState(null)
  }, [projectNodeId, activeDocType, loadActiveDoc])

  // Handle AI proposal injection (if doc matches)
  useEffect(() => {
    if (pendingAiProposal && pendingAiProposal.docType === activeDocType) {
      // Load proposed content as uncommitted dirty draft
      setEditorContent(pendingAiProposal.proposedContent)
      showStatus(`Loaded AI proposal into draft: "${pendingAiProposal.proposalSummary}". Unsaved.`)
      if (onClearAiProposal) onClearAiProposal()
    }
  }, [pendingAiProposal, activeDocType, onClearAiProposal])

  // Navigation interceptor for unsaved changes
  const handleSelectDocType = (targetDocType: CanonicalVaultDocType) => {
    if (targetDocType === activeDocType) return

    if (isDirty) {
      setPendingTargetDocType(targetDocType)
      setIsDiscardConfirmOpen(true)
    } else {
      setActiveDocType(targetDocType)
    }
  }

  const handleConfirmDiscard = () => {
    if (pendingTargetDocType) {
      setActiveDocType(pendingTargetDocType)
      setPendingTargetDocType(null)
    }
    setIsDiscardConfirmOpen(false)
  }

  // Save document (explicit OWNER initiated only)
  const handleSave = async (forceOverwriteRevision?: number) => {
    const bridge = window.gravitasDesktop
    if (!bridge) return

    setIsSaving(true)
    setErrorMessage(null)

    const expectedRevisionNumber = forceOverwriteRevision !== undefined ? forceOverwriteRevision : baseRevision

    try {
      const saved = await bridge.saveVaultDocument({
        projectNodeId,
        docType: activeDocType,
        content: editorContent,
        expectedRevisionNumber,
        authorType: 'OWNER',
        changeSummary: expectedRevisionNumber === 0 ? 'Initial creation' : 'Manual owner update',
      })

      setCurrentDoc(saved)
      setEditorContent(saved.currentContent)
      setBaseContent(saved.currentContent)
      setBaseRevision(saved.currentRevision)
      setConflictState(null)
      setIsConflictDiffOpen(false)
      showStatus(`Saved ${activeDocType} (Revision ${saved.currentRevision}).`)

      // Refresh doc list for tab badges
      const docList = await bridge.listVaultDocuments({ projectNodeId })
      setAllDocs(docList)
    } catch (err: any) {
      const msg = err?.message || ''
      if (msg.includes('STALE_REVISION_CONFLICT') || msg.includes('conflict')) {
        // Optimistic concurrency conflict: preserve draft, fetch latest
        try {
          const latestDoc = await bridge.getVaultDocument({ projectNodeId, docType: activeDocType })
          if (latestDoc) {
            setConflictState({
              conflictingDoc: latestDoc,
              myDraft: editorContent,
              baseRevision,
            })
          }
        } catch {
          // If fetch fails, still report conflict
        }
      } else {
        setErrorMessage(msg || 'Failed to save document.')
      }
    } finally {
      setIsSaving(false)
    }
  }

  // Keyboard shortcut Ctrl+S / Cmd+S
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault()
        if (isDirty && !isSaving) {
          handleSave()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isDirty, isSaving, handleSave])

  // Open Revision History
  const handleOpenHistory = async () => {
    if (!currentDoc) {
      showStatus('Document has no revisions yet.')
      return
    }

    const bridge = window.gravitasDesktop
    if (!bridge) return

    try {
      const revs = await bridge.listVaultRevisions({
        projectNodeId,
        documentId: currentDoc.id,
      })
      setRevisions(revs)
      setIsHistoryDrawerOpen(true)
      setSelectedRevisionForDiff(null)
    } catch (err: any) {
      showStatus(`Failed to load revisions: ${err?.message || 'unknown error'}`)
    }
  }

  // Restore Revision Workflow
  const handleInitiateRestore = (rev: VaultRevisionRecord) => {
    setRevisionToRestore(rev)
    setRestoreReason(`Restored from Revision ${rev.revisionNumber}`)
    setIsRestoreModalOpen(true)
  }

  const handleConfirmRestore = async () => {
    if (!currentDoc || !revisionToRestore) return
    const bridge = window.gravitasDesktop
    if (!bridge) return

    setIsRestoring(true)
    setErrorMessage(null)

    try {
      const restored = await bridge.restoreVaultRevision({
        projectNodeId,
        documentId: currentDoc.id,
        sourceRevisionNumber: revisionToRestore.revisionNumber,
        expectedCurrentRevisionNumber: currentDoc.currentRevision,
        reason: restoreReason.trim() || undefined,
        authorIdentity: 'OWNER',
      })

      setCurrentDoc(restored)
      setEditorContent(restored.currentContent)
      setBaseContent(restored.currentContent)
      setBaseRevision(restored.currentRevision)
      setIsRestoreModalOpen(false)
      setRevisionToRestore(null)
      showStatus(`Restored to Revision ${restored.currentRevision} (from v${revisionToRestore.revisionNumber}).`)

      // Refresh revisions list
      const revs = await bridge.listVaultRevisions({
        projectNodeId,
        documentId: currentDoc.id,
      })
      setRevisions(revs)
    } catch (err: any) {
      setErrorMessage(`Restore failed: ${err?.message || 'unknown error'}`)
    } finally {
      setIsRestoring(false)
    }
  }

  // Link click handler inside Markdown to route external links safely
  const handleMarkdownContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    const anchor = target.closest('a')
    if (anchor && anchor.href) {
      e.preventDefault()
      const href = anchor.getAttribute('href') || ''
      if (href.startsWith('http://') || href.startsWith('https://')) {
        window.gravitasDesktop?.openApprovedExternal?.(href).catch(() => {})
      }
    }
  }

  return (
    <div
      id="project-memory-vault-root"
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
        height: '100%',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* ── 1. VAULT HEADER & 7-DOCUMENT TABS ── */}
      <div
        style={{
          backgroundColor: tokens.bgSurface,
          borderBottom: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
        }}
      >
        {/* Top Control Bar */}
        <div
          style={{
            padding: '8px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: `1px solid ${tokens.borderHairline}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '15px' }}>🧠</span>
            <span
              style={{
                fontFamily: tokens.fontSans,
                fontSize: '13px',
                fontWeight: 700,
                color: tokens.textPrimary,
                letterSpacing: '-0.01em',
              }}
            >
              Project Memory Vault
            </span>
            <span
              style={{
                fontSize: '11px',
                fontFamily: tokens.fontMono,
                color: tokens.textMuted,
                marginLeft: '4px',
              }}
            >
              / {projectTitle}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* View Mode Toggle */}
            <div
              style={{
                display: 'flex',
                backgroundColor: tokens.bgElevated,
                borderRadius: '4px',
                padding: '2px',
                border: `1px solid ${tokens.borderHairline}`,
              }}
            >
              <button
                id="btn-vault-split-mode"
                onClick={() => setViewMode('SPLIT')}
                title="Split Editor & Preview"
                style={{
                  padding: '3px 8px',
                  borderRadius: '3px',
                  border: 'none',
                  backgroundColor: viewMode === 'SPLIT' ? tokens.accentBrass : 'transparent',
                  color: viewMode === 'SPLIT' ? '#101214' : tokens.textSecondary,
                  fontSize: '10px',
                  fontFamily: tokens.fontMono,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Columns size={12} /> Split
              </button>
              <button
                id="btn-vault-editor-mode"
                onClick={() => setViewMode('EDITOR_ONLY')}
                title="Editor Only"
                style={{
                  padding: '3px 8px',
                  borderRadius: '3px',
                  border: 'none',
                  backgroundColor: viewMode === 'EDITOR_ONLY' ? tokens.accentBrass : 'transparent',
                  color: viewMode === 'EDITOR_ONLY' ? '#101214' : tokens.textSecondary,
                  fontSize: '10px',
                  fontFamily: tokens.fontMono,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Edit3 size={12} /> Edit
              </button>
              <button
                id="btn-vault-preview-mode"
                onClick={() => setViewMode('PREVIEW_ONLY')}
                title="Preview Only"
                style={{
                  padding: '3px 8px',
                  borderRadius: '3px',
                  border: 'none',
                  backgroundColor: viewMode === 'PREVIEW_ONLY' ? tokens.accentBrass : 'transparent',
                  color: viewMode === 'PREVIEW_ONLY' ? '#101214' : tokens.textSecondary,
                  fontSize: '10px',
                  fontFamily: tokens.fontMono,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Eye size={12} /> Preview
              </button>
            </div>

            {/* Revision History Drawer Toggle */}
            <button
              id="btn-vault-history"
              onClick={handleOpenHistory}
              title="Open Revision History"
              style={{
                padding: '4px 10px',
                backgroundColor: isHistoryDrawerOpen ? tokens.accentBrass : tokens.bgElevated,
                color: isHistoryDrawerOpen ? '#101214' : tokens.textPrimary,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '4px',
                fontSize: '11px',
                fontFamily: tokens.fontMono,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontWeight: 600,
              }}
            >
              <History size={13} /> History {currentDoc ? `(v${currentDoc.currentRevision})` : ''}
            </button>

            {/* Multi-Agent Continuity Status Badge & Handoff Trigger (Mode B) */}
            <ContinuityBadge
              status={continuityStatus}
              isLoading={isContinuityStatusLoading}
              onClick={() => {
                setIsHandoffModalOpen(true)
                refreshContinuityStatus()
              }}
              tokens={tokens}
            />

            <button
              id="btn-vault-handoff"
              onClick={handleOpenHandoff}
              title="Open Assisted Multi-Agent Continuity Console (Mode B)"
              style={{
                padding: '4px 10px',
                backgroundColor: tokens.bgElevated,
                color: tokens.textPrimary,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '4px',
                fontSize: '11px',
                fontFamily: tokens.fontMono,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontWeight: 600,
              }}
            >
              <span style={{ fontSize: '11px' }}>🤝</span> Handoff
            </button>

            {/* Explicit Save Button */}
            <button
              id="btn-vault-save"
              onClick={() => handleSave()}
              disabled={!isDirty || isSaving}
              title="Explicit Owner Save (Ctrl+S)"
              style={{
                padding: '4px 12px',
                backgroundColor: isDirty ? tokens.accentBrass : tokens.bgElevated,
                color: isDirty ? '#101214' : tokens.textMuted,
                border: `1px solid ${isDirty ? tokens.accentBrass : tokens.borderHairline}`,
                borderRadius: '4px',
                fontSize: '11px',
                fontFamily: tokens.fontMono,
                cursor: isDirty && !isSaving ? 'pointer' : 'default',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontWeight: 700,
                opacity: isSaving ? 0.6 : 1,
              }}
            >
              <Save size={13} /> {isSaving ? 'Saving...' : isDirty ? 'Save Changes' : 'Saved'}
            </button>
          </div>
        </div>

        {/* Workspace Repository Switcher & Binding Status Card (M3-B) */}
        <WorkspaceRepositoryCard
          projectNodeId={projectNodeId}
          projectTitle={projectTitle}
          tokens={tokens}
          onStatusChange={setRepositoryStatus}
          onRefreshContinuity={refreshContinuityStatus}
        />

        {/* Task Context Composer & Export Studio UI (M3-C2-B2) */}
        <TaskComposer
          projectNodeId={projectNodeId}
          projectTitle={projectTitle}
          tokens={tokens}
          repositoryStatus={repositoryStatus}
        />

        {/* 7 Canonical Document Tabs */}
        <div
          id="vault-tabs-strip"
          style={{
            display: 'flex',
            overflowX: 'auto',
            padding: '4px 12px 0 12px',
            gap: '4px',
          }}
        >
          {CANONICAL_VAULT_DOC_TYPES.map((dt) => {
            const isActive = dt === activeDocType
            const existingRecord = allDocs.find((d) => d.docType === dt)
            const hasRev = existingRecord !== undefined

            return (
              <button
                key={dt}
                id={`vault-tab-${dt.replace('.', '-')}`}
                onClick={() => handleSelectDocType(dt)}
                style={{
                  padding: '6px 12px',
                  borderTop: 'none',
                  borderLeft: 'none',
                  borderRight: 'none',
                  borderBottom: isActive ? `2px solid ${tokens.accentBrass}` : '2px solid transparent',
                  backgroundColor: isActive ? tokens.bgMain : 'transparent',
                  color: isActive ? tokens.textPrimary : tokens.textMuted,
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  fontWeight: isActive ? 700 : 500,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  borderRadius: '4px 4px 0 0',
                }}
              >
                <FileText size={12} color={isActive ? tokens.accentBrass : tokens.textMuted} />
                <span>{dt}</span>
                {hasRev ? (
                  <span
                    style={{
                      fontSize: '9px',
                      padding: '1px 4px',
                      borderRadius: '3px',
                      backgroundColor: isActive ? 'rgba(212, 163, 115, 0.2)' : tokens.bgElevated,
                      color: isActive ? tokens.accentBrass : tokens.textMuted,
                    }}
                  >
                    v{existingRecord.currentRevision}
                  </span>
                ) : (
                  <span
                    style={{
                      fontSize: '9px',
                      color: tokens.textMuted,
                      opacity: 0.6,
                    }}
                  >
                    new
                  </span>
                )}
                {isActive && isDirty && (
                  <span
                    title="Unsaved changes"
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: '#E0A96D',
                    }}
                  />
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* ── 2. CONFLICT RESOLUTION BANNER (OPTIMISTIC CONCURRENCY) ── */}
      {conflictState && (
        <div
          id="vault-conflict-banner"
          style={{
            backgroundColor: 'rgba(224, 169, 109, 0.15)',
            borderBottom: '1px solid #E0A96D',
            padding: '10px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={18} color="#E0A96D" />
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#E0A96D', fontFamily: tokens.fontSans }}>
                Concurrency Conflict (Revision {conflictState.conflictingDoc.currentRevision} Persisted)
              </div>
              <div style={{ fontSize: '11px', color: tokens.textSecondary, fontFamily: tokens.fontMono }}>
                Another session updated this document. Your local draft has been safely preserved. Choose a resolution:
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              id="btn-inspect-conflict-diff"
              onClick={() => setIsConflictDiffOpen(!isConflictDiffOpen)}
              style={{
                padding: '4px 10px',
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '4px',
                color: tokens.textPrimary,
                fontSize: '11px',
                fontFamily: tokens.fontMono,
                cursor: 'pointer',
              }}
            >
              {isConflictDiffOpen ? 'Hide Diff' : 'Inspect Differences'}
            </button>
            <button
              id="btn-discard-my-conflict"
              onClick={() => {
                setEditorContent(conflictState.conflictingDoc.currentContent)
                setBaseContent(conflictState.conflictingDoc.currentContent)
                setBaseRevision(conflictState.conflictingDoc.currentRevision)
                setCurrentDoc(conflictState.conflictingDoc)
                setConflictState(null)
                setIsConflictDiffOpen(false)
                showStatus('Discarded local draft and adopted incoming revision.')
              }}
              style={{
                padding: '4px 10px',
                backgroundColor: 'transparent',
                border: '1px solid rgba(255, 90, 95, 0.5)',
                borderRadius: '4px',
                color: '#FF5A5F',
                fontSize: '11px',
                fontFamily: tokens.fontMono,
                cursor: 'pointer',
              }}
            >
              Discard Mine & Load Incoming
            </button>
            <button
              id="btn-overwrite-conflict"
              onClick={() => handleSave(conflictState.conflictingDoc.currentRevision)}
              style={{
                padding: '4px 12px',
                backgroundColor: tokens.accentBrass,
                border: 'none',
                borderRadius: '4px',
                color: '#101214',
                fontSize: '11px',
                fontFamily: tokens.fontMono,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Overwrite (Force Save Mine)
            </button>
          </div>
        </div>
      )}

      {/* Conflict Diff Inspection Pane */}
      {conflictState && isConflictDiffOpen && (
        <div
          id="vault-conflict-diff-pane"
          style={{
            maxHeight: '220px',
            overflowY: 'auto',
            backgroundColor: tokens.bgElevated,
            borderBottom: `1px solid ${tokens.borderHairline}`,
            padding: '12px 18px',
            fontFamily: tokens.fontMono,
            fontSize: '11px',
            lineHeight: 1.5,
          }}
        >
          <div style={{ color: tokens.textMuted, marginBottom: '6px', fontWeight: 600 }}>
            Unified Diff: Incoming v{conflictState.conflictingDoc.currentRevision} vs Your Draft
          </div>
          {computeLineDiff(conflictState.conflictingDoc.currentContent, conflictState.myDraft).map((d, idx) => (
            <div
              key={idx}
              style={{
                backgroundColor:
                  d.type === 'ADD'
                    ? 'rgba(129, 178, 154, 0.15)'
                    : d.type === 'DEL'
                    ? 'rgba(255, 90, 95, 0.15)'
                    : 'transparent',
                color:
                  d.type === 'ADD'
                    ? '#81B29A'
                    : d.type === 'DEL'
                    ? '#FF5A5F'
                    : tokens.textSecondary,
                padding: '1px 4px',
                borderRadius: '2px',
                whiteSpace: 'pre-wrap',
              }}
            >
              {d.type === 'ADD' ? '+ ' : d.type === 'DEL' ? '- ' : '  '}
              {d.line}
            </div>
          ))}
        </div>
      )}

      {/* Status Toasts & Error Banners */}
      {statusNotification && (
        <div
          id="vault-status-toast"
          style={{
            position: 'absolute',
            bottom: '18px',
            right: '24px',
            zIndex: 100,
            backgroundColor: tokens.bgElevated,
            border: `1px solid ${tokens.accentBrass}`,
            borderRadius: '6px',
            padding: '8px 14px',
            fontSize: '11.5px',
            fontFamily: tokens.fontMono,
            color: tokens.accentBrass,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 4px 14px rgba(0,0,0,0.4)',
          }}
        >
          <CheckCircle2 size={14} /> {statusNotification}
        </div>
      )}

      {errorMessage && (
        <div
          id="vault-error-banner"
          style={{
            backgroundColor: 'rgba(255, 90, 95, 0.15)',
            borderBottom: '1px solid rgba(255, 90, 95, 0.4)',
            padding: '8px 16px',
            fontSize: '11px',
            fontFamily: tokens.fontMono,
            color: '#FF5A5F',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <AlertTriangle size={13} /> {errorMessage}
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#FF5A5F',
              cursor: 'pointer',
            }}
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* ── 3. MAIN WORKSPACE: EDITOR & PREVIEW ── */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {isLoading ? (
          <div
            id="vault-loading-indicator"
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: tokens.textMuted,
              gap: '10px',
            }}
          >
            <span style={{ fontSize: '24px' }}>⏳</span>
            <div style={{ fontSize: '12px', fontFamily: tokens.fontMono }}>
              Loading {activeDocType} from SQLite Memory Vault...
            </div>
          </div>
        ) : (
          <>
            {/* Editor Pane */}
            {(viewMode === 'SPLIT' || viewMode === 'EDITOR_ONLY') && (
              <div
                id="vault-editor-pane"
                style={{
                  flex: viewMode === 'SPLIT' ? 1 : 1,
                  display: 'flex',
                  flexDirection: 'column',
                  borderRight: viewMode === 'SPLIT' ? `1px solid ${tokens.borderHairline}` : 'none',
                  backgroundColor: tokens.bgMain,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    padding: '6px 16px',
                    backgroundColor: tokens.bgSurface,
                    borderBottom: `1px solid ${tokens.borderHairline}`,
                    fontSize: '10px',
                    fontFamily: tokens.fontMono,
                    color: tokens.textMuted,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span>Markdown Source ({activeDocType})</span>
                  <span>{editorContent.length} chars | {editorContent.split('\n').length} lines</span>
                </div>
                <textarea
                  id="vault-markdown-editor"
                  value={editorContent}
                  onChange={(e) => setEditorContent(e.target.value)}
                  placeholder={`Enter ${activeDocType} content (Markdown + KaTeX supported)...`}
                  spellCheck={false}
                  style={{
                    flex: 1,
                    width: '100%',
                    padding: '16px 20px',
                    backgroundColor: tokens.bgMain,
                    border: 'none',
                    outline: 'none',
                    color: tokens.textPrimary,
                    fontSize: '13px',
                    fontFamily: tokens.fontMono,
                    lineHeight: 1.6,
                    resize: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            )}

            {/* Preview Pane */}
            {(viewMode === 'SPLIT' || viewMode === 'PREVIEW_ONLY') && (
              <div
                id="vault-preview-pane"
                onClick={handleMarkdownContainerClick}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  backgroundColor: tokens.bgSurface,
                  overflowY: 'auto',
                }}
              >
                <div
                  style={{
                    padding: '6px 16px',
                    backgroundColor: tokens.bgSurface,
                    borderBottom: `1px solid ${tokens.borderHairline}`,
                    fontSize: '10px',
                    fontFamily: tokens.fontMono,
                    color: tokens.textMuted,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span>Rendered Folio Preview</span>
                  <span>KaTeX & Markdown Active</span>
                </div>

                <div
                  id="vault-rendered-preview-content"
                  className="gravitas-folio-reader"
                  style={{
                    padding: '24px 32px',
                    maxWidth: '820px',
                    width: '100%',
                    margin: '0 auto',
                    boxSizing: 'border-box',
                  }}
                  dangerouslySetInnerHTML={{
                    __html: renderVaultMarkdownWithMath(editorContent),
                  }}
                />
              </div>
            )}
          </>
        )}

        {/* ── 4. REVISION HISTORY DRAWER ── */}
        {isHistoryDrawerOpen && (
          <div
            id="vault-history-drawer"
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              width: selectedRevisionForDiff ? '600px' : '360px',
              backgroundColor: tokens.bgSurface,
              borderLeft: `1px solid ${tokens.borderHairline}`,
              display: 'flex',
              flexDirection: 'column',
              zIndex: 80,
              boxShadow: '-6px 0 24px rgba(0,0,0,0.5)',
              transition: 'width 0.2s ease',
            }}
          >
            {/* Drawer Header */}
            <div
              style={{
                padding: '12px 16px',
                borderBottom: `1px solid ${tokens.borderHairline}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: tokens.bgElevated,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <History size={14} color={tokens.accentBrass} />
                <span style={{ fontSize: '12px', fontWeight: 700, fontFamily: tokens.fontSans }}>
                  Revision History ({activeDocType})
                </span>
              </div>
              <button
                id="btn-close-vault-history"
                onClick={() => {
                  setIsHistoryDrawerOpen(false)
                  setSelectedRevisionForDiff(null)
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: tokens.textMuted,
                  cursor: 'pointer',
                }}
              >
                <X size={14} />
              </button>
            </div>

            {/* Drawer Body: Revision list + optional diff inspection */}
            <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
              {/* Revision List */}
              <div
                style={{
                  width: selectedRevisionForDiff ? '260px' : '100%',
                  borderRight: selectedRevisionForDiff ? `1px solid ${tokens.borderHairline}` : 'none',
                  overflowY: 'auto',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                {revisions.length === 0 ? (
                  <div style={{ padding: '20px', color: tokens.textMuted, fontSize: '11px', textAlign: 'center' }}>
                    No recorded revisions.
                  </div>
                ) : (
                  revisions.map((rev) => {
                    const isSelected = selectedRevisionForDiff?.revisionId === rev.revisionId
                    const isCurrent = currentDoc?.currentRevision === rev.revisionNumber

                    return (
                      <div
                        key={rev.revisionId}
                        id={`vault-revision-card-${rev.revisionNumber}`}
                        onClick={() => setSelectedRevisionForDiff(rev)}
                        style={{
                          padding: '10px 12px',
                          backgroundColor: isSelected ? 'rgba(212, 163, 115, 0.15)' : tokens.bgElevated,
                          border: `1px solid ${isSelected ? tokens.accentBrass : tokens.borderHairline}`,
                          borderRadius: '6px',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              fontFamily: tokens.fontMono,
                              color: isCurrent ? tokens.accentBrass : tokens.textPrimary,
                            }}
                          >
                            v{rev.revisionNumber} {isCurrent ? '(current)' : ''}
                          </span>
                          <span
                            style={{
                              fontSize: '9px',
                              fontFamily: tokens.fontMono,
                              padding: '1px 5px',
                              borderRadius: '3px',
                              backgroundColor: rev.authorType === 'OWNER' ? 'rgba(129, 178, 154, 0.2)' : tokens.bgSurface,
                              color: rev.authorType === 'OWNER' ? '#81B29A' : tokens.textMuted,
                            }}
                          >
                            {rev.authorType}
                          </span>
                        </div>

                        <div style={{ fontSize: '10.5px', color: tokens.textSecondary, fontFamily: tokens.fontSans }}>
                          {rev.changeSummary || 'No change summary'}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '9.5px', color: tokens.textMuted, fontFamily: tokens.fontMono }}>
                          <span>{new Date(rev.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          <span title={rev.contentSha256}>{rev.contentSha256.slice(0, 8)}...</span>
                        </div>

                        {/* Action buttons on card */}
                        <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                          <button
                            id={`btn-restore-rev-${rev.revisionNumber}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              handleInitiateRestore(rev)
                            }}
                            disabled={isCurrent}
                            title={isCurrent ? 'Already on this revision' : 'Restore this revision'}
                            style={{
                              flex: 1,
                              padding: '3px 6px',
                              backgroundColor: isCurrent ? 'transparent' : 'rgba(212, 163, 115, 0.12)',
                              border: `1px solid ${isCurrent ? tokens.borderHairline : tokens.accentBrass}`,
                              borderRadius: '3px',
                              color: isCurrent ? tokens.textMuted : tokens.accentBrass,
                              fontSize: '10px',
                              fontFamily: tokens.fontMono,
                              cursor: isCurrent ? 'default' : 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '4px',
                            }}
                          >
                            <RotateCcw size={10} /> Restore
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Side-by-side Diff Inspector for Selected Revision */}
              {selectedRevisionForDiff && (
                <div
                  id="vault-revision-diff-viewer"
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    backgroundColor: tokens.bgMain,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      padding: '8px 12px',
                      backgroundColor: tokens.bgElevated,
                      borderBottom: `1px solid ${tokens.borderHairline}`,
                      fontSize: '10.5px',
                      fontFamily: tokens.fontMono,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span>Diff: v{selectedRevisionForDiff.revisionNumber} vs Current v{currentDoc?.currentRevision}</span>
                    <button
                      onClick={() => setSelectedRevisionForDiff(null)}
                      style={{ background: 'transparent', border: 'none', color: tokens.textMuted, cursor: 'pointer' }}
                    >
                      <X size={12} />
                    </button>
                  </div>

                  <div
                    style={{
                      flex: 1,
                      overflowY: 'auto',
                      padding: '12px',
                      fontFamily: tokens.fontMono,
                      fontSize: '11px',
                      lineHeight: 1.5,
                    }}
                  >
                    {computeLineDiff(selectedRevisionForDiff.content, currentDoc?.currentContent || '').map((d, idx) => (
                      <div
                        key={idx}
                        style={{
                          backgroundColor:
                            d.type === 'ADD'
                              ? 'rgba(129, 178, 154, 0.15)'
                              : d.type === 'DEL'
                              ? 'rgba(255, 90, 95, 0.15)'
                              : 'transparent',
                          color:
                            d.type === 'ADD'
                              ? '#81B29A'
                              : d.type === 'DEL'
                              ? '#FF5A5F'
                              : tokens.textSecondary,
                          padding: '1px 4px',
                          borderRadius: '2px',
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {d.type === 'ADD' ? '+ ' : d.type === 'DEL' ? '- ' : '  '}
                        {d.line}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── 5. MODAL: UNSAVED CHANGES NAVIGATION CONFIRMATION ── */}
      {isDiscardConfirmOpen && (
        <div
          id="vault-unsaved-modal"
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 120,
          }}
        >
          <div
            style={{
              backgroundColor: tokens.bgElevated,
              border: `1px solid ${tokens.borderHairline}`,
              borderRadius: '8px',
              padding: '20px 24px',
              maxWidth: '420px',
              width: '100%',
              boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertTriangle size={18} color="#E0A96D" />
              <span style={{ fontSize: '13px', fontWeight: 700, fontFamily: tokens.fontSans }}>
                Unsaved Changes in {activeDocType}
              </span>
            </div>

            <div style={{ fontSize: '11.5px', color: tokens.textSecondary, lineHeight: 1.5 }}>
              You have unsaved edits in <strong>{activeDocType}</strong>. Switching documents will discard these edits. Do you wish to discard changes or stay?
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button
                id="btn-unsaved-cancel"
                onClick={() => {
                  setPendingTargetDocType(null)
                  setIsDiscardConfirmOpen(false)
                }}
                style={{
                  padding: '6px 12px',
                  backgroundColor: 'transparent',
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.textPrimary,
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  cursor: 'pointer',
                }}
              >
                Stay on Document
              </button>
              <button
                id="btn-unsaved-discard"
                onClick={handleConfirmDiscard}
                style={{
                  padding: '6px 14px',
                  backgroundColor: 'rgba(255, 90, 95, 0.15)',
                  border: '1px solid #FF5A5F',
                  borderRadius: '4px',
                  color: '#FF5A5F',
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Discard & Navigate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 6. MODAL: RESTORE CONFIRMATION ── */}
      {isRestoreModalOpen && revisionToRestore && (
        <div
          id="vault-restore-modal"
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 120,
          }}
        >
          <div
            style={{
              backgroundColor: tokens.bgElevated,
              border: `1px solid ${tokens.accentBrass}`,
              borderRadius: '8px',
              padding: '20px 24px',
              maxWidth: '440px',
              width: '100%',
              boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <RotateCcw size={16} color={tokens.accentBrass} />
              <span style={{ fontSize: '13px', fontWeight: 700, fontFamily: tokens.fontSans }}>
                Restore Revision {revisionToRestore.revisionNumber}
              </span>
            </div>

            <div style={{ fontSize: '11.5px', color: tokens.textSecondary, lineHeight: 1.5 }}>
              Restoring will roll forward history by creating a new revision (v{((currentDoc?.currentRevision || 0) + 1)}) identical to revision {revisionToRestore.revisionNumber}. Past history remains immutable.
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '10.5px', fontFamily: tokens.fontMono, color: tokens.textMuted, marginBottom: '4px' }}>
                Restore Reason:
              </label>
              <input
                id="vault-restore-reason-input"
                type="text"
                value={restoreReason}
                onChange={(e) => setRestoreReason(e.target.value)}
                placeholder="e.g. Rolling back regression from v2"
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  backgroundColor: tokens.bgSurface,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.textPrimary,
                  fontSize: '11.5px',
                  fontFamily: tokens.fontSans,
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button
                id="btn-cancel-restore"
                onClick={() => {
                  setIsRestoreModalOpen(false)
                  setRevisionToRestore(null)
                }}
                disabled={isRestoring}
                style={{
                  padding: '6px 12px',
                  backgroundColor: 'transparent',
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.textSecondary,
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                id="btn-confirm-restore"
                onClick={handleConfirmRestore}
                disabled={isRestoring}
                style={{
                  padding: '6px 14px',
                  backgroundColor: tokens.accentBrass,
                  border: 'none',
                  borderRadius: '4px',
                  color: '#101214',
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  fontWeight: 700,
                  cursor: isRestoring ? 'default' : 'pointer',
                  opacity: isRestoring ? 0.6 : 1,
                }}
              >
                {isRestoring ? 'Restoring...' : 'Confirm Restore'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 7. MODAL: MULTI-AGENT CONTINUITY HANDOFF (MODE B) ── */}
      <ContinuityModal
        isOpen={isHandoffModalOpen}
        onClose={() => setIsHandoffModalOpen(false)}
        projectNodeId={projectNodeId}
        projectTitle={projectTitle}
        tokens={tokens}
        status={continuityStatus}
        isStatusLoading={isContinuityStatusLoading}
        onRefreshStatus={refreshContinuityStatus}
        targetProvider={targetProvider}
        onSetTargetProvider={setTargetProvider}
        isPreparingHandoff={isPreparingHandoff}
        isExportingHandoff={isExportingHandoff}
        handoffPreview={handoffPreview}
        handoffExportResult={handoffExportResult}
        handoffError={handoffError}
        onPreparePreview={handlePreparePreview}
        onApproveAndExport={handleApproveAndExport}
        onClearPreview={handleClearPreview}
      />
    </div>
  )
}
