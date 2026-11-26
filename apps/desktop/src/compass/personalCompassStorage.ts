/**
 * Portolan — Personal Compass SQLite Storage
 *
 * Local-first, optional, user-controlled student context.
 * Strictly separates explicitly user-provided data from system-inferred data.
 * Default state: personalizationEnabled = false until explicitly enabled by the student.
 */

import type { DatabaseSync } from 'node:sqlite'

export type CompassGoalType =
  | 'GATE'
  | 'PLACEMENTS'
  | 'PRIVATE_EMPLOYMENT'
  | 'RESEARCH'
  | 'HIGHER_STUDIES'
  | 'ENTREPRENEURSHIP'
  | 'PERSONAL_PROJECT'
  | 'GENERAL_LEARNING'
  | 'CUSTOM'

export type CompassCertainty = 'DECIDED' | 'LEANING' | 'EXPLORING' | 'UNDECIDED'

export type LearningPreferenceOption =
  | 'CONCEPT_FIRST'
  | 'PRACTICAL_EXAMPLES'
  | 'SOCRATIC_QUESTIONING'
  | 'GUIDED_PROBLEM_SOLVING'
  | 'CODE_WALKTHROUGHS'
  | 'EXAM_PREP'
  | 'REVISION'
  | 'TOPIC_CONNECTIONS'

export interface CompassGoal {
  readonly id: string
  readonly goalType: CompassGoalType
  readonly title: string
  readonly desiredOutcome?: string
  readonly targetDate?: string
  readonly relatedSkills?: readonly string[]
  readonly relatedCourses?: readonly string[]
  readonly progressNotes?: string
}

export interface PersonalCompassProfile {
  readonly id: 'default'
  readonly institution: string | null
  readonly university: string | null
  readonly degree: string | null
  readonly branch: string | null
  readonly year: string | null
  readonly semester: string | null
  readonly academicInterests: readonly string[]
  readonly existingKnowledge: readonly string[]
  readonly learningInterests: readonly string[]
  readonly goalRequiredSkills: readonly string[]
  readonly goals: readonly CompassGoal[]
  readonly careerCertainty: CompassCertainty | null
  readonly learningPreferences: readonly LearningPreferenceOption[]
  readonly personalizationEnabled: boolean
  readonly onboardingSkipped: boolean
  readonly dataOrigin: 'USER_PROVIDED'
  readonly updatedAt: string
}

export type SavePersonalCompassInput = Partial<Omit<PersonalCompassProfile, 'id' | 'dataOrigin' | 'updatedAt'>>

export type CompassResetSection =
  | 'EDUCATION'
  | 'KNOWLEDGE_AND_SKILLS'
  | 'GOALS'
  | 'LEARNING_PREFERENCES'
  | 'ALL'

