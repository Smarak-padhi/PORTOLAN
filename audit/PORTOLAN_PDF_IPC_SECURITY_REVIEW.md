# Portolan PDF IPC Security Review

**Document ID:** `PORTOLAN-SEC-PDF-001`  
**Mission Reference:** `PORTOLAN-ROADMAP-005` (Loop 006)  
**Status:** Audited & Hardened  
**Date:** 2026-11-24  

---

## 1. Threat Model & Trust Boundary

In Portolan's Electron architecture:
- **Renderer Process (Untrusted)**: Runs user interface code under `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, and strict CSP. Renderer input is treated as untrusted and potentially malicious.
- **Preload Bridge (Mediator)**: Selectively exposes typed methods via `contextBridge.exposeInMainWorld('portolanDesktop', ...)`.
- **Main Process (Trusted)**: Accesses Node.js runtime, native SQLite database, and filesystem.

```
[Untrusted Renderer]
       │
       ▼ (readDocumentBinary(documentId))
[Preload Context Bridge]
       │
       ▼ (IPC: gravitas:documents-read-binary)
[Security Boundary / Main Process Handler]
  ├── 1. Format Validation (No nulls, no '/', '\', '..', length <= 128)
  ├── 2. Authoritative SQLite Lookup (Must exist in course_documents)
  ├── 3. Path Validation (isAbsolute, endsWith .pdf, exists on disk)
  ├── 4. Symlink Target Audit (realpathSync must resolve to regular .pdf)
  ├── 5. Resource Limits (Reject 0 bytes, reject > 100MB)
  └── 6. Masked Safe Errors (Zero path leakage)
```

---

## 2. Hardened IPC Handler Analysis

The handler in `apps/desktop/src/main/index.ts` enforces the following multi-stage verification:

### 2.1 Identifier Sanitization & Path Traversal Prevention
- Input must be a string with length between 1 and 128 characters.
- Rejects any identifier containing null bytes (`\0`), forward slashes (`/`), backward slashes (`\`), or parent directory sequences (`..`).
- Eliminates any possibility of using document IDs to traverse directories or probe the filesystem directly.

### 2.2 Authoritative SQLite Lookup
- The handler queries `svc.getDocument(trimmed)`.
- If the ID does not correspond to an existing record in SQLite `course_documents`, the request fails immediately with:
  `ERR_DOCUMENT_NOT_FOUND: Document record not found in vault`.
- **Direct filesystem paths are never accepted.** The renderer cannot pass `C:\Windows\...` or `/etc/passwd`.

### 2.3 Filesystem Path Safety & Symlink Protection
- Resolves the stored `doc.filePath`.
- Verifies that `path.isAbsolute(targetPath)` is true.
- Verifies that `targetPath.toLowerCase().endsWith('.pdf')` is true.
- Uses `fs.lstatSync(targetPath)`. If the file is a symbolic link, it resolves `fs.realpathSync(targetPath)` and ensures the resolved target also ends with `.pdf`.
- Ensures the file is a regular file (`stats.isFile()`), preventing attempts to open device streams, named pipes, or directories.

### 2.4 Resource Limits & Error Masking
- **Zero-Byte Guard**: If `stats.size === 0`, rejects with `ERR_FILE_EMPTY: Document file is empty (0 bytes)` to protect the PDF parser from parsing corrupted zero-length streams.
- **Memory Ceiling**: Rejects files exceeding 100MB (`ERR_FILE_TOO_LARGE: Document exceeds 100MB limit`).
- **Path Masking**: Error messages returned across IPC never echo the internal disk path (`tmpDir`, username, or system directories). Errors use generic codes: `ERR_FILE_NOT_FOUND`, `ERR_ACCESS_DENIED`, `ERR_IO_FAILURE`.

---

## 3. PDF.js Parser Security Configuration

In the renderer, `pdfjs-dist` is invoked with security options:

```typescript
const loadingTask = pdfjsLib.getDocument({
  data: pdfBytes,
  useSystemFonts: true,
  disableFontFace: false,
  isEvalSupported: false,      // Strictly disables string evaluation as JavaScript
  disableAutoFetch: true,     // Disables progressive range fetching
  disableStream: true,        // Disables streaming chunks from memory
})
```

- `isEvalSupported: false`: Prevents PDF.js from attempting dynamic code compilation or eval inside WebAssembly/JS contexts.
- Embedded scripts: PDF actions and embedded scripts are not executed.
- External links: Links inside PDFs do not automatically navigate the application window (`will-navigate` is blocked in Electron main).

---

## 4. Threats Mitigated & Residual Limitations

| Threat | Severity | Mitigation Status | Mechanism |
| :--- | :--- | :--- | :--- |
| Arbitrary File Read | Critical | **Mitigated** | Direct path execution removed; authoritative SQLite ID lookup enforced. |
| Path Traversal (`../../`) | High | **Mitigated** | Direct rejection of `/`, `\`, `..`, and `\0` in document ID parameter. |
| Path Disclosure in Errors | Low | **Mitigated** | Generic error codes used; disk paths stripped from error responses. |
| Zero-Byte Parser Crash | Medium | **Mitigated** | Strict size check (`stats.size === 0`) before read. |
| OOM via Huge Files | Medium | **Mitigated** | 100MB file size ceiling before loading Buffer into memory. |
| Symlink Escape to Sensitive File | High | **Mitigated** | `realpathSync` resolution and `.pdf` extension check on target. |
| Malformed PDF Exploits | Medium | **Residual** | PDF.js handles complex font and rendering bytecode. While `isEvalSupported: false` is active, parser zero-days in upstream PDF.js remain a theoretical risk mitigated by regular dependency updates and renderer sandboxing. |
