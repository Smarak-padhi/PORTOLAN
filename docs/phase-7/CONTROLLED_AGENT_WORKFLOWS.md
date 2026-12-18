# Controlled Agent Workflows & Tool Authorization

## 1. Workflows A–E (`packages/domain/src/companion/workflows.ts`)
All five guided workflows execute deterministically offline in Mode 0 and are exposed via `CompanionContextService.runWorkflow` and `UniversalCompanionView.tsx` (`Workflows & Reflection` tab):
- **Workflow A (`EXAM_PREP` / `buildExamPreparationWorkflow`):** Syllabus concepts + due flashcards -> structured `ExamStudyBlock[]`.
- **Workflow B (`THEORY_TO_PROJECT` / `buildTheoryToProjectWorkflow`):** Bridges academic concepts/courses to Project Studio dossiers & milestones.
- **Workflow C (`OPPORTUNITY_PREP` / `buildOpportunityPreparationWorkflow`):** Maps Radar opportunities + readiness gaps into concrete preparation tasks.
- **Workflow D (`RESUME_TO_INTERVIEW` / `buildResumeToInterviewWorkflow`):** Links verified Resume Vault claims to targeted interview practice prompts.
- **Workflow E (`WEEKLY_REFLECTION` / `buildWeeklyReflection`):** Summarizes weekly activity, independent vs. assisted evidence, and next-week focus.

## 2. Tiered Tool Authorization (`packages/domain/src/companion/toolRegistry.ts`)
- `COMPANION_TOOL_REGISTRY` classifies tools by `CompanionToolTier` (read-only local, local state mutation, external egress).
- `authorizeToolExecution(input)` enforces deterministic policy (`requestedByModel`, `userApproved`, `externalConsentGranted`), returning `ToolAuthorizationDecision` (`allowed`, `reason`).
- Every authorization decision is logged to `companion_tool_audit` in SQLite (`SqliteMemoryAndKnowledgeStorage`).
