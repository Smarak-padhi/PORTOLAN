import { describe, it, expect } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { SocraticTutorEngine } from './tutorEngine.js'
import { IngestionStorage } from '../ingestion/ingestionStorage.js'

describe('SocraticTutorEngine.saveSessionNote on fresh profile DB', () => {
  it('initializes ideas_vault if not yet created and persists student synthesis note', () => {
    const dir = mkdtempSync(join(tmpdir(), 'portolan-tutor-note-'))
    const dbPath = join(dir, 'academic.db')
    const storage = new IngestionStorage(dbPath)

    try {
      const engine = new SocraticTutorEngine(storage)
      const session = engine.createSession({
        title: 'Dijkstra Proof',
        courseName: 'CS201',
        learningObjective: 'Verify greedy invariant',
        mode: 'CONCEPT',
      })

      const saved = engine.saveSessionNote({
        sessionId: session.id,
        title: 'Dijkstra Greedy Invariant Synthesis',
        content: 'Non-negative weights ensure settled distances never decrease.',
        origin: 'STUDENT_AUTHORED',
        subject: 'CS201',
        tags: ['dijkstra'],
      })

      expect(saved.success).toBe(true)
      expect(saved.noteId).toMatch(/^note_sess_/)

      const row = storage.getDatabase().prepare('SELECT title, category FROM ideas_vault WHERE id = ?').get(saved.noteId) as { title: string; category: string }
      expect(row.title).toBe('Dijkstra Greedy Invariant Synthesis')
      expect(row.category).toBe('student_synthesis')
    } finally {
      storage.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
