import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { createHash } from 'node:crypto'
import { IdeasVaultStore } from '../assistant/ideasVault.js'
import { LearningSessionStorage } from '../tutor/sessionStorage.js'

describe('Data Sovereignty & Reliability: Full-Fidelity Academic Backup & Restore Confidence Suite', () => {
  let tempBaseDir: string
  let srcDataRoot: string
  let targetDataRoot: string
  let backupDir: string

  beforeEach(() => {
    tempBaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-confidence-backup-'))
    srcDataRoot = path.join(tempBaseDir, 'src-academic-data')
    targetDataRoot = path.join(tempBaseDir, 'restored-academic-data')
    backupDir = path.join(tempBaseDir, 'secure-backups')
    fs.mkdirSync(srcDataRoot, { recursive: true })
    fs.mkdirSync(targetDataRoot, { recursive: true })
    fs.mkdirSync(backupDir, { recursive: true })
  })

  afterEach(() => {
    try {
      fs.rmSync(tempBaseDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  it('Scenario 1: End-to-end backup creation across multi-table academic domain records', () => {
    const vault = new IdeasVaultStore(srcDataRoot)
    const db = vault.getDatabase()
    const sessionStorage = new LearningSessionStorage(db)

    // 1. Create Course Workspace Nodes
    const cs170Course = vault.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title: 'CS 170: Efficient Algorithms and Intractable Problems',
    })

    const cs189Course = vault.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title: 'CS 189: Introduction to Machine Learning',
    })

    // 2. Create Student Synthesis and AI Explanations
    const dijkstraNote = vault.saveIdea({
      title: 'Dijkstra Loop Invariant Synthesis',
      originalText: 'At each step, dist(u) is the shortest path weight from source s to u in G using only vertices in S.',
      collection: 'STUDY_NOTE',
      category: 'student_synthesis',
      subject: 'CS 170',
    })

    const mlNote = vault.saveIdea({
      title: 'Convex Optimization & Strong Duality',
      originalText: 'Slater condition guarantees strong duality for convex optimization problems with affine constraints.',
      collection: 'STUDY_NOTE',
      category: 'student_synthesis',
      subject: 'CS 189',
    })

    // 3. Create Bidirectional Knowledge Link
    vault.linkItems(dijkstraNote.id, mlNote.id, 'Cross-course optimization paradigm')

    // 4. Create Active Learning Session with Socratic Turns
    const session = sessionStorage.createSession({
      title: 'Bellman-Ford Negative Weight Cycle Invariant',
      courseId: cs170Course.id,
      courseName: cs170Course.title,
      learningObjective: 'Understand why V-1 relaxations suffice and how a V-th relaxation detects negative cycles.',
      mode: 'GUIDED_PROBLEM',
      entryPointType: 'COURSE',
      entryPointId: cs170Course.id,
      entryPointTitle: cs170Course.title,
      sourceReferences: [
        {
          id: 'ref-cs170-reader',
          title: 'Algorithms — Dasgupta, Papadimitriou, Vazirani (DPV)',
          documentPath: 'C:/Users/smara/Documents/CS170/dpv_algorithms.pdf',
          pageNumber: 124,
        },
      ],
    })

    sessionStorage.addMessage(session.id, {
      role: 'student',
      content: 'Why does the algorithm stop at V - 1 iterations? What if the shortest path has more than V - 1 edges?',
    })

    sessionStorage.addMessage(session.id, {
      role: 'tutor',
      content: 'In a graph without negative cycles, can any shortest path contain a cycle? What does that tell you about the maximum number of edges in a simple path?',
      helpLevel: 'NUDGE',
      groundingBasis: 'SOURCE_GROUNDED',
      citations: [
        {
          citationId: 'cit-dpv-124',
          documentId: 'ref-cs170-reader',
          documentTitle: 'Algorithms — DPV',
          pageNumber: 124,
          sectionTitle: '4.7 Shortest paths with negative edges',
          sourceSnippet: 'A shortest path between two vertices in a graph with no negative cycles need never visit any vertex more than once.',
        },
      ],
    })

    // 5. Execute Transactional SQLite Backup
    const backupResult = vault.backupDatabase(backupDir)
    vault.close()

    expect(backupResult.success).toBe(true)
    expect(fs.existsSync(backupResult.backupPath)).toBe(true)
    expect(fs.existsSync(backupResult.manifestPath)).toBe(true)
    expect(backupResult.integrityCheck).toBe('ok')
    expect(backupResult.sha256).toMatch(/^[a-f0-9]{64}$/)
    expect(backupResult.bytesWritten).toBeGreaterThan(10000)

    // 6. Inspect Manifest Contract & Table Counts
    const manifest = JSON.parse(fs.readFileSync(backupResult.manifestPath, 'utf-8'))
    expect(manifest.version).toBe(1)
    expect(manifest.sha256).toBe(backupResult.sha256)
    expect(manifest.integrityCheck).toBe('ok')
    expect(manifest.tableCounts['workspace_nodes']).toBe(2)
    expect(manifest.tableCounts['ideas_vault']).toBe(2)
    expect(manifest.tableCounts['knowledge_links']).toBe(1)
    expect(manifest.tableCounts['learning_sessions']).toBe(1)
    expect(manifest.tableCounts['learning_session_messages']).toBe(2)
  })

  it('Scenario 2: Full-fidelity restore into a fresh data root with complete academic state preservation', () => {
    // Populate source database
    const srcVault = new IdeasVaultStore(srcDataRoot)
    const srcDb = srcVault.getDatabase()
    const srcSessionStorage = new LearningSessionStorage(srcDb)

    const math200Course = srcVault.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title: 'MATH 200: Real Analysis',
    })

    const metricSpacesNote = srcVault.saveIdea({
      title: 'Heine-Borel Theorem Synthesis',
      originalText: 'A subset of R^n is compact if and only if it is closed and bounded.',
      collection: 'STUDY_NOTE',
      category: 'student_synthesis',
      subject: 'MATH 200',
    })

    const analysisSession = srcSessionStorage.createSession({
      title: 'Compactness and Uniform Continuity',
      courseId: math200Course.id,
      courseName: math200Course.title,
      learningObjective: 'Prove that any continuous function on a compact metric space is uniformly continuous.',
      mode: 'CONCEPT',
      entryPointType: 'NOTE',
      entryPointId: metricSpacesNote.id,
      entryPointTitle: metricSpacesNote.title,
    })

    srcSessionStorage.addMessage(analysisSession.id, {
      role: 'student',
      content: 'Can you walk through the delta-cover argument?',
    })

    srcSessionStorage.addMessage(analysisSession.id, {
      role: 'tutor',
      content: 'Consider around each point x a ball of radius delta(x)/2 where continuity holds for epsilon/2. Why does an open cover of balls exist?',
      helpLevel: 'CONCEPT_STRATEGY',
      groundingBasis: 'SOURCE_GROUNDED',
    })

    const backup = srcVault.backupDatabase(backupDir)
    srcVault.close()

    // Restore into completely fresh targetDataRoot
    const restoreResult = IdeasVaultStore.restoreDatabase(backup.backupPath, targetDataRoot, {
      verifyManifest: true,
      manifestPath: backup.manifestPath,
    })

    expect(restoreResult.success).toBe(true)
    expect(restoreResult.integrityCheck).toBe('ok')
    expect(fs.existsSync(restoreResult.targetPath)).toBe(true)

    // Open restored database and inspect records
    const restoredVault = new IdeasVaultStore(targetDataRoot)
    const restoredDb = restoredVault.getDatabase()
    const restoredSessionStorage = new LearningSessionStorage(restoredDb)

    // Verify workspace node (course)
    const restoredNodes = restoredDb.prepare("SELECT * FROM workspace_nodes WHERE title = 'MATH 200: Real Analysis'").all() as any[]
    expect(restoredNodes.length).toBe(1)
    expect(restoredNodes[0].id).toBe(math200Course.id)

    // Verify study note
    const restoredNotes = restoredVault.listIdeas()
    expect(restoredNotes.length).toBe(1)
    expect(restoredNotes[0].title).toBe('Heine-Borel Theorem Synthesis')
    expect(restoredNotes[0].category).toBe('student_synthesis')
    expect(restoredNotes[0].originalText).toContain('closed and bounded')

    // Verify learning session & messages
    const restoredSession = restoredSessionStorage.getSession(analysisSession.id)
    expect(restoredSession).not.toBeNull()
    expect(restoredSession?.title).toBe('Compactness and Uniform Continuity')
    expect(restoredSession?.courseName).toBe('MATH 200: Real Analysis')

    const restoredMessages = restoredSessionStorage.getMessages(analysisSession.id)
    expect(restoredMessages.length).toBe(2)
    expect(restoredMessages[0].role).toBe('student')
    expect(restoredMessages[0].content).toContain('delta-cover argument')
    expect(restoredMessages[1].role).toBe('tutor')
    expect(restoredMessages[1].helpLevel).toBe('CONCEPT_STRATEGY')

    restoredVault.close()
  })

  it('Scenario 3: Tampering detection rejects corrupted backup file with cryptographic SHA-256 error', () => {
    const srcVault = new IdeasVaultStore(srcDataRoot)
    srcVault.saveIdea({
      title: 'Cryptographic Sovereignty Test',
      originalText: 'Immutable student record.',
      collection: 'STUDY_NOTE',
    })
    const backup = srcVault.backupDatabase(backupDir)
    srcVault.close()

    // Tamper with the backup file bytes
    const originalBytes = fs.readFileSync(backup.backupPath)
    // Flip a byte in the database body
    originalBytes[originalBytes.length - 20] ^= 0xff
    fs.writeFileSync(backup.backupPath, originalBytes)

    // Restore must detect SHA-256 mismatch and abort before touching destination
    expect(() => {
      IdeasVaultStore.restoreDatabase(backup.backupPath, targetDataRoot, {
        verifyManifest: true,
        manifestPath: backup.manifestPath,
      })
    }).toThrow(/Backup manifest SHA-256 mismatch/)

    // Target database must not exist
    expect(fs.existsSync(path.join(targetDataRoot, 'ideas-vault.db'))).toBe(false)
  })

  it('Scenario 4: Rejects non-existent backup file cleanly without unhandled crash', () => {
    const fakePath = path.join(backupDir, 'non_existent_file.db')
    expect(() => {
      IdeasVaultStore.restoreDatabase(fakePath, targetDataRoot)
    }).toThrow(/Backup file does not exist/)
  })

  it('Scenario 5: Rejects corrupted non-SQLite file failing integrity check', () => {
    const corruptFile = path.join(backupDir, 'corrupt_database.db')
    fs.writeFileSync(corruptFile, Buffer.from('THIS IS NOT A VALID SQLITE DATABASE FILE HEADER JUNK DATA'))

    expect(() => {
      IdeasVaultStore.restoreDatabase(corruptFile, targetDataRoot)
    }).toThrow()

    expect(fs.existsSync(path.join(targetDataRoot, 'ideas-vault.db'))).toBe(false)
  })

  it('Scenario 6: Destination hygiene clears stale -wal and -shm files during restore', () => {
    const srcVault = new IdeasVaultStore(srcDataRoot)
    srcVault.saveIdea({ title: 'Hygiene Note', originalText: 'Clean slate test', collection: 'STUDY_NOTE' })
    const backup = srcVault.backupDatabase(backupDir)
    srcVault.close()

    // Pre-populate target directory with orphaned wal and shm files
    const staleWal = path.join(targetDataRoot, 'ideas-vault.db-wal')
    const staleShm = path.join(targetDataRoot, 'ideas-vault.db-shm')
    fs.writeFileSync(staleWal, 'orphaned wal data')
    fs.writeFileSync(staleShm, 'orphaned shm data')

    expect(fs.existsSync(staleWal)).toBe(true)
    expect(fs.existsSync(staleShm)).toBe(true)

    // Restore into target
    const restoreResult = IdeasVaultStore.restoreDatabase(backup.backupPath, targetDataRoot, {
      verifyManifest: true,
    })

    expect(restoreResult.success).toBe(true)
    // Stale WAL and SHM should have been unlinked
    expect(fs.existsSync(staleWal)).toBe(false)
    expect(fs.existsSync(staleShm)).toBe(false)

    // Verify restored database opens cleanly
    const restoredVault = new IdeasVaultStore(targetDataRoot)
    expect(restoredVault.listIdeas().length).toBe(1)
    restoredVault.close()
  })
})
