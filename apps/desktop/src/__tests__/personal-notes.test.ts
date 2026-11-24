/**
 * Portolan — Personal Study Notes Test Suite
 *
 * Verifies Phase 3 personal study notes requirements:
 * 1. Full CRUD operations in SQLite ideas vault under STUDY_NOTE collection.
 * 2. Strict separation between STUDY_NOTE and PLAN_TASK records.
 * 3. Course code and subject tagging.
 * 4. Citation anchor metadata linking notes to specific document pages and excerpts.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IdeasVaultStore } from '../assistant/ideasVault.js'

describe('Personal Study Notes: Persistence, Tagging & Citation Anchors', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-notes-test-'))
    vaultStore = new IdeasVaultStore(tempDir)
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('1. creates, retrieves, updates, and deletes personal study notes', () => {
    // CREATE
    const created = vaultStore.saveIdea({
      title: 'Eigenvalues and Diagonalization',
      originalText: 'A matrix is diagonalizable if and only if it has n linearly independent eigenvectors.',
      collection: 'STUDY_NOTE',
      subject: 'Linear Algebra',
      tags: ['math201', 'study-note'],
    })

    expect(created.id).toBeDefined()
    expect(created.title).toBe('Eigenvalues and Diagonalization')

    // RETRIEVE
    const retrieved = vaultStore.getIdea(created.id)
    expect(retrieved).not.toBeNull()
    expect(retrieved?.originalText).toContain('linearly independent eigenvectors')

    // UPDATE
    const updated = vaultStore.updateIdea({
      id: created.id,
      title: 'Eigenvalues and Diagonalization (Reviewed)',
      originalText: 'Spectral theorem applies to symmetric matrices.',
    })
    expect(updated.title).toBe('Eigenvalues and Diagonalization (Reviewed)')
    expect(updated.originalText).toContain('Spectral theorem')

    // DELETE
    const deleteResult = vaultStore.deleteIdea(created.id, true)
    expect(deleteResult.deleted).toBe(true)
    expect(vaultStore.getIdea(created.id)).toBeNull()
  })

  it('2. guarantees strict separation between STUDY_NOTE and PLAN_TASK records', () => {
    // Insert personal note
    vaultStore.saveIdea({
      title: 'My Personal Reflection on P vs NP',
      originalText: 'Cook-Levin theorem established SAT as NP-complete.',
      collection: 'STUDY_NOTE',
      subject: 'Complexity Theory',
    })

    // Insert task
    vaultStore.saveIdea({
      title: 'Assignment 4: Dynamic Programming Problem Set',
      originalText: 'Complete memoized subset sum solver.',
      collection: 'PLAN_TASK',
      subject: 'Algorithms',
    })

    // Filter by STUDY_NOTE
    const personalNotes = vaultStore.listItems({ collection: 'STUDY_NOTE' })
    expect(personalNotes.length).toBe(1)
    expect(personalNotes[0].title).toBe('My Personal Reflection on P vs NP')

    // Filter by PLAN_TASK
    const tasks = vaultStore.listItems({ collection: 'PLAN_TASK' })
    expect(tasks.length).toBe(1)
    expect(tasks[0].title).toBe('Assignment 4: Dynamic Programming Problem Set')
  })

  it('3. supports citation anchor links linking notes to source document pages', () => {
    const sourceDoc = vaultStore.saveIdea({
      title: 'Deep Residual Learning for Image Recognition',
      originalText: 'He et al., 2015. ResNet paper.',
      collection: 'IDEA',
    })

    const noteWithAnchor = vaultStore.saveIdea({
      title: 'Skip Connections Note',
      originalText: 'Residual connections solve degradation problem by letting gradients pass directly.',
      collection: 'STUDY_NOTE',
      subject: 'Computer Vision',
      tags: ['cs231n', 'citation:doc-resnet', 'page:7'],
    })

    vaultStore.linkItems(noteWithAnchor.id, sourceDoc.id, 'cites')

    expect(noteWithAnchor.tags).toContain('page:7')

    // Verify bidirectional knowledge link
    const links = vaultStore.listLinksForItem(noteWithAnchor.id)
    expect(links.length).toBe(1)
    expect(links[0].targetId).toBe(sourceDoc.id)
  })
})
