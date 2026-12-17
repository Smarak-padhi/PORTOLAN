# Systems Design Mentor

## 1. Scenario Bank (`SYSTEMS_DESIGN_SCENARIOS`)
Defined in `packages/domain/src/career/interviewCurriculum.ts`, `SYSTEMS_DESIGN_SCENARIOS` provides **8** structured architectural scenarios with explicit scale constraints, target components, failure modes, and expected trade-off discussions.

## 2. Trade-Off & Project-Grounded Evaluation
- **Rubric Evaluation (`assessInterviewResponse` in `interviewEngine.ts`):** Evaluates systems design and `ARCHITECTURE_TRADEOFFS` responses on concept coverage, explicit trade-off reasoning, failure-mode/edge-case handling, and clarity/structure.
- **Project & ADR Linkage (`buildProjectGroundedQuestions`):** Synthesizes architectural defense prompts directly from the student's `SqliteProjectStorage` projects and `ArchitectureDecisionRecord[]` entries so students practice defending real decisions they made in Project Studio.
