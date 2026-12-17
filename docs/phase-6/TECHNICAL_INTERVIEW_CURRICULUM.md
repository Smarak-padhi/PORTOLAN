# Technical Interview Curriculum

## 1. Ten Interview Modes (`ALL_INTERVIEW_MODES`)
Defined in `packages/domain/src/career/types.ts` and populated in `packages/domain/src/career/interviewCurriculum.ts`:
1. `BEHAVIORAL_STAR`
2. `PROJECT_DEEP_DIVE`
3. `DSA_PROBLEM_SOLVING`
4. `CODE_REVIEW_DEBUGGING`
5. `SYSTEMS_DESIGN`
6. `SQL_DATA_MODELING`
7. `CONCEPTUAL_FUNDAMENTALS`
8. `APTITUDE_QUANTITATIVE`
9. `ARCHITECTURE_TRADEOFFS`
10. `RAPID_TECHNICAL_SCREEN`

## 2. Curriculum Inventory (Observed Counts)
- **`INTERVIEW_QUESTION_BANK`:** `20` foundational prompts (`2` per mode across all `10` modes).
- **`SYSTEMS_DESIGN_SCENARIOS`:** `8` structured scenarios with constraints, scale targets, and expected trade-offs.
- **`SQL_EXERCISES`:** `11` deterministic SQLite exercises (`SELECT`/`WHERE`/`ORDER BY`, `JOIN`, `GROUP BY`, `HAVING`, window/CTE queries) with `schemaSql`, `seedSql`, `referenceSql`, and `expectedRows`.
- **`APTITUDE_QUESTION_BANK`:** `5` quantitative/logical/verbal reasoning prompts.
- **Transparency (`INTERVIEW_CURRICULUM_METADATA`):** Explicitly states that starter banks are foundational prompts rather than proprietary company leaks, and project-specific prompts are synthesized via `buildProjectGroundedQuestions`.
