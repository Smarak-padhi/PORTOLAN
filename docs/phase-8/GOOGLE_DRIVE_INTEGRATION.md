# Google Drive Integration

See [RESOURCE_NAVIGATOR_ARCHITECTURE.md](./RESOURCE_NAVIGATOR_ARCHITECTURE.md) Section 2. Live OAuth browser sign-in is not bundled; the Drive v3 `drive.readonly` adapter is verified via mocked API responses and unauthenticated reference-link fallback in `apps/desktop/src/academic/__tests__/academicStorageAndIpc.test.ts`.
