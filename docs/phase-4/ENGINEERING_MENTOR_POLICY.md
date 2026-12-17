# Engineering Mentor Policy

## 10-Step Mentorship Workflow (`packages/domain/src/projects/designMentor.ts`)
`DESIGN_MENTOR_STEPS` defines 10 ordered stages:
1. `CLARIFY_PROBLEM`
2. `USERS_AND_CONSTRAINTS`
3. `FUNCTIONAL_AND_NFRS`
4. `VIABLE_APPROACHES`
5. `STUDENT_CHOICE_AND_RATIONALE`
6. `TRADEOFFS`
7. `COUNTERFACTUAL_CONSTRAINT`
8. `DECISION_REVISION`
9. `RECORD_ADR`
10. `COMPLETE`

## Modes & Policies
- **Mentorship Mode (`MENTORSHIP`):** Socratic progression starting at Step 1 (`CLARIFY_PROBLEM`).
- **Consulting Mode (`CONSULTING`):** Direct mode starting at Step 4 (`VIABLE_APPROACHES`, skipping the first 3 framing steps) with step-skipping supported.
- **Anti-Stack-Bias Policy:** `generateProblemAwareApproaches()` inspects discipline and constraints so embedded/electronics/data/security problems receive domain-appropriate options (e.g., Bare-Metal Superloop + Static Ring Buffer, RTOS Task Separation) instead of generic web/cloud templates.
- **Counterfactual Testing:** Before finalizing an ADR, the mentor poses a constraint-change challenge (e.g., 10x load/sampling rate) and records the student's architectural response.
