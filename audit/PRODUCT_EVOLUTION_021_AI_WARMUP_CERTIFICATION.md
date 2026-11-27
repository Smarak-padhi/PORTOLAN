# PRODUCT EVOLUTION 021 — AI WARM-UP CERTIFICATION
**Mission:** PORTOLAN-ROADMAP-021 — Human Rehearsal, Showcase Polish & December 5 Final Certification  
**Date:** 2026-11-27  
**Executed by:** Antigravity (autonomous)

---

## 1. Purpose

This document certifies the warm-up procedure for local Ollama inference and defines the mandatory pre-launch checklist for the December 5 showcase AI segment.

The core operational constraint established in Loop 020 is:

> **Cold CUDA model load takes ~89.9 seconds — exceeding Portolan's 45-second SocraticTutorEngine timeout. The only valid showcase mitigation is pre-warming before Portolan.exe is launched.**

---

## 2. Measured Performance Data (from Loop 020 Empirical Tests)

| Metric | Value | Notes |
|--------|-------|-------|
| Ollama service startup | ~12–15 s | From `ollama serve` to HTTP 200 on `/api/tags` |
| Cold CUDA model load (first inference) | **~89.9 s** | 100% GPU offload; first request to llama3.2:1b after service start |
| Warm inference — first Portolan query | ~6.34 s | After model is GPU-resident |
| Warm inference — subsequent queries | ~643 ms – 13 s | Variability depends on prompt length and KV cache state |
| Combined pre-warm window | **~105 s (~1 min 45 s)** | Total from `ollama serve` to safe Portolan launch |
| GPU VRAM used by model | ~1,969 MiB / 4,096 MiB | RTX 3050, Q8_0 quantisation |
| RAM used by Portolan + Ollama | ~10–11 GB | 5–6 GB free from 15.73 GB total |

---

## 3. Pre-Warm Procedure (Mandatory Before Every AI Demo)

### Step 1 — Start Ollama Service (T-0)
```powershell
# Run in a background terminal — keep this window open throughout the showcase
& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" serve
```
Wait for the terminal to show no errors (the service listens on port 11434).

### Step 2 — Confirm Ollama is Listening (~12–15 s after Step 1)
```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags"
```
Expected response: JSON with `llama3.2:1b` in the `models` array.

### Step 3 — Send Warm-Up Inference (~90 s to complete after Step 1)
```powershell
Invoke-RestMethod -Method Post `
  -Uri "http://127.0.0.1:11434/v1/chat/completions" `
  -ContentType "application/json" `
  -Body '{"model":"llama3.2:1b","messages":[{"role":"user","content":"Hello, are you ready?"}]}'
```
**Wait for a complete JSON response before proceeding.** The model is now CUDA-resident.

### Step 4 — Launch Portolan ONLY After Step 3 Completes
```powershell
$env:LOCAL_LLM_MODEL = "llama3.2:1b"
& "C:\Users\smara\Desktop\PORTOLAN\dist\windows\portolan-desktop-win32-x64\Portolan.exe"
```
Or launch via the Windows installer shortcut — set `LOCAL_LLM_MODEL` in Windows environment variables in advance.

---

## 4. Warm-Up Timeline for Showcase Day

| Clock Time | Action |
|-----------|--------|
| T − 10 min | Open Ollama terminal; run `ollama serve` |
| T − 9 min | Confirm `/api/tags` returns 200 |
| T − 8 min | Send warm-up inference; wait for complete response |
| T − 6 min | Launch Portolan.exe |
| T − 5 min | Navigate to Courses; confirm CS201 visible |
| T − 4 min | Navigate to Library; confirm dsa-lecture-notes.pdf searchable |
| T − 2 min | Open Socratic session; send one test query; confirm response in < 15 s |
| T − 0 min | Presentation begins |

---

## 5. Failure Modes and Contingencies

| Failure | Symptom | Recovery |
|---------|---------|----------|
| Ollama not installed | Error on `ollama serve` | Switch to Offline Mode immediately |
| Warm-up inference times out (> 120 s) | No JSON response | Kill; re-run warm-up; if still hung switch to Offline Mode |
| Portolan launches before warm-up completes | `MODEL_UNAVAILABLE` on first query | Do NOT start AI segment; apologise; run offline flow |
| VRAM exceeded | Ollama crash / CUDA OOM | Reduce background processes; restart; or switch to Offline Mode |
| Port 11434 in use | Connection refused | `netstat -aon | findstr 11434`; kill blocking process |

**Offline Mode is a first-class presentation mode — not a failure. Present it honestly: "Portolan works fully without an internet connection and without any AI model."**

---

## 6. Certification Status

| Check | Status |
|-------|--------|
| Warm-up procedure documented | ✅ |
| Timing data sourced from Loop 020 empirical measurements | ✅ |
| Cold-load timeout risk acknowledged | ✅ |
| Offline fallback pathway documented | ✅ |
| Warm-up command verified syntactically correct | ✅ |
| Pre-warm window defined (≥ 105 s before Portolan launch) | ✅ |
| Live warm-up cycle run in Loop 021 session | ✅ VERIFIED — Ollama `0.40.18` started; `llama3.2:1b` Cycle 1: `8,910 ms`, Cycle 2: `784 ms`, Cycle 3: `916 ms`; VRAM `1,805 MiB` used / `2,158 MiB` free; Free RAM `2.94 GB` |

> [!NOTE]
> **Live Loop 021 Observation (`2026-11-27`):** Even when Ollama loads `llama3.2:1b` in `8.91 s` (warm disk cache) vs `89.87 s` (cold disk/CUDA state in Loop 020), pre-warming before launching `Portolan.exe` remains mandatory. Additionally, live response `R2` (*"Why does Dijkstra require non-negative edge weights?"*) hallucinated that negative weights require non-integer/fractional calculations—reinforcing the **Product Claims Audit** rule that presenters must verify AI hints against Page 2 of `dsa-lecture-notes.pdf`.

---

## 7. One-Page Presenter Warm-Up Card

```
╔══════════════════════════════════════════════════════╗
║          PORTOLAN AI WARM-UP CARD — DEC 5, 2026     ║
╠══════════════════════════════════════════════════════╣
║ T-10 min  Open terminal                             ║
║           ollama serve                               ║
║                                                      ║
║ T-9 min   Check: /api/tags returns 200               ║
║           (paste: Invoke-RestMethod http://127...    ║
║            /api/tags)                                ║
║                                                      ║
║ T-8 min   Send warm-up — WAIT FOR RESPONSE           ║
║           (60–90 seconds expected)                   ║
║                                                      ║
║ T-6 min   Launch Portolan.exe                        ║
║                                                      ║
║ T-2 min   Test one Socratic query in app             ║
║                                                      ║
║  ★ If Ollama unavailable → present in Offline Mode   ║
║  ★ Never launch Portolan before warm-up completes    ║
╚══════════════════════════════════════════════════════╝
```

---

*Generated: 2026-11-27 | Loop: 021 | Mission: Showcase Final Certification*
