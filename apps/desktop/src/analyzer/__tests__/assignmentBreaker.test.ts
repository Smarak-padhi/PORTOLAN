import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IngestionStorage } from '../../ingestion/ingestionStorage.js'
import { AssignmentBreakerEngine, extractJsonFromResponse } from '../assignmentBreaker.js'
import { MockAnalysisLlmClient, AnalysisLlmError } from '../llmClient.js'

describe('Assignment Breaker Engine (Deterministic Offline Tests)', () => {
  let tmpDir: string
  let storage: IngestionStorage
  let mockLlm: MockAnalysisLlmClient
  let engine: AssignmentBreakerEngine
  let testDocId: string
  let testCourseId: string

  const validSampleOutput = JSON.stringify({
    version: '1.0.0',
    documentId: 'doc-placeholder',
    courseId: 'course-placeholder',
    overview: {
      assignmentTitle: 'Project 1: Linux Shell',
      summary: 'Build a miniature UNIX shell with fork, execvp, built-in commands, and pipes.',
      assignmentType: 'Programming Project',
      courseId: 'course-placeholder',
      courseCode: 'CS 162',
      confidenceScore: 0.95,
      confidenceRationale: 'All requirements verified against assignment handout.',
      submissionDeadline: {
        explicit: true,
        value: 'Friday Nov 7, 2026',
        evidence: {
          documentId: 'doc-placeholder',
          pageNumber: 1,
          excerpt: 'Project 1 is due on Friday Nov 7, 2026 at 11:59 PM',
          classification: 'explicit',
        },
      },
    },
    deliverables: [
      {
        id: 'DELIV-1',
        title: 'shell.c',
        description: 'Complete shell source code with pipeline parsing and job control.',
        submissionFormat: '.c',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-placeholder',
            pageNumber: 1,
            excerpt: 'You must implement your shell in shell.c',
            classification: 'explicit',
          },
        ],
      },
    ],
    requirements: [
      {
        id: 'REQ-1',
        statement: 'Support command execution using fork and execvp in child process',
        category: 'functional',
        importance: 'mandatory',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-placeholder',
            pageNumber: 1,
            excerpt: 'Fork a child process and execute using execvp',
            classification: 'explicit',
          },
        ],
      },
      {
        id: 'REQ-2',
        statement: 'Support single-pipe commands between two child processes',
        category: 'functional',
        importance: 'mandatory',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-placeholder',
            pageNumber: 2,
            excerpt: 'Connect stdout of left process to stdin of right process via pipe',
            classification: 'explicit',
          },
        ],
      },
    ],
    constraints: [
      {
        id: 'CONST-1',
        type: 'library',
        description: 'You may NOT use system() or popen(). Only fork/exec.',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-placeholder',
            pageNumber: 2,
            excerpt: 'Do not use system() or popen(); you will receive 0 points.',
            classification: 'explicit',
          },
        ],
      },
    ],
    conceptsToLearn: [
      {
        id: 'CONC-1',
        name: 'Process Creation & Virtual Memory',
        whyItMatters: 'Understanding how fork duplicates address spaces is essential for shell pipelines.',
        prerequisiteConcepts: ['C pointers', 'UNIX file descriptors'],
        evidence: [],
      },
    ],
    prerequisites: [
      {
        id: 'PREREQ-1',
        topic: 'File Descriptors and Redirection',
        description: 'Working with STDIN_FILENO and STDOUT_FILENO using dup2',
        classification: 'inferred',
        evidence: [],
      },
    ],
    suggestedMilestones: [
      {
        id: 'MILE-1',
        title: 'Milestone 1: Read Command and Parse Tokens',
        goal: 'Read line using getline() and split into argv array using strtok_r.',
        description: 'Test standalone input parsing before adding process logic.',
        completionCriteria: ['Token array terminates with NULL', 'Empty lines handled gracefully'],
        relatedDeliverableIds: ['DELIV-1'],
        relatedRequirementIds: ['REQ-1'],
        classification: 'suggested',
        evidence: [],
      },
    ],
    ambiguities: [
      {
        id: 'AMBIG-1',
        description: 'Handout does not specify maximum argument line length.',
        impact: 'Buffer overflow if using fixed size array without dynamic realloc.',
        suggestedQuestionForInstructor: 'Can we assume commands are <= 1024 characters, or must we allocate dynamically?',
        evidence: [],
      },
    ],
    metadata: {
      analyzedAt: new Date().toISOString(),
      modelUsed: 'mock-llm',
      totalSourcePages: 2,
      validationSummary: {
        totalCitations: 5,
        verifiedCitations: 5,
        unverifiedCitations: 0,
        correctedPageCitations: 0,
      },
    },
  })

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-breaker-test-'))
    storage = new IngestionStorage(tmpDir)

    const course = storage.createCourse({
      code: 'CS 162',
      title: 'Operating Systems',
    })
    testCourseId = course.id

    const doc = storage.insertDocument({
      courseId: course.id,
      fileName: 'shell_project.pdf',
      filePath: '/path/shell_project.pdf',
      fileSha256: 'sha-shell-162',
      fileSizeBytes: 2048,
      extractionStatus: 'INDEXED',
      pageCount: 2,
    })
    testDocId = doc.id

    storage.storeDocumentChunks(doc.id, course.id, [
      {
        pageNumber: 1,
        heading: 'Project 1 Overview',
        text: 'Project 1: Linux Shell. Project 1 is due on Friday Nov 7, 2026 at 11:59 PM. You must implement your shell in shell.c. Fork a child process and execute using execvp.',
        characterCount: 165,
      },
      {
        pageNumber: 2,
        heading: 'Pipelines & Restrictions',
        text: 'Connect stdout of left process to stdin of right process via pipe. Do not use system() or popen(); you will receive 0 points. All child processes must be waited on.',
        characterCount: 175,
      },
    ])

    mockLlm = new MockAnalysisLlmClient(validSampleOutput)
    engine = new AssignmentBreakerEngine(storage, mockLlm)
  })

  afterEach(() => {
    storage.close()
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    } catch {}
  })

  it('extractJsonFromResponse parses raw, fenced, or conversational markdown JSON', () => {
    // 1. Raw JSON
    expect(extractJsonFromResponse('{"key": "value"}')).toBe('{"key": "value"}')

    // 2. Fenced ```json ... ```
    expect(extractJsonFromResponse('Here is your analysis:\n```json\n{"key": "value"}\n```\nHope this helps!'))
      .toBe('{"key": "value"}')

    // 3. Fenced without language tag ``` ... ```
    expect(extractJsonFromResponse('```\n{"key": "value"}\n```')).toBe('{"key": "value"}')

    // 4. Conversational wrapping without fences
    expect(extractJsonFromResponse('Certainly! Here is the JSON:\n{"key": "value"}\nDone.'))
      .toBe('{"key": "value"}')
  })

  it('performs end-to-end grounded assignment analysis successfully', async () => {
    const result = await engine.analyzeAssignment({
      documentId: testDocId,
      courseId: testCourseId,
    })

    expect(result.success).toBe(true)
    expect(result.analysis).toBeDefined()

    const analysis = result.analysis!
    expect(analysis.overview.assignmentTitle).toBe('Project 1: Linux Shell')
    expect(analysis.overview.courseCode).toBe('CS 162')
    expect(analysis.deliverables).toHaveLength(1)
    expect(analysis.deliverables[0].title).toBe('shell.c')
    expect(analysis.deliverables[0].classification).toBe('explicit')
    expect(analysis.deliverables[0].evidence[0].verified).toBe(true)

    expect(analysis.requirements).toHaveLength(2)
    expect(analysis.constraints).toHaveLength(1)
    expect(analysis.suggestedMilestones).toHaveLength(1)
    expect(analysis.suggestedMilestones[0].classification).toBe('suggested')
    expect(analysis.metadata.validationSummary.verifiedCitations).toBeGreaterThan(0)

    // Verify stored analysis in SQLite
    const cached = engine.getStoredAnalysis(testDocId)
    expect(cached).not.toBeNull()
    expect(cached?.overview.assignmentTitle).toBe('Project 1: Linux Shell')
  })

  it('caches analysis in database and returns cached result when forceRefresh is false', async () => {
    // 1. First run
    const result1 = await engine.analyzeAssignment({ documentId: testDocId })
    expect(result1.success).toBe(true)

    // 2. Modify mock LLM to return different data
    mockLlm.setResponse(JSON.stringify({ different: true }))

    // 3. Second run with forceRefresh=false returns cached original
    const result2 = await engine.analyzeAssignment({ documentId: testDocId, forceRefresh: false })
    expect(result2.success).toBe(true)
    expect(result2.analysis?.overview.assignmentTitle).toBe('Project 1: Linux Shell') // Reused cache!

    // 4. Run with forceRefresh=true tries to parse new response
    const result3 = await engine.analyzeAssignment({ documentId: testDocId, forceRefresh: true })
    expect(result3.success).toBe(false) // Failed because mock was changed to invalid JSON schema
  })

  it('handles markdown-fenced model responses cleanly', async () => {
    const fencedResponse = `Here is your grounded assignment breakdown:\n\`\`\`json\n${validSampleOutput}\n\`\`\`\nLet me know if you need any adjustments.`
    mockLlm.setResponse(fencedResponse)

    const result = await engine.analyzeAssignment({ documentId: testDocId, forceRefresh: true })
    expect(result.success).toBe(true)
    expect(result.analysis?.overview.assignmentTitle).toBe('Project 1: Linux Shell')
  })

  it('performs 1x bounded repair when initial model response is malformed JSON', async () => {
    let callCount = 0
    mockLlm.setHandler((req) => {
      callCount++
      if (callCount === 1) {
        // Return truncated/broken JSON on first call
        return '{"version": "1.0.0", "overview": {"assignmentTitle": "Broken'
      }
      // Return valid JSON on repair prompt
      return validSampleOutput
    })

    const result = await engine.analyzeAssignment({ documentId: testDocId, forceRefresh: true })
    expect(callCount).toBe(2) // Initial call + 1 repair call
    expect(result.success).toBe(true)
    expect(result.analysis?.overview.assignmentTitle).toBe('Project 1: Linux Shell')
  })

  it('fails safely with SCHEMA_VALIDATION_FAILED when repair also returns invalid schema', async () => {
    mockLlm.setResponse('This is not JSON at all, just prose from a hallucinating model.')

    const result = await engine.analyzeAssignment({ documentId: testDocId, forceRefresh: true })
    expect(result.success).toBe(false)
    expect(result.errorCode).toBe('SCHEMA_VALIDATION_FAILED')
    expect(result.error).toBeDefined()
  })

  it('fails safely with MODEL_UNAVAILABLE when local Ollama service is unreachable', async () => {
    mockLlm.setHandler(() => {
      throw new AnalysisLlmError('MODEL_UNAVAILABLE', 'Local Ollama daemon unreachable at 127.0.0.1:11434')
    })

    const result = await engine.analyzeAssignment({ documentId: testDocId, forceRefresh: true })
    expect(result.success).toBe(false)
    expect(result.errorCode).toBe('MODEL_UNAVAILABLE')
    expect(result.error).toContain('Local Ollama daemon unreachable')
  })

  it('handles cancellation gracefully via AbortSignal', async () => {
    const controller = new AbortController()
    controller.abort() // Pre-aborted

    const result = await engine.analyzeAssignment(
      { documentId: testDocId, forceRefresh: true },
      { signal: controller.signal }
    )

    expect(result.success).toBe(false)
    expect(result.errorCode).toBe('CANCELLED')
  })

  it('handles model timeout cleanly', async () => {
    mockLlm.setHandler(() => {
      throw new AnalysisLlmError('TIMEOUT', 'Model generation timed out after 30000ms')
    })

    const result = await engine.analyzeAssignment({ documentId: testDocId, forceRefresh: true })
    expect(result.success).toBe(false)
    expect(result.errorCode).toBe('TIMEOUT')
  })
})
