import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { createHash } from 'node:crypto'
import {
  IdeasVaultStore,
  ProjectMemoryVaultService,
  VaultError,
  CANONICAL_VAULT_DOC_TYPES,
  validateCanonicalProjectRoot,
  MAX_VAULT_CONTENT_BYTES,
  VaultTransactionRunner,
  type CanonicalVaultDocType,
} from './assistant/ideasVault.js'

describe('M1-A2: Project Memory Vault Storage Service Suite', () => {
  let tempDir: string
  let store: IdeasVaultStore | null = null

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-vault-storage-test-'))
  })

  afterEach(() => {
    if (store) {
      try {
        store.close()
      } catch {}
      store = null
    }
    if (fs.existsSync(tempDir)) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true })
      } catch {}
    }
  })

  function createProjectRoot(s: IdeasVaultStore, title = 'Engine Alpha'): string {
    const node = s.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title,
    })
    return node.id
  }

  function createNestedFolder(s: IdeasVaultStore, parentId: string, title = 'Subsystem'): string {
    const node = s.createWorkspaceNode({
      collection: 'PROJECT',
      parentId,
      nodeType: 'FOLDER',
      title,
    })
    return node.id
  }

  function createProjectNote(s: IdeasVaultStore, title = 'Design Scratchpad'): string {
    const node = s.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'NOTE',
      title,
    })
    return node.id
  }

  function createSubjectFolder(s: IdeasVaultStore, title = 'Quantum Mechanics'): string {
    const node = s.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title,
    })
    return node.id
  }

  // ─── SCENARIO 1: FIRST SAVE AND REVISION 1 ─────────────────────────────────
  it('Scenario 1: First Save and Revision 1 (Transitions absent doc to rev 1 with diff null)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    const initialContent = '# Project Memory Vault\nInitial draft content for project.'
    const doc = store.saveDocument({
      projectNodeId: projId,
      docType: 'PROJECT.md',
      content: initialContent,
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
      changeSummary: 'Initial document creation',
    })

    expect(doc.id).toBeDefined()
    expect(doc.projectNodeId).toBe(projId)
    expect(doc.docType).toBe('PROJECT.md')
    expect(doc.currentRevision).toBe(1)
    expect(doc.currentContent).toBe(initialContent)
    expect(doc.lastModifiedBy).toBe('OWNER')

    const db = store.getDatabase()
    const docRow = db.prepare('SELECT * FROM project_vault_documents WHERE id = ?;').get(doc.id) as any
    expect(docRow.current_revision).toBe(1)

    const revRows = db.prepare('SELECT * FROM project_vault_revisions WHERE document_id = ?;').all(doc.id) as any[]
    expect(revRows).toHaveLength(1)
    expect(revRows[0].revision_number).toBe(1)
    expect(revRows[0].diff_from_previous).toBeNull()
    expect(revRows[0].content).toBe(initialContent)
    expect(revRows[0].author_type).toBe('OWNER')
    expect(revRows[0].change_summary).toBe('Initial document creation')
  })

  // ─── SCENARIO 2: SUBSEQUENT REVISION SAVE ──────────────────────────────────
  it('Scenario 2: Subsequent Revision Save (Advances to rev 2 with unified line diff)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    const v1Content = 'Line 1: Alpha\nLine 2: Beta\nLine 3: Gamma'
    const docV1 = store.saveDocument({
      projectNodeId: projId,
      docType: 'ARCHITECTURE.md',
      content: v1Content,
      expectedRevisionNumber: 0,
    })
    expect(docV1.currentRevision).toBe(1)

    const v2Content = 'Line 1: Alpha\nLine 2: Beta Modified\nLine 3: Gamma\nLine 4: Delta Added'
    const docV2 = store.saveDocument({
      projectNodeId: projId,
      docType: 'ARCHITECTURE.md',
      content: v2Content,
      expectedRevisionNumber: 1,
      changeSummary: 'Update Beta and add Delta',
    })

    expect(docV2.currentRevision).toBe(2)
    expect(docV2.currentContent).toBe(v2Content)

    const revisions = store.listRevisions({ projectNodeId: projId, documentId: docV2.id })
    expect(revisions).toHaveLength(2)

    const rev2 = revisions.find((r) => r.revisionNumber === 2)!
    expect(rev2.diffFromPrevious).not.toBeNull()
    expect(rev2.diffFromPrevious).toContain('-Line 2: Beta')
    expect(rev2.diffFromPrevious).toContain('+Line 2: Beta Modified')
    expect(rev2.diffFromPrevious).toContain('+Line 4: Delta Added')
  })

  // ─── SCENARIO 3: DETERMINISTIC SHA-256 DIGEST ──────────────────────────────
  it('Scenario 3: Deterministic SHA-256 Digest across multiline, Unicode, and CRLF', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    const crlfContent = '# Title\r\n\r\nUnicode test: 🚀 Café & naïve façade.\r\n'
    const expectedNormalized = '# Title\n\nUnicode test: 🚀 Café & naïve façade.\n'
    const expectedSha256 = createHash('sha256').update(expectedNormalized, 'utf-8').digest('hex')

    const doc = store.saveDocument({
      projectNodeId: projId,
      docType: 'DECISIONS.md',
      content: crlfContent,
      expectedRevisionNumber: 0,
    })

    expect(doc.contentSha256).toBe(expectedSha256)
    expect(doc.currentContent).toBe(expectedNormalized)

    const rev = store.getRevision({ projectNodeId: projId, revisionId: `rev_${doc.id}` }) // query rev
    const revs = store.listRevisions({ projectNodeId: projId, documentId: doc.id })
    expect(revs[0].contentSha256).toBe(expectedSha256)
  })

  // ─── SCENARIO 4: ATOMIC ROLLBACK ON WORK ERROR ─────────────────────────────
  it('Scenario 4: Atomic Rollback on Work Error (0 rows added, transaction flag reset)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)
    const db = store.getDatabase()
    const txRunner = store.getTransactionRunner()

    expect(() => {
      txRunner.execute(db, () => {
        db.prepare(
          `INSERT INTO project_vault_documents (
            id, project_node_id, doc_type, title, current_content, current_revision,
            content_sha256, last_modified_by, created_at, updated_at
          ) VALUES ('dummy_1', ?, 'PROJECT.md', 'PROJECT.md', 'draft', 0, 'dummy_sha', 'OWNER', '2026-01-01', '2026-01-01');`
        ).run(projId)

        throw new Error('Simulated failure during write transaction')
      })
    }).toThrow('Simulated failure during write transaction')

    expect(txRunner.isInTransaction()).toBe(false)
    const rows = db.prepare('SELECT * FROM project_vault_documents WHERE id = ?;').all('dummy_1')
    expect(rows).toHaveLength(0)
  })

  // ─── SCENARIO 5: ATOMIC ROLLBACK ON COMMIT FAILURE ─────────────────────────
  it('Scenario 5: Atomic Rollback on COMMIT Failure (Triggers safe rollback)', () => {
    store = new IdeasVaultStore(tempDir)
    const txRunner = store.getTransactionRunner()

    const mockDb = {
      exec(sql: string) {
        if (sql.includes('COMMIT')) {
          throw new Error('disk I/O error on commit')
        }
      },
    } as any

    expect(() => {
      txRunner.execute(mockDb, () => {
        return 'success_work'
      })
    }).toThrow('disk I/O error on commit')

    expect(txRunner.isInTransaction()).toBe(false)
  })

  // ─── SCENARIO 6: FAIL-CLOSED ON ROLLBACK FAILURE ───────────────────────────
  it('Scenario 6: Fail-Closed on ROLLBACK Failure (Retires connection fail-closed)', () => {
    store = new IdeasVaultStore(tempDir)
    const txRunner = store.getTransactionRunner()

    const unrecoverableDb = {
      exec(sql: string) {
        if (sql.includes('BEGIN')) return
        if (sql.includes('ROLLBACK')) {
          throw new Error('SQLITE_CORRUPT: database disk image is malformed')
        }
      },
      close() {},
    } as any

    expect(() => {
      txRunner.execute(unrecoverableDb, () => {
        throw new Error('Primary error')
      })
    }).toThrow(VaultError)

    expect(txRunner.isPoisoned()).toBe(true)

    // Verify IdeasVaultStore fails closed on any subsequent operation
    expect(() => {
      store!.saveIdea({ originalText: 'Should fail closed' })
    }).toThrow(VaultError)
  })

  // ─── SCENARIO 7: NESTED TRANSACTION REJECTION ──────────────────────────────
  it('Scenario 7: Nested Transaction Rejection (Throws TRANSACTION_FAILED)', () => {
    store = new IdeasVaultStore(tempDir)
    const db = store.getDatabase()
    const txRunner = store.getTransactionRunner()

    expect(() => {
      txRunner.execute(db, () => {
        txRunner.execute(db, () => {
          // Nested
        })
      })
    }).toThrowError(/Accidental nested transaction detected/i)
  })

  // ─── SCENARIO 8: STALE CHANGED-CONTENT REJECTION ───────────────────────────
  it('Scenario 8: Stale Changed-Content Rejection (STALE_REVISION_CONFLICT)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    store.saveDocument({
      projectNodeId: projId,
      docType: 'PROGRESS.md',
      content: 'Version 1',
      expectedRevisionNumber: 0,
    })

    expect(() => {
      store!.saveDocument({
        projectNodeId: projId,
        docType: 'PROGRESS.md',
        content: 'Version 2 with wrong expected revision',
        expectedRevisionNumber: 0, // Stale! Current is 1
      })
    }).toThrow(VaultError)

    try {
      store.saveDocument({
        projectNodeId: projId,
        docType: 'PROGRESS.md',
        content: 'Version 2 with wrong expected revision',
        expectedRevisionNumber: 0,
      })
    } catch (err) {
      expect(err).toBeInstanceOf(VaultError)
      expect((err as VaultError).code).toBe('STALE_REVISION_CONFLICT')
    }

    const doc = store.getDocument({ projectNodeId: projId, docType: 'PROGRESS.md' })!
    expect(doc.currentRevision).toBe(1)
    expect(doc.currentContent).toBe('Version 1')
  })

  // ─── SCENARIO 9: STALE UNCHANGED-CONTENT REJECTION ─────────────────────────
  it('Scenario 9: Stale Unchanged-Content Rejection (Concurrency precedes No-Op)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    store.saveDocument({
      projectNodeId: projId,
      docType: 'NEXT_STEPS.md',
      content: 'Static unchanged roadmap content',
      expectedRevisionNumber: 0,
    })

    // Advance to rev 2
    store.saveDocument({
      projectNodeId: projId,
      docType: 'NEXT_STEPS.md',
      content: 'Modified roadmap content',
      expectedRevisionNumber: 1,
    })

    // Now attempt to write 'Modified roadmap content' (identical to rev 2) with expectedRevisionNumber: 0 (stale!)
    expect(() => {
      store!.saveDocument({
        projectNodeId: projId,
        docType: 'NEXT_STEPS.md',
        content: 'Modified roadmap content',
        expectedRevisionNumber: 0, // Stale!
      })
    }).toThrow(VaultError)

    try {
      store.saveDocument({
        projectNodeId: projId,
        docType: 'NEXT_STEPS.md',
        content: 'Modified roadmap content',
        expectedRevisionNumber: 0,
      })
    } catch (err) {
      expect(err).toBeInstanceOf(VaultError)
      expect((err as VaultError).code).toBe('STALE_REVISION_CONFLICT')
    }
  })

  // ─── SCENARIO 10: VALID CONCURRENCY NO-OP ──────────────────────────────────
  it('Scenario 10: Valid Concurrency No-Op (Matching rev + identical content creates 0 revisions)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    const doc1 = store.saveDocument({
      projectNodeId: projId,
      docType: 'AGENTS.md',
      content: 'Agent operational directives',
      expectedRevisionNumber: 0,
    })
    expect(doc1.currentRevision).toBe(1)

    // Save identical content with valid expected revision 1
    const doc2 = store.saveDocument({
      projectNodeId: projId,
      docType: 'AGENTS.md',
      content: 'Agent operational directives',
      expectedRevisionNumber: 1,
    })

    expect(doc2.currentRevision).toBe(1)
    expect(doc2.id).toBe(doc1.id)

    const revisions = store.listRevisions({ projectNodeId: projId, documentId: doc1.id })
    expect(revisions).toHaveLength(1) // Still exactly 1 revision!
  })

  // ─── SCENARIO 11: COMPETING EDITORS OPTIMISTIC LOCK ────────────────────────
  it('Scenario 11: Competing Editors Optimistic Lock (Second writer fails with STALE_REVISION_CONFLICT)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    // Base document at rev 1
    store.saveDocument({
      projectNodeId: projId,
      docType: 'HANDOFF.md',
      content: 'Base handoff state',
      expectedRevisionNumber: 0,
    })

    // Writer A and Writer B both inspect rev 1
    // Writer A writes first:
    const docA = store.saveDocument({
      projectNodeId: projId,
      docType: 'HANDOFF.md',
      content: 'Writer A updates state',
      expectedRevisionNumber: 1,
    })
    expect(docA.currentRevision).toBe(2)

    // Writer B attempts write with expectedRevision 1:
    expect(() => {
      store!.saveDocument({
        projectNodeId: projId,
        docType: 'HANDOFF.md',
        content: 'Writer B updates state concurrently',
        expectedRevisionNumber: 1,
      })
    }).toThrow(VaultError)
  })

  // ─── SCENARIO 12: FORGED DOCUMENT ID REJECTION ─────────────────────────────
  it('Scenario 12: Forged Document ID Rejection (DOCUMENT_NOT_FOUND non-disclosing error)', () => {
    store = new IdeasVaultStore(tempDir)
    const projA = createProjectRoot(store, 'Project A')
    const projB = createProjectRoot(store, 'Project B')

    const docA = store.saveDocument({
      projectNodeId: projA,
      docType: 'PROJECT.md',
      content: 'Project A secret data',
      expectedRevisionNumber: 0,
    })

    // Probe Project A doc under Project B
    try {
      store.listRevisions({ projectNodeId: projB, documentId: docA.id })
      expect.unreachable('Should have thrown DOCUMENT_NOT_FOUND')
    } catch (err) {
      expect(err).toBeInstanceOf(VaultError)
      expect((err as VaultError).code).toBe('DOCUMENT_NOT_FOUND')
      // Must not disclose foreign project
      expect((err as VaultError).message).not.toContain('Project A')
    }
  })

  // ─── SCENARIO 13: FORGED REVISION ID REJECTION ─────────────────────────────
  it('Scenario 13: Forged Revision ID Rejection (Scoped query returns null)', () => {
    store = new IdeasVaultStore(tempDir)
    const projA = createProjectRoot(store, 'Project A')
    const projB = createProjectRoot(store, 'Project B')

    const docA = store.saveDocument({
      projectNodeId: projA,
      docType: 'PROJECT.md',
      content: 'Project A data',
      expectedRevisionNumber: 0,
    })

    const revsA = store.listRevisions({ projectNodeId: projA, documentId: docA.id })
    const revAId = revsA[0].revisionId

    // Query Project A revision under Project B
    const result = store.getRevision({ projectNodeId: projB, revisionId: revAId })
    expect(result).toBeNull()
  })

  // ─── SCENARIO 14: PROJECT SCOPED GETDOCUMENT ISOLATION ─────────────────────
  it('Scenario 14: Project Scoped getDocument Isolation (Never returns foreign project doc)', () => {
    store = new IdeasVaultStore(tempDir)
    const projA = createProjectRoot(store, 'Project A')
    const projB = createProjectRoot(store, 'Project B')

    store.saveDocument({
      projectNodeId: projA,
      docType: 'PROJECT.md',
      content: 'Project A Specification',
      expectedRevisionNumber: 0,
    })

    const docB = store.getDocument({ projectNodeId: projB, docType: 'PROJECT.md' })
    expect(docB).toBeNull()
  })

  // ─── SCENARIO 15: NESTED FOLDER REJECTION (G2 CLOSURE) ──────────────────────
  it('Scenario 15: Nested Folder Rejection (G2 Closure: parent_id IS NOT NULL rejected)', () => {
    store = new IdeasVaultStore(tempDir)
    const rootProj = createProjectRoot(store, 'Root Project')
    const nestedFolderId = createNestedFolder(store, rootProj, 'Sub Module')

    expect(() => {
      validateCanonicalProjectRoot(store!, nestedFolderId, 'WRITE')
    }).toThrow(VaultError)

    try {
      store.saveDocument({
        projectNodeId: nestedFolderId,
        docType: 'PROJECT.md',
        content: 'Should fail on nested folder',
        expectedRevisionNumber: 0,
      })
      expect.unreachable('Should have thrown on nested folder')
    } catch (err) {
      expect(err).toBeInstanceOf(VaultError)
      expect((err as VaultError).code).toBe('INVALID_PROJECT_NODE')
      expect((err as VaultError).message).toContain('nested subfolder')
    }

    expect(() => {
      store!.getDocument({ projectNodeId: nestedFolderId, docType: 'PROJECT.md' })
    }).toThrow(VaultError)
  })

  // ─── SCENARIO 16: NON-FOLDER & NON-PROJECT REJECTION ───────────────────────
  it('Scenario 16: Non-Folder & Non-Project Rejection (NOTE and SUBJECT rejected)', () => {
    store = new IdeasVaultStore(tempDir)
    const noteNodeId = createProjectNote(store, 'Scratchpad')
    const subjectFolderId = createSubjectFolder(store, 'Mathematics')

    // Note rejection
    try {
      store.saveDocument({
        projectNodeId: noteNodeId,
        docType: 'PROJECT.md',
        content: 'Content',
        expectedRevisionNumber: 0,
      })
    } catch (err) {
      expect(err).toBeInstanceOf(VaultError)
      expect((err as VaultError).code).toBe('INVALID_PROJECT_NODE')
      expect((err as VaultError).message).toContain('FOLDER')
    }

    // Subject rejection
    try {
      store.saveDocument({
        projectNodeId: subjectFolderId,
        docType: 'PROJECT.md',
        content: 'Content',
        expectedRevisionNumber: 0,
      })
    } catch (err) {
      expect(err).toBeInstanceOf(VaultError)
      expect((err as VaultError).code).toBe('INVALID_PROJECT_NODE')
      expect((err as VaultError).message).toContain('PROJECT')
    }
  })

  // ─── SCENARIO 17: ARCHIVED PROJECT READ/WRITE BOUNDARY ─────────────────────
  it('Scenario 17: Archived Project Read/Write Boundary (Reads permitted, writes rejected)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store, 'Active Project')

    const doc = store.saveDocument({
      projectNodeId: projId,
      docType: 'PROJECT.md',
      content: 'Active content',
      expectedRevisionNumber: 0,
    })

    // Archive project
    store.archiveWorkspaceNode(projId, true)

    // Reads permitted
    const fetchedDoc = store.getDocument({ projectNodeId: projId, docType: 'PROJECT.md' })
    expect(fetchedDoc).not.toBeNull()
    expect(fetchedDoc!.currentContent).toBe('Active content')

    const docList = store.listDocuments({ projectNodeId: projId })
    expect(docList).toHaveLength(1)

    const revList = store.listRevisions({ projectNodeId: projId, documentId: doc.id })
    expect(revList).toHaveLength(1)

    // Writes rejected
    expect(() => {
      store!.saveDocument({
        projectNodeId: projId,
        docType: 'PROJECT.md',
        content: 'Attempt write to archived',
        expectedRevisionNumber: 1,
      })
    }).toThrow(VaultError)

    try {
      store.saveDocument({
        projectNodeId: projId,
        docType: 'PROJECT.md',
        content: 'Attempt write to archived',
        expectedRevisionNumber: 1,
      })
    } catch (err) {
      expect(err).toBeInstanceOf(VaultError)
      expect((err as VaultError).code).toBe('ARCHIVED_PROJECT')
    }
  })

  // ─── SCENARIO 18: EMPTY CONTENT SAVE ───────────────────────────────────────
  it('Scenario 18: Empty Content Save (Creates valid rev 1 with expected sha256)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    const expectedEmptySha = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    const doc = store.saveDocument({
      projectNodeId: projId,
      docType: 'PROGRESS.md',
      content: '',
      expectedRevisionNumber: 0,
    })

    expect(doc.currentRevision).toBe(1)
    expect(doc.currentContent).toBe('')
    expect(doc.contentSha256).toBe(expectedEmptySha)
  })

  // ─── SCENARIO 19: REPARENTING GUARD FOR PROJECT ROOT WITH VAULT DOCS ───────
  it('Scenario 19: Reparenting Guard (moveWorkspaceNode throws INVALID_PROJECT_NODE on root with docs)', () => {
    store = new IdeasVaultStore(tempDir)
    const rootProjA = createProjectRoot(store, 'Project Root Alpha')
    const rootProjB = createProjectRoot(store, 'Project Root Beta')

    // Attach a document to rootProjA
    store.saveDocument({
      projectNodeId: rootProjA,
      docType: 'PROJECT.md',
      content: 'Root Alpha Document',
      expectedRevisionNumber: 0,
    })

    // Attempting to move rootProjA beneath rootProjB must throw
    expect(() => {
      store!.moveWorkspaceNode(rootProjA, rootProjB)
    }).toThrow(VaultError)

    try {
      store.moveWorkspaceNode(rootProjA, rootProjB)
    } catch (err) {
      expect(err).toBeInstanceOf(VaultError)
      expect((err as VaultError).code).toBe('INVALID_PROJECT_NODE')
      expect((err as VaultError).message).toContain('Cannot reparent canonical project root')
    }
  })

  // ─── SCENARIO 20: RESTORE REVISION SUCCESSFUL ADVANCEMENT ───────────────────
  it('Scenario 20: Restore Revision Advancement (Advances to rev 3 with restored rev 1 content)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    const docV1 = store.saveDocument({
      projectNodeId: projId,
      docType: 'DECISIONS.md',
      content: 'ADR 001: SQLite WAL mode chosen',
      expectedRevisionNumber: 0,
    })
    expect(docV1.currentRevision).toBe(1)

    const docV2 = store.saveDocument({
      projectNodeId: projId,
      docType: 'DECISIONS.md',
      content: 'ADR 001: PostgreSql chosen (regrettable decision)',
      expectedRevisionNumber: 1,
    })
    expect(docV2.currentRevision).toBe(2)

    // Restore revision 1
    const docV3 = store.restoreRevision({
      projectNodeId: projId,
      documentId: docV2.id,
      sourceRevisionNumber: 1,
      expectedCurrentRevisionNumber: 2,
      reason: 'Revert erroneous database change',
    })

    expect(docV3.currentRevision).toBe(3)
    expect(docV3.currentContent).toBe('ADR 001: SQLite WAL mode chosen')

    const revs = store.listRevisions({ projectNodeId: projId, documentId: docV2.id })
    expect(revs).toHaveLength(3)
    expect(revs[0].revisionNumber).toBe(3)
    expect(revs[0].changeSummary).toContain('Revert erroneous database change')
  })

  // ─── SCENARIO 21: RESTORE REVISION CONCURRENCY CONFLICT ────────────────────
  it('Scenario 21: Restore Revision Concurrency Conflict (STALE_REVISION_CONFLICT)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    const doc = store.saveDocument({
      projectNodeId: projId,
      docType: 'DECISIONS.md',
      content: 'Rev 1',
      expectedRevisionNumber: 0,
    })
    store.saveDocument({
      projectNodeId: projId,
      docType: 'DECISIONS.md',
      content: 'Rev 2',
      expectedRevisionNumber: 1,
    })

    // Attempt restore with stale expectedCurrentRevisionNumber: 1 (current is 2)
    expect(() => {
      store!.restoreRevision({
        projectNodeId: projId,
        documentId: doc.id,
        sourceRevisionNumber: 1,
        expectedCurrentRevisionNumber: 1,
      })
    }).toThrow(VaultError)
  })

  // ─── SCENARIO 22: RESTORE REVISION SOURCE NOT FOUND ────────────────────────
  it('Scenario 22: Restore Revision Source Not Found (REVISION_NOT_FOUND)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    const doc = store.saveDocument({
      projectNodeId: projId,
      docType: 'DECISIONS.md',
      content: 'Rev 1',
      expectedRevisionNumber: 0,
    })

    expect(() => {
      store!.restoreRevision({
        projectNodeId: projId,
        documentId: doc.id,
        sourceRevisionNumber: 99, // Does not exist
        expectedCurrentRevisionNumber: 1,
      })
    }).toThrow(VaultError)

    try {
      store.restoreRevision({
        projectNodeId: projId,
        documentId: doc.id,
        sourceRevisionNumber: 99,
        expectedCurrentRevisionNumber: 1,
      })
    } catch (err) {
      expect(err).toBeInstanceOf(VaultError)
      expect((err as VaultError).code).toBe('REVISION_NOT_FOUND')
    }
  })

  // ─── SCENARIO 23: RESTORE REVISION DOCUMENT SCOPING GUARD ──────────────────
  it('Scenario 23: Restore Revision Document Scoping Guard (DOCUMENT_NOT_FOUND across projects)', () => {
    store = new IdeasVaultStore(tempDir)
    const projA = createProjectRoot(store, 'Project A')
    const projB = createProjectRoot(store, 'Project B')

    const docA = store.saveDocument({
      projectNodeId: projA,
      docType: 'PROJECT.md',
      content: 'Secret Project A',
      expectedRevisionNumber: 0,
    })

    expect(() => {
      store!.restoreRevision({
        projectNodeId: projB,
        documentId: docA.id,
        sourceRevisionNumber: 1,
        expectedCurrentRevisionNumber: 1,
      })
    }).toThrow(VaultError)

    try {
      store.restoreRevision({
        projectNodeId: projB,
        documentId: docA.id,
        sourceRevisionNumber: 1,
        expectedCurrentRevisionNumber: 1,
      })
    } catch (err) {
      expect(err).toBeInstanceOf(VaultError)
      expect((err as VaultError).code).toBe('DOCUMENT_NOT_FOUND')
    }
  })

  // ─── SCENARIO 24: DOCUMENT SIZE LIMIT ENFORCEMENT ──────────────────────────
  it('Scenario 24: Document Size Limit Enforcement (CONTENT_TOO_LARGE)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    const oversized = 'x'.repeat(MAX_VAULT_CONTENT_BYTES + 1)
    expect(() => {
      store!.saveDocument({
        projectNodeId: projId,
        docType: 'PROJECT.md',
        content: oversized,
        expectedRevisionNumber: 0,
      })
    }).toThrow(VaultError)

    try {
      store.saveDocument({
        projectNodeId: projId,
        docType: 'PROJECT.md',
        content: oversized,
        expectedRevisionNumber: 0,
      })
    } catch (err) {
      expect(err).toBeInstanceOf(VaultError)
      expect((err as VaultError).code).toBe('CONTENT_TOO_LARGE')
    }
  })

  // ─── SCENARIO 25: CANONICAL DOCUMENT TYPES WHITELIST ENFORCEMENT ───────────
  it('Scenario 25: Canonical Document Types Whitelist (UNSUPPORTED_DOCUMENT_TYPE)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    expect(() => {
      store!.saveDocument({
        projectNodeId: projId,
        docType: 'CUSTOM_DOCUMENT.md' as any,
        content: 'Invalid type',
        expectedRevisionNumber: 0,
      })
    }).toThrow(VaultError)

    try {
      store.saveDocument({
        projectNodeId: projId,
        docType: 'RANDOM.txt' as any,
        content: 'Invalid type',
        expectedRevisionNumber: 0,
      })
    } catch (err) {
      expect(err).toBeInstanceOf(VaultError)
      expect((err as VaultError).code).toBe('UNSUPPORTED_DOCUMENT_TYPE')
    }
  })

  // ─── SCENARIO 26: LIST DOCUMENTS SCOPED ORDERING ───────────────────────────
  it('Scenario 26: List Documents Scoped Ordering (Ordered by doc_type ASC)', () => {
    store = new IdeasVaultStore(tempDir)
    const projA = createProjectRoot(store, 'Project A')
    const projB = createProjectRoot(store, 'Project B')

    store.saveDocument({ projectNodeId: projA, docType: 'PROJECT.md', content: 'Proj', expectedRevisionNumber: 0 })
    store.saveDocument({ projectNodeId: projA, docType: 'ARCHITECTURE.md', content: 'Arch', expectedRevisionNumber: 0 })
    store.saveDocument({ projectNodeId: projA, docType: 'DECISIONS.md', content: 'Dec', expectedRevisionNumber: 0 })
    store.saveDocument({ projectNodeId: projB, docType: 'PROGRESS.md', content: 'Prog B', expectedRevisionNumber: 0 })

    const listA = store.listDocuments({ projectNodeId: projA })
    expect(listA).toHaveLength(3)
    expect(listA.map((d) => d.docType)).toEqual(['ARCHITECTURE.md', 'DECISIONS.md', 'PROJECT.md'])

    const listB = store.listDocuments({ projectNodeId: projB })
    expect(listB).toHaveLength(1)
    expect(listB[0].docType).toBe('PROGRESS.md')
  })

  // ─── SCENARIO 27: LIST REVISIONS ORDERING AND PAGINATION ───────────────────
  it('Scenario 27: List Revisions Ordering and Pagination (revision_number DESC with limit & offset)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store)

    const doc = store.saveDocument({
      projectNodeId: projId,
      docType: 'PROGRESS.md',
      content: 'Revision 1',
      expectedRevisionNumber: 0,
    })
    store.saveDocument({
      projectNodeId: projId,
      docType: 'PROGRESS.md',
      content: 'Revision 2',
      expectedRevisionNumber: 1,
    })
    store.saveDocument({
      projectNodeId: projId,
      docType: 'PROGRESS.md',
      content: 'Revision 3',
      expectedRevisionNumber: 2,
    })

    const page1 = store.listRevisions({
      projectNodeId: projId,
      documentId: doc.id,
      limit: 2,
      offset: 0,
    })
    expect(page1).toHaveLength(2)
    expect(page1.map((r) => r.revisionNumber)).toEqual([3, 2])

    const page2 = store.listRevisions({
      projectNodeId: projId,
      documentId: doc.id,
      limit: 2,
      offset: 2,
    })
    expect(page2).toHaveLength(1)
    expect(page2[0].revisionNumber).toBe(1)
  })

  // ─── SCENARIO 28: PROJECTMEMORYVAULTSERVICE CONTRACT DELEGATION ────────────
  it('Scenario 28: ProjectMemoryVaultService Contract Delegation (Async methods delegate to store)', async () => {
    store = new IdeasVaultStore(tempDir)
    const service = new ProjectMemoryVaultService(store)
    const projId = createProjectRoot(store, 'Service Test Project')

    // 1. saveDocument
    const doc = await service.saveDocument({
      projectNodeId: projId,
      docType: 'PROJECT.md',
      content: '# Initial Project Spec',
      expectedRevisionNumber: 0,
    })
    expect(doc.currentRevision).toBe(1)

    // 2. getDocument
    const fetched = await service.getDocument({
      projectNodeId: projId,
      docType: 'PROJECT.md',
    })
    expect(fetched).not.toBeNull()
    expect(fetched!.id).toBe(doc.id)

    // 3. listDocuments
    const docs = await service.listDocuments({ projectNodeId: projId })
    expect(docs).toHaveLength(1)

    // 4. listRevisions
    const revs = await service.listRevisions({ projectNodeId: projId, documentId: doc.id })
    expect(revs).toHaveLength(1)

    // 5. getRevision
    const rev = await service.getRevision({ projectNodeId: projId, revisionId: revs[0].revisionId })
    expect(rev).not.toBeNull()
    expect(rev!.revisionNumber).toBe(1)

    // 6. restoreRevision
    await service.saveDocument({
      projectNodeId: projId,
      docType: 'PROJECT.md',
      content: '# Modified Project Spec',
      expectedRevisionNumber: 1,
    })
    const restored = await service.restoreRevision({
      projectNodeId: projId,
      documentId: doc.id,
      sourceRevisionNumber: 1,
      expectedCurrentRevisionNumber: 2,
      reason: 'Revert to original spec',
    })
    expect(restored.currentRevision).toBe(3)
    expect(restored.currentContent).toBe('# Initial Project Spec')
  })

  // ─── SCENARIO 29: SERVICE-LEVEL RESTART PERSISTENCE ────────────────────────
  it('Scenario 29: Service-Level Restart Persistence (store.close() -> new IdeasVaultStore -> complete verification)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store, 'Persistent Studio Project')

    const rev1 = store.saveDocument({
      projectNodeId: projId,
      docType: 'PROJECT.md',
      content: '# Project Alpha\nInitial architecture specification.',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
      changeSummary: 'Initial document creation',
    })

    const rev2 = store.saveDocument({
      projectNodeId: projId,
      docType: 'PROJECT.md',
      content: '# Project Alpha\nUpdated architecture specification with subsystem details.',
      expectedRevisionNumber: 1,
      authorType: 'AI_ACCEPTED',
      authorId: 'claude-3-opus',
      changeSummary: 'Add subsystem details',
    })

    const docId = rev2.id
    const rev1Sha = rev1.contentSha256
    const rev2Sha = rev2.contentSha256
    const rev2Content = rev2.currentContent

    // Close the original store instance
    store.close()
    store = null

    // Reopen store from the same persisted SQLite directory
    const store2 = new IdeasVaultStore(tempDir)
    store = store2

    // 1. Verify getDocument returns exact persisted document
    const reloadedDoc = store2.getDocument({ projectNodeId: projId, docType: 'PROJECT.md' })
    expect(reloadedDoc).not.toBeNull()
    expect(reloadedDoc!.id).toBe(docId)
    expect(reloadedDoc!.projectNodeId).toBe(projId)
    expect(reloadedDoc!.docType).toBe('PROJECT.md')
    expect(reloadedDoc!.title).toBe('PROJECT.md')
    expect(reloadedDoc!.currentRevision).toBe(2)
    expect(reloadedDoc!.currentContent).toBe(rev2Content)
    expect(reloadedDoc!.contentSha256).toBe(rev2Sha)
    expect(reloadedDoc!.lastModifiedBy).toBe('AI_SUGGESTION_ACCEPTED')

    // 2. Verify listRevisions returns all revisions in descending order
    const reloadedRevs = store2.listRevisions({ projectNodeId: projId, documentId: docId })
    expect(reloadedRevs).toHaveLength(2)

    expect(reloadedRevs[0].revisionNumber).toBe(2)
    expect(reloadedRevs[0].contentSha256).toBe(rev2Sha)
    expect(reloadedRevs[0].authorType).toBe('AI_ACCEPTED')
    expect(reloadedRevs[0].authorIdentity).toBe('claude-3-opus')
    expect(reloadedRevs[0].changeSummary).toBe('Add subsystem details')
    expect(reloadedRevs[0].diffFromPrevious).not.toBeNull()

    expect(reloadedRevs[1].revisionNumber).toBe(1)
    expect(reloadedRevs[1].contentSha256).toBe(rev1Sha)
    expect(reloadedRevs[1].authorType).toBe('OWNER')
    expect(reloadedRevs[1].changeSummary).toBe('Initial document creation')
    expect(reloadedRevs[1].diffFromPrevious).toBeNull()

    // 3. Verify getRevision fetches individual revisions accurately
    const fetchedRev2 = store2.getRevision({ projectNodeId: projId, revisionId: reloadedRevs[0].revisionId })
    expect(fetchedRev2).not.toBeNull()
    expect(fetchedRev2!.content).toBe(rev2Content)

    const fetchedRev1 = store2.getRevision({ projectNodeId: projId, revisionId: reloadedRevs[1].revisionId })
    expect(fetchedRev1).not.toBeNull()
    expect(fetchedRev1!.content).toBe('# Project Alpha\nInitial architecture specification.')

    // 4. Verify listDocuments
    const docList = store2.listDocuments({ projectNodeId: projId })
    expect(docList).toHaveLength(1)
    expect(docList[0].id).toBe(docId)

    // 5. Verify subsequent writes after restart increment correctly
    const rev3 = store2.saveDocument({
      projectNodeId: projId,
      docType: 'PROJECT.md',
      content: '# Project Alpha\nRevision 3 after restart.',
      expectedRevisionNumber: 2,
      authorType: 'OWNER',
    })
    expect(rev3.currentRevision).toBe(3)
  })

  // ─── SCENARIO 30: TRANSACTION BOUNDARY VERIFICATION FOR PROJECT ELIGIBILITY 
  it('Scenario 30: Transaction Boundary Verification for Project Eligibility (Validations inside write transaction, clean rollback on failure)', () => {
    store = new IdeasVaultStore(tempDir)
    const projId = createProjectRoot(store, 'Tx Boundary Project')

    // 1. Verify validateCanonicalProjectRoot executes inside transaction during saveDocument
    let inTxDuringSave = false
    const originalValidate = (store as any).validateCanonicalProjectRoot.bind(store)
    const saveSpy = vi.spyOn(store as any, 'validateCanonicalProjectRoot').mockImplementation((...args: any[]) => {
      inTxDuringSave = store!.getTransactionRunner().isInTransaction()
      return originalValidate(...args)
    })

    const doc = store.saveDocument({
      projectNodeId: projId,
      docType: 'PROJECT.md',
      content: 'Revision 1 initial',
      expectedRevisionNumber: 0,
    })
    expect(inTxDuringSave).toBe(true)
    expect(store.getTransactionRunner().isInTransaction()).toBe(false)
    saveSpy.mockRestore()

    // 2. Verify validateCanonicalProjectRoot executes inside transaction during restoreRevision
    store.saveDocument({
      projectNodeId: projId,
      docType: 'PROJECT.md',
      content: 'Revision 2 modified',
      expectedRevisionNumber: 1,
    })

    let inTxDuringRestore = false
    const restoreSpy = vi.spyOn(store as any, 'validateCanonicalProjectRoot').mockImplementation((...args: any[]) => {
      inTxDuringRestore = store!.getTransactionRunner().isInTransaction()
      return originalValidate(...args)
    })

    store.restoreRevision({
      projectNodeId: projId,
      documentId: doc.id,
      sourceRevisionNumber: 1,
      expectedCurrentRevisionNumber: 2,
    })
    expect(inTxDuringRestore).toBe(true)
    expect(store.getTransactionRunner().isInTransaction()).toBe(false)
    restoreSpy.mockRestore()

    // 3. Verify rollback on invalid project node write (0 rows inserted, clean state)
    const docCountBeforeInvalid = (store.getDatabase().prepare('SELECT COUNT(*) as count FROM project_vault_documents;').get() as any).count
    const revCountBeforeInvalid = (store.getDatabase().prepare('SELECT COUNT(*) as count FROM project_vault_revisions;').get() as any).count

    expect(() => {
      store!.saveDocument({
        projectNodeId: 'non-existent-proj-id',
        docType: 'PROJECT.md',
        content: 'Invalid project write',
        expectedRevisionNumber: 0,
      })
    }).toThrow(VaultError)

    expect(store.getTransactionRunner().isInTransaction()).toBe(false)
    expect(store.getTransactionRunner().isPoisoned()).toBe(false)

    const docCountAfterInvalid = (store.getDatabase().prepare('SELECT COUNT(*) as count FROM project_vault_documents;').get() as any).count
    const revCountAfterInvalid = (store.getDatabase().prepare('SELECT COUNT(*) as count FROM project_vault_revisions;').get() as any).count
    expect(docCountAfterInvalid).toBe(docCountBeforeInvalid)
    expect(revCountAfterInvalid).toBe(revCountBeforeInvalid)

    // 4. Verify rollback on archived project write (0 rows inserted/modified, clean state)
    const archivedProjId = createProjectRoot(store, 'Archived Proj')
    store.archiveWorkspaceNode(archivedProjId, true)

    expect(() => {
      store!.saveDocument({
        projectNodeId: archivedProjId,
        docType: 'PROJECT.md',
        content: 'Archived project write',
        expectedRevisionNumber: 0,
      })
    }).toThrow(VaultError)

    expect(store.getTransactionRunner().isInTransaction()).toBe(false)
    expect(store.getTransactionRunner().isPoisoned()).toBe(false)

    // 5. Verify rollback on archived project restoreRevision (0 revisions inserted, clean state)
    const restoreArchivedProjId = createProjectRoot(store, 'Restore Archived Proj')
    const archDoc = store.saveDocument({
      projectNodeId: restoreArchivedProjId,
      docType: 'PROJECT.md',
      content: 'Archived doc rev 1',
      expectedRevisionNumber: 0,
    })
    store.saveDocument({
      projectNodeId: restoreArchivedProjId,
      docType: 'PROJECT.md',
      content: 'Archived doc rev 2',
      expectedRevisionNumber: 1,
    })
    store.archiveWorkspaceNode(restoreArchivedProjId, true)

    const revCountBeforeArchivedRestore = (store.getDatabase().prepare('SELECT COUNT(*) as count FROM project_vault_revisions;').get() as any).count

    expect(() => {
      store!.restoreRevision({
        projectNodeId: restoreArchivedProjId,
        documentId: archDoc.id,
        sourceRevisionNumber: 1,
        expectedCurrentRevisionNumber: 2,
      })
    }).toThrow(VaultError)

    expect(store.getTransactionRunner().isInTransaction()).toBe(false)
    expect(store.getTransactionRunner().isPoisoned()).toBe(false)

    const revCountAfterArchivedRestore = (store.getDatabase().prepare('SELECT COUNT(*) as count FROM project_vault_revisions;').get() as any).count
    expect(revCountAfterArchivedRestore).toBe(revCountBeforeArchivedRestore)
  })

  it('Scenario 31: M3-A1: Schema Initialization & Idempotency for workspace_repositories', () => {
    store = new IdeasVaultStore(tempDir)
    const db = store.getDatabase()

    // 1. Verify workspace_repositories table exists in sqlite_master
    const tableRow = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspace_repositories';")
      .get() as { name?: string } | undefined
    expect(tableRow?.name).toBe('workspace_repositories')

    // 2. Verify table columns
    const columns = db.prepare('PRAGMA table_info(workspace_repositories);').all() as Array<{ name: string; type: string; notnull: number; pk: number }>
    const colNames = columns.map((c) => c.name)
    expect(colNames).toContain('id')
    expect(colNames).toContain('project_node_id')
    expect(colNames).toContain('repo_path')
    expect(colNames).toContain('canonical_root')
    expect(colNames).toContain('git_common_dir')
    expect(colNames).toContain('initial_head_sha')
    expect(colNames).toContain('active_branch')
    expect(colNames).toContain('bound_at')
    expect(colNames).toContain('last_synced_at')

    // 3. Verify indexes exist
    const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'workspace_repositories';").all() as Array<{ name: string }>
    const indexNames = indexes.map((i) => i.name)
    expect(indexNames).toContain('idx_workspace_repos_project')
    expect(indexNames).toContain('idx_workspace_repos_canonical')

    // 4. Verify repeated store initialization is idempotent
    store.close()
    const reopenedStore = new IdeasVaultStore(tempDir)
    store = reopenedStore

    const reopenedTableRow = store.getDatabase()
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspace_repositories';")
      .get() as { name?: string } | undefined
    expect(reopenedTableRow?.name).toBe('workspace_repositories')
  })

  it('Scenario 32: M3-A1: Cascading Project Deletion to workspace_repositories', () => {
    store = new IdeasVaultStore(tempDir)
    const db = store.getDatabase()

    const projId1 = createProjectRoot(store, 'Project 1')
    const projId2 = createProjectRoot(store, 'Project 2')

    // Insert canonical vault doc for project 1
    store.saveDocument({
      projectNodeId: projId1,
      docType: 'PROJECT.md',
      content: 'Project 1 Overview',
      expectedRevisionNumber: 0,
    })

    // Insert canonical vault doc for project 2
    store.saveDocument({
      projectNodeId: projId2,
      docType: 'PROJECT.md',
      content: 'Project 2 Overview',
      expectedRevisionNumber: 0,
    })

    // Insert binding for project 1
    db.prepare(`
      INSERT INTO workspace_repositories (
        id, project_node_id, repo_path, canonical_root, git_common_dir,
        initial_head_sha, active_branch, bound_at, last_synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
    `).run(
      'wrepo_1',
      projId1,
      'C:\\Repos\\Project1',
      'C:\\Repos\\Project1',
      'C:\\Repos\\Project1\\.git',
      '0123456789abcdef0123456789abcdef01234567',
      'main',
      new Date().toISOString(),
      new Date().toISOString()
    )

    // Insert binding for project 2
    db.prepare(`
      INSERT INTO workspace_repositories (
        id, project_node_id, repo_path, canonical_root, git_common_dir,
        initial_head_sha, active_branch, bound_at, last_synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
    `).run(
      'wrepo_2',
      projId2,
      'C:\\Repos\\Project2',
      'C:\\Repos\\Project2',
      'C:\\Repos\\Project2\\.git',
      'fedcba9876543210fedcba9876543210fedcba98',
      'feature',
      new Date().toISOString(),
      new Date().toISOString()
    )

    expect((db.prepare('SELECT COUNT(*) as c FROM workspace_repositories;').get() as any).c).toBe(2)

    // Delete Project 1
    store.deleteWorkspaceNode(projId1, true)

    // Verify binding 1 was CASCADE deleted
    const binding1 = db.prepare('SELECT * FROM workspace_repositories WHERE project_node_id = ?;').get(projId1)
    expect(binding1).toBeUndefined()

    // Verify binding 2 remains intact
    const binding2 = db.prepare('SELECT * FROM workspace_repositories WHERE project_node_id = ?;').get(projId2) as any
    expect(binding2).toBeDefined()
    expect(binding2.id).toBe('wrepo_2')

    // Verify project 2 vault documents remain intact
    const doc2 = store.getDocument({ projectNodeId: projId2, docType: 'PROJECT.md' })
    expect(doc2?.currentContent).toBe('Project 2 Overview')
  })

  it('Scenario 33: M3-A1: Unique Constraint on project_node_id in workspace_repositories', () => {
    store = new IdeasVaultStore(tempDir)
    const db = store.getDatabase()

    const projId = createProjectRoot(store, 'Single Binding Project')

    db.prepare(`
      INSERT INTO workspace_repositories (
        id, project_node_id, repo_path, canonical_root, git_common_dir,
        initial_head_sha, active_branch, bound_at, last_synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
    `).run(
      'wrepo_first',
      projId,
      'C:\\Repos\\MyRepo',
      'C:\\Repos\\MyRepo',
      'C:\\Repos\\MyRepo\\.git',
      '0123456789abcdef0123456789abcdef01234567',
      'main',
      new Date().toISOString(),
      new Date().toISOString()
    )

    // Attempting a second insert with the same project_node_id must throw unique constraint failure
    expect(() => {
      db.prepare(`
        INSERT INTO workspace_repositories (
          id, project_node_id, repo_path, canonical_root, git_common_dir,
          initial_head_sha, active_branch, bound_at, last_synced_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
      `).run(
        'wrepo_second',
        projId,
        'C:\\Repos\\AnotherRepo',
        'C:\\Repos\\AnotherRepo',
        'C:\\Repos\\AnotherRepo\\.git',
        'abcdef0123456789abcdef0123456789abcdef01',
        'dev',
        new Date().toISOString(),
        new Date().toISOString()
      )
    }).toThrow(/UNIQUE constraint failed/i)

    // Original binding remains intact
    const original = db.prepare('SELECT * FROM workspace_repositories WHERE project_node_id = ?;').get(projId) as any
    expect(original.id).toBe('wrepo_first')
    expect(original.repo_path).toBe('C:\\Repos\\MyRepo')
  })
})
