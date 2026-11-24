import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import {
  IdeasVaultStore,
  type WorkspaceCollection,
  type WorkspaceNodeType,
} from './assistant/ideasVault.js'

describe('Workspace Nodes Hierarchy & Safety Invariants (Gate A)', () => {
  let tempDir: string
  let store: IdeasVaultStore

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-workspace-test-'))
    store = new IdeasVaultStore(tempDir)
  })

  afterEach(() => {
    store.close()
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })

  it('1. Creates root folders and nested notes for SUBJECTS and PROJECTS', () => {
    const subjectFolder = store.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title: 'Advanced Algorithms',
      metadata: { code: 'CS-401' },
    })
    expect(subjectFolder.id).toBeDefined()
    expect(subjectFolder.parentId).toBeNull()
    expect(subjectFolder.collection).toBe('SUBJECT')
    expect(subjectFolder.nodeType).toBe('FOLDER')
    expect(subjectFolder.title).toBe('Advanced Algorithms')

    const note = store.createWorkspaceNode({
      collection: 'SUBJECT',
      parentId: subjectFolder.id,
      nodeType: 'NOTE',
      title: 'Master Theorem Notes',
      content: '# Master Theorem\nT(n) = aT(n/b) + f(n)',
    })
    expect(note.parentId).toBe(subjectFolder.id)
    expect(note.collection).toBe('SUBJECT')
    expect(note.content).toContain('Master Theorem')

    const projectFolder = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Compiler Engine',
    })
    expect(projectFolder.collection).toBe('PROJECT')

    const subjectList = store.listWorkspaceNodes('SUBJECT')
    expect(subjectList.length).toBe(2)

    const projectList = store.listWorkspaceNodes('PROJECT')
    expect(projectList.length).toBe(1)
  })

  it('2. Enforces same-collection parentage: cannot parent a PROJECT under a SUBJECT', () => {
    const subjectFolder = store.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title: 'Mathematics',
    })

    expect(() => {
      store.createWorkspaceNode({
        collection: 'PROJECT',
        parentId: subjectFolder.id,
        nodeType: 'FOLDER',
        title: 'Math Visualizer',
      })
    }).toThrow(/same collection/i)
  })

  it('3. Enforces valid parent type: only FOLDER nodes can be parents', () => {
    const docNode = store.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'DOCUMENT',
      title: 'Syllabus PDF Reference',
    })

    expect(() => {
      store.createWorkspaceNode({
        collection: 'SUBJECT',
        parentId: docNode.id,
        nodeType: 'NOTE',
        title: 'Lecture 1 Note',
      })
    }).toThrow(/Only FOLDER nodes can have children/i)
  })

  it('4. Enforces self-parenting prevention on move', () => {
    const folder = store.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title: 'Databases',
    })

    expect(() => {
      store.moveWorkspaceNode(folder.id, folder.id)
    }).toThrow(/Cannot move a node to be its own parent/i)
  })

  it('5. Enforces cycle prevention: cannot move a node beneath its own descendant', () => {
    const rootFolder = store.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title: 'CS Core',
    })

    const midFolder = store.createWorkspaceNode({
      collection: 'SUBJECT',
      parentId: rootFolder.id,
      nodeType: 'FOLDER',
      title: 'Theory',
    })

    const leafFolder = store.createWorkspaceNode({
      collection: 'SUBJECT',
      parentId: midFolder.id,
      nodeType: 'FOLDER',
      title: 'Complexity',
    })

    // Attempting to move rootFolder inside leafFolder should fail with cycle detection
    expect(() => {
      store.moveWorkspaceNode(rootFolder.id, leafFolder.id)
    }).toThrow(/cycle detected/i)
  })

  it('6. Safe deletion requires explicit confirmation and NEVER deletes host filesystem files', () => {
    // Create a real file on disk to simulate an attached source/PDF
    const hostFilePath = path.join(tempDir, 'important-source-code.ts')
    fs.writeFileSync(hostFilePath, 'export const KEEP_ME = true;', 'utf-8')

    const fileRefNode = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FILE_REF',
      title: 'Linked Source File',
      metadata: { filePath: hostFilePath },
    })

    // Deletion without confirmed: true must throw
    expect(() => {
      store.deleteWorkspaceNode(fileRefNode.id, false)
    }).toThrow(/requires explicit confirmation/i)

    // Verify record still exists
    expect(store.getWorkspaceNode(fileRefNode.id)).not.toBeNull()
    expect(fs.existsSync(hostFilePath)).toBe(true)

    // Destructive deletion of record with confirmed: true
    const deleteResult = store.deleteWorkspaceNode(fileRefNode.id, true)
    expect(deleteResult.deleted).toBe(true)
    expect(store.getWorkspaceNode(fileRefNode.id)).toBeNull()

    // CRITICAL SAFETY INVARIANT: Host file must still exist untouched on disk!
    expect(fs.existsSync(hostFilePath)).toBe(true)
    expect(fs.readFileSync(hostFilePath, 'utf-8')).toBe('export const KEEP_ME = true;')
  })

  it('7. Cascades archive state across whole subtree', () => {
    const folder = store.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Web Engine',
    })

    const childDoc = store.createWorkspaceNode({
      collection: 'PROJECT',
      parentId: folder.id,
      nodeType: 'DOCUMENT',
      title: 'Architecture Spec',
    })

    // Active listing shows both
    expect(store.listWorkspaceNodes('PROJECT', false).length).toBe(2)

    // Archive folder
    store.archiveWorkspaceNode(folder.id, true)

    // Active listing shows 0
    expect(store.listWorkspaceNodes('PROJECT', false).length).toBe(0)

    // Include archived shows both with isArchived = true
    const archivedList = store.listWorkspaceNodes('PROJECT', true)
    expect(archivedList.length).toBe(2)
    expect(archivedList.every((n) => n.isArchived)).toBe(true)

    // Unarchive folder
    store.archiveWorkspaceNode(folder.id, false)
    expect(store.listWorkspaceNodes('PROJECT', false).length).toBe(2)
  })
})
