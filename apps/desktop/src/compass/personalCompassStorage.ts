/**
 * Portolan — Personal Compass SQLite Storage
 *
 * Local-first, optional, user-controlled student context.
 * Strictly separates explicitly user-provided data from system-inferred data.
 * Default state: personalizationEnabled = false until explicitly enabled by the student.
 */

import type { DatabaseSync } from 'node:sqlite'
import type { CompassDisposition } from '@portolan/domain'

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
  readonly engineeringDomain: string | null
  readonly year: string | null
  readonly semester: string | null
  readonly programmingLanguages: readonly string[]
  readonly activeProjects: readonly string[]
  readonly weeklyAvailableHours: number | null
  readonly compassDispositions: Record<string, CompassDisposition>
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
    engineeringDomain: null,
    year: null,
    semester: null,
    programmingLanguages: [],
    activeProjects: [],
    weeklyAvailableHours: null,
    compassDispositions: {},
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
    this.migratePassportColumns()
  }

  private migratePassportColumns(): void {
    const cols = this.db.prepare(`PRAGMA table_info(personal_compass);`).all() as Array<{ name?: string }>
    const existing = new Set(cols.map((c) => String(c.name)))
    const additions: Array<[string, string]> = [
      ['engineering_domain', 'TEXT'],
      ['programming_languages_json', "TEXT NOT NULL DEFAULT '[]'"],
      ['active_projects_json', "TEXT NOT NULL DEFAULT '[]'"],
      ['weekly_available_hours', 'INTEGER'],
      ['compass_dispositions_json', "TEXT NOT NULL DEFAULT '{}'"],
    ]
    for (const [col, def] of additions) {
      if (!existing.has(col)) {
        this.db.exec(`ALTER TABLE personal_compass ADD COLUMN ${col} ${def};`)
      }
    }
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
      engineeringDomain: row.engineering_domain ? String(row.engineering_domain) : null,
      year: row.year ? String(row.year) : null,
      semester: row.semester ? String(row.semester) : null,
      programmingLanguages: parseJsonArray<string>(row.programming_languages_json),
      activeProjects: parseJsonArray<string>(row.active_projects_json),
      weeklyAvailableHours:
        row.weekly_available_hours !== null && row.weekly_available_hours !== undefined
          ? Number(row.weekly_available_hours)
          : null,
      compassDispositions: (() => {
        try {
          const parsed = JSON.parse(String(row.compass_dispositions_json || '{}'))
          return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
        } catch {
          return {}
        }
      })(),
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
      engineeringDomain:
        input.engineeringDomain !== undefined
          ? (input.engineeringDomain?.trim() || null)
          : current.engineeringDomain,
      year: input.year !== undefined ? (input.year?.trim() || null) : current.year,
      semester: input.semester !== undefined ? (input.semester?.trim() || null) : current.semester,
      programmingLanguages:
        input.programmingLanguages !== undefined
          ? [...input.programmingLanguages]
          : current.programmingLanguages,
      activeProjects:
        input.activeProjects !== undefined ? [...input.activeProjects] : current.activeProjects,
      weeklyAvailableHours:
        input.weeklyAvailableHours !== undefined
          ? input.weeklyAvailableHours
          : current.weeklyAvailableHours,
      compassDispositions:
        input.compassDispositions !== undefined
          ? { ...input.compassDispositions }
          : current.compassDispositions,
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
        id, institution, university, degree, branch, engineering_domain, year, semester,
        programming_languages_json, active_projects_json, weekly_available_hours, compass_dispositions_json,
        academic_interests_json, existing_knowledge_json, learning_interests_json,
        goal_required_skills_json, goals_json, career_certainty,
        learning_preferences_json, personalization_enabled, onboarding_skipped,
        data_origin, updated_at
      ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'USER_PROVIDED', ?)
      ON CONFLICT(id) DO UPDATE SET
        institution = excluded.institution,
        university = excluded.university,
        degree = excluded.degree,
        branch = excluded.branch,
        engineering_domain = excluded.engineering_domain,
        year = excluded.year,
        semester = excluded.semester,
        programming_languages_json = excluded.programming_languages_json,
        active_projects_json = excluded.active_projects_json,
        weekly_available_hours = excluded.weekly_available_hours,
        compass_dispositions_json = excluded.compass_dispositions_json,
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
      merged.engineeringDomain,
      merged.year,
      merged.semester,
      JSON.stringify(merged.programmingLanguages),
      JSON.stringify(merged.activeProjects),
      merged.weeklyAvailableHours,
      JSON.stringify(merged.compassDispositions),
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
