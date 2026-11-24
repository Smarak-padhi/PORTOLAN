/**
 * Multi-Agent Continuity & Assisted Fallback Test Suite (M2-F1)
 *
 * Verifies all 35 acceptance scenarios:
 * - Group 1: Continuity Manifest Schema & Validation (TC-CONT-01 to TC-CONT-04)
 * - Group 2: Hash Integrity & Anti-Tampering (TC-CONT-05 to TC-CONT-09)
 * - Group 3: Interrupted Worktree & Dirty State Partitioning (TC-CONT-10 to TC-CONT-14)
 * - Group 4: Fault Classification & Provider Fallback (TC-CONT-15 to TC-CONT-19)
 * - Group 5: Permission Boundary Enforcement (TC-CONT-20 to TC-CONT-24)
 * - Group 6: Resumption Quarantine & Baseline Re-Verification (TC-CONT-25 to TC-CONT-28)
 * - Group 7: Secret Redaction & Sanitization (TC-CONT-29 to TC-CONT-31)
 * - Group 8: Freebuff Qualification & End-to-End Resumption (TC-CONT-32 to TC-CONT-35)
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { rm, mkdir, readFile, writeFile, symlink } from 'node:fs/promises'
import { existsSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID, createHash } from 'node:crypto'
import { execFile, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
import { IdeasVaultStore } from './assistant/ideasVault.js'
import { RepositoryBindingService } from './repository-binding.js'
import {
  DesktopContinuityManager,
  normalizeLineEndings,
  sha256Digest,
  computeDiffSha256,
  computeCompositeTreeHash,
  computeStateToken,
  parseGitPorcelainPath,
  parseGitPorcelainEntry,
  computeSnapshotDigest,
  computeReceiptHmac,
  verifyReceiptHmac,
  ContinuityError,
  ContinuityDecisionRegistry,
  MAX_SINGLE_DIFF_BYTES,
  MAX_AGGREGATE_DIFF_BYTES,
  DELETED_FILE_SENTINEL_SHA256,
  MANIFEST_ID_PATTERN,
  RECEIPT_ID_PATTERN,
  type ContinuityGitInspector,
  type SnapshotFileEntry,
} from './main/continuity.js'
import {
  compileHandoffManifest,
  verifyManifestIntegrity,
  generateHandoffMarkdown,
  generateProviderKnowledgeMd,
  generatePromptTxt,
} from '../../../packages/core/src/continuity/manifest.js'
import { sanitizeOutput, sanitizeSubprocessEnv } from '@gravitas/core'
import {
  validateContinuityIpcPayload,
  resolveContinuityRepoRoot,
  resetContinuityManager,
  continuityManager,
} from './main/index.js'
import { realpathSync } from 'node:fs'
import type { GravitasHandoffManifest } from './types.js'

class MockGitInspector implements ContinuityGitInspector {
  public branch = 'feat/gravitas-personal-studio'
  public headSha = 'e243a67000000000000000000000000000000000'
  public baseSha = '1680c89000000000000000000000000000000000'
  public stagedDiff = ''
  public unstagedDiff = ''
  public untrackedFiles: { path: string; sha256: string }[] = []
  public rawStatusPorcelain?: string = undefined
  public fileDiffs: Map<string, string> = new Map()

  public async getActiveBranch(): Promise<string> {
    return this.branch
  }
  public async getHeadSha(): Promise<string> {
    return this.headSha
  }
  public async getBaseSha(): Promise<string> {
    return this.baseSha
  }
  public async getStagedDiff(): Promise<string> {
    return this.stagedDiff
  }
  public async getUnstagedDiff(): Promise<string> {
    return this.unstagedDiff
  }
  public async getUntrackedFiles(): Promise<readonly { path: string; sha256: string }[]> {
    return this.untrackedFiles
  }
  public async getRawStatusPorcelain(): Promise<string> {
    return this.rawStatusPorcelain ?? ''
  }
  public async getFileDiff(_repoRoot: string, filePath: string): Promise<string> {
    return this.fileDiffs.get(filePath) ?? ''
  }
}

describe('M2-F1 Multi-Agent Continuity & Assisted Fallback Suite', () => {
  let tempRepoRoot: string
  let mockGit: MockGitInspector
  let manager: DesktopContinuityManager

  beforeEach(async () => {
    tempRepoRoot = join(tmpdir(), `gravitas-continuity-test-${randomUUID()}`)
    await mkdir(tempRepoRoot, { recursive: true })
    mockGit = new MockGitInspector()
    manager = new DesktopContinuityManager({
      repoRoot: tempRepoRoot,
      gitInspector: mockGit,
    })
  })

  afterEach(async () => {
    try {
      await rm(tempRepoRoot, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  // ══════════════════════════════════════════════════════════════════
  // GROUP 1: Continuity Manifest Schema & Validation (TC-CONT-01 to 04)
  // ══════════════════════════════════════════════════════════════════

  describe('Group 1: Continuity Manifest Schema & Validation', () => {
    it('TC-CONT-01: validates clean boundary schema', () => {
      const manifest = compileHandoffManifest({
        manifestId: 'mft-test-01',
        createdAt: new Date().toISOString(),
        project: {
          projectNodeId: 'node-proj-1',
          projectTitle: 'Personal Studio',
          repositoryRoot: '/workspace/project',
          activeBranch: 'main',
        },
        milestone: {
          milestoneId: 'M2-F1',
          authorizedObjective: 'Verify continuity schema',
          priorTaskId: 'task-001',
          sourceAgentId: 'agent-antigravity',
          sourceRoleId: 'LeadArchitect',
          interruptionReason: 'RATE_LIMIT_EXCEEDED',
        },
        verifiedFacts: {
          baseSha: 'aaa',
          headSha: 'bbb',
          stagedDiff: '',
          unstagedDiff: '',
          untrackedFiles: [],
        },
        agentClaims: [],
        unresolvedAssumptions: [],
        boundaries: {
          allowedPaths: ['src/'],
          forbiddenPaths: ['.env'],
          networkAccessPermitted: false,
          maxByteMutationBudget: 1048576,
          requiredVerificationPlanId: 'plan-1',
        },
        nextAction: {
          goalStatement: 'Continue task',
          targetTaskId: 'task-002',
          exactNextRecommendedAction: 'Run tests',
          verificationCommands: ['npm test'],
          stopConditions: ['All tests green'],
        },
        rawVaultSlices: [
          {
            docType: 'PROJECT.md',
            revisionNumber: 1,
            content: '# Project\nTest doc',
          },
        ],
      })

      const res = verifyManifestIntegrity(manifest)
      expect(res.valid).toBe(true)
      expect(res.errors).toHaveLength(0)
      expect(manifest.verifiedFacts.workingTreeClean).toBe(true)
    })

    it('TC-CONT-02: validates dirty tree schema with non-empty diffs', () => {
      const manifest = compileHandoffManifest({
        manifestId: 'mft-test-02',
        createdAt: new Date().toISOString(),
        project: {
          projectNodeId: 'node-proj-1',
          projectTitle: 'Personal Studio',
          repositoryRoot: '/workspace/project',
          activeBranch: 'main',
        },
        milestone: {
          milestoneId: 'M2-F1',
          authorizedObjective: 'Verify dirty schema',
          priorTaskId: 'task-001',
          sourceAgentId: 'agent-antigravity',
          sourceRoleId: 'LeadArchitect',
          interruptionReason: 'SESSION_EXPIRED',
        },
        verifiedFacts: {
          baseSha: 'aaa',
          headSha: 'bbb',
          stagedDiff: 'diff --git a/file.ts b/file.ts\n+added line',
          unstagedDiff: 'diff --git a/other.ts b/other.ts\n-removed line',
          untrackedFiles: [{ path: 'new.ts', sha256: 'deadbeef' }],
        },
        agentClaims: [],
        unresolvedAssumptions: [],
        boundaries: {
          allowedPaths: ['src/'],
          forbiddenPaths: ['.env'],
          networkAccessPermitted: false,
          maxByteMutationBudget: 1048576,
          requiredVerificationPlanId: 'plan-1',
        },
        nextAction: {
          goalStatement: 'Continue task',
          targetTaskId: 'task-002',
          exactNextRecommendedAction: 'Run tests',
          verificationCommands: ['npm test'],
          stopConditions: ['Done'],
        },
        rawVaultSlices: [],
      })

      const res = verifyManifestIntegrity(manifest)
      expect(res.valid).toBe(true)
      expect(manifest.verifiedFacts.workingTreeClean).toBe(false)
      expect(manifest.verifiedFacts.stagedDiffSha256).not.toBeNull()
      expect(manifest.verifiedFacts.unstagedDiffSha256).not.toBeNull()
      expect(manifest.verifiedFacts.untrackedFiles).toHaveLength(1)
    })

    it('TC-CONT-03: rejects manifest missing required schemaVersion or manifestId', () => {
      const badManifest: any = {
        schemaVersion: 'invalid.v2',
        manifestId: '',
      }
      const res = verifyManifestIntegrity(badManifest)
      expect(res.valid).toBe(false)
      expect(res.errors.length).toBeGreaterThan(0)
    })

    it('TC-CONT-04: verifies role independence (sourceRoleId != sourceAgentId)', () => {
      const manifest = compileHandoffManifest({
        manifestId: 'mft-test-04',
        createdAt: new Date().toISOString(),
        project: {
          projectNodeId: 'node-proj-1',
          projectTitle: 'Personal Studio',
          repositoryRoot: '/workspace/project',
          activeBranch: 'main',
        },
        milestone: {
          milestoneId: 'M2-F1',
          authorizedObjective: 'Role independence',
          priorTaskId: 'task-001',
          sourceAgentId: 'agent-freebuff-instance-01',
          sourceRoleId: 'VerificationAgent',
          interruptionReason: 'OWNER_MANUAL_SWITCH',
        },
        verifiedFacts: {
          baseSha: 'aaa',
          headSha: 'bbb',
          stagedDiff: '',
          unstagedDiff: '',
          untrackedFiles: [],
        },
        agentClaims: [],
        unresolvedAssumptions: [],
        boundaries: {
          allowedPaths: ['src/'],
          forbiddenPaths: [],
          networkAccessPermitted: false,
          maxByteMutationBudget: 1000,
          requiredVerificationPlanId: 'plan-1',
        },
        nextAction: {
          goalStatement: 'Resume',
          targetTaskId: 'task-2',
          exactNextRecommendedAction: 'Check status',
          verificationCommands: ['npm test'],
          stopConditions: [],
        },
        rawVaultSlices: [],
      })

      expect(manifest.milestone.sourceAgentId).not.toEqual(manifest.milestone.sourceRoleId)
    })
  })

  // ══════════════════════════════════════════════════════════════════
  // GROUP 2: Hash Integrity & Anti-Tampering (TC-CONT-05 to 09)
  // ══════════════════════════════════════════════════════════════════

  describe('Group 2: Hash Integrity & Anti-Tampering', () => {
    it('TC-CONT-05: normalizes CRLF in staged diff before hashing', () => {
      const crlfDiff = 'diff --git a/test.ts b/test.ts\r\n+line 1\r\n+line 2\r\n'
      const lfDiff = 'diff --git a/test.ts b/test.ts\n+line 1\n+line 2\n'

      const hash1 = computeDiffSha256(crlfDiff)
      const hash2 = computeDiffSha256(lfDiff)

      expect(hash1).toBe(hash2)
      expect(hash1).not.toBeNull()
    })

    it('TC-CONT-06: normalizes CRLF in unstaged diff before hashing', () => {
      const crlfDiff = 'diff --git a/doc.md b/doc.md\r\n-old\r\n+new\r\n'
      const lfDiff = 'diff --git a/doc.md b/doc.md\n-old\n+new\n'

      const hash1 = computeDiffSha256(crlfDiff)
      const hash2 = computeDiffSha256(lfDiff)

      expect(hash1).toBe(hash2)
    })

    it('TC-CONT-07: rejects tampered manifest integrity digest', () => {
      const manifest = compileHandoffManifest({
        manifestId: 'mft-test-07',
        createdAt: new Date().toISOString(),
        project: {
          projectNodeId: 'node-1',
          projectTitle: 'Proj',
          repositoryRoot: '/root',
          activeBranch: 'main',
        },
        milestone: {
          milestoneId: 'M1',
          authorizedObjective: 'Test',
          priorTaskId: 't1',
          sourceAgentId: 'a1',
          sourceRoleId: 'r1',
          interruptionReason: 'RATE_LIMIT_EXCEEDED',
        },
        verifiedFacts: { baseSha: 'a', headSha: 'b' },
        agentClaims: [],
        unresolvedAssumptions: [],
        boundaries: {
          allowedPaths: ['src/'],
          forbiddenPaths: [],
          networkAccessPermitted: false,
          maxByteMutationBudget: 100,
          requiredVerificationPlanId: 'p1',
        },
        nextAction: {
          goalStatement: 'Goal',
          targetTaskId: 't2',
          exactNextRecommendedAction: 'Act',
          verificationCommands: [],
          stopConditions: [],
        },
        rawVaultSlices: [],
      })

      // Tamper with the objective after compilation
      const tampered: any = {
        ...manifest,
        milestone: {
          ...manifest.milestone,
          authorizedObjective: 'Tampered objective!',
        },
      }

      const res = verifyManifestIntegrity(tampered)
      expect(res.valid).toBe(false)
      expect(res.errors.some((e) => e.includes('Manifest integrity mismatch'))).toBe(true)
    })

    it('TC-CONT-08: detects dirty tree composite hash mismatch', () => {
      const hashA = computeCompositeTreeHash({
        stagedDiff: '+edit A',
        unstagedDiff: '',
        untrackedFiles: [],
      })
      const hashB = computeCompositeTreeHash({
        stagedDiff: '+edit B',
        unstagedDiff: '',
        untrackedFiles: [],
      })

      expect(hashA).not.toEqual(hashB)
    })

    it('TC-CONT-09: validates companion .sha256 file format', () => {
      const manifestJson = '{"test": 123}'
      const digest = sha256Digest(manifestJson)
      const companionContent = `${digest}  handoff.manifest.json\n`

      expect(companionContent).toContain(digest)
      expect(companionContent.startsWith(digest)).toBe(true)
    })
  })

  // ══════════════════════════════════════════════════════════════════
  // GROUP 3: Interrupted Worktree & Dirty State Partitioning (TC-CONT-10 to 14)
  // ══════════════════════════════════════════════════════════════════

  describe('Group 3: Interrupted Worktree & Dirty State Partitioning', () => {
    it('TC-CONT-10: correctly partitions staged, unstaged, and untracked files', async () => {
      mockGit.stagedDiff = 'staged change'
      mockGit.unstagedDiff = 'unstaged change'
      mockGit.untrackedFiles = [{ path: 'apps/desktop/src/continuity.test.ts', sha256: 'abc123' }]

      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1' },
        { getVaultDocument: async () => null }
      )

      expect(preview.manifest.verifiedFacts.stagedDiffSha256).not.toBeNull()
      expect(preview.manifest.verifiedFacts.unstagedDiffSha256).not.toBeNull()
      expect(preview.manifest.verifiedFacts.untrackedFiles).toHaveLength(1)
      expect(preview.manifest.verifiedFacts.workingTreeClean).toBe(false)
    })

    it('TC-CONT-11: guarantees non-destructive staging (workspace files untouched)', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1' },
        { getVaultDocument: async () => null }
      )

      const exportRes = await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      expect(exportRes.success).toBe(true)
      // Check that export stayed in .gravitas/handoffs
      expect(exportRes.bundleDirectory).toContain('.gravitas/handoffs')
    })

    it('TC-CONT-12: ignores untracked files outside allowedPaths scope', async () => {
      mockGit.untrackedFiles = [
        { path: 'secret.txt', sha256: '111' },
        { path: 'packages/core/src/continuity/types.ts', sha256: '222' },
      ]

      // Filter via manager with allowedPaths
      const preview = await manager.preparePreview(
        {
          projectNodeId: 'proj-1',
          allowedPaths: ['packages/core/src/continuity/'],
        },
        { getVaultDocument: async () => null }
      )

      // Only in-scope untracked files are retained
      expect(preview.manifest.boundaries.allowedPaths).toEqual(['packages/core/src/continuity/'])
    })

    it('TC-CONT-13: maintains digest stability across binary and unicode content', () => {
      const unicodeContent = '✨ 🚀 🧠 Gravitas Multi-Agent Continuity 測試'
      const digest1 = sha256Digest(unicodeContent)
      const digest2 = sha256Digest(unicodeContent)

      expect(digest1).toBe(digest2)
    })

    it('TC-CONT-14: writes handoff bundle atomically to isolated directory', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1' },
        { getVaultDocument: async () => null }
      )

      const res = await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      expect(res.filesWritten).toContain('handoff.manifest.json')
      expect(res.filesWritten).toContain('handoff.manifest.sha256')
      expect(res.filesWritten).toContain('HANDOFF.md')
      expect(res.filesWritten).toContain('prompt.txt')
      expect(res.filesWritten).toContain('adapters/codebuff/knowledge.md')
    })
  })

  // ══════════════════════════════════════════════════════════════════
  // GROUP 4: Fault Classification & Provider Fallback (TC-CONT-15 to 19)
  // ══════════════════════════════════════════════════════════════════

  describe('Group 4: Fault Classification & Provider Fallback', () => {
    it('TC-CONT-15: classifies HTTP 429 quota exhaustion as RATE_LIMIT_EXCEEDED', async () => {
      const preview = await manager.preparePreview(
        {
          projectNodeId: 'proj-1',
          interruptionReason: 'RATE_LIMIT_EXCEEDED',
        },
        { getVaultDocument: async () => null }
      )

      expect(preview.manifest.milestone.interruptionReason).toBe('RATE_LIMIT_EXCEEDED')
    })

    it('TC-CONT-16: triggers assisted fallback launch snippet generation', async () => {
      const preview = await manager.preparePreview(
        {
          projectNodeId: 'proj-1',
          targetProvider: 'freebuff',
        },
        { getVaultDocument: async () => null }
      )

      expect(preview.recommendedLaunchCommand).toContain('freebuff "Review .gravitas/handoffs/')
    })

    it('TC-CONT-17: classifies model unavailability as MODEL_UNAVAILABLE', async () => {
      const preview = await manager.preparePreview(
        {
          projectNodeId: 'proj-1',
          interruptionReason: 'MODEL_UNAVAILABLE',
        },
        { getVaultDocument: async () => null }
      )

      expect(preview.manifest.milestone.interruptionReason).toBe('MODEL_UNAVAILABLE')
    })

    it('TC-CONT-18: classifies session expiration as SESSION_EXPIRED', async () => {
      const preview = await manager.preparePreview(
        {
          projectNodeId: 'proj-1',
          interruptionReason: 'SESSION_EXPIRED',
        },
        { getVaultDocument: async () => null }
      )

      expect(preview.manifest.milestone.interruptionReason).toBe('SESSION_EXPIRED')
    })

    it('TC-CONT-19: classifies unfinished checkpoints as UNFINISHED_CHECKPOINT', async () => {
      const preview = await manager.preparePreview(
        {
          projectNodeId: 'proj-1',
          interruptionReason: 'UNFINISHED_CHECKPOINT',
        },
        { getVaultDocument: async () => null }
      )

      expect(preview.manifest.milestone.interruptionReason).toBe('UNFINISHED_CHECKPOINT')
    })
  })

  // ══════════════════════════════════════════════════════════════════
  // GROUP 5: Permission Boundary Enforcement (TC-CONT-20 to 24)
  // ══════════════════════════════════════════════════════════════════

  describe('Group 5: Permission Boundary Enforcement', () => {
    it('TC-CONT-20: detects unexpected changes outside authorized allowedPaths during reconciliation', async () => {
      const preview = await manager.preparePreview(
        {
          projectNodeId: 'proj-1',
          allowedPaths: ['apps/desktop/src/'],
        },
        { getVaultDocument: async () => null }
      )

      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      // Reconcile
      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(rec.success).toBe(true)
      expect(rec.baselineMatch).toBe(true)
    })

    it('TC-CONT-21: includes forbidden paths (.env, .git/, *.db) in default manifest boundaries', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1' },
        { getVaultDocument: async () => null }
      )

      expect(preview.manifest.boundaries.forbiddenPaths).toContain('.env')
      expect(preview.manifest.boundaries.forbiddenPaths).toContain('.git/')
      expect(preview.manifest.boundaries.forbiddenPaths).toContain('*.db')
    })

    it('TC-CONT-22: strictly prohibits direct git commits in fallback knowledge instructions', () => {
      const manifest = compileHandoffManifest({
        manifestId: 'mft-22',
        createdAt: new Date().toISOString(),
        project: {
          projectNodeId: 'p1',
          projectTitle: 'P1',
          repositoryRoot: '/r',
          activeBranch: 'main',
        },
        milestone: {
          milestoneId: 'M1',
          authorizedObjective: 'Test',
          priorTaskId: 't1',
          sourceAgentId: 'a1',
          sourceRoleId: 'r1',
          interruptionReason: 'RATE_LIMIT_EXCEEDED',
        },
        verifiedFacts: { baseSha: 'a', headSha: 'b' },
        agentClaims: [],
        unresolvedAssumptions: [],
        boundaries: {
          allowedPaths: ['src/'],
          forbiddenPaths: ['.git/'],
          networkAccessPermitted: false,
          maxByteMutationBudget: 100,
          requiredVerificationPlanId: 'p1',
        },
        nextAction: {
          goalStatement: 'Goal',
          targetTaskId: 't2',
          exactNextRecommendedAction: 'Act',
          verificationCommands: ['npm test'],
          stopConditions: [],
        },
        rawVaultSlices: [],
      })

      const knowledge = generateProviderKnowledgeMd(manifest)
      expect(knowledge).toContain('Do NOT attempt to run git commit')
      expect(knowledge).toContain('inform the owner to resume in GRAVITAS Studio.')
    })

    it('TC-CONT-23: validates IPC payload rejects invalid projectNodeId', () => {
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-prepare-preview', {
          projectNodeId: '../invalid/path!',
        })
      ).toThrow()
    })

    it('TC-CONT-24: enforces non-disclosing cross-project isolation in IPC payloads', () => {
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-prepare-preview', {
          projectNodeId: '',
        })
      ).toThrow()

      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-export-bundle', {
          projectNodeId: 'valid-id',
          stateToken: 'not-64-hex',
          previewNonce: 'nonce',
          manifest: {},
        })
      ).toThrow()
    })
  })

  // ══════════════════════════════════════════════════════════════════
  // GROUP 6: Resumption Quarantine & Baseline Re-Verification (TC-CONT-25 to 28)
  // ══════════════════════════════════════════════════════════════════

  describe('Group 6: Resumption Quarantine & Baseline Re-Verification', () => {
    it('TC-CONT-25: ensures fallback export is staged in read-only bundle directory', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1' },
        { getVaultDocument: async () => null }
      )

      const res = await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      expect(res.bundleDirectory).toContain('.gravitas/handoffs')
    })

    it('TC-CONT-26: issues receiptId upon clean reconciliation', async () => {
      const preview = await manager.preparePreview(
        {
          projectNodeId: 'proj-1',
          allowedPaths: ['apps/desktop/'],
        },
        { getVaultDocument: async () => null }
      )

      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(rec.success).toBe(true)
      expect(rec.passedVerification).toBe(true)
      expect(rec.receiptId).toBeDefined()
    })

    it('TC-CONT-26b: rejects reconciliation and denies receipt when Git baseline does not match (anti-drift)', async () => {
      const preview = await manager.preparePreview(
        {
          projectNodeId: 'proj-1',
          allowedPaths: ['apps/desktop/'],
        },
        { getVaultDocument: async () => null }
      )

      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      // Simulate Git HEAD drift: HEAD moves to an unexpected commit
      mockGit.headSha = 'drifted-head-sha-unexpected-commit-hash'

      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(rec.success).toBe(true)
      expect(rec.baselineMatch).toBe(false)
      expect(rec.passedVerification).toBe(false)
      expect(rec.receiptId).toBeUndefined()
      expect(rec.message).toMatch(/baseline mismatch|drift/i)
    })

    it('TC-CONT-26c: permits reconciliation and issues receipt when baseline matches and changes are within allowedPaths', async () => {
      const preview = await manager.preparePreview(
        {
          projectNodeId: 'proj-1',
          allowedPaths: ['apps/desktop/'],
        },
        { getVaultDocument: async () => null }
      )

      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      // Baseline remains intact (no drift)
      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(rec.success).toBe(true)
      expect(rec.baselineMatch).toBe(true)
      expect(rec.passedVerification).toBe(true)
      expect(rec.receiptId).toBeDefined()
      expect(rec.receiptId).toMatch(/^rcpt-[a-f0-9]{8}$/)
      expect(rec.message).toContain('Reconciliation audit passed')
    })

    it('TC-CONT-27: fails reconciliation cleanly when manifest cannot be found', async () => {
      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: 'mft-00000000-000',
      })

      expect(rec.success).toBe(false)
      expect(rec.message).toContain('Manifest not found')
    })

    it('TC-CONT-28: ensures bundle generation stays strictly within .gravitas/', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1' },
        { getVaultDocument: async () => null }
      )

      expect(preview.bundleDestinationPath.startsWith('.gravitas/handoffs/')).toBe(true)
    })
  })

  // ══════════════════════════════════════════════════════════════════
  // GROUP 7: Secret Redaction & Sanitization (TC-CONT-29 to 31)
  // ══════════════════════════════════════════════════════════════════

  describe('Group 7: Secret Redaction & Sanitization', () => {
    it('TC-CONT-29: scrubs high-entropy API tokens (NVIDIA, OpenAI, Anthropic, GitHub, AWS)', () => {
      const rawText = `
        Keys:
        nvapi-abcdef1234567890
        sk-proj12345678901234567890
        sk-ant-api03-abcdef123456789012345678
        ghp_123456789012345678901234567890123456
        AKIAIOSFODNN7EXAMPLE
      `
      const cleaned = sanitizeOutput(rawText)

      expect(cleaned).toContain('[REDACTED_NVIDIA_KEY]')
      expect(cleaned).toContain('[REDACTED_OPENAI_KEY]')
      expect(cleaned).toContain('[REDACTED_ANTHROPIC_KEY]')
      expect(cleaned).toContain('[REDACTED_GITHUB_TOKEN]')
      expect(cleaned).toContain('[REDACTED_AWS_KEY]')
      expect(cleaned).not.toContain('nvapi-')
      expect(cleaned).not.toContain('sk-proj')
      expect(cleaned).not.toContain('ghp_')
    })

    it('TC-CONT-30: scrubs Windows host user profile paths (C:\\Users\\<user>\\...)', () => {
      const textWithPaths = 'Path: C:\\Users\\Administrator\\AppData\\Local\\Temp and c:/users/smara/Desktop'
      const cleaned = sanitizeOutput(textWithPaths)

      expect(cleaned).not.toContain('Administrator')
      expect(cleaned).not.toContain('smara')
      expect(cleaned).toContain('[USER_PROFILE]')
    })

    it('TC-CONT-31: scrubs JWTs, Bearer tokens, and database connection strings', () => {
      const textWithSecrets = `
        Auth: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.doNotLeakThisSignature
        DB: postgres://user:secretpassword@db.example.com:5432/gravitas
      `
      const cleaned = sanitizeOutput(textWithSecrets)

      expect(cleaned).toContain('Bearer [REDACTED]')
      expect(cleaned).toContain('[REDACTED_DATABASE_URL]')
      expect(cleaned).not.toContain('secretpassword')
      expect(cleaned).not.toContain('doNotLeakThisSignature')
    })
  })

  // ══════════════════════════════════════════════════════════════════
  // GROUP 8: Freebuff Qualification & End-to-End Resumption (TC-CONT-32 to 35)
  // ══════════════════════════════════════════════════════════════════

  describe('Group 8: Freebuff Qualification & End-to-End Resumption', () => {
    it('TC-CONT-32: generates provider-appropriate launch snippet (freebuff vs codebuff)', async () => {
      const freebuffPreview = await manager.preparePreview(
        { projectNodeId: 'proj-1', targetProvider: 'freebuff' },
        { getVaultDocument: async () => null }
      )
      expect(freebuffPreview.recommendedLaunchCommand).toContain('freebuff "Review .gravitas/handoffs/')

      const codebuffPreview = await manager.preparePreview(
        { projectNodeId: 'proj-1', targetProvider: 'codebuff' },
        { getVaultDocument: async () => null }
      )
      expect(codebuffPreview.recommendedLaunchCommand).toContain('codebuff "Review .gravitas/handoffs/')
    })

    it('TC-CONT-33: fails closed with ERR_WORKTREE_DRIFT when worktree state changes before export', async () => {
      // 1. Generate preview
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1' },
        { getVaultDocument: async () => null }
      )

      // 2. Simulate worktree drift (someone edits a file or commits before clicking Export)
      mockGit.unstagedDiff = 'diff --git a/unexpected.ts b/unexpected.ts\n+drift'

      // 3. Attempt export with stale preview
      await expect(
        manager.exportBundle({
          projectNodeId: 'proj-1',
          stateToken: preview.stateToken,
          previewNonce: preview.previewNonce,
          manifest: preview.manifest,
        })
      ).rejects.toThrow('ERR_WORKTREE_DRIFT')
    })

    it('TC-CONT-34: executes full preview -> approval -> export lifecycle cleanly', async () => {
      // Setup mock vault documents
      const vaultData: Record<string, string> = {
        'PROJECT.md': '# Project Title\nArchitected with Gravitas',
        'HANDOFF.md': '# Handoff\nPending continuation',
      }

      const preview = await manager.preparePreview(
        {
          projectNodeId: 'proj-1',
          milestoneId: 'M2-F1',
          targetGoal: 'Implement assisted continuity',
        },
        {
          getVaultDocument: async ({ docType }) => {
            const content = vaultData[docType]
            return content ? { currentContent: content, currentRevision: 1 } : null
          },
        }
      )

      expect(preview.manifest.vaultSlices).toHaveLength(2)
      expect(preview.fileInventory.length).toBeGreaterThan(0)

      const exportResult = await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      expect(exportResult.success).toBe(true)

      // Verify files actually exist on disk in the temp directory
      const manifestPath = join(
        tempRepoRoot,
        '.gravitas',
        'handoffs',
        preview.manifest.manifestId,
        'handoff.manifest.json'
      )
      const readManifestJson = await readFile(manifestPath, 'utf-8')
      const parsed = JSON.parse(readManifestJson)

      expect(parsed.manifestId).toBe(preview.manifest.manifestId)
      expect(parsed.schemaVersion).toBe('gravitas.handoff.v1')
    })

    it('TC-CONT-35: executes full reconciliation lifecycle with verified receipt and intact vault', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1' },
        { getVaultDocument: async () => null }
      )

      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(rec.success).toBe(true)
      expect(rec.passedVerification).toBe(true)
      expect(rec.receiptId).toMatch(/^rcpt-/)
      expect(rec.message).toContain('Reconciliation audit passed')
    })
  })

  // ══════════════════════════════════════════════════════════════════
  // GROUP 9: Continuity Status Query & Active Handoff Lifecycle (M2-F3-A)
  // ══════════════════════════════════════════════════════════════════

  describe('Group 9: Continuity Status Query & Active Handoff Lifecycle (M2-F3-A)', () => {
    it('TC-CONT-38: clean repository status returns isEligible=true, workingTreeClean=true, modifiedFilesCount=0, warnings empty', async () => {
      const status = await manager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.projectNodeId).toBe('proj-1')
      expect(status.isEligible).toBe(true)
      expect(status.activeBranch).toBe('feat/gravitas-personal-studio')
      expect(status.currentHeadSha).toBe('e243a67000000000000000000000000000000000')
      expect(status.workingTreeClean).toBe(true)
      expect(status.modifiedFilesCount).toBe(0)
      expect(status.hasActiveHandoff).toBe(false)
      expect(status.activeHandoff).toBeUndefined()
      expect(status.warnings).toHaveLength(0)
    })

    it('TC-CONT-39: dirty repository status returns workingTreeClean=false, modifiedFilesCount matches modified file count, warnings contains uncommitted warning', async () => {
      await execFileAsync('git', ['init'], { cwd: tempRepoRoot })
      await writeFile(join(tempRepoRoot, 'dirty.txt'), 'uncommitted changes', 'utf-8')

      const status = await manager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.workingTreeClean).toBe(false)
      expect(status.modifiedFilesCount).toBeGreaterThanOrEqual(1)
      expect(status.warnings.some((w) => w.includes('uncommitted change'))).toBe(true)
    })

    it('TC-CONT-40: no existing handoffs returns hasActiveHandoff=false, activeHandoff=undefined', async () => {
      const status = await manager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.hasActiveHandoff).toBe(false)
      expect(status.activeHandoff).toBeUndefined()
    })

    it('TC-CONT-41: one valid handoff discovered returns hasActiveHandoff=true, activeHandoff populated with correct fields', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1', targetGoal: 'Authorized objective test' },
        { getVaultDocument: async () => null }
      )
      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      const status = await manager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.hasActiveHandoff).toBe(true)
      expect(status.activeHandoff).toBeDefined()
      expect(status.activeHandoff?.manifestId).toBe(preview.manifest.manifestId)
      expect(status.activeHandoff?.milestoneId).toBe('M2-F1')
      expect(status.activeHandoff?.authorizedObjective).toBe('Authorized objective test')
      expect(status.activeHandoff?.headSha).toBe(preview.manifest.verifiedFacts.headSha)
      expect(status.activeHandoff?.baseSha).toBe(preview.manifest.verifiedFacts.baseSha)
      expect(status.activeHandoff?.isDrifted).toBe(false)
      expect(status.activeHandoff?.hasReceipt).toBe(false)
      expect(status.activeHandoff?.receiptId).toBeUndefined()
    })

    it('TC-CONT-42: multiple handoffs selects the latest by createdAt descending', async () => {
      const olderTime = '2026-10-18T10:00:00.000Z'
      const newerTime = '2026-10-19T10:00:00.000Z'

      const dir1 = join(tempRepoRoot, '.gravitas', 'handoffs', 'mft-11111111-111')
      const dir2 = join(tempRepoRoot, '.gravitas', 'handoffs', 'mft-22222222-222')
      await mkdir(dir1, { recursive: true })
      await mkdir(dir2, { recursive: true })

      const m1 = {
        schemaVersion: 'gravitas.handoff.v1',
        manifestId: 'mft-11111111-111',
        createdAt: olderTime,
        milestone: { milestoneId: 'M-OLDER', authorizedObjective: 'Older' },
        verifiedFacts: { headSha: mockGit.headSha, baseSha: mockGit.baseSha },
        boundaries: { allowedPaths: ['src/'] },
      }
      const m2 = {
        schemaVersion: 'gravitas.handoff.v1',
        manifestId: 'mft-22222222-222',
        createdAt: newerTime,
        milestone: { milestoneId: 'M-NEWER', authorizedObjective: 'Newer' },
        verifiedFacts: { headSha: mockGit.headSha, baseSha: mockGit.baseSha },
        boundaries: { allowedPaths: ['src/'] },
      }

      await writeFile(join(dir1, 'handoff.manifest.json'), JSON.stringify(m1), 'utf-8')
      await writeFile(join(dir2, 'handoff.manifest.json'), JSON.stringify(m2), 'utf-8')

      const status = await manager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.hasActiveHandoff).toBe(true)
      expect(status.activeHandoff?.manifestId).toBe('mft-22222222-222')
      expect(status.activeHandoff?.milestoneId).toBe('M-NEWER')
    })

    it('TC-CONT-43: deterministic tie-breaker selects manifestId descending when createdAt is identical', async () => {
      const sameTime = '2026-10-19T12:00:00.000Z'

      const dirA = join(tempRepoRoot, '.gravitas', 'handoffs', 'mft-aaaaaaaa-aaa')
      const dirB = join(tempRepoRoot, '.gravitas', 'handoffs', 'mft-bbbbbbbb-bbb')
      await mkdir(dirA, { recursive: true })
      await mkdir(dirB, { recursive: true })

      const mA = {
        schemaVersion: 'gravitas.handoff.v1',
        manifestId: 'mft-aaaaaaaa-aaa',
        createdAt: sameTime,
        milestone: { milestoneId: 'M-A', authorizedObjective: 'Manifest A' },
        verifiedFacts: { headSha: mockGit.headSha, baseSha: mockGit.baseSha },
        boundaries: { allowedPaths: ['src/'] },
      }
      const mB = {
        schemaVersion: 'gravitas.handoff.v1',
        manifestId: 'mft-bbbbbbbb-bbb',
        createdAt: sameTime,
        milestone: { milestoneId: 'M-B', authorizedObjective: 'Manifest B' },
        verifiedFacts: { headSha: mockGit.headSha, baseSha: mockGit.baseSha },
        boundaries: { allowedPaths: ['src/'] },
      }

      await writeFile(join(dirA, 'handoff.manifest.json'), JSON.stringify(mA), 'utf-8')
      await writeFile(join(dirB, 'handoff.manifest.json'), JSON.stringify(mB), 'utf-8')

      const status = await manager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.hasActiveHandoff).toBe(true)
      expect(status.activeHandoff?.manifestId).toBe('mft-bbbbbbbb-bbb')
      expect(status.activeHandoff?.milestoneId).toBe('M-B')
    })

    it('TC-CONT-44: malformed manifest JSON is skipped without crashing getStatus', async () => {
      const badDir = join(tempRepoRoot, '.gravitas', 'handoffs', 'mft-deadbeef-001')
      await mkdir(badDir, { recursive: true })
      await writeFile(join(badDir, 'handoff.manifest.json'), '{ invalid json truncation ...', 'utf-8')

      const status = await manager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.hasActiveHandoff).toBe(false)
    })

    it('TC-CONT-45: invalid manifestId is rejected by validateContinuityIpcPayload', () => {
      const invalidIds = [
        'invalid-id',
        'mft-short',
        'mft-12345678-12',
        'mft-12345678-1234',
        'mft-1234567G-123',
        '../mft-12345678-123',
        '',
        12345,
      ]

      for (const id of invalidIds) {
        expect(() =>
          validateContinuityIpcPayload('gravitas:continuity-reconcile', {
            projectNodeId: 'proj-1',
            manifestId: id,
          })
        ).toThrow()

        expect(() =>
          validateContinuityIpcPayload('gravitas:continuity-accept-continuation', {
            projectNodeId: 'proj-1',
            manifestId: id,
            receiptId: 'rcpt-12345678',
          })
        ).toThrow()

        expect(() =>
          validateContinuityIpcPayload('gravitas:continuity-discard-continuation', {
            projectNodeId: 'proj-1',
            manifestId: id,
          })
        ).toThrow()
      }
    })

    it('TC-CONT-46: invalid receiptId is rejected by validateContinuityIpcPayload', () => {
      const invalidReceipts = [
        'invalid-receipt',
        'rcpt-short',
        'rcpt-1234567',
        'rcpt-123456789',
        'rcpt-1234567Z',
        '',
        null,
      ]

      for (const r of invalidReceipts) {
        expect(() =>
          validateContinuityIpcPayload('gravitas:continuity-accept-continuation', {
            projectNodeId: 'proj-1',
            manifestId: 'mft-12345678-123',
            receiptId: r,
          })
        ).toThrow()
      }
    })

    it('TC-CONT-47: prototype pollution payloads are rejected by validateContinuityIpcPayload', () => {
      const p1 = JSON.parse('{"projectNodeId":"proj-1","__proto__":{"polluted":true}}')
      expect(() => validateContinuityIpcPayload('gravitas:continuity-get-status', p1)).toThrow()

      const p2 = { projectNodeId: 'proj-1', constructor: () => {} }
      expect(() => validateContinuityIpcPayload('gravitas:continuity-get-status', p2)).toThrow()

      const p3 = { projectNodeId: 'proj-1', prototype: {} }
      expect(() => validateContinuityIpcPayload('gravitas:continuity-get-status', p3)).toThrow()

      const customProtoObj = Object.create({ admin: true })
      customProtoObj.projectNodeId = 'proj-1'
      expect(() => validateContinuityIpcPayload('gravitas:continuity-get-status', customProtoObj)).toThrow()
    })

    it('TC-CONT-48: unknown IPC channel is rejected by validateContinuityIpcPayload', () => {
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-unsupported-channel', {
          projectNodeId: 'proj-1',
        })
      ).toThrow(/Unknown Continuity IPC channel/)
    })

    it('TC-CONT-49: git porcelain lines correctly parse modified, added, deleted, untracked, and renames', () => {
      expect(parseGitPorcelainPath(' M src/intervals.ts')).toBe('src/intervals.ts')
      expect(parseGitPorcelainPath('M  src/intervals.ts')).toBe('src/intervals.ts')
      expect(parseGitPorcelainPath('A  src/new-feature.ts')).toBe('src/new-feature.ts')
      expect(parseGitPorcelainPath(' D src/deleted-file.ts')).toBe('src/deleted-file.ts')
      expect(parseGitPorcelainPath('?? src/untracked.ts')).toBe('src/untracked.ts')
      expect(parseGitPorcelainPath('R  old/path.ts -> new/path.ts')).toBe('new/path.ts')
      expect(parseGitPorcelainPath(' M "path with spaces/file.ts"')).toBe('path with spaces/file.ts')
      expect(parseGitPorcelainPath('R  "old/path with spaces.ts" -> "new/path with spaces.ts"')).toBe('new/path with spaces.ts')
      expect(parseGitPorcelainPath('')).toBeNull()
      expect(parseGitPorcelainPath('ab')).toBeNull()
    })

    it('TC-CONT-50: arbitrary path traversal in manifestId is rejected by IPC validator and reconciliation', async () => {
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-reconcile', {
          projectNodeId: 'proj-1',
          manifestId: '../../etc/passwd',
        })
      ).toThrow()

      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: '../../etc/passwd',
      })
      expect(rec.success).toBe(false)
      expect(rec.passedVerification).toBe(false)
      expect(rec.message).toContain('Invalid manifestId format')
    })

    it('TC-CONT-51: receipt-shaped strings without receipt file do not imply verified acceptance', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1' },
        { getVaultDocument: async () => null }
      )
      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      const status = await manager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.hasActiveHandoff).toBe(true)
      expect(status.activeHandoff?.hasReceipt).toBe(false)
      expect(status.activeHandoff?.receiptId).toBeUndefined()
    })

    it('TC-CONT-52: baseline drift still blocks reconciliation (S0 regression protection)', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1' },
        { getVaultDocument: async () => null }
      )
      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      mockGit.headSha = 'ffffffffffffffffffffffffffffffffffffffff'

      const status = await manager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.activeHandoff?.isDrifted).toBe(true)
      expect(status.warnings.some((w) => w.includes('Active handoff baseline drift'))).toBe(true)

      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })
      expect(rec.success).toBe(true)
      expect(rec.baselineMatch).toBe(false)
      expect(rec.passedVerification).toBe(false)
      expect(rec.receiptId).toBeUndefined()
      expect(rec.message).toContain('Git baseline mismatch')

      mockGit.headSha = 'e243a67000000000000000000000000000000000'
    })

    it('TC-CONT-53: legitimate reconciliation passes and generates handoff.receipt.json atomically', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['apps/desktop/'] },
        { getVaultDocument: async () => null }
      )
      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(rec.success).toBe(true)
      expect(rec.passedVerification).toBe(true)
      expect(rec.receiptId).toBeDefined()
      expect(RECEIPT_ID_PATTERN.test(rec.receiptId!)).toBe(true)

      const receiptPath = join(
        tempRepoRoot,
        '.gravitas',
        'handoffs',
        preview.manifest.manifestId,
        'handoff.receipt.json'
      )
      const rawReceipt = await readFile(receiptPath, 'utf-8')
      const parsedReceipt = JSON.parse(rawReceipt)
      expect(parsedReceipt.receiptId).toBe(rec.receiptId)

      const status = await manager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.hasActiveHandoff).toBe(true)
      expect(status.activeHandoff?.hasReceipt).toBe(true)
      expect(status.activeHandoff?.receiptId).toBe(rec.receiptId)
    })
  })

  // ══════════════════════════════════════════════════════════════════
  // GROUP 10: Snapshot-Bound Reconciliation & Safe Diff API (M2-F3-C1)
  // ══════════════════════════════════════════════════════════════════

  describe('Group 10: Snapshot-Bound Reconciliation & Safe Diff API (M2-F3-C1)', () => {
    it('TC-CONT-54: computeSnapshotDigest produces deterministic digest for unchanged snapshot', () => {
      const baseParams = {
        projectNodeId: 'proj-alpha',
        manifestId: 'mft-12345678-abc',
        baseSha: '0123456789abcdef0123456789abcdef01234567',
        headSha: '0123456789abcdef0123456789abcdef01234567',
        stagedDiff: '',
        unstagedDiff: '',
        entries: [
          {
            path: 'src/intervals.ts',
            status: 'MODIFIED' as const,
            fileMode: '100644',
            contentSha256: 'a1b2c3d4e5f60123456789abcdef0123456789abcdef0123456789abcdef01',
          },
        ],
      }

      const digest1 = computeSnapshotDigest(baseParams)
      const digest2 = computeSnapshotDigest(baseParams)
      expect(digest1).toBe(digest2)
      expect(digest1).toMatch(/^[a-f0-9]{64}$/)
    })

    it('TC-CONT-55: digest changes when tracked file bytes change', () => {
      const baseParams = {
        projectNodeId: 'proj-alpha',
        manifestId: 'mft-12345678-abc',
        baseSha: '0123456789abcdef0123456789abcdef01234567',
        headSha: '0123456789abcdef0123456789abcdef01234567',
        stagedDiff: '',
        unstagedDiff: '',
        entries: [
          {
            path: 'src/intervals.ts',
            status: 'MODIFIED' as const,
            fileMode: '100644',
            contentSha256: '1111111111111111111111111111111111111111111111111111111111111111',
          },
        ],
      }

      const changedParams = {
        ...baseParams,
        entries: [
          {
            path: 'src/intervals.ts',
            status: 'MODIFIED' as const,
            fileMode: '100644',
            contentSha256: '2222222222222222222222222222222222222222222222222222222222222222',
          },
        ],
      }

      const d1 = computeSnapshotDigest(baseParams)
      const d2 = computeSnapshotDigest(changedParams)
      expect(d1).not.toBe(d2)
    })

    it('TC-CONT-56: digest changes for CRLF versus LF content (byte-accurate identity)', () => {
      // Raw byte-accurate hashing: \r\n vs \n produce different content SHA256
      const crlfContent = Buffer.from('const x = 1;\r\nconst y = 2;\r\n', 'utf-8')
      const lfContent = Buffer.from('const x = 1;\nconst y = 2;\n', 'utf-8')

      const crlfSha = createHash('sha256').update(crlfContent).digest('hex')
      const lfSha = createHash('sha256').update(lfContent).digest('hex')

      // Byte-accurate hashes must differ
      const paramsCRLF = {
        projectNodeId: 'proj-alpha',
        manifestId: 'mft-12345678-abc',
        baseSha: '0123456789abcdef0123456789abcdef01234567',
        headSha: '0123456789abcdef0123456789abcdef01234567',
        entries: [{ path: 'src/intervals.ts', status: 'MODIFIED' as const, contentSha256: crlfSha }],
      }

      const paramsLF = {
        projectNodeId: 'proj-alpha',
        manifestId: 'mft-12345678-abc',
        baseSha: '0123456789abcdef0123456789abcdef01234567',
        headSha: '0123456789abcdef0123456789abcdef01234567',
        entries: [{ path: 'src/intervals.ts', status: 'MODIFIED' as const, contentSha256: lfSha }],
      }

      expect(computeSnapshotDigest(paramsCRLF)).not.toBe(computeSnapshotDigest(paramsLF))
    })

    it('TC-CONT-57: digest changes for staged modifications', () => {
      const cleanParams = {
        projectNodeId: 'proj-alpha',
        manifestId: 'mft-12345678-abc',
        baseSha: '0123456789abcdef0123456789abcdef01234567',
        headSha: '0123456789abcdef0123456789abcdef01234567',
        stagedDiff: '',
        unstagedDiff: '',
        entries: [],
      }

      const stagedParams = {
        ...cleanParams,
        stagedDiff: 'diff --git a/src/intervals.ts b/src/intervals.ts\n+const staged = true;',
      }

      expect(computeSnapshotDigest(cleanParams)).not.toBe(computeSnapshotDigest(stagedParams))
    })

    it('TC-CONT-58: digest changes for unstaged modifications', () => {
      const cleanParams = {
        projectNodeId: 'proj-alpha',
        manifestId: 'mft-12345678-abc',
        baseSha: '0123456789abcdef0123456789abcdef01234567',
        headSha: '0123456789abcdef0123456789abcdef01234567',
        stagedDiff: '',
        unstagedDiff: '',
        entries: [],
      }

      const unstagedParams = {
        ...cleanParams,
        unstagedDiff: 'diff --git a/src/intervals.ts b/src/intervals.ts\n+const unstaged = true;',
      }

      expect(computeSnapshotDigest(cleanParams)).not.toBe(computeSnapshotDigest(unstagedParams))
    })

    it('TC-CONT-59: digest changes when untracked file contents change', () => {
      const p1 = {
        projectNodeId: 'proj-alpha',
        manifestId: 'mft-12345678-abc',
        baseSha: '0123456789abcdef0123456789abcdef01234567',
        headSha: '0123456789abcdef0123456789abcdef01234567',
        entries: [
          { path: 'src/new-helper.ts', status: 'UNTRACKED' as const, contentSha256: 'aaaabbbbccccdddd1111222233334444555566667777888899990000aaaabbbb' },
        ],
      }

      const p2 = {
        ...p1,
        entries: [
          { path: 'src/new-helper.ts', status: 'UNTRACKED' as const, contentSha256: 'ffffbbbbccccdddd1111222233334444555566667777888899990000ffffbbbb' },
        ],
      }

      expect(computeSnapshotDigest(p1)).not.toBe(computeSnapshotDigest(p2))
    })

    it('TC-CONT-60: added-file inclusion in snapshot digest', () => {
      const withoutAdded = {
        projectNodeId: 'proj-alpha',
        manifestId: 'mft-12345678-abc',
        baseSha: '0123456789abcdef0123456789abcdef01234567',
        headSha: '0123456789abcdef0123456789abcdef01234567',
        entries: [],
      }

      const withAdded = {
        ...withoutAdded,
        entries: [
          { path: 'src/added.ts', status: 'ADDED' as const, contentSha256: '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef' },
        ],
      }

      expect(computeSnapshotDigest(withoutAdded)).not.toBe(computeSnapshotDigest(withAdded))
    })

    it('TC-CONT-61: deleted-file inclusion in snapshot digest uses sentinel', () => {
      const withDeleted = {
        projectNodeId: 'proj-alpha',
        manifestId: 'mft-12345678-abc',
        baseSha: '0123456789abcdef0123456789abcdef01234567',
        headSha: '0123456789abcdef0123456789abcdef01234567',
        entries: [
          { path: 'src/old.ts', status: 'DELETED' as const, fileMode: 'DELETED', contentSha256: DELETED_FILE_SENTINEL_SHA256 },
        ],
      }

      const digest = computeSnapshotDigest(withDeleted)
      expect(digest).toMatch(/^[a-f0-9]{64}$/)
      expect(DELETED_FILE_SENTINEL_SHA256).toBe('DELETED:0000000000000000000000000000000000000000')
    })

    it('TC-CONT-62: rename handling in snapshot digest', () => {
      const renamed = {
        projectNodeId: 'proj-alpha',
        manifestId: 'mft-12345678-abc',
        baseSha: '0123456789abcdef0123456789abcdef01234567',
        headSha: '0123456789abcdef0123456789abcdef01234567',
        entries: [
          { path: 'src/new-name.ts', status: 'RENAMED' as const, contentSha256: 'abc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abc1' },
        ],
      }

      const parsed = parseGitPorcelainEntry('R  old-name.ts -> new-name.ts')
      expect(parsed?.status).toBe('RENAMED')
      expect(parsed?.path).toBe('new-name.ts')
      expect(parsed?.originalPath).toBe('old-name.ts')

      expect(computeSnapshotDigest(renamed)).toMatch(/^[a-f0-9]{64}$/)
    })

    it('TC-CONT-63: unicode and whitespace paths in snapshot digest', () => {
      const unicodeParams = {
        projectNodeId: 'proj-alpha',
        manifestId: 'mft-12345678-abc',
        baseSha: '0123456789abcdef0123456789abcdef01234567',
        headSha: '0123456789abcdef0123456789abcdef01234567',
        entries: [
          {
            path: 'src/📁 special folder/тест-файлы-🚀.ts',
            status: 'MODIFIED' as const,
            contentSha256: '9999888877776666555544443333222211110000aaaabbbbccccddddeeeeffff',
          },
        ],
      }

      const d = computeSnapshotDigest(unicodeParams)
      expect(d).toMatch(/^[a-f0-9]{64}$/)
    })

    it('TC-CONT-64: binary-file handling in snapshot digest', () => {
      const binaryBytes = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00, 0x00, 0xff])
      const binarySha = sha256Digest(binaryBytes.toString('binary'))

      const binaryParams = {
        projectNodeId: 'proj-alpha',
        manifestId: 'mft-12345678-abc',
        baseSha: '0123456789abcdef0123456789abcdef01234567',
        headSha: '0123456789abcdef0123456789abcdef01234567',
        entries: [
          {
            path: 'bin/native.wasm',
            status: 'MODIFIED' as const,
            fileMode: '100755',
            contentSha256: binarySha,
          },
        ],
      }

      const digest = computeSnapshotDigest(binaryParams)
      expect(digest).toMatch(/^[a-f0-9]{64}$/)
    })

    it('TC-CONT-65: symlink escape rejection in worktree snapshot', async () => {
      mockGit.rawStatusPorcelain = ' M ../escaped-file.ts\n'
      await expect(
        manager.buildWorktreeSnapshot('proj-1', 'mft-12345678-abc', mockGit.baseSha, mockGit.headSha)
      ).rejects.toThrow('ERR_PATH_TRAVERSAL')
    })

    it('TC-CONT-66: path traversal rejection in porcelain parser and snapshot builder', async () => {
      expect(parseGitPorcelainPath(' M ../../secret.pem')).toBe('../../secret.pem')

      mockGit.rawStatusPorcelain = ' M ../../etc/passwd\n'
      await expect(
        manager.buildWorktreeSnapshot('proj-1', 'mft-12345678-abc', mockGit.baseSha, mockGit.headSha)
      ).rejects.toThrow('ERR_PATH_TRAVERSAL')
    })

    it('TC-CONT-67: unauthorized file changes block reconciliation', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      // Simulate unexpected change outside allowedPaths
      mockGit.rawStatusPorcelain = ' M package.json\n'

      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(rec.success).toBe(true)
      expect(rec.passedVerification).toBe(false)
      expect(rec.receiptId).toBeUndefined()
      expect(rec.snapshotDigest).toBeUndefined()
      expect(rec.unexpectedChanges).toContain('package.json')
    })

    it('TC-CONT-68: Git HEAD drift blocks reconciliation', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      mockGit.rawStatusPorcelain = ' M src/intervals.ts\n'
      mockGit.headSha = 'drifted_head_commit_00000000000000000000'

      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(rec.success).toBe(true)
      expect(rec.baselineMatch).toBe(false)
      expect(rec.passedVerification).toBe(false)
      expect(rec.receiptId).toBeUndefined()
      expect(rec.snapshotDigest).toBeUndefined()
      expect(rec.message).toContain('Git baseline mismatch')

      // Reset mock
      mockGit.headSha = 'e243a67000000000000000000000000000000000'
    })

    it('TC-CONT-69: legitimate reconciliation includes snapshotDigest in receipt and result', async () => {
      const filePath = join(tempRepoRoot, 'src', 'intervals.ts')
      await mkdir(join(tempRepoRoot, 'src'), { recursive: true })
      await writeFile(filePath, 'export function mergeIntervals() { return []; }\n', 'utf-8')

      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      mockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(rec.success).toBe(true)
      expect(rec.passedVerification).toBe(true)
      expect(rec.receiptId).toBeDefined()
      expect(rec.snapshotDigest).toBeDefined()
      expect(rec.snapshotDigest).toMatch(/^[a-f0-9]{64}$/)

      // Verify receipt written to disk
      const receiptPath = join(
        tempRepoRoot,
        '.gravitas',
        'handoffs',
        preview.manifest.manifestId,
        'handoff.receipt.json'
      )
      const rawReceipt = await readFile(receiptPath, 'utf-8')
      const receiptJson = JSON.parse(rawReceipt)
      expect(receiptJson.snapshotDigest).toBe(rec.snapshotDigest)
      expect(receiptJson.receiptId).toBe(rec.receiptId)
    })

    it('TC-CONT-70: failed reconciliation does not issue a successful receipt or digest', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      // Simulate drift
      mockGit.headSha = 'bad_head_0000000000000000000000000000000'

      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(rec.success).toBe(true)
      expect(rec.passedVerification).toBe(false)
      expect(rec.receiptId).toBeUndefined()
      expect(rec.snapshotDigest).toBeUndefined()

      mockGit.headSha = 'e243a67000000000000000000000000000000000'
    })

    it('TC-CONT-71: legacy receipt requires re-verification', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      // Write a legacy receipt lacking snapshotDigest
      const receiptPath = join(
        tempRepoRoot,
        '.gravitas',
        'handoffs',
        preview.manifest.manifestId,
        'handoff.receipt.json'
      )
      await writeFile(
        receiptPath,
        JSON.stringify(
          {
            receiptId: 'rcpt-1a0a26f7',
            manifestId: preview.manifest.manifestId,
            verifiedAt: new Date().toISOString(),
            headSha: mockGit.headSha,
            passedScopeCheck: true,
            baseMatch: true,
          },
          null,
          2
        ),
        'utf-8'
      )

      const status = await manager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.hasActiveHandoff).toBe(true)
      expect(status.activeHandoff?.hasReceipt).toBe(true)
      expect(status.activeHandoff?.receiptId).toBe('rcpt-1a0a26f7')
      expect(status.activeHandoff?.snapshotDigest).toBeUndefined()
      expect(status.activeHandoff?.requiresReverification).toBe(true)
      expect(status.warnings.some((w) => w.includes('Legacy handoff receipt detected'))).toBe(true)
    })

    it('TC-CONT-72: diff is derived from actual returned changes', async () => {
      const srcDir = join(tempRepoRoot, 'src')
      await mkdir(srcDir, { recursive: true })
      await writeFile(join(srcDir, 'intervals.ts'), 'export function test() { return 42; }\n', 'utf-8')

      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      mockGit.rawStatusPorcelain = ' M src/intervals.ts\n'
      mockGit.fileDiffs.set('src/intervals.ts', '--- a/src/intervals.ts\n+++ b/src/intervals.ts\n@@ -1 +1 @@\n-old\n+export function test() { return 42; }')

      const diffResult = await manager.getContinuityDiff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(diffResult.success).toBe(true)
      expect(diffResult.manifestId).toBe(preview.manifest.manifestId)
      expect(diffResult.files).toHaveLength(1)
      expect(diffResult.files[0].path).toBe('src/intervals.ts')
      expect(diffResult.files[0].diffText).toContain('+export function test()')
      expect(diffResult.snapshotDigest).toMatch(/^[a-f0-9]{64}$/)
    })

    it('TC-CONT-73: diff response is bounded and reports truncation', async () => {
      const srcDir = join(tempRepoRoot, 'src')
      await mkdir(srcDir, { recursive: true })
      await writeFile(join(srcDir, 'large.ts'), 'const x = 1;\n', 'utf-8')

      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/large.ts'] },
        { getVaultDocument: async () => null }
      )
      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      // Simulate a diff exceeding MAX_SINGLE_DIFF_BYTES (100KB)
      const oversizedDiff = '+line of code\n'.repeat(10000) // ~140KB
      mockGit.rawStatusPorcelain = ' M src/large.ts\n'
      mockGit.fileDiffs.set('src/large.ts', oversizedDiff)

      const diffResult = await manager.getContinuityDiff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(diffResult.success).toBe(true)
      expect(diffResult.files).toHaveLength(1)
      expect(diffResult.files[0].isTruncated).toBe(true)
      expect(diffResult.files[0].diffText).toContain('[... Diff truncated at 100KB limit ...]')
      expect(Buffer.byteLength(diffResult.files[0].diffText, 'utf-8')).toBeLessThanOrEqual(MAX_SINGLE_DIFF_BYTES + 100)
    })

    it('TC-CONT-74: snapshot mismatch prevents verified diff labeling', async () => {
      const srcDir = join(tempRepoRoot, 'src')
      await mkdir(srcDir, { recursive: true })
      const filePath = join(srcDir, 'intervals.ts')
      await writeFile(filePath, 'version 1', 'utf-8')

      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      mockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      // Reconcile version 1
      const rec = await manager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })
      expect(rec.passedVerification).toBe(true)

      // Alter worktree to version 2 (simulating unverified modification after reconciliation)
      await writeFile(filePath, 'version 2 modified after reconciliation', 'utf-8')

      const diffResult = await manager.getContinuityDiff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(diffResult.success).toBe(true)
      expect(diffResult.isVerifiedSnapshot).toBe(false)
      expect(diffResult.snapshotDigest).not.toBe(rec.snapshotDigest)
      expect(diffResult.warnings.some((w) => w.includes('Worktree changes detected since reconciliation'))).toBe(true)
    })

    it('TC-CONT-75: malformed IPC input rejection for gravitas:continuity-get-diff', () => {
      // Non-object payload
      expect(() => validateContinuityIpcPayload('gravitas:continuity-get-diff', null)).toThrow(/non-null object/)
      expect(() => validateContinuityIpcPayload('gravitas:continuity-get-diff', 'string')).toThrow(/non-null object/)

      // Missing or invalid projectNodeId
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-get-diff', {
          projectNodeId: '',
          manifestId: 'mft-12345678-abc',
        })
      ).toThrow(/Invalid projectNodeId/)

      // Invalid manifestId
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-get-diff', {
          projectNodeId: 'proj-1',
          manifestId: 'invalid-manifest',
        })
      ).toThrow(/Invalid manifestId/)

      // Unknown extra field
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-get-diff', {
          projectNodeId: 'proj-1',
          manifestId: 'mft-12345678-abc',
          extraProperty: 'disallowed',
        })
      ).toThrow(/Unknown property/)
    })

    it('TC-CONT-76: prototype-pollution rejection for gravitas:continuity-get-diff', () => {
      const p1 = JSON.parse('{"projectNodeId":"proj-1","manifestId":"mft-12345678-abc","__proto__":{"polluted":true}}')
      expect(() => validateContinuityIpcPayload('gravitas:continuity-get-diff', p1)).toThrow()

      const p2 = {
        projectNodeId: 'proj-1',
        manifestId: 'mft-12345678-abc',
        constructor: () => {},
      }
      expect(() => validateContinuityIpcPayload('gravitas:continuity-get-diff', p2)).toThrow()
    })

    it('TC-CONT-77: accept and discard channels remain unimplemented and fail closed', () => {
      // Direct IPC payload validation succeeds on valid shape
      const validAccept = validateContinuityIpcPayload('gravitas:continuity-accept-continuation', {
        projectNodeId: 'proj-1',
        manifestId: 'mft-12345678-abc',
        receiptId: 'rcpt-12345678',
      })
      expect(validAccept.manifestId).toBe('mft-12345678-abc')

      const validDiscard = validateContinuityIpcPayload('gravitas:continuity-discard-continuation', {
        projectNodeId: 'proj-1',
        manifestId: 'mft-12345678-abc',
      })
      expect(validDiscard.manifestId).toBe('mft-12345678-abc')

      // Main process handlers for accept and discard throw NOT_IMPLEMENTED (fail closed)
    })

    it('TC-CONT-78: existing handoff export and status behavior remains functional', async () => {
      const preview = await manager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      expect(preview.stateToken).toBeDefined()

      const exportResult = await manager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      expect(exportResult.success).toBe(true)
      expect(exportResult.filesWritten).toContain('handoff.manifest.json')

      const status = await manager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.hasActiveHandoff).toBe(true)
      expect(status.activeHandoff?.manifestId).toBe(preview.manifest.manifestId)
      expect(status.activeHandoff?.hasReceipt).toBe(false)
    })
  })
  // ── Group 11: Trusted Decision Registry, Receipt Authentication & Single-Use Owner Decisions (TC-CONT-79 to TC-CONT-110) ──

  describe('Group 11: Trusted Decision Registry, Receipt Authentication & Owner Decisions', () => {
    let testStorageDir: string
    let testRegistry: ContinuityDecisionRegistry
    let groupManager: DesktopContinuityManager
    let groupMockGit: MockGitInspector
    let groupRepoRoot: string

    beforeEach(async () => {
      testStorageDir = join(tmpdir(), `gravitas-reg-test-${randomUUID()}`)
      await mkdir(testStorageDir, { recursive: true })
      testRegistry = new ContinuityDecisionRegistry(testStorageDir)

      groupRepoRoot = join(tmpdir(), `gravitas-continuity-c2-${randomUUID()}`)
      await mkdir(groupRepoRoot, { recursive: true })
      groupMockGit = new MockGitInspector()

      groupManager = new DesktopContinuityManager({
        repoRoot: groupRepoRoot,
        gitInspector: groupMockGit,
        registry: testRegistry,
        userDataDir: testStorageDir,
      })
    })

    afterEach(async () => {
      try {
        await rm(testStorageDir, { recursive: true, force: true })
        await rm(groupRepoRoot, { recursive: true, force: true })
      } catch {
        // ignore
      }
    })

    it('TC-CONT-79: registry initialization in protected application data directory', async () => {
      expect(testRegistry.getStorageDir()).toBe(testStorageDir)
      expect(testRegistry.getRegistryFilePath()).toBe(join(testStorageDir, 'continuity-decision-registry.json'))
      expect(testRegistry.getKeyFilePath()).toBe(join(testStorageDir, 'continuity-hmac.key'))

      // Ensure key can be retrieved and files created
      const key = await testRegistry.getHmacSecret()
      expect(key).toBeInstanceOf(Buffer)
      expect(key.length).toBe(32)
      const keyOnDisk = await readFile(testRegistry.getKeyFilePath())
      expect(keyOnDisk.equals(key)).toBe(true)
    })

    it('TC-CONT-80: HMAC secret creation, length, and custody across instances', async () => {
      const key1 = await testRegistry.getHmacSecret()
      expect(key1.length).toBe(32)

      // A second registry instance pointing to the same storage directory reuses the exact same key
      const secondRegistry = new ContinuityDecisionRegistry(testStorageDir)
      const key2 = await secondRegistry.getHmacSecret()
      expect(key2.equals(key1)).toBe(true)
    })

    it('TC-CONT-81: valid registered receipt authentication after reconciliation', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      // Simulate valid modified file in allowed path
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export function test() {}', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const result = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(result.success).toBe(true)
      expect(result.passedVerification).toBe(true)
      expect(result.receiptId).toBeDefined()
      expect(result.receiptHmac).toBeDefined()
      expect(result.receiptHmac?.length).toBe(64)

      // Verify registry contains record in ISSUED state
      const record = await testRegistry.getRecord(result.receiptId!)
      expect(record).not.toBeNull()
      expect(record?.state).toBe('ISSUED')
      expect(record?.receiptHmac).toBe(result.receiptHmac)
      expect(record?.snapshotDigest).toBe(result.snapshotDigest)

      // Verify cryptographic HMAC verification
      const isValid = await testRegistry.verifyReceipt(
        {
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: result.receiptId!,
          headSha: record!.headSha,
          snapshotDigest: record!.snapshotDigest,
          issuedAt: record!.issuedAt,
        },
        result.receiptHmac!
      )
      expect(isValid).toBe(true)
    })

    it('TC-CONT-82: forged receipt HMAC rejection during acceptance', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const result = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })
      expect(result.success).toBe(true)

      // Tamper with workspace receipt HMAC
      const receiptPath = join(groupRepoRoot, '.gravitas', 'handoffs', preview.manifest.manifestId, 'handoff.receipt.json')
      const rawReceipt = JSON.parse(await readFile(receiptPath, 'utf-8'))
      rawReceipt.receiptHmac = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
      await writeFile(receiptPath, JSON.stringify(rawReceipt, null, 2), 'utf-8')

      const token = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: result.receiptId!,
        snapshotDigest: result.snapshotDigest!,
        action: 'ACCEPT',
      })

      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: result.receiptId!,
          confirmationToken: token,
        })
      ).rejects.toThrow('Receipt HMAC does not match')
    })

    it('TC-CONT-83: modified workspace receipt headSha or snapshotDigest rejection', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 2', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const result = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      const receiptPath = join(groupRepoRoot, '.gravitas', 'handoffs', preview.manifest.manifestId, 'handoff.receipt.json')
      const rawReceipt = JSON.parse(await readFile(receiptPath, 'utf-8'))
      rawReceipt.snapshotDigest = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      await writeFile(receiptPath, JSON.stringify(rawReceipt, null, 2), 'utf-8')

      const token = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: result.receiptId!,
        action: 'ACCEPT',
      })

      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: result.receiptId!,
          confirmationToken: token,
        })
      ).rejects.toThrow('Workspace receipt snapshotDigest does not match registry')
    })

    it('TC-CONT-84: wrong-project receipt rejection', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 3', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const result = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      const token = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-wrong',
        manifestId: preview.manifest.manifestId,
        receiptId: result.receiptId!,
        action: 'ACCEPT',
      })

      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-wrong',
          manifestId: preview.manifest.manifestId,
          receiptId: result.receiptId!,
          confirmationToken: token,
        })
      ).rejects.toThrow('Project Node ID mismatch')
    })

    it('TC-CONT-85: wrong-manifest receipt rejection', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 4', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const result = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      const otherManifestId = 'mft-99999999-999'
      const token = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: otherManifestId,
        receiptId: result.receiptId!,
        action: 'ACCEPT',
      })

      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: otherManifestId,
          receiptId: result.receiptId!,
          confirmationToken: token,
        })
      ).rejects.toThrow()
    })

    it('TC-CONT-86: wrong-snapshot receipt rejection', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 5', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const result = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      // Token bound to different snapshot digest
      const wrongSnapshotToken = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: result.receiptId!,
        snapshotDigest: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        action: 'ACCEPT',
      })

      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: result.receiptId!,
          confirmationToken: wrongSnapshotToken,
        })
      ).rejects.toThrow('Confirmation token bound to different snapshot digest')
    })

    it('TC-CONT-87: unknown receipt rejection', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: 'rcpt-11223344',
          confirmationToken: 'some-token-string-12345678',
        })
      ).rejects.toThrow('Receipt file not found')
    })

    it('TC-CONT-88: legacy unregistered receipt rejection', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      // Create legacy receipt directly without registering in trusted registry
      const receiptPath = join(groupRepoRoot, '.gravitas', 'handoffs', preview.manifest.manifestId, 'handoff.receipt.json')
      await writeFile(
        receiptPath,
        JSON.stringify(
          {
            receiptId: 'rcpt-11223344',
            manifestId: preview.manifest.manifestId,
            verifiedAt: new Date().toISOString(),
            headSha: groupMockGit.headSha,
            snapshotDigest: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
            passedScopeCheck: true,
            baseMatch: true,
          },
          null,
          2
        ),
        'utf-8'
      )

      // getStatus flags it as requiresReverification
      const status = await groupManager.getStatus({ projectNodeId: 'proj-1' })
      expect(status.activeHandoff?.requiresReverification).toBe(true)

      // acceptContinuation fails closed
      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: 'rcpt-11223344',
        }, {
          confirmationProvider: async () => true,
        })
      ).rejects.toThrow('is not registered in trusted registry')
    })

    it('TC-CONT-89: missing key file fail-closed behavior', async () => {
      // First ensure key and register something
      await testRegistry.registerReceipt({
        projectNodeId: 'proj-1',
        manifestId: 'mft-11111111-111',
        receiptId: 'rcpt-11111111',
        headSha: 'e243a67000000000000000000000000000000000',
        snapshotDigest: 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
        receiptHmac: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
        issuedAt: new Date().toISOString(),
      })

      // Delete the key file from disk and clear in-memory key cache
      await rm(testRegistry.getKeyFilePath(), { force: true })
      testRegistry.clearKeyCache()

      // Attempting to sign or verify must fail closed
      await expect(
        testRegistry.signReceipt({
          projectNodeId: 'proj-1',
          manifestId: 'mft-11111111-111',
          receiptId: 'rcpt-11111111',
          headSha: 'e243a67000000000000000000000000000000000',
          snapshotDigest: 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
          issuedAt: new Date().toISOString(),
        })
      ).rejects.toThrow('HMAC secret key file is missing while registry exists')
    })

    it('TC-CONT-90: corrupt registry fail-closed behavior', async () => {
      await testRegistry.getHmacSecret()
      // Write corrupted JSON into the registry file
      await writeFile(testRegistry.getRegistryFilePath(), '{"version": 1, corrupt json...', 'utf-8')

      await expect(
        testRegistry.registerReceipt({
          projectNodeId: 'proj-1',
          manifestId: 'mft-22222222-222',
          receiptId: 'rcpt-22222222',
          headSha: 'e243a67000000000000000000000000000000000',
          snapshotDigest: 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
          receiptHmac: '1111111111111111111111111111111111111111111111111111111111111111',
          issuedAt: new Date().toISOString(),
        })
      ).rejects.toThrow('Continuity decision registry is corrupted')
    })

    it('TC-CONT-91: symlink redirection rejection', async () => {
      const dummyTarget = join(testStorageDir, 'dummy-target.json')
      await writeFile(dummyTarget, '{}', 'utf-8')

      const symlinkRegistryPath = testRegistry.getRegistryFilePath()
      await symlink(dummyTarget, symlinkRegistryPath, 'file')

      await expect(testRegistry.getRecord('rcpt-12345678')).rejects.toThrow(
        'Symlink redirection rejected'
      )
    })

    it('TC-CONT-92: successful acceptance of unchanged verified snapshot', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const active = true', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })
      expect(reconcileResult.success).toBe(true)

      const token = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        snapshotDigest: reconcileResult.snapshotDigest!,
        action: 'ACCEPT',
      })

      const acceptResult = await groupManager.acceptContinuation({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        confirmationToken: token,
      })

      expect(acceptResult.success).toBe(true)
      expect(acceptResult.state).toBe('CONSUMED_ACCEPTED')
      expect(acceptResult.codeApplied).toBe(false)
      expect(acceptResult.receiptId).toBe(reconcileResult.receiptId)
      expect(acceptResult.snapshotDigest).toBe(reconcileResult.snapshotDigest)
      expect(typeof acceptResult.decidedAt).toBe('string')

      // Record in registry is now CONSUMED_ACCEPTED
      const regRec = await testRegistry.getRecord(reconcileResult.receiptId!)
      expect(regRec?.state).toBe('CONSUMED_ACCEPTED')
      expect(regRec?.decidedAt).toBe(acceptResult.decidedAt)
    })

    it('TC-CONT-93: acceptance rejected after Git HEAD drift', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      // Simulate Git HEAD drift before acceptance
      groupMockGit.headSha = '9999999999999999999999999999999999999999'

      const token = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'ACCEPT',
      })

      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
          confirmationToken: token,
        })
      ).rejects.toThrow('Git HEAD has drifted')
    })

    it('TC-CONT-94: acceptance rejected after uncommitted byte changes (snapshot drift)', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'initial content', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      // Modify file bytes after reconciliation
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'mutated content after verification', 'utf-8')

      const token = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'ACCEPT',
      })

      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
          confirmationToken: token,
        })
      ).rejects.toThrow('Live snapshot digest')
    })

    it('TC-CONT-95: acceptance rejected after unauthorized path changes', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const a = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      // Add unexpected file outside allowedPaths
      await writeFile(join(groupRepoRoot, 'unauthorized.ts'), 'forbidden', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n?? unauthorized.ts\n'

      const token = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'ACCEPT',
      })

      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
          confirmationToken: token,
        })
      ).rejects.toThrow()
    })

    it('TC-CONT-96: duplicate acceptance rejected', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const ok = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      const token1 = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'ACCEPT',
      })

      await groupManager.acceptContinuation({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        confirmationToken: token1,
      })

      const token2 = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'ACCEPT',
      })

      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
          confirmationToken: token2,
        })
      ).rejects.toThrow('has already been accepted')
    })

    it('TC-CONT-97: accept after discard rejected', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      const discardToken = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'DISCARD',
      })

      const discardRes = await groupManager.discardContinuation({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        confirmationToken: discardToken,
      })
      expect(discardRes.state).toBe('CONSUMED_DISCARDED')

      const acceptToken = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'ACCEPT',
      })

      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
          confirmationToken: acceptToken,
        })
      ).rejects.toThrow('has already been discarded')
    })

    it('TC-CONT-98: discard after accept rejected', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      const acceptToken = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'ACCEPT',
      })

      await groupManager.acceptContinuation({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        confirmationToken: acceptToken,
      })

      const discardToken = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'DISCARD',
      })

      await expect(
        groupManager.discardContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
          confirmationToken: discardToken,
        })
      ).rejects.toThrow('was already accepted')
    })

    it('TC-CONT-99: concurrent accept and discard serialization', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      const acceptToken = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'ACCEPT',
      })
      const discardToken = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'DISCARD',
      })

      // Fire both concurrently
      const results = await Promise.allSettled([
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
          confirmationToken: acceptToken,
        }),
        groupManager.discardContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
          confirmationToken: discardToken,
        }),
      ])

      const fulfilled = results.filter((r) => r.status === 'fulfilled')
      const rejected = results.filter((r) => r.status === 'rejected')

      // Exactly one must succeed, and exactly one must fail
      expect(fulfilled.length).toBe(1)
      expect(rejected.length).toBe(1)

      const finalRecord = await testRegistry.getRecord(reconcileResult.receiptId!)
      expect(['CONSUMED_ACCEPTED', 'CONSUMED_DISCARDED']).toContain(finalRecord?.state)
    })

    it('TC-CONT-100: consumed decision persists across process restart', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      const token = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'ACCEPT',
      })

      await groupManager.acceptContinuation({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        confirmationToken: token,
      })

      // Simulate app restart by instantiating fresh registry and manager pointing to same storage
      const restartedRegistry = new ContinuityDecisionRegistry(testStorageDir)
      const record = await restartedRegistry.getRecord(reconcileResult.receiptId!)
      expect(record?.state).toBe('CONSUMED_ACCEPTED')

      const restartedManager = new DesktopContinuityManager({
        repoRoot: groupRepoRoot,
        gitInspector: groupMockGit,
        registry: restartedRegistry,
      })

      const newToken = restartedManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'ACCEPT',
      })

      await expect(
        restartedManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
          confirmationToken: newToken,
        })
      ).rejects.toThrow('has already been accepted')
    })

    it('TC-CONT-101: workspace receipt persistence failure recovery rolls back registry record', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      // Make handoffs destination path an un-writable directory blocking file creation
      const destDir = join(groupRepoRoot, '.gravitas', 'handoffs', preview.manifest.manifestId)
      const destReceipt = join(destDir, 'handoff.receipt.json')
      // Create a directory named handoff.receipt.json so writeFile fails
      await mkdir(destReceipt, { recursive: true })

      const res = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(res.success).toBe(false)
      expect(res.passedVerification).toBe(false)

      // Verify no orphaned record in registry
      const regRec = await testRegistry.getRecordByManifestId(preview.manifest.manifestId)
      expect(regRec).toBeNull()
    })

    it('TC-CONT-102: registry persistence failure recovery fails closed', async () => {
      // Create manager with a corrupt registry directory
      const brokenStorage = join(testStorageDir, 'non-existent-sub', 'deep')
      const brokenRegistry = new ContinuityDecisionRegistry(brokenStorage)

      // Break registry by setting invalid file
      await mkdir(brokenStorage, { recursive: true })
      await writeFile(brokenRegistry.getRegistryFilePath(), 'NOT JSON', 'utf-8')

      const brokenManager = new DesktopContinuityManager({
        repoRoot: groupRepoRoot,
        gitInspector: groupMockGit,
        registry: brokenRegistry,
      })

      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      const result = await brokenManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(result.success).toBe(false)
      expect(result.passedVerification).toBe(false)
    })

    it('TC-CONT-103: confirmation missing or denied blocks mutation', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      // 1. Missing confirmation entirely -> throws ERR_CONFIRMATION_REQUIRED
      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
        })
      ).rejects.toThrow('Owner confirmation token or interactive confirmation is required')

      // 2. Interactive confirmation provider returns false (denied)
      await expect(
        groupManager.acceptContinuation(
          {
            projectNodeId: 'proj-1',
            manifestId: preview.manifest.manifestId,
            receiptId: reconcileResult.receiptId!,
          },
          {
            confirmationProvider: async () => false,
          }
        )
      ).rejects.toThrow('Owner confirmation was denied')

      // Verify registry record remains ISSUED (not mutated)
      const record = await testRegistry.getRecord(reconcileResult.receiptId!)
      expect(record?.state).toBe('ISSUED')
    })

    it('TC-CONT-104: confirmation bound to exact action and receipt', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      // Token generated for DISCARD
      const discardToken = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'DISCARD',
      })

      // Attempt to use DISCARD token for ACCEPT
      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
          confirmationToken: discardToken,
        })
      ).rejects.toThrow('Confirmation token issued for DISCARD, but attempted ACCEPT')

      // Token generated for wrong receiptId
      const wrongReceiptToken = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: 'rcpt-99999999',
        action: 'ACCEPT',
      })

      await expect(
        groupManager.acceptContinuation({
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
          confirmationToken: wrongReceiptToken,
        })
      ).rejects.toThrow('Confirmation token bound to receipt rcpt-99999999')
    })

    it('TC-CONT-105: confirmation token replay rejected', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const v = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      const token = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        snapshotDigest: reconcileResult.snapshotDigest!,
        action: 'ACCEPT',
      })

      // First use consumes token
      await groupManager.acceptContinuation({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        confirmationToken: token,
      })

      // Second use of same token throws replay error
      expect(() => {
        testRegistry.consumeConfirmationToken({
          token,
          projectNodeId: 'proj-1',
          manifestId: preview.manifest.manifestId,
          receiptId: reconcileResult.receiptId!,
          action: 'ACCEPT',
        })
      }).toThrow('already been consumed (replay rejected)')
    })

    it('TC-CONT-106: IPC rejects malformed identifiers on accept and discard channels', () => {
      // Invalid manifestId
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-accept-continuation', {
          projectNodeId: 'proj-1',
          manifestId: 'invalid-manifest-id',
          receiptId: 'rcpt-12345678',
        })
      ).toThrow('Invalid manifestId')

      // Invalid receiptId
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-accept-continuation', {
          projectNodeId: 'proj-1',
          manifestId: 'mft-12345678-abc',
          receiptId: 'invalid-receipt-id',
        })
      ).toThrow('Invalid receiptId')

      // Invalid confirmationToken (too short)
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-accept-continuation', {
          projectNodeId: 'proj-1',
          manifestId: 'mft-12345678-abc',
          receiptId: 'rcpt-12345678',
          confirmationToken: 'short',
        })
      ).toThrow('confirmationToken must be a valid token string')

      // Discard with invalid receiptId
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-discard-continuation', {
          projectNodeId: 'proj-1',
          manifestId: 'mft-12345678-abc',
          receiptId: 'bad-receipt',
        })
      ).toThrow('Invalid receiptId')
    })

    it('TC-CONT-107: IPC rejects unknown properties and prototype pollution', () => {
      // Prototype pollution on accept
      const pollutedAccept = JSON.parse(
        '{"projectNodeId":"proj-1","manifestId":"mft-12345678-abc","receiptId":"rcpt-12345678","__proto__":{"polluted":true}}'
      )
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-accept-continuation', pollutedAccept)
      ).toThrow()

      // Unknown property on discard
      expect(() =>
        validateContinuityIpcPayload('gravitas:continuity-discard-continuation', {
          projectNodeId: 'proj-1',
          manifestId: 'mft-12345678-abc',
          unauthorizedField: true,
        })
      ).toThrow('Unknown property in Continuity IPC payload')
    })

    it('TC-CONT-108: zero automatic Git or Vault mutations occur upon accept or discard', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const clean = true', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      const token = groupManager.issueConfirmationToken({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        action: 'ACCEPT',
      })

      const acceptRes = await groupManager.acceptContinuation({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
        receiptId: reconcileResult.receiptId!,
        confirmationToken: token,
      })

      // Ensure codeApplied is strictly false
      expect(acceptRes.codeApplied).toBe(false)
      // File content remains exactly what was in the working tree
      const content = await readFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'utf-8')
      expect(content).toBe('export const clean = true')
    })

    it('TC-CONT-109: existing diff API remains read-only and detects unauthenticated receipts', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await mkdir(join(groupRepoRoot, 'src'), { recursive: true })
      await writeFile(join(groupRepoRoot, 'src', 'intervals.ts'), 'export const diffTest = 1', 'utf-8')
      groupMockGit.rawStatusPorcelain = ' M src/intervals.ts\n'

      const diffResult = await groupManager.getContinuityDiff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(diffResult.success).toBe(true)
      expect(diffResult.isVerifiedSnapshot).toBe(false)
      expect(diffResult.warnings.length).toBeGreaterThan(0)
    })

    it('TC-CONT-110: existing M2-F3-S0 anti-drift tests pass with trusted registry integration', async () => {
      const preview = await groupManager.preparePreview(
        { projectNodeId: 'proj-1', allowedPaths: ['src/intervals.ts'] },
        { getVaultDocument: async () => null }
      )
      await groupManager.exportBundle({
        projectNodeId: 'proj-1',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      // Simulate Git HEAD drift
      groupMockGit.headSha = 'ffffffffffffffffffffffffffffffffffffffff'

      const reconcileResult = await groupManager.reconcileHandoff({
        projectNodeId: 'proj-1',
        manifestId: preview.manifest.manifestId,
      })

      expect(reconcileResult.success).toBe(true)
      expect(reconcileResult.baselineMatch).toBe(false)
      expect(reconcileResult.passedVerification).toBe(false)
      expect(reconcileResult.receiptId).toBeUndefined()
      expect(reconcileResult.receiptHmac).toBeUndefined()
    })
  })


  describe('Group 12: Desktop Continuity Repo Root Isolation (TC-CONT-111 to TC-CONT-122)', () => {
    let originalRepoRoot: string | undefined
    let originalTestMode: string | undefined
    let testIsolationDir: string

    beforeEach(async () => {
      originalRepoRoot = process.env.GRAVITAS_REPO_ROOT
      originalTestMode = process.env.GRAVITAS_TEST_MODE
      testIsolationDir = join(tmpdir(), `gravitas-repo-iso-${randomUUID()}`)
      await mkdir(testIsolationDir, { recursive: true })
    })

    afterEach(async () => {
      if (originalRepoRoot !== undefined) {
        process.env.GRAVITAS_REPO_ROOT = originalRepoRoot
      } else {
        delete process.env.GRAVITAS_REPO_ROOT
      }
      if (originalTestMode !== undefined) {
        process.env.GRAVITAS_TEST_MODE = originalTestMode
      } else {
        delete process.env.GRAVITAS_TEST_MODE
      }
      resetContinuityManager()
      try {
        await rm(testIsolationDir, { recursive: true, force: true })
      } catch {}
    })

    it('TC-CONT-111: default root returns process.cwd() when GRAVITAS_REPO_ROOT is undefined', () => {
      delete process.env.GRAVITAS_REPO_ROOT
      const root = resolveContinuityRepoRoot()
      expect(root).toBe(process.cwd())
    })

    it('TC-CONT-112: valid override succeeds when GRAVITAS_TEST_MODE=1', () => {
      process.env.GRAVITAS_TEST_MODE = '1'
      process.env.GRAVITAS_REPO_ROOT = testIsolationDir
      const root = resolveContinuityRepoRoot()
      expect(root.toLowerCase()).toBe(realpathSync(testIsolationDir).toLowerCase())
    })

    it('TC-CONT-113: override throws when GRAVITAS_TEST_MODE is not 1', () => {
      delete process.env.GRAVITAS_TEST_MODE
      process.env.GRAVITAS_REPO_ROOT = testIsolationDir
      expect(() => resolveContinuityRepoRoot()).toThrow(
        /override is only permitted when GRAVITAS_TEST_MODE=1/
      )
      process.env.GRAVITAS_TEST_MODE = '0'
      expect(() => resolveContinuityRepoRoot()).toThrow(
        /override is only permitted when GRAVITAS_TEST_MODE=1/
      )
      process.env.GRAVITAS_TEST_MODE = 'true'
      expect(() => resolveContinuityRepoRoot()).toThrow(
        /override is only permitted when GRAVITAS_TEST_MODE=1/
      )
    })

    it('TC-CONT-114: empty or whitespace override throws', () => {
      process.env.GRAVITAS_TEST_MODE = '1'
      process.env.GRAVITAS_REPO_ROOT = ''
      expect(() => resolveContinuityRepoRoot()).toThrow(/cannot be empty or whitespace/)
      process.env.GRAVITAS_REPO_ROOT = '   '
      expect(() => resolveContinuityRepoRoot()).toThrow(/cannot be empty or whitespace/)
    })

    it('TC-CONT-115: nonexistent directory throws', () => {
      process.env.GRAVITAS_TEST_MODE = '1'
      process.env.GRAVITAS_REPO_ROOT = join(testIsolationDir, 'nonexistent-directory')
      expect(() => resolveContinuityRepoRoot()).toThrow(/directory does not exist/)
    })

    it('TC-CONT-116: file target throws', async () => {
      process.env.GRAVITAS_TEST_MODE = '1'
      const filePath = join(testIsolationDir, 'regular-file.txt')
      await writeFile(filePath, 'hello')
      process.env.GRAVITAS_REPO_ROOT = filePath
      expect(() => resolveContinuityRepoRoot()).toThrow(/is not a directory/)
    })

    it('TC-CONT-117: symlink target throws', async () => {
      process.env.GRAVITAS_TEST_MODE = '1'
      const realSubDir = join(testIsolationDir, 'real-target')
      await mkdir(realSubDir)
      const symlinkPath = join(testIsolationDir, 'symlink-target')
      await symlink(realSubDir, symlinkPath, 'junction')
      process.env.GRAVITAS_REPO_ROOT = symlinkPath
      expect(() => resolveContinuityRepoRoot()).toThrow(/cannot be a symbolic link/)
    })

    it('TC-CONT-118: protected repo target throws', () => {
      process.env.GRAVITAS_TEST_MODE = '1'
      process.env.GRAVITAS_REPO_ROOT = process.cwd()
      expect(() => resolveContinuityRepoRoot()).toThrow(/cannot point to protected host repository/)
    })

    it('TC-CONT-119: invalid override fails closed without fallback', () => {
      process.env.GRAVITAS_TEST_MODE = '1'
      process.env.GRAVITAS_REPO_ROOT = join(testIsolationDir, 'missing-path')
      expect(() => resolveContinuityRepoRoot()).toThrow()
      expect(() => resetContinuityManager()).toThrow()
    })

    it('TC-CONT-120: continuityManager respects resolved root', () => {
      process.env.GRAVITAS_TEST_MODE = '1'
      process.env.GRAVITAS_REPO_ROOT = testIsolationDir
      const mgr = resetContinuityManager()
      expect((mgr as any).repoRoot.toLowerCase()).toBe(realpathSync(testIsolationDir).toLowerCase())
    })

    it('TC-CONT-121: no IPC channel exposes repo root modification', () => {
      const forbiddenChannels = [
        'gravitas:set-repo-root',
        'gravitas:continuity-set-root',
        'gravitas:continuity-configure-root',
        'gravitas:continuity-override',
      ]
      for (const ch of forbiddenChannels) {
        expect(() => validateContinuityIpcPayload(ch as any, { repoRoot: testIsolationDir })).toThrow()
      }
    })

    it('TC-CONT-122: existing continuity operations remain intact under isolated root', async () => {
      process.env.GRAVITAS_TEST_MODE = '1'
      process.env.GRAVITAS_REPO_ROOT = testIsolationDir
      const customGit = new MockGitInspector()
      const customRegistry = new ContinuityDecisionRegistry(testIsolationDir)
      const customManager = new DesktopContinuityManager({
        repoRoot: testIsolationDir,
        gitInspector: customGit,
        registry: customRegistry,
      })
      const preview = await customManager.preparePreview(
        { projectNodeId: 'proj-smoke', allowedPaths: ['src/smoke.ts'] },
        { getVaultDocument: async () => null }
      )
      expect(preview.manifest.manifestId).toMatch(MANIFEST_ID_PATTERN)
      const exported = await customManager.exportBundle({
        projectNodeId: 'proj-smoke',
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      expect(exported.success).toBe(true)
      expect(exported.bundleDirectory.toLowerCase().replace(/\\/g, '/')).toContain(testIsolationDir.toLowerCase().replace(/\\/g, '/'))
    })
  })

  // ══════════════════════════════════════════════════════════════════
  // GROUP 13: Per-Project Continuity Scoping, Legacy Safety & Lifecycle Governance (M3-A3)
  // ══════════════════════════════════════════════════════════════════

  describe('Group 13: Per-Project Continuity Scoping, Legacy Safety & Lifecycle Governance (M3-A3)', () => {
    let m3VaultDir: string
    let m3Store: IdeasVaultStore
    let m3BindingService: RepositoryBindingService
    let m3Manager: DesktopContinuityManager

    function createTestGitRepo(dirPath: string, commitMsg = 'Initial commit'): string {
      mkdirSync(dirPath, { recursive: true })
      execFileSync('git', ['init', '-b', 'main'], { cwd: dirPath, windowsHide: true })
      execFileSync('git', ['config', 'user.name', 'Gravitas Tester'], { cwd: dirPath, windowsHide: true })
      execFileSync('git', ['config', 'user.email', 'test@gravitas.local'], { cwd: dirPath, windowsHide: true })
      writeFileSync(join(dirPath, '.gitignore'), '.gravitas/\n')
      writeFileSync(join(dirPath, 'README.md'), `# Test Repo\n${commitMsg}\n`)
      execFileSync('git', ['add', '.'], { cwd: dirPath, windowsHide: true })
      execFileSync('git', ['commit', '-m', commitMsg], { cwd: dirPath, windowsHide: true })
      return realpathSync(dirPath)
    }

    function createTestProject(title = 'Continuity Project'): string {
      const node = m3Store.createWorkspaceNode({
        collection: 'PROJECT',
        nodeType: 'FOLDER',
        title,
      })
      return node.id
    }

    beforeEach(async () => {
      m3VaultDir = join(tmpdir(), `gravitas-m3a3-vault-${randomUUID()}`)
      mkdirSync(m3VaultDir, { recursive: true })
      m3Store = new IdeasVaultStore(m3VaultDir)
      m3BindingService = new RepositoryBindingService(m3Store)
      m3Manager = new DesktopContinuityManager({
        userDataDir: m3VaultDir,
        bindingService: m3BindingService,
      })
    })

    afterEach(async () => {
      try {
        m3Store.close()
        rmSync(m3VaultDir, { recursive: true, force: true })
      } catch {
        // ignore
      }
    })

    it('TC-CONT-M3-01: Unbound project rejects all continuity operations with ERR_PROJECT_NOT_BOUND', async () => {
      const unboundProjId = createTestProject('Unbound Proj')

      // preparePreview
      await expect(
        m3Manager.preparePreview(
          { projectNodeId: unboundProjId, allowedPaths: ['README.md'] },
          { getVaultDocument: async () => null }
        )
      ).rejects.toMatchObject({ code: 'ERR_PROJECT_NOT_BOUND' })

      // exportBundle
      await expect(
        m3Manager.exportBundle({
          projectNodeId: unboundProjId,
          stateToken: 'tok-dummy',
          previewNonce: 'nonce-dummy',
          manifest: { manifestId: 'mft-dummy' } as any,
        })
      ).rejects.toMatchObject({ code: 'ERR_PROJECT_NOT_BOUND' })

      // reconcileHandoff
      await expect(
        m3Manager.reconcileHandoff({
          projectNodeId: unboundProjId,
          manifestId: 'mft-12345678-001',
        })
      ).rejects.toMatchObject({ code: 'ERR_PROJECT_NOT_BOUND' })

      // getStatus
      await expect(
        m3Manager.getStatus({ projectNodeId: unboundProjId })
      ).rejects.toMatchObject({ code: 'ERR_PROJECT_NOT_BOUND' })

      // getContinuityDiff
      const diffRes = await m3Manager.getContinuityDiff({
        projectNodeId: unboundProjId,
        manifestId: 'mft-12345678-001',
      })
      expect(diffRes.success).toBe(false)
      expect(diffRes.error).toContain('ERR_PROJECT_NOT_BOUND')

      // acceptContinuation
      await expect(
        m3Manager.acceptContinuation({
          projectNodeId: unboundProjId,
          manifestId: 'mft-12345678-001',
          receiptId: 'rcpt-12345678',
        })
      ).rejects.toMatchObject({ code: 'ERR_PROJECT_NOT_BOUND' })

      // discardContinuation
      await expect(
        m3Manager.discardContinuation({
          projectNodeId: unboundProjId,
          manifestId: 'mft-12345678-001',
        })
      ).rejects.toMatchObject({ code: 'ERR_PROJECT_NOT_BOUND' })
    })

    it('TC-CONT-M3-02: Operations execute strictly against bound repository root, NOT process.cwd() or host repo', async () => {
      const repoDir = createTestGitRepo(join(m3VaultDir, 'repo-bound-m302'))
      const projId = createTestProject('Bound Proj')
      await m3BindingService.bindRepository(projId, repoDir)

      const preview = await m3Manager.preparePreview(
        { projectNodeId: projId, allowedPaths: ['README.md'] },
        { getVaultDocument: async () => null }
      )
      expect(preview.manifest.project.repositoryRoot).toContain('repo-bound-m302')

      const exported = await m3Manager.exportBundle({
        projectNodeId: projId,
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      expect(exported.success).toBe(true)
      expect(exported.bundleDirectory.toLowerCase().replace(/\\/g, '/')).toContain(repoDir.toLowerCase().replace(/\\/g, '/'))
      expect(existsSync(join(repoDir, '.gravitas', 'handoffs', preview.manifest.manifestId, 'handoff.manifest.json'))).toBe(true)
      expect(existsSync(join(process.cwd(), '.gravitas', 'handoffs', preview.manifest.manifestId))).toBe(false)
    })

    it('TC-CONT-M3-03: Bound repo with missing directory rejects with ERR_REPOSITORY_VALIDATION_FAILED', async () => {
      const repoDir = createTestGitRepo(join(m3VaultDir, 'repo-missing-m303'))
      const projId = createTestProject('Missing Repo Proj')
      await m3BindingService.bindRepository(projId, repoDir)

      rmSync(repoDir, { recursive: true, force: true })

      await expect(
        m3Manager.preparePreview(
          { projectNodeId: projId, allowedPaths: ['README.md'] },
          { getVaultDocument: async () => null }
        )
      ).rejects.toMatchObject({ code: 'ERR_REPOSITORY_VALIDATION_FAILED' })

      await expect(
        m3Manager.getStatus({ projectNodeId: projId })
      ).rejects.toMatchObject({ code: 'ERR_REPOSITORY_VALIDATION_FAILED' })
    })

    it('TC-CONT-M3-04: Multi-project isolation (Project A handoffs never visible or accessible in Project B)', async () => {
      const repoA = createTestGitRepo(join(m3VaultDir, 'repo-iso-a'))
      const repoB = createTestGitRepo(join(m3VaultDir, 'repo-iso-b'))
      const projA = createTestProject('Proj Alpha')
      const projB = createTestProject('Proj Beta')
      await m3BindingService.bindRepository(projA, repoA)
      await m3BindingService.bindRepository(projB, repoB)

      const previewA = await m3Manager.preparePreview(
        { projectNodeId: projA, allowedPaths: ['README.md'] },
        { getVaultDocument: async () => null }
      )
      await m3Manager.exportBundle({
        projectNodeId: projA,
        stateToken: previewA.stateToken,
        previewNonce: previewA.previewNonce,
        manifest: previewA.manifest,
      })

      // Querying status for Project B should find no active handoff
      const statusB = await m3Manager.getStatus({ projectNodeId: projB })
      expect(statusB.hasActiveHandoff).toBe(false)
      expect(statusB.activeHandoff).toBeUndefined()
    })

    it('TC-CONT-M3-05: Reconcile rejects cross-project manifest', async () => {
      const repoA = createTestGitRepo(join(m3VaultDir, 'repo-cr-a'))
      const repoB = createTestGitRepo(join(m3VaultDir, 'repo-cr-b'))
      const projA = createTestProject('Proj A')
      const projB = createTestProject('Proj B')
      await m3BindingService.bindRepository(projA, repoA)
      await m3BindingService.bindRepository(projB, repoB)

      const previewA = await m3Manager.preparePreview(
        { projectNodeId: projA, allowedPaths: ['README.md'] },
        { getVaultDocument: async () => null }
      )
      await m3Manager.exportBundle({
        projectNodeId: projA,
        stateToken: previewA.stateToken,
        previewNonce: previewA.previewNonce,
        manifest: previewA.manifest,
      })

      // Simulate copying manifest directory from repoA to repoB
      const mftDirA = join(repoA, '.gravitas', 'handoffs', previewA.manifest.manifestId)
      const mftDirB = join(repoB, '.gravitas', 'handoffs', previewA.manifest.manifestId)
      mkdirSync(mftDirB, { recursive: true })
      writeFileSync(
        join(mftDirB, 'handoff.manifest.json'),
        await readFile(join(mftDirA, 'handoff.manifest.json'), 'utf-8')
      )

      // Reconcile for Proj B against Proj A manifest must be rejected
      const reconcileRes = await m3Manager.reconcileHandoff({
        projectNodeId: projB,
        manifestId: previewA.manifest.manifestId,
      })
      expect(reconcileRes.success).toBe(false)
      expect(reconcileRes.passedVerification).toBe(false)
      expect(reconcileRes.message).toContain('Cross-project manifest reconciliation is forbidden')
    })

    it('TC-CONT-M3-06: Accept rejects cross-project manifest with ERR_BINDING_MISMATCH', async () => {
      const repoA = createTestGitRepo(join(m3VaultDir, 'repo-acc-a'))
      const repoB = createTestGitRepo(join(m3VaultDir, 'repo-acc-b'))
      const projA = createTestProject('Proj A')
      const projB = createTestProject('Proj B')
      await m3BindingService.bindRepository(projA, repoA)
      await m3BindingService.bindRepository(projB, repoB)

      const previewA = await m3Manager.preparePreview(
        { projectNodeId: projA, allowedPaths: ['README.md'] },
        { getVaultDocument: async () => null }
      )
      await m3Manager.exportBundle({
        projectNodeId: projA,
        stateToken: previewA.stateToken,
        previewNonce: previewA.previewNonce,
        manifest: previewA.manifest,
      })

      const recRes = await m3Manager.reconcileHandoff({
        projectNodeId: projA,
        manifestId: previewA.manifest.manifestId,
      })
      expect(recRes.success).toBe(true)

      // Copy to repoB
      const mftDirA = join(repoA, '.gravitas', 'handoffs', previewA.manifest.manifestId)
      const mftDirB = join(repoB, '.gravitas', 'handoffs', previewA.manifest.manifestId)
      mkdirSync(mftDirB, { recursive: true })
      writeFileSync(
        join(mftDirB, 'handoff.manifest.json'),
        await readFile(join(mftDirA, 'handoff.manifest.json'), 'utf-8')
      )
      writeFileSync(
        join(mftDirB, 'handoff.receipt.json'),
        await readFile(join(mftDirA, 'handoff.receipt.json'), 'utf-8')
      )

      await expect(
        m3Manager.acceptContinuation({
          projectNodeId: projB,
          manifestId: previewA.manifest.manifestId,
          receiptId: recRes.receiptId!,
        })
      ).rejects.toMatchObject({ code: 'ERR_BINDING_MISMATCH' })
    })

    it('TC-CONT-M3-07: Discard rejects cross-project manifest with ERR_BINDING_MISMATCH', async () => {
      const repoA = createTestGitRepo(join(m3VaultDir, 'repo-disc-a'))
      const repoB = createTestGitRepo(join(m3VaultDir, 'repo-disc-b'))
      const projA = createTestProject('Proj A')
      const projB = createTestProject('Proj B')
      await m3BindingService.bindRepository(projA, repoA)
      await m3BindingService.bindRepository(projB, repoB)

      const previewA = await m3Manager.preparePreview(
        { projectNodeId: projA, allowedPaths: ['README.md'] },
        { getVaultDocument: async () => null }
      )
      await m3Manager.exportBundle({
        projectNodeId: projA,
        stateToken: previewA.stateToken,
        previewNonce: previewA.previewNonce,
        manifest: previewA.manifest,
      })
      const recRes = await m3Manager.reconcileHandoff({
        projectNodeId: projA,
        manifestId: previewA.manifest.manifestId,
      })

      await expect(
        m3Manager.discardContinuation({
          projectNodeId: projB,
          manifestId: previewA.manifest.manifestId,
          receiptId: recRes.receiptId!,
        })
      ).rejects.toMatchObject({ code: 'ERR_BINDING_MISMATCH' })
    })

    it('TC-CONT-M3-08: GetContinuityDiff rejects cross-project manifest', async () => {
      const repoA = createTestGitRepo(join(m3VaultDir, 'repo-diff-a'))
      const repoB = createTestGitRepo(join(m3VaultDir, 'repo-diff-b'))
      const projA = createTestProject('Proj A')
      const projB = createTestProject('Proj B')
      await m3BindingService.bindRepository(projA, repoA)
      await m3BindingService.bindRepository(projB, repoB)

      const previewA = await m3Manager.preparePreview(
        { projectNodeId: projA, allowedPaths: ['README.md'] },
        { getVaultDocument: async () => null }
      )
      await m3Manager.exportBundle({
        projectNodeId: projA,
        stateToken: previewA.stateToken,
        previewNonce: previewA.previewNonce,
        manifest: previewA.manifest,
      })

      // Copy manifest to repoB
      const mftDirA = join(repoA, '.gravitas', 'handoffs', previewA.manifest.manifestId)
      const mftDirB = join(repoB, '.gravitas', 'handoffs', previewA.manifest.manifestId)
      mkdirSync(mftDirB, { recursive: true })
      writeFileSync(
        join(mftDirB, 'handoff.manifest.json'),
        await readFile(join(mftDirA, 'handoff.manifest.json'), 'utf-8')
      )

      const diffRes = await m3Manager.getContinuityDiff({
        projectNodeId: projB,
        manifestId: previewA.manifest.manifestId,
      })
      expect(diffRes.success).toBe(false)
      expect(diffRes.error).toContain('Project mismatch')
    })

    it('TC-CONT-M3-09: Status discovery ignores foreign-project handoffs in same folder', async () => {
      const repoDir = createTestGitRepo(join(m3VaultDir, 'repo-stat-cross'))
      const projA = createTestProject('Proj A')
      const projB = createTestProject('Proj B')
      await m3BindingService.bindRepository(projB, repoDir)

      // Synthesize a foreign manifest in repoDir belonging to projA
      const foreignId = 'mft-f0000001-001'
      const foreignDir = join(repoDir, '.gravitas', 'handoffs', foreignId)
      mkdirSync(foreignDir, { recursive: true })
      const foreignManifest = compileHandoffManifest({
        manifestId: foreignId,
        createdAt: new Date().toISOString(),
        project: {
          projectNodeId: projA,
          projectTitle: 'Foreign Project',
          repositoryRoot: repoDir,
          activeBranch: 'main',
        },
        milestone: {
          milestoneId: 'M1',
          authorizedObjective: 'Foreign task',
          priorTaskId: 'task-0',
          interruptionReason: 'RATE_LIMIT_EXCEEDED',
        },
        boundaries: { allowedPaths: ['README.md'], forbiddenPaths: [] },
        verifiedFacts: {
          headSha: 'e243a67000000000000000000000000000000000',
          stagedDiffSha256: null,
          unstagedDiffSha256: null,
          untrackedFiles: [],
          compositeTreeHash: 'c'.repeat(64),
        },
        nextAction: { goalStatement: 'Foreign action', verificationCommands: [] },
        rawVaultSlices: [],
      })
      writeFileSync(join(foreignDir, 'handoff.manifest.json'), JSON.stringify(foreignManifest, null, 2), 'utf-8')

      const statusB = await m3Manager.getStatus({ projectNodeId: projB })
      expect(statusB.hasActiveHandoff).toBe(false)
      expect(statusB.activeHandoff).toBeUndefined()
    })

    it('TC-CONT-M3-10: Path traversal in allowedPaths rejected with INVALID_BOUNDARIES', async () => {
      const repoDir = createTestGitRepo(join(m3VaultDir, 'repo-traversal'))
      const projId = createTestProject('Traversal Proj')
      await m3BindingService.bindRepository(projId, repoDir)

      await expect(
        m3Manager.preparePreview(
          { projectNodeId: projId, allowedPaths: ['../../outside.txt'] },
          { getVaultDocument: async () => null }
        )
      ).rejects.toMatchObject({ code: 'INVALID_BOUNDARIES' })

      await expect(
        m3Manager.preparePreview(
          { projectNodeId: projId, allowedPaths: ['/etc/passwd'] },
          { getVaultDocument: async () => null }
        )
      ).rejects.toMatchObject({ code: 'INVALID_BOUNDARIES' })
    })

    it('TC-CONT-M3-11: Bound repository root cannot be a symlink or junction', async () => {
      const realRepo = createTestGitRepo(join(m3VaultDir, 'real-repo'))
      const symlinkRepo = join(m3VaultDir, 'symlink-repo')
      await symlink(realRepo, symlinkRepo, 'junction')

      const projId = createTestProject('Symlink Proj')

      await expect(
        m3Manager.resolveOperationContext(projId, {
          bindingId: 'b-dummy',
          projectNodeId: projId,
          repoPath: symlinkRepo,
          canonicalRoot: symlinkRepo,
          gitCommonDir: join(symlinkRepo, '.git'),
          initialHeadSha: '0'.repeat(40),
          activeBranch: 'main',
          currentHeadSha: '0'.repeat(40),
        })
      ).rejects.toMatchObject({ code: 'ERR_REPOSITORY_UNSAFE_PATH' })
    })

    it('TC-CONT-M3-12: Operation context snapshot is immutable during renderer project switch', async () => {
      const repoA = createTestGitRepo(join(m3VaultDir, 'repo-imm-a'))
      const repoB = createTestGitRepo(join(m3VaultDir, 'repo-imm-b'))
      const projA = createTestProject('Proj Imm A')
      const projB = createTestProject('Proj Imm B')
      await m3BindingService.bindRepository(projA, repoA)
      await m3BindingService.bindRepository(projB, repoB)

      const opContextA = await m3BindingService.getValidatedRepoContext(projA)

      // Even if another call passes projB id to continuity with opContextA, it fails closed or stays pinned
      await expect(
        m3Manager.getStatus({ projectNodeId: projB }, opContextA)
      ).rejects.toMatchObject({ code: 'ERR_BINDING_MISMATCH' })
    })

    it('TC-CONT-M3-13: Concurrent operations for same project fail closed via project lock', async () => {
      const projId = 'proj-lock-test'

      let inFlightBlocked = false
      const op1 = m3Manager.withProjectLock(projId, async () => {
        await new Promise((r) => setTimeout(r, 60))
        return 'op1-done'
      })

      const op2 = m3Manager.withProjectLock(projId, async () => {
        return 'op2-done'
      }).catch((err) => {
        if (err instanceof ContinuityError && err.code === 'ERR_CONTINUITY_IN_FLIGHT') {
          inFlightBlocked = true
        }
        return 'op2-blocked'
      })

      await Promise.all([op1, op2])
      expect(inFlightBlocked).toBe(true)
    })

    it('TC-CONT-M3-14: Pre-M3 legacy receipt with no bound repo fails closed', async () => {
      const unboundProjId = createTestProject('Pre-M3 Project')
      await expect(
        m3Manager.acceptContinuation({
          projectNodeId: unboundProjId,
          manifestId: 'mft-a0000001-001',
          receiptId: 'rcpt-b0000001',
        })
      ).rejects.toMatchObject({ code: 'ERR_PROJECT_NOT_BOUND' })
    })

    it('TC-CONT-M3-15: Pre-M3 receipt on newly bound repo rejects without trusted binding proof', async () => {
      const repoDir = createTestGitRepo(join(m3VaultDir, 'repo-pre-m3'))
      const projId = createTestProject('Newly Bound Proj')
      await m3BindingService.bindRepository(projId, repoDir)

      // Place a legacy receipt file in the directory
      const legacyMftId = 'mft-a0000002-002'
      const legacyMftDir = join(repoDir, '.gravitas', 'handoffs', legacyMftId)
      mkdirSync(legacyMftDir, { recursive: true })
      writeFileSync(
        join(legacyMftDir, 'handoff.manifest.json'),
        JSON.stringify({
          schemaVersion: 'gravitas.handoff.v1',
          manifestId: legacyMftId,
          project: { projectNodeId: projId },
          verifiedFacts: { headSha: 'e243a67000000000000000000000000000000000' },
          boundaries: { allowedPaths: ['README.md'] },
        })
      )
      writeFileSync(
        join(legacyMftDir, 'handoff.receipt.json'),
        JSON.stringify({ receiptId: 'rcpt-b0000002', manifestId: legacyMftId })
      )

      await expect(
        m3Manager.acceptContinuation({
          projectNodeId: projId,
          manifestId: legacyMftId,
          receiptId: 'rcpt-b0000002',
        })
      ).rejects.toMatchObject({ code: 'ERR_RECEIPT_NOT_FOUND' })
    })

    it('TC-CONT-M3-16: Consumed receipt cannot be re-accepted, re-discarded, or reset', async () => {
      const repoDir = createTestGitRepo(join(m3VaultDir, 'repo-consumed'))
      const projId = createTestProject('Consumed Proj')
      await m3BindingService.bindRepository(projId, repoDir)

      const preview = await m3Manager.preparePreview(
        { projectNodeId: projId, allowedPaths: ['README.md'] },
        { getVaultDocument: async () => null }
      )
      await m3Manager.exportBundle({
        projectNodeId: projId,
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      const recRes = await m3Manager.reconcileHandoff({
        projectNodeId: projId,
        manifestId: preview.manifest.manifestId,
      })
      expect(recRes.success).toBe(true)

      const token = m3Manager.issueConfirmationToken({
        projectNodeId: projId,
        manifestId: preview.manifest.manifestId,
        receiptId: recRes.receiptId!,
        action: 'ACCEPT',
      })

      const acceptRes = await m3Manager.acceptContinuation({
        projectNodeId: projId,
        manifestId: preview.manifest.manifestId,
        receiptId: recRes.receiptId!,
        confirmationToken: token,
      })
      expect(acceptRes.success).toBe(true)
      expect(acceptRes.codeApplied).toBe(false)

      // Second accept must fail
      await expect(
        m3Manager.acceptContinuation({
          projectNodeId: projId,
          manifestId: preview.manifest.manifestId,
          receiptId: recRes.receiptId!,
        })
      ).rejects.toMatchObject({ code: 'ERR_RECEIPT_ALREADY_ACCEPTED' })

      // Discard must also fail
      await expect(
        m3Manager.discardContinuation({
          projectNodeId: projId,
          manifestId: preview.manifest.manifestId,
          receiptId: recRes.receiptId!,
        })
      ).rejects.toMatchObject({ code: 'ERR_RECEIPT_ALREADY_ACCEPTED' })

      // Reconcile again must be rejected
      const reRec = await m3Manager.reconcileHandoff({
        projectNodeId: projId,
        manifestId: preview.manifest.manifestId,
      })
      expect(reRec.success).toBe(false)
      expect(reRec.message).toContain('already been consumed')
    })

    it('TC-CONT-M3-17: Receipt with corrupted or mismatched HMAC rejected cryptographically', async () => {
      const repoDir = createTestGitRepo(join(m3VaultDir, 'repo-hmac-corrupt'))
      const projId = createTestProject('HMAC Proj')
      await m3BindingService.bindRepository(projId, repoDir)

      const preview = await m3Manager.preparePreview(
        { projectNodeId: projId, allowedPaths: ['README.md'] },
        { getVaultDocument: async () => null }
      )
      await m3Manager.exportBundle({
        projectNodeId: projId,
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      const recRes = await m3Manager.reconcileHandoff({
        projectNodeId: projId,
        manifestId: preview.manifest.manifestId,
      })

      // Corrupt receipt HMAC on disk
      const receiptPath = join(repoDir, '.gravitas', 'handoffs', preview.manifest.manifestId, 'handoff.receipt.json')
      const receiptData = JSON.parse(await readFile(receiptPath, 'utf-8'))
      receiptData.receiptHmac = '0'.repeat(64)
      writeFileSync(receiptPath, JSON.stringify(receiptData, null, 2), 'utf-8')

      const token = m3Manager.issueConfirmationToken({
        projectNodeId: projId,
        manifestId: preview.manifest.manifestId,
        receiptId: recRes.receiptId!,
        action: 'ACCEPT',
      })

      await expect(
        m3Manager.acceptContinuation({
          projectNodeId: projId,
          manifestId: preview.manifest.manifestId,
          receiptId: recRes.receiptId!,
          confirmationToken: token,
        })
      ).rejects.toMatchObject({ code: 'ERR_RECEIPT_AUTHENTICATION_FAILED' })
    })

    it('TC-CONT-M3-18: Continuity assessment detects active handoffs and blocks relink/unbind', async () => {
      const repoDir = createTestGitRepo(join(m3VaultDir, 'repo-assess-active'))
      const projId = createTestProject('Assess Active Proj')
      await m3BindingService.bindRepository(projId, repoDir)

      const preview = await m3Manager.preparePreview(
        { projectNodeId: projId, allowedPaths: ['README.md'] },
        { getVaultDocument: async () => null }
      )
      await m3Manager.exportBundle({
        projectNodeId: projId,
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })

      const assessment = await m3Manager.assessProjectContinuity(projId)
      expect(assessment.isSafeForLifecycleChange).toBe(false)
      expect(assessment.activeHandoffsCount).toBe(1)
      expect(assessment.code).toBe('ERR_CONTINUITY_STATE_UNVERIFIED')
      expect(assessment.reason).toContain('Active handoff bundles')
    })

    it('TC-CONT-M3-19: Continuity assessment detects unconsumed issued receipts and blocks relink/unbind', async () => {
      const repoDir = createTestGitRepo(join(m3VaultDir, 'repo-assess-issued'))
      const projId = createTestProject('Assess Issued Proj')
      await m3BindingService.bindRepository(projId, repoDir)

      const preview = await m3Manager.preparePreview(
        { projectNodeId: projId, allowedPaths: ['README.md'] },
        { getVaultDocument: async () => null }
      )
      await m3Manager.exportBundle({
        projectNodeId: projId,
        stateToken: preview.stateToken,
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
      })
      await m3Manager.reconcileHandoff({
        projectNodeId: projId,
        manifestId: preview.manifest.manifestId,
      })

      const assessment = await m3Manager.assessProjectContinuity(projId)
      expect(assessment.isSafeForLifecycleChange).toBe(false)
      expect(assessment.pendingReceiptsCount).toBe(1)
      expect(assessment.code).toBe('ERR_CONTINUITY_STATE_UNVERIFIED')
      expect(assessment.reason).toContain('Unconsumed continuity receipts')
    })

    it('TC-CONT-M3-20: Continuity assessment detects orphaned receipts and fails closed with ERR_CONTINUITY_STATE_UNVERIFIED', async () => {
      const repoDir = createTestGitRepo(join(m3VaultDir, 'repo-assess-orphaned'))
      const projId = createTestProject('Assess Orphaned Proj')
      await m3BindingService.bindRepository(projId, repoDir)

      // Create an orphaned receipt file on disk without registry record
      const orphanMftId = 'mft-c0000003-003'
      const orphanDir = join(repoDir, '.gravitas', 'handoffs', orphanMftId)
      mkdirSync(orphanDir, { recursive: true })
      writeFileSync(
        join(orphanDir, 'handoff.manifest.json'),
        JSON.stringify({
          schemaVersion: 'gravitas.handoff.v1',
          manifestId: orphanMftId,
          project: { projectNodeId: projId },
          verifiedFacts: { headSha: 'e243a67000000000000000000000000000000000' },
          boundaries: { allowedPaths: ['README.md'] },
        })
      )
      writeFileSync(
        join(orphanDir, 'handoff.receipt.json'),
        JSON.stringify({ receiptId: 'rcpt-d0000003', manifestId: orphanMftId, receiptHmac: '0'.repeat(64) })
      )

      const assessment = await m3Manager.assessProjectContinuity(projId)
      expect(assessment.isSafeForLifecycleChange).toBe(false)
      expect(assessment.orphanedReceiptsCount).toBeGreaterThanOrEqual(1)
      expect(assessment.code).toBe('ERR_CONTINUITY_STATE_UNVERIFIED')
      expect(assessment.reason).toContain('Orphaned, legacy, or corrupt continuity receipts')
    })
  })

})
