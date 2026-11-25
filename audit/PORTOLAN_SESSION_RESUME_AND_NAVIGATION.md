# Portolan — Session Resume & Cross-Application Navigation

**Mission ID:** `PORTOLAN-ROADMAP-009`  
**Phase:** 7 (Session Resume & Cross-Application Navigation)  
**Date:** 2026-11-25  
**Author:** Antigravity  
**Status:** SPECIFIED & IMPLEMENTED  

---

## 1. Resume Learning Integration

Portolan's **Resume Learning** dashboard is designed to help students quickly re-orient themselves upon starting a study block.

Prior to Work Loop 010, `recent_learning_activity` tracked documents, notes, courses, and map places. In Loop 010, **Learning Sessions** are elevated to first-class resumable entities (`activity_type = 'SESSION'`).

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ RESUME LEARNING BANNER                                                      │
├─────────────────────────────────────────────────────────────────────────────┤
│ 💡 ACTIVE LEARNING SESSION                                                  │
│ CS 170: Algorithms — "Master Theorem Recurrence Cases" (Mode: Concept)      │
│ Last activity: 10 mins ago • 4 dialogue turns • 1 note saved                │
│                                                                             │
│ [▶ Resume Session]   [📖 Open Cited PDF (p. 4)]   [📁 Go to Course]        │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Cross-Application Navigation Mesh

When a student is inside a Learning Session, every referenced entity serves as an active portal into Portolan's surrounding knowledge spaces:

```
                  ┌──────────────────────────────┐
                  │   LEARNING SESSION VIEW      │
                  └──────────────┬───────────────┘
                                 │
         ┌───────────────────────┼───────────────────────┐
         ▼                       ▼                       ▼
┌──────────────────┐   ┌──────────────────┐   ┌──────────────────┐
│ Course Hub       │   │ Embedded PDF     │   │ Study Folio      │
│ & Assignment     │   │ Reader           │   │ & Personal Notes │
│ Breakdown View   │   │ (Exact Page)     │   │ (`ideas_vault`)  │
└──────────────────┘   └──────────────────┘   └──────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 ▼
                  ┌──────────────────────────────┐
                  │ Cartographic Knowledge Map   │
                  │ (Accepted Rhumb Lines)       │
                  └──────────────────────────────┘
```

1. **Direct PDF Reader Navigation:** Clicking any citation badge (e.g. `[lec02.pdf, p. 4]`) immediately launches or focuses the embedded PDF reader on the cited page with highlighting enabled.
2. **Course Workspace Context:** Clicking the course header navigates directly to the Course Workspace.
3. **Study Folio Notes Portal:** Clicking any saved note chip opens the personal study note in the Study Folio.
4. **Knowledge Map Exploration:** If a session originated from a discovered topic or place on the map, clicking the map button navigates directly to the cartographic coordinates with origin indicators.

---

## 3. Application Restart & Fault Resilience

1. **Zero State Evaporation:** All messages, anchors, and references are written to SQLite WAL during every turn. Closing the browser window, closing Electron, or restarting the PC preserves 100% of the session.
2. **Missing Source Tolerance:** If an underlying PDF is moved or deleted on disk, the session does not crash or corrupt. The UI displays an honest warning badge (`[Source File Unavailable]`) while keeping all dialogue, citations, and notes accessible.
3. **Tombstone Semantics:** Archiving a session retains all historical turns for longitudinal review.
