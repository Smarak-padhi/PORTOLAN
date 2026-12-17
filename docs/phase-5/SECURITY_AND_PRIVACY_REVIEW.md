# Security & Privacy Review (Phase 5)

## Threat Surface & Implemented Controls
1. **SSRF & DNS Rebinding (`apps/desktop/src/radar/urlSecurity.ts`):**
   - `validatePublicUrl` restricts schemes to `http:`/`https:`, ports to `80`/`443`, rejects embedded credentials, blocks `localhost`/`.local`/`.internal`/`metadata.google.internal`, and checks `dns.promises.lookup` results via `isPublicIpAddress`.
   - `isPublicIpAddress` (hardened in `323a287`) blocks IPv4 private/loopback/link-local/multicast/CGNAT (`100.64.0.0/10`)/reserved ranges **and** IPv6 loopback (`::1`), unspecified (`::`), ULA (`fc00::/7`), link-local (`fe80::/10`), multicast (`ff00::/8`), and IPv4-mapped IPv6 (`::ffff:x.x.x.x`).
   - `safeFetchPublicUrl` disables automatic redirects (`redirect: 'manual'`), revalidates each redirect hop (max `3`), enforces a `12_000 ms` timeout, and caps body reads at `2 MB`.
2. **IPC & Renderer Isolation (`apps/desktop/src/main/ipc/radarIpc.ts`):**
   - All 18 `portolan:radar:*` channels validate caller `WebContents` via `assertSender`.
   - `save-source` runs `validatePublicUrl` before persisting; `update-application` validates `ApplicationStatus` against `VALID_APPLICATION_STATUSES` and enforces `USER_CONFIRMATION_REQUIRED` for `APPLIED`.
   - `apps/desktop/src/main/index.ts` guards `gravitas:vault-list-subjects`, `gravitas:voice-ptt-status`, and `gravitas:study-guardian-op` when `PORTOLAN_ENABLE_KERNEL !== '1'`, eliminating disabled-kernel startup stderr noise.
3. **Profile Isolation & Offline-First Privacy:**
   - All 6 Radar SQLite tables reside inside the active profile's database (`SqliteRadarStorage`). Switching profiles isolates opportunities, sources, applications, change logs, hackathon workspaces, and roadmaps.
   - Zero silent cloud egress; network requests occur only on explicit user-triggered `radarSyncSources` to user-configured public URLs.
