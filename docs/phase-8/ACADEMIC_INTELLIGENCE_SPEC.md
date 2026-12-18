# Academic Intelligence & University/Syllabus Model

## 1. Extended Engineering Passport
- Extended `PersonalCompassProfile` (`packages/domain/src/companion/types.ts`) and `PersonalCompassStorage` (`apps/desktop/src/compass/personalCompassStorage.ts`) with additive columns: `preferredName`, `university`, `programme`, `academicYear`, `semester`, `currentCourses`, `upcomingExams`, `resourcePreferences`, and `onboardingState` (Phase 12 onboarding-ready without building mascot artwork yet).

## 2. University & Syllabus Intelligence (`packages/domain/src/academic/syllabus.ts`)
- **Models:** `UniversitySyllabus`, `SyllabusUnit`, `SyllabusTopic`, `SyllabusAssessmentComponent`, `SyllabusImportPreview`, and `UnitStudySequence`.
- **Provenance Separation:** Explicitly separates `VERIFIED_SYLLABUS`, `EXTRACTED_SUGGESTION`, and `USER_CORRECTION` and never invents missing units or exam dates (`missingSections` / `warnings` reported honestly).
- **Unit Study Sequence (`buildUnitStudySequence`):** Generates a 6-stage progression (`CONCEPT_EXPLANATION` -> `WORKED_EXAMPLE` -> `GUIDED_EXERCISE` -> `INDEPENDENT_EXERCISE` -> `DELAYED_REVISION` -> `TRANSFER_CHALLENGE`) that never auto-promotes mastery on passive/guided stages.
- **Storage & UI:** Persisted in `academic_syllabi` (`SqliteAcademicIntelligenceStorage`) and exposed in `AcademicIntelligencePanel.tsx` inside `CourseHub.tsx`.
