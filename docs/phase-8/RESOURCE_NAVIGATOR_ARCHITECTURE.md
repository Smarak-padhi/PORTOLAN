# Resource Navigator, Google Drive & Browser Navigator Architecture

## 1. Resource Navigator (`packages/domain/src/academic/resourceNavigator.ts` & `apps/desktop/src/academic/resourceDiscovery.ts`)
- Supports `LOCAL_FILE`, `LOCAL_DIR`, `DIRECT_PDF_URL`, `EDUCATIONAL_WEBPAGE`, `GOOGLE_DRIVE_LINK`, `SHARED_DIRECTORY`, `UNIVERSITY_PORTAL`, and `DEVNOTE_CANDIDATE`.
- **Preview-First Workflow:** Discovers permitted items -> computes `totalFiles`, `estimatedStorageMb`, `restrictedCount`, and `duplicateCountRemoved` -> requires explicit user selection and approval (`portolan:academic:approve-resources`) -> indexes local files in-place via `DocumentIngestionService` without copying user-owned files.
- **Security:** Enforces `isPathContained` + `fs.realpathSync` + secret exclusions (`.env`, `.key`, `.pem`, `.db`) for local paths, `validatePublicUrl` + `safeFetchPublicUrl` SSRF guards for remote URLs, and `AbortSignal` cancellation (`portolan:academic:cancel-discovery`).

## 2. Google Drive Integration
- Uses official Drive v3 API metadata (`https://www.googleapis.com/drive/v3/files`) with minimal `https://www.googleapis.com/auth/drive.readonly` scope (`discoverGoogleDriveResources`), distinguishing `DOWNLOADABLE` vs `VIEW_ONLY` (`capabilities.canDownload`) vs `RESTRICTED` without scraping private sessions.
- Without a live OAuth token, Drive links are retained honestly as `RESTRICTED` reference links; connection metadata & revocation (`portolan:academic:gdrive-revoke`) persist in `academic_google_drive_auth`.

## 3. Educational Website Discovery & Browser Navigator Decision (Option E)
- `extractHtmlEducationalLinks` strips `<script>`/`<style>`, respects `<meta name="robots" content="noarchive">`, and rejects `javascript:` links (tested against Devnote-style HTML fixtures).
- **Browser Navigator Decision:** Adopted **Option E (Tiered Deterministic-First)**: Tier 1 uses official APIs (`drive.readonly`) + SSRF-guarded HTTP/HTML extraction; Tier 2 (`playwright-core` on system Edge/Chrome) is deferred for JS-rendered SPAs on explicit user action in Phase 11 without running permanent background browsers.
