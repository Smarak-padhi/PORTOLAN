import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import {
  analyzePyqFrequency,
  buildDailyCompass,
  buildPyqPracticeSet,
  parsePyqPaperText,
  parseSyllabusDocument,
  PYQ_NON_PREDICTIVE_NOTICE,
} from '@portolan/domain'
import { SqliteAcademicIntelligenceStorage } from '../academicStorage.js'

describe('Phase 11E — PYQ Intelligence & Daily Compass Rescue Mode', () => {
  let db: DatabaseSync
  let storage: SqliteAcademicIntelligenceStorage

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    storage = new SqliteAcademicIntelligenceStorage(db)
  })

  afterEach(() => {
    db.close()
  })

  it('extracts questions, subquestions, marks, syllabus-unit mapping, and variation links', () => {
    const parsedSyllabus = parseSyllabusDocument(
      'Unit 1: Process Scheduling and Deadlocks\n- CPU scheduling\n- Bankers algorithm\nUnit 2: Virtual Memory and Paging\n- Page replacement\n- Thrashing',
      { courseCode: 'CS301', courseTitle: 'Operating Systems' }
    )
    const syllabus = parsedSyllabus.syllabus

    const paper1 = parsePyqPaperText(
      `1. Explain CPU scheduling criteria and Bankers algorithm for deadlock avoidance. [10]\n(a) Compare FIFO and LRU page replacement algorithms. (5 marks)\n2. Derive the effective memory access time formula for paging with TLB. [8]`,
      {
        title: 'OS End-Sem 2024',
        courseCode: 'CS301',
        examYear: '2024',
        sourceRef: 'local://os-2024.pdf',
        syllabus,
      }
    )

    expect(paper1.questions).toHaveLength(3)
    expect(paper1.questions[0].marks).toBe(10)
    expect(paper1.questions[0].unitNumber).toBe(1)
    expect(paper1.questions[1].number).toBe('1a')
    expect(paper1.questions[1].parentNumber).toBe('1')
    expect(paper1.questions[1].marks).toBe(5)
    expect(paper1.questions[1].unitNumber).toBe(2)

    const paper2 = parsePyqPaperText(
      `1. Compare FIFO and LRU page replacement algorithms with an example. [6]`,
      {
        title: 'OS End-Sem 2025',
        courseCode: 'CS301',
        examYear: '2025',
        sourceRef: 'local://os-2025.pdf',
        syllabus,
        existingQuestions: paper1.questions,
      }
    )
    expect(paper2.questions[0].isVariationOfId).toBe(paper1.questions[1].id)

    storage.savePyqPaper(paper1)
    storage.savePyqPaper(paper2)

    const corrected = storage.correctPyqQuestion(paper1.id, paper1.questions[0].id, {
      marks: 12,
      unitNumber: 1,
    })
    expect(corrected?.questions[0].marks).toBe(12)
    expect(corrected?.questions[0].userCorrected).toBe(true)

    const freq = analyzePyqFrequency(storage.listPyqPapers())
    expect(freq.length).toBeGreaterThan(0)
    expect(freq[0].nonPredictiveNotice).toBe(PYQ_NON_PREDICTIVE_NOTICE)

    const practice = buildPyqPracticeSet(paper1.questions)
    expect(practice.practicePrompts.some((p) => p.kind === 'FORMULA_DERIVATION')).toBe(true)
    expect(practice.flashcards.length).toBe(3)
  })

  it('builds calm, time-budgeted Rescue Mode recommendations with pause/resume & reversible FSRS', () => {
    const config = storage.saveExamRescueConfig({
      enabled: true,
      paused: false,
      exams: [
        {
          id: 'ex_os',
          courseTitle: 'Operating Systems',
          examDateIso: new Date(Date.now() + 4 * 86400000).toISOString(),
          dailyBudgetMinutes: 60,
          prerequisites: ['Process Scheduling'],
          priorityWeight: 2,
        },
      ],
    })
    expect(config.enabled).toBe(true)

    const activeCompass = buildDailyCompass({
      dueFlashcardsCount: 4,
      dueSubjects: ['Operating Systems'],
      evidenceSummaries: [],
      recentSessions: [],
      upcomingAssignments: [],
      userPriorities: [],
      dispositions: {},
      examRescue: {
        enabled: true,
        paused: false,
        exams: [
          {
            id: 'ex_os',
            courseTitle: 'Operating Systems',
            examDateIso: config.exams[0].examDateIso,
            daysRemaining: 4,
            dailyBudgetMinutes: 60,
            prerequisites: ['Process Scheduling'],
            masteryRatio: 0.25,
            backlogCount: 4,
          },
        ],
      },
    })

    expect(activeCompass.rescuePlan?.active).toBe(true)
    expect(activeCompass.rescuePlan?.paused).toBe(false)
    expect(activeCompass.rescuePlan?.reversibleFsrsNotice).toContain('reversible')
    expect(activeCompass.recommendations.some((r) => r.kind === 'RESCUE_MODE')).toBe(true)

    const pausedCompass = buildDailyCompass({
      dueFlashcardsCount: 0,
      dueSubjects: [],
      evidenceSummaries: [],
      recentSessions: [],
      upcomingAssignments: [],
      userPriorities: [],
      dispositions: {},
      examRescue: {
        enabled: true,
        paused: true,
        exams: [
          {
            id: 'ex_os',
            courseTitle: 'Operating Systems',
            examDateIso: config.exams[0].examDateIso,
            daysRemaining: 4,
            dailyBudgetMinutes: 60,
            masteryRatio: 0.25,
            backlogCount: 4,
          },
        ],
      },
    })
    expect(pausedCompass.rescuePlan?.paused).toBe(true)
    expect(pausedCompass.recommendations.some((r) => r.kind === 'RESCUE_MODE')).toBe(false)
  })
})
