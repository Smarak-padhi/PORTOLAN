import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IdeasVaultStore } from '../assistant/ideasVault.js'

describe('Data Sovereignty: Database Backup, Verification & Restore', () => {
  let tempBaseDir: string
  let srcDataRoot: string
  let targetDataRoot: string
  let backupDir: string

  beforeEach(() => {
    tempBaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-backup-test-'))
    srcDataRoot = path.join(tempBaseDir, 'src-data')
    targetDataRoot = path.join(tempBaseDir, 'target-data')
    backupDir = path.join(tempBaseDir, 'backups')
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

  it('creates an uncorrupted standalone SQLite backup with a valid SHA-256 manifest', () => {
    const vault = new IdeasVaultStore(srcDataRoot)

    // Save initial items
    vault.saveIdea({
      title: 'Student Note on Eigenvalues',
      originalText: 'Eigenvalues represent the factor by which the eigenvector is scaled during linear transformation.',
      collection: 'STUDY_NOTE',
      category: 'student_synthesis',
      subject: 'Linear Algebra',
    })

    vault.saveIdea({
      title: 'AI Explanation on Gradient Descent',
      originalText: '> [AI Tutor Explanation]\n\nGradient descent iteratively steps opposite the gradient.',
      collection: 'STUDY_NOTE',
      category: 'ai_explanation',
      subject: 'Machine Learning',
    })

    const backupResult = vault.backupDatabase(backupDir)
    vault.close()

    expect(backupResult.success).toBe(true)
    expect(fs.existsSync(backupResult.backupPath)).toBe(true)
    expect(fs.existsSync(backupResult.manifestPath)).toBe(true)
    expect(backupResult.integrityCheck).toBe('ok')
    expect(backupResult.bytesWritten).toBeGreaterThan(0)
    expect(backupResult.sha256).toMatch(/^[a-f0-9]{64}$/)
    expect(backupResult.tableCounts['ideas_vault']).toBe(2)

    // Read manifest
    const manifest = JSON.parse(fs.readFileSync(backupResult.manifestPath, 'utf-8'))
    expect(manifest.version).toBe(1)
    expect(manifest.sha256).toBe(backupResult.sha256)
    expect(manifest.bytesWritten).toBe(backupResult.bytesWritten)
    expect(manifest.integrityCheck).toBe('ok')
    expect(manifest.tableCounts['ideas_vault']).toBe(2)
  })

  it('safely restores into a new data root and preserves all records and categories', () => {
    const srcVault = new IdeasVaultStore(srcDataRoot)
    srcVault.saveIdea({
      title: 'Dijkstra Proof Note',
      originalText: 'Inductive step relies on non-negative edge weights.',
      collection: 'STUDY_NOTE',
      category: 'student_synthesis',
      subject: 'CS 170',
    })
    srcVault.saveIdea({
      title: 'Bellman-Ford Complexity',
      originalText: '> [AI Tutor Explanation]\n\nBellman-Ford operates in O(V * E) time.',
      collection: 'STUDY_NOTE',
      category: 'ai_explanation',
      subject: 'CS 170',
    })

    const backup = srcVault.backupDatabase(backupDir)
    srcVault.close()

    // Restore to targetDataRoot
    const restoreResult = IdeasVaultStore.restoreDatabase(backup.backupPath, targetDataRoot, {
      verifyManifest: true,
      manifestPath: backup.manifestPath,
    })

    expect(restoreResult.success).toBe(true)
    expect(restoreResult.integrityCheck).toBe('ok')
    expect(restoreResult.tableCounts['ideas_vault']).toBe(2)

    // Open restored database and verify items
    const restoredVault = new IdeasVaultStore(targetDataRoot)
    const items = restoredVault.listIdeas()
    restoredVault.close()

    expect(items.length).toBe(2)
    const studentNote = items.find((i) => i.title === 'Dijkstra Proof Note')
    const aiNote = items.find((i) => i.title === 'Bellman-Ford Complexity')

    expect(studentNote).toBeDefined()
    expect(studentNote?.category).toBe('student_synthesis')
    expect(aiNote).toBeDefined()
    expect(aiNote?.category).toBe('ai_explanation')
  })

  it('detects tampering and aborts restore when backup manifest SHA-256 does not match', () => {
    const srcVault = new IdeasVaultStore(srcDataRoot)
    srcVault.saveIdea({
      title: 'Important Student Note',
      originalText: 'Original text that must not be corrupted.',
      collection: 'STUDY_NOTE',
      category: 'student_synthesis',
    })
    const backup = srcVault.backupDatabase(backupDir)
    srcVault.close()

    // Tamper with the backup file by appending a byte
    fs.appendFileSync(backup.backupPath, Buffer.from([0x00]))

    // Attempt restore with manifest verification enabled
    expect(() => {
      IdeasVaultStore.restoreDatabase(backup.backupPath, targetDataRoot, {
        verifyManifest: true,
        manifestPath: backup.manifestPath,
      })
    }).toThrow(/Backup manifest SHA-256 mismatch/)
  })

  it('rejects restoring from a non-existent backup file', () => {
    expect(() => {
      IdeasVaultStore.restoreDatabase(path.join(backupDir, 'non-existent.db'), targetDataRoot)
    }).toThrow(/Backup file does not exist/)
  })
})
