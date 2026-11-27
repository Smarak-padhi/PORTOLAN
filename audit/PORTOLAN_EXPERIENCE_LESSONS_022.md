# PORTOLAN — EXPERIENCE EVOLUTION 022 LESSONS LEARNED

**Mission:** `PORTOLAN-EXPERIENCE-022`  
**Date:** 2026-11-27

---

## 1. Key Lessons

1. **Screenshot-driven audits catch defects code reading misses.**  
   Visual inspection of Vellum light mode (`08_vellum_courses.png`) immediately exposed unreadable black-on-dark top-bar controls and low-contrast sienna buttons that passed every automated unit test.
2. **Theme tokens must include foreground contrast pairs (`textOnAccent`).**  
   Hardcoding `#0B0D0F` on `accentBrass` works in Slate (`#D4A373`) but fails contrast in Vellum (`#9E542C`). Pairing every accent background token with an explicit `textOnAccent` token prevents theme regressions.
3. **Internal engineering vocabulary leaks erode student trust.**  
   Terms like `Save WAL`, `FTS5 Local Index`, `Filesystem sovereignty`, and `COURSE_DOC` belong in architecture docs, not student-facing buttons and cards.
4. **Floating `position: absolute` pills collide with dense workspaces.**  
   Docking the profile trigger into the top utility bar eliminated overlap with the `Ask` button in `SESSIONS` without sacrificing discoverability.
