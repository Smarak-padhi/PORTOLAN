# Portolan — Product Evolution 019: Local AI Runtime & Sessions Validation

**Mission:** `PORTOLAN-ROADMAP-019`  
**Date:** 2026-11-27  
**Provider Architecture:** `OllamaAnalysisLlmClient` (`apps/desktop/src/analyzer/llmClient.ts`) -> `LocalOllamaAdapter` (`packages/gateways/src/providers/localOllama.ts`, default endpoint `http://127.0.0.1:11434/v1`)

---

## 1. Host AI Environment Audit

| Check | Observed Value |
| :--- | :--- |
| `ollama` CLI on `PATH` | Absent (`Get-Command ollama` returned nothing) |
| `%LOCALAPPDATA%\Programs\Ollama\ollama.exe` | `False` |
| Local Ollama HTTP API (`http://127.0.0.1:11434/api/tags`) | `OLLAMA_HTTP_UNAVAILABLE` |
| Host RAM | `15.73 GB` total, **`2.30 GB` free** at inspection |
| Host Disk (`C:`) | `59.06 GB` free |
| GPU | NVIDIA GeForce RTX 3050 Laptop GPU + Intel(R) UHD Graphics |
| Package Manager | `winget.exe` present |

**Feasibility Decision:** Installing Ollama (~700 MB runtime) plus a local model (~1–2 GB weights) onto a host with only `2.30 GB` free RAM risks memory contention with Electron + Chromium during the live showcase and modifies the host's global installed software. Per Mission Section 5.2, **live local LLM inference is NOT installed**, and the **verified offline fallback (`MODEL_UNAVAILABLE`) is preserved** without making AI availability a prerequisite for the December 5 showcase.

---

## 2. Socratic Sessions & Offline Fallback Verification

Verified in `Portolan.exe` against a disposable `CS201 — Data Structures & Algorithms` session (`mode: "CONCEPT"`, `studentAction: "HINT"`):
- **Session Creation & Context Binding:** `createLearningSession` binds `courseId` (`CS201`), `learningObjective`, and `mode`.
- **Offline `MODEL_UNAVAILABLE` Handling:** `queryLearningSession` returns `{ success: false, errorCode: "MODEL_UNAVAILABLE", groundingBasis: "INSUFFICIENT_CONTEXT" }` cleanly without crashing the renderer or KernelHost, and preserves the student's turn.
- **Student-Authored Synthesis (Defect Fixed in Loop 019):** On a fresh local profile (`Showcase2026`), `saveSessionNote` initially failed with `Error: no such table: ideas_vault` because `ideas_vault` was only created when `ADA_FOLIO` opened. Fixed in `apps/desktop/src/tutor/tutorEngine.ts` (reusing `IDEAS_VAULT_DDL` from `ideasVault.ts`) with regression test `apps/desktop/src/tutor/saveSessionNoteFreshDb.test.ts`.
- **Cloud-Free Operation:** No cloud account, OAuth token, or external network call is required for `COURSES`, `LIBRARY`, `MAP`, `DISCOVERY`, `SESSIONS` session history, or `ADA_FOLIO`.

---

## 3. Presenter Guidance for December 5

- If presenting on a machine with Ollama installed and >= 6 GB free RAM, start `ollama serve` and warm the configured model before launching Portolan.
- If Ollama is unavailable, demonstrate creating the Socratic session, choosing `HINT` steering, observing the honest `MODEL_UNAVAILABLE` boundary, and saving a student-authored synthesis note directly to `ADA_FOLIO`.
