# User Validation & Beta Testing Plan (R5)

**Operational Rule:** Execute no automated outreach or survey distribution. All studies below require explicit human approval before launch.

---

## 1. Phased Validation Funnel

| Phase | Target Sample | Method | Primary Hypotheses Tested | Go / No-Go Exit Criteria |
|---|---|---|---|---|
| **Stage 1: Problem & Pricing Discovery** | `n = 15–20` interviews + `n = 100+` anonymous survey (split India Tier-1/2/3 vs. International; 1st–4th yr; CSE + Core) | `STUDENT_INTERVIEW_GUIDE.md` + opt-in university/Discord/club posts | H1: PYQ triage & exam rescue beat generic notes; H2: 8 GB RAM students reject local Ollama; H3: Willingness-to-pay ceiling in India (`<= ₹199/mo`). | `>= 60%` confirm top-3 pain points match backlog; clear signal on BYOK vs. managed AI friction. |
| **Stage 2: First-Run Usability Study** | `n = 10–12` moderated 30-min desktop sessions (5 Indian B.Tech, 5 International/Core) | Think-aloud tasks on clean build (no prior Portolan knowledge) | H4: Consolidating 12 -> 6 surfaces + landing on `Daily Compass` cuts time-to-first-value under 3 minutes. | Task completion `>= 85%` without facilitator hints; `<= 1` navigation confusion per user. |
| **Stage 3: 3-Week Closed Beta** | `n = 30–50` students during active midsem/exam prep | Signed Windows/macOS installer + opt-in local-only anonymized event counters (exported manually by user) | H5: `Rescue Mode` + `PYQ Intelligence` + `Mistake Intelligence` drive multi-week repeat usage without punitive streaks. | Day-14 retention `>= 35%`; median weekly active sessions `>= 3`; `0` critical data-loss bugs. |

---

## 2. Core Validation Metrics

1. **Activation (Time-to-First-Value):** % of new installs that import >= 1 syllabus/PDF or complete 1 DSA problem within 10 minutes.
2. **Retention & Recovery:** Day-7 and Day-14 active usage, **plus** *Missed-Session Recovery Rate* (% of users returning after a >= 5-day gap without uninstalling).
3. **Pedagogical Integrity:** % of AI-assisted sessions using `ASSISTANCE_LADDER` hints vs. requesting full solutions; FSRS retention stability on hint-graded DSA problems.
4. **Performance on Low-Spec Hardware:** Cold start `< 2.5s`, idle RAM `< 350 MB` on 8 GB Windows 11 laptops.
5. **Advocacy:** Qualitative Net Promoter rationale ("What would you tell a classmate Portolan replaces?").
