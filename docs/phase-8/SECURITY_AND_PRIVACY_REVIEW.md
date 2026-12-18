# Phase 8 Security & Privacy Review

- **Local Resource Containment (`discoverLocalResources`):** Validates `realpathSync` + `isPathContained(realTarget, allowedRoot)` against traversal/junctions and excludes `.env`, `.key`, `.pem`, `.p12`, `.pfx`, `.db`, `.sqlite*`, and secret/credential filenames.
- **Remote Discovery & SSRF (`discoverRemoteEducationalResource`):** Enforces `validatePublicUrl` + `safeFetchPublicUrl` (blocking private IPv4/IPv6, loopback, metadata IPs, and non-HTTP(S) schemes) and strips `<script>`/`<style>` from HTML.
- **Google Drive (`discoverGoogleDriveResources`):** Uses minimal `drive.readonly` scope concept, never scrapes private sessions or asks for passwords, enforces `VIEW_ONLY` / `RESTRICTED` non-downloadable flags, and supports revocation (`portolan:academic:gdrive-revoke`).
- **Memory & Profile Isolation:** `portolan:companion:correct-memory` validates `assertSender`, logs only non-sensitive metadata (`memoryId`, `category`), and isolates all Phase 8 tables (`academic_syllabi`, `academic_resources`, `academic_google_drive_auth`) per profile DB.
- **Execution Boundaries:** Preserved `sqlPracticeRunner.ts` `worker_threads` `:memory:` isolation (`allowExtension: false`) and `SandboxedPythonRunner` Trusted Local Code opt-in.
