# Educational Visualization & Practice Lab Audit

## Practice Lab (`DsaWorkspace.tsx` & `DsaCodeEditor.tsx`)

- **Verified Capabilities:** Real editable CodeMirror 6 source, per-problem draft autosave, Python/JavaScript/C++ syntax highlighting, independent editor theme (`Match App` or explicit theme) & font size (`editorFontSize`), Find & Replace (`Ctrl+F`), Undo/Redo, bracket matching, indentation, `@codemirror/autocomplete`, run cancellation (`handleCancelRun`), hint disclosure tracking, and complexity feedback.
- **Inline Code Formatting:** Fixed raw markdown backticks (`\`nums\``) in `DsaWorkspace.tsx` so inline identifiers render as styled `<code>` spans across all themes.
- **Honest Execution Boundary:** Explicit badge & notice distinguish **Python 3 (`Trusted Local Code · Best-Effort Isolation`)** execution from **JavaScript / C++ (Syntax Highlighting Only)** — Portolan never claims JS/C++ execution without a real runner. CodeMirror remains lazy-loaded via `React.lazy`.

## Algorithm Visualizer (`AlgorithmVisualizer.tsx`)

- **Educational Clarity:** Variable inspection, current-step highlight, pointer badges, array index labels, step forward/back, play/pause, playback speed, replay, reset, and accessible textual step explanations.
- **Honest Provenance:** Explicit UI label distinguishes **Curated Reference Demonstrations** from actual student-submitted execution traces.
- **Theme Fix:** Scrubbed hardcoded `rgba(15, 23, 42, ...)` dark boxes in `AlgorithmVisualizer.tsx` and `PrimmParsonsPanel.tsx` so light themes render cleanly.
