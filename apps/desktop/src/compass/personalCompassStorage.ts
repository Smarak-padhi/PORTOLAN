/**
 * Portolan — Personal Compass SQLite Storage
 *
 * Local-first, optional, user-controlled student context.
 * Strictly separates explicitly user-provided data from system-inferred data.
 * Default state: personalizationEnabled = false until explicitly enabled by the student.
 */

import type { DatabaseSync } from 'node:sqlite'
import type {
  CompassDisposition,
  OnboardingState,
  PassportCourseEntry,
  PassportExamEntry,
  ResourcePreferences,
} from '@portolan/domain'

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
  readonly preferredName: string | null
  readonly institution: string | null
  readonly university: string | null
  readonly programme: string | null
  readonly degree: string | null
  readonly branch: string | null
  readonly engineeringDomain: string | null
  readonly academicYear: string | null
  readonly year: string | null
  readonly semester: string | null
  readonly currentCourses: readonly PassportCourseEntry[]
  readonly upcomingExams: readonly PassportExamEntry[]
  readonly resourcePreferences: ResourcePreferences | null
  readonly onboardingState: OnboardingState | null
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

function parseJsonObject<T>(raw: unknown): T | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as T) : null
  } catch {
    return null
  }
}

export function getDefaultPersonalCompass(): PersonalCompassProfile {
  return {
    id: 'default',
    preferredName: null,
    institution: null,
    university: null,
    programme: null,
    degree: null,
    branch: null,
    engineeringDomain: null,
    academicYear: null,
    year: null,
    semester: null,
    currentCourses: [],
    upcomingExams: [],
    resourcePreferences: null,
    onboardingState: null,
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
      ['preferred_name', 'TEXT'],
      ['programme', 'TEXT'],
      ['academic_year', 'TEXT'],
      ['current_courses_json', "TEXT NOT NULL DEFAULT '[]'"],
      ['upcoming_exams_json', "TEXT NOT NULL DEFAULT '[]'"],
      ['resource_preferences_json', 'TEXT'],
      ['onboarding_state_json', 'TEXT'],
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
      preferredName: row.preferred_name ? String(row.preferred_name) : null,
      institution: row.institution ? String(row.institution) : null,
      university: row.university ? String(row.university) : null,
      programme: row.programme ? String(row.programme) : null,
      degree: row.degree ? String(row.degree) : null,
      branch: row.branch ? String(row.branch) : null,
      engineeringDomain: row.engineering_domain ? String(row.engineering_domain) : null,
      academicYear: row.academic_year ? String(row.academic_year) : null,
      year: row.year ? String(row.year) : null,
      semester: row.semester ? String(row.semester) : null,
      currentCourses: parseJsonArray<PassportCourseEntry>(row.current_courses_json),
      upcomingExams: parseJsonArray<PassportExamEntry>(row.upcoming_exams_json),
      resourcePreferences: parseJsonObject<ResourcePreferences>(row.resource_preferences_json),
      onboardingState: parseJsonObject<OnboardingState>(row.onboarding_state_json),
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
      preferredName:
        input.preferredName !== undefined ? (input.preferredName?.trim() || null) : current.preferredName,
      institution: input.institution !== undefined ? (input.institution?.trim() || null) : current.institution,
      university: input.university !== undefined ? (input.university?.trim() || null) : current.university,
      programme: input.programme !== undefined ? (input.programme?.trim() || null) : current.programme,
      degree: input.degree !== undefined ? (input.degree?.trim() || null) : current.degree,
      branch: input.branch !== undefined ? (input.branch?.trim() || null) : current.branch,
      engineeringDomain:
        input.engineeringDomain !== undefined
          ? (input.engineeringDomain?.trim() || null)
          : current.engineeringDomain,
      academicYear:
        input.academicYear !== undefined ? (input.academicYear?.trim() || null) : current.academicYear,
      year: input.year !== undefined ? (input.year?.trim() || null) : current.year,
      semester: input.semester !== undefined ? (input.semester?.trim() || null) : current.semester,
      currentCourses:
        input.currentCourses !== undefined ? [...input.currentCourses] : current.currentCourses,
      upcomingExams:
        input.upcomingExams !== undefined ? [...input.upcomingExams] : current.upcomingExams,
      resourcePreferences:
        input.resourcePreferences !== undefined
          ? input.resourcePreferences
            ? { ...input.resourcePreferences }
            : null
          : current.resourcePreferences,
      onboardingState:
        input.onboardingState !== undefined
          ? input.onboardingState
            ? {
                ...input.onboardingState,
                completedStepIds: [...input.onboardingState.completedStepIds],
                dismissedTourIds: [...input.onboardingState.dismissedTourIds],
              }
            : null
          : current.onboardingState,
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
        id, preferred_name, institution, university, programme, degree, branch, engineering_domain,
        academic_year, year, semester, current_courses_json, upcoming_exams_json,
        resource_preferences_json, onboarding_state_json,
        programming_languages_json, active_projects_json, weekly_available_hours, compass_dispositions_json,
        academic_interests_json, existing_knowledge_json, learning_interests_json,
        goal_required_skills_json, goals_json, career_certainty,
        learning_preferences_json, personalization_enabled, onboarding_skipped,
        data_origin, updated_at
      ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'USER_PROVIDED', ?)
      ON CONFLICT(id) DO UPDATE SET
        preferred_name = excluded.preferred_name,
        institution = excluded.institution,
        university = excluded.university,
        programme = excluded.programme,
        degree = excluded.degree,
        branch = excluded.branch,
        engineering_domain = excluded.engineering_domain,
        academic_year = excluded.academic_year,
        year = excluded.year,
        semester = excluded.semester,
        current_courses_json = excluded.current_courses_json,
        upcoming_exams_json = excluded.upcoming_exams_json,
        resource_preferences_json = excluded.resource_preferences_json,
        onboarding_state_json = excluded.onboarding_state_json,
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
      merged.preferredName,
      merged.institution,
      merged.university,
      merged.programme,
      merged.degree,
      merged.branch,
      merged.engineeringDomain,
      merged.academicYear,
      merged.year,
      merged.semester,
      JSON.stringify(merged.currentCourses),
      JSON.stringify(merged.upcomingExams),
      merged.resourcePreferences ? JSON.stringify(merged.resourcePreferences) : null,
      merged.onboardingState ? JSON.stringify(merged.onboardingState) : null,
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
