# Data Privacy, Security & Local-First Storage Architecture

---

## 1. Storage Ownership & Isolation
- **Profile-Bound Data Roots:** Every local profile owns an isolated directory (`PORTOLAN_DATA_ROOT/profiles/<profileId>/`) containing `gravitas_kernel.db` (SQLite WAL) and `ideas-vault.db`. Switching profiles closes active SQLite handles and resets all 11 singletons (`academicServices.ts:63-82`).
- **Database Boundary (No Big-Bang Merge):** Keep existing SQLite databases separate in Phase 2; add additive, transactional schema migrations (`schema_migrations` table with version + SHA-256 checksum) for `engineering_passport`, `learning_evidence`, `evidence_overrides`, and `companion_events`.
- **Export, Edit & Deletion:** Students can export their entire Passport, Evidence ledger, Notes, and Flashcards as portable JSON/Markdown, edit or override any inferred evidence, and delete individual records or entire profiles cleanly.

---

## 2. Security & Containment Controls
1. **Electron Sandbox:** `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`, strict CSP, and `ipcAuth.ts` Windows-normalized frame validation + secondary `assertSender` on **all** `studyDataIpc.ts` handlers.
2. **Zero Silent Egress:** `networkContainment.ts` denies outbound network calls by default; Mode 3 BYOK endpoints require explicit user opt-in, PII redaction, and `safeStorage` credential encryption.
3. **Path & Query Containment:** All filesystem access validated via `isPathContained` (`packages/core`); all FTS5 queries sanitized via `sanitizeFts5Query`.
4. **Testing Hygiene:** All tests and benchmarks use synthetic temporary fixtures (`os.tmpdir()`); real student data is never copied or migrated during testing, and `eng.traineddata` / `*.zip` / `*.db` remain excluded in `.gitignore`.
5. **Future Sync Boundary:** Define a `SyncableRecord` envelope (`id`, `updatedAt`, `deletedAt`, `checksum`) without implementing cloud accounts or sync servers in Phase 2.
