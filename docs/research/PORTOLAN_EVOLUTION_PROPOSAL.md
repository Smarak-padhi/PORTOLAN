# Portolan — Evolution Proposal & Consolidated Decision Report

> **Date:** 2026-12-17 | **Scope:** Phases A–L Synthesis | **Status:** Proposal for Review (Zero production code modified)

---

## Executive Verdict
**Recommendation: Strategy B (Selective Refactor into Modular Domain Core) now, with a clean migration path to Strategy C (Tauri 2) / Strategy D (Optional Companion Sync).**

Portolan should **neither** be abandoned for a ground-up rewrite (which would discard verified SQLite FTS5, `ts-fsrs`, `pdfjs-dist`, `LocalOllamaAdapter`, and strict security containment) **nor** extended as-is (where a 3,928-line `main/index.ts`, legacy Gravitas `WorkSessionKernel` / `continuity` drag, and an Ollama-only AI assumption block scaling to 4 GB/8 GB student laptops).

```mermaid
flowchart TB
  subgraph Shell["Desktop Shell (Electron 44 now -> Tauri 2 optional)"]
    UI["React 19 Modular UI (Briefing, Learn, DSA & Build, Radar & Career, Map)"]
    Preload["Typed Domain Preload Bridge"]
  end
  subgraph Core["@portolan/core-domain (Pure TypeScript, Zero Electron Coupling)"]
    Data["Unified node:sqlite WAL + FTS5 + sqlite-vec"]
    Learn["Learn: Ingestion, OCR, Socratic Tutor (CodeAid/PRIMM/Fading), FSRS"]
    DSA["DSA: Pyodide WASM Worker + web-tree-sitter AST + Empirical Complexity"]
    Build["Build & Prep: Repo Scanner, ADR Simulator, .tours, Project Defense"]
    Radar["Radar & Career: ATS APIs, SSRF Parser, Provenance Resume Vault"]
    Sec["Security: Path Containment, PII Redaction, Network Guard"]
  end
  subgraph AI["Hybrid AI Gateway (Optional, Multi-Mode)"]
    M0["Mode 0: Deterministic (No AI)"]
    M1["Mode 1: transformers.js (23 MB ONNX Embeddings)"]
    M2["Mode 2: Local Ollama / web-llm"]
    M3["Mode 3: BYOK APIs (Gemini/Groq/OpenAI/Anthropic/OpenRouter)"]
  end
  UI <--> Preload <--> Core
  Core --> AI
```

---

## Answers to All 18 Required Questions

1. **Where exactly does the current project stand?**
   - Branch `evolution/016-foundation` (`b4e042b` + uncommitted Milestone 3–4 additions/deletions). `npm run typecheck` and `npm run build` pass (`15.86 MB` compiled dist). `npm test` ran 122 files (118 passed, 4 failed under 122-worker contention; all 4 passed 242/242 when run isolated). Live Electron boots in `501 ms` with zero console errors when drive-letter case matches.
2. **What genuinely works?**
   - Electron sandboxed shell, `node:sqlite` WAL + FTS5, Course Management, PDF magic-header validation & text chunking, `ts-fsrs` Flashcards, Personal Library, Discovery Inbox, Personal Compass, `SocraticTutorEngine` + `ContextAssemblyService`, `AssignmentBreakerEngine`, `LocalOllamaAdapter`, `networkContainment`.
3. **What is broken, incomplete or unnecessary?**
   - **Broken/Buggy:** `isAuthorizedWindowFrame` (`main/index.ts:818`) fails IPC on Windows drive-letter case mismatch (`c:/` vs `C:/`); full `npm test` suffers 8 contention timeouts/failures across 122 workers; `LearningSessionWorkspace` quick-action pills overflow horizontally.
   - **Incomplete/Unwired:** `ocrService.ts` skips raw PDF pixel arrays unless an external image encoder is supplied; `VectorSearchService` (`sqlite-vec`) is unit-tested but has **0 callers** in the app; Knowledge Map and `AdaStudyFolio` show hardcoded sample data on an empty DB; `PROJECTS` is unreachable from `InstrumentSpine`.
   - **Unnecessary:** Legacy Gravitas `WorkSessionKernel` utility process, `continuity` HMAC repo-handoff machinery (142 slow tests), 150-method dual `gravitas:*`/`portolan:*` preload bridge, Windows `System.Speech` STT.
