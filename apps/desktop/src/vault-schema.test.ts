import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import {
  IdeasVaultStore,
  CANONICAL_VAULT_DOC_TYPES,
  type CanonicalVaultDocType,
} from './assistant/ideasVault.js'

describe('M1-A1: Additive Project Memory Vault Schema & Isolated Migration Suite', () => {
  let tempDir: string
  let store: IdeasVaultStore | null = null

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-vault-schema-test-'))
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

  // ─── TEST 1: FRESH INITIALIZATION ──────────────────────────────────────────
  it('1. Fresh initialization creates both Vault tables with exact columns, constraints, WAL mode, and foreign keys', () => {
    store = new IdeasVaultStore(tempDir)
    const db = store.getDatabase()

    // 1. Verify PRAGMAs
    const journalMode = (db.prepare('PRAGMA journal_mode;').get() as any)?.journal_mode
    expect(journalMode).toBe('wal')

    const foreignKeys = (db.prepare('PRAGMA foreign_keys;').get() as any)?.foreign_keys
    expect(foreignKeys).toBe(1)

    // 2. Verify tables exist
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table';")
      .all() as Array<{ name?: string }>
    const tableNames = new Set(tables.map((t) => String(t.name)))

    expect(tableNames.has('project_vault_documents')).toBe(true)
    expect(tableNames.has('project_vault_revisions')).toBe(true)
    expect(tableNames.has('workspace_nodes')).toBe(true)
    expect(tableNames.has('workspace_file_references')).toBe(true)
    expect(tableNames.has('ideas_vault')).toBe(true)

    // 3. Verify project_vault_documents columns
    const docCols = db.prepare('PRAGMA table_info(project_vault_documents);').all() as Array<{
      name?: string
      type?: string
      notnull?: number
      pk?: number
    }>
    const docColMap = new Map(docCols.map((c) => [c.name, c]))

    expect(docColMap.has('id')).toBe(true)
    expect(docColMap.get('id')?.pk).toBe(1)
    expect(docColMap.has('project_node_id')).toBe(true)
    expect(docColMap.get('project_node_id')?.notnull).toBe(1)
    expect(docColMap.has('doc_type')).toBe(true)
    expect(docColMap.get('doc_type')?.notnull).toBe(1)
    expect(docColMap.has('current_revision')).toBe(true)
    expect(docColMap.has('current_content')).toBe(true)
    expect(docColMap.has('content_sha256')).toBe(true)
    expect(docColMap.has('last_modified_by')).toBe(true)
    expect(docColMap.has('created_at')).toBe(true)
    expect(docColMap.has('updated_at')).toBe(true)

    // 4. Verify project_vault_revisions columns
    const revCols = db.prepare('PRAGMA table_info(project_vault_revisions);').all() as Array<{
      name?: string
      type?: string
      notnull?: number
      pk?: number
    }>
    const revColMap = new Map(revCols.map((c) => [c.name, c]))

    expect(revColMap.has('revision_id')).toBe(true)
    expect(revColMap.get('revision_id')?.pk).toBe(1)
    expect(revColMap.has('document_id')).toBe(true)
    expect(revColMap.get('document_id')?.notnull).toBe(1)
    expect(revColMap.has('project_node_id')).toBe(true)
    expect(revColMap.get('project_node_id')?.notnull).toBe(1)
    expect(revColMap.has('revision_number')).toBe(true)
    expect(revColMap.has('content')).toBe(true)
    expect(revColMap.has('content_sha256')).toBe(true)
    expect(revColMap.has('created_at')).toBe(true)

    // 5. Verify both tables are initially empty
    const docCount = (
      db.prepare('SELECT COUNT(*) as cnt FROM project_vault_documents;').get() as any
    )?.cnt
    const revCount = (
      db.prepare('SELECT COUNT(*) as cnt FROM project_vault_revisions;').get() as any
    )?.cnt
    expect(docCount).toBe(0)
    expect(revCount).toBe(0)

    // 6. Verify SQLite integrity
    const integrity = (db.prepare('PRAGMA integrity_check;').get() as any)?.integrity_check
    expect(integrity).toBe('ok')
  })

  // ─── TEST 2: LEGACY DATABASE PRESERVATION ──────────────────────────────────
  it('2. Preserves all pre-existing records across legacy schema upgrade with zero loss or corruption', () => {
    const dbPath = path.join(tempDir, 'ideas-vault.db')
    const rawDb = new DatabaseSync(dbPath)

    // Create authentic pre-M1 schema
    rawDb.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA journal_mode = WAL;

      CREATE TABLE ideas_vault (
        id TEXT PRIMARY KEY,
        collection TEXT NOT NULL DEFAULT 'IDEA',
        title TEXT NOT NULL,
        original_text TEXT NOT NULL,
        summary TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'general',
        tags_json TEXT NOT NULL DEFAULT '[]',
        persistence_status TEXT NOT NULL,
        subject TEXT,
        topic TEXT,
        task_status TEXT,
        completed INTEGER NOT NULL DEFAULT 0,
        due_date TEXT,
        completed_at TEXT,
        project_id TEXT
      );

      CREATE TABLE knowledge_links (
        link_id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL,
        target_id TEXT NOT NULL,
        relationship TEXT NOT NULL DEFAULT 'related',
        created_at TEXT NOT NULL
      );

      CREATE TABLE workspace_nodes (
        id TEXT PRIMARY KEY,
        collection TEXT NOT NULL CHECK (collection IN ('SUBJECT', 'PROJECT')),
        parent_id TEXT REFERENCES workspace_nodes(id) ON DELETE CASCADE,
        node_type TEXT NOT NULL CHECK (node_type IN ('FOLDER', 'NOTE', 'DOCUMENT', 'FILE_REF', 'QUIZ', 'FLASHCARD_DECK', 'TASK_LIST')),
        title TEXT NOT NULL,
        content TEXT NOT NULL DEFAULT '',
        metadata_json TEXT NOT NULL DEFAULT '{}',
        is_archived INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE workspace_file_references (
        id TEXT PRIMARY KEY,
        node_id TEXT NOT NULL REFERENCES workspace_nodes(id) ON DELETE CASCADE,
        target_path TEXT NOT NULL,
        display_name TEXT NOT NULL,
        file_size_bytes INTEGER,
        is_directory INTEGER NOT NULL DEFAULT 0,
        mime_hint TEXT,
        exists_on_disk INTEGER NOT NULL DEFAULT 1,
        last_verified_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `)

    // Populate representative pre-M1 records
    rawDb.exec(`
      INSERT INTO ideas_vault (id, collection, title, original_text, summary, created_at, updated_at, persistence_status)
      VALUES 
        ('idea_pre_01', 'IDEA', 'Pre-existing Idea 1', 'Owner raw transcript for physics simulator', 'Summary of physics', '2026-10-01T10:00:00Z', '2026-10-01T10:00:00Z', 'PERSISTED'),
        ('note_pre_02', 'STUDY_NOTE', 'Algorithms Lecture 4', 'Notes on AVL tree balancing', 'AVL trees', '2026-10-02T11:00:00Z', '2026-10-02T11:00:00Z', 'PERSISTED');

      INSERT INTO workspace_nodes (id, collection, parent_id, node_type, title, content, created_at, updated_at)
      VALUES 
        ('proj_compiler_root', 'PROJECT', NULL, 'FOLDER', 'Compiler Engine', '', '2026-10-03T12:00:00Z', '2026-10-03T12:00:00Z'),
        ('proj_compiler_doc', 'PROJECT', 'proj_compiler_root', 'DOCUMENT', 'AST Specification', '# AST Design\nBinary tree parser nodes', '2026-10-03T12:05:00Z', '2026-10-03T12:05:00Z'),
        ('subj_cs401_root', 'SUBJECT', NULL, 'FOLDER', 'CS-401 Algorithms', '', '2026-10-04T08:00:00Z', '2026-10-04T08:00:00Z');

      INSERT INTO workspace_file_references (id, node_id, target_path, display_name, file_size_bytes, exists_on_disk, last_verified_at, created_at, updated_at)
      VALUES 
        ('fref_01', 'proj_compiler_doc', 'C:\\repos\\compiler\\ast.ts', 'ast.ts', 4096, 1, '2026-10-05T09:00:00Z', '2026-10-05T09:00:00Z', '2026-10-05T09:00:00Z');
    `)
    rawDb.close()

    // Initialize modern IdeasVaultStore over pre-existing database
    store = new IdeasVaultStore(tempDir)
    const db = store.getDatabase()

    // 1. Verify pre-existing records survived intact
    const legacyIdea = store.getIdea('idea_pre_01')
    expect(legacyIdea).not.toBeNull()
    expect(legacyIdea?.title).toBe('Pre-existing Idea 1')
    expect(legacyIdea?.originalText).toBe('Owner raw transcript for physics simulator')

    const legacyNote = store.getIdea('note_pre_02')
    expect(legacyNote).not.toBeNull()
    expect(legacyNote?.title).toBe('Algorithms Lecture 4')

    const projRoot = store.getWorkspaceNode('proj_compiler_root')
    expect(projRoot).not.toBeNull()
    expect(projRoot?.title).toBe('Compiler Engine')

    const projDoc = store.getWorkspaceNode('proj_compiler_doc')
    expect(projDoc).not.toBeNull()
    expect(projDoc?.parentId).toBe('proj_compiler_root')
    expect(projDoc?.content).toContain('# AST Design')

    const fileRef = store.getFileReference('proj_compiler_doc')
    expect(fileRef).not.toBeNull()
    expect(fileRef?.targetPath).toBe('C:\\repos\\compiler\\ast.ts')

    // 2. Verify new Vault tables exist and are empty
    const docCount = (
      db.prepare('SELECT COUNT(*) as cnt FROM project_vault_documents;').get() as any
    )?.cnt
    const revCount = (
      db.prepare('SELECT COUNT(*) as cnt FROM project_vault_revisions;').get() as any
    )?.cnt
    expect(docCount).toBe(0)
    expect(revCount).toBe(0)

    // 3. Verify SQLite integrity and foreign key checks
    const integrity = (db.prepare('PRAGMA integrity_check;').get() as any)?.integrity_check
    expect(integrity).toBe('ok')

    const fkCheck = db.prepare('PRAGMA foreign_key_check;').all()
    expect(fkCheck.length).toBe(0)
  })

  // ─── TEST 3: IDEMPOTENCY ───────────────────────────────────────────────────
  it('3. Repeated store initialization is strictly idempotent with zero schema churn or data loss', () => {
    // 1. Initial creation
    store = new IdeasVaultStore(tempDir)
    const projectFolder = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Neural Engine',
    })

    const db1 = store.getDatabase()
    db1.prepare(`
      INSERT INTO project_vault_documents (
        id, project_node_id, doc_type, title, current_content, current_revision, content_sha256, created_at, updated_at
      ) VALUES (
        'doc_neural_01', '${projectFolder.id}', 'PROJECT.md', 'Project Overview', '# Neural Engine', 1, 'sha_hash_1', '2026-10-16T12:00:00Z', '2026-10-16T12:00:00Z'
      );
    `).run()

    db1.prepare(`
      INSERT INTO project_vault_revisions (
        revision_id, document_id, project_node_id, revision_number, content, content_sha256, change_summary, created_at
      ) VALUES (
        'rev_neural_01', 'doc_neural_01', '${projectFolder.id}', 1, '# Neural Engine', 'sha_hash_1', 'Initial commit', '2026-10-16T12:00:00Z'
      );
    `).run()

    store.close()
    store = null

    // 2. Second launch (idempotency check)
    const store2 = new IdeasVaultStore(tempDir)
    const db2 = store2.getDatabase()

    const docRow = db2
      .prepare('SELECT * FROM project_vault_documents WHERE id = ?;')
      .get('doc_neural_01') as any
    expect(docRow).toBeDefined()
    expect(docRow.title).toBe('Project Overview')
    expect(docRow.current_revision).toBe(1)

    const revRow = db2
      .prepare('SELECT * FROM project_vault_revisions WHERE revision_id = ?;')
      .get('rev_neural_01') as any
    expect(revRow).toBeDefined()
    expect(revRow.content).toBe('# Neural Engine')

    store2.close()

    // 3. Third launch (repeated idempotency check)
    const store3 = new IdeasVaultStore(tempDir)
    const db3 = store3.getDatabase()
    const integrity = (db3.prepare('PRAGMA integrity_check;').get() as any)?.integrity_check
    expect(integrity).toBe('ok')
    store3.close()
  })

  // ─── TEST 4: CANONICAL DOCUMENT UNIQUENESS ─────────────────────────────────
  it('4. Enforces canonical document uniqueness per (project_node_id, doc_type)', () => {
    store = new IdeasVaultStore(tempDir)
    const p1 = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Project Alpha',
    })
    const p2 = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Project Beta',
    })
    const db = store.getDatabase()

    // Insert first document: p1 + PROJECT.md
    db.prepare(`
      INSERT INTO project_vault_documents (
        id, project_node_id, doc_type, title, current_content, current_revision, content_sha256, created_at, updated_at
      ) VALUES ('doc_p1_proj', '${p1.id}', 'PROJECT.md', 'Alpha Project', '', 0, '', '2026-10-16T00:00:00Z', '2026-10-16T00:00:00Z');
    `).run()

    // Attempt duplicate (p1 + PROJECT.md) -> MUST FAIL
    expect(() => {
      db.prepare(`
        INSERT INTO project_vault_documents (
          id, project_node_id, doc_type, title, current_content, current_revision, content_sha256, created_at, updated_at
        ) VALUES ('doc_p1_proj_duplicate', '${p1.id}', 'PROJECT.md', 'Duplicate Alpha', '', 0, '', '2026-10-16T00:00:00Z', '2026-10-16T00:00:00Z');
      `).run()
    }).toThrow(/UNIQUE constraint failed/i)

    // Different doc_type in same project -> SUCCEEDS
    expect(() => {
      db.prepare(`
        INSERT INTO project_vault_documents (
          id, project_node_id, doc_type, title, current_content, current_revision, content_sha256, created_at, updated_at
        ) VALUES ('doc_p1_arch', '${p1.id}', 'ARCHITECTURE.md', 'Alpha Arch', '', 0, '', '2026-10-16T00:00:00Z', '2026-10-16T00:00:00Z');
      `).run()
    }).not.toThrow()

    // Same doc_type in different project -> SUCCEEDS
    expect(() => {
      db.prepare(`
        INSERT INTO project_vault_documents (
          id, project_node_id, doc_type, title, current_content, current_revision, content_sha256, created_at, updated_at
        ) VALUES ('doc_p2_proj', '${p2.id}', 'PROJECT.md', 'Beta Project', '', 0, '', '2026-10-16T00:00:00Z', '2026-10-16T00:00:00Z');
      `).run()
    }).not.toThrow()
  })

  // ─── TEST 5: STRICT CANONICAL DOCUMENT TYPES ───────────────────────────────
  it('5. Strictly accepts all 7 canonical filename values and rejects all 7 non-filename aliases & invalid types', () => {
    store = new IdeasVaultStore(tempDir)
    const p1 = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Project Gamma',
    })
    const db = store.getDatabase()

    // 1. All 7 canonical filename types must insert successfully
    for (const docType of CANONICAL_VAULT_DOC_TYPES) {
      const docId = `doc_valid_${docType.replace('.', '_').toLowerCase()}`
      expect(() => {
        db.prepare(`
          INSERT INTO project_vault_documents (
            id, project_node_id, doc_type, title, current_content, current_revision, content_sha256, created_at, updated_at
          ) VALUES (?, ?, ?, ?, '', 0, '', '2026-10-16T00:00:00Z', '2026-10-16T00:00:00Z');
        `).run(docId, p1.id, docType, docType)
      }).not.toThrow()
    }

    // 2. All 7 non-filename aliases MUST be rejected by the CHECK constraint
    const nonFilenameAliases = [
      'PROJECT',
      'ARCHITECTURE',
      'DECISIONS',
      'PROGRESS',
      'NEXT_STEPS',
      'AGENTS',
      'HANDOFF',
    ]
    for (const alias of nonFilenameAliases) {
      expect(() => {
        db.prepare(`
          INSERT INTO project_vault_documents (
            id, project_node_id, doc_type, title, current_content, current_revision, content_sha256, created_at, updated_at
          ) VALUES (?, ?, ?, 'Non-filename alias', '', 0, '', '2026-10-16T00:00:00Z', '2026-10-16T00:00:00Z');
        `).run(`doc_alias_${alias}`, p1.id, alias)
      }).toThrow(/CHECK constraint failed/i)
    }

    // 3. Arbitrary and invalid types MUST also be rejected
    const invalidTypes = [
      'NOTES.txt',
      'TODO.doc',
      'RANDOM',
      '',
      'project.md',
      'architecture',
      'PROJECT.MD',
      'HANDOFF.MD',
    ]
    for (const invalid of invalidTypes) {
      expect(() => {
        db.prepare(`
          INSERT INTO project_vault_documents (
            id, project_node_id, doc_type, title, current_content, current_revision, content_sha256, created_at, updated_at
          ) VALUES (?, ?, ?, 'Invalid', '', 0, '', '2026-10-16T00:00:00Z', '2026-10-16T00:00:00Z');
        `).run(`doc_inv_${invalid || 'empty'}`, p1.id, invalid)
      }).toThrow(/CHECK constraint failed/i)
    }

    // 4. Integrity and foreign keys must be completely clean
    expect((db.prepare('PRAGMA integrity_check;').get() as any)?.integrity_check).toBe('ok')
    expect(db.prepare('PRAGMA foreign_key_check;').all().length).toBe(0)
  })

  // ─── TEST 6: COMPOSITE FOREIGN-KEY ISOLATION ──────────────────────────────
  it('6. Composite foreign key strictly rejects cross-project revision references', () => {
    store = new IdeasVaultStore(tempDir)
    const pA = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Project A',
    })
    const pB = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Project B',
    })
    const db = store.getDatabase()

    // Create document in Project A
    db.prepare(`
      INSERT INTO project_vault_documents (
        id, project_node_id, doc_type, title, current_content, current_revision, content_sha256, created_at, updated_at
      ) VALUES ('doc_A_proj', '${pA.id}', 'PROJECT.md', 'Doc A', '', 0, '', '2026-10-16T00:00:00Z', '2026-10-16T00:00:00Z');
    `).run()

    // Valid revision under (doc_A_proj, pA.id) -> SUCCEEDS
    expect(() => {
      db.prepare(`
        INSERT INTO project_vault_revisions (
          revision_id, document_id, project_node_id, revision_number, content, content_sha256, change_summary, created_at
        ) VALUES ('rev_valid_1', 'doc_A_proj', '${pA.id}', 1, 'Valid content', 'hash1', 'initial', '2026-10-16T00:00:00Z');
      `).run()
    }).not.toThrow()

    // Cross-project attack: Revision referencing doc_A_proj but tagged with pB.id -> MUST FAIL!
    expect(() => {
      db.prepare(`
        INSERT INTO project_vault_revisions (
          revision_id, document_id, project_node_id, revision_number, content, content_sha256, change_summary, created_at
        ) VALUES ('rev_attack_01', 'doc_A_proj', '${pB.id}', 2, 'Injected content', 'hash2', 'exploit', '2026-10-16T00:00:00Z');
      `).run()
    }).toThrow(/FOREIGN KEY constraint failed/i)

    // Non-existent document ID -> MUST FAIL
    expect(() => {
      db.prepare(`
        INSERT INTO project_vault_revisions (
          revision_id, document_id, project_node_id, revision_number, content, content_sha256, change_summary, created_at
        ) VALUES ('rev_bad_doc', 'doc_non_existent', '${pA.id}', 1, 'Content', 'hash', '', '2026-10-16T00:00:00Z');
      `).run()
    }).toThrow(/FOREIGN KEY constraint failed/i)

    // Non-existent project ID -> MUST FAIL
    expect(() => {
      db.prepare(`
        INSERT INTO project_vault_revisions (
          revision_id, document_id, project_node_id, revision_number, content, content_sha256, change_summary, created_at
        ) VALUES ('rev_bad_proj', 'doc_A_proj', 'proj_non_existent', 2, 'Content', 'hash', '', '2026-10-16T00:00:00Z');
      `).run()
    }).toThrow(/FOREIGN KEY constraint failed/i)
  })

  // ─── TEST 7: CASCADE BEHAVIOR ──────────────────────────────────────────────
  it('7. Cascades deletion cleanly from document to revisions, and from workspace project node to documents and revisions', () => {
    store = new IdeasVaultStore(tempDir)
    const p1 = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Cascade Test Project',
    })
    const db = store.getDatabase()

    // 1. Create document 1 with 2 revisions
    db.prepare(`
      INSERT INTO project_vault_documents (
        id, project_node_id, doc_type, title, current_content, current_revision, content_sha256, created_at, updated_at
      ) VALUES ('doc_casc_1', '${p1.id}', 'PROJECT.md', 'Doc 1', 'Content 1', 2, 'hash1', '2026-10-16T00:00:00Z', '2026-10-16T00:00:00Z');
    `).run()

    db.prepare(`
      INSERT INTO project_vault_revisions (
        revision_id, document_id, project_node_id, revision_number, content, content_sha256, change_summary, created_at
      ) VALUES 
        ('rev_casc_1', 'doc_casc_1', '${p1.id}', 1, 'Rev 1', 'h1', '', '2026-10-16T00:00:00Z'),
        ('rev_casc_2', 'doc_casc_1', '${p1.id}', 2, 'Rev 2', 'h2', '', '2026-10-16T00:00:00Z');
    `).run()

    // 2. Create document 2 with 1 revision under the same project
    db.prepare(`
      INSERT INTO project_vault_documents (
        id, project_node_id, doc_type, title, current_content, current_revision, content_sha256, created_at, updated_at
      ) VALUES ('doc_casc_2', '${p1.id}', 'ARCHITECTURE.md', 'Doc 2', 'Content 2', 1, 'hash2', '2026-10-16T00:00:00Z', '2026-10-16T00:00:00Z');
    `).run()

    db.prepare(`
      INSERT INTO project_vault_revisions (
        revision_id, document_id, project_node_id, revision_number, content, content_sha256, change_summary, created_at
      ) VALUES ('rev_casc_3', 'doc_casc_2', '${p1.id}', 1, 'Rev 3', 'h3', '', '2026-10-16T00:00:00Z');
    `).run()

    expect(
      (db.prepare('SELECT COUNT(*) as c FROM project_vault_documents;').get() as any).c
    ).toBe(2)
    expect(
      (db.prepare('SELECT COUNT(*) as c FROM project_vault_revisions;').get() as any).c
    ).toBe(3)

    // 3. Delete document 1 directly -> Revisions 1 and 2 must cascade delete, revision 3 remains
    db.prepare("DELETE FROM project_vault_documents WHERE id = 'doc_casc_1';").run()

    expect(
      (db.prepare('SELECT COUNT(*) as c FROM project_vault_documents;').get() as any).c
    ).toBe(1)
    expect(
      (db.prepare('SELECT COUNT(*) as c FROM project_vault_revisions;').get() as any).c
    ).toBe(1)
    expect(
      db.prepare('SELECT revision_id FROM project_vault_revisions;').all()[0]?.revision_id
    ).toBe('rev_casc_3')

    // 4. Delete project node from workspace_nodes -> Document 2 and Revision 3 must cascade delete
    store.deleteWorkspaceNode(p1.id, true)

    expect(
      (db.prepare('SELECT COUNT(*) as c FROM project_vault_documents;').get() as any).c
    ).toBe(0)
    expect(
      (db.prepare('SELECT COUNT(*) as c FROM project_vault_revisions;').get() as any).c
    ).toBe(0)

    // Foreign key check must be completely clean
    expect(db.prepare('PRAGMA foreign_key_check;').all().length).toBe(0)
  })

  // ─── TEST 8: REVISION NUMBER LIFECYCLE & SCHEMA CONTRACT ───────────────────
  it('8. Verifies initial document revision = 0 and subsequent revisions starting at 1 with sequential constraint', () => {
    store = new IdeasVaultStore(tempDir)
    const p1 = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Revision Lifecycle Project',
    })
    const db = store.getDatabase()

    // 1. Initial document creation defaults to current_revision = 0
    db.prepare(`
      INSERT INTO project_vault_documents (
        id, project_node_id, doc_type, title, current_content, content_sha256, created_at, updated_at
      ) VALUES ('doc_rev_0', '${p1.id}', 'PROJECT.md', 'Initial Doc', '', '', '2026-10-16T00:00:00Z', '2026-10-16T00:00:00Z');
    `).run()

    const doc = db.prepare('SELECT current_revision FROM project_vault_documents WHERE id = ?;').get('doc_rev_0') as any
    expect(doc.current_revision).toBe(0)

    // 2. Revision table schema requires revision_number >= 1 (CHECK constraint)
    expect(() => {
      db.prepare(`
        INSERT INTO project_vault_revisions (
          revision_id, document_id, project_node_id, revision_number, content, content_sha256, created_at
        ) VALUES ('rev_invalid_0', 'doc_rev_0', '${p1.id}', 0, 'Zero revision', 'hash0', '2026-10-16T00:00:00Z');
      `).run()
    }).toThrow(/CHECK constraint failed/i)

    // 3. First saved revision numbered 1 succeeds against document with initial current_revision = 0
    expect(() => {
      db.prepare(`
        INSERT INTO project_vault_revisions (
          revision_id, document_id, project_node_id, revision_number, content, content_sha256, change_summary, created_at
        ) VALUES ('rev_valid_1', 'doc_rev_0', '${p1.id}', 1, '# Initial Content', 'hash1', 'Initial commit', '2026-10-16T00:01:00Z');
      `).run()
    }).not.toThrow()

    // 4. Second saved revision numbered 2 succeeds
    expect(() => {
      db.prepare(`
        INSERT INTO project_vault_revisions (
          revision_id, document_id, project_node_id, revision_number, content, content_sha256, change_summary, created_at
        ) VALUES ('rev_valid_2', 'doc_rev_0', '${p1.id}', 2, '# Updated Content', 'hash2', 'Second revision', '2026-10-16T00:02:00Z');
      `).run()
    }).not.toThrow()

    // 5. Duplicate revision number for same document fails UNIQUE(document_id, revision_number)
    expect(() => {
      db.prepare(`
        INSERT INTO project_vault_revisions (
          revision_id, document_id, project_node_id, revision_number, content, content_sha256, change_summary, created_at
        ) VALUES ('rev_dup_2', 'doc_rev_0', '${p1.id}', 2, '# Conflicting Content', 'hash2b', 'Duplicate rev', '2026-10-16T00:03:00Z');
      `).run()
    }).toThrow(/UNIQUE constraint failed/i)

    // 6. PRAGMA integrity_check and PRAGMA foreign_key_check pass
    expect((db.prepare('PRAGMA integrity_check;').get() as any)?.integrity_check).toBe('ok')
    expect(db.prepare('PRAGMA foreign_key_check;').all().length).toBe(0)
  })

  // ─── TEST 9: ATOMIC INITIALIZATION ROLLBACK THROUGH STORE ──────────────────
  it('9. IdeasVaultStore schema initialization executes atomically and rolls back completely on failure', () => {
    const dbPath = path.join(tempDir, 'ideas-vault.db')
    const rawDb = new DatabaseSync(dbPath)

    // Pre-seed a conflicting table name that collides with an index created in initializeSchema()
    // In IdeasVaultStore.initializeSchema():
    //   CREATE INDEX IF NOT EXISTS idx_ideas_vault_collection ON ideas_vault(collection);
    // If idx_ideas_vault_collection already exists as a table, SQLite throws:
    // "there is already a table named idx_ideas_vault_collection".
    rawDb.exec('CREATE TABLE idx_ideas_vault_collection (id INT);')
    rawDb.close()

    // Instantiating IdeasVaultStore triggers initializeSchema() inside BEGIN IMMEDIATE ... COMMIT.
    // The index collision triggers the catch (err) block which executes ROLLBACK; and rethrows.
    expect(() => {
      store = new IdeasVaultStore(tempDir)
    }).toThrow(/already a table named idx_ideas_vault_collection/i)

    // Inspect database state after the store constructor threw and rolled back
    const verifyDb = new DatabaseSync(dbPath)
    const tables = verifyDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table';")
      .all() as Array<{ name?: string }>
    const tableNames = tables.map((t) => String(t.name))

    // Assert: none of the tables created inside the initializeSchema transaction survived!
    expect(tableNames).not.toContain('project_vault_documents')
    expect(tableNames).not.toContain('project_vault_revisions')
    expect(tableNames).not.toContain('workspace_nodes')
    expect(tableNames).not.toContain('workspace_file_references')
    expect(tableNames).not.toContain('ideas_vault')

    // Only the pre-seeded conflicting table exists
    expect(tableNames).toContain('idx_ideas_vault_collection')
    verifyDb.close()
  })

  // ─── TEST 10: EXISTING REGRESSION COMPATIBILITY ────────────────────────────
  it('10. Preserves existing workspace node hierarchy, movement, and non-destructive host safety', () => {
    store = new IdeasVaultStore(tempDir)

    // 1. Subject folder + note
    const subjFolder = store.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title: 'Physics 101',
    })
    const note = store.createWorkspaceNode({
      collection: 'SUBJECT',
      parentId: subjFolder.id,
      nodeType: 'NOTE',
      title: 'Kinematics',
      content: 'v = u + at',
    })
    expect(note.parentId).toBe(subjFolder.id)

    // 2. Project folder + host file reference
    const hostFile = path.join(tempDir, 'sample_code.ts')
    fs.writeFileSync(hostFile, 'export const PI = 3.14159;', 'utf-8')

    const projFolder = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Math Library',
    })
    const ref = store.createFileReference({
      collection: 'PROJECT',
      parentId: projFolder.id,
      targetPath: hostFile,
      displayName: 'sample_code.ts',
    })

    expect(ref.node.id).toBeDefined()
    expect(ref.reference.existsOnDisk).toBe(true)

    // 3. Delete node: verify host file remains untouched!
    store.deleteWorkspaceNode(ref.node.id, true)
    expect(fs.existsSync(hostFile)).toBe(true)
    expect(fs.readFileSync(hostFile, 'utf-8')).toBe('export const PI = 3.14159;')

    // 4. Verify integrity and foreign keys
    const db = store.getDatabase()
    expect((db.prepare('PRAGMA integrity_check;').get() as any)?.integrity_check).toBe('ok')
    expect(db.prepare('PRAGMA foreign_key_check;').all().length).toBe(0)
  })
})
