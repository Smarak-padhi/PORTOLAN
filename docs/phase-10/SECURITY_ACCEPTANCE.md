# Security & Privacy Acceptance Report (Phase 10)

**Scope:** Commit `38c524f` + Phase 10 fixes (`bd8dd29`, `7b0f555`)

## Summary of Findings

| Control | Status | Evidence / Location |
|---|---|---|
| `BrowserWindow` Isolation | **PASS** | `main/index.ts:375-465` (`nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`, `will-navigate` locked, `setWindowOpenHandler` denied). |
| Content Security Policy | **PASS** | `index.html:5`, `companion.html:5`, `main/index.ts:340-352` (`default-src 'self'; script-src 'self'; connect-src 'none'`). |
| IPC Sender Authorization | **PASS** | `ipcAuth.ts` + `main/index.ts:1610-1629` + `129/129` handlers across `main/ipc/*.ts` enforce `assertSender`. |
| Path & Symlink Containment | **PASS** | `packages/core/src/intelligent-runtime/path-security.ts` (`isPathContained`) + `fs.realpathSync` in `repoIntelligence.ts` & `resourceDiscovery.ts`. |
| SQL Practice Sandbox | **PASS** | `career/sqlPracticeRunner.ts` runs in isolated `worker_threads` `:memory:` (`allowExtension: false`), read-only `SELECT`/`WITH` allowlist, `1.5s–5s` `worker.terminate()`, `200` rows / `64 KiB` cap. |
| Native Python & Pyodide | **PASS** | `sandboxedPythonRunner.ts` explicitly gated behind `trustedLocalCodeOptIn: true` (`false` default), rejects `IMPORTED`/`UNTRUSTED`; `pyodideWorkerAdapter.ts` disabled/unwired. |
| SSRF Protection | **PASS** | `radar/urlSecurity.ts` (`validatePublicUrl`, `safeFetchPublicUrl`) blocks private/loopback/link-local/IPv6 ULA, validates redirects (max 3), caps at `2 MiB`. |
| Prompt Injection Delimiters | **PASS** | `<UNTRUSTED_LOCAL_CONTEXT_DATA>`, `<<<UNTRUSTED_COURSE_DOCUMENTS_START>>>`, `wrapUntrustedDocument`. |
| Repo Secret Exclusions | **PASS** | `repoIntelligence.ts` excludes `.env*`, `.pem/.key/.p12`, `.ssh`, `.aws`, `.gnupg`, `.kube`, `.terraform`. |
| Profile Isolation & Memory Deletion | **PASS** | `academicServices.ts` scopes all stores to active profile; `memoryStorage.ts` executes hard SQL `DELETE`. |
| Resume Privacy | **PASS** | `careerIpc.ts` enforces preview-only untrusted import + `isPathContained` on `resumePdfExporter.ts`. |
| BYOK Egress Consent | **PARTIAL** | `byokAdapters.ts` throws `EGRESS_BLOCKED` without consent + PII redaction, but `byokConsentByProvider` (`studyDataIpc.ts:522`) is in-memory only (not persisted across restarts — **DEFER TO PHASE 11**). |
| Installer Zip-Slip Guard | **PASS** | `scripts/installer/Setup.cs:121-147` rejects rooted entries & `..` traversal; `Uninstall-Portolan.ps1` uses manifest allowlist + reparse-point check. |
| Production Dependencies | **PASS** | `npm audit --omit=dev` -> **`found 0 vulnerabilities`**. |
| CI Supply-Chain Security | **IMPROVED** | `.github/workflows/release-windows.yml` scoped `contents: read` at workflow level and `contents: write` only on `publish-release`. Action versions still use `@v4`/`@v2` tags (SHA pinning recommended for Phase 11/12). |