4. **Which existing components are valuable?**
   - `node:sqlite` FTS5 schemas, `FlashcardService`, `DocumentIngestionService`, `SocraticTutorEngine`, `AssignmentBreakerEngine`, `UnifiedSearchService`, `DiscoveryService`, `PersonalCompassStorage`, `path-security.ts`, `networkContainment.ts`, `ModelCredentialBroker`, `Telemetry Codex` UI tokens.
5. **Which components should be retained, extracted, replaced, archived or removed?**
   - See `EXISTING_COMPONENT_DISPOSITION.md`: **KEEP** SQLite/FTS5/Library/Discovery/Ollama; **EXTRACT** security & containment; **IMPROVE** Tutor, FSRS, Ingestion+OCR, VectorSearch, Compass, React views; **REPLACE/REFACTOR** 3,928-line `main/index.ts` & 150-key preload; **ARCHIVE** `WorkSessionKernel` & `continuity`; **REMOVE** `System.Speech` STT & deleted `world/`/`packages/prompts`.
6. **What did the GitHub repository research reveal?**
   - Audited 86 repos + 13 platforms (`REPOSITORY_RESEARCH_REGISTRY.md`). Highest-leverage MIT/Apache-2.0 targets: `VicBa2000/socratiskill`, `uczltw6/project-mentor`, `WarlCang/interview-my-project`, `skygazer42/RepoCoach`, `microsoft/codetour`, `omarzayedbeshir/AlgoSRS`, `pyodide/pyodide`, `tree-sitter/tree-sitter`, `Mersetti/ats-job-board-apis`, `reactive-resume/reactive-resume`, `srbhr/Resume-Matcher`, `huggingface/transformers.js`, `promptfoo/promptfoo`. Avoid AGPL-3.0 (`anki`, `khoj`, `logseq`, `AppFlowy`, `exercism`) and unlicensed (`NONE`) code reuse.
7. **What did the learning-science research reveal?**
   - Unguarded AI harms unassisted exam performance by **-17%** (Bastani et al., 2025; Shen & Tamkin, 2026). High-gain mechanisms: answer-withholding + CodeAid 3-mode scaffolding, Productive Failure ($g=0.36\text{–}0.87$), PRIMM, Adaptive Parsons, Self-Explanation ($g=0.55$), Protégé Effect, FSRS retrieval, SDT autonomy/competence, and **non-punitive** motivation (no punitive streaks or leaderboards).
8. **What opportunities exist beyond current competitors?**
   - Connecting *verified local learning evidence* (FSRS stability, unassisted DSA solves, defended repo ADRs) across coursework, DSA, project building, Hackathon Radar, and truthful resume tailoring—eliminating tab sprawl and "vibe-coding" illusions of competence.
9. **Which features should we build?**
   - **Learn:** Scanned-PDF OCR fix, hybrid FTS5+vector search, CodeAid/PRIMM/Teach-Portolan tutor modes, Exam Mode.
   - **DSA:** Pyodide WASM runner, `web-tree-sitter` AST + empirical complexity coach, Adaptive Parsons, FSRS mistake intelligence.
   - **Build & Prep:** Repo scanner, 10-step ADR mentor, `.tours/` walkthroughs, AI-code accountability & Project Defense.
   - **Radar & Career:** Local TypeScript port of `HACKATHON RADAR` + 11 ATS APIs + Provenance Resume Vault (`reactive-resume` schema + PII redaction).
