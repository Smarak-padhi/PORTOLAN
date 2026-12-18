# Phase 8 Repository Research Registry

| Candidate | License | Decision | Notes |
| :--- | :--- | :--- | :--- |
| `@mozilla/readability` | Apache-2.0 | **REFERENCE / ADAPT** | Lightweight DOM extraction pattern; implemented bounded HTML link/text extraction without heavy deps. |
| `@googleapis/drive` | Apache-2.0 | **REFERENCE / ADAPT** | Official Drive v3 `drive.readonly` REST contract implemented cleanly via `fetch` without bundling full SDK bloat. |
| `playwright` / `playwright-core` | Apache-2.0 | **DEFER (Phase 11)** | Dev/E2E verified; runtime browser automation deferred to Phase 11 on-demand only. |
| `browser-use` / `stagehand` | MIT | **REJECT (runtime)** | Python/LLM-heavy autonomous loop; incompatible with Mode 0 local-first baseline. |
| `firecrawl` | AGPL-3.0 | **REJECT** | Copyleft AGPL-3.0 + Redis/worker stack. |
| `Apache Tika` | Apache-2.0 | **REJECT** | Requires ~200 MB+ JVM runtime. |
| `microsoft/markitdown` / `trafilatura` | MIT / Apache-2.0 | **REFERENCE** | Python tools; Portolan uses Node `pdfjs-dist` + `tesseract.js` + pure-TS parsers. |
| `OpenStax` / `Exercism` | CC BY / MIT (specs) | **REFERENCE** | Link/import only; no proprietary banks or AGPL-3.0 platform code bundled. |
