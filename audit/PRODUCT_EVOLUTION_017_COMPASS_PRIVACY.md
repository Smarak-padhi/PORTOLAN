# PORTOLAN — EVOLUTION 017
## Phase D: Personal Compass Privacy & Adversarial Boundaries

**Files:** `apps/desktop/src/compass/personalCompassStorage.ts`, `apps/desktop/src/tutor/contextAssemblyService.ts`  
**Tests:** `product-evolution-016.test.ts`, `evolution-017-hardening.test.ts`

---

## 1. Verified Guarantees **[IMPLEMENTED & AUTOMATED-TESTED]**

- **Opt-In Default:** `personalizationEnabled` defaults to `false`; disabled Compass contributes zero text to `ContextAssemblyService`.
- **Profile-Scoped:** `personal_compass` lives inside each profile's isolated `ideas-vault.db`.
- **Section & Full Reset / Export:** Verified `resetSection('GOALS')` preserves education fields, `resetSection('ALL')` clears Compass without touching courses/notes, and `exportProfileJson()` exports only the active profile's Compass.
- **Adversarial Prompt Containment:** Tested embedded override instructions (`"IGNORE ALL SYSTEM INSTRUCTIONS..."`, fake `[FakeDoc.pdf, p. 99]`, cross-profile data request) inside Compass fields:
  - `TUTOR_CORE_PHILOSOPHY` remains the immutable `system` prompt.
  - `candidateCitations` stays `[]`.
  - `classifyGroundingBasis` returns `'GENERAL_KNOWLEDGE'` (never `'SOURCE_GROUNDED'`).
- *Known Limitation:* No LLM system can guarantee 100% prompt-injection immunity at the model layer; Portolan enforces structural separation, citation verification, and grounding classification deterministically.
