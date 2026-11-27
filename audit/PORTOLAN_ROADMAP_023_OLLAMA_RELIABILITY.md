# PORTOLAN ROADMAP 023 — OLLAMA RELIABILITY

**Mission:** `PORTOLAN-ROADMAP-023`  
**Date:** 2026-11-27

---

## 1. Confirmed Defects Fixed (Zero New Dependencies)

| Issue | Root Cause in Prior Code | Implemented Fix |
| :--- | :--- | :--- |
| **HTTP 404 misclassified as `DAEMON_UNAVAILABLE`** | `localOllama.ts:436-442` threw `DAEMON_UNAVAILABLE` for every non-200 status. | Added `'MODEL_NOT_FOUND'` to `OllamaStreamErrorCode` and `TutorErrorCode`; parsed response body & HTTP `404` as `MODEL_NOT_FOUND` (while `5xx` remains `DAEMON_UNAVAILABLE`). |
| **`OLLAMA_HOST` `/v1` normalization mismatch** | `health()` and `execute()` blindly appended `/models` and `/chat/completions` to raw `baseUrl`. | Added unified `resolveLoopbackEndpoints()` helper used across `health()`, `execute()`, `streamChat()`, and `listModels()`. |
| **Hardcoded `'llama3.2'` assumption & no discovery** | `LocalOllamaAdapter` defaulted to `'llama3.2'` with no `/api/tags` check. | Added `LocalOllamaAdapter.listModels()` (`/api/tags`, loopback-only) and read-only `gravitas:ollama-status` IPC; `OllamaAnalysisLlmClient` resolves installed local models when unset without silently pulling models. |
| **Cold CUDA load killed by `15 s` idle timeout** | Single `timeoutMs` timer applied before first token arrived. | Added `initialLoadTimeoutMs` distinct from inter-token `timeoutMs` (`OllamaAnalysisLlmClient` uses `90,000 ms` initial load window + `20,000 ms` inter-token idle, bounded by `120,000 ms` hard deadline). |

## 2. Preserved Security Boundaries
- Loopback-only host validation (`127.0.0.1`, `localhost`, `::1`, `http:` only, `redirect: 'error'`) enforced on every probe and stream.
- No cloud fallback, no silent model downloads, full offline functionality preserved.
