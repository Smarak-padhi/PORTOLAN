# PORTOLAN — PRODUCT EVOLUTION 016
## Security, Privacy & Isolation Review

**Date:** 26 November 2026

---

1. **Profile Isolation:** Enforced at filesystem + SQLite connection level (`<baseDataRoot>/profiles/<id>/ideas-vault.db`), verified by `product-evolution-016.test.ts` (zero cross-profile reads/writes).
2. **Untrusted Content & Prompt Containment:** Personal Compass data is strictly separated from `TUTOR_CORE_PHILOSOPHY` and `classifyGroundingBasis`, and cannot spoof `SOURCE_GROUNDED` citations.
3. **Token & Key Hygiene (P4 Design):** Refresh tokens and wrapped DEKs must use Windows DPAPI (`electron.safeStorage`), never plaintext `config.json` or renderer storage.
4. **External AI Privacy:** Personalization is opt-in (`personalizationEnabled: false` by default) and requires explicit disclosure before any non-local provider transmission.
5. **Workspace Intelligence Safety:** Read-only by default; `.env`, private keys, and credentials excluded by default; zero automatic code or `.ipynb` execution.
