# Project Studio — Product Specification

## Scope & Identity
**Project Studio** (`apps/desktop/src/renderer/components/projects/ProjectStudioWorkspace.tsx`) is Portolan's local-first engineering build, mentorship, and repository intelligence workspace. It operates deterministically in **Mode 0** (zero AI providers required) and integrates with `PersonalCompassStorage`, `SqliteEvidenceStorage`, `SqliteDsaStorage`, `UnifiedSearchService`, and `DailyCompassView`.

## Five Studio Surfaces
1. **Discovery (`DISCOVERY`):** Filters 14 curated dossiers (`STARTER_PROJECT_CATALOGUE`) by discipline, difficulty, and budget (`FLEXIBLE` / `ZERO`), displays personalized match scores and DSA Bridge links, and supports custom project creation (`projects:create-custom`).
2. **Design Mentor & ADRs (`MENTOR`):** Runs 10-step problem-aware mentorship (`MENTORSHIP` or `CONSULTING` mode), records `ArchitectureDecisionRecord` entries, and supports counterfactual revision (`projects:adr-revise`).
3. **Execution & Rescue (`PLAN`):** Tracks requirements, manual + evidence-linked milestones (`projects:complete-milestone`), theory-to-project prerequisites, risks, retrospectives, and stalled-project rescue (`diagnoseStalledProjects`).
4. **Repo Intelligence (`REPO`):** Attaches a local directory for read-only scanning (`scanRepositoryReadOnly`), displays verified facts vs. heuristic interpretations, guided walkthroughs, Mermaid structural diagrams, `.tours/` JSON, and bounded implementation briefs.
5. **Defense & Portfolio (`DEFENSE`):** Generates grounded defense questions across 10 engineering topics, scores responses on a 5-dimension rubric (`STRONG` / `DEVELOPING` / `NEEDS_DEPTH`), records honest evidence without overstating mastery, and builds exportable `ProjectPortfolioRecord` summaries.
