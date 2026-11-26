# PORTOLAN — EVOLUTION 017
## Phase E: Backup & Restore Isolation

**Files:** `apps/desktop/src/main/index.ts` (`gravitas:backup-database`, `gravitas:restore-database`), `apps/desktop/src/assistant/ideasVault.ts`  
**Tests:** `evolution-017-hardening.test.ts`, `backup-restore-confidence.test.ts`, `database-backup-restore.test.ts`, `validate-017-packaged.cjs`

---

## 1. Verified Guarantees **[IMPLEMENTED, AUTOMATED-TESTED & PACKAGED-VERIFIED]**

- **Profile-Scoped Backups:** Fixed `gravitas:backup-database` in `main/index.ts` to use `getActiveProfileDataRoot()`. Verified in packaged `Portolan.exe` that backing up `Aarav Showcase` writes into `...\profiles\prof_48efa0ff9144\backups\portolan-backup-*.db` (`backupInProfileDir: true`), leaving `baseDataRoot` untouched.
- **Tampered Backup Rejection:** `evolution-017-hardening.test.ts` verified that a backup with a tampered SHA-256 manifest is rejected fail-closed by `IdeasVaultStore.restoreDatabase` before modifying the destination database or its WAL/SHM files.
- **No Real User Data Touched:** All backup/restore tests ran strictly in disposable temp directories.
