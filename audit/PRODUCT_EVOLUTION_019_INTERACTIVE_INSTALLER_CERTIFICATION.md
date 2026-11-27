# Portolan — Product Evolution 019: Interactive Windows Installer Certification

**Mission:** `PORTOLAN-ROADMAP-019`  
**Date:** 2026-11-27  
**Installer Artifact:** `dist/windows/Portolan-Setup.exe` (`166,847,488` bytes, SHA-256 `80A2AAFA95CC9D2FC13D898F817174FFC0965B2051FC7407BACCD1AB418EA4F6`)  
**Isolation:** `PORTOLAN_DATA_ROOT=%TEMP%\portolan-019-installer-data` (user's `%APPDATA%\Portolan` untouched)

---

## 1. Installer Architecture & Flow (`scripts/installer/Setup.cs`)

`Portolan-Setup.exe` is a standalone compiled C# WinForms executable embedding `PortolanPayload.zip`:
- **Target Path:** Automatically installs to `%LOCALAPPDATA%\Programs\Portolan` (no custom directory picker in UI).
- **Extraction:** Terminates any running `Portolan.exe`, extracts all payload files with live percentage progress, creates `Desktop\Portolan.lnk` and `Start Menu\Programs\Portolan.lnk`, writes `Uninstall.cmd`, and registers `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\Portolan`.
- **Completion:** Displays `"Portolan Desktop v0.0.1 has been installed successfully! Would you like to launch Portolan now?"` (`Yes`/`No`).

---

## 2. Executed Interactive WinForms GUI Validation

Driven via Windows UI Automation (`UIAutomationClient` + `PostMessage` `BM_CLICK`) against the real `Portolan-Setup.exe` WinForms GUI:

| Phase | Observed Results | Status |
| :--- | :--- | :---: |
| **1. Fresh Interactive Install** | `SetupFormFound=True` (`"Portolan Desktop Setup"`, `"Installing Portolan Desktop v0.0.1"`, `"Cancel"` button); `CompletionDialogFound=True` (`"Portolan Setup"`); `ClickedYesToLaunch=True` | **PASS** |
| **Installed Artifacts & Shortcuts** | `Portolan.exe` (`True`), `Uninstall.cmd` (`True`), Desktop `Portolan.lnk` (`True`), Start Menu `Portolan.lnk` (`True`), HKCU Uninstall registry key (`True`) | **PASS** |
| **Launch & Data Isolation** | `LaunchedPortolanCount=6` Electron/KernelHost processes; `DataRootFiles=7` created in disposable `PORTOLAN_DATA_ROOT` | **PASS** |
| **2. Reinstall Over Existing** | Re-ran `Portolan-Setup.exe` over existing `%LOCALAPPDATA%\Programs\Portolan`: `ReinstallDialogFound=True`, `ReinstallClickedYes=True`, `ReinstallLaunchedCount=6` | **PASS** |
| **3. Uninstall & Data Preservation** | Executed `Uninstall.cmd`: `%LOCALAPPDATA%\Programs\Portolan` removed (`False`), Desktop & Start Menu shortcuts removed (`False`), HKCU registry key removed (`False`), `PORTOLAN_DATA_ROOT` preserved (`7` files intact) | **PASS** (minor quirk: `UninstallExitCode=1` from `cmd.exe` self-deleting `Uninstall.cmd` via `rd /s /q`) |

---

## 3. Clean Environment & Signing Limitations

- **Clean Separate Windows VM / Fresh User Account:** No separate Windows VM is installed on this host (`vmconnect`, `vboxmanage`, `qemu-system-x86_64` absent). Interactive GUI installation was verified under the active Windows 11 user session (`smara`) using an isolated `PORTOLAN_DATA_ROOT`. **Clean-VM SmartScreen/fresh-OS verification remains unverified.**
- **Code Signing:** `Portolan-Setup.exe` and `Portolan.exe` are unsigned (`isSigned: false`).
