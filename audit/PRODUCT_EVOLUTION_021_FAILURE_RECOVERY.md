# Portolan — Product Evolution 021: Failure Recovery & Presenter Card

**Mission:** `PORTOLAN-ROADMAP-021`  
**Date:** 2026-11-27  
**Target Binary:** `dist/windows/portolan-desktop-win32-x64/Portolan.exe`

---

## 1. Three-Level Recovery Framework

| Level | Trigger | Target Recovery Time | Presenter Action |
| :---: | :--- | :---: | :--- |
| **Level 1** | Minor UI stall, wrong profile, or search miss | **< 15 s** | Switch back to `Showcase2026` / `ShowcaseAI`, re-run `"Dijkstra"` search, or relaunch `Portolan.exe` (`~3.2–5.8 s`). |
| **Level 2** | Single segment fails (e.g., PDF viewer lag or Map sparse) | **< 5 s** | Skip to the next segment (`Study Folio` or `Courses`) using pre-saved `CS201` artifacts; do not debug live. |
| **Level 3** | Ollama unavailable, slow (`> 15 s`), or CUDA OOM | **0 s** | Pivot immediately to **Mode B (Offline)** — frame `MODEL_UNAVAILABLE` as honest local-first resilience and show `Study Folio`. |

---

## 2. 10-Scenario Failure Matrix

| # | Scenario | Observed Behavior (Loops 019–021) | Recovery Action | Data Safe? |
| :---: | :--- | :--- | :--- | :---: |
| **1** | App fails to launch / hangs | Relaunches cleanly in `1.7–5.8 s` | Close / `taskkill /F /IM Portolan.exe` and relaunch | ✅ Yes |
| **2** | Invalid profile / path traversal | `switchLocalProfile('../escape')` rejected (`invalidRejected: true`, Loop 021) | Select `ShowcaseAI` / `Showcase2026` from Profile Switcher | ✅ Yes |
| **3** | PDF fails to open | `readDocumentBinary` returns structured error without crash (Loop 019) | Open pre-indexed `dsa-lecture-notes.pdf` in `CS201` | ✅ Yes |
| **4** | PDF search returns 0 hits | Returns empty cleanly without UI error (Loop 019) | Search `"Dijkstra"` or `"greedy"` in `CS201` | ✅ Yes |
| **5** | Empty profile selected (`default`) | `defaultCoursesCount: 0` renders cleanly (Loop 021) | Switch back to `ShowcaseAI` / `Showcase2026` | ✅ Yes |
| **6** | Ollama stopped / unreachable | Returns `MODEL_UNAVAILABLE` without crash (Loop 020) | Acknowledge offline boundary; pivot to `Study Folio` | ✅ Yes |
| **7** | Cold AI load exceeds `45 s` timeout | `SocraticTutorEngine` times out cleanly; UI stays responsive | Pre-warm before stage; if hit on stage, pivot to Mode B | ✅ Yes |
| **8** | AI gives inaccurate CS answer | Observed in Loop 020 (`G5`, `D4`, `S2`) & Loop 021 (`R2`) | Verify aloud against Page 2 of `dsa-lecture-notes.pdf` | ✅ Yes |
| **9** | KernelHost process killed | Status goes `OFFLINE`; relaunch recovers `READY` in `1.7 s` (Loop 019) | Close and relaunch `Portolan.exe` | ✅ Yes |
| **10** | Tampered backup file | `restoreDatabase` rejects 1-byte flip with SHA-256 mismatch (Loop 019) | Restore from verified un-tampered `.db` + `-manifest.json` | ✅ Yes |

---

## 3. Compact Pocket Recovery Card

```
┌──────────────────────────────────────────────────────────┐
│            PORTOLAN — POCKET RECOVERY CARD               │
├──────────────────────────────────────────────────────────┤
│ 1. AI slow (>15s) or down? → Pivot to Mode B (Offline)   │
│    "Portolan never fakes an answer when offline."        │
│    Move straight to Study Folio.                         │
│ 2. Wrong profile / empty screen? → Switch to ShowcaseAI  │
│ 3. App frozen? → Close & relaunch Portolan.exe (~5s)     │
│ 4. AI says something off? → Check Page 2 of PDF aloud    │
│    (Great moment to show human-in-the-loop verification) │
│ GOLDEN RULE: Never debug a terminal on stage.            │
└──────────────────────────────────────────────────────────┘
```
