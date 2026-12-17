# Phase 0 — Recovery Checkpoint

> **Created:** 2026-12-17 | **Original HEAD:** `b4e042b` (`evolution/016-foundation`) | **Refactor Branch:** `refactor/phase-1-decoupling`

---

## 1. Recovery Tags & Branches
- **Pre-Phase-1 Annotated Tag:** `checkpoint/pre-phase1-b4e042b` → points to exact commit `b4e042b` on `evolution/016-foundation`.
- **Historical Cleanup Commit:** `8667b2a` (`chore(cleanup): remove obsolete Gravitas 3D world, prompts, and orphaned studio components`) — isolated the 36 deleted/cleaned obsolete Gravitas files (`packages/prompts/*`, `renderer/world/*`, `d3.test.ts`, `d4.test.ts`, `CompanionBuddy.tsx`, `SpatialWorkspace.tsx`, `StudioComposer.tsx`, `StudioSidebar.tsx`).
- **Recovered Functional Baseline Tag:** `checkpoint/recovered-baseline` — captures `AGENTS.md`, `MEMORY.md`, `ROADMAP.md`, `WORKFLOW.md`, `package-lock.json`, `flashcards/`, `ocrService.ts`, `vectorSearchService.ts`, `onboarding/`, `packages/gateways/` fixes, and `docs/research/`.
- **Untracked Binary/Historical Audits:** `audit/*.zip` and `audit/*` were intentionally left untracked to avoid committing large binary archives.
- **Hackathon Radar Backup:** `c:\Users\smara\Desktop\PROJECTS\HACKATHON RADAR` (which has no `.git` repo) was backed up read-only (excluding `node_modules`, `.next`, `.venv`, `__pycache__`) to `C:\Users\smara\.gemini\antigravity\brain\03ef7c57-7165-42e6-86c7-3133f93100a9\scratch\hackathon-radar-backup` without modifying its production folder.

## 2. Recovery Instructions
- To restore the exact pre-Phase-1 committed state:
  ```bash
  git checkout checkpoint/pre-phase1-b4e042b
  ```
- To restore the recovered functional baseline (before Phase 1 code changes):
  ```bash
  git checkout checkpoint/recovered-baseline
  ```
- To return to `evolution/016-foundation`:
  ```bash
  git checkout evolution/016-foundation
  ```
