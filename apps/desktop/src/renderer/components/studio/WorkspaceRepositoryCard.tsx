import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
  GitBranch,
  Folder,
  FolderCheck,
  FolderX,
  RefreshCw,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Unlink,
  Link as LinkIcon,
  HelpCircle,
  Check,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import type { FolioThemeTokens } from './telemetryCodexTokens.js'
import type {
  WorkspaceRepositoryStatusResult,
  SelectRepositoryFolderResult,
  WorkspaceRepositoryBinding,
  RelinkRepositoryResult,
  UnbindRepositoryResult,
} from '../../../types.js'

export type RepositoryCardStatus =
  | 'LOADING'
  | 'UNBOUND'
  | 'BOUND'
  | 'STALE'
  | 'INVALID'
  | 'SELECTING'
  | 'REVIEWING_SELECTION'
  | 'BINDING'
  | 'RELINKING'
  | 'UNBINDING'
  | 'BLOCKED'
  | 'ERROR'

export interface WorkspaceRepositoryCardProps {
  readonly projectNodeId: string
  readonly projectTitle: string
  readonly tokens: FolioThemeTokens
  readonly onStatusChange?: (status: WorkspaceRepositoryStatusResult | null) => void
  readonly onRefreshContinuity?: () => void
  readonly isCompact?: boolean
}

export function formatGitBranch(branch?: string, headSha?: string): string {
  if (!branch || branch === 'unknown') {
    if (headSha && headSha !== 'unknown') {
      return `detached at ${headSha.slice(0, 7)}`
    }
    return 'Unknown branch'
  }
  const detachedMatch = branch.match(/\(HEAD detached at ([^)]+)\)/)
  if (detachedMatch) {
    return `detached at ${detachedMatch[1]}`
  }
  if (branch === 'HEAD') {
    return headSha && headSha !== 'unknown' ? `detached at ${headSha.slice(0, 7)}` : 'detached HEAD'
  }
  return branch
}

export function computeRepositoryCardState(
  statusResult: WorkspaceRepositoryStatusResult | null | undefined,
  isLoading: boolean
): {
  status: RepositoryCardStatus
  label: string
  color: string
  description: string
} {
  if (isLoading && !statusResult) {
    return {
      status: 'LOADING',
      label: 'Checking Repository...',
      color: '#A0A5AC',
      description: 'Inspecting repository binding and Git status',
    }
  }

  if (!statusResult || !statusResult.bound || statusResult.status === 'UNBOUND') {
    return {
      status: 'UNBOUND',
      label: 'Unbound',
      color: '#8A9099',
      description: 'Project is not bound to a local Git repository',
    }
  }

  switch (statusResult.status) {
    case 'BOUND':
      return {
        status: 'BOUND',
        label: 'Bound',
        color: '#4E9A51',
        description: 'Bound to active local Git repository',
      }
    case 'STALE':
      return {
        status: 'STALE',
        label: 'Stale',
        color: '#D4A373',
        description: 'Repository working tree or Git HEAD has drifted from binding',
      }
    case 'INVALID':
      return {
        status: 'INVALID',
        label: 'Invalid',
        color: '#D9534F',
        description: 'Bound repository path is missing, inaccessible, or corrupted',
      }
    default:
      return {
        status: 'ERROR',
        label: 'Unknown Status',
        color: '#D9534F',
        description: statusResult.error || 'Repository status could not be determined',
      }
  }
}

