# Practice Lab Editor Architecture

## CodeMirror 6 Integration (`DsaCodeEditor.tsx`)

Portolan uses a lightweight, modular **CodeMirror 6** editor in `apps/desktop/src/renderer/components/dsa/DsaCodeEditor.tsx` rather than bundling heavyweight multi-megabyte Monaco workers, keeping total desktop bundle size at `10.44 MB` (`renderer.js`: `1357.4 KB`) and idle packaged memory at `502.16 MB`.

### Capabilities Wired

- **Languages:** `@codemirror/lang-python`, `@codemirror/lang-javascript`, `@codemirror/lang-cpp` (switched dynamically per selected problem/language).
- **Autocomplete & Ergonomics:** `@codemirror/autocomplete` (`autocompletion`, `closeBrackets`, `completionKeymap`), `@codemirror/commands` (undo/redo history, indent-with-tab), line numbers, active line highlight, bracket matching, and `@codemirror/search`.
- **Theme Synchronization:** Reads `--bg-elevated`, `--text-primary`, `--accent-primary`, `--border-subtle`, and `editorFontSize` from `AppearancePreferences` so editor colors match all four themes (`Celestial Astrolabe`, `Archival Portolan`, `Obsidian Black`, `Paper White`) without hardcoded light/dark assumptions.
- **Responsive Toolbar (`DsaWorkspace.tsx`):** Uses `flexWrap: 'wrap'` and `whiteSpace: 'nowrap'` on `Run Tests` and `Submit & Record Evidence` so controls never clip at `1366×768` or `1280×720` (verified in Visual Iteration Pass 3, commit `7036f80`).
- **Lazy Loading:** `DsaWorkspace` is code-split via `React.lazy` in `App.tsx`, avoiding CodeMirror parse overhead during Daily Compass startup.
