/**
 * Portolan — Socratic Tutoring Modes & Response Quality Test Suite
 *
 * Verifies Phase 4 & 5:
 * 1. Prompts for all 5 Socratic modes (Concept, Guided Problem, Debug Code, Exam Prep, Connect Topics).
 * 2. Student action directives (Hint, Simpler, Example, Deeper, Worked Solution, Challenge, Retry).
 * 3. Grounding basis classification logic.
 * 4. Engine query execution across modes with mock LLM client.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IdeasVaultStore } from '../assistant/ideasVault.js'
import { IngestionStorage } from '../ingestion/ingestionStorage.js'
import { SocraticTutorEngine } from '../tutor/tutorEngine.js'
import { MockAnalysisLlmClient } from '../analyzer/llmClient.js'
import {
  getSystemPromptForMode,
  buildSessionTutorMessages,
  classifyGroundingBasis,
} from '../tutor/prompts.js'
import type { LearningSessionMode } from '../tutor/sessionTypes.js'

describe('Socratic Tutoring Modes & Steering Quality', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let ingestionStorage: IngestionStorage
  let mockLlm: MockAnalysisLlmClient
  let engine: SocraticTutorEngine

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-socratic-modes-test-'))
    vaultStore = new IdeasVaultStore(tempDir)
    const db = vaultStore.getDatabase()
    ingestionStorage = new IngestionStorage(db)
    mockLlm = new MockAnalysisLlmClient()
    engine = new SocraticTutorEngine(ingestionStorage, mockLlm)

    // Seed test course and document
    db.exec(`
      INSERT INTO courses (id, code, title, created_at, updated_at)
      VALUES ('c_cs170', 'CS 170', 'Efficient Algorithms', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO course_documents (id, course_id, file_name, file_path, file_sha256, file_size_bytes, extraction_status, created_at, updated_at)
      VALUES ('doc_lec02', 'c_cs170', 'lec02.pdf', 'C:/school/cs170/lec02.pdf', 'sha_2', 1024, 'INDEXED', '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z');

      INSERT INTO document_chunks (id, document_id, course_id, chunk_index, page_number, content, token_count_estimate, created_at)
      VALUES ('chk_2', 'doc_lec02', 'c_cs170', 0, 4, 'Divide-and-conquer recurrences can be solved using the Master Theorem.', 15, '2026-11-20T00:00:00Z');
    `)
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('1. provides distinct system prompts for all 5 Socratic modes', () => {
    const modes: LearningSessionMode[] = [
      'CONCEPT',
      'GUIDED_PROBLEM',
      'DEBUG_CODE',
      'EXAM_PREP',
      'CONNECT_TOPICS',
    ]

    for (const mode of modes) {
      const prompt = getSystemPromptForMode(mode)
      expect(prompt).toContain('ABSOLUTE EDUCATIONAL GUARDRAILS')
      expect(prompt).toContain('UNTRUSTED REFERENCE MATERIAL')

      if (mode === 'CONCEPT') {
        expect(prompt).toContain('MODE A — UNDERSTAND A CONCEPT')
      } else if (mode === 'GUIDED_PROBLEM') {
        expect(prompt).toContain('MODE B — GUIDED PROBLEM SOLVING')
      } else if (mode === 'DEBUG_CODE') {
        expect(prompt).toContain('MODE C — DEBUG MY CODE')
      } else if (mode === 'EXAM_PREP') {
        expect(prompt).toContain('MODE D — EXAM PREPARATION')
      } else if (mode === 'CONNECT_TOPICS') {
        expect(prompt).toContain('MODE E — CONNECT WHAT I LEARNED')
      }
    }
  })

  it('2. injects student action directives into prompt turns', () => {
    const messages = buildSessionTutorMessages(
      'GUIDED_PROBLEM',
      'NUDGE',
      'I am stuck on step 2 of recurrence substitution',
      [],
      'COURSE: CS 170',
      'HINT'
    )

    expect(messages.length).toBe(2)
    expect(messages[0].role).toBe('system')
    expect(messages[1].role).toBe('user')
    expect(messages[1].content).toContain('[STUDENT ACTION: The student requests one small hint')
  })

  it('3. classifies response grounding basis correctly', () => {
    // 1. Source grounded: cites verified document
    const basisGrounded = classifyGroundingBasis(
      'According to the Master Theorem in [lec02.pdf, p. 4], the critical exponent determines the runtime.',
      [{ fileName: 'lec02.pdf', pageNumber: 4, textSnippet: 'Master Theorem excerpt' }],
      true
    )
    expect(basisGrounded).toBe('SOURCE_GROUNDED')

    // 2. Insufficient context: model explicitly reports gap
    const basisInsufficient = classifyGroundingBasis(
      'I do not have sufficient context from your uploaded materials to answer this specific course policy.',
      [],
      true
    )
    expect(basisInsufficient).toBe('INSUFFICIENT_CONTEXT')

    // 3. General knowledge: no documents were present
    const basisGeneral = classifyGroundingBasis(
      'Big-O notation describes the asymptotic upper bound of an algorithm as n grows.',
      [],
      false
    )
    expect(basisGeneral).toBe('GENERAL_KNOWLEDGE')
  })

  it('4. executes queryLearningSession in Guided Problem Solving mode with mock LLM', async () => {
    const session = engine.createSession({
      title: 'Problem Set 1 Help',
      courseId: 'c_cs170',
      courseName: 'CS 170',
      learningObjective: 'Solve recurrence T(n) = 2T(n/2) + O(n)',
      mode: 'GUIDED_PROBLEM',
    })

    mockLlm.setResponse(
      'Consider what happens at each level of the recursion tree [lec02.pdf, p. 4]. How many subproblems do you have at depth i?'
    )

    const result = await engine.queryLearningSession({
      sessionId: session.id,
      studentMessage: 'How do I start solving T(n) = 2T(n/2) + O(n)?',
      mode: 'GUIDED_PROBLEM',
      helpLevel: 'NUDGE',
      studentAction: 'HINT',
    })

    expect(result.success).toBe(true)
    expect(result.mode).toBe('GUIDED_PROBLEM')
    expect(result.response).toContain('Consider what happens at each level')
    expect(result.citations?.length).toBe(1)
    expect(result.citations?.[0].pageNumber).toBe(4)
    expect(result.groundingBasis).toBe('SOURCE_GROUNDED')

    // Verify messages saved in session storage
    const msgs = engine.getSessionMessages(session.id)
    expect(msgs.length).toBe(2)
    expect(msgs[0].role).toBe('student')
    expect(msgs[1].role).toBe('tutor')
    expect(msgs[1].groundingBasis).toBe('SOURCE_GROUNDED')
  })
})