export const WorkspaceRepositoryCard: React.FC<WorkspaceRepositoryCardProps> = ({
  projectNodeId,
  projectTitle,
  tokens,
  onStatusChange,
  onRefreshContinuity,
  isCompact = false,
}) => {
  // Authoritative status state
  const [statusResult, setStatusResult] = useState<WorkspaceRepositoryStatusResult | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)

  // Interaction & lifecycle states
  const [uiState, setUiState] = useState<RepositoryCardStatus>('LOADING')
  const [pendingSelection, setPendingSelection] = useState<SelectRepositoryFolderResult | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [blockedReason, setBlockedReason] = useState<string | null>(null)
  const [isExpanded, setIsExpanded] = useState<boolean>(!isCompact)

  // Async race defense refs
  const requestIdRef = useRef<number>(0)
  const currentProjectNodeIdRef = useRef<string>(projectNodeId)
  const isMountedRef = useRef<boolean>(true)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  // Authoritative Status Refresh
  const refreshStatus = useCallback(async () => {
    const bridge = window.gravitasDesktop
    if (!bridge?.getWorkspaceRepositoryStatus) {
      if (isMountedRef.current) {
        setIsLoading(false)
        setUiState('UNBOUND')
        setStatusResult(null)
      }
      return
    }

    const currentReqId = ++requestIdRef.current
    const targetProjectNodeId = projectNodeId
    setIsLoading(true)

    try {
      const res = await bridge.getWorkspaceRepositoryStatus({ projectNodeId: targetProjectNodeId })

      // Async race defense: ignore if project changed or newer request started or component unmounted
      if (
        !isMountedRef.current ||
        currentReqId !== requestIdRef.current ||
        targetProjectNodeId !== currentProjectNodeIdRef.current
      ) {
        return
      }

      setStatusResult(res)
      setErrorMessage(null)

      if (!res.bound || res.status === 'UNBOUND') {
        setUiState('UNBOUND')
      } else if (res.status === 'BOUND') {
        setUiState('BOUND')
      } else if (res.status === 'STALE') {
        setUiState('STALE')
      } else if (res.status === 'INVALID') {
        setUiState('INVALID')
      } else {
        setUiState('ERROR')
      }

      if (onStatusChange) {
        onStatusChange(res)
      }
    } catch (err: any) {
      if (
        !isMountedRef.current ||
        currentReqId !== requestIdRef.current ||
        targetProjectNodeId !== currentProjectNodeIdRef.current
      ) {
        return
      }

      const errMsg = err?.message || String(err)
      setErrorMessage(errMsg)
      setStatusResult(null)
      setUiState('ERROR')
      if (onStatusChange) {
        onStatusChange(null)
      }
    } finally {
      if (
        isMountedRef.current &&
        currentReqId === requestIdRef.current &&
        targetProjectNodeId === currentProjectNodeIdRef.current
      ) {
        setIsLoading(false)
      }
    }
  }, [projectNodeId, onStatusChange])

  // Project Switch Watcher: clear stale states & trigger fresh status fetch
  useEffect(() => {
    currentProjectNodeIdRef.current = projectNodeId
    requestIdRef.current++
    setPendingSelection(null)
    setErrorMessage(null)
    setBlockedReason(null)
    setStatusResult(null)
    setIsLoading(true)
    setUiState('LOADING')

    refreshStatus()
  }, [projectNodeId, refreshStatus])

  // 1. Initial Binding: Select Folder Step
  const handleSelectFolder = async () => {
    const bridge = window.gravitasDesktop
    if (!bridge?.selectRepositoryFolder) {
      setErrorMessage('Native folder picker API is unavailable on desktop bridge.')
      return
    }

    const capturedProjectNodeId = projectNodeId
    const currentReqId = ++requestIdRef.current
    setUiState('SELECTING')
    setErrorMessage(null)

    try {
      const res = await bridge.selectRepositoryFolder()

      // Async race defense: check project and mount
      if (
        !isMountedRef.current ||
        currentReqId !== requestIdRef.current ||
        capturedProjectNodeId !== currentProjectNodeIdRef.current
      ) {
        return
      }

      // If owner canceled picker, return cleanly without side-effect
      if (res.canceled || !res.selected || !res.folderPath) {
        setPendingSelection(null)
        setUiState(statusResult?.bound ? (statusResult.status as RepositoryCardStatus) : 'UNBOUND')
        return
      }

      // Transition to Review Selection step (DO NOT automatically bind)
      setPendingSelection(res)
      setUiState('REVIEWING_SELECTION')
      setIsExpanded(true)
    } catch (err: any) {
      if (!isMountedRef.current || capturedProjectNodeId !== currentProjectNodeIdRef.current) return
      setErrorMessage(err?.message || 'Folder selection failed.')
      setUiState(statusResult?.bound ? (statusResult.status as RepositoryCardStatus) : 'UNBOUND')
    }
  }

  // 2. Initial Binding: Cancel Selection Review
  const handleCancelReview = () => {
    setPendingSelection(null)
    setUiState(statusResult?.bound ? (statusResult.status as RepositoryCardStatus) : 'UNBOUND')
  }

  // 3. Initial Binding: Confirm Bind Step
  const handleConfirmBind = async () => {
    if (!pendingSelection?.folderPath) return

    const bridge = window.gravitasDesktop
    if (!bridge?.bindWorkspaceRepository) {
      setErrorMessage('Repository binding API is unavailable on desktop bridge.')
      return
    }

    const capturedProjectNodeId = projectNodeId
    const targetPath = pendingSelection.folderPath
    const currentReqId = ++requestIdRef.current
    setUiState('BINDING')
    setErrorMessage(null)

    try {
      await bridge.bindWorkspaceRepository({
        projectNodeId: capturedProjectNodeId,
        repoPath: targetPath,
      })

      if (
        !isMountedRef.current ||
        currentReqId !== requestIdRef.current ||
        capturedProjectNodeId !== currentProjectNodeIdRef.current
      ) {
        return
      }

      setPendingSelection(null)
      await refreshStatus()
      if (onRefreshContinuity) {
        onRefreshContinuity()
      }
    } catch (err: any) {
      if (!isMountedRef.current || capturedProjectNodeId !== currentProjectNodeIdRef.current) return
      setErrorMessage(err?.message || 'Failed to bind repository.')
      setUiState('REVIEWING_SELECTION')
    }
  }

  // 4. Lifecycle: Relink Repository
  const handleRelink = async () => {
    const bridge = window.gravitasDesktop
    if (!bridge?.selectRepositoryFolder || !bridge?.relinkWorkspaceRepository) {
      setErrorMessage('Relink API is unavailable on desktop bridge.')
      return
    }

    const capturedProjectNodeId = projectNodeId
    setErrorMessage(null)
    setBlockedReason(null)

    // First pick candidate new folder
    let folderRes: SelectRepositoryFolderResult
    try {
      folderRes = await bridge.selectRepositoryFolder()
    } catch (err: any) {
      setErrorMessage(err?.message || 'Folder selection failed.')
      return
    }

    if (folderRes.canceled || !folderRes.selected || !folderRes.folderPath) {
      return
    }

    if (!isMountedRef.current || capturedProjectNodeId !== currentProjectNodeIdRef.current) return

    setUiState('RELINKING')
    const currentReqId = ++requestIdRef.current

    try {
      const res: RelinkRepositoryResult = await bridge.relinkWorkspaceRepository({
        projectNodeId: capturedProjectNodeId,
        newRepoPath: folderRes.folderPath,
      })

      if (
        !isMountedRef.current ||
        currentReqId !== requestIdRef.current ||
        capturedProjectNodeId !== currentProjectNodeIdRef.current
      ) {
        return
      }

      if (res.canceled) {
        // Owner canceled native confirmation dialog: preserve binding
        await refreshStatus()
        return
      }

      if (res.blocked || !res.success) {
        const isContinuityUnverified =
          res.code === 'ERR_CONTINUITY_STATE_UNVERIFIED' ||
          (res.message && res.message.includes('ERR_CONTINUITY_STATE_UNVERIFIED'))
        setBlockedReason(
          isContinuityUnverified
            ? 'Repository relink is blocked: Active handoff bundles, unconsumed continuity receipts, or frozen lifecycle governance require resolving continuity state before changing repository bindings.'
            : res.message || 'Repository relink was blocked by backend safety checks.'
        )
        setUiState('BLOCKED')
        await refreshStatus()
        return
      }

      await refreshStatus()
      if (onRefreshContinuity) {
        onRefreshContinuity()
      }
    } catch (err: any) {
      if (!isMountedRef.current || capturedProjectNodeId !== currentProjectNodeIdRef.current) return
      const errMsg = err?.message || String(err)
      if (errMsg.includes('ERR_CONTINUITY_STATE_UNVERIFIED')) {
        setBlockedReason(
          'Repository relink is blocked: Active handoff bundles, unconsumed continuity receipts, or frozen lifecycle governance require resolving continuity state before changing repository bindings.'
        )
        setUiState('BLOCKED')
      } else {
        setErrorMessage(errMsg)
        setUiState('ERROR')
      }
      await refreshStatus()
    }
  }

  // 5. Lifecycle: Unbind Repository
  const handleUnbind = async () => {
    const bridge = window.gravitasDesktop
    if (!bridge?.unbindWorkspaceRepository) {
      setErrorMessage('Unbind API is unavailable on desktop bridge.')
      return
    }

    const capturedProjectNodeId = projectNodeId
    setErrorMessage(null)
    setBlockedReason(null)
    setUiState('UNBINDING')
    const currentReqId = ++requestIdRef.current

    try {
      const res: UnbindRepositoryResult = await bridge.unbindWorkspaceRepository({
        projectNodeId: capturedProjectNodeId,
        confirmed: true,
      })

      if (
        !isMountedRef.current ||
        currentReqId !== requestIdRef.current ||
        capturedProjectNodeId !== currentProjectNodeIdRef.current
      ) {
        return
      }

      if (res.canceled) {
        // Owner canceled native confirmation dialog
        await refreshStatus()
        return
      }

      if (res.blocked || !res.success) {
        const isContinuityUnverified =
          res.code === 'ERR_CONTINUITY_STATE_UNVERIFIED' ||
          (res.message && res.message.includes('ERR_CONTINUITY_STATE_UNVERIFIED'))
        setBlockedReason(
          isContinuityUnverified
            ? 'Repository unbind is blocked: Active handoff bundles, unconsumed continuity receipts, or frozen lifecycle governance require resolving continuity state before repository binding can be removed.'
            : res.message || 'Repository unbind was blocked by backend safety checks.'
        )
        setUiState('BLOCKED')
        await refreshStatus()
        return
      }

      await refreshStatus()
      if (onRefreshContinuity) {
        onRefreshContinuity()
      }
    } catch (err: any) {
      if (!isMountedRef.current || capturedProjectNodeId !== currentProjectNodeIdRef.current) return
      const errMsg = err?.message || String(err)
      if (errMsg.includes('ERR_CONTINUITY_STATE_UNVERIFIED')) {
        setBlockedReason(
          'Repository unbind is blocked: Active handoff bundles, unconsumed continuity receipts, or frozen lifecycle governance require resolving continuity state before repository binding can be removed.'
        )
        setUiState('BLOCKED')
      } else {
        setErrorMessage(errMsg)
        setUiState('ERROR')
      }
      await refreshStatus()
    }
  }

  const badgeConfig = computeRepositoryCardState(statusResult, isLoading)

  // Working tree cleanliness display
  const workingTreeClean = statusResult?.isClean
  const workingTreeLabel =
    workingTreeClean === true ? 'Clean' : workingTreeClean === false ? 'Modified Files' : 'Unknown'
  const workingTreeColor =
    workingTreeClean === true ? '#4E9A51' : workingTreeClean === false ? '#D4A373' : '#8A9099'

  const isBusy =
    isLoading ||
    uiState === 'SELECTING' ||
    uiState === 'BINDING' ||
    uiState === 'RELINKING' ||
    uiState === 'UNBINDING'

  return (
    <div
      id="workspace-repository-card"
      role="region"
      aria-label="Workspace Repository Binding"
      style={{
        backgroundColor: tokens.bgElevated,
        border: `1px solid ${tokens.borderHairline}`,
        borderRadius: '6px',
        padding: isCompact ? '6px 12px' : '10px 14px',
        margin: '8px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        fontSize: '11px',
        fontFamily: tokens.fontSans,
        color: tokens.textPrimary,
        boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
      }}
    >
      {/* ── Header Row: Project ID & Binding Status Badge ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <Folder size={14} color={tokens.accentBrass} style={{ flexShrink: 0 }} />
          <span
            style={{
              fontWeight: 600,
              fontSize: '11px',
              color: tokens.textPrimary,
              whiteSpace: 'nowrap',
            }}
          >
            Repository Binding
          </span>
          <span
            id="repo-project-node-id"
            title={`Project Node ID: ${projectNodeId}`}
            style={{
              fontFamily: tokens.fontMono,
              fontSize: '10px',
              color: tokens.textMuted,
              padding: '1px 6px',
              backgroundColor: tokens.bgSurface,
              borderRadius: '3px',
              border: `1px solid ${tokens.borderHairline}`,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: '180px',
              whiteSpace: 'nowrap',
            }}
          >
            {projectNodeId}
          </span>

          {/* Status Badge */}
          <span
            id="repo-status-badge"
            role="status"
            aria-live="polite"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 7px',
              borderRadius: '10px',
              fontSize: '10px',
              fontFamily: tokens.fontMono,
              fontWeight: 700,
              backgroundColor: `${badgeConfig.color}20`,
              color: badgeConfig.color,
              border: `1px solid ${badgeConfig.color}40`,
            }}
          >
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                backgroundColor: badgeConfig.color,
              }}
            />
            [{badgeConfig.label.toUpperCase()}]
          </span>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            id="btn-repo-refresh"
            onClick={refreshStatus}
            disabled={isBusy}
            title="Refresh repository binding status"
            aria-label="Refresh repository binding status"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 8px',
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${tokens.borderHairline}`,
              borderRadius: '3px',
              color: tokens.textSecondary,
              cursor: isBusy ? 'not-allowed' : 'pointer',
              fontSize: '10.5px',
              fontFamily: tokens.fontMono,
            }}
          >
            <RefreshCw size={11} className={isLoading ? 'animate-spin' : undefined} />
            <span>Refresh</span>
          </button>

          {!isCompact && (
            <button
              id="btn-repo-toggle-expand"
              onClick={() => setIsExpanded(!isExpanded)}
              aria-label={isExpanded ? 'Collapse repository card' : 'Expand repository card'}
              style={{
                background: 'transparent',
                border: 'none',
                color: tokens.textMuted,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                padding: '2px',
              }}
            >
              {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          )}
        </div>
      </div>

      {/* ── Expanded Content Area ── */}
      {isExpanded && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {/* Repository Details (When Bound or Stale) */}
          {statusResult?.bound && statusResult.canonicalRoot && (
            <div
              id="repo-details-panel"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '6px',
                backgroundColor: tokens.bgSurface,
                padding: '8px 10px',
                borderRadius: '4px',
                border: `1px solid ${tokens.borderHairline}`,
              }}
            >
              <div>
                <span style={{ fontSize: '10px', color: tokens.textMuted, display: 'block' }}>
                  Canonical Root:
                </span>
                <span
                  id="repo-canonical-path"
                  title={statusResult.canonicalRoot}
                  style={{
                    fontFamily: tokens.fontMono,
                    fontSize: '10.5px',
                    color: tokens.textPrimary,
                    wordBreak: 'break-all',
                  }}
                >
                  {statusResult.canonicalRoot}
                </span>
              </div>

              <div>
                <span style={{ fontSize: '10px', color: tokens.textMuted, display: 'block' }}>
                  Branch / HEAD:
                </span>
                <span
                  id="repo-branch-indicator"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontFamily: tokens.fontMono,
                    fontSize: '10.5px',
                    color: tokens.textPrimary,
                  }}
                >
                  <GitBranch size={11} color={tokens.accentBrass} />
                  <span>{formatGitBranch(statusResult.activeBranch, statusResult.headSha)}</span>
                </span>
              </div>

              <div>
                <span style={{ fontSize: '10px', color: tokens.textMuted, display: 'block' }}>
                  Working Tree:
                </span>
                <span
                  id="repo-working-tree-status"
                  style={{
                    fontFamily: tokens.fontMono,
                    fontSize: '10.5px',
                    fontWeight: 600,
                    color: workingTreeColor,
                  }}
                >
                  {workingTreeLabel}
                </span>
              </div>
            </div>
          )}

          {/* Unbound State Prompt */}
          {(!statusResult?.bound || statusResult.status === 'UNBOUND') &&
            uiState !== 'REVIEWING_SELECTION' && (
              <div
                id="repo-unbound-prompt"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: tokens.bgSurface,
                  padding: '8px 12px',
                  borderRadius: '4px',
                  border: `1px dashed ${tokens.borderHairline}`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <HelpCircle size={14} color={tokens.textMuted} />
                  <span style={{ color: tokens.textSecondary, fontSize: '11px' }}>
                    No Git repository is bound to project "{projectTitle}".
                  </span>
                </div>
                <button
                  id="btn-repo-select-folder"
                  onClick={handleSelectFolder}
                  disabled={isBusy}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 10px',
                    backgroundColor: tokens.accentBrass,
                    border: 'none',
                    borderRadius: '3px',
                    color: '#101214',
                    fontWeight: 600,
                    fontSize: '11px',
                    cursor: isBusy ? 'not-allowed' : 'pointer',
                  }}
                >
                  <FolderCheck size={12} />
                  <span>Select Folder</span>
                </button>
              </div>
            )}

          {/* Initial Binding Review Panel (Step 2: Review Selection) */}
          {uiState === 'REVIEWING_SELECTION' && pendingSelection && (
            <div
              id="repo-pending-review-panel"
              role="alertdialog"
              aria-labelledby="repo-review-title"
              style={{
                backgroundColor: 'rgba(212, 163, 115, 0.08)',
                border: `1px solid ${tokens.accentBrass}`,
                borderRadius: '4px',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CheckCircle2 size={14} color={tokens.accentBrass} />
                <span
                  id="repo-review-title"
                  style={{ fontWeight: 700, fontSize: '11px', color: tokens.accentBrass }}
                >
                  Review Selected Repository
                </span>
              </div>

              <div style={{ fontSize: '11px', color: tokens.textPrimary }}>
                <div>
                  <span style={{ color: tokens.textMuted }}>Path: </span>
                  <span
                    id="repo-review-path"
                    style={{ fontFamily: tokens.fontMono, wordBreak: 'break-all' }}
                  >
                    {pendingSelection.folderPath}
                  </span>
                </div>
                {pendingSelection.activeBranch && (
                  <div>
                    <span style={{ color: tokens.textMuted }}>Branch: </span>
                    <span id="repo-review-branch" style={{ fontFamily: tokens.fontMono }}>
                      {formatGitBranch(pendingSelection.activeBranch, pendingSelection.headSha)}
                    </span>
                  </div>
                )}
              </div>

              <div style={{ fontSize: '10.5px', color: tokens.textMuted }}>
                Binding links this local Git repository to project{' '}
                <strong style={{ color: tokens.textPrimary }}>{projectNodeId}</strong>. Binding requires explicit confirmation.
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                <button
                  id="btn-repo-confirm-bind"
                  onClick={handleConfirmBind}
                  disabled={isBusy}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 12px',
                    backgroundColor: tokens.accentBrass,
                    border: 'none',
                    borderRadius: '3px',
                    color: '#101214',
                    fontWeight: 700,
                    fontSize: '11px',
                    cursor: isBusy ? 'not-allowed' : 'pointer',
                  }}
                >
                  <Check size={12} />
                  <span>Confirm Bind</span>
                </button>
                <button
                  id="btn-repo-cancel-review"
                  onClick={handleCancelReview}
                  disabled={isBusy}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 10px',
                    backgroundColor: tokens.bgSurface,
                    border: `1px solid ${tokens.borderHairline}`,
                    borderRadius: '3px',
                    color: tokens.textSecondary,
                    fontSize: '11px',
                    cursor: isBusy ? 'not-allowed' : 'pointer',
                  }}
                >
                  <X size={12} />
                  <span>Cancel</span>
                </button>
              </div>
            </div>
          )}

          {/* Bound Actions (Relink / Unbind) */}
          {statusResult?.bound && uiState !== 'REVIEWING_SELECTION' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '8px',
                paddingTop: '2px',
              }}
            >
              <button
                id="btn-repo-relink"
                onClick={handleRelink}
                disabled={isBusy}
                title="Relink project to a different repository folder"
                aria-label="Relink project to a different repository folder"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '3px 9px',
                  backgroundColor: tokens.bgSurface,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '3px',
                  color: tokens.textPrimary,
                  fontSize: '10.5px',
                  fontFamily: tokens.fontMono,
                  cursor: isBusy ? 'not-allowed' : 'pointer',
                }}
              >
                <LinkIcon size={11} />
                <span>Relink</span>
              </button>

              <button
                id="btn-repo-unbind"
                onClick={handleUnbind}
                disabled={isBusy}
                title="Unbind repository from this project"
                aria-label="Unbind repository from this project"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '3px 9px',
                  backgroundColor: tokens.bgSurface,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '3px',
                  color: '#D9534F',
                  fontSize: '10.5px',
                  fontFamily: tokens.fontMono,
                  cursor: isBusy ? 'not-allowed' : 'pointer',
                }}
              >
                <Unlink size={11} />
                <span>Unbind</span>
              </button>
            </div>
          )}

          {/* Blocked Lifecycle Banner (e.g. ERR_CONTINUITY_STATE_UNVERIFIED) */}
          {blockedReason && (
            <div
              id="repo-blocked-banner"
              role="alert"
              aria-live="polite"
              style={{
                backgroundColor: 'rgba(217, 83, 79, 0.12)',
                border: '1px solid #D9534F',
                borderRadius: '4px',
                padding: '8px 10px',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '8px',
                fontSize: '10.5px',
                color: '#D9534F',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                <ShieldAlert size={14} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{blockedReason}</span>
              </div>
              <button
                id="btn-repo-dismiss-blocked"
                onClick={() => setBlockedReason(null)}
                aria-label="Dismiss blocked notice"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#D9534F',
                  cursor: 'pointer',
                  padding: '2px',
                }}
              >
                <X size={12} />
              </button>
            </div>
          )}

          {/* Actionable Error Banner */}
          {errorMessage && (
            <div
              id="repo-error-banner"
              role="alert"
              aria-live="polite"
              style={{
                backgroundColor: 'rgba(217, 83, 79, 0.1)',
                border: '1px solid rgba(217, 83, 79, 0.4)',
                borderRadius: '4px',
                padding: '8px 10px',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '8px',
                fontSize: '10.5px',
                color: '#D9534F',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{errorMessage}</span>
              </div>
              <button
                id="btn-repo-dismiss-error"
                onClick={() => setErrorMessage(null)}
                aria-label="Dismiss error message"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#D9534F',
                  cursor: 'pointer',
                  padding: '2px',
                }}
              >
                <X size={12} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
