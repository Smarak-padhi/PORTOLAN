# Portolan — Error Recovery & Data Trust Review
**Mission ID:** `PORTOLAN-ROADMAP-010`  
**Phase:** 9 — Fault Tolerance, Error Recovery & Data Integrity Guarantees  
**Date:** 2026-11-25  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  

---

## 1. Core Principles of Data Trust

A student must trust Portolan with their irreplaceable coursework, personal notes, and study progress. This requires uncompromising data guarantees:

1. **Non-Destructive Invariance:** Portolan never modifies, moves, renames, or deletes original files in student folders.
2. **Provenance Separation:** Student-authored syntheses (`category = 'student_synthesis'`) are permanently segregated from AI-generated text (`category = 'ai_explanation'`).
3. **No False Positives:** A failed or timed-out operation must never report success; error states must be explicit, truthful, and non-destructive.
4. **Idempotent Recovery:** Interrupted tasks (e.g. app exit mid-import or mid-render) recover cleanly upon next launch without orphan records or corrupted indices.

---

## 2. Failure Scenarios & Recovery Matrix

| Scenario | System Behavior & Defensive Invariant | User Experience & Recovery Action |
| :--- | :--- | :--- |
| **Missing / Moved PDF** | IPC stream verifies file existence and SHA-256 before opening. Returns `{ success: false, error: 'FILE_NOT_FOUND' }`. | Reader displays a calm alert: *"Document file not found at original path."* Offers *"Relink File"* button without altering existing notes or citations. |
| **Moved Source Folder** | `LibraryView` checks root folder accessibility. Marks folder status as `MISSING`. | Library displays orange indicator: *"Folder Unreachable"*. Existing indexed chunks remain safely accessible in SQLite. Student can re-locate the folder path. |
| **Interrupted Folder Import** | Ingestion runs within chunked SQLite transactions with state `PENDING` $\to$ `INDEXED`. If closed mid-scan, completed files remain valid. | On restart, uncompleted files resume gracefully without duplicate entries or database locks. |
| **Interrupted PDF Render** | When a student turns pages rapidly, previous page canvas render promises are signaled via `cancel()`. | Canvas resets cleanly; no memory leak or frozen rendering artifacts. |
| **Local LLM Offline / Timeout** | IPC bridge catches network / process errors from Ollama (e.g., `ECONNREFUSED`). Fallback to simulated Socratic tutor. | Workspace displays: *"Local model offline. Switched to built-in simulated tutor."* Student's input prompt is preserved in the input box. |
| **Session Save Failure** | If an SQLite write fails, the error is logged and returned to the caller. | Workspace preserves the student message and displays an inline retry banner: `[Retry Save]`. |
| **Malformed PDF Syntax** | Safely parsed through PDF.js sandbox; errors caught without crashing Electron main process. | Reader displays: *"Unable to parse PDF formatting."* Main process remains completely healthy. |

---

## 3. Provenance and Auditability Guarantees

Every data mutation in Portolan records:
- **Timestamp:** ISO 8601 UTC timestamp.
- **Entity Identity:** UUID / stable slug.
- **Origin Class:** `SOURCE_BACKED` vs `SYSTEM_DERIVED` vs `USER_AUTHORED`.
- **Review Status:** `PENDING` vs `ACCEPTED` vs `DISMISSED`.

Portolan strictly forbids auto-converting `SYSTEM_DERIVED` connections to `USER_AUTHORED` when accepted. The origin remains immutable evidence of system derivation.
