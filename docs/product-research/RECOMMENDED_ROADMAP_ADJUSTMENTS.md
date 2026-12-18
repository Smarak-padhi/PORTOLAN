# AI Architecture, Student Psychology, Differentiation & Roadmap (R4 & R6)

---

## 1. AI Architecture & Cost Analysis (R4)

### Architecture Comparison
| Architecture | Offline & Privacy | 8 GB Laptop Viability | Cost to Portolan | Verdict |
|---|---|---|---|---|
| **Cloud-First SaaS** | Poor (breaks offline; cloud stores student notes) | Excellent (zero local RAM/VRAM) | High ($0.05–$0.50+/user/mo server/API) | Violates Portolan's local-first privacy & offline hostel needs. |
| **Local-Only (Ollama)** | **100% Offline & Private** | **Poor** (`gemma4:e2b` needs ~7.2 GB download & 8 GB VRAM; CPU spill chokes 8 GB laptops) | $0 | Great optional power-user mode, **unviable as sole AI path**. |
| **Hybrid Local-First (Recommended)** | **Mode 0 100% Offline** + explicit-consent BYOK + optional Ollama | **Excellent** | **$0** for Mode 0 / BYOK; optional managed tier later | **Best fit:** Deterministic Mode 0 default, **wired** BYOK (with PII redaction + persistent consent), optional local Ollama. |

### Estimated Monthly Inference Costs (BYOK / Managed Flash-Lite Routing)
Using verified 2025/2026 API rates (`Gemini Flash-Lite` ~$0.10–$0.25/1M input, ~$0.40–$1.50/1M output; `OpenAI mini` ~$0.15–$0.75/1M input, ~$0.60–$4.50/1M output; `Groq OSS` ~$0.15–$0.79/1M):
- **Light Student** (200K input / 50K output tokens/mo — ~20 Q&A + 2 syllabus parses): **~$0.04 – $0.13 / month** (~₹3 – ₹11 / mo).
- **Moderate Student** (1M input / 250K output tokens/mo — daily study + DSA mentor + PYQ tagging): **~$0.20 – $0.65 / month** (~₹17 – ₹55 / mo).
- **Heavy Student** (4M input / 1M output tokens/mo — heavy multimodal PDF/handwriting + mock viva): **~$0.80 – $2.60 / month** (~₹68 – ₹220 / mo).
*(Note: Multimodal vision pages add ~258–1,000+ input tokens/page depending on resolution, fitting comfortably inside the Moderate/Heavy flash-tier estimates above.)*

### Retrieval, Grounding & Graceful Degradation
- **Hallucination Prevention:** Strict page-level FTS5 retrieval (`UnifiedSearchService`) -> exact citation anchors (`documentId`, `pageNumber`) -> deterministic Mode 0 fallback whenever offline or unconfigured.
- **Voice & Agentic Workflows:** Defer live voice viva to Post-V1 (text-based `ProjectDefense` & `Viva` first to avoid audio/STT latency & cost); keep agentic actions strictly preview-first and user-approved (`resourceDiscovery.ts` pattern).

---

## 2. Student Psychology & Ethical Engagement (R4)

