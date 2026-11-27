# Portolan — Product Evolution 021: Lessons Learned

**Mission:** `PORTOLAN-ROADMAP-021`  
**Date:** 2026-11-27

---

## 1. What Loop 021 Confirmed

1. **Pre-warming is non-negotiable for live AI demos.**  
   Cold model load (`~89.9 s` in Loop 020; `8.91 s` warm-disk in Loop 021) is unpredictable against Portolan's `45 s` timeout, whereas post-warm queries consistently complete in `< 1 s – 13 s`. Waiting for a real `/v1/chat/completions` JSON response before launching `Portolan.exe` eliminates stage-time cold-start risk.
2. **Small local models (`1.2B`) require explicit framing.**  
   During Loop 021 live verification, `llama3.2:1b` hallucinated that negative weights in Dijkstra require *"non-integer or fractional calculations"*. Rather than hiding this, Portolan's value proposition—**student-owned synthesis in Study Folio + source-anchored PDF verification**—is stronger when the AI is framed honestly as a fallible Socratic study partner.
3. **Offline Mode is a genuine strength, not an excuse.**  
   Because `COURSES`, `LIBRARY`, `PDF Reader`, `MAP`, `DISCOVERY`, `ADA_FOLIO`, and `Profile Isolation` run 100% locally without Ollama, Mode B is a complete, cohesive 9-minute showcase on its own.
4. **Honest certification boundaries matter.**  
   Automated Playwright/Electron runs validate software behavior, not human pacing, projector legibility, or live Q&A composure. Separating automated verification from human spoken rehearsal prevents false confidence before December 5.

---

## 2. Carry-Forward Recommendations (Post-Showcase)

- **UI Warm-Up Indicator:** Future builds should surface a non-blocking `"Warming local model..."` state or configurable timeout for cold local inference.
- **Source Citation Grounding:** Future RAG/citation work should populate `citations[]` with real chunk/page references so Socratic replies link directly into the PDF reader.
- **Human Rehearsal Completion:** Complete the 3 spoken rehearsals on the target showcase laptop before December 5.
