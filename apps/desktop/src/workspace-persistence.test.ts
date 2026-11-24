import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { IdeasVaultStore } from './assistant/ideasVault.js'

describe('Workspace Persistence, Migrations & Safe File References', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-workspace-persist-test-'))
  })

  afterEach(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('preserves pre-existing ideas vault database records across migrations', () => {
    const dbPath = path.join(tempDir, 'ideas-vault.db')
    const rawDb = new DatabaseSync(dbPath)

    // Create legacy table with pre-existing user records
    rawDb.exec(`
      CREATE TABLE ideas_vault (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        original_text TEXT NOT NULL,
        summary TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'general',
        tags_json TEXT NOT NULL DEFAULT '[]',
        persistence_status TEXT NOT NULL
      );
      INSERT INTO ideas_vault (id, title, original_text, created_at, updated_at, persistence_status)
      VALUES ('legacy_note_01', 'Pre-existing Note', 'Original owner content from phase 1', '2026-10-01T00:00:00.000Z', '2026-10-01T00:00:00.000Z', 'PERSISTED');
    `)
    rawDb.close()

    // Initialize modern IdeasVaultStore which executes schema migrations
    const store = new IdeasVaultStore(tempDir)
    const legacyItem = store.getIdea('legacy_note_01')
    expect(legacyItem).not.toBeNull()
    expect(legacyItem?.title).toBe('Pre-existing Note')
    expect(legacyItem?.originalText).toBe('Original owner content from phase 1')

    // Verify workspace_nodes and workspace_file_references tables exist now
    const db = store.getDatabase()
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table';").all() as Array<{ name?: string }>
    const tableNames = new Set(tables.map((t) => String(t.name)))
    expect(tableNames.has('workspace_nodes')).toBe(true)
    expect(tableNames.has('workspace_file_references')).toBe(true)
  })

  it('persists subjects, projects, edits, moves, archives, and restarts across fresh store instances', () => {
    // 1. Initial Launch
    const store1 = new IdeasVaultStore(tempDir)

    // Create a Subject and nested note
    const subjectFolder = store1.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title: 'CS-401 Advanced Algorithms',
    })
    const subjectNote = store1.createWorkspaceNode({
      collection: 'SUBJECT',
      parentId: subjectFolder.id,
      nodeType: 'NOTE',
      title: 'Master Theorem Notes',
      content: '$$T(n) = aT(n/b) + f(n)$$ with polynomial divide-and-conquer steps.',
    })

    // Create a Project and nested document
    const projectFolder = store1.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Telemetry Codex Engine',
    })
    const projectDoc = store1.createWorkspaceNode({
      collection: 'PROJECT',
      parentId: projectFolder.id,
      nodeType: 'DOCUMENT',
      title: 'Architecture Invariants',
      content: '# Invariants\n- Single canonical writer\n- Non-destructive deletion',
    })

    // Edit both documents
    store1.updateWorkspaceNode({
      id: subjectNote.id,
      title: 'Master Theorem & Recurrence Bounds (v2)',
      content: '$$T(n) = aT(n/b) + \\Theta(n^d)$$ Master theorem verified in lecture.',
    })
    store1.updateWorkspaceNode({
      id: projectDoc.id,
      title: 'Architecture Invariants & Precision Chassis',
      content: '# Precision Codex\n- 44px instrument spine\n- Scoped companion context',
    })

    // Create second project folder and move projectDoc into it
    const subModuleFolder = store1.createWorkspaceNode({
      collection: 'PROJECT',
      parentId: projectFolder.id,
      nodeType: 'FOLDER',
      title: 'Subsystems',
    })
    store1.moveWorkspaceNode(projectDoc.id, subModuleFolder.id)

    // Archive a node
    store1.archiveWorkspaceNode(subModuleFolder.id, true)

    // 2. Simulate complete restart by opening a brand new IdeasVaultStore on the same directory
    const store2 = new IdeasVaultStore(tempDir)

    // Verify Subject and Note
    const restoredFolder = store2.getWorkspaceNode(subjectFolder.id)
    expect(restoredFolder).not.toBeNull()
    expect(restoredFolder?.title).toBe('CS-401 Advanced Algorithms')
    expect(restoredFolder?.nodeType).toBe('FOLDER')

    const restoredNote = store2.getWorkspaceNode(subjectNote.id)
    expect(restoredNote).not.toBeNull()
    expect(restoredNote?.parentId).toBe(subjectFolder.id)
    expect(restoredNote?.title).toBe('Master Theorem & Recurrence Bounds (v2)')
    expect(restoredNote?.content).toContain('\\Theta(n^d)')

    // Verify Project, SubModule, and Doc moves
    const restoredProjFolder = store2.getWorkspaceNode(projectFolder.id)
    expect(restoredProjFolder).not.toBeNull()

    const restoredSubModule = store2.getWorkspaceNode(subModuleFolder.id)
    expect(restoredSubModule).not.toBeNull()
    expect(restoredSubModule?.isArchived).toBe(true)

    const restoredDoc = store2.getWorkspaceNode(projectDoc.id)
    expect(restoredDoc).not.toBeNull()
    expect(restoredDoc?.parentId).toBe(subModuleFolder.id)
    expect(restoredDoc?.isArchived).toBe(true) // cascaded archive
    expect(restoredDoc?.title).toBe('Architecture Invariants & Precision Chassis')
  })

  it('safely links, verifies, and relinks Windows file references without altering host files', () => {
    const store = new IdeasVaultStore(tempDir)

    // Create a real host file in temp directory
    const sampleFilePath = path.join(tempDir, 'algorithms-syllabus.pdf')
    fs.writeFileSync(sampleFilePath, 'PDF-SIMULATION-CONTENT-BYTES-12345', 'utf-8')
    const originalModTime = fs.statSync(sampleFilePath).mtimeMs

    // Link file reference into SUBJECT collection
    const folder = store.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title: 'Syllabus & Course Info',
    })

    const linkResult = store.createFileReference({
      collection: 'SUBJECT',
      parentId: folder.id,
      targetPath: sampleFilePath,
      displayName: 'Algorithms Syllabus (PDF)',
    })

    expect(linkResult.node.id).toBeDefined()
    expect(linkResult.node.nodeType).toBe('FILE_REF')
    expect(linkResult.node.title).toBe('Algorithms Syllabus (PDF)')
    expect(linkResult.reference.existsOnDisk).toBe(true)
    expect(linkResult.reference.isDirectory).toBe(false)
    expect(linkResult.reference.fileSizeBytes).toBeGreaterThan(0)
    expect(linkResult.reference.mimeHint).toBe('.pdf')

    // INVARIANT: Host file must NOT be modified or touched
    expect(fs.statSync(sampleFilePath).mtimeMs).toBe(originalModTime)
    expect(fs.readFileSync(sampleFilePath, 'utf-8')).toBe('PDF-SIMULATION-CONTENT-BYTES-12345')

    // Verify reference
    const verifiedRef = store.verifyFileReference(linkResult.node.id)
    expect(verifiedRef).not.toBeNull()
    expect(verifiedRef?.existsOnDisk).toBe(true)

    // Simulate moved/deleted host file
    fs.unlinkSync(sampleFilePath)
    const missingRef = store.verifyFileReference(linkResult.node.id)
    expect(missingRef?.existsOnDisk).toBe(false)

    // Relink reference to a new host path
    const newFilePath = path.join(tempDir, 'algorithms-syllabus-v2.pdf')
    fs.writeFileSync(newFilePath, 'PDF-V2-CONTENT-BYTES', 'utf-8')

    const relinkedRef = store.relinkFileReference(linkResult.node.id, newFilePath)
    expect(relinkedRef.existsOnDisk).toBe(true)
    expect(relinkedRef.targetPath).toBe(newFilePath)

    // Safe deletion: delete database record, verify host file remains untouched!
    store.deleteWorkspaceNode(linkResult.node.id, true)
    expect(store.getWorkspaceNode(linkResult.node.id)).toBeNull()
    expect(store.getFileReference(linkResult.node.id)).toBeNull()
    expect(fs.existsSync(newFilePath)).toBe(true)
  })

  it('resolves verified workspace context on the backend and rejects stale/spoofed context', () => {
    const store = new IdeasVaultStore(tempDir)

    const folder = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Codex Core',
    })
    const doc = store.createWorkspaceNode({
      collection: 'PROJECT',
      parentId: folder.id,
      nodeType: 'DOCUMENT',
      title: 'Database Security Contract',
      content: 'Backend verifies all scoped workspace context by node ID.',
    })

    // Resolve context for existing document
    const ctx = store.resolveWorkspaceContext(doc.id)
    expect(ctx).not.toBeNull()
    expect(ctx?.verified).toBe(true)
    expect(ctx?.collectionType).toBe('PROJECT')
    expect(ctx?.collectionName).toBe('Codex Core')
    expect(ctx?.documentTitle).toBe('Database Security Contract')
    expect(ctx?.persistedContent).toBe('Backend verifies all scoped workspace context by node ID.')

    // Reject non-existent or spoofed ID
    const invalidCtx = store.resolveWorkspaceContext('spoofed_fake_id_123')
    expect(invalidCtx).toBeNull()

    // Archive node -> resolves to null (prevents stale context)
    store.archiveWorkspaceNode(doc.id, true)
    const archivedCtx = store.resolveWorkspaceContext(doc.id)
    expect(archivedCtx).toBeNull()

    // Unarchive node -> resolves again
    store.archiveWorkspaceNode(doc.id, false)
    const restoredCtx = store.resolveWorkspaceContext(doc.id)
    expect(restoredCtx).not.toBeNull()

    // Delete node -> resolves to null
    store.deleteWorkspaceNode(doc.id, true)
    const deletedCtx = store.resolveWorkspaceContext(doc.id)
    expect(deletedCtx).toBeNull()
  })
})
