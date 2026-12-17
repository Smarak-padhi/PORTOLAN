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
