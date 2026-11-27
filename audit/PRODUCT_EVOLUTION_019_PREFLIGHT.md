# Portolan — Product Evolution 019: Preflight & Baseline Reconstruction

**Mission:** `PORTOLAN-ROADMAP-019`  
**Date:** 2026-11-27  
**Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Branch:** `evolution/016-foundation`

---

## 1. Git & Repository Safety Verification

| Item | Observed Value | Expected / Policy |
| :--- | :--- | :--- |
| Active Branch | `evolution/016-foundation` | `evolution/016-foundation` |
| Starting `HEAD` | `330913b68e3e9f703ea21deb95c05c101371d023` | `330913b` |
| `main` (protected) | `4ec91e59e16effdb17595b1487276a6c8443311b` | `4ec91e5` (untouched) |
| `showcase/dec-2026-readiness` (protected) | `c80a355a50a6e219c898e1f9cae3019f6a6fc812` | `c80a355` (untouched) |
| Working Tree | `?? audit/audit.zip` (`31,563` bytes) | Preserved untouched |
| App / Package Version | `0.0.1` (`portolan` / `@portolan/desktop`) | Verified in `package.json` |

---

## 2. Existing Packaged Artifacts (`dist/windows/` & `dist-package/`)

| Artifact | Path | Size (bytes) | SHA-256 | Timestamp |
| :--- | :--- | ---: | :--- | :--- |
| `Portolan.exe` | `dist/windows/portolan-desktop-win32-x64/Portolan.exe` | `245,726,208` | `49B61A030A520FC36A4B8FA5CCE53FB4E935A7BDBBE4B80E9222F598E49CC7FA` | `1980-01-01` (Electron zip epoch) |
| `Portolan-0.0.1-win32-x64.zip` | `dist/windows/Portolan-0.0.1-win32-x64.zip` | `166,832,637` | `9052D740189B9327C1162925852D68B74DBF379F05E071D0A5F20068A872C90D` | `2026-11-27` |
| `Portolan-Setup.exe` | `dist/windows/Portolan-Setup.exe` | `166,847,488` | `80A2AAFA95CC9D2FC13D898F817174FFC0965B2051FC7407BACCD1AB418EA4F6` | `2026-11-27T11:02:45+05:30` |

---

## 3. Host Environment & Available Capabilities

- **OS:** Microsoft Windows 11 Home Single Language (`10.0.26300`)
- **Memory:** `15.73 GB` total (`2.30 GB` currently free)
- **Disk (`C:`):** `59.06 GB` free
- **GPU:** NVIDIA GeForce RTX 3050 Laptop GPU + Intel(R) UHD Graphics
- **Local User Accounts:** `smara` (active), `LENOVO`, `CodexSandboxOffline`, `CodexSandboxOnline`
- **Virtual Machines:** None (`vmconnect`, `vboxmanage`, `qemu-system-x86_64` not installed)
- **Ollama:** Not installed (`ollama` not on `PATH`, `%LOCALAPPDATA%\Programs\Ollama\ollama.exe` absent); `winget.exe` is available.
- **Pre-existing Desktop/Install State:** `%LOCALAPPDATA%\Programs\Portolan` absent; `Desktop\Portolan.lnk` and `Start Menu\Programs\Portolan.lnk` absent; `%APPDATA%\Portolan` exists (real user data — must remain untouched; all testing must use disposable `PORTOLAN_DATA_ROOT`).

---

## 4. Grill-Me Challenge & Execution Plan

1. **Interactive Installer:** `Setup.cs` auto-extracts `PortolanPayload.zip` into `%LOCALAPPDATA%\Programs\Portolan`, creates shortcuts, writes `Uninstall.cmd` + HKCU registry entry, and prompts to launch `Portolan.exe`. We will run the real `Portolan-Setup.exe` WinForms GUI with `PORTOLAN_DATA_ROOT` set to a disposable folder, capture UI state, verify reinstall + `Uninstall.cmd` cleanup, and ensure `%APPDATA%\Portolan` is never touched.
2. **Clean-User Environment:** No VM is installed; we will explicitly test whether `CodexSandboxOffline` / separate user profile can be used or honestly retain the clean-VM limitation.
3. **Local AI (`Ollama`):** Host has `2.3 GB` free RAM currently (`15.73 GB` total) and `59.06 GB` free disk. We will evaluate installing Ollama + a lightweight model (e.g. `qwen2.5:1.5b` / `llama3.2:1b`) if feasible, AND always keep the `MODEL_UNAVAILABLE` offline fallback verified.
4. **First-Time Student Review & 3 Rehearsals:** Distinguish clearly between autonomous agent-led UI/timing rehearsals and human-spoken presentation delivery.