export const PERSONAL_COMPASS_SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS personal_compass (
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
  personalization_enabled INTEGER NOT NULL DEFAULT 0 CHECK (personalization_enabled IN (0, 1)),
  onboarding_skipped INTEGER NOT NULL DEFAULT 0 CHECK (onboarding_skipped IN (0, 1)),
  data_origin TEXT NOT NULL DEFAULT 'USER_PROVIDED',
  updated_at TEXT NOT NULL
);
`

function parseJsonArray<T>(raw: unknown): T[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function getDefaultPersonalCompass(): PersonalCompassProfile {
  return {
    id: 'default',
    institution: null,
    university: null,
    degree: null,
    branch: null,
    year: null,
    semester: null,
    academicInterests: [],
    existingKnowledge: [],
    learningInterests: [],
    goalRequiredSkills: [],
    goals: [],
    careerCertainty: null,
    learningPreferences: [],
    personalizationEnabled: false,
    onboardingSkipped: false,
    dataOrigin: 'USER_PROVIDED',
    updatedAt: new Date().toISOString(),
  }
}

export class PersonalCompassStorage {
  private readonly db: DatabaseSync

  public constructor(db: DatabaseSync) {
    this.db = db
    this.db.exec(PERSONAL_COMPASS_SCHEMA_DDL)
  }

  public getProfile(): PersonalCompassProfile {
    const row = this.db
      .prepare('SELECT * FROM personal_compass WHERE id = ?;')
      .get('default') as Record<string, unknown> | undefined

    if (!row) {
      return getDefaultPersonalCompass()
    }

    return {
      id: 'default',
      institution: row.institution ? String(row.institution) : null,
      university: row.university ? String(row.university) : null,
      degree: row.degree ? String(row.degree) : null,
      branch: row.branch ? String(row.branch) : null,
      year: row.year ? String(row.year) : null,
      semester: row.semester ? String(row.semester) : null,
      academicInterests: parseJsonArray<string>(row.academic_interests_json),
      existingKnowledge: parseJsonArray<string>(row.existing_knowledge_json),
      learningInterests: parseJsonArray<string>(row.learning_interests_json),
      goalRequiredSkills: parseJsonArray<string>(row.goal_required_skills_json),
      goals: parseJsonArray<CompassGoal>(row.goals_json),
      careerCertainty: (row.career_certainty as CompassCertainty) || null,
      learningPreferences: parseJsonArray<LearningPreferenceOption>(row.learning_preferences_json),
      personalizationEnabled: Number(row.personalization_enabled) === 1,
      onboardingSkipped: Number(row.onboarding_skipped) === 1,
      dataOrigin: 'USER_PROVIDED',
      updatedAt: row.updated_at ? String(row.updated_at) : new Date().toISOString(),
    }
  }

  public saveProfile(input: SavePersonalCompassInput): PersonalCompassProfile {
    const current = this.getProfile()
    const now = new Date().toISOString()

    const merged: PersonalCompassProfile = {
      ...current,
      institution: input.institution !== undefined ? (input.institution?.trim() || null) : current.institution,
      university: input.university !== undefined ? (input.university?.trim() || null) : current.university,
      degree: input.degree !== undefined ? (input.degree?.trim() || null) : current.degree,
      branch: input.branch !== undefined ? (input.branch?.trim() || null) : current.branch,
      year: input.year !== undefined ? (input.year?.trim() || null) : current.year,
      semester: input.semester !== undefined ? (input.semester?.trim() || null) : current.semester,
      academicInterests: input.academicInterests !== undefined ? [...input.academicInterests] : current.academicInterests,
      existingKnowledge: input.existingKnowledge !== undefined ? [...input.existingKnowledge] : current.existingKnowledge,
      learningInterests: input.learningInterests !== undefined ? [...input.learningInterests] : current.learningInterests,
      goalRequiredSkills: input.goalRequiredSkills !== undefined ? [...input.goalRequiredSkills] : current.goalRequiredSkills,
      goals: input.goals !== undefined ? [...input.goals] : current.goals,
      careerCertainty: input.careerCertainty !== undefined ? input.careerCertainty : current.careerCertainty,
      learningPreferences: input.learningPreferences !== undefined ? [...input.learningPreferences] : current.learningPreferences,
      personalizationEnabled:
        input.personalizationEnabled !== undefined ? Boolean(input.personalizationEnabled) : current.personalizationEnabled,
      onboardingSkipped:
        input.onboardingSkipped !== undefined ? Boolean(input.onboardingSkipped) : current.onboardingSkipped,
      dataOrigin: 'USER_PROVIDED',
      updatedAt: now,
    }

    this.db.prepare(`
      INSERT INTO personal_compass (
        id, institution, university, degree, branch, year, semester,
        academic_interests_json, existing_knowledge_json, learning_interests_json,
        goal_required_skills_json, goals_json, career_certainty,
        learning_preferences_json, personalization_enabled, onboarding_skipped,
        data_origin, updated_at
      ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'USER_PROVIDED', ?)
      ON CONFLICT(id) DO UPDATE SET
        institution = excluded.institution,
        university = excluded.university,
        degree = excluded.degree,
        branch = excluded.branch,
        year = excluded.year,
        semester = excluded.semester,
        academic_interests_json = excluded.academic_interests_json,
        existing_knowledge_json = excluded.existing_knowledge_json,
        learning_interests_json = excluded.learning_interests_json,
        goal_required_skills_json = excluded.goal_required_skills_json,
        goals_json = excluded.goals_json,
        career_certainty = excluded.career_certainty,
        learning_preferences_json = excluded.learning_preferences_json,
        personalization_enabled = excluded.personalization_enabled,
        onboarding_skipped = excluded.onboarding_skipped,
        updated_at = excluded.updated_at;
    `).run(
      merged.institution,
      merged.university,
      merged.degree,
      merged.branch,
      merged.year,
      merged.semester,
      JSON.stringify(merged.academicInterests),
      JSON.stringify(merged.existingKnowledge),
      JSON.stringify(merged.learningInterests),
      JSON.stringify(merged.goalRequiredSkills),
      JSON.stringify(merged.goals),
      merged.careerCertainty,
      JSON.stringify(merged.learningPreferences),
      merged.personalizationEnabled ? 1 : 0,
      merged.onboardingSkipped ? 1 : 0,
      merged.updatedAt
    )

    return merged
  }

  public resetSection(section: CompassResetSection): PersonalCompassProfile {
    switch (section) {
      case 'EDUCATION':
        return this.saveProfile({
          institution: null,
          university: null,
          degree: null,
          branch: null,
          year: null,
          semester: null,
          academicInterests: [],
        })
      case 'KNOWLEDGE_AND_SKILLS':
        return this.saveProfile({
          existingKnowledge: [],
          learningInterests: [],
          goalRequiredSkills: [],
        })
      case 'GOALS':
        return this.saveProfile({
          goals: [],
          careerCertainty: null,
        })
      case 'LEARNING_PREFERENCES':
        return this.saveProfile({
          learningPreferences: [],
        })
      case 'ALL':
        this.db.prepare('DELETE FROM personal_compass WHERE id = ?;').run('default')
        return getDefaultPersonalCompass()
    }
  }

  public exportProfileJson(): string {
    return JSON.stringify(this.getProfile(), null, 2)
  }
}
