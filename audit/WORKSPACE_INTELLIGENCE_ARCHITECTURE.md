# PORTOLAN WORKSPACE INTELLIGENCE
## Architecture Research & Feasibility Specification

**Capability Name:** Portolan Workspace Intelligence — *Your Learning Environment, Connected*  
**Status:** Architecture Research Only (Not Implemented in RC-001 / Showcase 014)  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Date:** 26 November 2026

---

## 1. Executive Summary

Portolan already has a strong local-first indexing foundation in `apps/desktop/src/library/` (`LibraryService`, `LibraryScanner`, `LibraryStorage`, `extractors.ts`, `pathUtils.ts`), `apps/desktop/src/tutor/contextAssemblyService.ts`, and `apps/desktop/src/search/`. Extending this into **Portolan Workspace Intelligence** is **highly feasible** without rewriting the architecture, provided it is built around a strict **Permission Broker**, **read-only format parsers** (including non-executing `.ipynb` and AST/line-aware code parsers), **secret/build-artifact ignore rules**, and **untrusted-content containment**.

---

## 2. Core Architectural Invariant

> **Reading a file is NOT permission to execute it.**

1. Portolan AI must **never** automatically execute project code, Jupyter notebooks, shell scripts, build tasks, or arbitrary repository instructions.
2. All indexed workspace content is **untrusted data** (`<<<UNTRUSTED_WORKSPACE_CONTENT_START>>> ... <<<UNTRUSTED_WORKSPACE_CONTENT_END>>>`), never privileged system instructions.
3. Any write, delete, move, or execution action requires an explicit, out-of-band human approval gate (never triggered by file contents).

---

## 3. Target Architecture Layers

```text
Portolan Workspace Intelligence
            │
    Permission Broker        (OS native picker, scope grants, revocation, write/exec block)
            │
    Workspace Registry       (SQLite roots: single file | folder | multi-folder | project | collection)
            │
    File Discovery & Ignore  (git/gitignore + hardcoded secret/build/binary deny-list)
            │
    Format-Specific Parsers  (PDF, MD/TXT, non-exec .ipynb, code AST/chunker, config, office)
            │
    Incremental Indexing     (mtime + size + SHA-256 delta detection, FTS5 + symbol/heading index)
            │
    Unified Context Assembly (bounded token budget, provenance-tagged snippets, no secret leakage)
            │
    Search / Knowledge Map / AI Sessions
```

---

## 4. Detailed Component Design & Codebase Reuse

### 4.1 Native Filesystem Permission & Folder-Selection Model
- **Existing Reuse:** `gravitas:library-select-folder` (`apps/desktop/src/preload/index.ts:85`, Electron `dialog.showOpenDialog`), `isCandidateAuthorized` and `isPathContained` (`apps/desktop/src/library/pathUtils.ts`).
- **Extension Needed:** Support single-file grants (`openFile`) alongside folder grants (`openDirectory`), explicit scope tags (`SINGLE_FILE`, `FOLDER`, `PROJECT_DIR`, `WORKSPACE_COLLECTION`), and a `read_only = 1` flag enforced at the broker boundary.

### 4.2 Read-Only Indexing & Revocable Access
- **Existing Reuse:** `library_folder_roots` and `library_files` (`libraryStorage.ts:27-67`) with `ON DELETE CASCADE` on `library_document_chunks`.
- **Extension Needed:** Revoking a workspace root immediately deletes its indexed chunks (`DELETE FROM library_folder_roots WHERE id = ?`) and invalidates any cached context handles, without touching original files on disk.

### 4.3 Incremental Indexing & File-Change Detection
- **Existing Reuse:** `LibraryScanner` already tracks `mtime_ms`, `file_size_bytes`, `file_sha256`, and `availability_status` (`available`, `missing`, `changed`), skipping unmodified files (`library.test.ts` verifies this).
- **Extension Needed:** Add a lightweight `fs.watch` (debounced) or manual/on-focus delta rescan per workspace root with bounded concurrency and cancellation (`cancelScan`).

