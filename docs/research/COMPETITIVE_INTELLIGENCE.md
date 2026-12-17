# Phase C / G — Competitive Intelligence

---

## 1. Student Ecosystem & Companion Competitors
- **GitHub Student Ecosystems (`student_catalyst`, `PrepTrack`, `student-academic-placement-hub`):** Combine React/MERN dashboards with basic job lists or RAG chat, but lack local-first privacy, FSRS retention, pedagogical guardrails, and code-level verification.
- **Commercial AI Study Companions (`Khanmigo`, `NotebookLM` / `Open Notebook`, `Khoj`, `AnythingLLM`):**
  - *NotebookLM / Open Notebook:* Excellent multi-source synthesis and audio overviews, but no DSA execution, no FSRS, no career/opportunity pipeline, and no engineering project mentorship.
  - *Khanmigo:* Strong Socratic intent, but NBER/Stanford RCTs (Oreopoulos & Low) show median students bypass Socratic coaching when it sits in an optional chat sidebar.

## 2. DSA & Coding Platform Landscape (Legal & Technical Boundaries)
| Platform | Core Strength | Official / Legal Integration Method | Key Gap Portolan Exploits |
|---|---|---|---|
| **LeetCode / NeetCode** | Curated problem sets, blind/150 roadmaps | **No official public API**; ToS prohibits scraping/bots. Support via user-imported links/metadata or original Portolan problems. | Gives away solutions/editorials; zero FSRS spaced revision; weak mistake-pattern tracking; no project-context DSA. |
| **Codeforces / AtCoder** | Competitive contests, ratings | **Codeforces:** Official REST API (1 req/2s). **AtCoder:** Semi-official JSON endpoints (no live-contest bots). | Zero Socratic coaching or beginner scaffolding. |
| **takeUforward (Striver) / CSES** | Structured DSA sheets | Proprietary / no REST API (link-out only). | Passive checklist tracking without adaptive mastery verification. |
| **VisuAlgo / Python Tutor** | Visual algorithm & memory tracing | Python Tutor supports opt-in `<iframe>`/URL-hash embed; VisuAlgo is web-only. | Disconnected from student's own code editor, FSRS, and course notes. |

## 3. Project-Based Learning & Mentorship
- **CodeCrafters / Hyperskill / roadmap.sh / The Odin Project:**
  - *CodeCrafters:* Excellent stage-by-stage test harnesses (some `course-definition.yml` MIT), but Fair Source commercial platform focused on fixed recipes rather than student-chosen architectures.
  - *roadmap.sh:* Great CC BY 4.0 visual roadmaps, but static checklists without verification or project defense.
  - *Gap:* None connect **academic courses + hackathon themes + student-chosen architecture + live repository defense** into one verifiable engineering portfolio.

## 4. Opportunity & Resume Tools
- **SimplifyJobs / JobNavigator / Reactive Resume / Resume-Matcher:**
  - Fragmented across 4+ browser tabs (a Notion/Excel tracker, Simplify repo, Reactive Resume, ChatGPT for tailoring).
  - **Portolan's Strategic Advantage:** Connecting **verified local evidence** (mastered FSRS concepts, solved DSA patterns, defended project ADRs) directly to **truthful resume bullets** and **eligible ATS/hackathon opportunities**—zero hallucinated skills, zero tab sprawl.
