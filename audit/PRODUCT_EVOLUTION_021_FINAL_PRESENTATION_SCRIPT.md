# Portolan — Product Evolution 021: Final Nine-Minute Presentation Script

**Mission:** `PORTOLAN-ROADMAP-021`  
**Showcase Date:** December 5, 2026  
**Target Duration:** 9:00 (Hard Cap: 10:00)  
**Primary Mode:** Mode A (AI-Enabled, pre-warmed `llama3.2:1b`)  
**Instant Fallback Mode:** Mode B (Offline — full six-destination workflow without AI)

> [!IMPORTANT]
> **Presentation Honesty Rules:**
> - Do **not** mention internal implementation details (no SQLite, IPC, Electron, KernelHost, or database schemas).
> - Do **not** claim all AI responses are always correct or that the AI provides automatic page citations.
> - Cloud sync, end-to-end encryption, and Workspace Intelligence are **future directions only** — not shipped features.

---

## Pre-Stage Check (Complete at least 5 minutes before speaking)

1. Confirm `Portolan.exe` is open to the `Showcase2026` profile (`CS201 — Data Structures & Algorithms`).
2. If presenting in **Mode A (AI-Enabled)**: confirm Ollama was pre-warmed and one test Socratic query succeeded in `< 15 s`.
3. If Ollama is unavailable or slow, switch immediately to **Mode B (Offline)** — no apology needed; frame local-first offline resilience as a feature.

---

## Timed Presentation Sequence (0:00 – 9:00)

### 0:00–0:50 | The Student Problem
- **Screen:** Start on Portolan's main window (`COURSES` overview or clean desktop framing).
- **Spoken Narrative:**  
  *"Every semester, students scatter lecture PDFs, syllabi, code files, and personal notes across dozens of folders and tabs. When exam week arrives, you don't just lose files—you lose the connections between concepts. Most AI study tools want you to upload all your coursework to someone else's cloud and just hand you an answer. Portolan takes a different approach."*
- **Expected Outcome:** Audience understands the problem (fragmented study materials + shallow answer-generation) in under a minute.
- **Fallback:** If the projector lags, deliver this opening verbally while the window settles.

---

### 0:50–1:40 | Introducing Portolan
- **Navigation:** Point out the left navigation spine (6 destinations: Courses, Library, Knowledge Map, Discovery, Socratic Sessions, Study Folio) and the active student profile (`Showcase2026`).
- **Spoken Narrative:**  
  *"Portolan is a local-first academic workspace built for students. Think of it like a cartographer's desk for your degree: your courses, readings, concept map, and study notes live together on your own computer, organized around what you are actually studying."*
- **Expected Outcome:** Clear mental model of Portolan as a personal academic navigation workspace.
- **Fallback:** Keep the overview brief; do not open settings panels yet.

---

### 1:40–2:50 | Courses + Personal Library
- **Navigation:** Click **Courses** → open **`CS201 — Data Structures & Algorithms`**. Then click **Library**.
- **Exact Actions:**
  1. Show `CS201` as the course anchor holding syllabi, lecture notes, and sessions.
  2. Switch to **Library** and show the indexed local folder containing `dsa-lecture-notes.pdf`, `dsa-syllabus.md`, and `dijkstra.ts`.
- **Spoken Narrative:**  
  *"Everything starts with a course—here, CS201 Data Structures and Algorithms. In the Library, I can point Portolan at my existing study folders. It indexes my PDFs, Markdown notes, and code right where they live, without locking my files into a proprietary cloud."*
- **Expected Outcome:** Audience sees real academic files indexed cleanly under `CS201`.
- **Fallback:** If Library folder view is slow to refresh, show the pre-indexed file list directly inside `CS201`.

---

### 2:50–4:10 | PDF Reader + Evidence Navigation
- **Navigation:** Open `dsa-lecture-notes.pdf` from **Library** or **Courses**.
- **Exact Actions:**
  1. Search for `"Dijkstra"` inside the document/course search.
  2. Jump directly to **Page 2** showing the non-negative edge weight condition.
- **Spoken Narrative:**  
  *"When I'm reviewing shortest-path algorithms, I don't have to scroll through dozens of slides. I search for 'Dijkstra' and jump straight to the exact page in my lecture notes—Page 2, where the non-negative edge weight requirement is defined. Every claim stays anchored to the original page."*
- **Expected Outcome:** Embedded PDF reader opens to Page 2 cleanly and legibly.
- **Fallback:** If search highlight is slow, manually advance to Page 2 in the PDF reader and continue.

