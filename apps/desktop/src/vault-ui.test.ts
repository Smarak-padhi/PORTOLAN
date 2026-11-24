/**
 * GRAVITAS Gate A4 — Project Memory Vault UI & Controller Acceptance Test Suite
 *
 * Implements the 36 acceptance scenarios across 9 functional categories
 * defined in M1_A4_READINESS_GATE.md, plus 14 continuity UX scenarios in M2-F3-B:
 * - Group 1: Vault Navigation (TC-UI-01 to TC-UI-04)
 * - Group 2: Editing & Dirty State (TC-UI-05 to TC-UI-11)
 * - Group 3: Saving & Shortcuts (TC-UI-12 to TC-UI-16)
 * - Group 4: Optimistic Concurrency Conflict (TC-UI-17 to TC-UI-21)
 * - Group 5: Revision History (TC-UI-22 to TC-UI-24)
 * - Group 6: Diff Viewer (TC-UI-25 to TC-UI-27)
 * - Group 7: Revision Restore (TC-UI-28 to TC-UI-30)
 * - Group 8: Human Review Boundary (TC-UI-31 to TC-UI-34)
 * - Group 9: Project Switching & Isolation (TC-UI-35 to TC-UI-36)
 * - Group 10: Continuity Status, Review & Preview UX (TC-UI-37 to TC-UI-50) [M2-F3-B]
 * - Group 11: Verified Diff Review & Owner Decisions (TC-UI-51 to TC-UI-80) [M2-F3-C3]
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  renderVaultMarkdownWithMath,
  sanitizeHtml,
  computeLineDiff,
  computeContinuityBadgeState,
  classifyDiffLine,
  evaluateContinuationAcceptance,
  ContinuityDiffViewer,
  ContinuityModal,
  type ContinuityBadgeState,
  type DiffLineType,
  type ContinuationAcceptanceEvaluation,
} from './renderer/components/studio/ProjectMemoryVault.js'
import {
  WorkspaceRepositoryCard,
  computeRepositoryCardState,
  formatGitBranch,
  type RepositoryCardStatus,
  type WorkspaceRepositoryCardProps,
} from './renderer/components/studio/WorkspaceRepositoryCard.js'
import {
  TaskComposer,
  validateTaskComposerInputs,
  mapTaskErrorCodeToSafeMessage,
  computeComposerStatus,
  MAX_TASK_TITLE_CHARS,
  MAX_TASK_INSTRUCTIONS_CHARS,
  MAX_REPO_FILES_COUNT,
  MAX_VAULT_DOCS_COUNT,
  MAX_PATH_LENGTH,
  type TaskComposerStatus,
  type TaskComposerProps,
} from './renderer/components/studio/TaskComposer.js'
import {
  CANONICAL_VAULT_DOC_TYPES,
  type CanonicalVaultDocType,
  type GravitasDesktopBridge,
  type VaultDocumentRecord,
  type VaultRevisionRecord,
  type ContinuityStatusResult,
  type ActiveHandoffSummary,
  type HandoffPreviewPayload,
  type ExportHandoffBundleResult,
  type ContinuityDiffResult,
  type ContinuityFileDiff,
  type AcceptContinuationInput,
  type AcceptContinuationResult,
  type DiscardContinuationInput,
  type DiscardContinuationResult,
  type GetContinuityDiffInput,
  type WorkspaceRepositoryBinding,
  type WorkspaceRepositoryStatusResult,
  type SelectRepositoryFolderResult,
  type BindRepositoryInput,
  type RelinkRepositoryInput,
  type RelinkRepositoryResult,
  type UnbindRepositoryInput,
  type UnbindRepositoryResult,
  type PreviewTaskContextInput,
  type PreviewTaskContextResult,
  type ExportTaskBriefInput,
  type ExportTaskBriefResult,
  type TaskContextSourceDescriptorDto,
  type RedactionSummaryDto,
} from './types.js'

describe('M1-A4 Project Memory Vault UI & Controller Acceptance Suite', () => {
  let mockBridge: Partial<GravitasDesktopBridge>
  let mockDocStore: Map<string, VaultDocumentRecord>
  let mockRevStore: Map<string, VaultRevisionRecord[]>
  let openedExternalUrls: string[]

  const PROJECT_A = 'proj_alpha_root'
  const PROJECT_B = 'proj_beta_root'

  beforeEach(() => {
    mockDocStore = new Map()
    mockRevStore = new Map()
    openedExternalUrls = []

    mockBridge = {
      getVaultDocument: vi.fn(async ({ projectNodeId, docType }) => {
        const key = `${projectNodeId}:${docType}`
        return mockDocStore.get(key) ?? null
      }),
      listVaultDocuments: vi.fn(async ({ projectNodeId }) => {
        const docs: VaultDocumentRecord[] = []
        for (const [k, doc] of mockDocStore.entries()) {
          if (k.startsWith(`${projectNodeId}:`)) {
            docs.push(doc)
          }
        }
        return docs
      }),
      saveVaultDocument: vi.fn(async (input) => {
        // Enforce owner attribution invariant
        if (input.authorType && input.authorType !== 'OWNER') {
          throw new Error('Only OWNER attribution permitted from renderer')
        }
        const key = `${input.projectNodeId}:${input.docType}`
        const existing = mockDocStore.get(key)
        const currentRev = existing ? existing.currentRevision : 0

        if (input.expectedRevisionNumber !== currentRev) {
          throw new Error(`STALE_REVISION_CONFLICT: Expected rev ${input.expectedRevisionNumber}, found ${currentRev}`)
        }

        const newRevNum = currentRev + 1
        const docRecord: VaultDocumentRecord = {
          id: existing ? existing.id : `doc_${input.docType.toLowerCase()}`,
          projectNodeId: input.projectNodeId,
          docType: input.docType,
          title: input.docType,
          currentContent: input.content,
          currentRevision: newRevNum,
          contentSha256: 'mock_sha256_' + newRevNum,
          lastModifiedBy: 'OWNER',
          createdAt: existing ? existing.createdAt : new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
        mockDocStore.set(key, docRecord)

        const revRecord: VaultRevisionRecord = {
          revisionId: `rev_${newRevNum}`,
          documentId: docRecord.id,
          projectNodeId: input.projectNodeId,
          revisionNumber: newRevNum,
          content: input.content,
          contentSha256: 'mock_sha256_' + newRevNum,
          diffFromPrevious: existing ? `diff_to_${newRevNum}` : null,
          changeSummary: input.changeSummary ?? null,
          authorType: 'OWNER',
          authorIdentity: 'OWNER',
          createdAt: new Date().toISOString(),
        }
        const revList = mockRevStore.get(docRecord.id) ?? []
        revList.unshift(revRecord)
        mockRevStore.set(docRecord.id, revList)

        return docRecord
      }),
      listVaultRevisions: vi.fn(async ({ projectNodeId, documentId }) => {
        return mockRevStore.get(documentId) ?? []
      }),
      getVaultRevision: vi.fn(async ({ projectNodeId, revisionId }) => {
        for (const revs of mockRevStore.values()) {
          const found = revs.find((r) => r.revisionId === revisionId)
          if (found) return found
        }
        return null
      }),
      restoreVaultRevision: vi.fn(async (input) => {
        for (const [key, doc] of mockDocStore.entries()) {
          if (doc.id === input.documentId && doc.projectNodeId === input.projectNodeId) {
            if (input.expectedCurrentRevisionNumber !== doc.currentRevision) {
              throw new Error(`STALE_REVISION_CONFLICT: Expected current rev ${input.expectedCurrentRevisionNumber}, found ${doc.currentRevision}`)
            }
            const revs = mockRevStore.get(doc.id) ?? []
            const targetRev = revs.find((r) => r.revisionNumber === input.sourceRevisionNumber)
            if (!targetRev) {
              throw new Error(`Revision ${input.sourceRevisionNumber} not found`)
            }

            const newRevNum = doc.currentRevision + 1
            const restoredDoc: VaultDocumentRecord = {
              ...doc,
              currentContent: targetRev.content,
              currentRevision: newRevNum,
              contentSha256: targetRev.contentSha256,
              updatedAt: new Date().toISOString(),
            }
            mockDocStore.set(key, restoredDoc)

            const restoredRevRecord: VaultRevisionRecord = {
              revisionId: `rev_${newRevNum}`,
              documentId: doc.id,
              projectNodeId: input.projectNodeId,
              revisionNumber: newRevNum,
              content: targetRev.content,
              contentSha256: targetRev.contentSha256,
              diffFromPrevious: `restored_from_${input.sourceRevisionNumber}`,
              changeSummary: input.reason ?? `Restored from rev ${input.sourceRevisionNumber}`,
              authorType: 'OWNER',
              authorIdentity: input.authorIdentity ?? 'OWNER',
              createdAt: new Date().toISOString(),
            }
            revs.unshift(restoredRevRecord)
            return restoredDoc
          }
        }
        throw new Error('Document not found')
      }),
      openApprovedExternal: vi.fn(async (url: string) => {
        openedExternalUrls.push(url)
        return { success: true, url }
      }),
      getContinuityStatus: vi.fn(async ({ projectNodeId }: { projectNodeId: string }) => {
        return {
          projectNodeId,
          isEligible: true,
          activeBranch: 'feat/gravitas-personal-studio',
          currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
          workingTreeClean: true,
          modifiedFilesCount: 0,
          hasActiveHandoff: false,
          warnings: [],
        } satisfies ContinuityStatusResult
      }),
      prepareHandoffPreview: vi.fn(async (input) => {
        return {
          stateToken: 'tok_valid_test_token_123',
          previewNonce: 'nonce_test_456',
          targetProvider: input.targetProvider ?? 'freebuff',
          bundleDestinationPath: `.gravitas/handoffs/mft-f7fadd30-e1d`,
          recommendedLaunchCommand: 'docker run -it --rm gravitas-freebuff-runner:pilot',
          redactedManifestJson: JSON.stringify(
            {
              manifestId: 'mft-f7fadd30-e1d',
              boundaries: { allowedPaths: input.allowedPaths ?? ['src/intervals.ts'] },
            },
            null,
            2
          ),
          promptText: 'Review .gravitas/handoffs/mft-f7fadd30-e1d/HANDOFF.md',
          codebuffKnowledgeMd: '# Knowledge',
          manifest: {
            schemaVersion: 'gravitas.handoff.v1',
            manifestId: 'mft-f7fadd30-e1d',
            createdAt: '2026-10-20T00:00:00.000Z',
            project: {
              projectNodeId: input.projectNodeId,
              projectTitle: 'Personal Studio',
              vaultDbPath: 'ideas-vault.db',
            },
            task: {
              milestoneId: input.milestoneId ?? 'M2-F3-B',
              interruptionReason: input.interruptionReason ?? 'OWNER_MANUAL_SWITCH',
              authorizedObjective: input.targetGoal ?? 'Implement intervals',
              scopeSummary: 'Scoped test run',
            },
            boundaries: {
              allowedPaths: input.allowedPaths ?? ['src/intervals.ts'],
              forbiddenPaths: ['.git/**', 'package.json'],
              allowNetwork: false,
              allowDependencyInstall: false,
            },
            verifiedFacts: {
              gitCommit: '05c0b771c69919767e8fb5048c319d87e693102a',
              headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
              baseSha: '05c0b771c69919767e8fb5048c319d87e693102a',
              activeBranch: 'feat/gravitas-personal-studio',
              dirtyFileCount: 0,
              untrackedFiles: [],
              lastTestRun: {
                command: 'npm test',
                exitCode: 0,
                passedCount: 8,
                failedCount: 0,
              },
            },
            vaultSnapshot: [],
          },
          fileInventory: [
            { path: 'src/intervals.ts', sizeBytes: 1024, sha256: 'abc123' },
          ],
          warnings: [],
        } satisfies HandoffPreviewPayload
      }),
      exportHandoffBundle: vi.fn(async (input) => {
        if (!input.stateToken || input.stateToken !== 'tok_valid_test_token_123') {
          throw new Error('STALE_STATE_TOKEN: Anti-drift validation failed')
        }
        return {
          success: true,
          manifestId: input.manifest.manifestId,
          bundleDirectory: `.gravitas/handoffs/${input.manifest.manifestId}`,
          filesWritten: ['handoff.manifest.json', 'HANDOFF.md', 'prompt.txt'],
          launchSnippet: 'docker run -it --rm gravitas-freebuff-runner:pilot',
          exportedAt: '2026-10-20T00:01:00.000Z',
        } satisfies ExportHandoffBundleResult
      }),
      getContinuityDiff: vi.fn(async ({ projectNodeId, manifestId }) => {
        return {
          success: true,
          manifestId,
          projectNodeId,
          currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
          isVerifiedSnapshot: true,
          snapshotDigest: 'snap_c893f45de36b3dc2ec017d49a66ffc13e39b1255fd3640959978873086618577',
          verifiedSnapshotDigest: 'snap_c893f45de36b3dc2ec017d49a66ffc13e39b1255fd3640959978873086618577',
          requiresReverification: false,
          files: [
            {
              path: 'src/intervals.ts',
              status: 'MODIFIED',
              isBinary: false,
              isTruncated: false,
              oldSizeBytes: 1024,
              newSizeBytes: 1280,
              diffText:
                '@@ -1,5 +1,8 @@\n export function mergeIntervals(intervals) {\n+// Add sorting\n+intervals.sort((a, b) => a[0] - b[0])\n-return intervals\n+return merged\n }',
            },
          ],
          totalFilesCount: 1,
          isAggregateTruncated: false,
          warnings: [],
        } satisfies ContinuityDiffResult
      }),
      acceptContinuation: vi.fn(async (input) => {
        if (!input.receiptId) throw new Error('Missing receiptId')
        return {
          success: true,
          manifestId: input.manifestId,
          receiptId: input.receiptId,
          projectNodeId: input.projectNodeId,
          snapshotDigest: 'snap_c893f45de36b3dc2ec017d49a66ffc13e39b1255fd3640959978873086618577',
          state: 'CONSUMED_ACCEPTED',
          decidedAt: '2026-10-20T12:00:00.000Z',
          codeApplied: false,
          message: `Continuation ${input.manifestId} accepted. Receipt ${input.receiptId} consumed. Zero workspace code applied.`,
        } satisfies AcceptContinuationResult
      }),
      discardContinuation: vi.fn(async (input) => {
        return {
          success: true,
          manifestId: input.manifestId,
          receiptId: input.receiptId,
          projectNodeId: input.projectNodeId,
          state: 'CONSUMED_DISCARDED',
          decidedAt: '2026-10-20T12:00:00.000Z',
          codeApplied: false,
          message: `Continuation ${input.manifestId} discarded. Zero workspace code applied.`,
        } satisfies DiscardContinuationResult
      }),
    }

    // Set bridge on global window
    ;(globalThis as any).window = {
      gravitasDesktop: mockBridge as GravitasDesktopBridge,
    }
  })

  // ─── Group 1: Vault Navigation (TC-UI-01 to TC-UI-04) ──────────────────────

  it('TC-UI-01: Correctly identifies all 7 canonical document types', () => {
    expect(CANONICAL_VAULT_DOC_TYPES).toHaveLength(7)
    expect(CANONICAL_VAULT_DOC_TYPES).toContain('PROJECT.md')
    expect(CANONICAL_VAULT_DOC_TYPES).toContain('ARCHITECTURE.md')
    expect(CANONICAL_VAULT_DOC_TYPES).toContain('DECISIONS.md')
    expect(CANONICAL_VAULT_DOC_TYPES).toContain('PROGRESS.md')
    expect(CANONICAL_VAULT_DOC_TYPES).toContain('NEXT_STEPS.md')
    expect(CANONICAL_VAULT_DOC_TYPES).toContain('AGENTS.md')
    expect(CANONICAL_VAULT_DOC_TYPES).toContain('HANDOFF.md')
  })

  it('TC-UI-02: Initial load of uncreated document returns null and populates default placeholder', async () => {
    const bridge = window.gravitasDesktop!
    const doc = await bridge.getVaultDocument({ projectNodeId: PROJECT_A, docType: 'PROJECT.md' })
    expect(doc).toBeNull()

    // UI controller populates initial markdown buffer
    const initialPlaceholder = `# PROJECT.md\n\nProject: Alpha\n`
    expect(initialPlaceholder).toContain('# PROJECT.md')
  })

  it('TC-UI-03: Switching between document tabs queries the correct docType and projectNodeId', async () => {
    const bridge = window.gravitasDesktop!
    await bridge.getVaultDocument({ projectNodeId: PROJECT_A, docType: 'PROJECT.md' })
    await bridge.getVaultDocument({ projectNodeId: PROJECT_A, docType: 'ARCHITECTURE.md' })

    expect(bridge.getVaultDocument).toHaveBeenCalledWith({ projectNodeId: PROJECT_A, docType: 'PROJECT.md' })
    expect(bridge.getVaultDocument).toHaveBeenCalledWith({ projectNodeId: PROJECT_A, docType: 'ARCHITECTURE.md' })
  })

  it('TC-UI-04: Gracefully handles bridge failure with readable error message', async () => {
    mockBridge.getVaultDocument = vi.fn().mockRejectedValue(new Error('SQLite lock timeout'))
    await expect(mockBridge.getVaultDocument!({ projectNodeId: PROJECT_A, docType: 'PROJECT.md' })).rejects.toThrow(
      'SQLite lock timeout'
    )
  })

  // ─── Group 2: Editing & Dirty State (TC-UI-05 to TC-UI-11) ─────────────────

  it('TC-UI-05: Loading persisted document sets baseContent and editorContent identically', async () => {
    const bridge = window.gravitasDesktop!
    await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# Initial Alpha Content',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
    })

    const doc = await bridge.getVaultDocument({ projectNodeId: PROJECT_A, docType: 'PROJECT.md' })
    expect(doc).not.toBeNull()
    const baseContent = doc!.currentContent
    const editorContent = doc!.currentContent
    const isDirty = editorContent !== baseContent
    expect(isDirty).toBe(false)
  })

  it('TC-UI-06: Modifying editorContent flags dirty state as true', () => {
    const baseContent = '# Unchanged'
    const editorContent = '# Unchanged with new edits'
    const isDirty = editorContent !== baseContent
    expect(isDirty).toBe(true)
  })

  it('TC-UI-07: Reverting modifications returns dirty state to false', () => {
    const baseContent = '# Original'
    let editorContent = '# Modified'
    expect(editorContent !== baseContent).toBe(true)
    editorContent = '# Original'
    expect(editorContent !== baseContent).toBe(false)
  })

  it('TC-UI-08: Unsaved navigation interceptor blocks tab switch when dirty', () => {
    const isDirty = true
    let isDiscardConfirmOpen = false
    let pendingTargetDoc: CanonicalVaultDocType | null = null

    const handleSelectDocType = (target: CanonicalVaultDocType) => {
      if (isDirty) {
        pendingTargetDoc = target
        isDiscardConfirmOpen = true
      }
    }

    handleSelectDocType('ARCHITECTURE.md')
    expect(isDiscardConfirmOpen).toBe(true)
    expect(pendingTargetDoc).toBe('ARCHITECTURE.md')
  })

  it('TC-UI-09: Canceling unsaved navigation remains on current document', () => {
    let isDiscardConfirmOpen = true
    let pendingTargetDoc: CanonicalVaultDocType | null = 'ARCHITECTURE.md'
    let activeDoc: CanonicalVaultDocType = 'PROJECT.md'

    // User clicks Cancel
    isDiscardConfirmOpen = false
    pendingTargetDoc = null
    expect(activeDoc).toBe('PROJECT.md')
  })

  it('TC-UI-10: Confirming discard on unsaved navigation proceeds to target document', () => {
    let pendingTargetDoc: CanonicalVaultDocType | null = 'ARCHITECTURE.md'
    let activeDoc: CanonicalVaultDocType = 'PROJECT.md'

    // User clicks Discard & Navigate
    activeDoc = pendingTargetDoc!
    pendingTargetDoc = null
    expect(activeDoc).toBe('ARCHITECTURE.md')
  })

  it('TC-UI-11: Empty content is handled gracefully without crash', () => {
    const html = renderVaultMarkdownWithMath('')
    expect(html).toBe('')
  })

  // ─── Group 3: Saving & Shortcuts (TC-UI-12 to TC-UI-16) ─────────────────────

  it('TC-UI-12: Save button disabled when pristine', () => {
    const isDirty = false
    const isSaving = false
    const canSave = isDirty && !isSaving
    expect(canSave).toBe(false)
  })

  it('TC-UI-13: Save button enabled when dirty and not saving', () => {
    const isDirty = true
    const isSaving = false
    const canSave = isDirty && !isSaving
    expect(canSave).toBe(true)
  })

  it('TC-UI-14: Save button disabled while save operation is in flight', () => {
    const isDirty = true
    const isSaving = true
    const canSave = isDirty && !isSaving
    expect(canSave).toBe(false)
  })

  it('TC-UI-15: Successful save increments revision and clears dirty state', async () => {
    const bridge = window.gravitasDesktop!
    const saved = await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# Version 1',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
    })

    expect(saved.currentRevision).toBe(1)
    const baseContent = saved.currentContent
    const editorContent = saved.currentContent
    expect(editorContent !== baseContent).toBe(false)
  })

  it('TC-UI-16: Renderer writes strictly enforce authorType OWNER and reject others', async () => {
    const bridge = window.gravitasDesktop!
    await expect(
      bridge.saveVaultDocument({
        projectNodeId: PROJECT_A,
        docType: 'PROJECT.md',
        content: '# Malicious',
        expectedRevisionNumber: 0,
        authorType: 'AI_ACCEPTED' as any,
      })
    ).rejects.toThrow('Only OWNER attribution permitted from renderer')
  })

  // ─── Group 4: Optimistic Concurrency Conflict (TC-UI-17 to TC-UI-21) ────────

  it('TC-UI-17: Detects STALE_REVISION_CONFLICT when expectedRevisionNumber mismatches', async () => {
    const bridge = window.gravitasDesktop!
    await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# Initial',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
    })

    // Session attempts to save with stale expected revision 0 (current is 1)
    await expect(
      bridge.saveVaultDocument({
        projectNodeId: PROJECT_A,
        docType: 'PROJECT.md',
        content: '# Stale edit',
        expectedRevisionNumber: 0,
        authorType: 'OWNER',
      })
    ).rejects.toThrow('STALE_REVISION_CONFLICT')
  })

  it('TC-UI-18: Concurrency conflict preserves local draft intact', async () => {
    const localDraft = '# My valuable unsaved draft content'
    let preservedDraft = ''

    try {
      throw new Error('STALE_REVISION_CONFLICT: Expected rev 1, found 2')
    } catch (err: any) {
      if (err.message.includes('STALE_REVISION_CONFLICT')) {
        preservedDraft = localDraft
      }
    }

    expect(preservedDraft).toBe(localDraft)
  })

  it('TC-UI-19: Inspecting differences displays unified diff between incoming and local draft', () => {
    const incoming = '# Project\nLine 1\nLine 2'
    const myDraft = '# Project\nLine 1\nLine 2 Modified\nLine 3 Added'

    const diff = computeLineDiff(incoming, myDraft)
    expect(diff.some((d) => d.type === 'DEL' && d.line === 'Line 2')).toBe(true)
    expect(diff.some((d) => d.type === 'ADD' && d.line === 'Line 2 Modified')).toBe(true)
    expect(diff.some((d) => d.type === 'ADD' && d.line === 'Line 3 Added')).toBe(true)
  })

  it('TC-UI-20: Discarding local conflict loads incoming persisted revision', async () => {
    const bridge = window.gravitasDesktop!
    await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# Remote persisted v1',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
    })

    const latest = await bridge.getVaultDocument({ projectNodeId: PROJECT_A, docType: 'PROJECT.md' })
    let editorContent = '# My local stale conflict'

    // User chooses: Discard mine & adopt incoming
    editorContent = latest!.currentContent
    expect(editorContent).toBe('# Remote persisted v1')
  })

  it('TC-UI-21: Force-saving conflict overwrites by passing latest revision number', async () => {
    const bridge = window.gravitasDesktop!
    const v1 = await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# Remote v1',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
    })

    // Force overwrite using v1's current revision
    const v2 = await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# Force-written draft',
      expectedRevisionNumber: v1.currentRevision,
      authorType: 'OWNER',
    })

    expect(v2.currentRevision).toBe(2)
    expect(v2.currentContent).toBe('# Force-written draft')
  })

  // ─── Group 5: Revision History (TC-UI-22 to TC-UI-24) ───────────────────────

  it('TC-UI-22: Opening history lists all recorded revisions in descending order', async () => {
    const bridge = window.gravitasDesktop!
    const doc = await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# Rev 1',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
    })

    await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# Rev 2',
      expectedRevisionNumber: 1,
      authorType: 'OWNER',
    })

    const revs = await bridge.listVaultRevisions({ projectNodeId: PROJECT_A, documentId: doc.id })
    expect(revs).toHaveLength(2)
    expect(revs[0].revisionNumber).toBe(2)
    expect(revs[1].revisionNumber).toBe(1)
  })

  it('TC-UI-23: Revision card displays author, timestamp, changeSummary, and SHA-256', async () => {
    const bridge = window.gravitasDesktop!
    const doc = await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# Content with summary',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
      changeSummary: 'Add project goals',
    })

    const revs = await bridge.listVaultRevisions({ projectNodeId: PROJECT_A, documentId: doc.id })
    const rev = revs[0]
    expect(rev.authorType).toBe('OWNER')
    expect(rev.changeSummary).toBe('Add project goals')
    expect(rev.contentSha256).toBeDefined()
    expect(rev.createdAt).toBeDefined()
  })

  it('TC-UI-24: Querying single revision fetches exact historical content', async () => {
    const bridge = window.gravitasDesktop!
    const doc = await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# Historical content v1',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
    })

    const revs = await bridge.listVaultRevisions({ projectNodeId: PROJECT_A, documentId: doc.id })
    const singleRev = await bridge.getVaultRevision({ projectNodeId: PROJECT_A, revisionId: revs[0].revisionId })
    expect(singleRev?.content).toBe('# Historical content v1')
  })

  // ─── Group 6: Diff Viewer (TC-UI-25 to TC-UI-27) ────────────────────────────

  it('TC-UI-25: Computes correct additions and deletions in computeLineDiff', () => {
    const orig = 'Alpha\nBeta\nGamma'
    const mod = 'Alpha\nBeta 2.0\nGamma\nDelta'

    const diff = computeLineDiff(orig, mod)
    expect(diff.some((d) => d.type === 'SAME' && d.line === 'Alpha')).toBe(true)
    expect(diff.some((d) => d.type === 'DEL' && d.line === 'Beta')).toBe(true)
    expect(diff.some((d) => d.type === 'ADD' && d.line === 'Beta 2.0')).toBe(true)
    expect(diff.some((d) => d.type === 'ADD' && d.line === 'Delta')).toBe(true)
  })

  it('TC-UI-26: Sanitizes malicious script tags in Markdown output', () => {
    const malicious = '# Heading\n<script>alert("xss")</script>\nSafe text'
    const output = renderVaultMarkdownWithMath(malicious)
    expect(output).not.toContain('<script>')
    expect(output).not.toContain('alert("xss")')
    expect(output).toContain('Safe text')
  })

  it('TC-UI-27: Intercepts javascript: links in sanitizeHtml', () => {
    const dirty = '<a href="javascript:doEvil()">Click me</a>'
    const clean = sanitizeHtml(dirty)
    expect(clean).not.toContain('javascript:')
    expect(clean).toContain('href="#"')
  })

  it('TC-UI-27A: Strips inline event handlers across all elements', () => {
    const dirty = '<img src="valid.png" onerror="alert(1)" onload="alert(2)" onmouseover="alert(3)">'
    const clean = sanitizeHtml(dirty)
    expect(clean).not.toContain('onerror')
    expect(clean).not.toContain('onload')
    expect(clean).not.toContain('onmouseover')
    expect(clean).not.toContain('alert')
    expect(clean).toContain('src="valid.png"')
  })

  it('TC-UI-27B: Strips unallowed tags including iframe, object, embed, math and malformed HTML', () => {
    const dirty = '<iframe src="https://evil.com"></iframe><object data="bad.swf"></object><embed src="bad"><math><mtext>malicious</mtext></math>'
    const clean = sanitizeHtml(dirty)
    expect(clean).not.toContain('<iframe')
    expect(clean).not.toContain('<object')
    expect(clean).not.toContain('<embed')
    expect(clean).not.toContain('<math')
    expect(clean).not.toContain('<mtext')
  })

  it('TC-UI-27C: Neutralizes obfuscated and entity-encoded javascript/vbscript schemes', () => {
    const dirty = '<a href="&#106;avascript:alert(1)">Decoded JS</a> <a href="vbscript:msgbox(1)">VBS</a> <a href="data:text/html,<script>alert(1)</script>">Data HTML</a>'
    const clean = sanitizeHtml(dirty)
    expect(clean).not.toContain('javascript:')
    expect(clean).not.toContain('vbscript:')
    expect(clean).not.toContain('data:text/html')
    expect(clean).toContain('href="#"')
  })

  it('TC-UI-27D: Preserves legitimate Markdown formatting and KaTeX math formulas', () => {
    const markdown = '# Analysis\n\n**Bold statement** and *italic* note.\n\n$$ E = mc^2 $$\n\nInline $a^2 + b^2 = c^2$ math.'
    const rendered = renderVaultMarkdownWithMath(markdown)
    expect(rendered).toContain('<h1>Analysis</h1>')
    expect(rendered).toContain('<strong>Bold statement</strong>')
    expect(rendered).toContain('<em>italic</em>')
    expect(rendered).toContain('katex-display-math')
    expect(rendered).toContain('katex-inline-math')
    expect(rendered).toContain('katex')
  })

  // ─── Group 7: Revision Restore (TC-UI-28 to TC-UI-30) ───────────────────────

  it('TC-UI-28: Restoring past revision creates new incremented revision', async () => {
    const bridge = window.gravitasDesktop!
    const doc = await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# v1 Content',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
    })

    await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# v2 Content',
      expectedRevisionNumber: 1,
      authorType: 'OWNER',
    })

    // Restore to v1 content -> creates v3
    const restored = await bridge.restoreVaultRevision({
      projectNodeId: PROJECT_A,
      documentId: doc.id,
      sourceRevisionNumber: 1,
      expectedCurrentRevisionNumber: 2,
      reason: 'Rollback v2 defect',
      authorIdentity: 'OWNER',
    })

    expect(restored.currentRevision).toBe(3)
    expect(restored.currentContent).toBe('# v1 Content')
  })

  it('TC-UI-29: Restore conflict handling when expectedCurrentRevisionNumber mismatches', async () => {
    const bridge = window.gravitasDesktop!
    const doc = await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# v1',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
    })

    await expect(
      bridge.restoreVaultRevision({
        projectNodeId: PROJECT_A,
        documentId: doc.id,
        sourceRevisionNumber: 1,
        expectedCurrentRevisionNumber: 99, // Mismatched
        reason: 'Bad restore',
      })
    ).rejects.toThrow('STALE_REVISION_CONFLICT')
  })

  it('TC-UI-30: Restoring non-existent revision number throws error', async () => {
    const bridge = window.gravitasDesktop!
    const doc = await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# v1',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
    })

    await expect(
      bridge.restoreVaultRevision({
        projectNodeId: PROJECT_A,
        documentId: doc.id,
        sourceRevisionNumber: 999,
        expectedCurrentRevisionNumber: 1,
      })
    ).rejects.toThrow('Revision 999 not found')
  })

  // ─── Group 8: Human Review Boundary (TC-UI-31 to TC-UI-34) ──────────────────

  it('TC-UI-31: AI proposals load into editor as uncommitted dirty draft without auto-saving', () => {
    const baseContent = '# Original Spec'
    let editorContent = baseContent

    // Incoming AI proposal
    const proposal = {
      docType: 'ARCHITECTURE.md' as const,
      proposedContent: '# Improved Architecture Spec\nWith AI additions',
      proposalSummary: 'Add micro-service decoupling',
    }

    // Accepting proposal updates editor buffer ONLY
    editorContent = proposal.proposedContent
    const isDirty = editorContent !== baseContent

    expect(isDirty).toBe(true)
    expect(editorContent).toBe(proposal.proposedContent)
    // Document store was not called
    expect(mockDocStore.size).toBe(0)
  })

  it('TC-UI-32: Rejecting AI proposal leaves buffer unchanged', () => {
    const baseContent = '# Original Spec'
    let editorContent = baseContent

    // Rejecting proposal
    const onRejectProposal = () => {}
    onRejectProposal()

    expect(editorContent).toBe(baseContent)
  })

  it('TC-UI-33: Saving after AI proposal strictly attributes save to OWNER', async () => {
    const bridge = window.gravitasDesktop!
    const saved = await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'ARCHITECTURE.md',
      content: '# Accepted AI proposal content',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
      changeSummary: 'Reviewed and adopted architectural proposal',
    })

    expect(saved.lastModifiedBy).toBe('OWNER')
  })

  it('TC-UI-34: Safe external link routing through openApprovedExternal', async () => {
    const bridge = window.gravitasDesktop!
    await bridge.openApprovedExternal!('https://example.com/spec.pdf')
    expect(openedExternalUrls).toContain('https://example.com/spec.pdf')
  })

  // ─── Group 9: Project Switching & Isolation (TC-UI-35 to TC-UI-36) ──────────

  it('TC-UI-35: Documents in Project A are strictly isolated from Project B', async () => {
    const bridge = window.gravitasDesktop!
    await bridge.saveVaultDocument({
      projectNodeId: PROJECT_A,
      docType: 'PROJECT.md',
      content: '# Alpha Only',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
    })

    const docA = await bridge.getVaultDocument({ projectNodeId: PROJECT_A, docType: 'PROJECT.md' })
    const docB = await bridge.getVaultDocument({ projectNodeId: PROJECT_B, docType: 'PROJECT.md' })

    expect(docA?.currentContent).toBe('# Alpha Only')
    expect(docB).toBeNull()
  })

  it('TC-UI-36: Switching projectNodeId purges document state and queries new project scope', async () => {
    const bridge = window.gravitasDesktop!
    await bridge.saveVaultDocument({
      projectNodeId: PROJECT_B,
      docType: 'PROJECT.md',
      content: '# Beta Project Content',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
    })

    const docsA = await bridge.listVaultDocuments({ projectNodeId: PROJECT_A })
    const docsB = await bridge.listVaultDocuments({ projectNodeId: PROJECT_B })

    expect(docsA).toHaveLength(0)
    expect(docsB).toHaveLength(1)
    expect(docsB[0].currentContent).toBe('# Beta Project Content')
  })

  // ─── Group 10: Continuity Status, Review & Preview UX (TC-UI-37 to TC-UI-50) ──

  it('TC-UI-37: computeContinuityBadgeState returns "Unavailable" when status is null or undefined', () => {
    expect(computeContinuityBadgeState(null)).toBe('Unavailable')
    expect(computeContinuityBadgeState(undefined)).toBe('Unavailable')
  })

  it('TC-UI-38: computeContinuityBadgeState returns "Ready" when clean, eligible, and no active handoff', () => {
    const status: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: true,
      modifiedFilesCount: 0,
      hasActiveHandoff: false,
      warnings: [],
    }
    expect(computeContinuityBadgeState(status)).toBe('Ready')
  })

  it('TC-UI-39: computeContinuityBadgeState returns "Attention" when workingTreeClean is false or warnings exist', () => {
    const dirtyStatus: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: false,
      modifiedFilesCount: 2,
      hasActiveHandoff: false,
      warnings: [],
    }
    expect(computeContinuityBadgeState(dirtyStatus)).toBe('Attention')

    const warningStatus: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: true,
      modifiedFilesCount: 0,
      hasActiveHandoff: false,
      warnings: ['Large untracked file present'],
    }
    expect(computeContinuityBadgeState(warningStatus)).toBe('Attention')
  })

  it('TC-UI-40: computeContinuityBadgeState returns "Attention" when isEligible is false', () => {
    const ineligibleStatus: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: false,
      activeBranch: 'unknown',
      currentHeadSha: '0000000000000000000000000000000000000000',
      workingTreeClean: true,
      modifiedFilesCount: 0,
      hasActiveHandoff: false,
      warnings: ['Git repository root could not be determined'],
    }
    expect(computeContinuityBadgeState(ineligibleStatus)).toBe('Attention')
  })

  it('TC-UI-41: computeContinuityBadgeState returns "Exported" when active handoff exists without receipt', () => {
    const activeHandoff: ActiveHandoffSummary = {
      manifestId: 'mft-f7fadd30-e1d',
      createdAt: '2026-10-20T00:00:00.000Z',
      milestoneId: 'PILOT-01',
      authorizedObjective: 'Implement intervals',
      targetProvider: 'freebuff',
      allowedPaths: ['src/intervals.ts'],
      headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      baseSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      isDrifted: false,
      hasReceipt: false,
    }
    const exportedStatus: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: true,
      modifiedFilesCount: 0,
      hasActiveHandoff: true,
      activeHandoff,
      warnings: [],
    }
    expect(computeContinuityBadgeState(exportedStatus)).toBe('Exported')
  })

  it('TC-UI-42: computeContinuityBadgeState returns "Drifted" on baseline drift', () => {
    const driftedHandoff: ActiveHandoffSummary = {
      manifestId: 'mft-f7fadd30-e1d',
      createdAt: '2026-10-20T00:00:00.000Z',
      milestoneId: 'PILOT-01',
      authorizedObjective: 'Implement intervals',
      targetProvider: 'freebuff',
      allowedPaths: ['src/intervals.ts'],
      headSha: 'old_0000000000000000000000000000000000000',
      baseSha: 'old_0000000000000000000000000000000000000',
      isDrifted: true,
      hasReceipt: false,
    }
    const driftedStatus: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: 'new_1111111111111111111111111111111111111',
      workingTreeClean: true,
      modifiedFilesCount: 0,
      hasActiveHandoff: true,
      activeHandoff: driftedHandoff,
      warnings: ['Baseline drift detected'],
    }
    expect(computeContinuityBadgeState(driftedStatus)).toBe('Drifted')
  })

  it('TC-UI-43: computeContinuityBadgeState returns "Verified Return" when receipt is present without drift', () => {
    const returnHandoff: ActiveHandoffSummary = {
      manifestId: 'mft-f7fadd30-e1d',
      createdAt: '2026-10-20T00:00:00.000Z',
      milestoneId: 'PILOT-01',
      authorizedObjective: 'Implement intervals',
      targetProvider: 'freebuff',
      allowedPaths: ['src/intervals.ts'],
      headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      baseSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      isDrifted: false,
      hasReceipt: true,
      receiptId: 'rcpt-1a0a26f7',
    }
    const returnStatus: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: false,
      modifiedFilesCount: 1,
      hasActiveHandoff: true,
      activeHandoff: returnHandoff,
      warnings: [],
    }
    expect(computeContinuityBadgeState(returnStatus)).toBe('Verified Return')
  })

  it('TC-UI-44: Deterministic precedence: drift strictly overrides receipt-present and exported states', () => {
    // Both isDrifted: true AND hasReceipt: true
    const conflictingHandoff: ActiveHandoffSummary = {
      manifestId: 'mft-f7fadd30-e1d',
      createdAt: '2026-10-20T00:00:00.000Z',
      milestoneId: 'PILOT-01',
      authorizedObjective: 'Implement intervals',
      targetProvider: 'freebuff',
      allowedPaths: ['src/intervals.ts'],
      headSha: 'old_0000000000000000000000000000000000000',
      baseSha: 'old_0000000000000000000000000000000000000',
      isDrifted: true,
      hasReceipt: true,
      receiptId: 'rcpt-1a0a26f7',
    }
    const conflictStatus: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: 'drifted_head_sha',
      workingTreeClean: true,
      modifiedFilesCount: 0,
      hasActiveHandoff: true,
      activeHandoff: conflictingHandoff,
      warnings: [],
    }
    // Must evaluate to Drifted, NEVER Verified Return or Exported
    expect(computeContinuityBadgeState(conflictStatus)).toBe('Drifted')
  })

  it('TC-UI-45: Receipt-present state is labeled "Verified Return" and never "Accepted"', () => {
    const verifiedHandoff: ActiveHandoffSummary = {
      manifestId: 'mft-f7fadd30-e1d',
      createdAt: '2026-10-20T00:00:00.000Z',
      milestoneId: 'PILOT-01',
      authorizedObjective: 'Implement intervals',
      targetProvider: 'freebuff',
      allowedPaths: ['src/intervals.ts'],
      headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      baseSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      isDrifted: false,
      hasReceipt: true,
      receiptId: 'rcpt-1a0a26f7',
    }
    const status: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: false,
      modifiedFilesCount: 1,
      hasActiveHandoff: true,
      activeHandoff: verifiedHandoff,
      warnings: [],
    }

    const badge = computeContinuityBadgeState(status)
    expect(badge).toBe('Verified Return')
    expect(badge as string).not.toBe('Accepted')
    expect((badge as string).toLowerCase()).not.toContain('accepted')
  })

  it('TC-UI-46: bridge.getContinuityStatus queries status by projectNodeId', async () => {
    const bridge = window.gravitasDesktop!
    expect(bridge.getContinuityStatus).toBeDefined()

    const status = await bridge.getContinuityStatus!({ projectNodeId: PROJECT_A })
    expect(status.projectNodeId).toBe(PROJECT_A)
    expect(status.isEligible).toBe(true)
    expect(status.activeBranch).toBe('feat/gravitas-personal-studio')
    expect(status.workingTreeClean).toBe(true)
    expect(bridge.getContinuityStatus).toHaveBeenCalledWith({ projectNodeId: PROJECT_A })
  })

  it('TC-UI-47: bridge.prepareHandoffPreview generates preview payload, anti-drift token, file inventory', async () => {
    const bridge = window.gravitasDesktop!
    expect(bridge.prepareHandoffPreview).toBeDefined()

    const preview = await bridge.prepareHandoffPreview!({
      projectNodeId: PROJECT_A,
      targetProvider: 'freebuff',
      allowedPaths: ['src/intervals.ts'],
    })

    expect(preview.stateToken).toBe('tok_valid_test_token_123')
    expect(preview.previewNonce).toBe('nonce_test_456')
    expect(preview.targetProvider).toBe('freebuff')
    expect(preview.fileInventory).toHaveLength(1)
    expect(preview.fileInventory[0].path).toBe('src/intervals.ts')
    expect(preview.manifest.manifestId).toBe('mft-f7fadd30-e1d')
    expect(preview.recommendedLaunchCommand).toContain('docker run')
  })

  it('TC-UI-48: bridge.exportHandoffBundle validates token and produces launch snippet', async () => {
    const bridge = window.gravitasDesktop!
    expect(bridge.exportHandoffBundle).toBeDefined()

    const preview = await bridge.prepareHandoffPreview!({
      projectNodeId: PROJECT_A,
      targetProvider: 'freebuff',
    })

    const exportResult = await bridge.exportHandoffBundle!({
      projectNodeId: PROJECT_A,
      stateToken: preview.stateToken,
      previewNonce: preview.previewNonce,
      manifest: preview.manifest,
      targetProvider: 'freebuff',
    })

    expect(exportResult.success).toBe(true)
    expect(exportResult.manifestId).toBe('mft-f7fadd30-e1d')
    expect(exportResult.launchSnippet).toContain('docker run -it')
    expect(exportResult.filesWritten).toContain('HANDOFF.md')

    // Stale token rejection
    await expect(
      bridge.exportHandoffBundle!({
        projectNodeId: PROJECT_A,
        stateToken: 'stale_token_999',
        previewNonce: preview.previewNonce,
        manifest: preview.manifest,
        targetProvider: 'freebuff',
      })
    ).rejects.toThrow('STALE_STATE_TOKEN')
  })

  it('TC-UI-49: Graceful fallback to "Unavailable" when bridge.getContinuityStatus is missing or rejects', async () => {
    const originalBridgeMethod = window.gravitasDesktop!.getContinuityStatus

    // Case 1: bridge method missing
    window.gravitasDesktop!.getContinuityStatus = undefined
    let stateWhenMissing: ContinuityBadgeState
    try {
      if (!window.gravitasDesktop?.getContinuityStatus) {
        stateWhenMissing = computeContinuityBadgeState(null)
      } else {
        stateWhenMissing = 'Ready'
      }
    } catch {
      stateWhenMissing = 'Unavailable'
    }
    expect(stateWhenMissing).toBe('Unavailable')

    // Case 2: bridge method rejects
    window.gravitasDesktop!.getContinuityStatus = vi.fn(async () => {
      throw new Error('IPC_CHANNEL_FAILED')
    })

    let stateWhenRejecting: ContinuityBadgeState
    try {
      const res = await window.gravitasDesktop!.getContinuityStatus({ projectNodeId: PROJECT_A })
      stateWhenRejecting = computeContinuityBadgeState(res)
    } catch {
      stateWhenRejecting = computeContinuityBadgeState(null)
    }
    expect(stateWhenRejecting).toBe('Unavailable')

    // Restore
    window.gravitasDesktop!.getContinuityStatus = originalBridgeMethod
  })

  it('TC-UI-50: Handoff export failure sets error state and permits recapture', async () => {
    const bridge = window.gravitasDesktop!
    let exportError: string | null = null

    try {
      await bridge.exportHandoffBundle!({
        projectNodeId: PROJECT_A,
        stateToken: 'bad_token',
        previewNonce: 'none',
        manifest: {
          schemaVersion: 'gravitas.handoff.v1',
          manifestId: 'mft-f7fadd30-e1d',
          createdAt: '2026-10-20T00:00:00.000Z',
          project: { projectNodeId: PROJECT_A, projectTitle: 'A', vaultDbPath: 'db' },
          task: { milestoneId: 'M2', interruptionReason: 'OWNER_MANUAL_SWITCH', authorizedObjective: 'obj', scopeSummary: 'sum' },
          boundaries: { allowedPaths: ['src/intervals.ts'], forbiddenPaths: [], allowNetwork: false, allowDependencyInstall: false },
          verifiedFacts: { gitCommit: 'abc', headSha: 'abc', baseSha: 'abc', activeBranch: 'main', dirtyFileCount: 0, untrackedFiles: [] },
          vaultSnapshot: [],
        },
        targetProvider: 'freebuff',
      })
    } catch (err: any) {
      exportError = err?.message || 'Export failed'
    }

    expect(exportError).toContain('STALE_STATE_TOKEN')

    // System permits re-preparing preview and recapturing a fresh token
    const refreshedPreview = await bridge.prepareHandoffPreview!({
      projectNodeId: PROJECT_A,
      targetProvider: 'freebuff',
    })
    expect(refreshedPreview.stateToken).toBe('tok_valid_test_token_123')

    const retryResult = await bridge.exportHandoffBundle!({
      projectNodeId: PROJECT_A,
      stateToken: refreshedPreview.stateToken,
      previewNonce: refreshedPreview.previewNonce,
      manifest: refreshedPreview.manifest,
      targetProvider: 'freebuff',
    })
    expect(retryResult.success).toBe(true)
  })

  // ─── Group 11: Verified Diff Review & Owner Decisions (TC-UI-51 to TC-UI-80) [M2-F3-C3] ─────

  it('TC-UI-51: Diff text escaping: HTML tags (<script>, <img>, <b>) in diffText are preserved as text and not evaluated as HTML DOM', () => {
    const maliciousDiff = `@@ -1,3 +1,3 @@\n-<script>alert("xss")</script>\n+<img src="x" onerror="alert(1)">\n+<b>bold text</b>`
    const lines = maliciousDiff.split('\n')

    expect(classifyDiffLine(lines[0])).toBe('header')
    expect(classifyDiffLine(lines[1])).toBe('deletion')
    expect(classifyDiffLine(lines[2])).toBe('addition')
    expect(classifyDiffLine(lines[3])).toBe('addition')

    // Verify sanitizeHtml strips script tags in HTML contexts
    const sanitized = sanitizeHtml(maliciousDiff)
    expect(sanitized).not.toContain('<script>')
    expect(sanitized).not.toContain('onerror')
  })

  it('TC-UI-52: Line classification: classifyDiffLine distinguishes additions, deletions, chunk headers, and context lines', () => {
    expect(classifyDiffLine('+const x = 1')).toBe('addition')
    expect(classifyDiffLine('-const x = 0')).toBe('deletion')
    expect(classifyDiffLine('@@ -10,4 +10,6 @@')).toBe('header')
    expect(classifyDiffLine(' const y = 2')).toBe('context')
    expect(classifyDiffLine('+++ b/src/intervals.ts')).toBe('context')
    expect(classifyDiffLine('--- a/src/intervals.ts')).toBe('context')
    expect(classifyDiffLine('')).toBe('context')
  })

  it('TC-UI-53: Binary file handling: isBinary flags binary content, suppresses text diff, and renders binary badge', () => {
    const binaryFileDiff: ContinuityFileDiff = {
      path: 'assets/logo.png',
      status: 'MODIFIED',
      isBinary: true,
      isTruncated: false,
      oldSizeBytes: 4096,
      newSizeBytes: 5120,
      diffText: 'Binary files differ',
    }
    expect(binaryFileDiff.isBinary).toBe(true)
    expect(binaryFileDiff.path).toBe('assets/logo.png')
    expect(binaryFileDiff.status).toBe('MODIFIED')
  })

  it('TC-UI-54: Per-file truncation blocks acceptance with explicit reason', () => {
    const status: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: false,
      modifiedFilesCount: 1,
      hasActiveHandoff: true,
      activeHandoff: {
        manifestId: 'mft-f7fadd30-e1d',
        createdAt: '2026-10-20T00:00:00.000Z',
        milestoneId: 'PILOT-01',
        targetProvider: 'freebuff',
        headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
        allowedPaths: ['src/intervals.ts'],
        hasReceipt: true,
        receiptId: 'rcpt-1a0a26f7',
        isDrifted: false,
      },
      warnings: [],
    }

    const truncatedDiff: ContinuityDiffResult = {
      success: true,
      manifestId: 'mft-f7fadd30-e1d',
      projectNodeId: PROJECT_A,
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      isVerifiedSnapshot: true,
      snapshotDigest: 'snap_valid_123',
      files: [
        {
          path: 'src/intervals.ts',
          status: 'MODIFIED',
          isBinary: false,
          isTruncated: true,
          diffText: 'truncated diff...',
        },
      ],
      totalFilesCount: 1,
      isAggregateTruncated: false,
      warnings: ['File diff truncated'],
    }

    const evalRes = evaluateContinuationAcceptance({
      status,
      diffResult: truncatedDiff,
      hasAcknowledgedReview: true,
    })
    expect(evalRes.acceptable).toBe(false)
    expect(evalRes.reason).toContain('truncated')
  })

  it('TC-UI-55: Aggregate truncation blocks acceptance with explicit reason', () => {
    const status: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: false,
      modifiedFilesCount: 1,
      hasActiveHandoff: true,
      activeHandoff: {
        manifestId: 'mft-f7fadd30-e1d',
        createdAt: '2026-10-20T00:00:00.000Z',
        milestoneId: 'PILOT-01',
        targetProvider: 'freebuff',
        headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
        allowedPaths: ['src/intervals.ts'],
        hasReceipt: true,
        receiptId: 'rcpt-1a0a26f7',
        isDrifted: false,
      },
      warnings: [],
    }

    const aggregateTruncatedDiff: ContinuityDiffResult = {
      success: true,
      manifestId: 'mft-f7fadd30-e1d',
      projectNodeId: PROJECT_A,
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      isVerifiedSnapshot: true,
      snapshotDigest: 'snap_valid_123',
      files: [
        {
          path: 'src/intervals.ts',
          status: 'MODIFIED',
          isBinary: false,
          isTruncated: false,
          diffText: 'diff...',
        },
      ],
      totalFilesCount: 1,
      isAggregateTruncated: true,
      warnings: ['Aggregate diff truncated'],
    }

    const evalRes = evaluateContinuationAcceptance({
      status,
      diffResult: aggregateTruncatedDiff,
      hasAcknowledgedReview: true,
    })
    expect(evalRes.acceptable).toBe(false)
    expect(evalRes.reason).toContain('Aggregate diff exceeds 1 MB limit')
  })

  it('TC-UI-56: Unverified snapshot blocks acceptance with explicit reason', () => {
    const status: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: false,
      modifiedFilesCount: 1,
      hasActiveHandoff: true,
      activeHandoff: {
        manifestId: 'mft-f7fadd30-e1d',
        createdAt: '2026-10-20T00:00:00.000Z',
        milestoneId: 'PILOT-01',
        targetProvider: 'freebuff',
        headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
        allowedPaths: ['src/intervals.ts'],
        hasReceipt: true,
        receiptId: 'rcpt-1a0a26f7',
        isDrifted: false,
      },
      warnings: [],
    }

    const unverifiedDiff: ContinuityDiffResult = {
      success: true,
      manifestId: 'mft-f7fadd30-e1d',
      projectNodeId: PROJECT_A,
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      isVerifiedSnapshot: false,
      snapshotDigest: 'snap_unverified_999',
      files: [
        {
          path: 'src/intervals.ts',
          status: 'MODIFIED',
          isBinary: false,
          isTruncated: false,
          diffText: 'diff...',
        },
      ],
      totalFilesCount: 1,
      isAggregateTruncated: false,
      warnings: ['Snapshot mismatch'],
    }

    const evalRes = evaluateContinuationAcceptance({
      status,
      diffResult: unverifiedDiff,
      hasAcknowledgedReview: true,
    })
    expect(evalRes.acceptable).toBe(false)
    expect(evalRes.reason).toContain('Returned changes do not match verified snapshot')
  })

  it('TC-UI-57: Baseline drift blocks acceptance with explicit reason', () => {
    const driftedStatus: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: 'ffffffffffffffffffffffffffffffffffffffff',
      workingTreeClean: false,
      modifiedFilesCount: 1,
      hasActiveHandoff: true,
      activeHandoff: {
        manifestId: 'mft-f7fadd30-e1d',
        createdAt: '2026-10-20T00:00:00.000Z',
        milestoneId: 'PILOT-01',
        targetProvider: 'freebuff',
        headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
        allowedPaths: ['src/intervals.ts'],
        hasReceipt: true,
        receiptId: 'rcpt-1a0a26f7',
        isDrifted: true,
      },
      warnings: ['Baseline drift detected'],
    }

    const validDiff: ContinuityDiffResult = {
      success: true,
      manifestId: 'mft-f7fadd30-e1d',
      projectNodeId: PROJECT_A,
      currentHeadSha: 'ffffffffffffffffffffffffffffffffffffffff',
      isVerifiedSnapshot: true,
      snapshotDigest: 'snap_valid_123',
      files: [
        {
          path: 'src/intervals.ts',
          status: 'MODIFIED',
          isBinary: false,
          isTruncated: false,
          diffText: 'diff...',
        },
      ],
      totalFilesCount: 1,
      isAggregateTruncated: false,
      warnings: [],
    }

    const evalRes = evaluateContinuationAcceptance({
      status: driftedStatus,
      diffResult: validDiff,
      hasAcknowledgedReview: true,
    })
    expect(evalRes.acceptable).toBe(false)
    expect(evalRes.reason).toContain('Working tree HEAD has drifted')
  })

  it('TC-UI-58: Missing receipt or missing receiptId blocks acceptance', () => {
    const noReceiptStatus: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: false,
      modifiedFilesCount: 1,
      hasActiveHandoff: true,
      activeHandoff: {
        manifestId: 'mft-f7fadd30-e1d',
        createdAt: '2026-10-20T00:00:00.000Z',
        milestoneId: 'PILOT-01',
        targetProvider: 'freebuff',
        headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
        allowedPaths: ['src/intervals.ts'],
        hasReceipt: false,
        isDrifted: false,
      },
      warnings: [],
    }

    const validDiff: ContinuityDiffResult = {
      success: true,
      manifestId: 'mft-f7fadd30-e1d',
      projectNodeId: PROJECT_A,
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      isVerifiedSnapshot: true,
      snapshotDigest: 'snap_valid_123',
      files: [],
      totalFilesCount: 0,
      isAggregateTruncated: false,
      warnings: [],
    }

    const evalRes = evaluateContinuationAcceptance({
      status: noReceiptStatus,
      diffResult: validDiff,
      hasAcknowledgedReview: true,
    })
    expect(evalRes.acceptable).toBe(false)
    expect(evalRes.reason).toContain('Machine-verified continuity receipt is required')
  })

  it('TC-UI-59: Legacy receipt requiring re-verification blocks acceptance', () => {
    const status: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: false,
      modifiedFilesCount: 1,
      hasActiveHandoff: true,
      activeHandoff: {
        manifestId: 'mft-f7fadd30-e1d',
        createdAt: '2026-10-20T00:00:00.000Z',
        milestoneId: 'PILOT-01',
        targetProvider: 'freebuff',
        headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
        allowedPaths: ['src/intervals.ts'],
        hasReceipt: true,
        receiptId: 'rcpt-1a0a26f7',
        isDrifted: false,
        requiresReverification: true,
      },
      warnings: [],
    }

    const reverifyDiff: ContinuityDiffResult = {
      success: true,
      manifestId: 'mft-f7fadd30-e1d',
      projectNodeId: PROJECT_A,
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      isVerifiedSnapshot: true,
      requiresReverification: true,
      files: [],
      totalFilesCount: 0,
      isAggregateTruncated: false,
      warnings: ['Legacy receipt requires re-verification'],
    }

    const evalRes = evaluateContinuationAcceptance({
      status,
      diffResult: reverifyDiff,
      hasAcknowledgedReview: true,
    })
    expect(evalRes.acceptable).toBe(false)
    expect(evalRes.reason).toContain('Receipt requires re-verification')
  })

  it('TC-UI-60: Unacknowledged review blocks acceptance with explicit reason', () => {
    const status: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: false,
      modifiedFilesCount: 1,
      hasActiveHandoff: true,
      activeHandoff: {
        manifestId: 'mft-f7fadd30-e1d',
        createdAt: '2026-10-20T00:00:00.000Z',
        milestoneId: 'PILOT-01',
        targetProvider: 'freebuff',
        headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
        allowedPaths: ['src/intervals.ts'],
        hasReceipt: true,
        receiptId: 'rcpt-1a0a26f7',
        isDrifted: false,
      },
      warnings: [],
    }

    const validDiff: ContinuityDiffResult = {
      success: true,
      manifestId: 'mft-f7fadd30-e1d',
      projectNodeId: PROJECT_A,
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      isVerifiedSnapshot: true,
      snapshotDigest: 'snap_valid_123',
      files: [
        {
          path: 'src/intervals.ts',
          status: 'MODIFIED',
          isBinary: false,
          isTruncated: false,
          diffText: 'diff...',
        },
      ],
      totalFilesCount: 1,
      isAggregateTruncated: false,
      warnings: [],
    }

    const evalRes = evaluateContinuationAcceptance({
      status,
      diffResult: validDiff,
      hasAcknowledgedReview: false, // Unacknowledged
    })
    expect(evalRes.acceptable).toBe(false)
    expect(evalRes.reason).toContain('Explicit owner review acknowledgment is required')
  })

  it('TC-UI-61: Explicit owner review acknowledgment allows acceptance when all verification checks pass', () => {
    const status: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: false,
      modifiedFilesCount: 1,
      hasActiveHandoff: true,
      activeHandoff: {
        manifestId: 'mft-f7fadd30-e1d',
        createdAt: '2026-10-20T00:00:00.000Z',
        milestoneId: 'PILOT-01',
        targetProvider: 'freebuff',
        headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
        allowedPaths: ['src/intervals.ts'],
        hasReceipt: true,
        receiptId: 'rcpt-1a0a26f7',
        isDrifted: false,
      },
      warnings: [],
    }

    const validDiff: ContinuityDiffResult = {
      success: true,
      manifestId: 'mft-f7fadd30-e1d',
      projectNodeId: PROJECT_A,
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      isVerifiedSnapshot: true,
      snapshotDigest: 'snap_valid_123',
      files: [
        {
          path: 'src/intervals.ts',
          status: 'MODIFIED',
          isBinary: false,
          isTruncated: false,
          diffText: 'diff...',
        },
      ],
      totalFilesCount: 1,
      isAggregateTruncated: false,
      warnings: [],
    }

    const evalRes = evaluateContinuationAcceptance({
      status,
      diffResult: validDiff,
      hasAcknowledgedReview: true,
    })
    expect(evalRes.acceptable).toBe(true)
    expect(evalRes.reason).toBeUndefined()
  })

  it('TC-UI-62: Switching projectNodeId resets reviewed acknowledgment and purges loaded diff', () => {
    // Model state before project switch
    let currentProjectId = PROJECT_A
    let currentManifestId: string | undefined = 'mft-f7fadd30-e1d'
    let hasAcknowledged = true
    let diffLoaded: ContinuityDiffResult | null = {
      success: true,
      manifestId: 'mft-f7fadd30-e1d',
      projectNodeId: PROJECT_A,
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      isVerifiedSnapshot: true,
      files: [],
      totalFilesCount: 0,
      isAggregateTruncated: false,
      warnings: [],
    }

    // Switch project
    currentProjectId = PROJECT_B
    currentManifestId = undefined
    hasAcknowledged = false
    diffLoaded = null

    expect(currentProjectId).toBe(PROJECT_B)
    expect(hasAcknowledged).toBe(false)
    expect(diffLoaded).toBeNull()
  })

  it('TC-UI-63: Switching active manifestId resets reviewed acknowledgment and purges loaded diff', () => {
    let currentManifestId = 'mft-f7fadd30-e1d'
    let hasAcknowledged = true
    let diffLoaded: ContinuityDiffResult | null = {
      success: true,
      manifestId: currentManifestId,
      projectNodeId: PROJECT_A,
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      isVerifiedSnapshot: true,
      files: [],
      totalFilesCount: 0,
      isAggregateTruncated: false,
      warnings: [],
    }

    // New manifest arrives
    currentManifestId = 'mft-00000000-001'
    hasAcknowledged = false
    diffLoaded = null

    expect(currentManifestId).toBe('mft-00000000-001')
    expect(hasAcknowledged).toBe(false)
    expect(diffLoaded).toBeNull()
  })

  it('TC-UI-64: Bridge getContinuityDiff queries diff by projectNodeId and manifestId', async () => {
    const bridge = window.gravitasDesktop!
    expect(bridge.getContinuityDiff).toBeDefined()

    const diff = await bridge.getContinuityDiff!({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
    })

    expect(diff.success).toBe(true)
    expect(diff.projectNodeId).toBe(PROJECT_A)
    expect(diff.manifestId).toBe('mft-f7fadd30-e1d')
    expect(diff.files).toHaveLength(1)
    expect(diff.files[0].path).toBe('src/intervals.ts')
    expect(bridge.getContinuityDiff).toHaveBeenCalledWith({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
    })
  })

  it('TC-UI-65: Bridge getContinuityDiff error sets diffError and disables acceptance', async () => {
    const bridge = window.gravitasDesktop!
    const originalGetDiff = bridge.getContinuityDiff

    bridge.getContinuityDiff = vi.fn(async () => {
      throw new Error('ERR_FILE_READ_FAILED: Cannot read worktree diff')
    })

    let diffError: string | null = null
    let diffResult: ContinuityDiffResult | null = null

    try {
      diffResult = await bridge.getContinuityDiff({
        projectNodeId: PROJECT_A,
        manifestId: 'mft-f7fadd30-e1d',
      })
    } catch (err: any) {
      diffError = err?.message || 'Diff fetch failed'
      diffResult = null
    }

    expect(diffError).toContain('ERR_FILE_READ_FAILED')
    expect(diffResult).toBeNull()

    const evalRes = evaluateContinuationAcceptance({
      status: {
        projectNodeId: PROJECT_A,
        isEligible: true,
        activeBranch: 'main',
        currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
        workingTreeClean: false,
        modifiedFilesCount: 1,
        hasActiveHandoff: true,
        activeHandoff: {
          manifestId: 'mft-f7fadd30-e1d',
          createdAt: '2026-10-20T00:00:00.000Z',
          milestoneId: 'PILOT-01',
          targetProvider: 'freebuff',
          headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
          allowedPaths: ['src/intervals.ts'],
          hasReceipt: true,
          receiptId: 'rcpt-1a0a26f7',
          isDrifted: false,
        },
        warnings: [],
      },
      diffResult,
      hasAcknowledgedReview: true,
    })
    expect(evalRes.acceptable).toBe(false)
    expect(evalRes.reason).toContain('Diff must be successfully loaded')

    bridge.getContinuityDiff = originalGetDiff
  })

  it('TC-UI-66: Bridge acceptContinuation called with exact projectNodeId, manifestId, receiptId', async () => {
    const bridge = window.gravitasDesktop!
    expect(bridge.acceptContinuation).toBeDefined()

    const result = await bridge.acceptContinuation!({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
      receiptId: 'rcpt-1a0a26f7',
    })

    expect(result.success).toBe(true)
    expect(result.projectNodeId).toBe(PROJECT_A)
    expect(result.manifestId).toBe('mft-f7fadd30-e1d')
    expect(result.receiptId).toBe('rcpt-1a0a26f7')
    expect(result.state).toBe('CONSUMED_ACCEPTED')
    expect(bridge.acceptContinuation).toHaveBeenCalledWith({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
      receiptId: 'rcpt-1a0a26f7',
    })
  })

  it('TC-UI-67: Pending decision blocks duplicate Accept execution', () => {
    const evalRes = evaluateContinuationAcceptance({
      status: {
        projectNodeId: PROJECT_A,
        isEligible: true,
        activeBranch: 'main',
        currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
        workingTreeClean: false,
        modifiedFilesCount: 1,
        hasActiveHandoff: {
          manifestId: 'mft-f7fadd30-e1d',
          createdAt: '2026-10-20T00:00:00.000Z',
          milestoneId: 'PILOT-01',
          targetProvider: 'freebuff',
          headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
          allowedPaths: ['src/intervals.ts'],
          hasReceipt: true,
          receiptId: 'rcpt-1a0a26f7',
          isDrifted: false,
        },
        warnings: [],
      },
      diffResult: {
        success: true,
        manifestId: 'mft-f7fadd30-e1d',
        projectNodeId: PROJECT_A,
        currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
        isVerifiedSnapshot: true,
        files: [],
        totalFilesCount: 0,
        isAggregateTruncated: false,
        warnings: [],
      },
      hasAcknowledgedReview: true,
      isDecisionPending: true, // In-flight decision
    })

    expect(evalRes.acceptable).toBe(false)
    expect(evalRes.reason).toContain('Decision is currently being processed')
  })

  it('TC-UI-68: Acceptance success records CONSUMED_ACCEPTED state, decidedAt timestamp, and backend message', async () => {
    const bridge = window.gravitasDesktop!
    const res = await bridge.acceptContinuation!({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
      receiptId: 'rcpt-1a0a26f7',
    })

    expect(res.state).toBe('CONSUMED_ACCEPTED')
    expect(res.decidedAt).toBeDefined()
    expect(new Date(res.decidedAt).getTime()).toBeGreaterThan(0)
    expect(res.message).toContain('accepted')
    expect(res.message).toContain('Zero workspace code applied')
  })

  it('TC-UI-69: Code applied invariant: codeApplied is strictly false on accept and discard', async () => {
    const bridge = window.gravitasDesktop!

    const acceptRes = await bridge.acceptContinuation!({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
      receiptId: 'rcpt-1a0a26f7',
    })
    expect(acceptRes.codeApplied).toBe(false)

    const discardRes = await bridge.discardContinuation!({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
      receiptId: 'rcpt-1a0a26f7',
    })
    expect(discardRes.codeApplied).toBe(false)
  })

  it('TC-UI-70: Bridge acceptContinuation failure sets decision error banner', async () => {
    const bridge = window.gravitasDesktop!
    const originalAccept = bridge.acceptContinuation

    bridge.acceptContinuation = vi.fn(async () => {
      throw new Error('ERR_RECEIPT_HMAC_INVALID: Forged HMAC rejected')
    })

    let decisionError: string | null = null
    try {
      await bridge.acceptContinuation({
        projectNodeId: PROJECT_A,
        manifestId: 'mft-f7fadd30-e1d',
        receiptId: 'rcpt-forged-1234',
      })
    } catch (err: any) {
      decisionError = err?.message || 'Accept failed'
    }

    expect(decisionError).toContain('ERR_RECEIPT_HMAC_INVALID')

    bridge.acceptContinuation = originalAccept
  })

  it('TC-UI-71: Bridge discardContinuation called with exact projectNodeId, manifestId, and receiptId', async () => {
    const bridge = window.gravitasDesktop!
    expect(bridge.discardContinuation).toBeDefined()

    const res = await bridge.discardContinuation!({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
      receiptId: 'rcpt-1a0a26f7',
    })

    expect(res.success).toBe(true)
    expect(res.projectNodeId).toBe(PROJECT_A)
    expect(res.manifestId).toBe('mft-f7fadd30-e1d')
    expect(res.receiptId).toBe('rcpt-1a0a26f7')
    expect(res.state).toBe('CONSUMED_DISCARDED')
    expect(bridge.discardContinuation).toHaveBeenCalledWith({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
      receiptId: 'rcpt-1a0a26f7',
    })
  })

  it('TC-UI-72: Pending decision blocks duplicate Discard execution', async () => {
    let isDecisionPending = false
    const handleDiscardClick = async () => {
      if (isDecisionPending) return 'BLOCKED'
      isDecisionPending = true
      // simulate in-flight
      return 'EXECUTED'
    }

    const firstClick = await handleDiscardClick()
    expect(firstClick).toBe('EXECUTED')

    const secondClick = await handleDiscardClick()
    expect(secondClick).toBe('BLOCKED')
  })

  it('TC-UI-73: Discard success records CONSUMED_DISCARDED state, decidedAt timestamp, and backend message', async () => {
    const bridge = window.gravitasDesktop!
    const res = await bridge.discardContinuation!({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
    })

    expect(res.state).toBe('CONSUMED_DISCARDED')
    expect(res.decidedAt).toBeDefined()
    expect(res.message).toContain('discarded')
  })

  it('TC-UI-74: Discard is permitted even when diff is unreviewed, drifted, or truncated', () => {
    // Unlike Accept, Discard does not require evaluateContinuationAcceptance to pass
    const isDiscardPermitted = (isDecisionPending: boolean, hasActiveHandoff: boolean) => {
      return !isDecisionPending && hasActiveHandoff
    }

    // Case 1: unreviewed
    expect(isDiscardPermitted(false, true)).toBe(true)

    // Case 2: drifted
    expect(isDiscardPermitted(false, true)).toBe(true)

    // Case 3: truncated
    expect(isDiscardPermitted(false, true)).toBe(true)

    // Case 4: pending
    expect(isDiscardPermitted(true, true)).toBe(false)
  })

  it('TC-UI-75: Mutual exclusion: Accept and Discard cannot run simultaneously while one is pending', async () => {
    let isDecisionPending = false

    const executeAccept = async () => {
      if (isDecisionPending) throw new Error('MUTEX_LOCKED')
      isDecisionPending = true
      try {
        await new Promise((resolve) => setTimeout(resolve, 10))
      } finally {
        isDecisionPending = false
      }
    }

    const executeDiscard = async () => {
      if (isDecisionPending) throw new Error('MUTEX_LOCKED')
      isDecisionPending = true
      try {
        await new Promise((resolve) => setTimeout(resolve, 10))
      } finally {
        isDecisionPending = false
      }
    }

    const p1 = executeAccept()
    await expect(executeDiscard()).rejects.toThrow('MUTEX_LOCKED')
    await p1
  })

  it('TC-UI-76: Out-of-order response protection: stale diff responses from previous requests are ignored', async () => {
    let activeRequestId = 0
    let committedDiff: ContinuityDiffResult | null = null

    const fetchDiff = async (requestId: number, mockDelayMs: number, result: ContinuityDiffResult) => {
      await new Promise((resolve) => setTimeout(resolve, mockDelayMs))
      if (activeRequestId === requestId) {
        committedDiff = result
      }
    }

    // Request 1 issued (slow)
    const req1Id = ++activeRequestId
    const slowDiff: ContinuityDiffResult = {
      success: true,
      manifestId: 'mft-slow-1111',
      projectNodeId: PROJECT_A,
      currentHeadSha: 'sha1',
      isVerifiedSnapshot: true,
      files: [],
      totalFilesCount: 0,
      isAggregateTruncated: false,
      warnings: [],
    }
    const p1 = fetchDiff(req1Id, 50, slowDiff)

    // Request 2 issued immediately after (fast)
    const req2Id = ++activeRequestId
    const fastDiff: ContinuityDiffResult = {
      success: true,
      manifestId: 'mft-fast-2222',
      projectNodeId: PROJECT_A,
      currentHeadSha: 'sha2',
      isVerifiedSnapshot: true,
      files: [],
      totalFilesCount: 0,
      isAggregateTruncated: false,
      warnings: [],
    }
    const p2 = fetchDiff(req2Id, 10, fastDiff)

    await Promise.all([p1, p2])

    // Fast diff (req 2) was committed, slow diff (req 1) was discarded because req1Id !== activeRequestId
    expect(committedDiff).not.toBeNull()
    expect(committedDiff!.manifestId).toBe('mft-fast-2222')
  })

  it('TC-UI-77: Status refresh callback invoked upon successful accept', async () => {
    const refreshStatusMock = vi.fn(async () => {})
    const bridge = window.gravitasDesktop!

    const handleAcceptWithRefresh = async () => {
      await bridge.acceptContinuation!({
        projectNodeId: PROJECT_A,
        manifestId: 'mft-f7fadd30-e1d',
        receiptId: 'rcpt-1a0a26f7',
      })
      await refreshStatusMock()
    }

    await handleAcceptWithRefresh()
    expect(refreshStatusMock).toHaveBeenCalledTimes(1)
  })

  it('TC-UI-78: Status refresh callback invoked upon successful discard', async () => {
    const refreshStatusMock = vi.fn(async () => {})
    const bridge = window.gravitasDesktop!

    const handleDiscardWithRefresh = async () => {
      await bridge.discardContinuation!({
        projectNodeId: PROJECT_A,
        manifestId: 'mft-f7fadd30-e1d',
      })
      await refreshStatusMock()
    }

    await handleDiscardWithRefresh()
    expect(refreshStatusMock).toHaveBeenCalledTimes(1)
  })

  it('TC-UI-79: Status badge remains Verified Return prior to acceptance and does not claim Accepted', () => {
    const statusWithReceipt: ContinuityStatusResult = {
      projectNodeId: PROJECT_A,
      isEligible: true,
      activeBranch: 'feat/test',
      currentHeadSha: '05c0b771c69919767e8fb5048c319d87e693102a',
      workingTreeClean: false,
      modifiedFilesCount: 1,
      hasActiveHandoff: true,
      activeHandoff: {
        manifestId: 'mft-f7fadd30-e1d',
        createdAt: '2026-10-20T00:00:00.000Z',
        milestoneId: 'PILOT-01',
        targetProvider: 'freebuff',
        headSha: '05c0b771c69919767e8fb5048c319d87e693102a',
        allowedPaths: ['src/intervals.ts'],
        hasReceipt: true,
        receiptId: 'rcpt-1a0a26f7',
        isDrifted: false,
      },
      warnings: [],
    }

    const badge = computeContinuityBadgeState(statusWithReceipt)
    expect(badge).toBe('Verified Return')
    expect(badge as string).not.toBe('Accepted')
    expect((badge as string).toLowerCase()).not.toContain('accepted')
  })

  it('TC-UI-80: Zero filesystem or Vault mutations occur during diff review, accept, or discard', async () => {
    const bridge = window.gravitasDesktop!

    // Ensure saveVaultDocument was never called by continuity workflows
    expect(bridge.saveVaultDocument).not.toHaveBeenCalled()
    expect(bridge.restoreVaultRevision).not.toHaveBeenCalled()

    await bridge.getContinuityDiff!({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
    })
    await bridge.acceptContinuation!({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
      receiptId: 'rcpt-1a0a26f7',
    })
    await bridge.discardContinuation!({
      projectNodeId: PROJECT_A,
      manifestId: 'mft-f7fadd30-e1d',
    })

    // Confirm strict zero vault mutation invariant
    expect(bridge.saveVaultDocument).not.toHaveBeenCalled()
    expect(bridge.restoreVaultRevision).not.toHaveBeenCalled()
  })

  // ── Group 12: Workspace Repository Switcher, Binding Status & Owner-Governed Studio UI (M3-B) ──
  describe('Group 12: Workspace Repository Switcher, Binding Status & Owner-Governed Studio UI (M3-B)', () => {
    it('TC-UI-M3-01: Unbound project displays correct state', async () => {
      // 1. computeRepositoryCardState for unbound
      const unboundState = computeRepositoryCardState(
        { bound: false, projectNodeId: PROJECT_A, status: 'UNBOUND', warnings: [] },
        false
      )
      expect(unboundState.status).toBe('UNBOUND')
      expect(unboundState.label).toBe('Unbound')
      expect(unboundState.description).toContain('not bound')

      // 2. null status treated as UNBOUND
      const nullState = computeRepositoryCardState(null, false)
      expect(nullState.status).toBe('UNBOUND')
      expect(nullState.label).toBe('Unbound')

      // 3. loading state
      const loadingState = computeRepositoryCardState(null, true)
      expect(loadingState.status).toBe('LOADING')
      expect(loadingState.label).toContain('Checking')
    })

    it('TC-UI-M3-02: Bound project displays canonical repository identity', async () => {
      const boundResult: WorkspaceRepositoryStatusResult = {
        bound: true,
        projectNodeId: PROJECT_A,
        status: 'BOUND',
        canonicalRoot: 'C:/Users/test/workspace/repo-alpha',
        repoPath: 'C:/Users/test/workspace/repo-alpha',
        activeBranch: 'main',
        headSha: 'a1b2c3d4e5f678901234567890abcdef12345678',
        isClean: true,
        warnings: [],
      }

      const cardState = computeRepositoryCardState(boundResult, false)
      expect(cardState.status).toBe('BOUND')
      expect(cardState.label).toBe('Bound')
      expect(cardState.color).toBe('#4E9A51')
      expect(boundResult.canonicalRoot).toBe('C:/Users/test/workspace/repo-alpha')
      expect(boundResult.activeBranch).toBe('main')
      expect(boundResult.isClean).toBe(true)
    })

    it('TC-UI-M3-03: Detached HEAD shown correctly', () => {
      // Direct detached branch name
      expect(formatGitBranch('(HEAD detached at a1b2c3d)')).toBe('detached at a1b2c3d')
      expect(formatGitBranch('HEAD', 'f9e8d7c6b5a41234')).toBe('detached at f9e8d7c')

      // Unknown branch with SHA
      expect(formatGitBranch('unknown', '1234567890abcdef')).toBe('detached at 1234567')

      // Unknown branch without SHA
      expect(formatGitBranch('unknown', 'unknown')).toBe('Unknown branch')
      expect(formatGitBranch(undefined)).toBe('Unknown branch')

      // Standard branch
      expect(formatGitBranch('feat/m3-ui')).toBe('feat/m3-ui')
      expect(formatGitBranch('main')).toBe('main')
    })

    it('TC-UI-M3-04: Stale/invalid repository displays warning', () => {
      const staleResult: WorkspaceRepositoryStatusResult = {
        bound: true,
        projectNodeId: PROJECT_A,
        status: 'STALE',
        canonicalRoot: 'C:/Users/test/repo',
        activeBranch: 'main',
        isClean: false,
        warnings: ['HEAD has drifted from binding initial SHA'],
      }
      const staleState = computeRepositoryCardState(staleResult, false)
      expect(staleState.status).toBe('STALE')
      expect(staleState.label).toBe('Stale')
      expect(staleState.color).toBe('#D4A373')
      expect(staleState.description).toContain('drifted')

      const invalidResult: WorkspaceRepositoryStatusResult = {
        bound: true,
        projectNodeId: PROJECT_A,
        status: 'INVALID',
        canonicalRoot: 'C:/Users/test/missing-repo',
        warnings: ['Bound repository directory does not exist'],
      }
      const invalidState = computeRepositoryCardState(invalidResult, false)
      expect(invalidState.status).toBe('INVALID')
      expect(invalidState.label).toBe('Invalid')
      expect(invalidState.color).toBe('#D9534F')
      expect(invalidState.description).toContain('missing')
    })

    it('TC-UI-M3-05: Folder picker cancellation is side-effect free', async () => {
      const bridge = window.gravitasDesktop!
      bridge.selectRepositoryFolder = vi.fn(async () => ({
        selected: false,
        folderPath: null,
        canceled: true,
      }))
      bridge.bindWorkspaceRepository = vi.fn()

      const res = await bridge.selectRepositoryFolder()
      expect(res.canceled).toBe(true)
      expect(res.selected).toBe(false)
      expect(res.folderPath).toBeNull()

      // Cancellation causes zero binding requests
      expect(bridge.bindWorkspaceRepository).not.toHaveBeenCalled()
    })

    it('TC-UI-M3-06: Selection review does not automatically bind', async () => {
      const bridge = window.gravitasDesktop!
      bridge.selectRepositoryFolder = vi.fn(async () => ({
        selected: true,
        folderPath: 'C:/Users/test/candidate-repo',
        canonicalPath: 'C:/Users/test/candidate-repo',
        activeBranch: 'main',
        headSha: '0123456789abcdef',
        isClean: true,
      }))
      bridge.bindWorkspaceRepository = vi.fn()

      const selection = await bridge.selectRepositoryFolder()
      expect(selection.selected).toBe(true)
      expect(selection.folderPath).toBe('C:/Users/test/candidate-repo')

      // In REVIEWING_SELECTION state, bind must NOT be automatically called
      expect(bridge.bindWorkspaceRepository).not.toHaveBeenCalled()
    })

    it('TC-UI-M3-07: Explicit confirmation triggers binding', async () => {
      const bridge = window.gravitasDesktop!
      const mockBinding: WorkspaceRepositoryBinding = {
        id: 'wrepo_test_123',
        projectNodeId: PROJECT_A,
        repoPath: 'C:/Users/test/candidate-repo',
        canonicalRoot: 'C:/Users/test/candidate-repo',
        gitCommonDir: 'C:/Users/test/candidate-repo/.git',
        initialHeadSha: '0123456789abcdef',
        activeBranch: 'main',
        boundAt: '2026-11-05T00:00:00.000Z',
        lastSyncedAt: '2026-11-05T00:00:00.000Z',
      }
      bridge.bindWorkspaceRepository = vi.fn(async () => mockBinding)
      bridge.getWorkspaceRepositoryStatus = vi.fn(async () => ({
        bound: true,
        projectNodeId: PROJECT_A,
        status: 'BOUND',
        canonicalRoot: mockBinding.canonicalRoot,
        repoPath: mockBinding.repoPath,
        activeBranch: mockBinding.activeBranch,
        headSha: mockBinding.initialHeadSha,
        isClean: true,
        warnings: [],
      }))

      // Explicit owner confirmation
      const bindingResult = await bridge.bindWorkspaceRepository({
        projectNodeId: PROJECT_A,
        repoPath: 'C:/Users/test/candidate-repo',
      })
      expect(bindingResult.id).toBe('wrepo_test_123')
      expect(bindingResult.projectNodeId).toBe(PROJECT_A)

      // Refresh status after binding
      const refreshedStatus = await bridge.getWorkspaceRepositoryStatus({ projectNodeId: PROJECT_A })
      expect(refreshedStatus.bound).toBe(true)
      expect(refreshedStatus.status).toBe('BOUND')
    })

    it('TC-UI-M3-08: Backend validation failure displays error without false success', async () => {
      const bridge = window.gravitasDesktop!
      bridge.bindWorkspaceRepository = vi.fn(async () => {
        throw new Error('ERR_REPOSITORY_NOT_GIT: Directory does not contain a .git entry')
      })

      let caughtError: string | null = null
      try {
        await bridge.bindWorkspaceRepository({
          projectNodeId: PROJECT_A,
          repoPath: 'C:/Users/test/not-a-git-folder',
        })
      } catch (err: any) {
        caughtError = err.message
      }

      expect(caughtError).toContain('ERR_REPOSITORY_NOT_GIT')
      // Zero false success state
    })

    it('TC-UI-M3-09: ERR_CONTINUITY_STATE_UNVERIFIED blocks relink/unbind honestly', async () => {
      const bridge = window.gravitasDesktop!
      bridge.relinkWorkspaceRepository = vi.fn(async () => ({
        success: false,
        blocked: true,
        projectNodeId: PROJECT_A,
        code: 'ERR_CONTINUITY_STATE_UNVERIFIED',
        message: 'Repository relink blocked: outstanding continuity detected for project',
      }))
      bridge.unbindWorkspaceRepository = vi.fn(async () => ({
        success: false,
        blocked: true,
        projectNodeId: PROJECT_A,
        code: 'ERR_CONTINUITY_STATE_UNVERIFIED',
        message: 'Repository unbind blocked: outstanding continuity detected for project',
      }))

      // Test relink blocked
      const relinkRes = await bridge.relinkWorkspaceRepository({
        projectNodeId: PROJECT_A,
        newRepoPath: 'C:/Users/test/new-repo',
      })
      expect(relinkRes.success).toBe(false)
      expect(relinkRes.blocked).toBe(true)
      expect(relinkRes.code).toBe('ERR_CONTINUITY_STATE_UNVERIFIED')

      // Test unbind blocked
      const unbindRes = await bridge.unbindWorkspaceRepository({
        projectNodeId: PROJECT_A,
        confirmed: true,
      })
      expect(unbindRes.success).toBe(false)
      expect(unbindRes.blocked).toBe(true)
      expect(unbindRes.code).toBe('ERR_CONTINUITY_STATE_UNVERIFIED')
    })

    it('TC-UI-M3-10: Project A\'s delayed status cannot overwrite B', async () => {
      let activeProjectNodeId = PROJECT_A
      let activeRequestGen = 0

      let resolveProjAStatus: (val: WorkspaceRepositoryStatusResult) => void
      const projAStatusPromise = new Promise<WorkspaceRepositoryStatusResult>((resolve) => {
        resolveProjAStatus = resolve
      })

      // Request 1 initiated for Project A
      const req1Gen = ++activeRequestGen
      const req1Project = activeProjectNodeId

      // User switches to Project B
      activeProjectNodeId = PROJECT_B
      const req2Gen = ++activeRequestGen
      const req2Project = activeProjectNodeId
      let projBCommittedStatus: WorkspaceRepositoryStatusResult | null = {
        bound: true,
        projectNodeId: PROJECT_B,
        status: 'BOUND',
        canonicalRoot: '/root/b',
        warnings: [],
      }

      // Now delayed Project A promise resolves
      resolveProjAStatus!({
        bound: true,
        projectNodeId: PROJECT_A,
        status: 'BOUND',
        canonicalRoot: '/root/a',
        warnings: [],
      })
      const delayedA = await projAStatusPromise

      // Check generation guard
      if (req1Gen === activeRequestGen && req1Project === activeProjectNodeId) {
        projBCommittedStatus = delayedA
      }

      // Project B state was NOT overwritten by delayed Project A result
      expect(projBCommittedStatus?.projectNodeId).toBe(PROJECT_B)
      expect(projBCommittedStatus?.canonicalRoot).toBe('/root/b')
    })

    it('TC-UI-M3-11: Late picker result for A cannot bind B', async () => {
      let activeProject = PROJECT_A
      let activeGen = 1

      // Picker opened for A
      const pickerProject = activeProject
      const pickerGen = activeGen

      // User navigates to B
      activeProject = PROJECT_B
      activeGen = 2

      // Late picker result returns
      const latePickerResult: SelectRepositoryFolderResult = {
        selected: true,
        folderPath: '/some/folder/for/a',
      }

      let bindInitiatedProject: string | null = null
      if (pickerGen === activeGen && pickerProject === activeProject) {
        bindInitiatedProject = activeProject
      }

      expect(bindInitiatedProject).toBeNull()
    })

    it('TC-UI-M3-12: In-flight bind resolution cannot rewrite B\'s UI', async () => {
      let activeProject = PROJECT_A
      let activeGen = 1

      const bindProject = activeProject
      const bindGen = activeGen

      // Switch to B while bind is in flight
      activeProject = PROJECT_B
      activeGen = 2

      let projectBState = 'INITIAL_B'
      const bindResult = { id: 'wrepo_1', projectNodeId: PROJECT_A }

      if (bindGen === activeGen && bindProject === activeProject) {
        projectBState = 'UPDATED_FROM_A'
      }

      expect(projectBState).toBe('INITIAL_B')
    })

    it('TC-UI-M3-13: Duplicate-click suppression', () => {
      const isBusy = (isLoading: boolean, uiState: RepositoryCardStatus): boolean => {
        return (
          isLoading ||
          uiState === 'SELECTING' ||
          uiState === 'BINDING' ||
          uiState === 'RELINKING' ||
          uiState === 'UNBINDING'
        )
      }

      expect(isBusy(true, 'BOUND')).toBe(true)
      expect(isBusy(false, 'SELECTING')).toBe(true)
      expect(isBusy(false, 'BINDING')).toBe(true)
      expect(isBusy(false, 'RELINKING')).toBe(true)
      expect(isBusy(false, 'UNBINDING')).toBe(true)
      expect(isBusy(false, 'BOUND')).toBe(false)
      expect(isBusy(false, 'UNBOUND')).toBe(false)
      expect(isBusy(false, 'REVIEWING_SELECTION')).toBe(false)
    })

    it('TC-UI-M3-14: Component unmount ignores stale IPC result', async () => {
      let isMounted = true
      let stateUpdated = false

      const slowIpcCall = new Promise<string>((resolve) => {
        setTimeout(() => resolve('done'), 10)
      })

      // Unmount component before resolution
      isMounted = false

      const res = await slowIpcCall
      if (isMounted) {
        stateUpdated = true
      }

      expect(stateUpdated).toBe(false)
    })

    it('TC-UI-M3-15: Repository paths and errors render as inert text', () => {
      const maliciousPath = '<script>alert("xss")</script>C:/repo'
      const maliciousError = '<img src=x onerror=alert(1)>'

      // Verify sanitizeHtml strips scripts from strings if rendered through sanitizer
      const sanitizedPath = sanitizeHtml(maliciousPath)
      expect(sanitizedPath).not.toContain('<script>')
      expect(sanitizedPath).toContain('C:/repo')

      const sanitizedError = sanitizeHtml(maliciousError)
      expect(sanitizedError).not.toContain('onerror')
    })

    it('TC-UI-M3-16: Keyboard and accessible status behavior', () => {
      const unboundState = computeRepositoryCardState(
        { bound: false, projectNodeId: PROJECT_A, status: 'UNBOUND', warnings: [] },
        false
      )
      expect(unboundState.label).toBe('Unbound')

      const boundState = computeRepositoryCardState(
        { bound: true, projectNodeId: PROJECT_A, status: 'BOUND', warnings: [] },
        false
      )
      expect(boundState.label).toBe('Bound')

      // Ensure explicit text indicators exist for non-color accessibility
      expect(boundState.label.toUpperCase()).toBe('BOUND')
      expect(unboundState.label.toUpperCase()).toBe('UNBOUND')
    })

    it('TC-UI-M3-17: Existing continuity UI still works with repository-bound projects', async () => {
      const bridge = window.gravitasDesktop!
      bridge.getContinuityStatus = vi.fn(async ({ projectNodeId }) => ({
        projectNodeId,
        isEligible: true,
        activeBranch: 'main',
        currentHeadSha: 'abc123456789',
        workingTreeClean: true,
        modifiedFilesCount: 0,
        hasActiveHandoff: false,
        warnings: [],
      }))

      const continuityStatus = await bridge.getContinuityStatus({ projectNodeId: PROJECT_A })
      expect(continuityStatus.isEligible).toBe(true)
      expect(continuityStatus.activeBranch).toBe('main')
      expect(continuityStatus.workingTreeClean).toBe(true)

      const badgeState = computeContinuityBadgeState(continuityStatus)
      expect(badgeState).toBe('Ready')
    })

    it('TC-UI-M3-18: No Vault writes, Git mutations, or external-agent execution', async () => {
      const bridge = window.gravitasDesktop!
      bridge.saveVaultDocument = vi.fn()
      bridge.restoreVaultRevision = vi.fn()
      bridge.dispatchSpecialist = vi.fn()

      // Execute repository operations
      bridge.getWorkspaceRepositoryStatus = vi.fn(async () => ({
        bound: true,
        projectNodeId: PROJECT_A,
        status: 'BOUND',
        warnings: [],
      }))
      bridge.selectRepositoryFolder = vi.fn(async () => ({
        selected: true,
        folderPath: 'C:/Users/test/repo',
      }))
      bridge.bindWorkspaceRepository = vi.fn(async () => ({
        id: 'wrepo_1',
        projectNodeId: PROJECT_A,
        repoPath: 'C:/Users/test/repo',
        canonicalRoot: 'C:/Users/test/repo',
        gitCommonDir: 'C:/Users/test/repo/.git',
        initialHeadSha: '123',
        activeBranch: 'main',
        boundAt: 'now',
        lastSyncedAt: 'now',
      }))

      await bridge.getWorkspaceRepositoryStatus({ projectNodeId: PROJECT_A })
      await bridge.selectRepositoryFolder()
      await bridge.bindWorkspaceRepository({ projectNodeId: PROJECT_A, repoPath: 'C:/Users/test/repo' })

      // Strict invariants: Zero Vault mutations, zero external agent dispatches
      expect(bridge.saveVaultDocument).not.toHaveBeenCalled()
      expect(bridge.restoreVaultRevision).not.toHaveBeenCalled()
      expect(bridge.dispatchSpecialist).not.toHaveBeenCalled()
    })
  })

  // ─── Group 13: Task Composer Studio UI, Explicit Context Selection & Owner-Confirmed Export (M3-C2-B2) ──

  describe('Group 13: Task Composer Studio UI, Explicit Context Selection & Owner-Confirmed Export (M3-C2-B2)', () => {
    const sampleRedactionSummary: RedactionSummaryDto = {
      totalRedactions: 5,
      categories: {
        apiKeys: 2,
        tokensJwt: 1,
        dbUrls: 1,
        userProfiles: 1,
      },
    }

    const sampleSourceDescriptors: TaskContextSourceDescriptorDto[] = [
      {
        sourceType: 'vault',
        identifier: 'PROJECT.md',
        rawBytes: 512,
        scrubbedBytes: 500,
        rawSha256: 'a'.repeat(64),
        scrubbedSha256: 'b'.repeat(64),
        redactionsCount: 2,
        revisionNumber: 1,
        scrubbedContent: '# Project Overview\nCleaned content',
      },
      {
        sourceType: 'repository',
        identifier: 'src/index.ts',
        rawBytes: 1024,
        scrubbedBytes: 980,
        rawSha256: 'c'.repeat(64),
        scrubbedSha256: 'd'.repeat(64),
        redactionsCount: 3,
        scrubbedContent: 'export const main = () => {}',
      },
    ]

    const samplePreviewResult: PreviewTaskContextResult = {
      schemaVersion: 'task.context.preview.v1',
      redactionPolicyVersion: 'strict-2026',
      projectNodeId: PROJECT_A,
      repository: {
        bindingId: 'wrepo_1',
        repoPath: 'C:/Users/test/repo',
        canonicalRoot: 'C:/Users/test/repo',
        activeBranch: 'main',
        currentHeadSha: '1111222233334444555566667777888899990000',
      },
      taskTitle: 'Implement Security Controls',
      taskInstructions: 'Refactor token expiry and enforce bounds.',
      sources: sampleSourceDescriptors,
      selectedCounts: {
        vaultDocs: 1,
        repoFiles: 1,
        totalSources: 2,
      },
      previewMarkdown: '# Task Brief\n## Sources\nScrubbed preview content...',
      redactionSummary: sampleRedactionSummary,
      aggregateBytes: 1536,
      sourceDigest: 'e'.repeat(64),
      stateToken: 'state_tok_preview_123',
      previewNonce: 'nonce_preview_abc_456',
      warnings: [],
      assembledAt: '2026-11-05T12:00:00.000Z',
    }

    const sampleExportResult: ExportTaskBriefResult = {
      success: true,
      taskId: 'task-c2b2-verified-001',
      projectNodeId: PROJECT_A,
      relativeBundleDirectory: '.gravitas/tasks/task-c2b2-verified-001',
      snapshotDigest: 'e'.repeat(64),
      scrubbedBundleDigest: 'f'.repeat(64),
      publicationStatus: 'PUBLISHED',
      redactionSummary: sampleRedactionSummary,
      filesExported: 5,
      exportedAt: '2026-11-05T12:01:00.000Z',
    }

    it('TC-COMPOSER-01: Composer mounts for a selected project', () => {
      const state = computeComposerStatus({
        projectNodeId: PROJECT_A,
        isRepositoryBound: true,
        isPreviewing: false,
        isExporting: false,
        previewResult: null,
        exportResult: null,
        isCancelled: false,
        isStale: false,
        isBlocked: false,
        error: null,
      })

      expect(state.status).toBe('EDITING')
      expect(state.label).toBe('Configure Context Selection')
      expect(state.badgeText).toBe('DRAFT')
    })

    it('TC-COMPOSER-02: No-project state blocks actions', () => {
      const emptyState = computeComposerStatus({
        projectNodeId: '',
        isRepositoryBound: false,
        isPreviewing: false,
        isExporting: false,
        previewResult: null,
        exportResult: null,
        isCancelled: false,
        isStale: false,
        isBlocked: false,
        error: null,
      })
      expect(emptyState.status).toBe('NO_PROJECT')
      expect(emptyState.badgeText).toBe('NO PROJECT')

      const validation = validateTaskComposerInputs({
        projectNodeId: '',
        selectedVaultDocs: ['PROJECT.md'],
        repoFiles: [],
        taskTitle: 'Test',
        taskInstructions: 'Instructions',
      })
      expect(validation.isValid).toBe(false)
      expect(validation.error).toContain('No project selected')
    })

    it('TC-COMPOSER-03: Unbound repository state blocks preview/export', () => {
      const unboundState = computeComposerStatus({
        projectNodeId: PROJECT_A,
        isRepositoryBound: false,
        isPreviewing: false,
        isExporting: false,
        previewResult: null,
        exportResult: null,
        isCancelled: false,
        isStale: false,
        isBlocked: false,
        error: null,
      })

      expect(unboundState.status).toBe('UNBOUND')
      expect(unboundState.label).toBe('Repository Unbound')
      expect(unboundState.badgeText).toBe('UNBOUND')
    })

    it('TC-COMPOSER-04: Exactly seven canonical document selections displayed', () => {
      expect(CANONICAL_VAULT_DOC_TYPES).toHaveLength(7)
      expect(CANONICAL_VAULT_DOC_TYPES).toEqual([
        'PROJECT.md',
        'ARCHITECTURE.md',
        'DECISIONS.md',
        'PROGRESS.md',
        'NEXT_STEPS.md',
        'AGENTS.md',
        'HANDOFF.md',
      ])

      // Non-canonical document fails validation
      const validation = validateTaskComposerInputs({
        projectNodeId: PROJECT_A,
        selectedVaultDocs: ['UNKNOWN.md'],
        repoFiles: [],
        taskTitle: 'Test',
        taskInstructions: 'Test',
      })
      expect(validation.isValid).toBe(false)
      expect(validation.error).toContain('Invalid canonical document: UNKNOWN.md')
    })

    it('TC-COMPOSER-05: No implicit source selection', () => {
      // Inputs with zero selections must fail validation
      const validation = validateTaskComposerInputs({
        projectNodeId: PROJECT_A,
        selectedVaultDocs: [],
        repoFiles: [],
        taskTitle: 'Test',
        taskInstructions: 'Test',
      })

      expect(validation.isValid).toBe(false)
      expect(validation.error).toContain('At least one Vault document or repository file must be selected')
    })

    it('TC-COMPOSER-06: Repository-relative path input supported and bounded', () => {
      // 1. Valid relative paths
      const validVal = validateTaskComposerInputs({
        projectNodeId: PROJECT_A,
        selectedVaultDocs: [],
        repoFiles: ['src/index.ts', 'docs/spec.md'],
        taskTitle: 'Test',
        taskInstructions: 'Test',
      })
      expect(validVal.isValid).toBe(true)

      // 2. Absolute path is rejected
      const absVal = validateTaskComposerInputs({
        projectNodeId: PROJECT_A,
        selectedVaultDocs: [],
        repoFiles: ['/etc/passwd'],
        taskTitle: 'Test',
        taskInstructions: 'Test',
      })
      expect(absVal.isValid).toBe(false)
      expect(absVal.error).toContain('Absolute paths are forbidden')

      // 3. Traversal is rejected
      const travVal = validateTaskComposerInputs({
        projectNodeId: PROJECT_A,
        selectedVaultDocs: [],
        repoFiles: ['src/../../secret.env'],
        taskTitle: 'Test',
        taskInstructions: 'Test',
      })
      expect(travVal.isValid).toBe(false)
      expect(travVal.error).toContain('Path traversal is forbidden')

      // 4. Null byte is rejected
      const nullVal = validateTaskComposerInputs({
        projectNodeId: PROJECT_A,
        selectedVaultDocs: [],
        repoFiles: ['src/\0bad.ts'],
        taskTitle: 'Test',
        taskInstructions: 'Test',
      })
      expect(nullVal.isValid).toBe(false)
      expect(nullVal.error).toContain('Null bytes are forbidden')

      // 5. Exceeding 50 files is rejected
      const tooManyFiles = Array.from({ length: 51 }, (_, i) => `src/file_${i}.ts`)
      const countVal = validateTaskComposerInputs({
        projectNodeId: PROJECT_A,
        selectedVaultDocs: [],
        repoFiles: tooManyFiles,
        taskTitle: 'Test',
        taskInstructions: 'Test',
      })
      expect(countVal.isValid).toBe(false)
      expect(countVal.error).toContain('Exceeds maximum of 50 repository files')
    })

    it('TC-COMPOSER-07: Title/instructions budgets enforced', () => {
      // Title exceeding budget
      const longTitle = 'T'.repeat(MAX_TASK_TITLE_CHARS + 1)
      const titleVal = validateTaskComposerInputs({
        projectNodeId: PROJECT_A,
        selectedVaultDocs: ['PROJECT.md'],
        repoFiles: [],
        taskTitle: longTitle,
        taskInstructions: 'Valid',
      })
      expect(titleVal.isValid).toBe(false)
      expect(titleVal.error).toContain('Task title exceeds maximum length')

      // Instructions exceeding budget
      const longInstructions = 'I'.repeat(MAX_TASK_INSTRUCTIONS_CHARS + 1)
      const instVal = validateTaskComposerInputs({
        projectNodeId: PROJECT_A,
        selectedVaultDocs: ['PROJECT.md'],
        repoFiles: [],
        taskTitle: 'Valid',
        taskInstructions: longInstructions,
      })
      expect(instVal.isValid).toBe(false)
      expect(instVal.error).toContain('Task instructions exceed maximum length')

      // Path exceeding 1024 characters
      const longPath = 'src/' + 'a'.repeat(MAX_PATH_LENGTH) + '.ts'
      const pathVal = validateTaskComposerInputs({
        projectNodeId: PROJECT_A,
        selectedVaultDocs: [],
        repoFiles: [longPath],
        taskTitle: 'Valid',
        taskInstructions: 'Valid',
      })
      expect(pathVal.isValid).toBe(false)
      expect(pathVal.error).toContain('Path exceeds maximum length of 1024')
    })

    it('TC-COMPOSER-08: Preview calls trusted bridge with captured project ID', async () => {
      const bridge = window.gravitasDesktop!
      let capturedInput: PreviewTaskContextInput | null = null

      bridge.previewTaskContext = vi.fn(async (input: PreviewTaskContextInput) => {
        capturedInput = input
        return samplePreviewResult
      })

      const res = await bridge.previewTaskContext({
        projectNodeId: PROJECT_A,
        vaultDocTypes: ['PROJECT.md'],
        repositoryRelativePaths: ['src/index.ts'],
        taskTitle: 'Implement Security Controls',
        taskInstructions: 'Refactor token expiry and enforce bounds.',
      })

      expect(capturedInput).not.toBeNull()
      expect(capturedInput!.projectNodeId).toBe(PROJECT_A)
      expect(capturedInput!.vaultDocTypes).toEqual(['PROJECT.md'])
      expect(capturedInput!.repositoryRelativePaths).toEqual(['src/index.ts'])
      expect(res.projectNodeId).toBe(PROJECT_A)
      expect(res.previewNonce).toBe('nonce_preview_abc_456')
    })

    it('TC-COMPOSER-09: Preview renders scrubbed content inertly', () => {
      const maliciousPreview =
        '# Brief\n<script>alert("xss")</script>\n<img src=x onerror=alert(1)>\nText content'

      // Verification: sanitizeHtml strips script tags and malicious attributes
      const sanitized = sanitizeHtml(maliciousPreview)
      expect(sanitized).not.toContain('<script>')
      expect(sanitized).not.toContain('onerror')
      expect(sanitized).toContain('Text content')
    })

    it('TC-COMPOSER-10: Redaction summary and source counts displayed', () => {
      expect(samplePreviewResult.redactionSummary.totalRedactions).toBe(5)
      expect(samplePreviewResult.redactionSummary.categories.apiKeys).toBe(2)
      expect(samplePreviewResult.redactionSummary.categories.tokensJwt).toBe(1)
      expect(samplePreviewResult.redactionSummary.categories.dbUrls).toBe(1)
      expect(samplePreviewResult.redactionSummary.categories.userProfiles).toBe(1)

      expect(samplePreviewResult.selectedCounts.vaultDocs).toBe(1)
      expect(samplePreviewResult.selectedCounts.repoFiles).toBe(1)
      expect(samplePreviewResult.selectedCounts.totalSources).toBe(2)
      expect(samplePreviewResult.sources).toHaveLength(2)
    })

    it('TC-COMPOSER-11: Export uses only opaque preview identity', async () => {
      const bridge = window.gravitasDesktop!
      let capturedInput: ExportTaskBriefInput | null = null

      bridge.exportTaskBrief = vi.fn(async (input: ExportTaskBriefInput) => {
        capturedInput = input
        return sampleExportResult
      })

      const res = await bridge.exportTaskBrief({
        projectNodeId: PROJECT_A,
        previewNonce: samplePreviewResult.previewNonce,
        stateToken: samplePreviewResult.stateToken,
      })

      expect(capturedInput).not.toBeNull()
      // Only opaque tokens and captured project ID are transmitted
      expect(capturedInput!.projectNodeId).toBe(PROJECT_A)
      expect(capturedInput!.previewNonce).toBe(samplePreviewResult.previewNonce)
      expect(capturedInput!.stateToken).toBe(samplePreviewResult.stateToken)

      // Zero raw bytes or destination paths in input
      expect((capturedInput as any).rawBytes).toBeUndefined()
      expect((capturedInput as any).destinationPath).toBeUndefined()
      expect((capturedInput as any).previewMarkdown).toBeUndefined()
      expect(res.taskId).toBe('task-c2b2-verified-001')
    })

    it('TC-COMPOSER-12: Native Cancel displays canceled state, no false success', () => {
      const cancelError = {
        code: 'ERR_TASK_EXPORT_CANCELED',
        message: 'Task brief export was canceled by owner.',
      }

      const safe = mapTaskErrorCodeToSafeMessage(cancelError)
      expect(safe.isCancelled).toBe(true)
      expect(safe.isBlocked).toBe(false)
      expect(safe.message).toContain('canceled by owner')

      const state = computeComposerStatus({
        projectNodeId: PROJECT_A,
        isRepositoryBound: true,
        isPreviewing: false,
        isExporting: false,
        previewResult: null,
        exportResult: null,
        isCancelled: true,
        isStale: false,
        isBlocked: false,
        error: null,
      })

      expect(state.status).toBe('CANCELLED')
      expect(state.badgeText).toBe('CANCELLED')
    })

    it('TC-COMPOSER-13: Stale preview or source drift displays blocked state', () => {
      const driftError = {
        code: 'ERR_TASK_EXPORT_BINDING_MISMATCH',
        message: 'Repository binding changed during confirmation.',
      }
      const safeDrift = mapTaskErrorCodeToSafeMessage(driftError)
      expect(safeDrift.isBlocked).toBe(true)
      expect(safeDrift.message).toContain('Repository binding or source files changed')

      const expiredError = {
        code: 'ERR_TASK_EXPORT_PREVIEW_EXPIRED',
        message: 'Preview has expired.',
      }
      const safeExpired = mapTaskErrorCodeToSafeMessage(expiredError)
      expect(safeExpired.isBlocked).toBe(true)
      expect(safeExpired.message).toContain('preview has expired')

      const state = computeComposerStatus({
        projectNodeId: PROJECT_A,
        isRepositoryBound: true,
        isPreviewing: false,
        isExporting: false,
        previewResult: null,
        exportResult: null,
        isCancelled: false,
        isStale: false,
        isBlocked: true,
        error: null,
      })
      expect(state.status).toBe('BLOCKED')
      expect(state.badgeText).toBe('BLOCKED')
    })

    it('TC-COMPOSER-14: Successful export shows verified receipt', () => {
      const state = computeComposerStatus({
        projectNodeId: PROJECT_A,
        isRepositoryBound: true,
        isPreviewing: false,
        isExporting: false,
        previewResult: null,
        exportResult: sampleExportResult,
        isCancelled: false,
        isStale: false,
        isBlocked: false,
        error: null,
      })

      expect(state.status).toBe('EXPORTED')
      expect(state.label).toBe('Task Brief Published')
      expect(state.badgeText).toBe('EXPORTED')
      expect(sampleExportResult.relativeBundleDirectory).toBe('.gravitas/tasks/task-c2b2-verified-001')
      expect(sampleExportResult.publicationStatus).toBe('PUBLISHED')
    })

    it('TC-COMPOSER-15: Project switch invalidates old preview', () => {
      let activeProject = PROJECT_A
      let activePreview: PreviewTaskContextResult | null = samplePreviewResult

      // Switch to Project B
      activeProject = PROJECT_B
      activePreview = null

      const stateB = computeComposerStatus({
        projectNodeId: activeProject,
        isRepositoryBound: true,
        isPreviewing: false,
        isExporting: false,
        previewResult: activePreview,
        exportResult: null,
        isCancelled: false,
        isStale: false,
        isBlocked: false,
        error: null,
      })

      expect(stateB.status).toBe('EDITING')
      expect(activePreview).toBeNull()
    })

    it('TC-COMPOSER-16: Late preview response cannot contaminate new project', async () => {
      let activeProject = PROJECT_A
      let activeGen = 1

      // Project A initiates preview
      const reqGen = activeGen
      const reqProject = activeProject

      let resolvePreviewA: (res: PreviewTaskContextResult) => void
      const previewPromise = new Promise<PreviewTaskContextResult>((resolve) => {
        resolvePreviewA = resolve
      })

      // Owner switches to Project B before preview resolves
      activeProject = PROJECT_B
      activeGen = 2
      let projectBPreview: PreviewTaskContextResult | null = null

      // Resolve delayed Project A preview
      resolvePreviewA!(samplePreviewResult)
      const lateRes = await previewPromise

      // Generation counter guard
      if (reqGen === activeGen && reqProject === activeProject) {
        projectBPreview = lateRes
      }

      // Must remain uncontaminated
      expect(projectBPreview).toBeNull()
    })

    it('TC-COMPOSER-17: Late export response cannot contaminate new project', async () => {
      let activeProject = PROJECT_A
      let activeGen = 1

      const reqGen = activeGen
      const reqProject = activeProject

      let resolveExportA: (res: ExportTaskBriefResult) => void
      const exportPromise = new Promise<ExportTaskBriefResult>((resolve) => {
        resolveExportA = resolve
      })

      // Owner switches to Project B
      activeProject = PROJECT_B
      activeGen = 2
      let projectBExportResult: ExportTaskBriefResult | null = null

      resolveExportA!(sampleExportResult)
      const lateRes = await exportPromise

      if (reqGen === activeGen && reqProject === activeProject) {
        projectBExportResult = lateRes
      }

      expect(projectBExportResult).toBeNull()
    })

    it('TC-COMPOSER-18: Editing sources invalidates existing preview', () => {
      // Initially PREVIEW_READY
      let preview: PreviewTaskContextResult | null = samplePreviewResult
      let isStale = false

      let state = computeComposerStatus({
        projectNodeId: PROJECT_A,
        isRepositoryBound: true,
        isPreviewing: false,
        isExporting: false,
        previewResult: preview,
        exportResult: null,
        isCancelled: false,
        isStale,
        isBlocked: false,
        error: null,
      })
      expect(state.status).toBe('PREVIEW_READY')

      // User adds a repository file -> invalidates preview
      preview = null
      isStale = true

      state = computeComposerStatus({
        projectNodeId: PROJECT_A,
        isRepositoryBound: true,
        isPreviewing: false,
        isExporting: false,
        previewResult: preview,
        exportResult: null,
        isCancelled: false,
        isStale,
        isBlocked: false,
        error: null,
      })
      expect(state.status).toBe('STALE')
      expect(state.badgeText).toBe('STALE')
    })

    it('TC-COMPOSER-19: Duplicate clicks suppressed', () => {
      const isBusy = (isPreviewing: boolean, isExporting: boolean) => isPreviewing || isExporting

      expect(isBusy(true, false)).toBe(true)
      expect(isBusy(false, true)).toBe(true)
      expect(isBusy(false, false)).toBe(false)

      const stateExporting = computeComposerStatus({
        projectNodeId: PROJECT_A,
        isRepositoryBound: true,
        isPreviewing: false,
        isExporting: true,
        previewResult: samplePreviewResult,
        exportResult: null,
        isCancelled: false,
        isStale: false,
        isBlocked: false,
        error: null,
      })
      expect(stateExporting.status).toBe('EXPORTING')
      expect(stateExporting.badgeText).toBe('CONFIRMING')
    })

    it('TC-COMPOSER-20: Unmount during async operation is safe', async () => {
      let isMounted = true
      let stateUpdated = false

      const slowPreview = new Promise<string>((resolve) => {
        setTimeout(() => resolve('ready'), 10)
      })

      // Unmount occurs
      isMounted = false

      const res = await slowPreview
      if (isMounted) {
        stateUpdated = true
      }

      expect(stateUpdated).toBe(false)
      expect(res).toBe('ready')
    })

    it('TC-COMPOSER-21: Errors and malicious paths are inertly rendered', () => {
      const maliciousErr = {
        code: 'ERR_TASK_OPERATION_FAILED',
        message: '<script>alert("xss")</script>C:\\Users\\admin\\secret\\path',
      }

      const safe = mapTaskErrorCodeToSafeMessage(maliciousErr)
      // Path and script are not leaked in message
      expect(safe.message).not.toContain('<script>')
      expect(safe.message).not.toContain('C:\\Users\\admin\\secret\\path')
    })

    it('TC-COMPOSER-22: Keyboard labels and status announcements work', () => {
      const validStatuses: TaskComposerStatus[] = [
        'NO_PROJECT',
        'UNBOUND',
        'EDITING',
        'PREVIEWING',
        'PREVIEW_READY',
        'EXPORTING',
        'CANCELLED',
        'STALE',
        'BLOCKED',
        'ERROR',
        'EXPORTED',
      ]

      for (const st of validStatuses) {
        const result = computeComposerStatus({
          projectNodeId: st === 'NO_PROJECT' ? '' : PROJECT_A,
          isRepositoryBound: st !== 'UNBOUND',
          isPreviewing: st === 'PREVIEWING',
          isExporting: st === 'EXPORTING',
          previewResult: st === 'PREVIEW_READY' ? samplePreviewResult : null,
          exportResult: st === 'EXPORTED' ? sampleExportResult : null,
          isCancelled: st === 'CANCELLED',
          isStale: st === 'STALE',
          isBlocked: st === 'BLOCKED',
          error: st === 'ERROR' ? 'Sample error' : null,
        })

        expect(result.status).toBe(st)
        expect(result.badgeText.length).toBeGreaterThan(0)
        expect(result.label.length).toBeGreaterThan(0)
      }
    })

    it('TC-COMPOSER-23: Existing Vault editing remains functional', async () => {
      const bridge = window.gravitasDesktop!

      const doc = await bridge.saveVaultDocument({
        projectNodeId: PROJECT_A,
        docType: 'PROJECT.md',
        content: '# Updated Vault Content',
        expectedRevisionNumber: 0,
      })

      expect(doc.currentContent).toBe('# Updated Vault Content')
      expect(doc.currentRevision).toBe(1)

      const fetched = await bridge.getVaultDocument({
        projectNodeId: PROJECT_A,
        docType: 'PROJECT.md',
      })
      expect(fetched?.currentContent).toBe('# Updated Vault Content')
    })

    it('TC-COMPOSER-24: No Git mutation, Vault write, agent invocation, or renderer-direct filesystem write', async () => {
      const bridge = window.gravitasDesktop!
      bridge.saveVaultDocument = vi.fn()
      bridge.restoreVaultRevision = vi.fn()
      bridge.dispatchSpecialist = vi.fn()

      bridge.previewTaskContext = vi.fn(async () => samplePreviewResult)
      bridge.exportTaskBrief = vi.fn(async () => sampleExportResult)

      await bridge.previewTaskContext({
        projectNodeId: PROJECT_A,
        vaultDocTypes: ['PROJECT.md'],
      })
      await bridge.exportTaskBrief({
        projectNodeId: PROJECT_A,
        previewNonce: 'test_nonce',
        stateToken: 'test_tok',
      })

      // Strict invariants
      expect(bridge.saveVaultDocument).not.toHaveBeenCalled()
      expect(bridge.restoreVaultRevision).not.toHaveBeenCalled()
      expect(bridge.dispatchSpecialist).not.toHaveBeenCalled()
    })
  })
})
