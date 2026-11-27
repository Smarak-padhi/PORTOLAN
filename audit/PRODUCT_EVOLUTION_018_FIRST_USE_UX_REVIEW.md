# Portolan — Product Evolution 018: First-Use UX Review

**Date:** 2026-11-27  
**Scope:** Fresh-profile launch and first-use navigation across `Portolan.exe`

---

## 1. Observed First-Use Experience

- **Launch speed:** `3,650 ms` cold start directly to the six-destination `#instrument-spine` workspace with `READY` KernelHost status.
- **Navigation clarity:** All six canonical destinations (`COURSES`, `LIBRARY`, `MAP`, `DISCOVERY`, `SESSIONS`, `ADA_FOLIO`) are immediately visible on the left `#instrument-spine` and switch in `355–405 ms`.
- **Offline / Missing-LLM truthfulness:** When Ollama is not installed on the host, `queryLearningSession` fails gracefully with `MODEL_UNAVAILABLE` and a clear actionable message (`Local Ollama service is unavailable. Please ensure Ollama is running.`) rather than hanging or fabricating output.
- **Privacy posture:** Personal Compass starts with `personalizationEnabled: false` by default.

## 2. UX Friction & Recommendations for Showcase

1. **Pre-flight Ollama check before live showcase:** Because live Socratic tutoring requires Ollama (`MODEL_UNAVAILABLE` observed when absent), presenters must verify `ollama list` and warm the model before starting the demo.
2. **Pre-seeded showcase profile:** Launch into a dedicated pre-indexed DSA profile so the audience sees populated PDFs, map nodes, and sessions immediately without waiting for live file selection dialogs.
3. **Unsigned installer warning:** On Windows machines without local trust/exclusions, `Portolan-Setup.exe` will trigger SmartScreen; presenters should pre-install before the live session.
