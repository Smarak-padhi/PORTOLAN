# Portolan — Product Evolution 018: Showcase Recovery Playbook

**Date:** 2026-11-27

---

## 1. Verified Failure & Recovery Scenarios

| Scenario | Live Verification Result | Presenter Recovery Action |
|---|---|---|
| **KernelHost Process Crash / Kill** | Verified via `taskkill /F /PID <kernelPid>`: app transitioned cleanly to `status: "OFFLINE"`; relaunch recovered to `status: "READY"` in `3,468 ms` with `["CS201"]` intact. | Close and relaunch `Portolan.exe` (< 4 s recovery); all SQLite data persists. |
| **Ollama Unavailable (`MODEL_UNAVAILABLE`)** | Verified live: `queryLearningSession` returned `errorCode: "MODEL_UNAVAILABLE"` without crashing UI and preserved user turn (`messageCount: 1`). | Run `ollama serve` in background terminal, or switch focus to `LIBRARY` / `MAP` / `ADA_FOLIO` offline features. |
| **Missing / Unlinked PDF File** | Verified live: `readDocumentBinary` returned `ERR_DOCUMENT_NOT_FOUND` cleanly. | Re-ingest PDF or switch to pre-indexed `CS201` lecture notes. |
| **Corrupt / Tampered Backup** | Verified live: `restoreDatabase` rejected 1-byte tampered `.db` with `Backup manifest SHA-256 mismatch!`. | Select the verified un-tampered `.db` + `-manifest.json` pair in Backup/Restore. |
