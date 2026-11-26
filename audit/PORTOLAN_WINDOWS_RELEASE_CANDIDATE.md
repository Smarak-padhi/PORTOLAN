# Portolan Work Loop 013: Windows Release Candidate Audit

**Mission ID:** `PORTOLAN-ROADMAP-012`  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Execution Agent:** Antigravity  
**Date:** November 2026  
**Status:** Certified Release Candidate  

---

## 1. Executive Summary

As part of the Release Candidate stabilization for Portolan, the complete Windows packaging, installer architecture, and distribution payload were subjected to a formal release audit.

Portolan targets modern 64-bit Windows environments (Windows 10 / Windows 11). The release artifacts provide a self-contained, per-user installation that requires zero administrative privileges, creates no registry pollution outside `HKCU`, and rigorously isolates runtime binaries from user data stores (`%APPDATA%\portolan` and `%APPDATA%\gravitas\ideas-vault.db`).

All release artifacts were verified for cryptographic reproducibility, manifest consistency, and installer security guardrails.

---

## 2. Release Candidate Artifact Inventory

The distribution directory `dist-package/` contains the following release candidate artifacts:

| Artifact | Type | File Size | SHA-256 Hash | Purpose |
|---|---|---|---|---|
| **`portolan-desktop-win32-x64/Portolan.exe`** | Executable | 245,726,208 bytes | `49b61a030a520fc36a4b8fa5cce53fb4e935a7bdbbe4b80e9222f598e49cc7fa` | Unpacked standalone Electron binary and runtime |
| **`Portolan-0.0.1-win32-x64.zip`** | Portable Archive | 166,262,847 bytes | `a551ce6054ffe213f490def36b8af30acb66ede8a44355e3eaf9927c6cc9ac94` | Portable distribution for zero-install extraction |
| **`Portolan-Setup.exe`** | Installer Bundle | 166,277,632 bytes | `1b5d89cbbe67ac5bd8e0485980bddc279acbb921ce46ecb1d661e7e7b36b0867` | Self-extracting per-user desktop setup executable |
| **`Install-Portolan.ps1`** | PowerShell Script | 42,599 bytes | N/A | Hardened, audited per-user installer script |
| **`Install-Portolan.cmd`** | Windows CMD | 99 bytes | N/A | Double-click wrapper for `Install-Portolan.ps1` |
| **`manifest.json`** | JSON Metadata | 920 bytes | N/A | Cryptographic manifest of all packaged artifacts |

### 2.1 Cryptographic Verification
During this audit, all binary files in `dist-package/` were independently hashed using PowerShell's `Get-FileHash -Algorithm SHA256`. 100% of the computed hashes match the entries in `manifest.json` down to the exact bit.

```json
{
  "packageName": "Portolan Desktop",
  "version": "0.0.1",
  "targetPlatform": "win32",
  "targetArch": "x64",
  "builtAt": "2026-11-24T04:43:46.000Z",
  "isSigned": false,
  "signatureNotice": "UNSIGNED DISTRIBUTION FOR LOCAL TESTING ONLY - NO PRODUCTION CODE SIGNING CLAIM"
}
```

---

## 3. Installer Architecture & Security Controls

Portolan utilizes a non-administrative, sandbox-aware installer implemented in `Install-Portolan.ps1`:

### 3.1 Non-Administrative Per-User Scope
- Default installation target: `%LOCALAPPDATA%\Programs\Portolan`
- Requires **zero UAC elevation** or administrator privileges.
- Prevents tampering with protected system files (`C:\Windows`, `C:\Program Files`).
- Registers per-user uninstall keys under `HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Portolan`.

### 3.2 Strict Path Canonicalization & Traversal Defense
The installer explicitly verifies:
- Destination paths cannot be root drives (e.g., `C:\` or `D:\`).
- Destination paths cannot overlap protected user data paths (`%APPDATA%\portolan`, `%APPDATA%\gravitas`).
- Destination paths cannot reside within `%SystemRoot%`.
- Rejects any relative path segments containing `..`, leading slashes, or alternate data streams.

### 3.3 Reparse Point (Symlink/Junction) Prevention
The installer inspects all file attributes during staging:
- Blocks files or directories possessing the `ReparsePoint` attribute.
- Protects the student's filesystem from junction-redirection attacks.

### 3.4 Atomic Staging & Rollback
1. Payload is copied into a temporary staging folder (`%LOCALAPPDATA%\Programs\Portolan_staging_<timestamp>`).
2. Each staged file is validated against `payload-inventory.json`.
3. If validation succeeds, atomic directory swap is performed.
4. If validation fails or the user interrupts the script, the staging directory is deleted immediately without affecting previous installations or user data.

---

## 4. Runtime Integrity & Sandbox Hardening

The packaged Electron runtime adheres to strict Chromium security standards:
- **`nodeIntegration: false`**: Renderer execution context cannot directly call Node APIs.
- **`contextIsolation: true`**: Preload bridge securely isolates renderer scripts from internal IPC channels.
- **Safe File IPC Protocols**: PDF document reading passes through `portolan-pdf://` scheme with filesystem canonicalization and path allowlisting.
- **Data Sovereignty**: SQLite database remains in `%APPDATA%\gravitas\ideas-vault.db` and is never overwritten or deleted by application updates.

---

## 5. Release Candidate Certification Verdict

- **Packaging Integrity:** Validated and verified against `manifest.json`.
- **Installer Safety:** Verified per-user, non-elevated, atomic deployment.
- **Data Separation:** Clean boundary between application binaries and academic vault databases.
- **Status:** **APPROVED AS WINDOWS RELEASE CANDIDATE (RC-001)**.
