# Phase F & K — Product Experience & Reimagined Ecosystem

> **Design Goal:** Replace 50+ fragmented browser tabs with one calm, modular, local-first Engineering OS—without overwhelming beginners or slowing down experts.

---

## 1. Modular Product Architecture (7 Cohesive Pillars)
1. **Portolan Companion (Persistent Mentor & Daily Briefing):**
   - Stores local learner profile (interests, mastered skills, mistake patterns, career targets, available hours).
   - Surfaces a calm **Daily Briefing** (max 3 high-leverage actions: due FSRS leeches, 1 next milestone, 1 matching deadline from Radar).
   - Tracks **Assistance Level (0–3)** and **Confidence-vs-Reality** calibration.
2. **Portolan Learn (Academic Cockpit):**
   - Course & PDF organization, scanned-PDF OCR, hybrid FTS5+vector search, Markdown+KaTeX Folio, and **Socratic Tutor** (CodeAid 3-mode + Productive Failure "First Attempt" + *Teach Portolan* protégé mode + Exam/Unassisted Mode).
3. **Portolan DSA (Adaptive Algorithm & Coding Lab):**
   - Skill-adaptive (not rigid academic-year silos).
   - **Pyodide (WASM)** sandboxed execution + `web-tree-sitter` AST analysis + empirical $T(2N)/T(N)$ complexity plotting.
   - **PRIMM** (Predict → Run → Investigate → Modify → Make) + on-demand **Adaptive Parsons** blocks for stalled novices.
   - **Optimization Coaching:** Acknowledges correct brute-force solutions, shows empirical scaling curve, and guides toward optimal data structures without giving away code.
   - **FSRS Mistake Intelligence:** Schedules spaced revision on missed patterns & mutates cards into debugging/counterexample variants.
4. **Portolan Build (Project Discovery & Architecture Mentor):**
   - Recommends feasible beginner/intermediate/ambitious projects across CS, AI/ML, Systems, IoT, Cloud, Security—linked to hackathon themes and real datasets.
   - **10-Step Architecture Mentorship:** Never prescribes a stack blindly; guides requirement discovery, trade-off comparison, assumption challenging, ADR logging, and `.tours/` walkthroughs.
   - **AI-Code Accountability:** Probes student understanding of any large code block before marking milestones "Defended".
5. **Portolan Radar (Opportunity Intelligence):**
   - Evolves sibling `HACKATHON RADAR` into a local-first TypeScript/SQLite collector using SSRF-safe public parsers, Codeforces API, Hack Club, and `ats-job-board-apis` (11 ATS providers).
   - Deduplicates, filters by eligibility/location (including Indian internships/hackathons), and **triggers skill-prep sprints** in Learn/Build.
6. **Portolan Career (Truthful Profile, Resume Vault & Tracker):**
   - Built on `reactive-resume` schema/PDF export + `Resume-Matcher` PII redaction.
   - **Provenance Ledger:** Every resume bullet links to verified local evidence (defended repo, FSRS mastery, DSA solves)—zero fabricated claims.
7. **Portolan Prep (Targeted Interview & Project Defense):**
   - Core CS, DSA timed assessments, System Design ADR drills, and **Project Defense** (`interview-my-project` + `RepoCoach` style questioning grounded in the student's actual git repo).

---

## 2. Interaction Model (Avoiding Overwhelm)
- **Progressive Disclosure by Active Mode:** Show only 4–5 primary navigation pillars (`Briefing`, `Learn`, `DSA & Build`, `Radar & Career`, `Map`) with optional modules toggleable in Settings (Lightweight Mode hides Radar/Career for 1st-year focus).
- **Keyboard-First Command Palette (`Ctrl+K`):** Unified search across PDFs, notes, DSA problems, repos, flashcards, and Radar opportunities.
- **Contextual Companion Drawer (Not a Generic Chatbox):** Embedded directly inside problem/milestone/repo workflows so students don't bypass Socratic scaffolding.

---

## 3. Six Representative User Journeys
1. **1st-Year Student (Programming Fundamentals):** Lightweight Mode enabled → PRIMM Python labs in Pyodide → Adaptive Parsons when stuck → non-punitive FSRS recall.
2. **2nd-Year Student (DSA):** Imports/solves pattern problems → empirical complexity coach catches $O(N^2)$ → FSRS schedules 7d/30d re-solves & mistake drills.
3. **3rd-Year Student (Building Projects):** Radar surfaces a hackathon → Build scopes a feasible architecture via ADR trade-offs → `.tours/` + Defense mode verifies ownership.
4. **Final-Year Student (Placements):** Prep runs timed core CS + Project Defense mocks → Career tailors a provenance-backed resume via `ats-job-board-apis` matches.
5. **Hackathon Entrant:** Radar alerts 18 days before deadline → generates 2-week gap-closing sprint + dataset/repo starter discovery.
6. **Experienced Developer (New Stack):** Skips PRIMM novice steps → uses `RepoCoach`/ADR simulator + *Teach Portolan* + transfer drills to master an unfamiliar domain fast.