| Lifecycle Stage / Risk | Evidence & Mechanism | Ethical Portolan Intervention (No Dark Patterns) |
|---|---|---|
| **Cognitive Load & Decision Fatigue** | 12-surface UI + Notion/Obsidian setup paralysis (`r/ObsidianMD` #18, `r/Notion` #20) | Land on `Daily Compass` with 3 time-budgeted tasks; collapse 12 surfaces -> 6. |
| **Overdue Backlog & Missed-Session Shame** | 3,000-card Anki collapse (`r/Anki` #19); Duolingo-style streak guilt | **No punitive streaks.** Offer one-click *"Gentle Catch-Up"* (`New = 0`, descending retrievability) and calm *"15-min restart"* copy. |
| **AI Dependency & Cognitive Offloading** | Gerlich (2025): $b = -0.25$ critical thinking drop; `r/developersIndia` #8, `r/ExperiencedDevs` #17 | Default `ASSISTANCE_LADDER` (hints before answers), `Independent Mode (No AI)` toggle, and `Explain Your Code` defense checks. |
| **Imposter Syndrome & OA Rejection Burnout** | `r/developersIndia` #6 (8 rejections); Deloitte 2026 Tier-3 gap | Track verifiable skill/project milestones in `Engineering Passport` rather than vanity XP/leaderboards. |

---

## 3. Seven Core Differentiation Questions (R4)
1. **Why not Notion + ChatGPT?** Notion is cloud-first, encourages setup procrastination, and has no FSRS, local code runner, or grounded PDF citation engine.
2. **Why not Obsidian + Anki + LeetCode?** Requires gluing 3–4 separate tools together; Portolan connects PDFs -> FSRS -> DSA mistakes -> Projects -> Resume provenance in one local SQLite database.
3. **Why not NotebookLM?** NotebookLM is cloud-only, has no spaced repetition, no code/DSA lab, and no career/project lifecycle.
4. **Why not Cursor?** Cursor optimizes for shipping code fast (inducing cognitive offloading in learners); Portolan optimizes for **independent understanding** (`ASSISTANCE_LADDER`, PRIMM/Parsons, Defense).
5. **What is Portolan's single strongest wedge?** **Exam-to-Placement Continuity:** Turning messy local PDFs/PYQs and DSA mistakes into structured active recall and verifiable portfolio proof—offline-first.
6. **Who is Portolan *not* for?** Students wanting real-time multiplayer team docs (use Notion/Linear/GitHub) or zero-effort AI homework answer generators.
7. **What product structure is best?** **Single modular desktop workspace** for V1 (Electron + `node:sqlite`), with clean export boundaries for a **Post-V1 mobile/web flashcard & compass companion**.

---

## 4. Ten Concrete Cross-Workspace Student Journeys (R4)
1. **PYQ-to-FSRS Exam Rescue:** Student imports 5-year OS PYQs -> PYQ Intelligence tags high-frequency *Deadlock* questions -> opens exact textbook PDF page -> generates 6 FSRS cards -> `Daily Compass` schedules 20m review.
2. **DSA Hint-to-Mistake Recovery:** Student solves *Sliding Window* with Level-3 hint -> grades honest mastery -> `Mistake Intelligence` schedules 3-day re-test -> appears in `Daily Compass`.
3. **Project-to-Defense-to-Resume:** Student builds a Project Studio dossier -> logs 3 ADRs -> `repoIntelligence` scans local repo -> completes `Project Defense` drill -> verified bullet exports to `Resume Vault`.
4. **Rejected-OA Diagnosis:** Student pastes failed company JD into `Career` -> `GAP_NOTE` flags missing *SQL Joins & Graph BFS* -> routes directly to `Career SQL Lab` + `DSA Graph` topic.
5. **Missed-Week Gentle Recovery:** Student returns after 7-day absence -> `Daily Compass` detects backlog -> offers *"Pause new cards & do 15-min high-yield triage"* instead of guilt.
6. **Course-to-Knowledge-Map Synthesis:** Student studies *Caching* in `Courses` and *Redis Dossier* in `Projects` -> `Companion` Knowledge Map surfaces the shared concept bridge.
7. **Syllabus-to-Radar-to-Calendar:** Student imports Semester 5 syllabus -> `AssignmentBreakdown` extracts lab deadlines -> `Radar` merges hackathon dates -> exports unified `.ics`.
8. **Zero-AI Hostel Offline Study:** Wi-Fi drops in hostel -> student toggles `Independent Mode (No AI)` -> reads cached PDFs, runs local Python DSA tests, and reviews FSRS cards seamlessly.
9. **Core-Branch Formula-to-Viva Prep:** ECE student writes KaTeX derivation notes beside circuit PDF -> runs text `Viva` drill before lab evaluation.
10. **First-Year Safe Onboarding:** New student runs 3-step setup -> loads University Resource Pack -> completes 1st `PRIMM` Python exercise without touching terminal config.

---

## 5. Realistic Roadmap Respecting Ongoing Phases (R6)

- **Ongoing Phase 9 / Phase 10 (Do Not Interrupt):** Complete active reliability/a11y/test stabilization.
- **Pre-V1 Stabilization & Simplification (Next):**
  1. Unify `academicServices.ts` SQLite handle + fix `AdaStudyFolio` persistence (or fold into `Courses`).
  2. Prune ~32k lines of dead Gravitas kernel/mascot/HTML payloads.
  3. Wire persistent BYOK consent + AI Settings UI (Gemini/OpenAI/Groq flash) + default landing on `Daily Compass`.
  4. Ship **PYQ Intelligence**, **Rescue Mode**, **Mistake Intelligence** hint-grading, and **University Resource Packs**.
- **Phase 11 (AI Intelligence):** Multimodal PDF/handwriting Vision (BYOK) + text-based AI Viva drill.
- **Phase 12 (Visual Craft & Simplification):** Deep Harbour WCAG 2.2 AA token migration, 12 -> 6 surface consolidation, single optional `Tern`/`Meridian` emblem, Engineering Portfolio Timeline, official website + signed Windows/macOS installers.
- **V1.0 Public Beta:** Execute `USER_VALIDATION_PLAN.md` Stage 2 & 3 with `30–50` students before Post-V1 mobile companion or C++/Java runner.
