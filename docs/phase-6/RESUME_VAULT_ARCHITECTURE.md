# Resume Vault Architecture

## 1. Storage & Versioning (`SqliteCareerStorage`)
`apps/desktop/src/career/careerStorage.ts` manages two Resume Vault tables scoped to the active profile:
- `resume_claims`: individual `ResumeClaim` records (`id`, `section`, `statement`, `provenance`, `sourceRef`, `verifiedByStudent`, `revisionHistoryJson`, `updatedAt`).
- `resume_versions`: immutable snapshots (`versionNumber`, `label`, `templateId`, `targetRoleTitle`, `opportunityId`, `claimsJson`, `createdAt`, `notes`).

## 2. Deterministic HTML/PDF & JSON Resume Export
- **HTML Rendering (`renderResumeHtml`):** `packages/domain/src/career/resumeVault.ts` renders clean, print-ready HTML for `classic-technical` and `compact-engineering` templates, excluding unverified claims unless explicitly requested.
- **PDF Export (`exportResumeToPdf` in `apps/desktop/src/career/resumePdfExporter.ts`):**
  - Sanitizes output filenames via `sanitizeResumePdfFileName` (preventing path traversal).
  - Renders HTML in an offscreen sandboxed `BrowserWindow` (`sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`) and calls `webContents.printToPDF()`.
  - Writes the PDF under `<dataRoot>/exports/resumes/` (validated with `isPathContained`) and verifies non-empty `%PDF-` output and extractable text using `pdfjs-dist` (`verifyPdfTextExtraction`).
- **JSON Resume (`exportToJsonResume`):** Exports structured JSON Resume format from verified claims.
