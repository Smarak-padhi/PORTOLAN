# Portolan Showcase 2026-12-05 — Frozen Build Manifest

**Mission:** `PORTOLAN-ROADMAP-019`  
**Showcase Target Date:** December 5, 2026  
**Application Version:** `0.0.1` (`portolan` / `@portolan/desktop`)  
**Branch:** `evolution/016-foundation` (base `330913b` + Loop 019 `saveSessionNote` fresh-DB fix)  
**Build Timestamp (`dist/windows/manifest.json`):** `2026-11-27T05:36:13.000Z`

---

## 1. Frozen Windows x64 Artifacts (`dist/windows/`)

| Artifact | Filename | Size (bytes) | SHA-256 |
| :--- | :--- | ---: | :--- |
| **Executable** | `portolan-desktop-win32-x64/Portolan.exe` | `245,726,208` | `49b61a030a520fc36a4b8fa5cce53fb4e935a7bdbbe4b80e9222f598e49cc7fa` |
| **Portable Archive** | `Portolan-0.0.1-win32-x64.zip` | `166,832,652` | `f639480e889998ef262473c8139b0400151c56f896e7b33e2c9c264f296169f9` |
| **WinForms Installer** | `Portolan-Setup.exe` | `166,847,488` | `cca5dbb5a25b3840a84f74d81e6693479f0a92f1733f080ac1a68093a1f53352` |

- **Packaged Files:** `187` total (`186` payload files + `1` inventory metadata file), including `resources/app/dist/main/pdf.worker.mjs` (`True`).
- **Demonstration Corpus:** `CS201 — Data Structures & Algorithms` (`dsa-lecture-notes.pdf`, 3 pages; `dsa-syllabus.md`; `dijkstra.ts`; `Showcase2026` profile).
- **Required AI Model:** **Optional** (`LocalOllamaAdapter` at `http://127.0.0.1:11434/v1`; offline `MODEL_UNAVAILABLE` fallback verified).
- **Tested Windows Environment:** Microsoft Windows 11 Home Single Language (`10.0.26300`), `15.73 GB` RAM, NVIDIA GeForce RTX 3050 Laptop GPU, isolated `PORTOLAN_DATA_ROOT`.

---

## 2. Known Limitations (Explicitly Disclosed)

1. **Code Signing:** `isSigned: false` (`UNSIGNED DISTRIBUTION FOR LOCAL TESTING ONLY - NO PRODUCTION CODE SIGNING CLAIM`). Windows SmartScreen warnings are expected on untrusted machines.
2. **Clean Separate Windows VM:** Not executed (no VM hypervisor available on host); interactive `Portolan-Setup.exe` GUI was verified under the active Windows 11 session (`smara`) with isolated `PORTOLAN_DATA_ROOT`.
3. **Local Ollama Runtime:** Not installed on host (`OLLAMA_HTTP_UNAVAILABLE`, `2.30 GB` free RAM at audit time).
4. **Human Spoken Rehearsals:** Three automated UI/timing rehearsals executed on `Portolan.exe`; live human-spoken 9-minute delivery remains for the presenter prior to December 5.
