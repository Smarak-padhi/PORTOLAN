# Portolan — Product Evolution 018: Nine-Minute Showcase Rehearsals

**Date:** 2026-11-27  
**Target Binary:** `dist/windows/portolan-desktop-win32-x64/Portolan.exe`  
**Note on Scope:** Automated Playwright UI navigation rehearsals were executed across all 6 destinations on the populated CS201 workspace; live human-spoken narration and interactive Q&A timing are not executed in a CLI session.

---

## 1. Automated UI Transition Timings (3 Runs)

| Run | Total Nav Cycle (ms) | COURSES (ms) | LIBRARY (ms) | MAP (ms) | DISCOVERY (ms) | SESSIONS (ms) | ADA_FOLIO (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Run 1 | `2,159` | `368` | `364` | `311` | `342` | `361` | `413` |
| Run 2 | `2,192` | `490` | `302` | `333` | `351` | `343` | `372` |
| Run 3 | `2,220` | `493` | `373` | `331` | `334` | `328` | `360` |

All 6 destination transitions completed consistently in ~`2.2 s` total (`< 0.5 s` per transition) with `0` page errors.

---

## 2. 9-Minute Live Showcase Pacing Plan

| Segment | Time | Destination | Action |
|---|---|---|---|
| 1. Setup & Framing | `0:00–1:00` | `COURSES` | Show local-first CS201 DSA workspace & profile selector |
| 2. Grounded Reading | `1:00–3:00` | `LIBRARY` | Open `dsa-lecture-notes.pdf`, jump to Dijkstra citation |
| 3. Knowledge Cartography | `3:00–5:00` | `MAP` + `DISCOVERY` | Inspect concept links and search across CS201 |
| 4. Socratic Tutoring | `5:00–7:00` | `SESSIONS` | Ask Dijkstra non-negative weights question with `HINT` steering |
| 5. Study Folio & Sovereignty | `7:00–9:00` | `ADA_FOLIO` + Settings | Show Study Folio, Personal Compass opt-in, and SHA-256 backup |
