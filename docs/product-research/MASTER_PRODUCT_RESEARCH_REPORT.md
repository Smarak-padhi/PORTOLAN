# Master Product Research & Design Intelligence Report (R6)

**Audit Baseline:** Commit `bd8dd291de20ee644d044260431082c2cd3e8272` (with concurrent `HEAD` `7b0f555` untouched) | **Date:** `2026-12-18`  
**Document Index (`docs/product-research/`):**
1. [STUDENT_NEEDS_RESEARCH.md](STUDENT_NEEDS_RESEARCH.md) | 2. [REDDIT_RESEARCH_REGISTRY.md](REDDIT_RESEARCH_REGISTRY.md) | 3. [ACADEMIC_RESEARCH_SYNTHESIS.md](ACADEMIC_RESEARCH_SYNTHESIS.md) | 4. [ENGINEERING_STUDENT_PERSONAS.md](ENGINEERING_STUDENT_PERSONAS.md) | 5. [COMPETITOR_FEATURE_MATRIX.md](COMPETITOR_FEATURE_MATRIX.md) | 6. [PORTOLAN_FEATURE_GAP_ANALYSIS.md](PORTOLAN_FEATURE_GAP_ANALYSIS.md) | 7. [INNOVATION_OPPORTUNITIES.md](INNOVATION_OPPORTUNITIES.md) | 8. [PRIORITIZED_FEATURE_BACKLOG.md](PRIORITIZED_FEATURE_BACKLOG.md) | 9. [VISUAL_IDENTITY_RESEARCH.md](VISUAL_IDENTITY_RESEARCH.md) | 10. [COLOUR_PALETTE_EVALUATION.md](COLOUR_PALETTE_EVALUATION.md) | 11. [TYPOGRAPHY_AND_DESIGN_TOKENS.md](TYPOGRAPHY_AND_DESIGN_TOKENS.md) | 12. [MASCOT_AND_CHARACTER_EXPLORATION.md](MASCOT_AND_CHARACTER_EXPLORATION.md) | 13. [WEBSITE_EXPERIENCE_STRATEGY.md](WEBSITE_EXPERIENCE_STRATEGY.md) | 14. [STUDENT_INTERVIEW_GUIDE.md](STUDENT_INTERVIEW_GUIDE.md) | 15. [USER_VALIDATION_PLAN.md](USER_VALIDATION_PLAN.md) | 16. [RECOMMENDED_ROADMAP_ADJUSTMENTS.md](RECOMMENDED_ROADMAP_ADJUSTMENTS.md) | 17. `MASTER_PRODUCT_RESEARCH_REPORT.md`

---

## Part I: Executive Summary

