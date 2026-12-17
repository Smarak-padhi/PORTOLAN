# Student Psychology & Validation

## Design Safeguards Against Anxiety & Overwhelm
1. **No Fake Urgency or Punitive Streaks:** `DailyCompassView` and `RadarWorkspace` surface deadline proximity (`daysRemaining`) factually without streak counters, red-alert spam, or guilt-driven copy.
2. **Honest Stretch Labeling:** `assessOpportunityReadiness` distinguishes `READY_TO_APPLY` from `CLOSE_GAP`, `NEEDS_PREPARATION`, and `STRETCH_GOAL` with concrete, bounded `PreparationSprintPlan` steps rather than binary pass/fail rejection.
3. **Source Uncertainty Transparency:** When upstream listings omit deadlines or eligibility details, `TrustWarning` badges (`MISSING_DEADLINE`, `AMBIGUOUS_ELIGIBILITY`) tell the student what is unknown rather than guessing.
4. **User Agency:** `userProvidedInfo` overrides (`customDeadlineIso`, `manualEligibilityOverride`, `userNotes`, `userAdjustedHours` on roadmaps) ensure the student remains in control of their plan.
