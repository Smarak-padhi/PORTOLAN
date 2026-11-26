# OBSCURA INTEGRATION EVALUATION
## External Browser Engine Assessment for Portolan

**Evaluated Project:** `https://github.com/h4ckf0r0day/obscura`  
**Evaluation Date:** 26 November 2026  
**Scope:** Research & architectural evaluation only (not downloaded, built, or bundled into RC-001 / Showcase 014)

---

## 1. Recommendation Summary

- **Recommendation:** **KEEP AS RESEARCH CANDIDATE** (Do **NOT** integrate into Showcase 014 / RC-001; revisit post-showcase only if Portolan introduces an explicit, opt-in web-research capability).
- **Critical Boundary:** Obscura is a **headless browser engine**, NOT a local filesystem indexer. It must **never** be used as Portolan's filesystem permission or workspace-indexing layer.

---

## 2. Documented Capabilities & Technical Profile

Based on public project documentation (`github.com/h4ckf0r0day/obscura`, `obscura.sh`):

| Dimension | Observed Profile | Assessment for Portolan |
|---|---|---|
| **Core Architecture** | Rust-based headless browser engine running JavaScript natively via V8; exposes Chrome DevTools Protocol (CDP) and an MCP server interface. | Strong technical fit *if* Portolan ever needs lightweight headless web rendering without bundling full Chromium. |
| **Resource Footprint** | ~70 MiB binary, ~30 MB memory footprint per instance (vs 200+ MB for Chromium). | Attractive for a desktop app where Electron already consumes memory. |
| **Automation Compatibility** | Drop-in CDP endpoint (`ws://127.0.0.1:9222`) compatible with Playwright and Puppeteer; built-in MCP server tools for snapshots, navigation, and extraction. | Integrates cleanly behind an isolated MCP/IPC boundary. |
| **Windows Compatibility & Packaging** | Official `obscura-x86_64-windows.zip` ships standalone `obscura` + `obscura-worker` executables with bundled Visual C++ runtime DLLs (no Node.js or Chrome install required). | Bundleable on Windows, **but** adds ~70+ MiB + VC++ DLLs to `Portolan-Setup.exe` and requires process supervision + lifecycle cleanup. |
| **License** | **Apache-2.0** (self-hosted open-source). | Permissive and compatible with Portolan, though third-party notice attribution is required if bundled. |
| **Network & Auth Security** | Loopback-only (`127.0.0.1:9222`) by default; requires >=32-byte bearer token if bound to non-loopback interfaces; per-session isolated sandboxes. | Good baseline isolation, **but** Portolan is currently offline-first and must enforce origin allowlists, explicit user consent before web fetches, and zero access to local `file://` URLs. |

---

## 3. Risks & Concerns for Portolan

1. **Stealth / Anti-Bot Positioning:** Obscura highlights anti-detection / Cloudflare bypass features aimed at web scraping. For an academic knowledge environment, Portolan must **never** bypass CAPTCHAs, paywalls, or site terms of service.
2. **Release Stability Risk:** Bundling a native Rust+V8 binary into `Portolan-Setup.exe` right before 5 December 2026 introduces Windows Defender/SmartScreen, antivirus false-positive, and child-process-leak risks with zero showcase benefit.
3. **Scope Misalignment:** Portolan's December 5 showcase demonstrates local-first academic trust (Courses, Library, Discovery, Map, Socratic Sessions). Web-scraping/browser automation is out of scope.

---

## 4. Integration Boundary (If Adopted Later)

If Portolan later adds an optional **Web Research** tool:
1. Run Obscura strictly as an **isolated, user-launched sidecar** bound to `127.0.0.1` with `file://` navigation disabled.
2. Require explicit per-domain or per-action user approval before fetching external URLs.
3. Keep all web-fetched content strictly separated from local workspace indexing (`Workspace Intelligence`) and tagged as `EXTERNAL_WEB_UNTRUSTED` in provenance.
