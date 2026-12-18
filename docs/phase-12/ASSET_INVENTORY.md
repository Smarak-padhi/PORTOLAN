# Phase 12 Asset Inventory

## Brand & Installer Assets (`apps/desktop/assets/`)

| File | Format | Purpose |
|---|---|---|
| `portolan-logo.svg` | SVG | Master Sail-and-Compass `P` brand mark |
| `portolan-mark.svg` | SVG | Dark-theme standalone mark |
| `portolan-mark-light.svg` | SVG | Light-theme standalone mark |
| `portolan-mono.svg` | SVG | Monochrome mark for small/high-contrast contexts |
| `portolan-wordmark-horizontal.svg` | SVG | Topbar & horizontal lockup |
| `portolan-wordmark-stacked.svg` | SVG | Onboarding & splash stacked lockup |
| `favicon.svg` | SVG | Renderer HTML favicon |
| `icon.ico` | ICO | Multi-resolution Windows executable & NSIS installer icon |
| `icon.png` / `icon-512.png` / `icon-48.png` / `icon-16.png` | PNG | Transparent PNG exports across shell & taskbar sizes |
| `tray-icon.png` | PNG | System tray icon |
| `signature-blue-bg.png` | PNG | Signature backdrop asset |

## Bundled Fonts (`apps/desktop/src/renderer/assets/fonts/` & `apps/desktop/assets/fonts/`)

- **Display / Wordmark:** `Cinzel-600.woff2`, `Cinzel-700.woff2`
- **Editorial Headings:** `Newsreader-400.woff2`, `Newsreader-400-italic.woff2`, `Newsreader-600.woff2`, `Newsreader-600-italic.woff2`, `Newsreader-700.woff2`
- **UI Sans:** `PlusJakartaSans-400.woff2`, `PlusJakartaSans-500.woff2`, `PlusJakartaSans-600.woff2`, `PlusJakartaSans-700.woff2`
- **Code / Telemetry Mono:** `JetBrainsMono-400.woff2`, `JetBrainsMono-600.woff2`, `JetBrainsMono-700.woff2`
- **Legacy Fallback (retained in repo):** `Geist-Variable.woff2`, `GeistMono-Variable.woff2`
- **Math:** Local KaTeX stylesheets & fonts bundled in renderer build (zero external CDN requests).

## Design Verification Screenshots (`docs/phase-12/screenshots/`)

16 real Electron CDP screenshots captured after Pass 3 (`7036f80`) across `1366×768` and `1280×720`:
- `01-onboarding-celestial-1366x768.png`, `02-spotlight-tour-1366x768.png`
- `celestial-{compass,courses,practice,projects,career,companion}-1366x768.png`
- `archival-{compass,courses,practice,projects,career,companion}-1280x720.png`
- `obsidian-compass-1280x720.png`, `paper-compass-1280x720.png`
