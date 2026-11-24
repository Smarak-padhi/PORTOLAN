/**
 * Gravitas Desktop — Task Brief Atomic Export Backend (M3-C2-A)
 *
 * Implements Mode A Task Brief Export:
 * - Single-use, main-process-owned cryptographic authorization tickets
 * - Separation of preview identity from owner authorization
 * - Strict destination isolation (.gravitas/tasks/<taskId>/ only)
 * - Exclusive staging-directory assembly and atomic rename
 * - Multi-stage raw-byte, Vault revision, and Git HEAD drift revalidation
 * - 4-pass scrubbed output guarantee across all exported files and manifests
 * - Strictly zero external transmission, agent execution, or Git mutations
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { sanitizeOutput } from './main/continuity.js'
import {
  type TaskContextPreviewPayload,
  type TaskContextVaultReader,
  type TaskContextRepoBindingService,
  type RedactionSummary,
  computeRawByteSha256,
  sha256Digest,
} from './task-context.js'
import type { CanonicalVaultDocType, ValidatedRepoContext } from './types.js'
import {
  type TaskExportReceipt,
  type ITaskProvenanceKeyStore,
  type ITaskExportReceiptStore,
  serializeReceiptCanonicalPayload,
  computeReceiptHmac,
} from './task-provenance.js'

// ============================================================================
// Constants & Budgets
// ============================================================================

export const TASK_MANIFEST_SCHEMA_VERSION = 'gravitas.task-manifest.v1' as const
export const TASK_ID_PATTERN = /^task-[a-f0-9]{8,36}$/i
export const DEFAULT_AUTHORIZATION_TTL_MS = 5 * 60 * 1000 // 5 minutes

// ============================================================================
// Error Contract
// ============================================================================

export type TaskExportErrorCode =
  | 'ERR_TASK_EXPORT_UNAUTHORIZED'
  | 'ERR_TASK_EXPORT_AUTHORIZATION_INVALID'
  | 'ERR_TASK_EXPORT_AUTHORIZATION_EXPIRED'
  | 'ERR_TASK_EXPORT_AUTHORIZATION_CONSUMED'
  | 'ERR_TASK_EXPORT_PROJECT_MISMATCH'
  | 'ERR_TASK_EXPORT_BINDING_MISMATCH'
  | 'ERR_TASK_EXPORT_DESTINATION_EXISTS'
  | 'ERR_TASK_EXPORT_INVALID_DESTINATION'
  | 'ERR_TASK_EXPORT_STATE_DRIFT'
  | 'ERR_TASK_EXPORT_WRITE_FAILED'

export class TaskExportError extends Error {
  public readonly code: TaskExportErrorCode
  public readonly projectNodeId?: string | undefined
  public readonly taskId?: string | undefined

  constructor(options: {
    code: TaskExportErrorCode
    message: string
    projectNodeId?: string | undefined
    taskId?: string | undefined
  }) {
    super(sanitizeOutput(options.message))
    this.name = 'TaskExportError'
    this.code = options.code
    this.projectNodeId = options.projectNodeId
    this.taskId = options.taskId ? sanitizeOutput(options.taskId) : undefined
    Object.setPrototypeOf(this, TaskExportError.prototype)
  }
}

// ============================================================================
// Interfaces
// ============================================================================

export interface TaskExportAuthorizationTicket {
  readonly ticketId: string
  readonly projectNodeId: string
  readonly bindingId: string
  readonly canonicalRoot: string
  readonly sourceDigest: string
  readonly stateToken: string
  readonly previewNonce: string
  readonly taskId: string
  readonly issuedAt: string
  readonly expiresAt: string
  readonly hmacSignature: string
}

export interface TaskManifestVaultDocEntry {
  readonly docType: CanonicalVaultDocType
  readonly revisionNumber: number
  readonly rawSha256: string
  readonly scrubbedSha256: string
  readonly scrubbedBytes: number
  readonly exportPath: string
}

export interface TaskManifestRepoFileEntry {
  readonly relativePath: string
  readonly rawSha256: string
  readonly scrubbedSha256: string
  readonly rawBytes: number
  readonly scrubbedBytes: number
  readonly exportPath: string
}

export interface TaskManifest {
  readonly schemaVersion: typeof TASK_MANIFEST_SCHEMA_VERSION
  readonly taskId: string
  readonly createdAt: string
  readonly project: {
    readonly projectNodeId: string
    readonly bindingId: string
    readonly repositoryRoot: string
    readonly activeBranch: string
    readonly headSha: string
  }
  readonly task: {
    readonly title: string
    readonly instructions: string
  }
  readonly snapshot: {
    readonly sourceDigest: string
    readonly stateToken: string
    readonly previewNonce: string
    readonly redactionPolicyVersion: string
  }
  readonly vaultDocs: readonly TaskManifestVaultDocEntry[]
  readonly repoFiles: readonly TaskManifestRepoFileEntry[]
  readonly redactionSummary: RedactionSummary
  readonly aggregateBytes: number
  readonly integrity: {
    readonly manifestSha256: string
    readonly fileHashes: Record<string, string>
  }
}

export interface ExecuteTaskExportInput {
  readonly preview: TaskContextPreviewPayload
  readonly authorizationTicket: TaskExportAuthorizationTicket
}

export interface TaskExportResult {
  readonly success: true
  readonly taskId: string
  readonly exportDirectory: string
  readonly manifestDigest: string
  readonly filesExported: number
  readonly exportedAt: string
  readonly receipt?: TaskExportReceipt | undefined
}

// ============================================================================
// Main-Process Authorization Manager
// ============================================================================

export class TaskExportAuthorizationManager {
  private readonly secretKey: Buffer
  private readonly ticketRegistry = new Map<
    string,
    {
      ticket: TaskExportAuthorizationTicket
      consumed: boolean
    }
  >()

  constructor(secretKeyOverride?: Buffer) {
    this.secretKey = secretKeyOverride ?? randomBytes(32)
  }

  /**
   * Issues a cryptographically signed, single-use authorization ticket.
   * In production, this is invoked only upon explicit owner confirmation (C2-B).
   * In test environments, test harnesses use this to simulate owner approval.
   */
  public issueAuthorizationTicket(params: {
    preview: TaskContextPreviewPayload
    ttlMs?: number
    taskIdOverride?: string
  }): TaskExportAuthorizationTicket {
    const { preview, ttlMs = DEFAULT_AUTHORIZATION_TTL_MS, taskIdOverride } = params
    const ticketId = `authz-${randomBytes(16).toString('hex')}`
    const taskId = taskIdOverride ?? `task-${randomBytes(8).toString('hex')}`

    if (!TASK_ID_PATTERN.test(taskId)) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_INVALID_DESTINATION',
        message: `Generated taskId "${taskId}" does not match required format.`,
        projectNodeId: preview.projectNodeId,
      })
    }

    const now = Date.now()
    const issuedAt = new Date(now).toISOString()
    const expiresAt = new Date(now + ttlMs).toISOString()

    const payloadToSign = [
      ticketId,
      preview.projectNodeId,
      preview.repository.bindingId,
      preview.repository.canonicalRoot,
      preview.sourceDigest,
      preview.stateToken,
      preview.previewNonce,
      taskId,
      issuedAt,
      expiresAt,
    ].join(':')

    const hmacSignature = createHmac('sha256', this.secretKey).update(payloadToSign, 'utf-8').digest('hex')

    const ticket: TaskExportAuthorizationTicket = {
      ticketId,
      projectNodeId: preview.projectNodeId,
      bindingId: preview.repository.bindingId,
      canonicalRoot: preview.repository.canonicalRoot,
      sourceDigest: preview.sourceDigest,
      stateToken: preview.stateToken,
      previewNonce: preview.previewNonce,
      taskId,
      issuedAt,
      expiresAt,
      hmacSignature,
    }

    this.ticketRegistry.set(ticketId, { ticket, consumed: false })
    return ticket
  }

  /**
   * Authenticates and consumes an authorization ticket.
   * Fails closed if the ticket is missing, forged, expired, or already consumed.
   */
  public consumeAuthorization(
    ticket: TaskExportAuthorizationTicket,
    preview: TaskContextPreviewPayload
  ): void {
    if (!ticket || typeof ticket !== 'object' || typeof ticket.ticketId !== 'string') {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_UNAUTHORIZED',
        message: 'Missing or malformed authorization ticket. Owner approval required.',
        projectNodeId: preview.projectNodeId,
      })
    }

    const record = this.ticketRegistry.get(ticket.ticketId)
    if (!record) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_AUTHORIZATION_INVALID',
        message: 'Authorization ticket not found in main-process registry or was forged.',
        projectNodeId: preview.projectNodeId,
      })
    }

    if (record.consumed) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_AUTHORIZATION_CONSUMED',
        message: 'Authorization ticket has already been consumed. Replay is strictly prohibited.',
        projectNodeId: preview.projectNodeId,
        taskId: ticket.taskId,
      })
    }

    // Verify expiry
    if (Date.now() > new Date(ticket.expiresAt).getTime()) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_AUTHORIZATION_EXPIRED',
        message: 'Authorization ticket has expired. Fresh owner approval required.',
        projectNodeId: preview.projectNodeId,
        taskId: ticket.taskId,
      })
    }

    // Verify cryptographic signature
    const payloadToSign = [
      ticket.ticketId,
      ticket.projectNodeId,
      ticket.bindingId,
      ticket.canonicalRoot,
      ticket.sourceDigest,
      ticket.stateToken,
      ticket.previewNonce,
      ticket.taskId,
      ticket.issuedAt,
      ticket.expiresAt,
    ].join(':')

    const expectedSig = createHmac('sha256', this.secretKey).update(payloadToSign, 'utf-8').digest('hex')

    const sigBuf = Buffer.from(ticket.hmacSignature || '', 'utf-8')
    const expBuf = Buffer.from(expectedSig, 'utf-8')

    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_AUTHORIZATION_INVALID',
        message: 'Authorization ticket signature is invalid or tampered.',
        projectNodeId: preview.projectNodeId,
      })
    }

    // Verify binding to preview
    if (ticket.projectNodeId !== preview.projectNodeId) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_PROJECT_MISMATCH',
        message: `Ticket project "${ticket.projectNodeId}" does not match preview project "${preview.projectNodeId}".`,
        projectNodeId: preview.projectNodeId,
      })
    }

    if (ticket.bindingId !== preview.repository.bindingId) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_BINDING_MISMATCH',
        message: 'Ticket repository binding ID does not match preview binding ID.',
        projectNodeId: preview.projectNodeId,
      })
    }

    if (ticket.sourceDigest !== preview.sourceDigest || ticket.stateToken !== preview.stateToken) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_AUTHORIZATION_INVALID',
        message: 'Ticket snapshot digest or state token does not match preview.',
        projectNodeId: preview.projectNodeId,
      })
    }

    // Mark single-use consumption
    record.consumed = true
  }
}

