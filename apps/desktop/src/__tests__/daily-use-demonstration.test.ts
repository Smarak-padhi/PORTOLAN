/**
 * Portolan — 18-Step Daily Use Demonstration Test Suite (Work Loop 011)
 *
 * Verifies Phase 11:
 * Complete, integrated daily student journey across:
 * 1. Launch Portolan.
 * 2. Resume an active Learning Session.
 * 3. Open its associated course.
 * 4. Navigate to a lecture PDF.
 * 5. Search for a concept in document.
 * 6. Inspect a cited excerpt.
 * 7. Create a personal note.
 * 8. Return to the Learning Session.
 * 9. Ask a follow-up question.
 * 10. Request a hint (steering chip).
 * 11. Save a student-authored synthesis.
 * 12. Pause the session.
 * 13. Open Discovery Inbox.
 * 14. Inspect an accepted connection.
 * 15. Navigate to its source.
 * 16. Return to the course.
 * 17. Close and restart Portolan.
 * 18. Resume the same learning context.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IdeasVaultStore } from '../assistant/ideasVault.js'
import { IngestionStorage } from '../ingestion/ingestionStorage.js'
import { DiscoveryStorage } from '../discovery/discoveryStorage.js'
import { LearningSessionStorage } from '../tutor/sessionStorage.js'
import { ContextAssemblyService } from '../tutor/contextAssemblyService.js'
import { SocraticTutorEngine } from '../tutor/tutorEngine.js'
import { MockAnalysisLlmClient } from '../analyzer/llmClient.js'
import { RecentActivityService } from '../activity/recentActivityService.js'

describe('Portolan 18-Step Daily Use Demonstration', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let ingestionStorage: IngestionStorage
  let discoveryStorage: DiscoveryStorage
  let sessionStorage: LearningSessionStorage
  let assemblyService: ContextAssemblyService
  let tutorEngine: SocraticTutorEngine
  let recentActivityService: RecentActivityService

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-daily-demo-'))
    vaultStore = new IdeasVaultStore(tempDir)
    const db = vaultStore.getDatabase()
    ingestionStorage = new IngestionStorage(db)
    discoveryStorage = new DiscoveryStorage(db)
    sessionStorage = new LearningSessionStorage(db)
    assemblyService = new ContextAssemblyService(db)
    tutorEngine = new SocraticTutorEngine(ingestionStorage, new MockAnalysisLlmClient())
    recentActivityService = new RecentActivityService(db)

    // Baseline Seed: Course, Course Document, Chunks, and Knowledge Links
    db.exec(`
      INSERT INTO courses (id, code, title, created_at, updated_at)
      VALUES ('c_cs170', 'CS 170', 'Efficient Algorithms', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES ('doc_clrs_rec', 'c_cs170', 'clrs_ch4_recurrences.pdf', 'C:/school/cs170/clrs_ch4.pdf', 'sha_clrs', 4096, 'INDEXED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES ('chk_clrs_p73', 'doc_clrs_rec', 'c_cs170', 0, 73, 'Theorem 4.1 (Master Theorem): Let a >= 1 and b > 1 be constants, let f(n) be a function.', 25, '2026-11-20T00:00:00Z');

      INSERT INTO knowledge_links (link_id, source_id, target_id, relationship, explanation, evidence_json, tier, origin, review_state, created_at)
      VALUES (
        'link_master_method',
        'c_cs170',
        'c_cs170',
        'EXPLAINS',
        'Recurrence analysis via Master Method applies to divide-and-conquer runtime analysis.',
        '[{"excerpt": "Theorem 4.1 Master Theorem", "fileName": "clrs_ch4_recurrences.pdf", "pageNumber": 73}]',
        1,
        'SYSTEM_DERIVED',
        'ACCEPTED',
        '2026-11-20T00:00:00Z'
      );
    `)
  })

  afterEach(() => {
    try {
      vaultStore.close()
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('executes the complete 18-step daily student learning journey', async () => {
    // ── STEP 1: Launch Portolan ──
    const db = vaultStore.getDatabase()
    expect(db).toBeDefined()

    // ── STEP 2: Resume an active Learning Session ──
    const session = tutorEngine.createSession({
      title: 'Master Theorem Mastery',
      courseId: 'c_cs170',
      courseName: 'CS 170',
      learningObjective: 'Master recurrence relation analysis',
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
    expect(session.status).toBe('ACTIVE')

    // ── STEP 3: Open its associated course ──
    const course = ingestionStorage.getCourse('c_cs170')
    expect(course).not.toBeNull()
    expect(course?.code).toBe('CS 170')

    // ── STEP 4: Navigate to a lecture PDF ──
    const docs = ingestionStorage.listDocuments('c_cs170')
    expect(docs.length).toBeGreaterThanOrEqual(1)
    const lecturePdf = docs[0]
    expect(lecturePdf.fileName).toBe('clrs_ch4_recurrences.pdf')

    // ── STEP 5: Search for a concept in document ──
    const chunks = ingestionStorage.getDocumentChunks(lecturePdf.id)
    const match = chunks.find((c) => c.content.includes('Master Theorem'))
    expect(match).toBeDefined()
    expect(match?.pageNumber).toBe(73)

    // ── STEP 6: Inspect a cited excerpt ──
    expect(match?.content).toContain('Theorem 4.1 (Master Theorem)')

    // ── STEP 7: Create a personal note ──
    const saveRes = vaultStore.saveIdea({
      collection: 'STUDY_NOTE',
      title: 'Master Theorem Notes',
      originalText: 'T(n) = aT(n/b) + f(n). Compare f(n) to n^{log_b a}.',
      category: 'student_synthesis',
      subject: 'CS 170',
      tags: ['cs170', 'algorithms'],
    })
    expect(saveRes.id).toBeDefined()

    // ── STEP 8: Return to the Learning Session ──
    const activeSession = tutorEngine.getSession(session.id)
    expect(activeSession).not.toBeNull()
    expect(activeSession?.id).toBe(session.id)

    // ── STEP 9: Ask a follow-up question ──
    const query1 = await tutorEngine.queryLearningSession({
      sessionId: session.id,
      studentMessage: 'Can the Master Theorem be applied to T(n) = 2T(n/2) + n?',
      mode: 'CONCEPT',
    })
    expect(query1.success).toBe(true)
    expect(['SOURCE_GROUNDED', 'MIXED']).toContain(query1.groundingBasis)

    // ── STEP 10: Request a hint (steering chip) ──
    const queryHint = await tutorEngine.queryLearningSession({
      sessionId: session.id,
      studentMessage: 'Give me a hint about a and b',
      studentAction: 'HINT',
    })
    expect(queryHint.success).toBe(true)
    expect(queryHint.helpLevel).toBe('NUDGE')

    // ── STEP 11: Save a student-authored synthesis ──
    const synthesisSave = tutorEngine.saveSessionNote({
      sessionId: session.id,
      title: 'My Synthesis: Case 2 of Master Theorem',
      content: 'When f(n) = Theta(n^{log_b a}), the work per level is equal, yielding Theta(n^{log_b a} log n).',
      origin: 'STUDENT_AUTHORED',
      subject: 'CS 170',
    })
    expect(synthesisSave.success).toBe(true)
    const savedNote = vaultStore.getIdea(synthesisSave.noteId)
    expect(savedNote?.category).toBe('student_synthesis')
    expect(savedNote?.title).toBe('My Synthesis: Case 2 of Master Theorem')

    // ── STEP 12: Pause the session ──
    const paused = tutorEngine.updateSession(session.id, { status: 'PAUSED' })
    expect(paused?.status).toBe('PAUSED')

    // ── STEP 13: Open Discovery Inbox ──
    const suggestions = discoveryStorage.listSuggestions()
    expect(suggestions).toBeDefined()

    // ── STEP 14: Inspect an accepted connection ──
    const links = db.prepare("SELECT * FROM knowledge_links WHERE review_state = 'ACCEPTED'").all() as any[]
    expect(links.length).toBeGreaterThanOrEqual(1)
    const masterLink = links.find((l) => l.link_id === 'link_master_method')
    expect(masterLink).toBeDefined()
    expect(masterLink?.origin).toBe('SYSTEM_DERIVED')
    expect(masterLink?.review_state).toBe('ACCEPTED')

    // ── STEP 15: Navigate to its source ──
    expect(masterLink?.evidence_json).toContain('clrs_ch4_recurrences.pdf')

    // ── STEP 16: Return to the course ──
    recentActivityService.recordActivity({
      activityType: 'SESSION',
      entityId: session.id,
      title: 'Master Theorem Mastery',
      courseId: 'c_cs170',
    })
    const courseAfter = ingestionStorage.getCourse('c_cs170')
    expect(courseAfter?.id).toBe('c_cs170')

    // ── STEP 17: Close and restart Portolan ──
    // Simulate restart by initializing fresh services against same persistent DB
    const freshSessionStorage = new LearningSessionStorage(db)
    const freshRecentService = new RecentActivityService(db)

    // ── STEP 18: Resume the same learning context ──
    const resumeContext = freshRecentService.getResumeContext()
    expect(resumeContext.lastSession).toBeDefined()
    expect(resumeContext.lastSession?.sessionId).toBe(session.id)
    expect(resumeContext.lastSession?.title).toBe('Master Theorem Mastery')

    const reloadedSession = freshSessionStorage.getSession(session.id)
    expect(reloadedSession?.id).toBe(session.id)
    expect(reloadedSession?.status).toBe('PAUSED')
    expect(reloadedSession?.sourceReferences.length).toBe(1)
    expect(reloadedSession?.sourceReferences[0].title).toBe('clrs_ch4_recurrences.pdf')

    const reloadedMessages = freshSessionStorage.getMessages(session.id)
    expect(reloadedMessages.length).toBeGreaterThanOrEqual(2)
  })
})
