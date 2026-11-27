# Portolan — Product Evolution 021: Showcase Environment Audit

**Mission:** `PORTOLAN-ROADMAP-021`  
**Date:** 2026-11-27  
**Target Binary:** `dist/windows/portolan-desktop-win32-x64/Portolan.exe`  
**Disposable Data Root:** `%TEMP%\portolan-021-data` (cloned from Loop 020 `ShowcaseAI` snapshot; `%APPDATA%\Portolan` untouched)

---

## 1. Environment Verification Results

| Check | Status | Observed Evidence |
| :--- | :---: | :--- |
| **Packaged App Launch** | ✅ PASS | `Portolan.exe` booted in `5,750 ms` (`healthStatus: "READY"`) with `PORTOLAN_DATA_ROOT=%TEMP%\portolan-021-data`. |
| **Active Showcase Profile** | ✅ PASS | `ShowcaseAI` (`2` profiles total) loaded cleanly without touching `%APPDATA%\Portolan`. |
| **`CS201` Course Visible** | ✅ PASS | `CS201 — Data Structures & Algorithms` (`1789a64e-cb97-4e21-9f9a-10782de73e5a`) present and readable. |
| **Profile Isolation** | ✅ PASS | Switching to `default` yielded `0` courses; switching back to `ShowcaseAI` restored `1` course (`CS201`). |
| **PDF Available & Searchable** | ✅ PASS *(Loop 019/020)* | `dsa-lecture-notes.pdf` (3 pages: BFS/DFS, Dijkstra non-negative weights, Kruskal/Prim MST) indexed in `CS201` with `pdf.worker.mjs` bundled. |
| **Knowledge Map & Discovery** | ✅ PASS *(Loop 019)* | CS201 concept nodes and 3-tier provenance (`source-backed`, `system-suggested`, `user-authored`) verified in 6-destination GUI run. |
| **Socratic Session & Study Folio** | ✅ PASS *(Loop 020)* | `CS201` Socratic session + `saveSessionNote` (`note_sess_6c1ea0689134`) persisted across restarts. |

---

## 2. Clean Reset Procedure for Showcase Day

```powershell
Remove-Item -Recurse -Force "$env:TEMP\portolan-021-data" -ErrorAction SilentlyContinue
Copy-Item -Recurse "$env:TEMP\portolan-020-ai-data" "$env:TEMP\portolan-021-data"
node -e "const fs=require('fs'), p=process.env.TEMP+'\\portolan-021-data\\profiles.json'; fs.writeFileSync(p, fs.readFileSync(p,'utf8').replaceAll('portolan-020-ai-data','portolan-021-data'), 'utf8');"
$env:PORTOLAN_DATA_ROOT = "$env:TEMP\portolan-021-data"
$env:LOCAL_LLM_MODEL = "llama3.2:1b"
& "C:\Users\smara\Desktop\PORTOLAN\dist\windows\portolan-desktop-win32-x64\Portolan.exe"
```
