# PORTOLAN — PRODUCT EVOLUTION 016
## Phase D: Personal Compass Specification

**Implementation:** `apps/desktop/src/compass/personalCompassStorage.ts` + `PersonalCompassModal.tsx`  
**Date:** 26 November 2026

---

## 1. Design Principles

1. **Optional & Skippable:** Students can skip setup and use every Portolan feature immediately.
2. **Separated Knowledge Categories:** Strictly separates:
   - **Existing Knowledge** (what the student already knows)
   - **Learning Interests** (what they want to explore)
   - **Goal-Required Skills** (skills needed for a target goal)
3. **No Inferred Assumptions:** Reading a PDF never marks a topic as "known". All fields carry `dataOrigin: 'USER_PROVIDED'`.
4. **Institution-Agnostic:** Free-text `institution`, `university`, `degree`, `branch`, `year`, `semester` support any college or curriculum.
5. **Opt-In by Default:** `personalizationEnabled` defaults to `false` until explicitly enabled.

---

## 2. Schema (`personal_compass` in `ideas-vault.db`) **[IMPLEMENTED]**

- Single-row per profile (`id = 'default'`), created idempotently via `CREATE TABLE IF NOT EXISTS personal_compass`.
- Supports `saveProfile()`, `resetSection('EDUCATION' | 'KNOWLEDGE_AND_SKILLS' | 'GOALS' | 'LEARNING_PREFERENCES' | 'ALL')`, and `exportProfileJson()`.
- Supported Goal Types: `GATE`, `PLACEMENTS`, `PRIVATE_EMPLOYMENT`, `RESEARCH`, `HIGHER_STUDIES`, `ENTREPRENEURSHIP`, `PERSONAL_PROJECT`, `GENERAL_LEARNING`, `CUSTOM`.
- Supported Career Certainty: `DECIDED`, `LEANING`, `EXPLORING`, `UNDECIDED`.
