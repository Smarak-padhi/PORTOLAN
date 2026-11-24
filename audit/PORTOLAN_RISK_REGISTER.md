# PORTOLAN — COMPREHENSIVE RISK REGISTER & DATA SAFETY SPECIFICATION
## Failure Mode Analysis, Data Sovereignty Guarantees, and Verification Contracts

**Document ID:** `PORTOLAN-RISK-001`  
**Date:** November 23, 2026  
**Auditor:** Antigravity Autonomous Engineering Agent  
**Standard:** Rigorous Evidence-Driven Risk Management  

---

## 1. Principles of Data Safety in Portolan

Portolan operates under a non-negotiable data sovereignty contract:
1. **In-Place File Safety:** Portolan monitors user files, course notes, PDFs, and repositories *where they live*. It never renames, moves, overwrites, or deletes files in scanned directories.
2. **Zero Silent Data Loss:** If a directory or database cannot be read or written, Portolan fails visibly with actionable diagnostics. It never silently redirects to an empty directory or creates an unpopulated database that orphans existing work.
3. **Rollback-First Migrations:** No schema alteration or data root transition may be executed without an automated, atomic SQLite backup and immediate rollback path.

---

## 2. Comprehensive Risk Register

| Risk ID | Risk Domain | Severity | Probability | What Could Break | Mitigation Strategy | Empirical Verification Method |
|---|---|---|---|---|---|---|
| **R-01** | **User Data Orphaning & Splitting** | **CRITICAL** | **HIGH** | If `%APPDATA%\portolan` is created during an exploratory launch without a database, a naive path resolver could select the empty folder and hide the populated `%APPDATA%\gravitas\ideas-vault.db` (containing 208 notes and 10 subjects). | Implemented `hasPopulatedDatabase()` in `packages/core/src/paths.ts`. Checks file existence AND `stat.size > 0`. Prioritizes populated Gravitas DB over unpopulated Portolan folder. | Verified across 5 migration scenarios in `packages/core/src/paths-migration.test.ts` (Scenarios A through E). |
| **R-02** | **IPC Namespace Fracture** | **HIGH** | **MEDIUM** | If a renderer component invokes `portolan:*` while the backend only registered `gravitas:*` (or vice-versa), IPC invocations fail with `No handler registered for '...'`, breaking the UI. | Dual registration in `apps/desktop/src/main/index.ts` automatically registers both `gravitas:*` and `portolan:*` for every handler. Payload validators normalize channel prefixes. | Verified via `apps/desktop/src/__tests__/ipc-parity.test.ts` (5/5 tests pass). |
| **R-03** | **Personal Library File Indexing I/O Lock** | **MEDIUM** | **MEDIUM** | Scanning massive local directories (e.g. `C:\Users\<user>\Documents`) could hang the UI thread or cause SQLite lock contention during chunk insertion. | Scanning and indexing are debounced and executed incrementally. All SQLite writes use WAL mode with transactions (`BEGIN IMMEDIATE`) and synchronous=NORMAL. Renderer receives lightweight progress events. | Verified via `apps/desktop/src/library/__tests__/hardening.test.ts` (13/13 tests pass). |
| **R-04** | **PDF Ingestion Malformed / Image-Only Failure** | **MEDIUM** | **MEDIUM** | User attaches scanned or encrypted PDF with zero extractable text, leading to empty embeddings, missing prerequisite analysis, or silent crashes. | `pdfjs-dist` extractor checks for extractable text boundaries. If text length is 0, ingestion marks status as `FAILED` with honest user feedback rather than false success. | Verified via `apps/desktop/src/ingestion/__tests__/pdfExtractor.test.ts` (10/10 tests pass). |
| **R-05** | **Local Ollama Unavailability or Timeout** | **HIGH** | **MEDIUM** | Ollama daemon is not running on `127.0.0.1:11434`, model is not pulled, or socket hangs mid-stream, leaving user UI in permanent loading state. | Strict loopback validation; preflight HTTP 200/SSE check; 15s idle timeout (resets on raw byte receipt); 60s hard deadline; graceful fallback to offline deterministic assistance. | Verified via `packages/gateways/src/providers/__tests__/localOllama.test.ts` and `ollama-stream-ipc.test.ts`. |
| **R-06** | **Model Output XSS & Injection in Tutor Drawer** | **HIGH** | **LOW** | Malicious or hallucinated model output containing `<script>`, `onload=`, or `javascript:` links could execute arbitrary code in the Electron renderer. | Renderer components enforce `SafeTextContent` rendering model output strictly as plain DOM text nodes (`document.createTextNode`). Zero `dangerouslySetInnerHTML`. Protocol validation blocks unsafe URLs. | Verified via `apps/desktop/src/__tests__/renderer-security.test.ts` and `renderer-security.test.tsx`. |
| **R-07** | **SQLite Database File Corruption on Power Loss / Crash** | **HIGH** | **LOW** | Abrupt power loss or process kill during indexing or assignment breakdown could corrupt `ideas-vault.db`. | SQLite configured with `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = NORMAL`, and `PRAGMA foreign_keys = ON`. Atomic backup file created on startup before write operations. | SQLite crash recovery suite (`test:kernel` and `vault-storage.test.ts`). |
| **R-08** | **Windows SmartScreen & Unsigned Binary Warnings** | **LOW** | **HIGH** | Standalone installer `Portolan-Setup.exe` is self-extracting and compiled without a commercial Authenticode code-signing certificate; SmartScreen shows "Unknown Publisher". | Documented clear, trusted local installation guide for students/engineers. Cryptographic SHA-256 hashes published in `manifest.json`. | Verified clean execution of `Install-Portolan.cmd` and `Install-Portolan.ps1` on Windows 11. |
| **R-09** | **Container Runner Vulnerabilities & Policy B1 Blocker** | **HIGH** | **HIGH** | Legacy container runner image has 5 Critical and 23 High CVEs on Debian Perl, permanently blocking Policy B1 container compliance. | **Architectural Mitigation:** Leave container runner behind completely. Portolan does not execute untrusted container sandboxes; it is a desktop knowledge navigation workspace. | Eliminates container runner dependency and Policy B1 vulnerability footprint entirely. |
| **R-10** | **Premature Git History Disruption in Incubation Monorepo** | **CRITICAL** | **LOW** | Force-pushing, rebasing, or mass-deleting files in `Multi-agent` could destroy working fallback branches or lose historical evidence. | Strict read-only discovery standard; zero Git commits or rebases executed in `Multi-agent`. Genesis will be initialized in isolated `C:\Users\smara\Desktop\PORTOLAN`. | Immutable Git HEAD preserved at `a2b7cbd3cd21e5b874f261bab0e1b80d3e223533`. |
| **R-11** | **Monorepo Monolithic Coupling during Genesis** | **MEDIUM** | **MEDIUM** | Copying files from `Multi-agent` into `PORTOLAN` could drag in unneeded packages (`@gravitas/orchestrator`, Three.js, web app) via implicit imports. | Scoped dependency analysis; only `apps/desktop`, `packages/core` (pruned), and gateway adapters are transferred. `package.json` stripped of unused dependencies. | Clean dependency graph verification and `tsc --noEmit` pass in clean repo. |
| **R-12** | **Windows Long Path & Traversal Vulnerabilities** | **MEDIUM** | **LOW** | Deeply nested student course folder paths (`>260` characters) or `..\..\` path traversal attacks in library scanning. | `validateSafeDirectoryPath()` in `packages/core/src/paths.ts` normalizes paths, prevents null-byte injections, verifies boundaries, and uses Windows extended path syntax where needed. | Verified via `packages/core/src/intelligent-runtime/path-security.test.ts` (37/37 tests pass). |

---

## 3. Data Migration & Backup Strategy

If the user subsequently authorizes consolidating `%APPDATA%\gravitas` into `%APPDATA%\portolan`, the following atomic protocol **MUST** be followed:

```
┌─────────────────────────────────────────────────────────────┐
│ 1. PRE-MIGRATION INTEGRITY CHECK                            │
│    - Execute PRAGMA integrity_check on ideas-vault.db       │
│    - Verify row counts (208 notes, 10 subjects, 8 nodes)   │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ 2. ATOMIC SNAPSHOT BACKUP                                   │
│    - Copy ideas-vault.db -> ideas-vault.db.bak-pre-genesis   │
│    - Record SHA-256 hash of original and backup             │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ 3. COPY (NOT MOVE) TO PORTOLAN ROOT                         │
│    - Copy database into %APPDATA%\portolan\ideas-vault.db   │
│    - Retain original in %APPDATA%\gravitas\ untouched       │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ 4. VERIFY READINESS & INTEGRITY IN TARGET                   │
│    - Open target database, verify SHA-256 matches original  │
│    - Execute PRAGMA integrity_check in target               │
│    - Run automated test suite against target path           │
│    - On any failure: Immediately revert to Gravitas path    │
└─────────────────────────────────────────────────────────────┘
```

**Zero Destruction Guarantee:** The legacy database in `%APPDATA%\gravitas` is **NEVER** deleted. It remains as an immutable offline fallback.
