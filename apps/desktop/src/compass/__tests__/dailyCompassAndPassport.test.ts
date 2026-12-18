import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { PersonalCompassStorage } from '../personalCompassStorage.js'
import { buildDailyCompass } from '@portolan/domain'

describe('Engineering Passport & Daily Compass', () => {
  it('migrates legacy personal_compass table cleanly and persists multi-discipline Passport fields', () => {
    const db = new DatabaseSync(':memory:')
    // Simulate legacy schema before Phase 2 columns
    db.exec(`
      CREATE TABLE personal_compass (
        id TEXT PRIMARY KEY CHECK (id = 'default'),
        institution TEXT,
        university TEXT,
        degree TEXT,
        branch TEXT,
        year TEXT,
        semester TEXT,
        academic_interests_json TEXT NOT NULL DEFAULT '[]',
        existing_knowledge_json TEXT NOT NULL DEFAULT '[]',
        learning_interests_json TEXT NOT NULL DEFAULT '[]',
        goal_required_skills_json TEXT NOT NULL DEFAULT '[]',
        goals_json TEXT NOT NULL DEFAULT '[]',
        career_certainty TEXT,
        learning_preferences_json TEXT NOT NULL DEFAULT '[]',
        personalization_enabled INTEGER NOT NULL DEFAULT 0,
        onboarding_skipped INTEGER NOT NULL DEFAULT 0,
        data_origin TEXT NOT NULL DEFAULT 'USER_PROVIDED',
        updated_at TEXT NOT NULL
      );
    `)

    const storage = new PersonalCompassStorage(db)
    const saved = storage.saveProfile({
      engineeringDomain: 'Mechanical',
      programmingLanguages: ['MATLAB', 'Python'],
      activeProjects: ['Heat Exchanger Optimization'],
      weeklyAvailableHours: 12,
      compassDispositions: { compass_due_flashcards: 'PRIORITIZED' },
    })

    expect(saved.engineeringDomain).toBe('Mechanical')
    expect(saved.programmingLanguages).toEqual(['MATLAB', 'Python'])
    expect(saved.weeklyAvailableHours).toBe(12)
    expect(saved.dataOrigin).toBe('USER_PROVIDED')
    expect(storage.getProfile().compassDispositions['compass_due_flashcards']).toBe('PRIORITIZED')
  })

  it('persists extended Engineering Passport & OnboardingState fields without clobbering existing profiles', () => {
    const db = new DatabaseSync(':memory:')
    const storage = new PersonalCompassStorage(db)

    storage.saveProfile({
      engineeringDomain: 'Computer Science',
      university: 'National Institute of Technology',
      semester: '6',
    })

    const updated = storage.saveProfile({
      preferredName: 'Asha',
      programme: 'B.Tech Computer Science',
      academicYear: 'Year 3',
      currentCourses: [
        { id: 'c-os', code: 'CS301', title: 'Operating Systems', credits: 4 },
      ],
      upcomingExams: [
        { id: 'ex-os-mid', title: 'OS Midterm', courseId: 'c-os', dateIso: '2026-10-20', kind: 'MIDTERM' },
      ],
      resourcePreferences: {
        preferredFormats: ['PDF', 'MARKDOWN'],
        localFoldersOnly: true,
        maxImportSizeMb: 100,
        autoTagByCourse: true,
      },
      onboardingState: {
        status: 'IN_PROGRESS',
        currentStepId: 'passport-courses',
        completedStepIds: ['welcome', 'passport-identity'],
        dismissedTourIds: [],
        replayCount: 1,
        lastUpdatedAt: '2026-12-18T06:00:00Z',
      },
    })

    expect(updated.engineeringDomain).toBe('Computer Science')
    expect(updated.university).toBe('National Institute of Technology')
    expect(updated.preferredName).toBe('Asha')
    expect(updated.programme).toBe('B.Tech Computer Science')
    expect(updated.academicYear).toBe('Year 3')
    expect(updated.currentCourses).toHaveLength(1)
    expect(updated.upcomingExams).toHaveLength(1)
    expect(updated.resourcePreferences?.preferredFormats).toEqual(['PDF', 'MARKDOWN'])
    expect(updated.onboardingState?.status).toBe('IN_PROGRESS')
    expect(updated.onboardingState?.replayCount).toBe(1)

    const reloaded = storage.getProfile()
    expect(reloaded.preferredName).toBe('Asha')
    expect(reloaded.currentCourses[0]?.code).toBe('CS301')
    expect(reloaded.upcomingExams[0]?.kind).toBe('MIDTERM')
    expect(reloaded.onboardingState?.completedStepIds).toEqual(['welcome', 'passport-identity'])
  })

  it('builds deterministic Daily Compass recommendations respecting Dismiss, Postpone, and Prioritize', () => {
    const summary = buildDailyCompass({
      dueFlashcardsCount: 4,
      dueSubjects: ['Signals', 'Control Systems'],
      evidenceSummaries: [
        {
          skillId: 'laplace',
          skillName: 'Laplace Transforms',
          domain: 'ECE',
          verifiedLevel: 'GUIDED_SOLVED',
          effectiveLevel: 'GUIDED_SOLVED',
          activeOverride: null,
          attemptCount: 3,
          unassistedPassCount: 0,
          crutchVelocityDetected: true,
          lastAssessedAt: '2026-12-17T00:00:00Z',
        },
        {
          skillId: 'bode',
          skillName: 'Bode Plots',
          domain: 'ECE',
          verifiedLevel: 'RETAINED',
          effectiveLevel: 'RETAINED',
          activeOverride: null,
          attemptCount: 2,
          unassistedPassCount: 2,
          crutchVelocityDetected: false,
          lastAssessedAt: '2026-12-17T00:00:00Z',
        },
      ],
      recentSessions: [{ id: 's1', title: 'PID Controller Lab', updatedAt: '2026-12-17T00:00:00Z' }],
      upcomingAssignments: [],
      userPriorities: ['Finish Control Systems Lab'],
      dispositions: {
        compass_session_s1: 'DISMISSED',
        compass_priority_finish_control_systems_lab: 'PRIORITIZED',
      },
    })

    expect(summary.recommendations.find((r) => r.id === 'compass_session_s1')).toBeUndefined()
    expect(summary.recommendations[0].id).toBe('compass_priority_finish_control_systems_lab')
    expect(summary.genuineProgress).toEqual({
      independentOrHigherCount: 1,
      retainedCount: 1,
      totalTrackedSkills: 2,
    })
  })
})
