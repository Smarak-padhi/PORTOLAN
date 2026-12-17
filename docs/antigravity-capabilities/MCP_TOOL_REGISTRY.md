# MCP Server and Tool Registry

**Audit Date:** 2026-12-17  
**Total Configured MCP Servers:** 6 (3 Active in Session = 47 tools; 3 Configured/Unmounted = 18+ tools)

---

## 1. Operational Status Matrix

| Server | Execution | Config Source | Schema Dir | Tools | Status |
|---|---|---|---|---:|---|
| `context7_context7` | Remote (`https://mcp.context7.com/mcp`) | Plugin `context7` (`v1.0.1`) | `~/.gemini/antigravity/mcp/context7_context7` | 2 | `VERIFIED OPERATIONAL` (Active) |
| `playwright` | Local (`npx -y @playwright/mcp@latest`) | `~/.gemini/config/mcp_config.json` | `~/.gemini/antigravity/mcp/playwright` | 26 | `VERIFIED OPERATIONAL` (Active) |
| `stitch` | Remote Proxy (`npx -y @_davideast/stitch-mcp proxy`) | `~/.gemini/config/mcp_config.json` | `~/.gemini/antigravity/mcp/stitch` | 19 | `VERIFIED OPERATIONAL` (Active) |
| `reticle` | Local (`npx @reticlehq/server mcp`) | `~/.gemini/settings.json` | `~/.gemini/antigravity/mcp/reticle` | 18 | `CONFIGURED BUT UNAVAILABLE` (Not mounted in current session) |
| `gsd` | Local (`npx -y -p @opengsd/gsd-core gsd-mcp-server`) | `~/.gemini/antigravity/mcp_config.json` | *(none)* | — | `CONFIGURED BUT UNAVAILABLE` (Not mounted in current session) |
| `kinocut` | Local (`uvx --from kinocut kino --mcp`) | `~/.gemini/antigravity/mcp_config.json` | *(none)* | — | `CONFIGURED BUT UNAVAILABLE` (Not mounted in current session) |

*(Note: `ponytail` also ships a local stdio MCP server in `ponytail/ponytail-mcp/` exposing `ponytail_instructions`, not mounted separately as a server in `mcp_config.json`.)*

---

## 2. Active MCP Servers (Verified Operational in Session)

### A. `context7_context7` — Live Library Documentation
- **Purpose:** Fetches up-to-date, versioned library/framework docs and code examples.
- **Auth:** None required in `mcp_config` (public Upstash Context7 MCP endpoint).
- **Tools (2):**
  1. `resolve-library-id` (required: `query`, `libraryName`) — Resolves package/framework name to a Context7 library ID. Must be called first.
  2. `query-docs` (required: `libraryId`, `query`; optional: `language`, `version`) — Retrieves documentation snippets and examples.

### B. `playwright` — Browser & Electron/Web UI Automation
- **Purpose:** Full browser automation, DOM/accessibility inspection, screenshots, console/network capture, and JS evaluation.
- **Permissions:** Pre-approved allowlist entries exist in `~/.gemini/config/config.json` (`mcp(playwright/*)`).
- **Tools (26):**
  - Navigation & Tabs: `browser_navigate` (`url`), `browser_navigate_back`, `browser_tabs` (`action`, `index`, `url`, `isolatedContext`), `browser_close`, `browser_resize` (`width`, `height`).
  - Interaction: `browser_click` (`target`), `browser_type` (`target`, `text`), `browser_fill_form` (`fields`), `browser_select_option` (`target`, `values`), `browser_hover` (`target`), `browser_drag` (`startTarget`, `endTarget`), `browser_drop` (`target`), `browser_press_key` (`key`), `browser_file_upload` (`paths`), `browser_handle_dialog` (`accept`).
  - Inspection & Verification: `browser_snapshot` (`boxes`, `depth`, `target`), `browser_find` (`text`, `regex`), `browser_take_screenshot` (`scale`, `fullPage`, `element`), `browser_console_messages` (`level`), `browser_network_requests` (`static`, `filter`), `browser_network_request` (`index`), `browser_emulate_media` (`colorScheme`, `reducedMotion`), `browser_wait_for` (`text`, `textGone`, `time`), `browser_evaluate` (`function`), `browser_run_code_unsafe` (`code`).

### C. `stitch` — AI UI Design & Design System Generation
- **Purpose:** Create/edit Stitch UI projects, generate screens from text, generate variants, manage `DESIGN.md` design systems, and download HTML/screenshots/assets.
- **Auth:** `STITCH_API_KEY` configured via env in `~/.gemini/config/mcp_config.json` (key value intentionally redacted).
- **Permissions:** Pre-approved in `~/.gemini/config/config.json` (`mcp(stitch/*)`).
- **Tools (19):**
  - Projects: `create_project`, `get_project`, `update_project`, `delete_project`, `list_projects`.
  - Screens: `list_screens`, `get_screen`, `update_screen`, `generate_screen_from_text`, `edit_screens`, `generate_variants`, `download_file`, `download_assets`.
  - Design Systems: `list_design_systems`, `create_design_system`, `create_design_system_from_design_md`, `update_design_system`, `apply_design_system`, `upload_design_md`.

---

## 3. Configured But Unmounted MCP Servers

### D. `reticle` — Deep React/DOM Runtime & State Inspection
- **Status:** `CONFIGURED BUT UNAVAILABLE` in this session (configured in `~/.gemini/settings.json` and allowed in `antigravity-cli/settings.json`, with 18 schemas in `~/.gemini/antigravity/mcp/reticle/`).
- **Tools (18):** `reticle_sessions`, `reticle_session`, `reticle_navigate`, `reticle_snapshot`, `reticle_query`, `reticle_inspect` (React component stack + source), `reticle_state` (live framework state), `reticle_observe`, `reticle_console`, `reticle_network`, `reticle_act`, `reticle_act_and_wait`, `reticle_act_sequence`, `reticle_assert`, `reticle_wait_for`, `reticle_run`, `reticle_tools`, `reticle_feedback`.

### E. `gsd` & `kinocut`
- **`gsd`** (`@opengsd/gsd-core` `gsd-mcp-server`) and **`kinocut`** (`uvx --from kinocut kino --mcp` for video editing) are defined in `~/.gemini/antigravity/mcp_config.json` but not mounted in this session.
