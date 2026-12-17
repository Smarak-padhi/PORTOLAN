# Application Tracking Architecture

## Explicit User-Confirmed Lifecycle
Application states (`ApplicationStatus`) span `DISCOVERED`, `SAVED`, `CONSIDERING`, `PREPARING`, `APPLIED`, `INTERVIEWING`, `ACCEPTED`, `REJECTED`, `WITHDRAWN`, `EXPIRED`, and `ARCHIVED`.

## Invariants (`apps/desktop/src/main/ipc/radarIpc.ts`)
1. **No Auto-Submit & No Silent `APPLIED`:** `portolan:radar:update-application` rejects transitions to `APPLIED` with `USER_CONFIRMATION_REQUIRED` unless `confirmedByUser === true` (or already confirmed).
2. **Audit Trail (`statusHistory`):** Every status change appends an `ApplicationStatusTransition` (`from`, `to`, `changedAt`, `confirmedByUser`) stored in `radar_applications`.
3. **Validation:** Invalid `ApplicationStatus` strings are rejected fail-closed with `INVALID_PAYLOAD`.
4. **RFC 5545 Calendar Export (`generateIcsCalendarEvent`):** `portolan:radar:export-ics` generates a standards-compliant `VCALENDAR` / `VEVENT` string with deterministic `UID`, `DTSTART`/`DTEND` from effective deadline (`customDeadlineIso ?? deadlineIso`), `SUMMARY`, and `URL` for local calendar import.