### 1. 10 Most Significant Observed Student Problems
1. **PYQ & Exam Triage Chaos:** Semester exams and GATE prep rely heavily on Previous-Year Question Papers (PYQs) trapped in unindexed, poorly scanned PDFs (`r/Btechtards` #1, #4).
2. **Pre-Exam Crunch & Overdue Flashcard Collapse:** 1–2 week exam cramming and massive overdue spaced-repetition backlogs (e.g., ~3,000 Anki cards) cause students to abandon review habits (`r/Btechtards` #1, `r/Anki` #19).
3. **AI Trust & Cognitive Offloading:** **46%** of developers distrust AI accuracy and **66%** struggle with "almost right" solutions (Stack Overflow 2025); frequent AI reliance correlates with lower critical thinking via cognitive offloading (Gerlich 2025, $b = -0.25$), leaving students unable to code independently in interviews (`r/developersIndia` #8).
4. **Tiered Placement Cliff & OA Burnout:** Indian B.Tech median CTC drops **3.2x** from Top-10 (₹18.7L) to Tier-3 (₹5.75L) (Deloitte India 2026); students face >8.0 CGPA cutoffs and repeated OA/interview rejections (`r/developersIndia` #6).
5. **DSA Revision Decay:** Binary "solved/unsolved" LeetCode tracking fails in interviews without honest solo-vs-hint spaced repetition (`r/leetcode` #15).
6. **Tool Setup Paralysis & Abandonment:** Students abandon elaborate Obsidian/Notion dashboards during heavy semesters due to high maintenance overhead (`r/ObsidianMD` #18, `r/Notion` #20).
7. **Low-Spec Hardware & Cost Constraints:** 8 GB RAM Windows 11 laptops choke on heavy local tools and 7B+ local LLMs (`r/Btechtards` #5; Ollama `gemma4:e2b` requires 8 GB VRAM).
8. **Subjective Practical Vivas & Lab Anxiety:** Lack of transparent viva rubrics and oral defense practice creates acute lab grading anxiety (`r/Btechtards` #2).
9. **Empty-State & Tutorial-Hell Plateaus:** Students get stuck between basic syntax tutorials and real systems/hardware engineering (`r/computerscience` #14, `r/ECE` #12).
10. **Team Freeloading & Missed Deadlines:** Unstructured group lab/project coordination leads to solo carry-loads (`r/EngineeringStudents` #10, #11).

### 2. 10 Highest-Value Improvements
1. **Wire AI Provider Settings UI & Cost-Aware BYOK Router** (Gemini Flash-Lite / OpenAI mini / Groq + persistent SQLite consent) so 8 GB laptops aren't forced onto Ollama.
2. **Unify SQLite Connection & Fix `AdaStudyFolio` Persistence** (eliminate dual `ideas-vault.db` handles and broken `gravitas:vault-*` IPC).
3. **Build PYQ Intelligence** (topic-frequency tagging + PDF page citations + FSRS card generation).
4. **Build Rescue Mode** ("Exam in N days" + "Gentle Catch-Up" pausing new cards without punitive streaks).
5. **Ship University Resource Packs** (curated JSON starter packs eliminating empty `Courses` and `Radar` cold-starts).
6. **Upgrade Mistake Intelligence** (solo-vs-hint DSA grading + OOPS/DBMS/OS/CN rapid-review FSRS deck).
7. **Consolidate Navigation from 12 Surfaces -> 6** (`Compass`, `Courses`, `Practice`, `Projects`, `Career & Radar`, `Companion`) and default to `Daily Compass`.
8. **Fix WCAG 2.2 AA Contrast Failures** (`TelemetrySlate` `4.06:1` / `TelemetryVellum` `4.19:1` `textMuted`).
9. **Phase 11 Multimodal Academic Notebook** (Cloud Vision BYOK for handwritten notes & cut-off PYQ diagrams).
10. **Phase 11 AI Text Viva & Defense Drill** (oral-style follow-up questioning grounded in student labs/repos).

### 3. Existing Features to Simplify, Consolidate, or Remove
- **Remove (~32,000+ lines):** Retired Gravitas kernel/continuity/task-export subsystem (`kernelHost.ts`, `supervisor.ts`, `continuity.ts`, `ideasVault.ts`), `index.html` legacy fixture DOM (`lines 2410-3456`), broken 5-mascot UI (`MascotFamily.tsx`, `CompanionDialogueFlap.tsx`, `SpecialistEngine.ts` with 17 dead PNGs & `"Hello Smarak!"` leaks), `companion.html/ts`, and unwired `PyodideWorkerAdapter` / `VectorSearchService` until actually integrated.
- **Consolidate:** Merge `MAP` into `Companion`, `LIBRARY` & `DISCOVERY` into `Courses`, `ADA_FOLIO` notes into `Courses`, and `SESSIONS` + `SocraticTutorDrawer` into unified study session flows.

### 4. Strongest Differentiators
1. **Exam-to-Placement Continuity in One Local SQLite DB:** PDFs/PYQs -> FSRS -> DSA Mistake Intelligence -> Project ADRs -> Provenance-Gated Resume.
2. **Anti-Offloading Pedagogy:** `ASSISTANCE_LADDER` + `Independent Mode (No AI)` + exact local PDF citations directly answer the Stack Overflow 2025 trust gap and Gerlich (2025) offloading risk.
3. **Zero-Server-Cost Offline-First Resilience:** Mode 0 works 100% offline on 8 GB laptops; BYOK cloud-flash costs ~₹17–₹55/mo (~$0.20–$0.65/mo) for moderate usage.

### 5. Three Most Promising Visual Identities
1. **Deep Harbour (Modern Maritime Navigation)** — `#0D2233` / `#F9F6EE` / `#73E2CC` & `#006B65` *(Recommended Primary)*.
2. **Editorial Ink & Chart (Swiss Maritime Technical)** — `#101418` / `#FFFFFF` / `#63C7B2` & `#0F6B5B` *(Optional high-neutrality preset)*.
3. **Celestial Astrolabe (Night-Sky Navigation)** — `#0B101B` / `#FAF8F3` / `#E8B86D` & `#8B5A12`.

### 6. Recommended App & Website Colour System
**Deep Harbour** (dark `#0D2233` canvas + `#F9F6EE` text = `15.03:1`; light `#F9F6EE` vellum + `#0D2233` ink = `15.03:1`; muted text `>= 4.71:1`; primary teal `#73E2CC` dark / `#006B65` light = `10.42:1` / `5.91:1`; light-mode warm accent darkened to `#8A5A00` = `5.49:1` instead of raw `#F4C779` which fails at `1.46:1`).

### 7. Proposed Original Character Direction (Unfinalized)
**Arctic Tern Cartographer** (named **`Tern`**) or **Minimal Brass Compass** (**`Meridian`**): single monochrome/two-tone geometric SVG emblem, strictly optional ("Quiet Mode / Hide Companion" toggle), progressive re-openable onboarding tour, zero fake chat bubbles or punitive streaks.

### 8. Realistic Roadmap Through Portolan 1.0
Finish Phase 9/10 -> Pre-V1 Stabilization (prune legacy, fix SQLite/notes, wire BYOK UI, ship PYQ Intelligence + Rescue Mode + Resource Packs + Mistake Intelligence) -> Phase 11 AI (Multimodal Vision + Text Viva) -> Phase 12 Design (Deep Harbour WCAG tokens, 6-surface nav, `Tern`/`Meridian` emblem, signed installers & website) -> V1.0 Closed Beta (`30–50` students).

### 9. Remaining Uncertainties Requiring Actual Student Research
1. Civil, Cybersecurity, and IoT discipline-specific needs (sparse in reviewed Reddit sample).
2. Hostel offline outage frequency and exact willingness-to-pay ceiling (`₹0` vs `₹99–₹199/mo`) in Indian Tier-2/3 colleges.
3. HEPI UK Generative AI survey primary data (blocked by Cloudflare 403 on `hepi.ac.uk`).

---

## Part II: Final Decision Report

1. **Strongest Product Direction:** Position Portolan as **the local-first, anti-offloading engineering degree navigator** bridging semester exam survival (PYQs + Rescue Mode + FSRS) with honest placement readiness (DSA Mistake Intelligence + Project Defense + Resume Provenance).
2. **Recommended V1 Scope & Explicit Non-Goals:**
   - *V1 Scope:* 6-surface desktop Electron app (`Compass`, `Courses`, `Practice`, `Projects`, `Career & Radar`, `Companion`), Mode 0 + wired BYOK + optional Ollama, PYQ Intelligence, Rescue Mode, Mistake Intelligence, University Resource Packs, Deep Harbour WCAG 2.2 AA design.
   - *Explicit Non-Goals (V1):* Real-time multi-user team collaboration, mobile/web sync app, live voice viva, C++/Java local compiler sandbox, punitive gamification.
3. **Highest-Value Improvements Ranked (Evidence / Impact / Effort / Risk):**
   - **#1** Wire BYOK UI + Cost-Aware Router (Critical / High / Low–Med / Low)
   - **#2** Fix SQLite Dual-Handle & `AdaStudyFolio` Persistence (Critical / High / Low / Low)
   - **#3** Prune ~32k Dead Gravitas/Mascot Lines + `12 -> 6` Nav Consolidation (High / High / Med / Low)
   - **#4** PYQ Intelligence + Rescue Mode (High / Critical / Med / Low)
   - **#5** University Resource Packs + Mistake Intelligence Upgrade (Med–High / High / Low–Med / Low)
4. **Features to Consolidate / Postpone / Remove:** Consolidate `MAP`/`LIBRARY`/`DISCOVERY`/`ADA_FOLIO`/`CompanionDialogueFlap`; postpone Mobile Companion, C++/Java Runner, CBT Sim, and Voice Viva to Post-V1; remove dead Gravitas kernel/continuity/mascot PNGs and multi-user Team Coordination.
5. **Recommended AI Architecture & Estimated Operating Costs:** Hybrid Local-First (Mode 0 offline default + wired BYOK Flash-Lite/mini with persistent consent & PII redaction + optional Ollama). Estimated student BYOK cost: **$0.04–$0.13/mo** (Light), **$0.20–$0.65/mo** (Moderate), **$0.80–$2.60/mo** (Heavy).
6. **Three Shortlisted Original Visual Identities:** (1) **Deep Harbour** *(Recommended)*, (2) **Editorial Ink & Chart**, (3) **Celestial Astrolabe**.
7. **Recommended Student Adoption & Validation Experiments:** Execute `USER_VALIDATION_PLAN.md` Stages 1–3 (`15–20` interviews, `100+` anonymous survey, `10–12` usability sessions, `30–50` student 3-week exam-cycle beta) after human approval.
8. **Realistic Roadmap Respecting Ongoing Phases:** Do not interrupt Phase 9/10; sequence Pre-V1 Stabilization -> Phase 11 AI -> Phase 12 Design -> V1.0 Beta.
9. **Decisions Requiring User Approval:**
   - Approve pruning ~32,000 lines of legacy Gravitas/kernel/5-mascot code?
   - Approve consolidating `InstrumentSpine` from 12 surfaces to 6 and landing on `Daily Compass`?
   - Approve **Deep Harbour** as primary app/website colour system and **`Tern`** vs **`Meridian`** character direction?
   - Approve budgeting ~$120–$300/yr for Windows code signing (Azure Artifact Signing or OV cert) before public V1?
   - Approve launching Stage 1 student interviews & anonymous survey (`STUDENT_INTERVIEW_GUIDE.md`)?
