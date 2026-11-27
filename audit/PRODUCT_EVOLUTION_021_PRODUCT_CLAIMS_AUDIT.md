# PRODUCT EVOLUTION 021 — PRODUCT CLAIMS AUDIT
**Mission:** `PORTOLAN-ROADMAP-021`  
**Date:** 2026-11-27  
**Purpose:** Ensure every claim in the December 5 presentation is strictly grounded in verified product behavior.

---

## 1. Presentation Claims Classification

| # | Presentation Claim | Classification | Evidence / Limitation |
| :---: | :--- | :---: | :--- |
| **1** | Portolan organizes coursework (`CS201`), local folders, PDFs, Markdown, and code in one local-first desktop app. | **VERIFIED** | Verified in `Portolan.exe` across Loops 018–020 (`COURSES`, `LIBRARY`, `CS201`). |
| **2** | Library indexes local folders without copying or locking original files into a proprietary cloud. | **VERIFIED** | `api.library.addFolder` indexes in place; no cloud upload occurs. |
| **3** | Embedded PDF reader searches course documents and jumps to specific pages (e.g., Page 2 of `dsa-lecture-notes.pdf`). | **VERIFIED** | Verified in Loop 014, Loop 015, and Loop 019 (`pdf.worker.mjs` present in packaged build). |
| **4** | Knowledge Map and Discovery visualize course concepts and separate source-backed facts, system suggestions, and user-authored notes. | **VERIFIED** | Verified in Loop 018 and Loop 019 6-destination validation. |
| **5** | Socratic Tutor runs 100% locally via Ollama (`llama3.2:1b`) with zero cloud egress. | **VERIFIED** | `LocalOllamaAdapter` enforces loopback-only (`127.0.0.1:11434`); verified in Loop 020. |
| **6** | Socratic steering modes (`HINT`, `SIMPLER`, `EXAMPLE`, `DEEPER`, `CHALLENGE`) produce measurably different responses. | **VERIFIED** | All 5 steering controls tested in `Portolan.exe` in Loop 020. |
| **7** | Local AI is always accurate and acts as an authoritative tutor. | **SUPPORTED_WITH_LIMITATIONS** *(Do NOT claim as reliable authority)* | `llama3.2:1b` (`1.2B`) erred on Loop 020 cases `G5` (recommended Dijkstra for unweighted graph), `D4` (missed `if (x = 5)` bug), and `S2` (conflated two lectures). Presenters must frame AI as a fallible study partner. |
| **8** | AI responses include automatic inline source citations (`citations`). | **SUPPORTED_WITH_LIMITATIONS** *(Do NOT claim automatic AI citations)* | Loop 020 observed `citations: []` across all responses and `groundingBasis: "MIXED"` (never `SOURCE_GROUNDED`). Evidence navigation is proven in the PDF Reader/Search, not in AI citation arrays. |
| **9** | When Ollama is stopped or unavailable, Portolan degrades gracefully without crashing or blocking coursework. | **VERIFIED** | Returns `MODEL_UNAVAILABLE` cleanly; `COURSES`, `LIBRARY`, `PDF`, `MAP`, `DISCOVERY`, `ADA_FOLIO` remain 100% usable. |
| **10** | Cold AI startup works instantly without preparation. | **SUPPORTED_WITH_LIMITATIONS** | Cold CUDA load takes `~89.9 s`, exceeding Portolan's `45 s` timeout. Pre-warming before launching `Portolan.exe` is mandatory for Mode A. |
| **11** | Student-authored synthesis notes (`Study Folio`) persist across restarts. | **VERIFIED** | Fixed in Loop 019 (`IDEAS_VAULT_DDL` in `tutorEngine.ts`); verified across restarts in Loop 019 and Loop 020. |
| **12** | Local student profiles (`Showcase2026` vs `default`) are physically and logically isolated. | **VERIFIED** | Verified in Loops 017–020 (`0` cross-profile leakage; path-traversal IDs rejected). |
| **13** | Personal Compass personalization is opt-in and disabled by default (`personalizationEnabled: false`). | **VERIFIED** | Verified in Loop 017 and Loop 019. |
| **14** | Backups are locally verifiable via SHA-256 manifest checks (`restoreDatabase` rejects tampered files). | **VERIFIED** | Verified in Loop 019 failure drill (1-byte tamper rejected with `Backup manifest SHA-256 mismatch!`). |
| **15** | Optional encrypted cloud sync and cross-device accounts are available today. | **PLANNED** | Architecture documented in Evolution 016; **not implemented** in current build. Must be described strictly as future direction. |
| **16** | Workspace Intelligence (autonomous background synthesis/agents) is live today. | **PLANNED** | Documented in `WORKSPACE_INTELLIGENCE_ARCHITECTURE.md`; **not implemented** in current build. |
| **17** | Portolan is a certified commercial/production release. | **UNVERIFIED / DO NOT CLAIM** | Portolan `0.0.1` is an academic showcase release candidate, not a commercial release. |

---

## 2. Red-Line Presentation Guardrails

1. **Never** call `llama3.2:1b` "always right" or "source-cited AI."
2. **Never** claim `groundingBasis` reaches `SOURCE_GROUNDED` or that `citations[]` is populated in AI replies.
3. **Never** claim cloud sync, E2EE accounts, or Workspace Intelligence are shipping features.
4. **Always** frame Portolan honestly as a **local-first academic showcase prototype (`v0.0.1`)**.
