/**
 * Portolan — Multi-Day Learning Session Continuity & Cold Restart Validation (Work Loop 012)
 *
 * Verifies:
 * 1. Day 1: Topic selection, session initialization, Socratic dialogue, and activity recording.
 * 2. Cold Restart: Complete teardown and re-instantiation of database and service layers.
 * 3. Day 2: Context preservation across restart, conversation history continuity, follow-up query with context.
 * 4. Dual Note Sovereignty: Saving student synthesis vs. AI explanation with tamper-evident provenance.
 * 5. Cold Restart 2: Full restart, unified search indexing of saved session notes, and instant Resume Learning context assembly.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IdeasVaultStore } from '../assistant/ideasVault.js'
import { IngestionStorage } from '../ingestion/ingestionStorage.js'
import { LearningSessionStorage } from '../tutor/sessionStorage.js'
import { SocraticTutorEngine } from '../tutor/tutorEngine.js'
import { MockAnalysisLlmClient } from '../analyzer/llmClient.js'
import { RecentActivityService } from '../activity/recentActivityService.js'
import { UnifiedSearchService } from '../search/unifiedSearchService.js'

describe('Multi-Day Learning Session Continuity & Cold Restart Validation', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-continuity-test-'))
  })

  afterEach(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  it('preserves complete student learning journey across multiple cold restarts', async () => {
    // ════════════════════════════════════════════════════════════════
    // DAY 1: Coursework Import, First Learning Session & Socratic Turn
    // ════════════════════════════════════════════════════════════════
    let vaultStore = new IdeasVaultStore(tempDir)
    let db = vaultStore.getDatabase()
    let ingestionStorage = new IngestionStorage(db)
    let sessionStorage = new LearningSessionStorage(db)
    let mockLlm = new MockAnalysisLlmClient()
    let tutorEngine = new SocraticTutorEngine(ingestionStorage, mockLlm)
    let activityService = new RecentActivityService(db)

    // Seed Course & Document Chunks
    db.exec(`
      INSERT INTO courses (id, code, title, created_at, updated_at)
      VALUES ('c_cs170', 'CS 170', 'Efficient Algorithms', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES ('doc_clrs_rec', 'c_cs170', 'clrs_ch4_recurrences.pdf', 'C:/school/cs170/clrs_ch4.pdf', 'sha_clrs', 4096, 'INDEXED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES ('chk_clrs_p73', 'doc_clrs_rec', 'c_cs170', 0, 73, 'Theorem 4.1 (Master Theorem): Let a >= 1 and b > 1 be constants, let f(n) be a function, and let T(n) = a T(n/b) + f(n). If f(n) = O(n^(log_b(a) - epsilon)), then T(n) = Theta(n^(log_b(a))).', 45, '2026-11-20T00:00:00Z');
    `)

    // Start Session
    const session = tutorEngine.createSession({
      title: 'Master Theorem Recurrence Analysis',
      learningObjective: 'Understand how to determine which case of the Master Theorem applies',
      courseId: 'c_cs170',
      courseName: 'CS 170',
      mode: 'CONCEPT',
      sourceReferences: [
        {
          type: 'DOCUMENT',
          id: 'doc_clrs_rec',
          documentId: 'doc_clrs_rec',
          title: 'clrs_ch4_recurrences.pdf',
          pageNumber: 73,
          excerpt: 'Theorem 4.1 (Master Theorem): Let a >= 1 and b > 1 be constants',
        },
      ],
    })
    expect(session.id).toBeDefined()

    // Ask first question
    mockLlm.setResponse(
      'The watershed condition in the Master Theorem compares f(n) to n^(log_b a) [clrs_ch4_recurrences.pdf, p. 73]. If f(n) is polynomially smaller, leaves dominate.'
    )
    const turn1 = await tutorEngine.queryLearningSession({
      sessionId: session.id,
      studentMessage: 'Can you give me an intuitive explanation of the watershed condition?',
      helpLevel: 'NUDGE',
    })
    expect(turn1.success).toBe(true)
    expect(turn1.response).toBeDefined()
    expect(turn1.citations?.length).toBeGreaterThanOrEqual(1)

    // Record activity
    activityService.recordActivity({
      activityType: 'SESSION',
      entityId: session.id,
      title: 'Master Theorem Recurrence Analysis',
      subtitle: 'CS 170 • Concept Exploration',
      courseId: 'c_cs170',
    })

    // ════════════════════════════════════════════════════════════════
    // COLD RESTART 1: End Day 1, Close All Resources
    // ════════════════════════════════════════════════════════════════
    vaultStore.close()

    // ════════════════════════════════════════════════════════════════
    // DAY 2: Re-open Application & Resume Existing Session
    // ════════════════════════════════════════════════════════════════
    vaultStore = new IdeasVaultStore(tempDir)
    db = vaultStore.getDatabase()
    ingestionStorage = new IngestionStorage(db)
    sessionStorage = new LearningSessionStorage(db)
    mockLlm = new MockAnalysisLlmClient()
    tutorEngine = new SocraticTutorEngine(ingestionStorage, mockLlm)
    activityService = new RecentActivityService(db)

    // Verify session retrieval and history integrity
    const restoredSession = sessionStorage.getSession(session.id)
    expect(restoredSession).not.toBeNull()
    expect(restoredSession?.title).toBe('Master Theorem Recurrence Analysis')
    expect(restoredSession?.courseId).toBe('c_cs170')

    const messages = sessionStorage.getMessages(session.id)
    expect(messages.length).toBe(2)
    expect(messages[0].role).toBe('student')
    expect(messages[1].role).toBe('tutor')

    // Day 2 Follow-up Turn
    mockLlm.setResponse(
      'For a = 4, b = 2, we have log_2(4) = 2. Since f(n) = n = O(n^(2 - 1)), Case 1 applies, yielding Theta(n^2).'
    )
    const turn2 = await tutorEngine.queryLearningSession({
      sessionId: session.id,
      studentMessage: 'What if a = 4 and b = 2 with f(n) = n?',
      helpLevel: 'DEEP_HELP',
    })
    expect(turn2.success).toBe(true)
    expect(turn2.response).toBeDefined()

    // Save Student Synthesis Note
    const studentNoteResult = tutorEngine.saveSessionNote({
      sessionId: session.id,
      title: 'My Master Theorem Case 1 Synthesis',
      content: 'When log_b(a) = log_2(4) = 2, while f(n) = n^1, the leaves dominate because 1 < 2 - epsilon. Thus T(n) is Theta(n^2).',
      origin: 'STUDENT_AUTHORED',
      subject: 'CS 170',
      tags: ['algorithms', 'recurrence', 'master_theorem'],
    })
    expect(studentNoteResult.success).toBe(true)

    // Save AI Explanation Note
    const aiNoteResult = tutorEngine.saveSessionNote({
      sessionId: session.id,
      title: 'Tutor Walkthrough on Case 1',
      content: 'The recursion tree has 4 subproblems of size n/2 at depth 1, totaling 4^(log_2 n) = n^2 leaves.',
      origin: 'AI_EXPLANATION',
      subject: 'CS 170',
      tags: ['ai_explanation', 'clrs'],
    })
    expect(aiNoteResult.success).toBe(true)

    // ════════════════════════════════════════════════════════════════
    // COLD RESTART 2: End Day 2, Close All Resources
    // ════════════════════════════════════════════════════════════════
    vaultStore.close()

    // ════════════════════════════════════════════════════════════════
    // DAY 3: Unified Search & Instant Resume Learning Workflow
    // ════════════════════════════════════════════════════════════════
    vaultStore = new IdeasVaultStore(tempDir)
    db = vaultStore.getDatabase()
    activityService = new RecentActivityService(db)
    const searchService = new UnifiedSearchService(db)

    // 1. Verify Unified Search retrieves student note
    const searchResults = searchService.search({
      query: 'Master Theorem',
      limit: 10,
    })
    expect(searchResults.items.length).toBeGreaterThanOrEqual(1)
    const foundNote = searchResults.items.find((item) => item.title === 'My Master Theorem Case 1 Synthesis')
    expect(foundNote).toBeDefined()
    expect(foundNote?.type).toBe('note')

    // 2. Verify Authorial Sovereignty in Database
    const items = vaultStore.listIdeas()
    const studentItem = items.find((i) => i.id === studentNoteResult.noteId)
    const aiItem = items.find((i) => i.id === aiNoteResult.noteId)

    expect(studentItem).toBeDefined()
    expect(studentItem?.category).toBe('student_synthesis')
    expect(studentItem?.originalText).not.toContain('> [AI Tutor Explanation')

    expect(aiItem).toBeDefined()
    expect(aiItem?.category).toBe('ai_explanation')
    expect(aiItem?.originalText).toContain('> [AI Tutor Explanation')

    // 3. Verify Resume Learning context
    const resumeContext = activityService.getResumeContext()
    expect(resumeContext.hasResumeState).toBe(true)
    expect(resumeContext.recentActivities.length).toBeGreaterThanOrEqual(1)
    const sessionActivity = resumeContext.recentActivities.find((a) => a.entityId === session.id)
    expect(sessionActivity).toBeDefined()
    expect(sessionActivity?.title).toBe('Master Theorem Recurrence Analysis')

    vaultStore.close()
  })
})