---

### 4:10–5:20 | Knowledge Map + Discovery
- **Navigation:** Click **Knowledge Map**, then click **Discovery**.
- **Exact Actions:**
  1. In **Knowledge Map**, show the connected CS201 concepts (e.g., Graph Traversal, Dijkstra's Algorithm, Minimum Spanning Trees).
  2. Switch to **Discovery** and point out the suggested connections and their provenance labels.
- **Spoken Narrative:**  
  *"As you add materials, Portolan builds a Knowledge Map of the concepts across your course. In Discovery, Portolan surfaces potential connections between your notes and readings—and it separates what is directly backed by your sources from system-suggested links that still require your own judgment as a student."*
- **Expected Outcome:** Audience sees visual concept relationships and understands human-in-the-loop provenance.
- **Fallback:** If a graph node looks sparse, stay on the Discovery list view and explain the three provenance tiers (source-backed, system-suggested, student-authored).

---

### 5:20–6:50 | Socratic Learning Session
- **Navigation:** Click **Socratic Sessions** → open the `CS201` session.
- **Exact Actions:**
  - **Mode A (AI-Enabled):** Select the **`HINT`** steering control and ask: *"Why does Dijkstra's algorithm require non-negative edge weights?"* Review the response aloud with the audience, noting where it helps and reminding them to verify against Page 2.
  - **Mode B (Offline):** Show the session cleanly reporting that the local assistant is unavailable (`MODEL_UNAVAILABLE`) while keeping all course context accessible.
- **Spoken Narrative (Mode A):**  
  *"When I get stuck, Portolan doesn't just dump a final answer. Using a small local model running right on this laptop—no internet required—I can ask for a Socratic hint, a simpler explanation, or a deeper challenge. Because it's a compact on-device model, I still treat it as a study partner and verify its hints against my lecture notes."*
- **Spoken Narrative (Mode B):**  
  *"And if I'm offline or don't have a local model running, Portolan tells me honestly that the AI assistant is unavailable—it never fakes an answer or blocks me from my notes."*
- **Expected Outcome:** Audience sees either a fast (`< 15 s`), guided Socratic response or an honest, non-blocking offline boundary.
- **Fallback:** If the AI takes longer than `15 s` or errors, immediately pivot to Mode B narration and move to Study Folio without waiting.

---

### 6:50–7:50 | Study Folio (Student Synthesis)
- **Navigation:** Click **Study Folio**.
- **Exact Actions:**
  1. View or save the student-authored note: **`Dijkstra Greedy Invariant Synthesis`**.
  2. Point out that this note persists across sessions inside the student's profile.
- **Spoken Narrative:**  
  *"The most important artifact in Portolan isn't what the AI says—it's what the student writes. In the Study Folio, I record my own synthesis of Dijkstra's greedy invariant in my own words. That becomes my durable, searchable study record."*
- **Expected Outcome:** Audience sees the saved synthesis note and understands the student-owned learning philosophy.
- **Fallback:** If typing live feels rushed, open the pre-saved `"Dijkstra Greedy Invariant Synthesis"` note directly.

---

### 7:50–8:35 | Privacy, Profiles & Local Control
- **Navigation:** Open the **Profile Switcher** and **Personal Compass** settings.
- **Exact Actions:**
  1. Show `Showcase2026` alongside the empty `default` profile (switch briefly and switch back, or show profile isolation).
  2. Show **Personal Compass** (opt-in personalization, disabled by default) and the local Backup/Restore option.
- **Spoken Narrative:**  
  *"Every student keeps full control of their data. Profiles are completely isolated—my CS201 workspace never leaks into another profile. Personalization through Personal Compass is strictly opt-in, everything stays local on your machine with one-click verified backups, and future optional cloud sync is designed around student control."*
- **Expected Outcome:** Audience sees concrete local privacy controls (profile isolation + opt-in personalization + local backups).
- **Fallback:** Keep the profile switch to a single round-trip (`Showcase2026` → `default` → `Showcase2026`).

---

### 8:35–9:00 | Closing
- **Navigation:** Return to **Courses** or **Knowledge Map**.
- **Spoken Narrative:**  
  *"Portolan is a local-first academic cartography workspace—built so students can map what they know, question what they're learning, and keep ownership of their education. Thank you, and I'd be glad to take your questions."*
- **Expected Outcome:** Clean finish at ~9:00 with time for Q&A.
