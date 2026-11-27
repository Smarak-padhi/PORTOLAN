# Portolan — Product Evolution 018: Lessons Learned

**Date:** 2026-11-27

1. **Always execute packaged binaries, not just unit/Vitest suites:** Vitest resolved `pdfjs-dist/legacy/build/pdf.worker.mjs` directly from `node_modules`, masking the missing `dist/main/pdf.worker.mjs` in the bundled Electron app until we ingested a PDF inside `Portolan.exe`.
2. **Always execute generated PowerShell scripts with `powershell.exe` (5.1):** Windows PowerShell 5.1 still defaults to Windows-1252 for files without a UTF-8 BOM; a single UTF-8 em-dash (`—`) inside quotes broke `Install-Portolan.ps1` with a syntax error. Keeping generated `.ps1` installers strictly ASCII prevents host-locale parser failures.
3. **IPC field contracts matter in E2E harnesses:** Verifying exact return shapes (`personalizationEnabled` on Personal Compass, `studentMessage` on `queryLearningSession`) prevented false conclusions during automated validation.
4. **Honest offline degradation pays off:** Without `ollama` installed, `Portolan.exe` reported `MODEL_UNAVAILABLE` cleanly while preserving user session history and keeping all local PDF, profile, and backup workflows operational.
