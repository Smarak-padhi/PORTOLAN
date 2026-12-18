import { describe, expect, it } from 'vitest'
import {
  DSA_CURRICULUM_TOPICS,
  DSA_PROBLEMS,
  STARTER_PROJECT_CATALOGUE,
  SQL_EXERCISES,
  INTERVIEW_QUESTION_BANK,
  SYSTEMS_DESIGN_SCENARIOS,
  APTITUDE_QUESTION_BANK,
  applySyllabusUserCorrection,
  buildResourceImportPreview,
  buildUnitStudySequence,
  deduplicateDiscoveredResources,
  linkSyllabusTopicsToPortolan,
  parseSyllabusDocument,
  validateDsaCurriculumPack,
  type DiscoveredResourceItem,
} from '../../index.js'

describe('Phase 8 Slice 2 — Academic Domain, Syllabus Intelligence & Resource Navigator', () => {
  it('parses markdown/text/PDF-extracted syllabi with EXTRACTED_SUGGESTION provenance and never invents missing units or exams', () => {
    const rawMarkdown = `
# CS301 Operating Systems
Unit 1: Processes & Threads (8 hrs)
- Process control blocks, context switching
- POSIX threads, mutexes, deadlocks

Unit 2: Virtual Memory & Paging (10 hrs)
- Page tables, TLB, page faults

Assessment
- Midterm: 30% (2026-10-15)
- Final Exam: 50% (2026-12-10)
- Lab Practical: 20%
`
    const preview = parseSyllabusDocument(rawMarkdown, {
      sourceFormat: 'MARKDOWN',
      university: 'State Engineering University',
      programme: 'B.Tech CSE',
      semester: 'Sem 5',
    })

    expect(preview.unitCount).toBe(2)
    expect(preview.topicCount).toBe(8)
    expect(preview.assessmentCount).toBe(3)
    expect(preview.syllabus.courseCode).toBe('CS301')
    expect(preview.syllabus.provenance).toBe('EXTRACTED_SUGGESTION')
    expect(preview.extractedSuggestionCount).toBe(2 + 8 + 3)
    expect(preview.verifiedCount).toBe(0)
    expect(preview.userCorrectionCount).toBe(0)
    expect(preview.requiresUserConfirmation).toBe(true)
    expect(preview.missingSections).toEqual([])

    // Sparse syllabus without units or exams must NOT invent any
    const sparse = parseSyllabusDocument('Course Overview: Embedded C basics.', {
      courseTitle: 'Embedded Lab',
    })
    expect(sparse.unitCount).toBe(0)
    expect(sparse.assessmentCount).toBe(0)
    expect(sparse.missingSections).toContain('UNITS')
    expect(sparse.missingSections).toContain('ASSESSMENTS')
    expect(sparse.warnings.length).toBeGreaterThanOrEqual(2)
  })

  it('explicitly separates VERIFIED_SYLLABUS, EXTRACTED_SUGGESTION, and USER_CORRECTION', () => {
    const verified = parseSyllabusDocument('Unit 1: Graphs\n- BFS, DFS', {
      courseCode: 'CS202',
      courseTitle: 'Algorithms',
      verifiedByUser: true,
    })
    expect(verified.syllabus.provenance).toBe('VERIFIED_SYLLABUS')
    expect(verified.verifiedCount).toBeGreaterThan(0)
    expect(verified.requiresUserConfirmation).toBe(false)

    const corrected = applySyllabusUserCorrection(verified.syllabus, {
      courseTitle: 'Data Structures & Algorithms',
      updatedUnits: [
        {
          ...verified.syllabus.units[0]!,
          title: 'Graph Traversal & Shortest Paths',
        },
      ],
    })
    expect(corrected.provenance).toBe('USER_CORRECTION')
    expect(corrected.units[0]!.provenance).toBe('USER_CORRECTION')
    expect(corrected.units[0]!.topics[0]!.provenance).toBe('USER_CORRECTION')
  })

  it('links syllabus topics to Portolan DSA/Projects/Career and builds non-promoting 6-stage study sequence', () => {
    const preview = parseSyllabusDocument(
      'Unit 1: Trees & SQL Indexing\n- Binary trees, B-Trees, SQL joins and transactions\n- Graph BFS traversal',
      { courseCode: 'CS210', courseTitle: 'Data Systems' }
    )
    const linked = linkSyllabusTopicsToPortolan(preview.syllabus)
    const unit = linked.units[0]!
    expect(unit.topics.some((t) => (t.linkedDsaTopicIds ?? []).length > 0)).toBe(true)
    expect(unit.topics.some((t) => (t.linkedProjectIds ?? []).length > 0)).toBe(true)
    expect(unit.topics.some((t) => (t.linkedCareerTopics ?? []).includes('SQL_DATA_MODELING'))).toBe(true)

    const sequence = buildUnitStudySequence({ unit })
    expect(sequence.steps.map((s) => s.stage)).toEqual([
      'CONCEPT_EXPLANATION',
      'WORKED_EXAMPLE',
      'GUIDED_EXERCISE',
      'INDEPENDENT_EXERCISE',
      'DELAYED_REVISION',
      'TRANSFER_CHALLENGE',
    ])

    // Non-promotion invariant: no stage ever auto-promotes mastery; passive/guided stages never require unassisted pass
    for (const step of sequence.steps) {
      expect(step.promotesMasteryAutomatically).toBe(false)
    }
    expect(sequence.steps[0]!.requiresUnassistedPass).toBe(false)
    expect(sequence.steps[2]!.requiresUnassistedPass).toBe(false)
    expect(sequence.steps[3]!.requiresUnassistedPass).toBe(true)
    expect(sequence.steps[4]!.minDelayDays).toBe(7)
    expect(sequence.steps[5]!.requiresUnassistedPass).toBe(true)
  })

  it('deduplicates discovered resources and builds accurate import previews with storage estimates', () => {
    const items: DiscoveredResourceItem[] = [
      {
        id: 'r1',
        title: 'OS Notes.pdf',
        sourceKind: 'LOCAL_FILE',
        accessPermission: 'AUTHORIZED_FOLDER',
        location: 'C:\\Courses\\OS\\notes.pdf',
        estimatedBytes: 2 * 1024 * 1024,
        contentHash: 'abc123',
        discoveredAt: '2026-12-18T00:00:00Z',
        provenance: 'FOLDER_SCAN',
      },
      {
        id: 'r2',
        title: 'OS Notes Duplicate Path',
        sourceKind: 'LOCAL_FILE',
        accessPermission: 'AUTHORIZED_FOLDER',
        location: 'C:/Courses/OS/notes.pdf/',
        estimatedBytes: 2 * 1024 * 1024,
        discoveredAt: '2026-12-18T00:00:00Z',
        provenance: 'FOLDER_SCAN',
      },
      {
        id: 'r3',
        title: 'OS Notes Duplicate Hash',
        sourceKind: 'DIRECT_PDF_URL',
        accessPermission: 'DOWNLOADABLE',
        location: 'https://uni.edu/os/notes.pdf',
        estimatedBytes: 2 * 1024 * 1024,
        contentHash: 'ABC123',
        discoveredAt: '2026-12-18T00:00:00Z',
        provenance: 'LINK_DISCOVERY',
      },
      {
        id: 'r4',
        title: 'Restricted Portal Exam',
        sourceKind: 'UNIVERSITY_PORTAL',
        accessPermission: 'RESTRICTED',
        location: 'https://portal.uni.edu/protected/exam.pdf',
        discoveredAt: '2026-12-18T00:00:00Z',
        provenance: 'LINK_DISCOVERY',
      },
      {
        id: 'r5',
        title: 'Course Repo DevNote',
        sourceKind: 'DEVNOTE_CANDIDATE',
        accessPermission: 'VIEW_ONLY',
        location: 'https://drive.google.com/file/d/123/view',
        estimatedBytes: 512 * 1024,
        discoveredAt: '2026-12-18T00:00:00Z',
        provenance: 'USER_SELECTED',
      },
    ]

    const dedup = deduplicateDiscoveredResources(items)
    expect(dedup.unique.length).toBe(3)
    expect(dedup.duplicateCount).toBe(2)

    const preview = buildResourceImportPreview(items, { maxImportMb: 1 })
    expect(preview.totalFiles).toBe(3)
    expect(preview.duplicateCountRemoved).toBe(2)
    expect(preview.importableCount).toBe(2)
    expect(preview.restrictedCount).toBe(1)
    expect(preview.estimatedTotalBytes).toBe(2 * 1024 * 1024 + 512 * 1024)
    expect(preview.estimatedStorageMb).toBe(2.5)
    expect(preview.requiresConfirmation).toBe(true)
    expect(preview.warnings.some((w) => w.includes('RESTRICTED'))).toBe(true)
    expect(preview.warnings.some((w) => w.includes('exceeds configured cap'))).toBe(true)
  })

  it('validates portable DsaCurriculumPack and verifies expanded content counts', () => {
    expect(DSA_CURRICULUM_TOPICS.length).toBe(19)
    expect(DSA_PROBLEMS.length).toBe(48)
    expect(STARTER_PROJECT_CATALOGUE.length).toBe(18)
    expect(SQL_EXERCISES.length).toBe(15)
    expect(INTERVIEW_QUESTION_BANK.length).toBe(26)
    expect(SYSTEMS_DESIGN_SCENARIOS.length).toBe(10)
    expect(APTITUDE_QUESTION_BANK.length).toBe(10)

    const validResult = validateDsaCurriculumPack({
      packId: 'portolan-core-48',
      version: '1.0.0',
      title: 'Portolan Core 48 DSA Pack',
      description: 'Offline verified DSA curriculum pack',
      license: 'MIT',
      topics: DSA_CURRICULUM_TOPICS,
      problems: DSA_PROBLEMS,
    })
    expect(validResult.valid).toBe(true)
    expect(validResult.errors).toEqual([])
    expect(validResult.topicCount).toBe(19)
    expect(validResult.problemCount).toBe(48)

    const invalidResult = validateDsaCurriculumPack({
      packId: '',
      version: '1.0.0',
      title: 'Broken Pack',
      description: 'Missing fields',
      license: 'MIT',
      topics: [],
      problems: [
        {
          ...DSA_PROBLEMS[0]!,
          topicId: 'non-existent-topic',
        },
      ],
    })
    expect(invalidResult.valid).toBe(false)
    expect(invalidResult.errors.length).toBeGreaterThanOrEqual(3)
  })
})
