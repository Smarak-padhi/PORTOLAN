# PORTOLAN — EXPERIENCE AUDIT 022
**Mission:** `PORTOLAN-EXPERIENCE-022`  
**Date:** 2026-11-27  
**Audited Binary:** `dist/windows/portolan-desktop-win32-x64/Portolan.exe` (`1440×900`, Slate & Vellum themes)  
**Data Root:** `%TEMP%\portolan-021-data` (`ShowcaseAI`, `CS201 — Data Structures & Algorithms`)

---

## 1. Six-Destination & Cross-Cutting Audit

| Screen / Surface | Primary User Action | Observed Strengths | Observed UX Defects (Screenshot-Verified) |
| :--- | :--- | :--- | :--- |
| **Global Shell (`InstrumentSpine` + Top Bar)** | Switch destinations, resume work, open search, switch profile | Clean 6-destination taxonomy; non-occluding layout | **P0:** Top bar stays dark in Vellum light theme and `Search (Ctrl+P)` renders black text on dark background (unreadable). **P1:** `Resume Learning:` on left is blank before colon while action pill is pushed far right. **P1:** Shortcut mismatch (`Ctrl+P` in top bar vs `Ctrl+K` in Map). **P1:** Floating `ShowcaseAI` pill in bottom-right overlaps `Ask` row in `SESSIONS`. **P1:** `InstrumentSpine` is icon-only (`44px`) with no expand-with-labels mode or `Alt+1..6` shortcuts. |
| **1. `COURSES` (`CourseHub.tsx`)** | Open active course (`CS201`) or add discovered subject | Real local coursework discovery; clean course card for `CS201` | **P1:** 8 identical solid-brass `+ Add Subject Workspace` buttons overpower the user's active course (`CS201`) below. **P2:** Grammar/pluralization bugs (`1 PDFs · 2 files`, lowercase `a First Course in Artificial Intelligence`). |
| **2. `SESSIONS` (`LearningSessionWorkspace.tsx`)** | Ask Socratic questions, steer explanation, save personal note | Clear 3-column layout (modes/sessions, chat, sources/notes) | **P1:** AI responses render raw Markdown (`**Why a sorted array...**`, `* (A, B...)`). **P1:** Right sidebar has `+ + Write Personal Note` double-plus typo and displays raw `note_sess_6c1ea0689134` ID instead of readable title. |
| **3. `LIBRARY` (`LibraryView.tsx`)** | Index local folders, filter by type, search documents | Clear type filters (`All`, `PDFs`, `Notes`, `Code`, `Notebooks`) and clean empty state | **P2:** All-caps heading `PERSONAL LIBRARY` inconsistent with `Course Hub` / `Knowledge Discovery`. **P2:** Internal jargon (`Filesystem sovereignty`, `FTS5 Local Index`) in student-facing UI. |
| **4. `DISCOVERY` (`DiscoveryInboxView.tsx`)** | Review suggested connections & cross-course concepts | Clear 4-tab structure and honest empty state | **P2:** `🌱` emoji in empty state and minor visual hierarchy gap between primary action and tab strip. |
| **5. `MAP` (`PortolanCartographicWorkspace.tsx`)** | Explore course/concept topology and jump to sources | Clear left inspector with `Open Course Workspace` CTA and tags | **P1:** Canvas nodes (`Data Science...`, `Modern Comput...`) are clipped at the bottom edge of the viewport behind/beside the inspector. **P2:** Raw enum tokens (`COURSE_DOC`, `BELONGS_TO`) shown directly to students. |
| **6. `ADA_FOLIO` (`AdaStudyFolio.tsx`)** | Read, edit, and organize student-authored synthesis notes | Distraction-free Newsreader serif typography and Read/Edit/Split modes | **P1:** Exposes `Saved to WAL` / `Save WAL` database terminology to students. **P2:** Raw ISO timestamp (`07:44:06.187Z`) shown on manuscript cards. |
| **Personal Compass & Profile Switcher** | Switch isolated local profiles, set opt-in academic preferences | Clear privacy notice (`Local-First SQLite • No Cloud Account Required`) | **P1:** `+ Create & Switch` uses cyan `#56B6C2` while `Save Compass` uses brass; `ShowcaseAI (Active)` has low contrast in Vellum; bottom `<select>` controls lack visible labels/`aria-label`. |

---

## 2. Prioritized UX Defect Register

| ID | Severity | Screen | Evidence | Proposed Remedy |
| :--- | :---: | :--- | :--- | :--- |
| **UX-01** | **P0** | Global Shell (Vellum) | `08_vellum_courses.png`: `Search (Ctrl+P)` button has dark text on `#14181B` background in Vellum mode; `+ Add Subject Workspace` uses dark text on `#9E542C`. | Bind top-bar and button foregrounds to semantic `FolioThemeTokens` (`textOnAccent`, `bgSurface`, `textPrimary`). |
| **UX-02** | **P1** | Global Shell | `02_sessions.png`: Fixed bottom-right `ShowcaseAI` pill overlaps the `Ask` row; `Resume Learning:` has empty left label; `Ctrl+P` vs `Ctrl+K` conflict. | Dock Profile trigger into the top bar/spine; show `Continue: <title>` cleanly; standardize shortcut to `Ctrl+K` (keep `Ctrl+P` as alias). |
| **UX-03** | **P1** | `InstrumentSpine` | `01_courses.png`: `44px` icon-only rail lacks labels, `aria-current="page"`, and expand/collapse option. | Add collapsible rail toggle (`44px` ↔ `196px` with labels), `aria-current="page"`, and `Alt+1..6` shortcuts. |
| **UX-04** | **P1** | `COURSES` | `01_courses.png`: 8 loud primary CTA buttons above `CS201` invert visual hierarchy. | Make Discovered Coursework collapsible with secondary outline `+ Add` buttons so active courses lead. |
| **UX-05** | **P1** | `SESSIONS` | `02_sessions.png`: Raw `**...**` Markdown, `+ + Write Personal Note` typo, raw `note_sess_...` ID. | Add lightweight safe Markdown formatter, fix `+ Write Personal Note`, display note title/preview. |
| **UX-06** | **P1** | `ADA_FOLIO` | `06_ada_folio.png`: `Saved to WAL`, `Save WAL`, raw ISO `07:44:06.187Z`. | Replace with `Saved locally`, `Save Note`, and formatted local date/time. |
| **UX-07** | **P1** | `MAP` | `05_map.png`: Nodes clipped at bottom; raw `COURSE_DOC` / `BELONGS_TO` enums. | Center/fit visible graph bounds away from inspector; map enum tokens to readable labels. |
| **UX-08** | **P1** | `PersonalCompassModal` | `09_profile_compass.png`: Cyan vs brass button clash, low-contrast active pill in Vellum, unlabeled `<select>`s. | Unify button tokens, fix Vellum active pill contrast, add `aria-label` to selects. |
| **UX-09** | **P2** | `COURSES` / `LIBRARY` | `1 PDFs`, `a First Course...`, `PERSONAL LIBRARY`, `Filesystem sovereignty`, `FTS5 Local Index`. | Fix pluralization/capitalization, standardize Title Case headings, replace jargon with plain student language. |
