# Portolan — Product Evolution 018: Six-Destination Validation

**Date:** 2026-11-27  
**Target Binary:** `dist/windows/portolan-desktop-win32-x64/Portolan.exe`  
**Isolation Root:** Temporary `PORTOLAN_DATA_ROOT` (`%TEMP%\portolan-018-e2e-data`)  
**Corpus:** Disposable **CS201 — Data Structures & Algorithms** (`dsa-lecture-notes.pdf`, 3 pages, `1,351` bytes + `dsa-syllabus.md`)

---

## 1. Startup & Runtime Health

- **Cold startup to `#instrument-spine`:** `3,650 ms`
- **KernelHost health:** `status: "READY"`, distinct OS processes (`mainPid: 10380`, `kernelPid: 21500`)
- **Renderer `pageerror` count:** `0`

---

## 2. Six-Destination Navigation Matrix

| Destination | Selector | Reachable | Render Time (ms) | Body Text Length |
|---|---|---|---|---:|
| `COURSES` | `#spine-nav-courses` | Yes | `383` | `1,263` |
| `LIBRARY` | `#spine-nav-library` | Yes | `384` | `455` |
| `MAP` | `#spine-nav-map` | Yes | `355` | `530` |
| `DISCOVERY` | `#spine-nav-discovery` | Yes | `387` | `505` |
| `SESSIONS` | `#spine-nav-sessions` | Yes | `405` | `650` |
| `ADA_FOLIO` | `#spine-nav-ada-folio` | Yes | `402` | `241` |

---

## 3. Connected CS201 DSA Workflow Results

1. **Course Creation & PDF Ingestion (`COURSES → LIBRARY`):**
   - Created `CS201 — Data Structures & Algorithms` (`94d14040-c56b-4f37-b974-2befdb9c2ef7`).
   - Ingested `dsa-lecture-notes.pdf`: `pdfSuccess: true`, `pageCount: 3`, `chunksIndexed: 3`, `hasExtractableText: true`, `extractionStatus: "INDEXED"`.
   - Binary IPC check (`readDocumentBinary`): returned `1,351` bytes.
   - Missing binary check (`readDocumentBinary('nonexistent_doc_id')`): returned structured error `ERR_DOCUMENT_NOT_FOUND: Document record not found in vault`.
   - Full-text course search for `"Dijkstra"`: returned `1` hit.
   - Added disposable DSA folder to Library (`folderId: root_b5920a467f124108`).
2. **Socratic Learning Sessions (`SESSIONS`):**
   - Created persistent session `session_5b204cf0d9724504` linked to `CS201`.
   - Queried `"Why does Dijkstra algorithm require non-negative edge weights?"` with `steeringMode: "HINT"`.
   - Because `ollama` is not installed on this host, the packaged app returned a truthful, non-crashing structured offline error (`success: false`, `errorCode: "MODEL_UNAVAILABLE"`, `groundingBasis: "INSUFFICIENT_CONTEXT"`) and persisted the user turn (`messageCount: 1`).
3. **Map, Discovery & Ada Folio (`MAP`, `DISCOVERY`, `ADA_FOLIO`):**
   - All three surfaces remained responsive (`355–402 ms` navigation) with zero uncaught errors after CS201 data population.
