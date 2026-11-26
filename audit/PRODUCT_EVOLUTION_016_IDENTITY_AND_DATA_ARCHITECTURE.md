# PORTOLAN — PRODUCT EVOLUTION 016
## Phase B & C: Identity, Local-First Data & Optional E2EE Synchronization Architecture

**Date:** 26 November 2026  
**Status:** Local Profile Foundation **IMPLEMENTED** (`packages/core/src/profiles.ts`); Cloud Accounts & E2EE Sync **DESIGNED (NOT IMPLEMENTED)**.

---

## 1. Unified Identity Architecture

```text
                       ┌─────────────────────────────┐
                       │   Portolan First Launch     │
                       └──────────────┬──────────────┘
          ┌───────────────────────────┼───────────────────────────┐
          ▼                           ▼                           ▼
┌───────────────────┐     ┌───────────────────────┐   ┌───────────────────────┐
│  Local Profile    │     │   Cloud Account       │   │   Sign In (Existing)  │
│  (Zero Account)   │     │   (Future P4)         │   │   (Future P4)         │
└─────────┬─────────┘     └───────────┬───────────┘   └───────────┬───────────┘
          │                           └──────────────┬────────────┘
          ▼                                          ▼
┌───────────────────┐                     ┌───────────────────────┐
│ <dataRoot>/       │                     │ Local-First DB +      │
│ profiles/<id>/    │                     │ Optional E2EE Sync    │
│ ideas-vault.db    │                     │ (DPAPI/Keytar Tokens) │
└───────────────────┘                     └───────────────────────┘
```

### 1.1 Local Profiles (**IMPLEMENTED**)
- **Single-User Preservation:** `'default'` profile maps directly to `baseDataRoot`, preserving existing `<dataRoot>/ideas-vault.db` without migration or data loss.
- **Physical Database Isolation:** Additional profiles receive `<baseDataRoot>/profiles/<profileId>/` with independent `ideas-vault.db` and `config.json`. Isolation is enforced at the filesystem and SQLite connection boundary, never by UI filtering.
- **Profile Switching:** `gravitas:profiles-switch` updates `profiles.json` atomically and calls `resetAllProfileBoundServices()` in Electron Main.

### 1.2 Cloud Accounts (**DESIGNED — P4**)
- **Recommended Auth Architecture:** OAuth 2.1 + PKCE (system browser redirect to `127.0.0.1` loopback or custom protocol `portolan://auth/callback`) backed by a portable open-source identity provider (e.g., Supabase Auth / Keycloak / Ory Kratos) to avoid vendor lock-in.
- **Windows Credential Storage:** Store refresh tokens and device keys strictly in OS credential storage (Windows DPAPI via Electron `safeStorage` API), **never** in `config.json`, `localStorage`, or renderer memory.
- **Offline Policy:** Cloud sign-in grants a local offline lease (e.g., 30 days) for local-first operation; ordinary local features (`COURSES`, `LIBRARY`, `PDF`, `SESSIONS`, `MAP`, `ADA_FOLIO`, `Personal Compass`) never block on network availability. When refresh tokens expire or are revoked, local workspace remains readable/editable while sync pauses until re-authentication.

### 1.3 Authentication Threat Model
- **Token Theft:** Mitigated by `safeStorage` (DPAPI) + `contextIsolation: true` (renderer never sees raw tokens).
- **Session Hijacking / Stolen Device:** Mitigated by per-device enrollments, short-lived access tokens (15m), rotating refresh tokens, and "Sign out all devices" token revocation.
- **Cross-Profile Leakage:** Mitigated by physically separate SQLite files per profile.

---

## 2. Optional End-to-End Encrypted Synchronization (**DESIGNED — P4**)

- **Distinction:** HTTPS/TLS protects data *in transit* only; E2EE ensures the sync server cannot read student notes, courses, or Personal Compass data.
- **Key Hierarchy:**
  1. **User Master Key (UMK):** Derived from user passphrase via Argon2id (or held in a 24-word Recovery Key) *strictly on the client*.
  2. **Workspace Data Encryption Key (DEK):** Random 256-bit AES-GCM / XChaCha20-Poly1305 key wrapped by UMK and stored in Windows `safeStorage`.
  3. **Encrypted Payloads:** Note bodies, Personal Compass JSON, session messages, and metadata blobs are encrypted client-side before upload. Server stores only `account_id`, `device_id`, `entity_id`, `lamport_clock`, `tombstone`, and `ciphertext`.
- **Conflict & Deletion:** Versioned change log (`entity_id`, `revision`, `updated_at`, `deleted_at` tombstones). Conflicts create an explicit conflict copy rather than silently overwriting student notes.
- **Local-to-Cloud Linking:** Requires pre-conversion `VACUUM INTO` backup, preview of records to link, deduplication by SHA-256/UUID, and explicit user opt-in before any file/record leaves the device.
