# Portolan — Product Evolution 019: Final Nine-Minute Presentation Script

**Mission:** `PORTOLAN-ROADMAP-019`  
**Showcase Date:** December 5, 2026  
**Core Message:** *Portolan helps students navigate what they know, understand what they are learning, and discover connections across their academic work.*

---

## Presenter Pre-Flight (2 Minutes Before Stage)

1. Run the showcase reset script so `PORTOLAN_DATA_ROOT` is at the clean `Showcase2026` (`CS201`) snapshot.
2. Check if Ollama is running (`ollama list`). If unavailable, keep the offline `SESSIONS` fallback ready (`MODEL_UNAVAILABLE` -> student-authored synthesis).
3. Launch `Portolan.exe` (`~3.2 s` cold start to `#instrument-spine`).

---

## Timed Presentation Sequence (9:00 Total)

| Time | Destination | Spoken Narrative & Live Actions |
| :---: | :--- | :--- |
| **0:00–0:45** | Framing | Students scatter PDFs, lecture notes, code, and syllabi across folders. Portolan brings them into one navigable workspace **without copying or locking up your original files**. |
| **0:45–2:00** | `COURSES` | Open `CS201 — Data Structures & Algorithms`. Show how coursework acts as the organizing anchor for documents, sessions, and notes. |
| **2:00–3:15** | `LIBRARY` & PDF | Open `dsa-lecture-notes.pdf`, search `"Dijkstra"`, jump to Page 2 ("non-negative edge weights"). Highlight source-backed page provenance vs `LIBRARY` local folder indexing. |
| **3:15–4:30** | `MAP` & `DISCOVERY` | Open `MAP` to show CS201 concept relationships; switch to `DISCOVERY` and explain the 3 provenance tiers: **source-backed**, **system-derived suggestions** (requiring human judgment), and **user-authored**. |
| **4:30–5:45** | `SESSIONS` | Open the `CS201` Socratic session, select `HINT` steering, and ask why Dijkstra requires non-negative weights. *(If Ollama is running, show the grounded hint; if offline, show the honest `MODEL_UNAVAILABLE` boundary without improvising.)* |
| **5:45–6:30** | `ADA_FOLIO` | Save/view `"Dijkstra Greedy Invariant Synthesis"` in the Study Folio. Emphasize why **student-authored synthesis**—not AI output—is the durable learning record. |
| **6:30–7:30** | Personalization | Switch between `Showcase2026` and `default` profiles (`0` cross-profile leakage). Show `Personal Compass` (`personalizationEnabled: false` by default, opt-in, no cloud account required). |
| **7:30–9:00** | Closing | Summarize: Portolan is a local-first academic cartography environment designed to help students understand relationships across what they study, rather than merely storing files or generating answers. |
