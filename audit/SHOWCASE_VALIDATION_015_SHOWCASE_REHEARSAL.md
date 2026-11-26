# PORTOLAN — SHOWCASE VALIDATION 015
## 8–10 Minute Live Showcase Rehearsal Plan & Failure Recovery

**Target Date:** 5 December 2026  
**Artifact:** `Portolan.exe` (`0.0.1`, `win32-x64`) with isolated `PORTOLAN_DATA_ROOT`  
**Audience:** College faculty and students

---

## 1. Timed 9-Minute Runbook

| Time | Segment | Live Action | Talking Point & Risk Mitigation |
|---|---|---|---|
| **0:00 – 1:30** | **1. Course Workspace (`COURSES`)** | Open `CS202: Database Management Systems`. Show ingested lecture PDFs, FTS5 keyword search, and assignment milestone breakdown. | Demonstrates calm, structured coursework organization with zero cloud lock-in. *Latency:* Instant (`< 100ms`). |
| **1:30 – 3:00** | **2. Course-to-Map (`MAP`)** | Click `View on Map` -> `PortolanCartographicWorkspace` focuses `CS202` and its `BELONGS_TO` documents (`04-course-to-map.png`). Pan/zoom slightly; click a Document node to open `PortolanEmbeddedPdfReader`. | Shows spatial cartography turning folders into a connected knowledge graph. |
| **3:00 – 4:30** | **3. Discovery (`DISCOVERY`)** | Switch to `DISCOVERY`, show an explainable cross-course suggestion (`CS202` ↔ `CS201`), expand `Evidence`, click `Open Page X` -> `PortolanEmbeddedPdfReader` jumps to exact page, press `Esc` to return. | Proves every suggested link is inspectable and student-approved. |
| **4:30 – 7:00** | **4. Grounded Socratic Session (`SESSIONS`)** | Switch to `SESSIONS`, open pre-seeded or live session in `CS202`. Show `SOURCE_GROUNDED` badge, click `[Document, p. 3]` / `Open in PDF Reader` (`02-sessions-pdf-page3.png`), press `Esc` to return, and capture a 1-line inline **Student Synthesis** note. | Demonstrates Socratic pedagogy (hints, not homework answers) + instant citation verification. **Provider Dependency:** If Ollama is slow/offline, walk through the pre-seeded session and show the deterministic citation jump. |
| **7:00 – 8:30** | **5. Personal Study Folio (`ADA_FOLIO`)** | Switch to `ADA_FOLIO`, open the saved synthesis note with KaTeX rendering (`05-folio-edited-saved.png`), and show Obsidian Markdown export. | Shows portable, student-owned notes free of hardcoded sample clutter. |
| **8:30 – 9:30** | **6. Future Direction (Slide / Concept)** | Briefly present **Personal Compass** (opt-in local student context) and **Workspace Intelligence** (read-only permissioned project indexing) as documented next steps. | Honest engineering scope: clearly separates what is shipped today from what is researched for next. |

---

## 2. Live Failure Recovery Playbook

1. **Ollama / LLM Timeout on Stage:** Cancel the in-flight query (`Square` / Cancel button) and immediately demonstrate the pre-seeded `WAL & B+ Tree Deep Dive` session + PDF citation jump (100% offline).
2. **Accidental Focus Loss:** Use the left Instrument Spine (`COURSES`, `SESSIONS`, `LIBRARY`, `DISCOVERY`, `MAP`, `ADA_FOLIO`) or `Ctrl+P` Unified Search to jump directly back.
3. **Emergency Rollback:** Keep RC-001 (`main` `4ec91e59`) installer and a backup copy of the pre-seeded `PORTOLAN_DATA_ROOT` on a USB/desktop folder.
