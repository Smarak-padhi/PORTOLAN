# Repository Intelligence Architecture

## Read-Only Scanner (`apps/desktop/src/projects/repoIntelligence.ts`)
`scanRepositoryReadOnly` / `scanRepositoryReadOnlyAsync` (`projectIpc.ts` uses the async event-loop-yielding variant so `portolan:projects:repo-cancel` can abort mid-flight) extracts structural facts without executing code, installing dependencies, or invoking Git CLI/hooks:
- **Containment & Symlink Guard:** Resolves `rootReal = fs.realpathSync(repoPath)` and verifies every visited entry with `isPathContained(rootReal, entryReal)` (`@gravitas/core`) to block symlink/junction escapes.
- **Exclusions:** Skips `EXCLUDED_DIRS` (`node_modules`, `.git`, `.ssh`, `.aws`, `dist`, `build`, etc.) and sensitive files via `isSensitiveFileName()` (`.env*`, `*.pem`, `*.key`, `id_rsa*`, `*secret*`, `*credential*`), incrementing `stats.filesSkippedSecret`.
- **Resource Bounds & Cancellation:** Enforces `maxFiles` (`1500`), `maxFileBytes` (`256 KB`), `maxTotalBytes` (`8 MB`), `maxDepth` (`8`), and `AbortSignal` (`REPO_SCAN_CANCELLED`).
- **Staleness Detection:** `checkRepoIndexStaleness(index)` compares recorded `fileMtimes` against current filesystem `mtimeMs` without re-scanning full file contents.

## Walkthrough, Tour, Diagram & Brief (`packages/domain/src/projects/walkthrough.ts`)
- `buildCodebaseWalkthrough()` answers 8 architectural questions, labeling each `VERIFIED_FACT` or `HEURISTIC_INTERPRETATION` with file citations.
- `buildCodeTour()` emits `.tours/`-compatible JSON steps; `buildMermaidArchitectureDiagram()` generates a grounded Mermaid flowchart; `buildImplementationBrief()` wraps repo context in untrusted-document prompt-injection delimiters.