// ============================================================================
// TaskExportService Implementation
// ============================================================================

export class TaskExportService {
  private readonly bindingService: TaskContextRepoBindingService
  private readonly vaultReader: TaskContextVaultReader
  private readonly authManager: TaskExportAuthorizationManager
  private readonly keyStore?: ITaskProvenanceKeyStore | undefined
  private readonly receiptStore?: ITaskExportReceiptStore | undefined

  constructor(dependencies: {
    bindingService: TaskContextRepoBindingService
    vaultReader: TaskContextVaultReader
    authManager: TaskExportAuthorizationManager
    keyStore?: ITaskProvenanceKeyStore | undefined
    receiptStore?: ITaskExportReceiptStore | undefined
  }) {
    if (!dependencies.bindingService) {
      throw new Error('TaskExportService requires bindingService')
    }
    if (!dependencies.vaultReader) {
      throw new Error('TaskExportService requires vaultReader')
    }
    if (!dependencies.authManager) {
      throw new Error('TaskExportService requires authManager')
    }
    this.bindingService = dependencies.bindingService
    this.vaultReader = dependencies.vaultReader
    this.authManager = dependencies.authManager
    this.keyStore = dependencies.keyStore
    this.receiptStore = dependencies.receiptStore
  }

  /**
   * Executes atomic, snapshot-verified task brief export to .gravitas/tasks/<taskId>/.
   * Strictly verifies owner authorization and source raw-byte anti-drift before publishing.
   */
  public async executeExport(input: ExecuteTaskExportInput): Promise<TaskExportResult> {
    if (!input || !input.preview) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_UNAUTHORIZED',
        message: 'Export requires a valid preview payload.',
      })
    }

    const { preview, authorizationTicket } = input
    const projectNodeId = preview.projectNodeId

    // ------------------------------------------------------------------------
    // Step 1: Consume Owner Authorization Ticket (Rejects forged/unapproved requests)
    // ------------------------------------------------------------------------
    this.authManager.consumeAuthorization(authorizationTicket, preview)

    const taskId = authorizationTicket.taskId
    if (!TASK_ID_PATTERN.test(taskId)) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_INVALID_DESTINATION',
        message: `Task ID "${taskId}" contains illegal characters.`,
        projectNodeId,
      })
    }

    // ------------------------------------------------------------------------
    // Step 2: Fresh Live Revalidation of Repository Context
    // ------------------------------------------------------------------------
    let liveRepoContext: ValidatedRepoContext
    try {
      liveRepoContext = await this.bindingService.getValidatedRepoContext(projectNodeId)
    } catch (err: any) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_STATE_DRIFT',
        message: `Repository binding validation failed prior to export: ${err?.message ?? 'binding error'}`,
        projectNodeId,
        taskId,
      })
    }

    // Verify repository identity has not drifted
    if (
      liveRepoContext.canonicalRoot !== preview.repository.canonicalRoot ||
      liveRepoContext.bindingId !== preview.repository.bindingId ||
      liveRepoContext.activeBranch !== preview.repository.activeBranch ||
      liveRepoContext.currentHeadSha !== preview.repository.currentHeadSha
    ) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_STATE_DRIFT',
        message: 'Repository state drifted prior to export (Git HEAD, branch, or root changed).',
        projectNodeId,
        taskId,
      })
    }

    const canonicalRoot = liveRepoContext.canonicalRoot

    // ------------------------------------------------------------------------
    // Step 3: Destination Safety & Symlink/Junction Inspection
    // ------------------------------------------------------------------------
    const gravitasDir = path.join(canonicalRoot, '.gravitas')
    const tasksBaseDir = path.join(gravitasDir, 'tasks')
    const targetDir = path.join(tasksBaseDir, taskId)

    // Inspect .gravitas directory if it exists
    if (fs.existsSync(gravitasDir)) {
      const gStat = fs.lstatSync(gravitasDir)
      if (gStat.isSymbolicLink()) {
        throw new TaskExportError({
          code: 'ERR_TASK_EXPORT_INVALID_DESTINATION',
          message: 'The .gravitas directory is a symbolic link or junction. Export prohibited.',
          projectNodeId,
          taskId,
        })
      }
    }

    // Inspect .gravitas/tasks directory if it exists
    if (fs.existsSync(tasksBaseDir)) {
      const tStat = fs.lstatSync(tasksBaseDir)
      if (tStat.isSymbolicLink()) {
        throw new TaskExportError({
          code: 'ERR_TASK_EXPORT_INVALID_DESTINATION',
          message: 'The .gravitas/tasks directory is a symbolic link or junction. Export prohibited.',
          projectNodeId,
          taskId,
        })
      }
    }

    // Target directory must NOT already exist (no overwrite)
    if (fs.existsSync(targetDir)) {
      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_DESTINATION_EXISTS',
        message: `Task export destination already exists: "${taskId}". Overwriting briefs is prohibited.`,
        projectNodeId,
        taskId,
      })
    }

    // Ensure parent directories exist safely
    fs.mkdirSync(tasksBaseDir, { recursive: true })

    // ------------------------------------------------------------------------
    // Step 4: Strict Pre-Export Raw-Byte & Revision Revalidation (Anti-Drift)
    // ------------------------------------------------------------------------
    // A. Re-verify Vault documents
    for (const desc of preview.sources.filter((s) => s.sourceType === 'vault')) {
      let record: { projectNodeId?: string | undefined; currentContent: string; currentRevision: number } | null = null
      try {
        record = await this.vaultReader.getDocument({
          projectNodeId,
          docType: desc.identifier as CanonicalVaultDocType,
        })
      } catch (err: any) {
        throw new TaskExportError({
          code: 'ERR_TASK_EXPORT_STATE_DRIFT',
          message: `Failed to re-verify Vault document "${desc.identifier}": ${err?.message ?? 'read error'}`,
          projectNodeId,
          taskId,
        })
      }

      if (!record) {
        throw new TaskExportError({
          code: 'ERR_TASK_EXPORT_STATE_DRIFT',
          message: `Vault document "${desc.identifier}" was deleted prior to export.`,
          projectNodeId,
          taskId,
        })
      }

      if (record.currentRevision !== desc.revisionNumber) {
        throw new TaskExportError({
          code: 'ERR_TASK_EXPORT_STATE_DRIFT',
          message: `Vault document "${desc.identifier}" revision changed from r${desc.revisionNumber} to r${record.currentRevision}.`,
          projectNodeId,
          taskId,
        })
      }

      const liveRawSha = computeRawByteSha256(record.currentContent)
      if (liveRawSha !== desc.rawSha256) {
        throw new TaskExportError({
          code: 'ERR_TASK_EXPORT_STATE_DRIFT',
          message: `Vault document "${desc.identifier}" raw content modified prior to export.`,
          projectNodeId,
          taskId,
        })
      }
    }

    // B. Re-verify repository files
    for (const desc of preview.sources.filter((s) => s.sourceType === 'repository')) {
      const fullPath = path.resolve(canonicalRoot, ...desc.identifier.split('/'))

      let stat: fs.Stats
      try {
        stat = fs.lstatSync(fullPath)
      } catch {
        throw new TaskExportError({
          code: 'ERR_TASK_EXPORT_STATE_DRIFT',
          message: `Repository file "${desc.identifier}" was deleted prior to export.`,
          projectNodeId,
          taskId,
        })
      }

      if (stat.isSymbolicLink() || !stat.isFile() || stat.size !== desc.rawBytes) {
        throw new TaskExportError({
          code: 'ERR_TASK_EXPORT_STATE_DRIFT',
          message: `Repository file "${desc.identifier}" attributes or size changed prior to export.`,
          projectNodeId,
          taskId,
        })
      }

      let liveBuffer: Buffer
      try {
        liveBuffer = fs.readFileSync(fullPath)
      } catch (err: any) {
        throw new TaskExportError({
          code: 'ERR_TASK_EXPORT_STATE_DRIFT',
          message: `Failed to read repository file "${desc.identifier}": ${err?.message ?? 'read error'}`,
          projectNodeId,
          taskId,
        })
      }

      const liveRawSha = computeRawByteSha256(liveBuffer)
      if (liveRawSha !== desc.rawSha256) {
        throw new TaskExportError({
          code: 'ERR_TASK_EXPORT_STATE_DRIFT',
          message: `Repository file "${desc.identifier}" raw bytes drifted prior to export (CRLF/LF or content changed).`,
          projectNodeId,
          taskId,
        })
      }
    }

    // ------------------------------------------------------------------------
    // Step 5: Exclusive Staging Directory Assembly & Scrubbed Content Generation
    // ------------------------------------------------------------------------
    const stagingDir = path.join(tasksBaseDir, `.staging-${taskId}-${randomBytes(4).toString('hex')}`)
    fs.mkdirSync(stagingDir, { recursive: true })

    try {
      const fileHashes: Record<string, string> = {}
      let totalFilesExported = 0

      // 1. Export Vault documents
      const vaultExportEntries: TaskManifestVaultDocEntry[] = []
      const vaultSources = preview.sources.filter((s) => s.sourceType === 'vault')
      if (vaultSources.length > 0) {
        const stagingVaultDir = path.join(stagingDir, 'vault')
        fs.mkdirSync(stagingVaultDir, { recursive: true })

        for (const doc of vaultSources) {
          const exportPath = `vault/${doc.identifier}`
          const fullDest = path.join(stagingVaultDir, doc.identifier)
          fs.writeFileSync(fullDest, doc.scrubbedContent, 'utf-8')

          fileHashes[exportPath] = doc.scrubbedSha256
          totalFilesExported++

          vaultExportEntries.push({
            docType: doc.identifier as CanonicalVaultDocType,
            revisionNumber: doc.revisionNumber ?? 1,
            rawSha256: doc.rawSha256,
            scrubbedSha256: doc.scrubbedSha256,
            scrubbedBytes: doc.scrubbedBytes,
            exportPath,
          })
        }
      }

      // 2. Export Repository files
      const repoExportEntries: TaskManifestRepoFileEntry[] = []
      const repoSources = preview.sources.filter((s) => s.sourceType === 'repository')
      if (repoSources.length > 0) {
        const stagingContextDir = path.join(stagingDir, 'context')
        fs.mkdirSync(stagingContextDir, { recursive: true })

        for (const file of repoSources) {
          const exportPath = `context/${file.identifier}`
          const fullDest = path.join(stagingContextDir, ...file.identifier.split('/'))
          fs.mkdirSync(path.dirname(fullDest), { recursive: true })
          fs.writeFileSync(fullDest, file.scrubbedContent, 'utf-8')

          fileHashes[exportPath] = file.scrubbedSha256
          totalFilesExported++

          repoExportEntries.push({
            relativePath: file.identifier,
            rawSha256: file.rawSha256,
            scrubbedSha256: file.scrubbedSha256,
            rawBytes: descOrFallback(file).rawBytes,
            scrubbedBytes: file.scrubbedBytes,
            exportPath,
          })
        }
      }

      // 3. Export TASK.md
      const taskMdPath = path.join(stagingDir, 'TASK.md')
      fs.writeFileSync(taskMdPath, preview.previewMarkdown, 'utf-8')
      fileHashes['TASK.md'] = sha256Digest(preview.previewMarkdown)
      totalFilesExported++

      // 4. Generate task.manifest.json
      const unsignedManifest: Omit<TaskManifest, 'integrity'> = {
        schemaVersion: TASK_MANIFEST_SCHEMA_VERSION,
        taskId,
        createdAt: new Date().toISOString(),
        project: {
          projectNodeId: preview.projectNodeId,
          bindingId: liveRepoContext.bindingId,
          repositoryRoot: sanitizeOutput(canonicalRoot),
          activeBranch: liveRepoContext.activeBranch,
          headSha: liveRepoContext.currentHeadSha,
        },
        task: {
          title: preview.taskTitle,
          instructions: preview.taskInstructions,
        },
        snapshot: {
          sourceDigest: preview.sourceDigest,
          stateToken: preview.stateToken,
          previewNonce: preview.previewNonce,
          redactionPolicyVersion: preview.redactionPolicyVersion,
        },
        vaultDocs: vaultExportEntries,
        repoFiles: repoExportEntries,
        redactionSummary: preview.redactionSummary,
        aggregateBytes: preview.aggregateBytes,
      }

      const canonicalManifestJson = JSON.stringify(unsignedManifest, null, 2)
      const manifestSha256 = sha256Digest(canonicalManifestJson)

      const signedManifest: TaskManifest = {
        ...unsignedManifest,
        integrity: {
          manifestSha256,
          fileHashes,
        },
      }

      const signedManifestJson = JSON.stringify(signedManifest, null, 2)
      const finalManifestSha256 = sha256Digest(signedManifestJson)

      const manifestPath = path.join(stagingDir, 'task.manifest.json')
      fs.writeFileSync(manifestPath, signedManifestJson, 'utf-8')
      totalFilesExported++

      // 5. Generate task.manifest.sha256
      const manifestShaPath = path.join(stagingDir, 'task.manifest.sha256')
      fs.writeFileSync(manifestShaPath, `${finalManifestSha256}  task.manifest.json\n`, 'utf-8')
      totalFilesExported++

      // ------------------------------------------------------------------------
      // Step 6: Atomic Publish (Staging-to-Final Rename)
      // ------------------------------------------------------------------------
      // Re-verify destination has not collided during staging
      if (fs.existsSync(targetDir)) {
        throw new TaskExportError({
          code: 'ERR_TASK_EXPORT_DESTINATION_EXISTS',
          message: `Destination directory collided during export assembly: "${taskId}".`,
          projectNodeId,
          taskId,
        })
      }

      fs.renameSync(stagingDir, targetDir)

      // ------------------------------------------------------------------------
      // Step 7: Authenticated Export Receipt Persistence (M4-PROV)
      // ------------------------------------------------------------------------
      let receipt: TaskExportReceipt | undefined
      if (this.keyStore && this.receiptStore) {
        // Validate published bundle exists on disk
        const manifestFinalPath = path.join(targetDir, 'task.manifest.json')
        if (!fs.existsSync(targetDir) || !fs.existsSync(manifestFinalPath)) {
          throw new TaskExportError({
            code: 'ERR_TASK_EXPORT_WRITE_FAILED',
            message: 'Published bundle validation failed prior to receipt persistence.',
            projectNodeId,
            taskId,
          })
        }

        // Retrieve active key from KeyStore
        const { keyId, key } = await this.keyStore.getActiveKey()

        const confirmedAt = authorizationTicket.issuedAt
        const exportedAt = signedManifest.createdAt
        const receiptVersion = 1

        const canonicalPayload = serializeReceiptCanonicalPayload({
          taskId,
          projectNodeId,
          bindingId: liveRepoContext.bindingId,
          manifestSha256: finalManifestSha256,
          baseCommitSha: liveRepoContext.currentHeadSha,
          keyId,
          receiptVersion,
          confirmedAt,
          exportedAt,
        })

        const hmacSignature = computeReceiptHmac(key, canonicalPayload)

        receipt = {
          taskId,
          projectNodeId,
          bindingId: liveRepoContext.bindingId,
          manifestSha256: finalManifestSha256,
          baseCommitSha: liveRepoContext.currentHeadSha,
          keyId,
          hmacSignature,
          receiptVersion,
          exportedAt,
          confirmedAt,
          revokedAt: null,
        }

        // Persist receipt in trusted database
        this.receiptStore.saveReceipt(receipt)
      }

      return {
        success: true,
        taskId,
        exportDirectory: targetDir,
        manifestDigest: finalManifestSha256,
        filesExported: totalFilesExported,
        exportedAt: signedManifest.createdAt,
        receipt,
      }
    } catch (err: any) {
      // Safe cleanup of staging directory on failure
      if (fs.existsSync(stagingDir)) {
        try {
          fs.rmSync(stagingDir, { recursive: true, force: true })
        } catch {}
      }

      if (err instanceof TaskExportError) {
        throw err
      }

      throw new TaskExportError({
        code: 'ERR_TASK_EXPORT_WRITE_FAILED',
        message: `Failed to write task bundle: ${err?.message ?? 'unknown filesystem error'}`,
        projectNodeId,
        taskId,
      })
    }
  }
}

function descOrFallback(file: any): { rawBytes: number } {
  return { rawBytes: typeof file.rawBytes === 'number' ? file.rawBytes : 0 }
}
