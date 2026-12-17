# Portolan Phase 3 — Optimization Mentor & Complexity Evaluation

## Design (`apps/desktop/src/dsa/optimizationMentor.ts`)
`analyzeSolutionAndCoach` deliberately separates **empirical observations** from **formal asymptotic proofs**:

1. **Correctness First:** Checks `execResult.passed` before offering optimization coaching. If tests fail, `detectMistakesFromExecution` categorizes likely issues (`SYNTAX_OR_RUNTIME_ERROR`, `MISSING_BASE_CASE`, `OFF_BY_ONE`, etc.) without mislabeling failed solutions as optimal.
2. **AST Structural Inspection:** Uses Python's `ast` module (not regex) to observe loop nesting depth, recursion, sorting calls, and hash-structure usage.
3. **Controlled Small-N Empirical Scaling:** For passing solutions when `runScalingBench` is enabled, measures execution growth between `N=100` and `N=200` (`T(2N)/T(N)`).
4. **Honest Coaching & Trade-off Nuance:**
   - Distinguishes heuristic cues (`CONSTANT_OR_LOG`, `LINEAR_OR_NLOGN`, `QUADRATIC_OR_HIGHER`, `INCONCLUSIVE`) with an explicit disclaimer that small-N timings and AST depth are **not** formal Big-O proofs.
   - Notes when simpler quadratic loops can be faster in practice for tiny inputs (`n < 20`) or tight memory budgets.

## Verified Results
- Unit test (`dsaCurriculumAndSandbox.test.ts`): Verified on `two-sum` with `O(n)` hash-map solution (`optimizationRecommended: false`) vs. correct `O(n^2)` nested-loop solution (`optimizationRecommended: true`, `heuristicCategory: 'QUADRATIC_OR_HIGHER'`).
- Live Electron CDP (`verify-phase3-e2e.mjs`): Measured `T(2N)/T(N) ≈ 5.18x` on `O(n^2)` Two Sum and displayed Socratic optimization guidance in `[data-testid="dsa-optimization-mentor"]`.
