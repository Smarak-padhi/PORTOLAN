# PORTOLAN — EVOLUTION 017
## Phase B: Profile Isolation & Path Security

**Files:** `packages/core/src/profiles.ts`, `packages/core/src/index.ts`, `apps/desktop/src/main/index.ts`  
**Tests:** `product-evolution-016.test.ts`, `evolution-017-hardening.test.ts`, `validate-017-packaged.cjs`

---

## 1. Audited & Hardened Boundaries **[IMPLEMENTED & AUTOMATED-TESTED]**

- **Profile ID Validation (`isValidProfileId`):** Strictly allows `'default'` or `/^prof_[a-f0-9]{12}$/`, rejecting `..`, `/`, `\`, `\0`, and arbitrary strings.
- **Filesystem Containment (`assertSafeProfileDirectory`):** Verifies `'default'` resolves strictly to `baseDataRoot`, non-default profiles resolve strictly to `<baseDataRoot>/profiles/<id>/`, rejects symlinks (`lstatSync().isSymbolicLink()`), and checks `realpathSync` containment.
- **Duplicate Name Guard:** `createProfile` rejects duplicate case-insensitive `displayName`s.
- **Main Process Path Audit Fixes:** Updated `getRepositoryBindingService`, `gravitas:backup-database`, and `bootstrapDesktopApp()` (`DesktopSupervisor` + `KERNEL_HOST_PATH` env) to use `getActiveProfileDataRoot()`, eliminating cross-profile leaks to `baseDataRoot`.
- **Default Profile Preservation:** Verified `'default'` reads pre-existing `baseDataRoot/ideas-vault.db` untouched.
