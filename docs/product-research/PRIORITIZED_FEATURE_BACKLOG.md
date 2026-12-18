# Prioritized Feature Backlog (R3 & R1)

**Principle:** Simplify and fix broken existing foundations *before* adding new features. Every item traces to `PORTOLAN_FEATURE_GAP_ANALYSIS.md` and `INNOVATION_OPPORTUNITIES.md`.

---

## 1. `IMPROVE EXISTING FEATURE` (Immediate Stability & Debt Removal)
1. **Unify SQLite Connection & Fix Broken Persistence (`academicServices.ts`, `AdaStudyFolio`):**
   - Consolidate `IngestionStorage` and `LibraryStorage` onto a single `DatabaseSync` handle to eliminate schema-race failures.
   - Retire broken `gravitas:vault-list-ideas` / `save-idea` calls in `AdaStudyFolio` and unify notes into `CourseWorkspace` / `ideas_vault`.
2. **Prune ~32,000+ Lines of Dead Gravitas Legacy & Broken Mascots:**
   - Remove `MascotFamily.tsx`, `CompanionDialogueFlap.tsx` (17 broken PNGs, `"Hello Smarak!"` leaks), `companion.html/ts`, `index.html` legacy fixture DOM (`lines 2410-3456`), unwired `PyodideWorkerAdapter`, and `VectorSearchService` / `sqlite-vec` until actually wired.
3. **Mistake Intelligence & CS-Core Rapid Review (`DsaWorkspace`, `CareerWorkspace`):**
   - Add solo-vs-hint self-grading to `dsaStorage.ts` feeding FSRS re-test intervals; add OOPS/DBMS/OS/CN rapid-review FSRS deck.
4. **Personal Engineering Memory & Application Diagnosis Polish:**
   - Surface editable `PersonalMemory` cleanly; enrich JD-alignment `GAP_NOTE` with weak-DSA-topic cross-links; polish `resourceDiscovery.ts` preview UX.
5. **Default Landing Surface & Onboarding (`App.tsx`, `PortolanOnboardingModal.tsx`):**
   - Land on `COMPASS` (`Daily Compass`) instead of empty `COURSES`; allow re-opening onboarding tour from Help; remove hardcoded author course map (`academicDiscovery.ts:47-64`).

---

## 2. `BUILD BEFORE V1` (High-Leverage Student Differentiators)
1. **AI Provider Settings UI & Cost-Aware BYOK Router:**
   - Persist `byokConsentByProvider` in SQLite (currently lost in-memory `Map`), build clean settings UI for Mode 0 / BYOK (Gemini Flash-Lite, OpenAI mini, Groq) / optional Ollama, and wire `createByokAdapter` into `tutorEngine.ts`, `assignmentBreaker.ts`, and `contextService.ts`.
2. **Rescue Mode (Imminent Exam & Backlog Triage):**
   - Add `"Exam in N days"` mode to `Daily Compass`: pauses non-exam new FSRS cards, prioritizes high-yield course topics & overdue mistakes, and prevents `r/Anki`-style backlog collapse.
3. **PYQ Intelligence (Deterministic + Optional AI):**
   - Parse & tag uploaded PYQ PDFs by syllabus unit/topic frequency, linking past questions directly to course PDF pages and FSRS cards.
4. **University Resource Packs (`DsaCurriculumPack` Pattern):**
   - Curated JSON starter packs (syllabus outline + verified public feed URLs + CS-core decks) so `Courses` and `Radar` are immediately useful on Day 1.

---

## 3. `PHASE 11 AI` (Post-V1-Core AI Intelligence)
1. **Multimodal Academic Notebook:** Cloud Vision (BYOK) page-level parsing for handwritten notes, circuit diagrams, and scanned PYQs (`ocrService.ts` full-page render upgrade).
2. **AI-Powered Text Viva & Defense Drill:** Oral-style follow-up questioning grounded in the student's own lab report, PDFs, or Project Studio repo (text-first; voice optional later).

---

## 4. `PHASE 12 DESIGN` (Visual Craft & Simplification)
1. **Deep Harbour Design System & WCAG 2.2 AA Fix:**
   - Replace `TelemetrySlate`/`TelemetryVellum` failing `textMuted` (`4.06:1` / `4.19:1`) with Deep Harbour tokens (`#0D2233` / `#F9F6EE`, all text `>= 4.71:1`).
2. **Consolidate 12-Surface `InstrumentSpine` -> 6 Workspaces:**
   - `Compass`, `Courses`, `Practice`, `Projects`, `Career & Radar`, `Companion` (absorbing `MAP`, `LIBRARY`, `DISCOVERY`, `ADA_FOLIO`).
3. **Single Optional Nautical Companion (`Tern` or `Meridian`) & Engineering Portfolio Timeline:**
   - Replace 5-mascot cast with one optional, hideable line-art emblem + chronological Project/ADR Portfolio export.

---

## 5. `POST-V1`, `REJECT`, & `INSUFFICIENT EVIDENCE`
- **`POST-V1`:** Mobile/PWA FSRS & Daily Compass companion (requires sync infra), C++/Java local runner, Practical CBT Exam Simulator, Adaptive Semester Attendance Planner, Interactive Concept Playground expansion.
- **`REJECT` (for V1):** Multi-user Team Coordination / real-time collaboration (breaks local-first architecture, high cloud/auth/conflict cost; students already use GitHub/WhatsApp/Linear). Punitive streak mechanics & unsolicited notifications.
- **`INSUFFICIENT EVIDENCE`:** Dedicated Civil/IoT/Cybersecurity discipline packs and offline-hostel-only sync protocols (pending targeted student interviews).
