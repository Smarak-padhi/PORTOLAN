# Portolan — Product Evolution 019: Reproducible Showcase Environment

**Mission:** `PORTOLAN-ROADMAP-019`  
**Date:** 2026-11-27  
**Target Binary:** `dist/windows/portolan-desktop-win32-x64/Portolan.exe`  
**Isolation Root:** `%TEMP%\portolan-019-showcase-data` (`PORTOLAN_DATA_ROOT`, never touching `%APPDATA%\Portolan`)

---

## 1. Disposable CS201 Showcase Corpus

- **Profile:** `Showcase2026` (`prof_67227a17f928`) — isolated from `default` (`0` courses in `default`).
- **Course:** `CS201 — Data Structures & Algorithms` (`aa1505a8-ab55-421e-af8d-b66cebd2dc66`).
- **Artifacts Created:**
  - `dsa-lecture-notes.pdf` (`1,344` bytes, 3 pages: BFS/DFS, Dijkstra non-negative weights, Kruskal/Prim MST) -> ingested with `extractionStatus: "INDEXED"`, `pageCount: 3`, `chunksIndexed: 3`.
  - `dsa-syllabus.md` & `dijkstra.ts` -> linked via `library.addFolder(..., "CS201 Materials", course.id)`.
  - Socratic Learning Session `session_fe81650051394e69` (`mode: "CONCEPT"`, `studentAction: "HINT"`).
  - Student-Authored Note (`ideas_vault`: `1` row, `"Dijkstra Greedy Invariant Synthesis"`).
  - Verified SQLite Backup (`495,616` bytes, SHA-256 `3b4093971ee5ef004c8f476c996aa3b3665dd3a3938b59806e27f9ce841371b9`, `integrityCheck: "ok"`).

---

## 2. Repeatable Setup & Safe Reset Procedure

1. **Snapshot:** Clean seeded `PORTOLAN_DATA_ROOT` is copied to `%TEMP%\portolan-019-showcase-snapshot`.
2. **Reset Before Each Rehearsal:**
   ```powershell
   Remove-Item -Recurse -Force "$env:TEMP\portolan-019-showcase-data" -ErrorAction SilentlyContinue
   Copy-Item -Recurse "$env:TEMP\portolan-019-showcase-snapshot" "$env:TEMP\portolan-019-showcase-data"
   $env:PORTOLAN_DATA_ROOT = "$env:TEMP\portolan-019-showcase-data"
   ```
3. **Verified Reset Result:** Relaunched `Portolan.exe` after reset -> `activeDisplayName: "Showcase2026"`, `courses: ["CS201"]`, `pageErrors: []`. Never deletes `default` or `%APPDATA%\Portolan`.
