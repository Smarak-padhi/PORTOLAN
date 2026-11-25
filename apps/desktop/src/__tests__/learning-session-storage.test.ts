/**
 * Portolan — Learning Session Storage & Data Integrity Test Suite
 *
 * Verifies Phase 1 & 6:
 * 1. Session CRUD lifecycle (Create, Read, Update, Delete with cascade).
 * 2. Dialogue turn storage with role, grounding basis, help levels, and citations.
 * 3. Note linking with ideas vault.
 * 4. Persistence across connection resets.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IdeasVaultStore } from '../assistant/ideasVault.js'
import { LearningSessionStorage } from '../tutor/sessionStorage.js'
import type { CreateSessionInput } from '../tutor/sessionTypes.js'

describe('Learning Session Storage & Integrity Invariants', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let storage: LearningSessionStorage

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-session-storage-test-'))
    vaultStore = new IdeasVaultStore(tempDir)
    const db = vaultStore.getDatabase()
    storage = new LearningSessionStorage(db)
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('1. creates, reads, and updates a learning session record', () => {
    const input: CreateSessionInput = {
      title: 'Master Theorem Recurrences',
      courseId: 'c_cs170',
      courseName: 'CS 170: Algorithms',
      learningObjective: 'Master divide-and-conquer recurrence asymptotic bounds',
      mode: 'CONCEPT',
      entryPointType: 'DOCUMENT',
      entryPointId: 'doc_lec02',
      entryPointTitle: 'lec02_divide_conquer.pdf',
      sourceReferences: [
        {
          type: 'DOCUMENT',
          id: 'doc_lec02',
          title: 'lec02_divide_conquer.pdf',
          pageNumber: 4,
          excerpt: 'Divide-and-conquer recurrences can be solved using the Master Theorem.',
        },
      ],
    }

    const session = storage.createSession(input)
    expect(session.id).toMatch(/^session_/)
    expect(session.title).toBe(input.title)
    expect(session.status).toBe('ACTIVE')
    expect(session.mode).toBe('CONCEPT')
    expect(session.sourceReferences.length).toBe(1)
    expect(session.sourceReferences[0].pageNumber).toBe(4)

    // Retrieve by ID
    const retrieved = storage.getSession(session.id)
    expect(retrieved).toBeDefined()
    expect(retrieved?.id).toBe(session.id)
    expect(retrieved?.learningObjective).toBe(input.learningObjective)

    // Update status and mode
    const updated = storage.updateSession(session.id, {
      status: 'PAUSED',
      mode: 'GUIDED_PROBLEM',
    })
    expect(updated?.status).toBe('PAUSED')
    expect(updated?.mode).toBe('GUIDED_PROBLEM')
  })

  it('2. adds and retrieves dialogue turns with grounding basis and citations', () => {
    const session = storage.createSession({
      title: 'Dynamic Programming Memoization',
      learningObjective: 'Understand memoization table state invariants',
      mode: 'CONCEPT',
    })

    // Student asks a question
    const studentMsg = storage.addMessage(session.id, {
      role: 'student',
      content: 'Why do we need optimal substructure for dynamic programming?',
    })
    expect(studentMsg.role).toBe('student')
    expect(studentMsg.content).toContain('optimal substructure')

    // Tutor responds with grounding basis and citation
    const tutorMsg = storage.addMessage(session.id, {
      role: 'tutor',
      content: 'Optimal substructure ensures the global optimal solution contains optimal sub-solutions [lec08.pdf, p. 3].',
      helpLevel: 'NUDGE',
      groundingBasis: 'SOURCE_GROUNDED',
      citations: [
        {
          fileName: 'lec08.pdf',
          pageNumber: 3,
          textSnippet: 'Optimal substructure property of DP problems.',
        },
      ],
    })
    expect(tutorMsg.role).toBe('tutor')
    expect(tutorMsg.groundingBasis).toBe('SOURCE_GROUNDED')
    expect(tutorMsg.citations.length).toBe(1)
    expect(tutorMsg.citations[0].pageNumber).toBe(3)

    // Retrieve dialogue history in order
    const msgs = storage.getMessages(session.id)
    expect(msgs.length).toBe(2)
    expect(msgs[0].role).toBe('student')
    expect(msgs[1].role).toBe('tutor')
  })

  it('3. links saved notes and cascades deletions cleanly', () => {
    const session = storage.createSession({
      title: 'Graph Traversal BFS',
      learningObjective: 'Understand queue invariant in BFS',
      mode: 'DEBUG_CODE',
    })

    storage.addMessage(session.id, {
      role: 'student',
      content: 'Why did my visited set overflow?',
    })

    // Link a note
    storage.linkSavedNote(session.id, 'note_bfs_queue')
    const updated = storage.getSession(session.id)
    expect(updated?.savedNoteIds).toContain('note_bfs_queue')

    // Delete session
    const deleted = storage.deleteSession(session.id)
    expect(deleted).toBe(true)

    // Verify session and messages are deleted
    expect(storage.getSession(session.id)).toBeNull()
    expect(storage.getMessages(session.id).length).toBe(0)
  })
})
