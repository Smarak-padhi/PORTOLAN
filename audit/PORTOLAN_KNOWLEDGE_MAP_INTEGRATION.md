# PORTOLAN — KNOWLEDGE MAP INTEGRATION SPECIFICATION
**Mission ID:** `PORTOLAN-ROADMAP-007`  
**Phase:** 6 — Cartographic Rhumb Line Differentiation & Suggestion Exclusion  
**Status:** IMPLEMENTED & EMPIRICALLY VERIFIED  
**Date:** 2026-11-24  

---

## 1. Visual Taxonomy for Rhumb Lines

Portolan's vector knowledge map renders relational connections as navigational rhumb lines. To preserve user trust and visual clarity, the map visually distinguishes connections based on their provenance tier:

| Connection Tier | Line Style | Stroke Color | Marker End | Stroke Dasharray | Description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SOURCE_BACKED` | Solid continuous | `#3A4854` (or `#D4A373` when active) | `url(#rhumb-arrow)` | None (solid) | Directly supported by explicit PDF citations, anchors, or verified source links. |
| `SYSTEM_DERIVED` | Regular dashed | `#56B6C2` | `url(#rhumb-arrow-derived)` | `4 4` | Inferred deterministically by folder membership, course structures, or verified tags. |
| `USER_CREATED` | Fine dashed / Highlighted | `#98C379` | `url(#rhumb-arrow-user)` | `3 3` | Explicitly created or accepted by the student in the Discovery Inbox. |
| `SUGGESTED` | **EXCLUDED** | N/A | N/A | N/A | **Never displayed on the map until explicitly accepted by the student.** |

---

## 2. Unaccepted Suggestion Exclusion Invariant

A fundamental tenet of Portolan is:
> The map represents what you know, not speculative AI clutter.

- Unreviewed suggestions in `connection_suggestions` (`status = 'PENDING'`) are **strictly excluded** from `PortolanCartographicWorkspace.tsx` and the cartographic graph resolver.
- Speculative relationships remain confined to the **Discovery Inbox** until the student reviews and accepts them.
- Once accepted, a connection is promoted to `knowledge_links` with `tier = 'USER_CREATED'` and immediately becomes visible on the map with green dashed rhumb line styling (`#98C379`, `strokeDasharray="3 3"`).

---

## 3. Map Viewport Keyboard Navigation Reconciliation

During Loop 008 preflight, a keyboard shortcut collision was resolved in `App.tsx`:
- `Ctrl+P`: Reserved globally for the Universal Search Modal.
- `Ctrl+K` and `/`: Reserved within `PortolanCartographicWorkspace.tsx` for focusing the Map Viewport Filter input.
- `Ctrl+F`: Reserved within `PortolanEmbeddedPdfReader.tsx` for In-Document PDF text search.
