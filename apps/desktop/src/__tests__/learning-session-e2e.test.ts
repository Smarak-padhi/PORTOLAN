/**
 * Portolan — End-to-End Learning Session Workflow Test Suite
 *
 * Demonstrates and verifies the complete 20-step student journey:
 * Course -> Topic -> Learning Session -> Context Assembly -> PDF Excerpt ->
 * Explanation -> Simpler -> Guided Problem -> Hint -> Next Step -> Mistake Diagnostic ->
 * Student Note -> AI Explanation -> Pause -> Restart -> Resume -> Source PDF Navigation.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IdeasVaultStore } from '../assistant/ideasVault.js'
import { IngestionStorage } from '../ingestion/ingestionStorage.js'
import { SocraticTutorEngine } from '../tutor/tutorEngine.js'
import { MockAnalysisLlmClient } from '../analyzer/llmClient.js'
import { RecentActivityService } from '../activity/recentActivityService.js'

describe('End-to-End Learning Session Student Workflow (20 Steps)', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let ingestionStorage: IngestionStorage
  let mockLlm: MockAnalysisLlmClient
  let engine: SocraticTutorEngine

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-session-e2e-'))
    vaultStore = new IdeasVaultStore(tempDir)
    const db = vaultStore.getDatabase()
    ingestionStorage = new IngestionStorage(db)
    mockLlm = new MockAnalysisLlmClient()
    engine = new SocraticTutorEngine(ingestionStorage, mockLlm)
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('seamlessly executes the complete 20-step learning session lifecycle', async () => {
    const db = vaultStore.getDatabase()

    // ── STEP 1: Open Portolan & Initialize Courses ──
    db.exec(`
      INSERT INTO courses (id, code, title, term, created_at, updated_at) VALUES
      ('c_cs170', 'CS 170', 'Efficient Algorithms & Intractable Problems', 'Fall 2026', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');
    `)

    // ── STEP 2: Open Course Workspace & Documents ──
    db.exec(`
      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at) VALUES
      ('doc_divide_conquer', 'c_cs170', 'lec02_divide_conquer.pdf', 'C:/school/cs170/lec02.pdf', 'sha_dc', 4096, 'INDEXED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at) VALUES
      ('chk_dc_1', 'doc_divide_conquer', 'c_cs170', 0, 4, 'Case 1 of Master Theorem: if f(n) is polynomially smaller than n^(log_b a), leaf level work dominates.', 25, '2026-11-20T00:00:00Z'),
      ('chk_dc_2', 'doc_divide_conquer', 'c_cs170', 1, 6, 'Substitution Method for recurrences: guess the form, then use induction to find constants.', 20, '2026-11-20T00:00:00Z');
    `)

    // ── STEP 3 & 4: Select Difficult Topic & Start Learning Session ──
    const session = engine.createSession({
      title: 'Mastering Recurrence Relations',
      courseId: 'c_cs170',
      courseName: 'CS 170: Algorithms',
      learningObjective: 'Understand Master Theorem Case 1 versus Substitution Method',
      mode: 'CONCEPT',
      entryPointType: 'DOCUMENT',
      entryPointId: 'doc_divide_conquer',
      entryPointTitle: 'lec02_divide_conquer.pdf',
      sourceReferences: [
        {
          type: 'DOCUMENT',
          id: 'doc_divide_conquer',
          documentId: 'doc_divide_conquer',
          title: 'lec02_divide_conquer.pdf',
          pageNumber: 4,
          excerpt: 'Case 1 of Master Theorem: leaf level work dominates.',
        },
      ],
    })
    expect(session.id).toBeDefined()
    expect(session.status).toBe('ACTIVE')

    // ── STEP 5: Inspect Assembled Context ──
    const assembled = await engine.getContextAssemblyService().assembleContext({
      session,
      studentMessage: 'Explain Master Theorem Case 1',
    })
    expect(assembled.items.length).toBeGreaterThanOrEqual(1)
    expect(assembled.formattedContextBlock).toContain('<<<UNTRUSTED_COURSE_DOCUMENTS_START>>>')
    expect(assembled.candidateCitations.length).toBeGreaterThanOrEqual(1)

    // ── STEP 6 & 7: Select Excerpt from Lecture PDF ──
    const selectedExcerpt = {
      documentId: 'doc_divide_conquer',
      pageNumber: 4,
      fileName: 'lec02_divide_conquer.pdf',
      text: 'Case 1 of Master Theorem: if f(n) = O(n^(log_b a - epsilon)), leaf work dominates.',
    }

    // ── STEP 8: Ask Tutor to Explain Excerpt ──
    mockLlm.setResponse(
      'In Case 1, the total work done across the leaves is Theta(n^(log_b a)), which overpowers the work f(n) done at the root [lec02_divide_conquer.pdf, p. 4]. What does this imply about the tree shape?'
    )

    const turn1 = await engine.queryLearningSession({
      sessionId: session.id,
      studentMessage: `Explain this excerpt: "${selectedExcerpt.text}"`,
      mode: 'CONCEPT',
    })
    expect(turn1.success).toBe(true)
    expect(turn1.groundingBasis).toBe('SOURCE_GROUNDED')
    expect(turn1.citations?.length).toBe(1)
    expect(turn1.citations?.[0].pageNumber).toBe(4)

    // ── STEP 9: Inspect Response Evidence References ──
    expect(turn1.citations?.[0].fileName).toBe('lec02_divide_conquer.pdf')

    // ── STEP 10: Ask for Simpler Explanation ──
    mockLlm.setResponse(
      'Think of it like a company: if you have thousands of subcontractors doing 99% of the work, the manager at the top does almost nothing compared to the army at the bottom.'
    )

    const turn2 = await engine.queryLearningSession({
      sessionId: session.id,
      studentMessage: 'Can you give me a simpler analogy?',
      mode: 'CONCEPT',
      studentAction: 'SIMPLER',
    })
    expect(turn2.success).toBe(true)
    expect(turn2.response).toContain('subcontractors')

    // ── STEP 11: Switch to Guided Problem Solving ──
    engine.updateSession(session.id, { mode: 'GUIDED_PROBLEM' })

    // ── STEP 12: Request a Hint ──
    mockLlm.setResponse(
      'Hint: Calculate log_b(a) first. What are a and b in T(n) = 8T(n/2) + 1000n^2?'
    )

    const turn3 = await engine.queryLearningSession({
      sessionId: session.id,
      studentMessage: 'How do I solve T(n) = 8T(n/2) + 1000n^2?',
      mode: 'GUIDED_PROBLEM',
      studentAction: 'HINT',
    })
    expect(turn3.success).toBe(true)
    expect(turn3.response).toContain('Calculate log_b(a) first')

    // ── STEP 13: Attempt the Next Step ──
    mockLlm.setResponse(
      'Correct: a=8 and b=2, so log_2(8) = 3. Now compare n^3 to f(n) = 1000n^2.'
    )

    const turn4 = await engine.queryLearningSession({
      sessionId: session.id,
      studentMessage: 'a = 8, b = 2, so log_2(8) = 3, which gives n^3.',
      mode: 'GUIDED_PROBLEM',
    })
    expect(turn4.success).toBe(true)
    expect(turn4.response).toContain('log_2(8) = 3')

    // ── STEP 14: Ask Tutor to Explain Mistake ──
    mockLlm.setResponse(
      'Careful! The constant 1000 does not affect the asymptotic exponent. n^3 grows strictly faster than n^2 by a polynomial factor n^1. Therefore, Case 1 applies.'
    )

    const turn5 = await engine.queryLearningSession({
      sessionId: session.id,
      studentMessage: 'Wait, does the 1000 in 1000n^2 make f(n) bigger than n^3?',
      mode: 'GUIDED_PROBLEM',
    })
    expect(turn5.success).toBe(true)
    expect(turn5.response).toContain('constant 1000 does not affect')

    // ── STEP 15: Save Student-Authored Note ──
    const studentNoteResult = engine.saveSessionNote({
      sessionId: session.id,
      title: 'Master Theorem Watershed Rule',
      content: 'Asymptotic comparison strictly depends on polynomial exponents, constants never change Case 1 vs Case 3.',
      origin: 'STUDENT_AUTHORED',
    })
    expect(studentNoteResult.success).toBe(true)

    // ── STEP 16: Save AI-Generated Explanation Separately ──
    const aiNoteResult = engine.saveSessionNote({
      sessionId: session.id,
      title: 'Tutor Explanation: Subcontractor Analogy',
      content: turn2.response!,
      origin: 'AI_EXPLANATION',
    })
    expect(aiNoteResult.success).toBe(true)

    // Verify distinct provenance in SQLite
    const noteRows = db.prepare('SELECT id, category, original_text FROM ideas_vault WHERE id IN (?, ?);')
      .all(studentNoteResult.noteId, aiNoteResult.noteId) as any[]
    const sRow = noteRows.find((r) => r.id === studentNoteResult.noteId)
    const aRow = noteRows.find((r) => r.id === aiNoteResult.noteId)
    expect(sRow.category).toBe('student_synthesis')
    expect(aRow.category).toBe('ai_explanation')
    expect(aRow.original_text).toContain('> [AI Tutor Explanation')

    // ── STEP 17: Pause Session ──
    engine.updateSession(session.id, { status: 'PAUSED' })
    expect(engine.getSession(session.id)?.status).toBe('PAUSED')

    // ── STEP 18: Simulate Application Restart ──
    vaultStore.close()
    const restartedVault = new IdeasVaultStore(tempDir)
    const restartedEngine = new SocraticTutorEngine(new IngestionStorage(restartedVault.getDatabase()), mockLlm)

    // ── STEP 19: Resume Session ──
    const resumedSession = restartedEngine.getSession(session.id)
    expect(resumedSession).toBeDefined()
    expect(resumedSession?.id).toBe(session.id)
    expect(resumedSession?.status).toBe('PAUSED')

    restartedEngine.updateSession(session.id, { status: 'ACTIVE' })
    expect(restartedEngine.getSession(session.id)?.status).toBe('ACTIVE')

    // All dialogue turns are intact
    const restoredMessages = restartedEngine.getSessionMessages(session.id)
    expect(restoredMessages.length).toBe(10) // 5 student turns + 5 tutor responses

    // ── STEP 20: Navigate Back to Source PDF & Course ──
    const sourceRef = resumedSession?.sourceReferences[0]
    expect(sourceRef?.documentId).toBe('doc_divide_conquer')
    expect(sourceRef?.pageNumber).toBe(4)
    expect(resumedSession?.courseId).toBe('c_cs170')

    restartedVault.close()
  })
})
