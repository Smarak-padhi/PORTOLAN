/**
 * Portolan — Recent Activity & Resume Learning Workflow Test Suite
 *
 * Verifies Phase 5 resume learning requirements:
 * 1. Truthful, non-hallucinatory tracking of user learning sessions in SQLite.
 * 2. Recording document opens with exact page numbers.
 * 3. Recording personal study note edits and course navigations.
 * 4. Contextual aggregation for ResumeLearningContext (last document, note, course, pending milestones).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { RecentActivityService } from '../activity/recentActivityService.js'
import { IdeasVaultStore } from '../assistant/ideasVault.js'

describe('Resume Learning Workflow: Truthful Session Context', () => {
  let tempDir: string
  let vaultStore: IdeasVaultStore
  let activityService: RecentActivityService

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-resume-test-'))
    vaultStore = new IdeasVaultStore(tempDir)
    activityService = new RecentActivityService(vaultStore.getDatabase())
  })

  afterEach(() => {
    try {
      vaultStore.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('1. records document view with exact page number and retrieves in order', () => {
    activityService.recordActivity({
      activityType: 'DOCUMENT',
      entityId: 'doc_calculus_01',
      title: 'Calculus Early Transcendentals',
      subtitle: 'Page 42 • Chapter 3: Differentiation',
      pageNumber: 42,
      courseId: 'MATH101',
    })

    const activities = activityService.listRecent(5)
    expect(activities.length).toBe(1)
    expect(activities[0].activityType).toBe('DOCUMENT')
    expect(activities[0].title).toBe('Calculus Early Transcendentals')
    expect(activities[0].pageNumber).toBe(42)
    expect(activities[0].courseId).toBe('MATH101')
  })

  it('2. aggregates multi-entity resume learning context without hallucination', () => {
    // 1. Visit course
    activityService.recordActivity({
      activityType: 'COURSE',
      entityId: 'course_cs189',
      title: 'CS 189: Machine Learning',
      subtitle: 'UC Berkeley',
      courseId: 'course_cs189',
    })

    // 2. Open study note
    activityService.recordActivity({
      activityType: 'NOTE',
      entityId: 'note_svm_kernels',
      title: 'Support Vector Machines & Mercer Theorem',
      subtitle: 'Study Note • CS 189',
      courseId: 'course_cs189',
    })

    // 3. Open document at page 78
    activityService.recordActivity({
      activityType: 'DOCUMENT',
      entityId: 'doc_bishop_prml',
      title: 'Pattern Recognition and Machine Learning',
      subtitle: 'Page 78 • Section 4.3',
      pageNumber: 78,
      courseId: 'course_cs189',
    })

    const resumeContext = activityService.getResumeContext()

    expect(resumeContext.lastDocument).not.toBeNull()
    expect(resumeContext.lastDocument?.title).toBe('Pattern Recognition and Machine Learning')
    expect(resumeContext.lastDocument?.pageNumber).toBe(78)

    expect(resumeContext.lastNote).not.toBeNull()
    expect(resumeContext.lastNote?.title).toBe('Support Vector Machines & Mercer Theorem')

    expect(resumeContext.lastCourse).not.toBeNull()
    expect(resumeContext.lastCourse?.title).toBe('CS 189: Machine Learning')
    expect(resumeContext.hasResumeState).toBe(true)
  })

  it('3. returns empty resume state cleanly when no prior activities exist', () => {
    const emptyContext = activityService.getResumeContext()
    expect(emptyContext.hasResumeState).toBe(false)
    expect(emptyContext.lastDocument).toBeNull()
    expect(emptyContext.lastNote).toBeNull()
    expect(emptyContext.lastCourse).toBeNull()
    expect(emptyContext.incompleteMilestones.length).toBe(0)
  })
})
