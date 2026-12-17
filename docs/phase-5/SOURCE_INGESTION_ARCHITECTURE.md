# Source Ingestion Architecture

## Components
- **`apps/desktop/src/radar/urlSecurity.ts`:** `validatePublicUrl` and `safeFetchPublicUrl` enforce `http:`/`https:`, port `80`/`443`, no credentials, hostname blocklist (`localhost`, `.local`, `.internal`, `metadata.google.internal`), DNS resolution via `dns.promises.lookup`, private/loopback/link-local/multicast/CGNAT/IPv6-ULA/IPv4-mapped-IPv6 blocking (`isPublicIpAddress`), redirect hop revalidation (max 3), 12 s timeout, and 2 MB body cap.
- **`apps/desktop/src/radar/sourceAdapters.ts`:** `RadarIngestionManager` orchestrates `syncSource` and `syncAllEnabledSources` with `AbortSignal` cancellation, per-source `rateLimitMs`, conditional `ETag` / `If-Modified-Since` headers, exponential backoff, and source-level `try/catch` isolation so one failing source records `ERROR` without affecting other sources or cached opportunities.
- **`apps/desktop/src/radar/radarStorage.ts`:** `SqliteRadarStorage` persists `radar_opportunities`, `radar_sources`, `radar_applications`, `radar_change_log`, `radar_hackathon_workspaces`, and `radar_roadmaps` inside the active profile's SQLite database.
- **`apps/desktop/src/main/ipc/radarIpc.ts`:** Exposes 18 `portolan:radar:*` IPC channels, all guarded by `assertSender`, payload validation, and `activeSyncController` cancellation.
