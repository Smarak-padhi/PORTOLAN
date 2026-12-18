# Typography System

All fonts are locally bundled as `.woff2` assets in `apps/desktop/src/renderer/assets/fonts/` and declared via `@font-face` in `apps/desktop/src/renderer/index.html` for 100% offline deterministic rendering.

## Font Roles

| Role | Family | Weights | CSS Variable / Usage |
|---|---|---|---|
| Brand Wordmark | `Cinzel` | `600`, `700` | `--font-brand` (`PORTOLAN` topbar & splash) |
| Editorial & Workspace Titles | `Newsreader` | `400`, `400 italic`, `600`, `600 italic`, `700` | `--font-display` (`Your course today`, workspace headings, taglines) |
| UI Body & Controls | `Plus Jakarta Sans` | `400`, `500`, `600`, `700` | `--font-sans` (default `body` font-family, verified in live Electron DOM check) |
| Code, Complexity, & Shortcuts | `JetBrains Mono` | `400`, `600`, `700` | `--font-mono` (CodeMirror 6 Practice Lab, SQL runner, `Ctrl+K` badges) |
| Mathematics | `KaTeX` | Bundled | Inline & block mathematical expressions in Study Folio and DSA |

## User-Configurable Scales

`AppearancePreferences` exposes per-profile controls applied dynamically at runtime on `:root`:
- `--portolan-font-scale`: Scales UI text proportionally (`0.9` – `1.2`).
- `--portolan-reading-lh`: Adjusts reading line height (`1.45` – `1.85`) for study notes and problem statements.
- `editorFontSize`: Controls CodeMirror 6 Practice Lab font size independently.
