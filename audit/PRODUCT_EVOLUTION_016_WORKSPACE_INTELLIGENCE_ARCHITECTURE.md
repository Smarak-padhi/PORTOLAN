# PORTOLAN — PRODUCT EVOLUTION 016
## Phase F: Workspace Intelligence Architecture

**Date:** 26 November 2026  
**Status:** Architecture Specification Only (builds on `audit/WORKSPACE_INTELLIGENCE_ARCHITECTURE.md` and existing `apps/desktop/src/library/`).

---

## 1. Scope, Permission & Execution Safety

1. **Explicit Scope Selection:** Native OS dialog grants access to a single file, folder, multiple folders, project directory, or academic workspace—never whole-disk access.
2. **Read-Only Default & Separated Permissions:** `READ` is strictly separated from `WRITE`, `CREATE`, `RENAME`, `MOVE`, `DELETE`, `EXECUTE`.
3. **Zero Automatic Execution:** Portolan never executes code, scripts, build commands, or `.ipynb` notebooks to index them.

---

## 2. Indexing, Parsers & Secret Exclusion

- **Reuse:** `LibraryScanner`, `LibraryStorage` (`library_files`, `library_chunks_fts`), `pathUtils.ts` (`isPathContained`, `isCandidateAuthorized`).
- **Mandatory Default Ignore List:** `.env*`, `*.pem`, `*.key`, `*.p12`, `credentials.json`, `.aws/`, `.ssh/`, `node_modules/`, `dist/`, `build/`, `target/`, `.venv/`, `.git/`, `*.db`, `*.sqlite`, files > 10 MiB.
- **Format Parsers:**
  - `.ipynb`: Safe `JSON.parse` extracting `markdown` and `code` cell source text (stripping base64 blobs, zero kernel execution).
  - Source Code (`.py`, `.ts`, `.js`, `.c`, `.cpp`, `.java`): Line-numbered logical chunks (`relativePath:startLine-endLine`) + import/symbol extraction + project README/manifest summary.
- **Cross-Workspace Provenance:** Every answer from Workspace Intelligence must cite `[relativePath:L10-L35]` or `[Document.pdf, p. X]` verified against retrieved FTS5 chunks.
