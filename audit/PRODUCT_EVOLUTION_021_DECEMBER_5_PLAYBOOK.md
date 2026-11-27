# Portolan — Product Evolution 021: December 5, 2026 Operational Playbook

**Mission:** `PORTOLAN-ROADMAP-021`  
**Showcase Date:** December 5, 2026  
**Audience:** College faculty and students  
**Hard Time Budget:** 9:00 presentation (10:00 maximum)

---

## 1. Day-Before Checklist (December 4, 2026)

- [ ] Confirm `dist/windows/portolan-desktop-win32-x64/Portolan.exe` launches cleanly on the showcase laptop.
- [ ] Confirm Ollama `0.40.18` and `llama3.2:1b` (`1.3 GB`) are present locally (`ollama list`).
- [ ] Confirm the `Showcase2026` profile has `CS201 — Data Structures & Algorithms`, `dsa-lecture-notes.pdf`, `dsa-syllabus.md`, `dijkstra.ts`, and `"Dijkstra Greedy Invariant Synthesis"` in Study Folio.
- [ ] Verify a clean backup `.db` + `-manifest.json` pair exists for `Showcase2026` in case a reset is needed.
- [ ] Complete **1 timed spoken run in Mode A (AI-Enabled)** and **1 timed spoken run in Mode B (Offline)** (target `8:00–9:30`).
- [ ] Charge laptop to 100% and pack power adapter + HDMI/USB-C display dongle.

---

## 2. 30 Minutes Before Stage

- [ ] Close heavy background apps (browsers with many tabs, IDEs, updaters) so free RAM is `>= 4 GB` and VRAM is clear.
- [ ] Connect projector/display and set Windows display mode (Duplicate or Extended) and readable scaling.
- [ ] Open a PowerShell terminal and start Ollama:
  ```powershell
  & "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" serve
  ```
- [ ] Verify `http://127.0.0.1:11434/api/tags` returns `llama3.2:1b`.

---

## 3. 5–10 Minutes Before Stage (Pre-Warm Window)

- [ ] Run the mandatory warm-up inference and **wait for the complete JSON reply** (`10–90 s`):
  ```powershell
  Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:11434/v1/chat/completions" -ContentType "application/json" -Body '{"model":"llama3.2:1b","messages":[{"role":"user","content":"Hello, are you ready?"}]}'
  ```
- [ ] Launch `Portolan.exe` with `LOCAL_LLM_MODEL=llama3.2:1b`.
- [ ] Confirm active profile is `Showcase2026` and `CS201` is visible.
- [ ] Run **1 test Socratic query** in `CS201` and confirm reply arrives in `< 15 s`.
- [ ] If Ollama fails or takes `> 45 s`, switch immediately to **Mode B (Offline)** — do not debug on stage.

---

## 4. During the Presentation (9:00)

- Follow [PRODUCT_EVOLUTION_021_FINAL_PRESENTATION_SCRIPT.md](file:///C:/Users/smara/Desktop/PORTOLAN/audit/PRODUCT_EVOLUTION_021_FINAL_PRESENTATION_SCRIPT.md).
- Keep a visible timer running (`0:00` → `9:00`).
- **Critical Honesty Rules:**
  - Do **not** mention SQLite, IPC, Electron, or internal schemas.
  - Do **not** claim AI is always right; verify any Dijkstra hint against Page 2 of `dsa-lecture-notes.pdf`.
  - Do **not** claim automatic AI page citations (`citations[]` is empty) or shipping cloud sync.
- If any AI call stalls `> 15 s`, pivot immediately to **Mode B** ("offline-first resilience") and move to **Study Folio**.

---

## 5. After the Presentation (Q&A & Teardown)

- Answer faculty/student questions honestly using the [PRODUCT_EVOLUTION_021_PRODUCT_CLAIMS_AUDIT.md](file:///C:/Users/smara/Desktop/PORTOLAN/audit/PRODUCT_EVOLUTION_021_PRODUCT_CLAIMS_AUDIT.md) boundaries:
  - *Local-first & privacy:* verified today.
  - *1B local model limits:* acknowledged openly; model is swappable via `LOCAL_LLM_MODEL`.
  - *Cloud sync / Workspace Intelligence:* future roadmap only.
- Close `Portolan.exe` cleanly and stop `ollama.exe` after Q&A.
