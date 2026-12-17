# Portolan Phase 3 — External Platform Integrations

## Policy & Provenance
Portolan **never** scrapes restricted question banks, extracts browser cookies, or bypasses platform restrictions. Every external entry records `provenanceOrigin`:
- `USER_IMPORTED`: Manually saved HTTPS deep-links, notes, and user-pasted solutions.
- `OFFICIAL_CODEFORCES_API`: Public submissions fetched via `https://codeforces.com/api/user.status` on explicit user click.

## Platform Support Matrix
| Platform | Method | Restrictions / Notes |
|---|---|---|
| **Codeforces** | Official REST API (`fetchCodeforcesSubmissions`) + Manual Deep-Link | Throttled to <= 1 request per 2.1s; HTTPS-only; no auth cookies. |
| **LeetCode** | Manual Deep-Link & Solution Import | No official public problem-bank API; self-reported status kept separate from `SqliteEvidenceStorage`. |
| **AtCoder** | Manual Deep-Link (Kenkoooo public metadata compatible) | HTTPS host allowlist (`atcoder.jp`, `kenkoooo.com`). |
| **CSES** | Manual Deep-Link & Solution Import | HTTPS host allowlist (`cses.fi`). |
| **NeetCode** | Manual Deep-Link & Solution Import | HTTPS host allowlist (`neetcode.io`). |
| **takeUforward** | Manual Deep-Link & Solution Import | HTTPS host allowlist (`takeuforward.org`). |

## Security Validation (`validateExternalProblemUrl`)
Rejects non-HTTPS URLs (`INSECURE_URL`) and mismatched platform hostnames (`HOST_MISMATCH`). Verified in `apps/desktop/src/dsa/__tests__/dsaStorageAndExternal.test.ts` and live Electron CDP.
