# Portolan Folder Import & Integrity Review
## Safe In-Place Ingestion, Preview Auditing, and Path Resilience

**Mission ID:** `PORTOLAN-ROADMAP-006`  
**Document Ref:** `audit/PORTOLAN_FOLDER_IMPORT_REVIEW.md`  
**Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Date:** 2026-11-24  
**Status:** Verification Passed  

---

## 1. Safety Audit: In-Place Folder Import

### 1.1 Non-Destructive Invariant Verification
Portolan interacts with student files exclusively through read-only streams and stat operations:
- File scanning uses `fs.readdirSync` with `withFileTypes: true` to avoid resolving unwanted symlinks or recursing into hidden directories (`.git`, `node_modules`, `venv`, `build`).
- Hashing uses `crypto.createHash('sha256')` piped through `fs.createReadStream(filePath)`.
- PDF text extraction reads bytes into a memory buffer and releases the descriptor immediately.
- **Evidence:** Zero calls to `fs.unlink`, `fs.rename`, `fs.rmdir`, or `fs.writeFile` exist in `libraryScanner.ts` or `libraryStorage.ts` targeting student directories.

### 1.2 Folder Preview Architecture
Prior to scanning, students are presented with an informative preview dialog:
- **Total file count** and **total storage size** (formatted in KB, MB, or GB).
- **Supported file count** (`.pdf`, `.md`, `.txt`, `.markdown`, `.html`).
- **Unsupported file count** (e.g. `.zip`, `.exe`, binaries, code files).
- **Sample file list** showing representative supported filenames.
- **Course assignment selector** enabling immediate linking to an existing course (e.g., CS101).
- **In-place guarantee notice** explicitly reassuring the user that files will not be moved or copied.

---

## 2. File Integrity & Relinking Engine

### 2.1 File Integrity Auditing
Over time, students may reorganize files, rename folders, or prune old documents outside of Portolan. The `checkFilesIntegrity()` engine provides a one-click audit:
1. Iterates over all active records in `library_files`.
2. Tests filesystem existence using `fs.existsSync(file.path)`.
3. If present, reads `fs.statSync(file.path)` and compares mtime and size.
4. Classifies status:
   - `AVAILABLE`: File exists, size and modification time match.
   - `MODIFIED`: File exists, but size or mtime differs from indexed state.
   - `MISSING`: File no longer exists at the registered path.
5. Updates `availability_status` in SQLite and returns an aggregate report (`totalChecked`, `intactCount`, `missingCount`, `missingFiles`).
6. UI displays immediate warning badges (`[MISSING]`, `[MODIFIED]`) on file rows in `LibraryView`.

### 2.2 Atomic Folder Relinking
When a student moves their academic folder (e.g., moving `~/Downloads/CS182` to `~/Documents/Fall2026/CS182`):
1. User clicks the `🔗` relink button on the folder pill in `LibraryView`.
2. Native folder picker prompts for the new directory location.
3. `relinkFolderRoot(folderId, newRootPath)` executes:
   - Normalizes `newRootPath`.
   - Computes relative paths for all files previously anchored to `oldRootPath`.
   - Updates `library_folder_roots.path = newRootPath`.
   - Updates `library_files.path = path.join(newRootPath, relativePath)` for every associated record.
   - Resets `availability_status = 'AVAILABLE'` for all newly verified paths.
   - Runs in a single `db.transaction()` ensuring atomicity.

---

## 3. Duplicate Detection

Portolan groups files sharing identical SHA-256 digests:
- Enables students to identify duplicate downloads (e.g., multiple copies of lecture slides across downloads and desktop folders).
- Preserves all file records without automated deletion.
- Returns duplicate groups with file titles, paths, and byte sizes for manual student review.