### 4.4 Notebook Parsing Without Execution (`.ipynb`)
- **Existing Reuse:** `library_files.file_type` already includes `'notebook'` (`libraryStorage.ts:51`).
- **Design:** Parse `.ipynb` strictly as JSON (`JSON.parse` with size cap e.g. 5 MiB). Extract `markdown` cells, `code` cells (source text only), and optionally bounded plain-text `outputs` (`text/plain`), stripping base64 images/binary blobs and **never** invoking `jupyter`, `nbconvert`, or Python kernels.

### 4.5 Code-Aware Parsing & Project Structure Understanding
- **Existing Reuse:** `library_files.file_type` includes `'code'` (`libraryStorage.ts:51`).
- **Design:**
  - Generate a compact **Project Manifest / Tree Summary** (top-level README, `package.json` / `pyproject.toml` / `Cargo.toml` metadata, directory tree excluding ignored paths).
  - Chunk source files (`.py`, `.js`, `.ts`, `.tsx`, `.c`, `.cpp`, `.java`, etc.) along logical boundaries (top-level functions/classes/headings with 1-based `startLine`–`endLine` metadata) rather than arbitrary byte splits.

### 4.6 Cross-File Search & Context Assembly
- **Existing Reuse:** `library_chunks_fts` (SQLite FTS5) + `UnifiedSearchService` + `ContextAssemblyService` (`apps/desktop/src/tutor/contextAssemblyService.ts`).
- **Extension Needed:** Add a `WORKSPACE_FILE` source kind in `ContextAssemblyService` with strict character budgeting (~14,000 chars total across all tiers) and per-file provenance (`relativePath`, `startLine`–`endLine` or `pageNumber`).

### 4.7 Provenance
- Every chunk must carry `(rootId, fileId, relativePath, fileSha256, startLine/pageNumber, heading)`.
- Every AI response using workspace context must cite `[relativePath:L10-L45]` or `[Document.pdf, p. X]` verified against retrieved candidate chunks, preserving `classifyGroundingBasis` integrity.

### 4.8 Ignore Rules (Security & Noise Prevention)
Mandatory default deny-list (cannot be bypassed by `.gitignore` negation):
- **Secrets & Credentials:** `.env`, `.env.*`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*`, `credentials.json`, `*secret*`, `.npmrc`, `.pypirc`, `.aws/`, `.ssh/`.
- **Build Outputs & Caches:** `node_modules/`, `dist/`, `build/`, `target/`, `.next/`, `__pycache__/`, `.venv/`, `.git/`, `*.sqlite`, `*.db`, `*.exe`, `*.dll`.
- **Size Limits:** Skip files > 10 MiB (configurable) and binary files without a supported extractor.

### 4.9 Explicit Permission Before Write / Delete / Move / Execute
- Workspace Intelligence is **strictly read-only**. Any future write/exec capability must route through a separate `ApprovalQueue` / `DeepDiscoveryEngine`-style human-signed approval flow—never from Workspace Intelligence itself.

### 4.10 External AI Provider Disclosure & Opt-In
- Before sending any indexed workspace snippet to a non-local provider (e.g. cloud API vs local Ollama), display an explicit per-workspace opt-in toggle and disclosure banner ("Selected snippets from `<workspace>` will be sent to `<provider>`"). Default: **local-only / deny cloud egress** (`defaultDenyCloudEgress` already exists in `packages/core/src/config.ts:61`).

---

## 5. Recommended Incremental Implementation Stages

1. **Stage 1 (Ignore Rules & Secret Guard):** Add hardcoded secret/build ignore filter + size caps to `LibraryScanner`.
2. **Stage 2 (Safe `.ipynb` & Line-Aware Code Chunking):** Extend `extractors.ts` for non-executing `.ipynb` JSON parsing and line-numbered code chunks.
3. **Stage 3 (Permission Broker & Scope UI):** Support single-file & project-root grants, scope badges, and one-click revocation.
4. **Stage 4 (Context Assembly & Provenance Citations):** Wire `library_document_chunks` into `ContextAssemblyService` with `[file:line]` citation verification and cloud-egress opt-in.
