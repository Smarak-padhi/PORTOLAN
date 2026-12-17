# Source Compliance Registry

## Policy
Portolan Opportunity Radar ingests **only** user-configured, permitted public APIs, RSS/Atom/JSON feeds, `RadarFeedEnvelope` files, or manual entries. It **never** performs unauthorized HTML scraping, credentialed crawling, or CAPTCHA bypass.

## Approved Source Adapters (`apps/desktop/src/radar/sourceAdapters.ts`)
| Source Kind | Parser / Adapter | Mechanism | Constraints |
| :--- | :--- | :--- | :--- |
| `HACKATHON_RADAR_ENVELOPE` | `parseRadarFeedEnvelope` / `exportRadarFeedEnvelope` | Local JSON import/export (`schemaVersion: '1.0'`) | Strict schema & `http`/`https` URL validation |
| `GREENHOUSE_ATS` | `parseGreenhouseJobsResponse` | Public Greenhouse Boards JSON API | Read-only, `validatePublicUrl` + rate limit |
| `LEVER_ATS` | `parseLeverPostingsResponse` | Public Lever Postings JSON API | Read-only, `validatePublicUrl` + rate limit |
| `ASHBY_ATS` | `parseAshbyJobsResponse` | Public Ashby Job Board API | Read-only, `validatePublicUrl` + rate limit |
| `CODEFORCES_CONTEST` | `parseCodeforcesContestsResponse` | Official `https://codeforces.com/api/contest.list?gym=false` | Throttled, `BEFORE` contests prioritized |
| `RSS_ATOM_FEED` | `parseRssOrAtomFeed` | Standard public RSS 2.0 / Atom XML | Tag-stripped summaries, `http`/`https` links only |
| `MANUAL_IMPORT` | `buildManualOpportunity` | User-submitted official listing | Requires valid `http`/`https` URL |

## Operational Guardrails
- **SSRF Blocking:** `validatePublicUrl` and `safeFetchPublicUrl` reject private/loopback/link-local/CGNAT/metadata IPs and non-80/443 ports.
- **Conditional Requests & Backoff:** `RadarIngestionManager` sends `If-None-Match` (`ETag`) / `If-Modified-Since`, respects `rateLimitMs` (default `>= 1000 ms`, `60_000 ms` default), and applies exponential backoff on failures.
