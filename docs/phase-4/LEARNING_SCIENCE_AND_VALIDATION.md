# Learning Science and Validation

## Pedagogical Mechanisms Implemented
1. **Theory-to-Project Transfer:** `DsaTransferLink` explicitly bridges Phase 3 solved DSA problems (e.g., `rotate-array-k`) to Phase 4 projects (e.g., `iot-offline-sensor-logger`), reinforced by `calibrateProjectDifficulty()` which selects `LEARNING` vs. `PORTFOLIO` vs. `AMBITIOUS` based on demonstrated evidence and weekly hours.
2. **Productive Struggle & Socratic Framing:** `MENTORSHIP` mode walks students through problem clarification, constraints, NFRs, viable approaches, student rationale, trade-offs, and counterfactual constraint challenges before recording an ADR.
3. **Decision Revision & Metacognition:** `reviseAdr()` and `recordProjectRetrospective()` treat architectural decisions as hypotheses subject to constraint changes rather than one-shot artifacts.
4. **Anti-Illusion-of-Competence Guards:**
   - Milestones cannot be completed without `manualVerificationConfirmed === true` and non-empty `evidenceRef`.
   - `assessDefenseResponse()` evaluates conceptual clarity, reasoning, trade-offs, implementation grounding, and independent judgment, capping evidence levels when `provenance === 'CODE_GEN_ASSISTED'` or when responses are shallow (`EXPOSED`).
