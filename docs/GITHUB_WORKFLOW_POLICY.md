# Portolan GitHub Development Policy

## 1. Single Canonical Branch (`main`)
- **`main`** is the sole permanent, canonical, and default branch on GitHub (`https://github.com/Smarak-padhi/PORTOLAN`).
- Future phases and fixes land on `main` through meaningful, logically scoped commits (or short-lived feature branches fast-forwarded/merged cleanly into `main` and retired immediately after verification).

## 2. Annotated Milestone Tags
- Every completed phase is marked with an **annotated Git tag** (`phase-0`, `phase-1`, ..., `phase-7`, `phase-<N>`) pointing to the verified phase-completion commit on `main`.
- Pre-phase recovery checkpoints (`checkpoint/pre-phase*`) and archival tags (`archive/gravitas-kernel-and-continuity`) may be preserved locally or as tags without keeping permanent divergent branches.

## 3. History & Safety Rules
- **No force-push** to `main` or published phase tags.
- **No squashing** of meaningful historical commits that erase implementation/verification lineage.
- **Zero unsafe artifacts:** Never commit `.env*`, API keys, user databases (`*.db*`), installers (`*.exe`, `*.zip`), `node_modules/`, `dist/`, or downloaded OCR `tessdata` (`eng.traineddata`).
- **Pre-push verification:** Run `npm run typecheck`, `npm run build`, `npm test`, `npm run test:gravitas`, and `npm run test:kernel` before tagging a phase milestone.
