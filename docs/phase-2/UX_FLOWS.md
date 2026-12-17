# Phase 2 UX Flows (Minimum Coherent Experience)

> **Design System:** Preserve `Telemetry Codex` Slate & Vellum tokens (`telemetryCodexTokens.ts`), `InstrumentSpine`, and calm typography. Avoid AI slop (no neon gradients, no pulsing badges, no fake sample cards, no punitive streak counters).

---

## 1. Core Phase 2 User Flows
1. **Optional Engineering Passport Onboarding:**
   - Skippable 2-step setup inside existing `PortolanOnboardingModal`: (1) Select engineering domain (CSE, ECE, Mechanical, etc.) + optional target role/hours; (2) Choose AI Mode (Mode 0 Offline Default / Mode 2 Local Ollama / Mode 3 BYOK Key).
2. **Daily Compass Home (New Default Landing or Spine Tab):**
   - Calm 3-section briefing: **Today's Priority** (up to 3 items: due FSRS cards, upcoming assignment milestones, weak concepts), **Independent Mastery Snapshot** (counts of `RETAINED` vs `GUIDED_SOLVED` concepts—no streaks/XP), and **Quick Launch** (`Ctrl+K` Search, Resume Last Session).
3. **Evidence & Progress Inspection Drawer:**
   - Clicking any skill/concept shows its exact `LearningEvidenceLevel`, underlying `DemonstratedAbility` logs, `detectCrutchVelocity` warning if applicable, and an **"Edit / Override Evidence"** button.
4. **Adaptive Assistance Controls (Inside `LearningSessionWorkspace`):**
   - Visible stage indicator (`Stage 1: Attempt` → `Stage 7: Direct Explanation`), **"Exam / Unassisted Mode"** toggle, and a non-punitive **"Explain Directly"** button at every turn.
5. **AI Provider & Privacy Controls (Settings Modal):**
   - Clear mode selector (0–3), explicit consent dialog + PII redaction preview before enabling Mode 3 BYOK, and **Clear Offline / Unavailable** status pill in the top bar (never silent failures).
6. **Memory & Privacy Controls:**
   - One-click JSON/Markdown export, profile switcher, and per-item/full-profile delete confirmation.
