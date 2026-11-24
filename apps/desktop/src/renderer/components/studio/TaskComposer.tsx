import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
  FileText,
  CheckCircle2,
  AlertTriangle,
  X,
  Plus,
  Trash2,
  RefreshCw,
  ShieldAlert,
  Eye,
  Download,
  ChevronDown,
  ChevronUp,
  Layers,
  Lock,
  GitBranch,
  Info,
} from 'lucide-react'
import type { FolioThemeTokens } from './telemetryCodexTokens.js'
import type {
  CanonicalVaultDocType,
  PreviewTaskContextInput,
  PreviewTaskContextResult,
  ExportTaskBriefInput,
  ExportTaskBriefResult,
  TaskContextSourceDescriptorDto,
  RedactionSummaryDto,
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

export const MAX_TASK_TITLE_CHARS = 256
export const MAX_TASK_INSTRUCTIONS_CHARS = 10000
export const MAX_REPO_FILES_COUNT = 50
export const MAX_VAULT_DOCS_COUNT = 7
export const MAX_PATH_LENGTH = 1024

export type TaskComposerStatus =
  | 'NO_PROJECT'
  | 'UNBOUND'
  | 'EDITING'
  | 'PREVIEWING'
  | 'PREVIEW_READY'
  | 'EXPORTING'
  | 'CANCELLED'
  | 'STALE'
  | 'BLOCKED'
  | 'ERROR'
  | 'EXPORTED'

export interface TaskComposerValidationResult {
  readonly isValid: boolean
  readonly error?: string
}

/**
 * Validates task composer inputs against C1/B1 limits prior to bridge preview invocation.
 */
export function validateTaskComposerInputs(inputs: {
  readonly projectNodeId?: string | null
  readonly selectedVaultDocs: readonly string[]
  readonly repoFiles: readonly string[]
  readonly taskTitle: string
  readonly taskInstructions: string
}): TaskComposerValidationResult {
  if (!inputs.projectNodeId || !inputs.projectNodeId.trim()) {
    return { isValid: false, error: 'No project selected.' }
  }

  if (inputs.selectedVaultDocs.length === 0 && inputs.repoFiles.length === 0) {
    return {
      isValid: false,
      error: 'At least one Vault document or repository file must be selected.',
    }
  }

  if (inputs.selectedVaultDocs.length > MAX_VAULT_DOCS_COUNT) {
    return {
      isValid: false,
      error: `Exceeds maximum of ${MAX_VAULT_DOCS_COUNT} Vault documents.`,
    }
  }

  for (const doc of inputs.selectedVaultDocs) {
    if (!CANONICAL_VAULT_DOC_TYPES.includes(doc as any)) {
      return { isValid: false, error: `Invalid canonical document: ${doc}` }
    }
  }

  if (inputs.repoFiles.length > MAX_REPO_FILES_COUNT) {
    return {
      isValid: false,
      error: `Exceeds maximum of ${MAX_REPO_FILES_COUNT} repository files.`,
    }
  }

  for (const p of inputs.repoFiles) {
    if (!p || !p.trim()) {
      return { isValid: false, error: 'Repository file path cannot be empty.' }
    }
    if (p.length > MAX_PATH_LENGTH) {
      return {
        isValid: false,
        error: `Path exceeds maximum length of ${MAX_PATH_LENGTH} characters: ${p.slice(0, 30)}...`,
      }
    }
    if (p.includes('\0')) {
      return { isValid: false, error: 'Null bytes are forbidden in repository paths.' }
    }
    if (p.startsWith('/') || p.startsWith('\\') || /^[a-zA-Z]:/.test(p)) {
      return { isValid: false, error: `Absolute paths are forbidden: ${p}` }
    }
    const segments = p.split(/[/\\]/)
    if (segments.some((seg) => seg === '..')) {
      return { isValid: false, error: `Path traversal is forbidden: ${p}` }
    }
  }

  if (inputs.taskTitle.length > MAX_TASK_TITLE_CHARS) {
    return {
      isValid: false,
      error: `Task title exceeds maximum length of ${MAX_TASK_TITLE_CHARS} characters.`,
    }
  }

  if (inputs.taskInstructions.length > MAX_TASK_INSTRUCTIONS_CHARS) {
    return {
      isValid: false,
      error: `Task instructions exceed maximum length of ${MAX_TASK_INSTRUCTIONS_CHARS} characters.`,
    }
  }

  return { isValid: true }
}

/**
 * Maps task IPC error codes and responses into safe, non-sensitive human explanations.
 * Guaranteed never to expose stack traces, absolute paths, or internal secrets.
 */
export function mapTaskErrorCodeToSafeMessage(err: any): {
  code: string
  message: string
  isCancelled: boolean
  isBlocked: boolean
} {
  const code = err?.code || (typeof err === 'string' ? err : 'ERR_TASK_OPERATION_FAILED')
  const rawMsg = err?.message || String(err || '')

  if (code === 'ERR_TASK_EXPORT_CANCELED' || rawMsg.toLowerCase().includes('canceled by owner')) {
    return {
      code: 'ERR_TASK_EXPORT_CANCELED',
      message: 'Task brief export was canceled by owner. No files were written.',
      isCancelled: true,
      isBlocked: false,
    }
  }

  switch (code) {
    case 'ERR_TASK_EXPORT_PREVIEW_EXPIRED':
    case 'ERR_EXPORT_AUTH_EXPIRED':
      return {
        code,
        message: 'The preview has expired (15-minute custody TTL). Please generate a fresh preview.',
        isCancelled: false,
        isBlocked: true,
      }
    case 'ERR_TASK_EXPORT_BINDING_MISMATCH':
    case 'ERR_EXPORT_SOURCE_DRIFT':
      return {
        code,
        message:
          'Repository binding or source files changed since preview was assembled. Export was blocked for safety.',
        isCancelled: false,
        isBlocked: true,
      }
    case 'ERR_TASK_EXPORT_PROJECT_MISMATCH':
      return {
        code,
        message: 'Preview does not belong to the currently active project.',
        isCancelled: false,
        isBlocked: true,
      }
    case 'ERR_TASK_EXPORT_INVALID_PREVIEW':
    case 'ERR_EXPORT_AUTH_INVALID':
    case 'ERR_EXPORT_AUTH_CONSUMED':
      return {
        code,
        message: 'Preview was already consumed or is invalid. Please generate a fresh preview.',
        isCancelled: false,
        isBlocked: true,
      }
    case 'ERR_TASK_EXPORT_UNAUTHORIZED':
      return {
        code,
        message: 'Export request originated from an unauthorized window context.',
        isCancelled: false,
        isBlocked: true,
      }
    case 'ERR_TASK_EXPORT_IN_PROGRESS':
      return {
        code,
        message: 'An export operation for this preview is already in progress.',
        isCancelled: false,
        isBlocked: true,
      }
    case 'ERR_TASK_EXPORT_WINDOW_DESTROYED':
      return {
        code,
        message: 'Application window was closed or unavailable during export confirmation.',
        isCancelled: false,
        isBlocked: true,
      }
    case 'ERR_EXPORT_DESTINATION_UNSAFE':
      return {
        code,
        message: 'Target export directory is unsafe or outside the repository task boundary.',
        isCancelled: false,
        isBlocked: true,
      }
    case 'ERR_EXPORT_COLLISION':
      return {
        code,
        message: 'Task export directory collision detected in repository.',
        isCancelled: false,
        isBlocked: true,
      }
    case 'ERR_EXPORT_PUBLISH_FAILED':
      return {
        code,
        message: 'Failed to atomically publish task bundle to repository filesystem.',
        isCancelled: false,
        isBlocked: true,
      }
    case 'ERR_VAULT_SOURCE_INVALID':
      return {
        code,
        message: 'One or more selected Vault documents could not be resolved or are invalid.',
        isCancelled: false,
        isBlocked: false,
      }
    case 'ERR_REPO_SOURCE_INVALID':
      return {
        code,
        message: 'One or more repository file paths are invalid, protected, or outside repository root.',
        isCancelled: false,
        isBlocked: false,
      }
    case 'ERR_EMPTY_SOURCE_SELECTION':
      return {
        code,
        message: 'At least one Vault document or repository file must be selected.',
        isCancelled: false,
        isBlocked: false,
      }
    case 'ERR_BUDGET_EXCEEDED':
      return {
        code,
        message: 'Task content or file count exceeds budget limitations.',
        isCancelled: false,
        isBlocked: false,
      }
    case 'ERR_SECURITY_RESTRICTION':
      return {
        code,
        message: 'Security policy rejected the requested file or context operation.',
        isCancelled: false,
        isBlocked: true,
      }
    case 'ERR_INVALID_PAYLOAD':
      return {
        code,
        message: 'Invalid payload submitted to task service.',
        isCancelled: false,
        isBlocked: false,
      }
    default:
      return {
        code: typeof code === 'string' ? code : 'ERR_TASK_OPERATION_FAILED',
        message:
          typeof rawMsg === 'string' &&
          rawMsg.length > 0 &&
          !rawMsg.includes('\\') &&
          !rawMsg.includes('/')
            ? rawMsg
            : 'Task operation failed. Check application diagnostics.',
        isCancelled: false,
        isBlocked: false,
      }
  }
}

/**
 * Computes deterministic composer state and user-facing presentation tokens.
 */
export function computeComposerStatus(args: {
  readonly projectNodeId?: string | null
  readonly isRepositoryBound: boolean
  readonly isPreviewing: boolean
  readonly isExporting: boolean
  readonly previewResult: PreviewTaskContextResult | null
  readonly exportResult: ExportTaskBriefResult | null
  readonly isCancelled: boolean
  readonly isStale: boolean
  readonly isBlocked: boolean
  readonly error: string | null
}): {
  status: TaskComposerStatus
  label: string
  color: string
  badgeText: string
} {
  if (!args.projectNodeId || !args.projectNodeId.trim()) {
    return {
      status: 'NO_PROJECT',
      label: 'No Project Selected',
      color: '#8A9099',
      badgeText: 'NO PROJECT',
    }
  }

  if (!args.isRepositoryBound) {
    return {
      status: 'UNBOUND',
      label: 'Repository Unbound',
      color: '#8A9099',
      badgeText: 'UNBOUND',
    }
  }

  if (args.isExporting) {
    return {
      status: 'EXPORTING',
      label: 'Awaiting Owner Confirmation...',
      color: '#D4A373',
      badgeText: 'CONFIRMING',
    }
  }

  if (args.exportResult) {
    return {
      status: 'EXPORTED',
      label: 'Task Brief Published',
      color: '#4E9A51',
      badgeText: 'EXPORTED',
    }
  }

  if (args.isCancelled) {
    return {
      status: 'CANCELLED',
      label: 'Export Canceled by Owner',
      color: '#8A9099',
      badgeText: 'CANCELLED',
    }
  }

  if (args.isBlocked) {
    return {
      status: 'BLOCKED',
      label: 'Operation Blocked',
      color: '#D9534F',
      badgeText: 'BLOCKED',
    }
  }

  if (args.error) {
    return {
      status: 'ERROR',
      label: 'Error',
      color: '#D9534F',
      badgeText: 'ERROR',
    }
  }

  if (args.isPreviewing) {
    return {
      status: 'PREVIEWING',
      label: 'Assembling Context Preview...',
      color: '#D4A373',
      badgeText: 'PREVIEWING',
    }
  }

  if (args.isStale) {
    return {
      status: 'STALE',
      label: 'Preview Outdated',
      color: '#D4A373',
      badgeText: 'STALE',
    }
  }

  if (args.previewResult) {
    return {
      status: 'PREVIEW_READY',
      label: 'Preview Ready for Review',
      color: '#4E9A51',
      badgeText: 'PREVIEW READY',
    }
  }

  return {
    status: 'EDITING',
    label: 'Configure Context Selection',
    color: '#A0A5AC',
    badgeText: 'DRAFT',
  }
}

export interface TaskComposerProps {
  readonly projectNodeId: string
  readonly projectTitle?: string
  readonly tokens: FolioThemeTokens
  readonly repositoryStatus?: WorkspaceRepositoryStatusResult | null
  readonly onTaskExported?: (receipt: ExportTaskBriefResult) => void
  readonly isCompact?: boolean
}

export const TaskComposer: React.FC<TaskComposerProps> = ({
  projectNodeId,
  projectTitle = 'Active Project',
  tokens,
  repositoryStatus,
  onTaskExported,
  isCompact = false,
}) => {
  // Expansion toggle state
  const [isExpanded, setIsExpanded] = useState<boolean>(!isCompact)

  // Source selection states (strict zero-implicit selection)
  const [selectedVaultDocs, setSelectedVaultDocs] = useState<readonly string[]>([])
  const [repoFiles, setRepoFiles] = useState<readonly string[]>([])
  const [newRepoPathInput, setNewRepoPathInput] = useState<string>('')

  // Task details
  const [taskTitle, setTaskTitle] = useState<string>('')
  const [taskInstructions, setTaskInstructions] = useState<string>('')

  // Validation & error states
  const [validationError, setValidationError] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [blockedReason, setBlockedReason] = useState<string | null>(null)
  const [isCancelled, setIsCancelled] = useState<boolean>(false)
  const [isStale, setIsStale] = useState<boolean>(false)

  // Authoritative preview & export results
  const [previewResult, setPreviewResult] = useState<PreviewTaskContextResult | null>(null)
  const [isPreviewing, setIsPreviewing] = useState<boolean>(false)
  const [exportResult, setExportResult] = useState<ExportTaskBriefResult | null>(null)
  const [isExporting, setIsExporting] = useState<boolean>(false)

  // Screen-reader live announcement state
  const [liveMessage, setLiveMessage] = useState<string>('')

  // Resolved repository status (from prop or internal check)
  const [internalRepoStatus, setInternalRepoStatus] = useState<WorkspaceRepositoryStatusResult | null>(
    repositoryStatus ?? null
  )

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

  // Sync prop repositoryStatus to state
  useEffect(() => {
    if (repositoryStatus !== undefined) {
      setInternalRepoStatus(repositoryStatus)
    }
  }, [repositoryStatus])

  // Internal repository binding check if not supplied by prop
  const verifyRepoBinding = useCallback(async (targetProjId: string, reqId: number) => {
    const bridge = window.gravitasDesktop
    if (!bridge?.getWorkspaceRepositoryStatus || !targetProjId.trim()) {
      return
    }
    try {
      const res = await bridge.getWorkspaceRepositoryStatus({ projectNodeId: targetProjId })
      if (
        isMountedRef.current &&
        reqId === requestIdRef.current &&
        targetProjId === currentProjectNodeIdRef.current
      ) {
        setInternalRepoStatus(res)
      }
    } catch {
      // Fallback: leave repository status as-is
    }
  }, [])

  // Project Switch Watcher: increment generation, invalidate previews, clear drafts
  useEffect(() => {
    currentProjectNodeIdRef.current = projectNodeId
    const currentReqId = ++requestIdRef.current

    // Reset all transient & result states
    setSelectedVaultDocs([])
    setRepoFiles([])
    setNewRepoPathInput('')
    setTaskTitle('')
    setTaskInstructions('')
    setValidationError(null)
    setErrorMessage(null)
    setBlockedReason(null)
    setIsCancelled(false)
    setIsStale(false)
    setPreviewResult(null)
    setIsPreviewing(false)
    setExportResult(null)
    setIsExporting(false)
    setLiveMessage(
      projectNodeId ? `Switched to project ${projectTitle || projectNodeId}.` : 'No project selected.'
    )

    if (projectNodeId && (!repositoryStatus || repositoryStatus.projectNodeId !== projectNodeId)) {
      verifyRepoBinding(projectNodeId, currentReqId)
    }
  }, [projectNodeId, projectTitle, repositoryStatus, verifyRepoBinding])

  // Compute repository binding readiness
  const isRepositoryBound = Boolean(
    internalRepoStatus &&
      internalRepoStatus.bound &&
      internalRepoStatus.status === 'BOUND' &&
      internalRepoStatus.projectNodeId === projectNodeId
  )

  // Compute overall status representation
  const composerState = computeComposerStatus({
    projectNodeId,
    isRepositoryBound,
    isPreviewing,
    isExporting,
    previewResult,
    exportResult,
    isCancelled,
    isStale,
    isBlocked: Boolean(blockedReason),
    error: errorMessage,
  })

  // Invalidate existing preview whenever inputs change
  const invalidatePreview = useCallback(() => {
    if (previewResult) {
      setPreviewResult(null)
      setIsStale(true)
      setExportResult(null)
      setLiveMessage('Inputs changed. Existing preview invalidated.')
    }
  }, [previewResult])

  // Vault document selection toggle
  const handleToggleVaultDoc = (docType: string) => {
    invalidatePreview()
    setValidationError(null)
    setErrorMessage(null)
    setBlockedReason(null)
    setIsCancelled(false)

    setSelectedVaultDocs((prev) => {
      const next = prev.includes(docType) ? prev.filter((d) => d !== docType) : [...prev, docType]
      setLiveMessage(
        next.includes(docType)
          ? `Added ${docType} to task context selection.`
          : `Removed ${docType} from task context selection.`
      )
      return next
    })
  }

  // Repository path input handling
  const handleAddRepoPath = () => {
    const rawPath = newRepoPathInput.trim()
    if (!rawPath) return

    invalidatePreview()
    setValidationError(null)
    setErrorMessage(null)
    setBlockedReason(null)
    setIsCancelled(false)

    // Immediate sanity check
    if (rawPath.length > MAX_PATH_LENGTH) {
      setValidationError(`Path exceeds maximum length of ${MAX_PATH_LENGTH} characters.`)
      return
    }
    if (rawPath.includes('\0')) {
      setValidationError('Null bytes are forbidden in repository paths.')
      return
    }
    if (rawPath.startsWith('/') || rawPath.startsWith('\\') || /^[a-zA-Z]:/.test(rawPath)) {
      setValidationError('Absolute paths are forbidden. Please enter a repository-relative path.')
      return
    }
    if (rawPath.split(/[/\\]/).some((seg) => seg === '..')) {
      setValidationError('Path traversal (..) is forbidden.')
      return
    }
    if (repoFiles.includes(rawPath)) {
      setValidationError(`Path is already in selection: ${rawPath}`)
      return
    }
    if (repoFiles.length >= MAX_REPO_FILES_COUNT) {
      setValidationError(`Maximum of ${MAX_REPO_FILES_COUNT} repository files reached.`)
      return
    }

    setRepoFiles((prev) => [...prev, rawPath])
    setNewRepoPathInput('')
    setLiveMessage(`Added repository file: ${rawPath}`)
  }

  const handleRemoveRepoPath = (pathToRemove: string) => {
    invalidatePreview()
    setValidationError(null)
    setErrorMessage(null)
    setBlockedReason(null)
    setIsCancelled(false)

    setRepoFiles((prev) => prev.filter((p) => p !== pathToRemove))
    setLiveMessage(`Removed repository file: ${pathToRemove}`)
  }

  // Generate Context Preview
  const handleGeneratePreview = async () => {
    if (isPreviewing || isExporting || !projectNodeId || !isRepositoryBound) {
      return
    }

    const validation = validateTaskComposerInputs({
      projectNodeId,
      selectedVaultDocs,
      repoFiles,
      taskTitle,
      taskInstructions,
    })

    if (!validation.isValid) {
      setValidationError(validation.error || 'Invalid task input.')
      setLiveMessage(`Validation failed: ${validation.error}`)
      return
    }

    const bridge = window.gravitasDesktop
    if (!bridge?.previewTaskContext) {
      setErrorMessage('Task Context Preview bridge API is unavailable on desktop.')
      return
    }

    const currentReqId = ++requestIdRef.current
    const targetProjectNodeId = projectNodeId

    setIsPreviewing(true)
    setValidationError(null)
    setErrorMessage(null)
    setBlockedReason(null)
    setIsCancelled(false)
    setExportResult(null)
    setLiveMessage('Assembling scrubbed task context preview...')

    try {
      const input: PreviewTaskContextInput = {
        projectNodeId: targetProjectNodeId,
        vaultDocTypes: selectedVaultDocs,
        repositoryRelativePaths: repoFiles,
        taskTitle: taskTitle.trim() || undefined,
        taskInstructions: taskInstructions.trim() || undefined,
      }

      const res = await bridge.previewTaskContext(input)

      // Project-switch & race protection: ignore if project changed, newer request, or unmounted
      if (
        !isMountedRef.current ||
        currentReqId !== requestIdRef.current ||
        targetProjectNodeId !== currentProjectNodeIdRef.current
      ) {
        return
      }

      setPreviewResult(res)
      setIsStale(false)
      setLiveMessage(
        `Preview ready: ${res.selectedCounts.totalSources} sources assembled with ${res.redactionSummary.totalRedactions} redactions.`
      )
    } catch (err: any) {
      if (
        !isMountedRef.current ||
        currentReqId !== requestIdRef.current ||
        targetProjectNodeId !== currentProjectNodeIdRef.current
      ) {
        return
      }

      const safe = mapTaskErrorCodeToSafeMessage(err)
      if (safe.isBlocked) {
        setBlockedReason(safe.message)
      } else {
        setErrorMessage(safe.message)
      }
      setPreviewResult(null)
      setLiveMessage(`Preview assembly failed: ${safe.message}`)
    } finally {
      if (
        isMountedRef.current &&
        currentReqId === requestIdRef.current &&
        targetProjectNodeId === currentProjectNodeIdRef.current
      ) {
        setIsPreviewing(false)
      }
    }
  }

  // Export Task Brief with native confirmation
  const handleExportTaskBrief = async () => {
    if (
      isExporting ||
      isPreviewing ||
      !previewResult ||
      !projectNodeId ||
      !isRepositoryBound ||
      isStale
    ) {
      return
    }

    const bridge = window.gravitasDesktop
    if (!bridge?.exportTaskBrief) {
      setErrorMessage('Task Export bridge API is unavailable on desktop.')
      return
    }

    const currentReqId = ++requestIdRef.current
    const targetProjectNodeId = projectNodeId
    const targetNonce = previewResult.previewNonce
    const targetToken = previewResult.stateToken

    setIsExporting(true)
    setErrorMessage(null)
    setBlockedReason(null)
    setIsCancelled(false)
    setLiveMessage('Awaiting native owner confirmation in desktop dialog...')

    try {
      const input: ExportTaskBriefInput = {
        projectNodeId: targetProjectNodeId,
        previewNonce: targetNonce,
        stateToken: targetToken,
      }

      const res = await bridge.exportTaskBrief(input)

      // Project-switch & race defense:
      if (
        !isMountedRef.current ||
        currentReqId !== requestIdRef.current ||
        targetProjectNodeId !== currentProjectNodeIdRef.current
      ) {
        return
      }

      setExportResult(res)
      setPreviewResult(null)
      setIsStale(false)
      setLiveMessage(`Task Brief ${res.taskId} exported successfully to ${res.relativeBundleDirectory}.`)

      if (onTaskExported) {
        onTaskExported(res)
      }
    } catch (err: any) {
      if (
        !isMountedRef.current ||
        currentReqId !== requestIdRef.current ||
        targetProjectNodeId !== currentProjectNodeIdRef.current
      ) {
        return
      }

      const safe = mapTaskErrorCodeToSafeMessage(err)
      if (safe.isCancelled) {
        setIsCancelled(true)
        setPreviewResult(null)
        setLiveMessage('Export was canceled by owner. No files were written.')
      } else if (safe.isBlocked) {
        setBlockedReason(safe.message)
        setLiveMessage(`Export blocked: ${safe.message}`)
      } else {
        setErrorMessage(safe.message)
        setLiveMessage(`Export failed: ${safe.message}`)
      }
    } finally {
      if (
        isMountedRef.current &&
        currentReqId === requestIdRef.current &&
        targetProjectNodeId === currentProjectNodeIdRef.current
      ) {
        setIsExporting(false)
      }
    }
  }

  // Clear / Reset
  const handleReset = () => {
    setSelectedVaultDocs([])
    setRepoFiles([])
    setNewRepoPathInput('')
    setTaskTitle('')
    setTaskInstructions('')
    setValidationError(null)
    setErrorMessage(null)
    setBlockedReason(null)
    setIsCancelled(false)
    setIsStale(false)
    setPreviewResult(null)
    setExportResult(null)
    setLiveMessage('Task composer reset to empty state.')
  }

  const isBusy = isPreviewing || isExporting
  const canPreview =
    Boolean(projectNodeId) &&
    isRepositoryBound &&
    !isBusy &&
    (selectedVaultDocs.length > 0 || repoFiles.length > 0)
  const canExport =
    Boolean(previewResult) &&
    Boolean(projectNodeId) &&
    isRepositoryBound &&
    !isBusy &&
    !isStale &&
    composerState.status === 'PREVIEW_READY'

  return (
    <div
      id="task-composer-container"
      role="region"
      aria-label="Task Context Composer and Export"
      style={{
        margin: '0 12px 12px 12px',
        backgroundColor: tokens.bgElevated,
        border: `1px solid ${tokens.borderHairline}`,
        borderRadius: '6px',
        overflow: 'hidden',
        fontSize: '12px',
        color: tokens.textPrimary,
      }}
    >
      {/* Screen-reader live notification region */}
      <div
        role="status"
        aria-live="polite"
        style={{
          position: 'absolute',
          width: '1px',
          height: '1px',
          padding: 0,
          margin: '-1px',
          overflow: 'hidden',
          clip: 'rect(0, 0, 0, 0)',
          whiteSpace: 'nowrap',
          border: 0,
        }}
      >
        {liveMessage}
      </div>

      {/* Header bar / Collapsible Toggle */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          backgroundColor: tokens.bgMain,
          borderBottom: isExpanded ? `1px solid ${tokens.borderHairline}` : 'none',
          userSelect: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Layers size={14} color={tokens.accentBrass} aria-hidden="true" />
          <span style={{ fontWeight: 700, fontFamily: tokens.fontMono, fontSize: '11px', letterSpacing: '0.05em' }}>
            TASK CONTEXT COMPOSER
          </span>
          <span
            id="task-composer-status-badge"
            style={{
              padding: '2px 6px',
              borderRadius: '3px',
              backgroundColor: `${composerState.color}22`,
              color: composerState.color,
              border: `1px solid ${composerState.color}44`,
              fontSize: '10px',
              fontWeight: 700,
              fontFamily: tokens.fontMono,
            }}
          >
            {composerState.badgeText}
          </span>
        </div>

        <button
          id="task-composer-toggle-btn"
          aria-expanded={isExpanded}
          aria-label={isExpanded ? 'Collapse Task Composer' : 'Expand Task Composer'}
          onClick={() => setIsExpanded((prev) => !prev)}
          style={{
            background: 'transparent',
            border: 'none',
            color: tokens.textMuted,
            cursor: 'pointer',
            padding: '2px',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      {/* Body content when expanded */}
      {isExpanded && (
        <div style={{ padding: '12px' }}>
          {/* No Project Warning */}
          {!projectNodeId && (
            <div
              id="task-composer-no-project-alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                backgroundColor: `${tokens.borderHairline}22`,
                borderRadius: '4px',
                color: tokens.textMuted,
                marginBottom: '12px',
              }}
            >
              <Lock size={14} />
              <span>No project selected. Select a project in Workspace Explorer to compose and export tasks.</span>
            </div>
          )}

          {/* Unbound Repository Warning */}
          {Boolean(projectNodeId) && !isRepositoryBound && (
            <div
              id="task-composer-unbound-alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                backgroundColor: 'rgba(217, 83, 79, 0.1)',
                border: '1px solid rgba(217, 83, 79, 0.3)',
                borderRadius: '4px',
                color: '#D9534F',
                marginBottom: '12px',
              }}
            >
              <AlertTriangle size={14} />
              <span>
                A valid local Git repository must be bound to this project before task preview or export can proceed.
                Use the Workspace Repository Card above to bind a repository.
              </span>
            </div>
          )}

          {/* Step 1: Canonical Vault Document Selection */}
          <div style={{ marginBottom: '14px' }}>
            <div
              style={{
                fontWeight: 600,
                fontSize: '11px',
                color: tokens.textMuted,
                marginBottom: '6px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <FileText size={12} />
              <span>1. CANONICAL VAULT DOCUMENTS ({selectedVaultDocs.length}/7 SELECTED)</span>
            </div>
            <div
              id="task-composer-vault-docs-grid"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
              }}
            >
              {CANONICAL_VAULT_DOC_TYPES.map((docType) => {
                const isSelected = selectedVaultDocs.includes(docType)
                return (
                  <label
                    key={docType}
                    htmlFor={`task-vault-doc-${docType.replace('.', '-')}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 8px',
                      borderRadius: '4px',
                      backgroundColor: isSelected ? `${tokens.accentBrass}22` : tokens.bgMain,
                      border: `1px solid ${isSelected ? tokens.accentBrass : tokens.borderHairline}`,
                      color: isSelected ? tokens.textPrimary : tokens.textMuted,
                      cursor: isRepositoryBound && !isBusy ? 'pointer' : 'not-allowed',
                      fontSize: '11px',
                      fontFamily: tokens.fontMono,
                      userSelect: 'none',
                    }}
                  >
                    <input
                      type="checkbox"
                      id={`task-vault-doc-${docType.replace('.', '-')}`}
                      checked={isSelected}
                      disabled={!isRepositoryBound || isBusy}
                      onChange={() => handleToggleVaultDoc(docType)}
                      aria-label={`Include ${docType}`}
                      style={{ cursor: isRepositoryBound && !isBusy ? 'pointer' : 'not-allowed' }}
                    />
                    <span>{docType}</span>
                  </label>
                )
              })}
            </div>
          </div>

          {/* Step 2: Repository-Relative File Selection */}
          <div style={{ marginBottom: '14px' }}>
            <div
              style={{
                fontWeight: 600,
                fontSize: '11px',
                color: tokens.textMuted,
                marginBottom: '6px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <GitBranch size={12} />
              <span>2. REPOSITORY FILE PATHS ({repoFiles.length}/{MAX_REPO_FILES_COUNT} FILES)</span>
            </div>

            <div style={{ display: 'flex', gap: '6px', marginBottom: '6px' }}>
              <input
                id="task-composer-repo-path-input"
                type="text"
                value={newRepoPathInput}
                disabled={!isRepositoryBound || isBusy}
                placeholder="e.g. src/auth/token.ts (relative to repo root)"
                maxLength={MAX_PATH_LENGTH}
                onChange={(e) => setNewRepoPathInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddRepoPath()
                  }
                }}
                aria-label="Repository relative file path"
                style={{
                  flex: 1,
                  padding: '5px 8px',
                  backgroundColor: tokens.bgMain,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.textPrimary,
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                }}
              />
              <button
                id="task-composer-add-repo-path-btn"
                type="button"
                disabled={!isRepositoryBound || isBusy || !newRepoPathInput.trim()}
                onClick={handleAddRepoPath}
                aria-label="Add repository file path"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '5px 10px',
                  backgroundColor: tokens.bgMain,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.textPrimary,
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: !isRepositoryBound || isBusy || !newRepoPathInput.trim() ? 'not-allowed' : 'pointer',
                  opacity: !isRepositoryBound || isBusy || !newRepoPathInput.trim() ? 0.5 : 1,
                }}
              >
                <Plus size={12} /> Add Path
              </button>
            </div>

            {/* List of currently selected repo files */}
            {repoFiles.length > 0 && (
              <div
                id="task-composer-repo-files-list"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  maxHeight: '120px',
                  overflowY: 'auto',
                  padding: '4px',
                  backgroundColor: tokens.bgMain,
                  borderRadius: '4px',
                  border: `1px solid ${tokens.borderHairline}`,
                }}
              >
                {repoFiles.map((p) => (
                  <div
                    key={p}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '3px 6px',
                      backgroundColor: tokens.bgElevated,
                      borderRadius: '3px',
                      fontSize: '11px',
                      fontFamily: tokens.fontMono,
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove path ${p}`}
                      onClick={() => handleRemoveRepoPath(p)}
                      disabled={isBusy}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: tokens.textMuted,
                        cursor: isBusy ? 'not-allowed' : 'pointer',
                        padding: '1px 3px',
                      }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Step 3: Task Details */}
          <div style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <label
                htmlFor="task-composer-title-input"
                style={{ fontWeight: 600, fontSize: '11px', color: tokens.textMuted }}
              >
                3. TASK TITLE
              </label>
              <span style={{ fontSize: '10px', color: tokens.textMuted, fontFamily: tokens.fontMono }}>
                {taskTitle.length}/{MAX_TASK_TITLE_CHARS}
              </span>
            </div>
            <input
              id="task-composer-title-input"
              type="text"
              value={taskTitle}
              disabled={!isRepositoryBound || isBusy}
              placeholder="e.g. Implement strict authentication token expiry"
              maxLength={MAX_TASK_TITLE_CHARS}
              onChange={(e) => {
                invalidatePreview()
                setTaskTitle(e.target.value)
              }}
              style={{
                width: '100%',
                padding: '6px 8px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '4px',
                color: tokens.textPrimary,
                fontSize: '12px',
                marginBottom: '8px',
                boxSizing: 'border-box',
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <label
                htmlFor="task-composer-instructions-input"
                style={{ fontWeight: 600, fontSize: '11px', color: tokens.textMuted }}
              >
                TASK INSTRUCTIONS
              </label>
              <span style={{ fontSize: '10px', color: tokens.textMuted, fontFamily: tokens.fontMono }}>
                {taskInstructions.length}/{MAX_TASK_INSTRUCTIONS_CHARS}
              </span>
            </div>
            <textarea
              id="task-composer-instructions-input"
              value={taskInstructions}
              disabled={!isRepositoryBound || isBusy}
              placeholder="Provide explicit instructions, acceptance criteria, or constraints for the coding agent."
              maxLength={MAX_TASK_INSTRUCTIONS_CHARS}
              rows={3}
              onChange={(e) => {
                invalidatePreview()
                setTaskInstructions(e.target.value)
              }}
              style={{
                width: '100%',
                padding: '6px 8px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '4px',
                color: tokens.textPrimary,
                fontSize: '12px',
                resize: 'vertical',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Validation / Error / Blocked / Cancelled Notices */}
          {validationError && (
            <div
              id="task-composer-validation-alert"
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                backgroundColor: 'rgba(217, 83, 79, 0.1)',
                border: '1px solid rgba(217, 83, 79, 0.3)',
                borderRadius: '4px',
                color: '#D9534F',
                marginBottom: '12px',
              }}
            >
              <AlertTriangle size={14} />
              <span>{validationError}</span>
            </div>
          )}

          {errorMessage && (
            <div
              id="task-composer-error-alert"
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                backgroundColor: 'rgba(217, 83, 79, 0.1)',
                border: '1px solid rgba(217, 83, 79, 0.3)',
                borderRadius: '4px',
                color: '#D9534F',
                marginBottom: '12px',
              }}
            >
              <AlertTriangle size={14} />
              <span>{errorMessage}</span>
            </div>
          )}

          {blockedReason && (
            <div
              id="task-composer-blocked-alert"
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                backgroundColor: 'rgba(212, 163, 115, 0.15)',
                border: '1px solid rgba(212, 163, 115, 0.4)',
                borderRadius: '4px',
                color: '#D4A373',
                marginBottom: '12px',
              }}
            >
              <ShieldAlert size={14} />
              <span>{blockedReason}</span>
            </div>
          )}

          {isCancelled && (
            <div
              id="task-composer-cancelled-alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                backgroundColor: `${tokens.borderHairline}22`,
                borderRadius: '4px',
                color: tokens.textMuted,
                marginBottom: '12px',
              }}
            >
              <Info size={14} />
              <span>Task brief export was canceled by owner. No files were written to disk.</span>
            </div>
          )}

          {/* Action Buttons Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '14px',
            }}
          >
            <button
              id="task-composer-preview-btn"
              type="button"
              disabled={!canPreview}
              onClick={handleGeneratePreview}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                backgroundColor: canPreview ? tokens.accentBrass : tokens.bgMain,
                color: canPreview ? '#101214' : tokens.textMuted,
                border: `1px solid ${canPreview ? tokens.accentBrass : tokens.borderHairline}`,
                borderRadius: '4px',
                fontSize: '11px',
                fontFamily: tokens.fontMono,
                fontWeight: 700,
                cursor: canPreview ? 'pointer' : 'not-allowed',
                opacity: canPreview ? 1 : 0.6,
              }}
            >
              <Eye size={13} /> {isPreviewing ? 'Assembling Preview...' : 'Preview Task Context'}
            </button>

            <button
              id="task-composer-export-btn"
              type="button"
              disabled={!canExport}
              onClick={handleExportTaskBrief}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                backgroundColor: canExport ? '#4E9A51' : tokens.bgMain,
                color: canExport ? '#FFFFFF' : tokens.textMuted,
                border: `1px solid ${canExport ? '#4E9A51' : tokens.borderHairline}`,
                borderRadius: '4px',
                fontSize: '11px',
                fontFamily: tokens.fontMono,
                fontWeight: 700,
                cursor: canExport ? 'pointer' : 'not-allowed',
                opacity: canExport ? 1 : 0.6,
              }}
            >
              <Download size={13} /> {isExporting ? 'Awaiting Confirmation...' : 'Export Task Brief'}
            </button>

            {(selectedVaultDocs.length > 0 || repoFiles.length > 0 || previewResult || exportResult) && (
              <button
                id="task-composer-reset-btn"
                type="button"
                disabled={isBusy}
                onClick={handleReset}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '6px 10px',
                  backgroundColor: 'transparent',
                  color: tokens.textMuted,
                  border: 'none',
                  fontSize: '11px',
                  cursor: isBusy ? 'not-allowed' : 'pointer',
                  marginLeft: 'auto',
                }}
              >
                <Trash2 size={12} /> Reset
              </button>
            )}
          </div>

          {/* Export Receipt Display */}
          {exportResult && (
            <div
              id="task-composer-export-receipt"
              style={{
                padding: '12px',
                backgroundColor: 'rgba(78, 154, 81, 0.1)',
                border: '1px solid rgba(78, 154, 81, 0.3)',
                borderRadius: '6px',
                marginBottom: '14px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <CheckCircle2 size={16} color="#4E9A51" />
                <span style={{ fontWeight: 700, color: '#4E9A51', fontSize: '12px' }}>
                  TASK BRIEF PUBLISHED SUCCESSFULLY
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px', fontSize: '11px' }}>
                <div>
                  <span style={{ color: tokens.textMuted }}>Task ID: </span>
                  <span style={{ fontFamily: tokens.fontMono, fontWeight: 600 }}>{exportResult.taskId}</span>
                </div>
                <div>
                  <span style={{ color: tokens.textMuted }}>Bundle Directory: </span>
                  <span style={{ fontFamily: tokens.fontMono }}>{exportResult.relativeBundleDirectory}</span>
                </div>
                <div>
                  <span style={{ color: tokens.textMuted }}>Files Exported: </span>
                  <span style={{ fontWeight: 600 }}>{exportResult.filesExported}</span>
                </div>
                <div>
                  <span style={{ color: tokens.textMuted }}>Status: </span>
                  <span style={{ fontFamily: tokens.fontMono, color: '#4E9A51', fontWeight: 600 }}>
                    {exportResult.publicationStatus}
                  </span>
                </div>
                <div>
                  <span style={{ color: tokens.textMuted }}>Scrubbed Bundle Digest: </span>
                  <span style={{ fontFamily: tokens.fontMono }}>
                    {exportResult.scrubbedBundleDigest.slice(0, 16)}...
                  </span>
                </div>
                <div>
                  <span style={{ color: tokens.textMuted }}>Exported At: </span>
                  <span>{new Date(exportResult.exportedAt).toLocaleTimeString()}</span>
                </div>
              </div>
            </div>
          )}

          {/* Preview Details & Scrubbed Content Review */}
          {previewResult && (
            <div
              id="task-composer-preview-container"
              style={{
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '6px',
                backgroundColor: tokens.bgMain,
                padding: '12px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderBottom: `1px solid ${tokens.borderHairline}`,
                  paddingBottom: '8px',
                  marginBottom: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Eye size={14} color={tokens.accentBrass} />
                  <span style={{ fontWeight: 700, fontSize: '11px', fontFamily: tokens.fontMono }}>
                    SCRUBBED CONTEXT PREVIEW
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '8px', fontSize: '10px', color: tokens.textMuted }}>
                  <span>Nonce: {previewResult.previewNonce.slice(0, 8)}...</span>
                  <span>Digest: {previewResult.sourceDigest.slice(0, 8)}...</span>
                </div>
              </div>

              {/* Redaction Summary Chips */}
              <div
                id="task-composer-redaction-summary"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '6px',
                  marginBottom: '10px',
                  fontSize: '11px',
                }}
              >
                <div
                  style={{
                    padding: '3px 8px',
                    borderRadius: '3px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderHairline}`,
                    fontWeight: 600,
                  }}
                >
                  Total Redactions: {previewResult.redactionSummary.totalRedactions}
                </div>
                <div
                  style={{
                    padding: '3px 8px',
                    borderRadius: '3px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderHairline}`,
                  }}
                >
                  API Keys: {previewResult.redactionSummary.categories.apiKeys}
                </div>
                <div
                  style={{
                    padding: '3px 8px',
                    borderRadius: '3px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderHairline}`,
                  }}
                >
                  JWT Tokens: {previewResult.redactionSummary.categories.tokensJwt}
                </div>
                <div
                  style={{
                    padding: '3px 8px',
                    borderRadius: '3px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderHairline}`,
                  }}
                >
                  DB URLs: {previewResult.redactionSummary.categories.dbUrls}
                </div>
                <div
                  style={{
                    padding: '3px 8px',
                    borderRadius: '3px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderHairline}`,
                  }}
                >
                  User Profiles: {previewResult.redactionSummary.categories.userProfiles}
                </div>
              </div>

              {/* Source Descriptors List */}
              <div style={{ marginBottom: '10px' }}>
                <span style={{ fontWeight: 600, fontSize: '10px', color: tokens.textMuted, display: 'block', marginBottom: '4px' }}>
                  INCLUDED SOURCES ({previewResult.sources.length} TOTAL: {previewResult.selectedCounts.vaultDocs} VAULT, {previewResult.selectedCounts.repoFiles} REPO)
                </span>
                <div
                  id="task-composer-sources-descriptors"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    maxHeight: '100px',
                    overflowY: 'auto',
                    fontSize: '10px',
                    fontFamily: tokens.fontMono,
                  }}
                >
                  {previewResult.sources.map((src) => (
                    <div
                      key={`${src.sourceType}:${src.identifier}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '2px 6px',
                        backgroundColor: tokens.bgElevated,
                        borderRadius: '2px',
                      }}
                    >
                      <span>
                        [{src.sourceType.toUpperCase()}] {src.identifier}
                      </span>
                      <span style={{ color: tokens.textMuted }}>
                        {src.scrubbedBytes} bytes (raw {src.rawBytes}b) | {src.redactionsCount} redacts
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Scrubbed Markdown View (Strictly inert pre/code rendering; no dangerouslySetInnerHTML) */}
              <div>
                <span style={{ fontWeight: 600, fontSize: '10px', color: tokens.textMuted, display: 'block', marginBottom: '4px' }}>
                  SCRUBBED BRIEF CONTENT
                </span>
                <pre
                  id="task-composer-preview-content"
                  style={{
                    margin: 0,
                    padding: '8px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderHairline}`,
                    borderRadius: '4px',
                    fontFamily: tokens.fontMono,
                    fontSize: '11px',
                    lineHeight: '1.4',
                    maxHeight: '280px',
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    color: tokens.textPrimary,
                  }}
                >
                  {previewResult.previewMarkdown}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
