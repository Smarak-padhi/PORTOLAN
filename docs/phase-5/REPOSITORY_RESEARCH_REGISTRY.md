# Repository & Reference Research Registry (Phase 5)

| Reference / Artifact | Role in Phase 5 | Integration Status |
| :--- | :--- | :--- |
| `HACKATHON RADAR` (`docs/hackathon-radar-backup`) | `RadarFeedEnvelope` v1.0 contract, `validate_public_url` SSRF rules, deduplication semantics | Ported cleanly into `@portolan/domain` & `@portolan/desktop`; original repo untouched |
| Greenhouse Public Job Board API | Approved public ATS source (`GREENHOUSE_ATS`) | `parseGreenhouseJobsResponse` in `apps/desktop/src/radar/sourceAdapters.ts` |
| Lever Postings Public API | Approved public ATS source (`LEVER_ATS`) | `parseLeverPostingsResponse` in `apps/desktop/src/radar/sourceAdapters.ts` |
| Ashby Public Job Board API | Approved public ATS source (`ASHBY_ATS`) | `parseAshbyJobsResponse` in `apps/desktop/src/radar/sourceAdapters.ts` |
| Codeforces Official API (`contest.list`) | Approved competitive programming contest feed (`CODEFORCES_API`) | `parseCodeforcesContestsResponse` in `apps/desktop/src/radar/sourceAdapters.ts` |
| RFC 5545 iCalendar | Standard calendar export for application deadlines | `generateIcsCalendarEvent` in `packages/domain/src/radar/readiness.ts` |
