# Interview Engine Architecture

## 1. Practice Modes & Session Lifecycle
Implemented in `packages/domain/src/career/interviewEngine.ts` and wired through `careerIpc.ts`:
- **Three `InterviewPracticeMode`s:**
  - `GUIDED`: Supportive coaching (`assistanceLevel >= 1`), never eligible for independent mastery promotion.
  - `MOCK`: Timed/structured simulation across selected `InterviewMode` prompts.
  - `INDEPENDENT_ASSESSMENT`: Zero-assistance (`assistanceLevel === 0`) evaluation eligible to record `INDEPENDENTLY_DEMONSTRATED` evidence when `overallScore >= 70`.
- **Session Persistence (`interview_sessions`):** `SqliteCareerStorage` stores questions, `InterviewFeedback` per question, `practiceMode`, `startedAt`, and `completedAt`.

## 2. Project-Grounded Questions (`buildProjectGroundedQuestions`)
Generates tailored `PROJECT_DEEP_DIVE` and `ARCHITECTURE_TRADEOFFS` prompts directly from the student's `StudioProjectRecord[]` and `ArchitectureDecisionRecord[]` in `SqliteProjectStorage`, requiring the student to defend real design choices and failure modes from their own work.

## 3. Evidence Engine Linkage
`portolan:career:interview-submit-answer` records outcomes into `SqliteEvidenceStorage` (`interview_<mode>`), mapping `feedback.recommendedEvidenceLevel` and `feedback.assistanceLevel` honestly so guided or AI-assisted sessions cannot inflate mastery.