10. **Which features should we avoid?**
    - Punitive daily streaks, public leaderboards, unguarded "solve this for me" buttons, mandatory Ollama/GPU downloads, Dockerized code judges (`judge0`/`piston`), consumer subscription OAuth/cookie scraping, and a custom Linux distro.
11. **What is the best AI strategy?**
    - **5-Mode Hybrid (`AI_PROVIDER_STRATEGY.md`):** Mode 0 (100% deterministic core), Mode 1 (`transformers.js` 23 MB embeddings), Mode 2 (optional Ollama / `web-llm`), Mode 3 (BYOK API keys via `safeStorage` for Gemini/Groq/OpenAI/Anthropic/OpenRouter with free-tier privacy warnings), Mode 4 (future optional managed tier).
12. **What is the best architecture for ordinary student laptops?**
    - Decoupled `@portolan/core-domain` (TypeScript + `node:sqlite` + Pyodide WASM + `web-tree-sitter`) inside a slim Electron shell now, upgradable to Tauri 2 (`~20 MB` installer, `~100 MB` RAM) once core features stabilize.
13. **Should we continue, refactor or rebuild?**
    - **Selectively refactor (Strategy B)** — preserves ~70% of verified domain logic & tests while eliminating the 3,928-line `main/index.ts` bottleneck and Gravitas legacy drag.
14. **Should we build one application or an interconnected ecosystem?**
    - **One modular desktop application** with optional feature modules (Lightweight Mode for 1st-years) backed by a unified local SQLite knowledge graph, with an optional future mobile/web FSRS+Radar companion (Strategy D).
15. **What would genuinely justify building an operating system or dedicated distribution?**
    - Only if Portolan required custom kernel-level hardware/network virtualization, bare-metal robotics/OS-dev labs, or managed school-lab fleet imaging—none of which justify excluding 90%+ of Windows/macOS students today.
16. **What original innovations should Portolan pursue?**
    - All 12 hypotheses in `INNOVATION_OPPORTUNITIES.md`, led by: (1) Evidence-Backed Skill Profile, (2) Static+Empirical Complexity Coach, (3) Project Defense & AI-Code Accountability, (4) Opportunity-Triggered Learning Sprints, (5) Truthful Resume Provenance Ledger, and (6) Confidence-vs-Reality Calibration Radar.
17. **What is the most effective implementation sequence?**
    - **Phase 1 (Weeks 1–3) — Stabilize & Decouple:** Fix `isAuthorizedWindowFrame` drive-case bug, fix Vitest contention (`maxWorkers`), archive `WorkSessionKernel`/`continuity`, split `main/index.ts`, wire `VectorSearchService` + `transformers.js` + PDF OCR rasterizer, add BYOK AI Gateway (`safeStorage`).
    - **Phase 2 (Weeks 4–7) — Pedagogical Core & Portolan DSA:** Upgrade `SocraticTutorEngine` (CodeAid, Exam Mode, Assistance Ladder, Teach Portolan); build Pyodide WASM + `web-tree-sitter` DSA lab with PRIMM, Parsons, and FSRS mistake tracking.
    - **Phase 3 (Weeks 8–11) — Portolan Build & Prep:** Integrate repo scanner, 10-step ADR mentor, `.tours/` generator, and Project Defense interviews.
    - **Phase 4 (Weeks 12–15) — Portolan Radar & Career:** Port `HACKATHON RADAR` scoring/SSRF + `ats-job-board-apis` + Provenance Resume Vault (`reactive-resume` + PII redaction) + `promptfoo` CI evals.
18. **What major decisions remain?**
    1. Confirm whether to commit or discard the current uncommitted deletions (`packages/prompts`, `world/`) before starting Phase 1.
    2. Confirm whether `WorkSessionKernel` / `continuity` should be archived to a separate branch/tag or kept behind a build flag.
    3. Decide target timeline for evaluating Tauri 2 shell migration (after Phase 2 or Phase 4).
    4. Decide whether `HACKATHON RADAR` stays a separate web service or is fully absorbed into Portolan Radar's local TypeScript engine.
