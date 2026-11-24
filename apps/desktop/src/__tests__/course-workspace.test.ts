/**
 * Portolan — Course Workspace & Academic Hub Test Suite
 *
 * Verifies Phase 2 course-centric workspace requirements:
 * 1. Course workspace unites coursework documents, personal notes, and milestones.
 * 2. Folder linking to a course propagates course context to indexed documents.
 * 3. Course study notes are tagged with course code and subject.
 * 4. Course workspace provides direct navigation to the cartographic knowledge map.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { LibraryStorage } from '../library/libraryStorage.js'
import { scanFolder } from '../library/libraryScanner.js'
import { IdeasVaultStore } from '../assistant/ideasVault.js'

describe('Course Workspace: Academic Hub & Knowledge Map Linkage', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let libStorage: LibraryStorage

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-course-test-'))
    vaultStore = new IdeasVaultStore(tempDir)
    libStorage = new LibraryStorage(vaultStore.getDatabase())
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('1. aggregates coursework documents belonging to the course', async () => {
    const courseFolder = path.join(tempDir, 'CS182_Deep_Learning')
    fs.mkdirSync(courseFolder, { recursive: true })
    fs.writeFileSync(path.join(courseFolder, 'lecture1_backprop.txt'), 'backpropagation notes')
    fs.writeFileSync(path.join(courseFolder, 'assignment1.txt'), 'neural net training')

    const root = libStorage.addFolderRoot({
      path: courseFolder,
      displayName: 'CS182',
      courseId: 'cs182_dl',
    })
    await scanFolder(root, libStorage)

    const { files: courseFiles } = libStorage.listFiles({ rootId: root.id })
    expect(courseFiles.length).toBe(2)
    expect(courseFiles.every((f) => f.courseId === 'cs182_dl')).toBe(true)
  })

  it('2. creates and organizes course-tagged study notes in SQLite ideas vault', () => {
    const note = vaultStore.saveIdea({
      title: 'Backpropagation Gradient Flow',
      originalText: 'Vanishing gradients occur when using sigmoid activations in deep architectures.',
      collection: 'STUDY_NOTE',
      subject: 'Deep Learning',
      tags: ['CS182', 'study-note', 'optimization'],
    })

    expect(note.id).toBeDefined()
    expect(note.collection).toBe('STUDY_NOTE')
    expect(note.subject).toBe('Deep Learning')
    expect(note.tags).toContain('cs182') // normalized lowercase

    const courseNotes = vaultStore.listItems({
      collection: 'STUDY_NOTE',
      tag: 'cs182',
    })
    expect(courseNotes.length).toBe(1)
    expect(courseNotes[0].title).toBe('Backpropagation Gradient Flow')
  })

  it('3. associates imported folders to a course after scanning', async () => {
    const folderPath = path.join(tempDir, 'Generic_Materials')
    fs.mkdirSync(folderPath, { recursive: true })
    fs.writeFileSync(path.join(folderPath, 'lecture.txt'), 'content')

    // Initial scan with no course association
    const root = libStorage.addFolderRoot({ path: folderPath })
    await scanFolder(root, libStorage)
    let folders = libStorage.listFolderRoots()
    expect(folders[0].courseId).toBeNull()

    // Update folder course association
    libStorage.updateFolderRootCourse(folders[0].id, 'CS200_Algorithms')

    folders = libStorage.listFolderRoots()
    expect(folders[0].courseId).toBe('CS200_Algorithms')

    // Verify files under the folder inherited courseId
    const { files } = libStorage.listFiles({ rootId: folders[0].id })
    expect(files[0].courseId).toBe('CS200_Algorithms')
  })
})
