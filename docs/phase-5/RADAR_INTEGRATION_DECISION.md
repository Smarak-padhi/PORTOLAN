# Radar Integration Decision

## Decision
Port `HACKATHON RADAR`'s core contracts and SSRF security model natively into Portolan's `@portolan/domain` (`packages/domain/src/radar/`) and `@portolan/desktop` (`apps/desktop/src/radar/`), while preserving **full bidirectional `RadarFeedEnvelope` v1.0 compatibility** (`parseRadarFeedEnvelope` / `exportRadarFeedEnvelope`).

## Rationale
1. **Zero-Dependency Domain Purity:** Keeping `packages/domain/src/radar/` pure TypeScript enables deterministic matching, deduplication, readiness assessment, and reverse roadmapping with zero Electron, SQLite, or Python runtime coupling.
2. **Profile-Scoped SQLite Isolation:** Storing opportunities, sources, applications, change logs, hackathon workspaces, and roadmaps in `SqliteRadarStorage` inside the active profile's SQLite database guarantees offline-first caching and strict cross-profile isolation.
3. **Additive Security Hardening:** Porting `validate_public_url` to `apps/desktop/src/radar/urlSecurity.ts` adds Node `dns.promises` resolution checking, IPv6 ULA/link-local/IPv4-mapped IPv6 blocking (hardened in `323a287`), hop-by-hop redirect revalidation (max 3), and 2 MB response size caps.
4. **Non-Invasive:** Leaves `HACKATHON RADAR` untouched while allowing seamless JSON feed exchange.
