# Phase 8 Performance & Resource Measurements

- **Compiled `apps/desktop/dist`:** Reduced from `15.72 MB` (Phase 7) to **`13.77 MB`** after `build.mjs` cleanup and removing `51` unused mascot PNGs + `d3FixtureHost.mjs`/`d4FixtureHost.mjs`.
- **Live Electron CDP (`verify-phase8-e2e.mjs`, Mode 0):**
  - Cold startup: **`1,589 ms`** | Warm restart: **`1,447 ms`**
  - Idle working set: **`506.66 MB`** | Post-workflow working set: **`508.31 MB`** (`+1.65 MB`)
- **Synthetic Domain Benchmarks (`benchmark-phase8.mjs`):**
  - `parseSyllabusDocument` (8 units, 24 topics): **`4.83 ms`**
  - `deduplicateDiscoveredResources` (`1,000` items -> `700` unique, `300` duplicates): **`3.55 ms`**
  - `buildResourceImportPreview` (`1,000` items): **`2.36 ms`**
