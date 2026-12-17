# Engineering Passport Specification

> **Purpose:** An optional, user-editable student profile extending `PersonalCompassStorage` (`apps/desktop/src/compass/personalCompassStorage.ts`) across **all** engineering disciplines—strictly separating self-reported claims from verified evidence.

---

## 1. Schema & Discipline Support
- **Identity & Academic Context:** `displayName`, `degree` (e.g., B.Tech, B.S., M.S., Self-Taught), `semesterOrStage` (optional), `engineeringDomain` (`CSE`, `ECE`, `Mechanical`, `Civil`, `Electrical`, `Chemical`, `Biotech`, `Aerospace`, `Interdisciplinary`, or custom string).
- **Capabilities & Goals (Self-Reported):**
  - `programmingLanguages`: `string[]` (optional; empty allowed for non-software disciplines)
  - `academicSubjects`: `string[]`
  - `technicalInterests`: `string[]`
  - `careerGoals`: `{ targetRole: string; targetDomains: string[]; timelineMonths?: number }[]`
  - `weeklyAvailableHours`: `number`
  - `existingProjects`: `{ title: string; domain: string; summary: string; repoOrArtifactRef?: string }[]`
  - `learningPreferences`: `{ explanationStyle: 'concise' | 'socratic' | 'visual' | 'example-first'; examModeDefault: boolean }`
  - `selfReportedConfidence`: `Record<string, 1 | 2 | 3 | 4 | 5>` (per-subject/domain)

---

## 2. Hard Invariants
1. **Optionality:** Every field is optional; Portolan works 100% with an empty Passport (`personalizationEnabled: false` by default).
2. **No Mastery Promotion:** Self-reported confidence or listed languages carry `dataOrigin: 'USER_PROVIDED'` and **never** elevate `LearningEvidenceLevel` in the Evidence Engine.
3. **No Unsupported Labels:** Zero Myers-Briggs, VARK "learning style" pseudoscience, or psychological profiling.
4. **Minimal Data:** No birthdates, grades/GPAs, institution IDs, or sensitive demographics required.
