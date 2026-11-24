# PORTOLAN — STUDENT-CONTROLLED DISCOVERY INBOX SPECIFICATION
**Mission ID:** `PORTOLAN-ROADMAP-007`  
**Phase:** 4 — Student Review Inbox & Evidence Inspection  
**Status:** IMPLEMENTED & EMPIRICALLY VERIFIED  
**Date:** 2026-11-24  

---

## 1. User Experience Overview

The **Discovery Inbox** (`DiscoveryInboxView.tsx`) serves as the central hub where students review, inspect, accept, or dismiss relationship suggestions and explore cross-course concepts.

### Surface Placement
- Accessed via the 44px Instrument Spine (`#spine-nav-discovery`, Constellation icon).
- Linked directly from the **Resume Learning Banner** quick pill.
- Renders full-height in the main workspace surface without cluttering the cartographic knowledge map.

---

## 2. Tab Navigation Structure

The Discovery Inbox features four tab views:

1. **Suggestions Inbox (`SUGGESTIONS`):** Displays pending unreviewed connection candidates.
   - Shows source badge, target badge, confidence score percentage badge, and transparent human-readable explanation.
   - Card actions:
     - **"Accept Connection":** Promotes candidate to permanent `USER_CREATED` knowledge link.
     - **"Dismiss":** Marks candidate as `DISMISSED`, permanently removing it from the inbox.
     - **"Inspect Evidence":** Opens slide-over drawer showing detailed occurrences, page numbers, and excerpts.
2. **Accepted Connections (`ACCEPTED`):** History of accepted connections with timestamps and target links.
3. **Cross-Course Concepts (`CROSS_COURSE`):** Topics appearing across multiple courses with course pills and occurrence counts.
4. **Discovered Topics (`TOPICS`):** Filterable catalog of all extracted academic concepts categorized by `CONCEPT`, `ACRONYM`, `THEOREM`, `METHOD`.

---

## 3. Grounded Evidence Drawer

When inspecting evidence for a suggestion or topic:
- Displays source document title and course badge.
- Shows exact page number (e.g. `Page 14`).
- Renders verbatim textual excerpt from the source chunk.
- Provides a direct **"Open Page in PDF Reader"** action button that jumps directly to the cited page inside Portolan's embedded PDF viewer without loss of context.

---

## 4. Review Lifecycle & State Transition

```mermaid
stateDiagram-v2
    [*] --> PENDING: Inferred by Connection Engine
    PENDING --> ACCEPTED: Student clicks "Accept"
    PENDING --> DISMISSED: Student clicks "Dismiss"
    ACCEPTED --> USER_CREATED_LINK: Injected into knowledge_links
    DISMISSED --> SUPPRESSED: Retained in DB (never resurfaces)
```

- When **Accepted**, the record is updated in `connection_suggestions` (`status = 'ACCEPTED'`), and inserted into `knowledge_links` with `tier = 'USER_CREATED'`. The connection appears on the Knowledge Map with highlighted user-created rhumb line styling.
- When **Dismissed**, the record is updated in `connection_suggestions` (`status = 'DISMISSED'`, `reviewed_at = <ISO>`). Future discovery scans check `isSuggestionDismissed` and discard matching pairs.
