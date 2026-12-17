# Phase C — Repository Deep Dives (Top Integration & Adaptation Candidates)

This document records source-level architectural findings from the strongest repositories in the registry.

---

## 1. Project Mentorship & Accountability Cluster (MIT, TypeScript/Python)
1. **`VicBa2000/socratiskill` (MIT, TypeScript)**
   - **Key Paths:** `scripts/{adjust-hint.ts, antipatterns.ts, axis-state.ts, build-journal.ts, drill.ts, hint-state.ts, pick-review.ts, taxonomy.ts}`, `skills/socratic/`.
   - **Why It Matters:** Implements a deterministic Socratic hint-state machine, anti-pattern detector, and spaced-review picker in TypeScript. Directly adaptable into Portolan's `SocraticTutorEngine` and **Portolan Build** to enforce progressive hint withdrawal instead of giving away answers.
2. **`uczltw6/project-mentor` (MIT, Python)**
   - **Key Paths:** `pyproject.toml` (zero runtime dependencies), `tools/repository_scan.py`, `skills/project-mentor/`.
   - **Why It Matters:** Demonstrates how to scan a student's local repository deterministically (language, entrypoints, tests, architecture) without an LLM, feeding structured context into mentorship prompts.
3. **`WarlCang/interview-my-project` (MIT, JavaScript)**
   - **Key Paths:** `agents/decision-scout.md`, `skills/interview-my-project/`.
   - **Why It Matters:** Probes a developer's *actual* codebase for architectural trade-offs and runs a realistic project-defense interview—the exact blueprint for **Portolan Prep's Project Defense** mode.
4. **`skygazer42/RepoCoach` (MIT, TypeScript)**
   - **Key Paths:** `src/server/voice-relay-prompts.ts`, `tests/answer-quality.test.ts`.
   - **Why It Matters:** Includes automated `answer-quality.test.ts` assertions for evaluating whether a user's explanation of a repo is grounded and accurate.
5. **`microsoft/codetour` (MIT, TypeScript)**
   - **Key Paths:** `schema.json`, `.tours/`, `src/{recorder, player, store}/`.
   - **Why It Matters:** Standard `.tours/` JSON schema for step-by-step guided codebase walkthroughs—Portolan Build can generate and play `.tours/` over a student's local project.

## 2. DSA & Spaced Repetition Cluster
1. **`omarzayedbeshir/AlgoSRS` (MIT, TypeScript/Go)**
   - **Key Paths:** `src/lib/{fsrs.ts, queue.ts, streak.ts, leetcode.ts}`, `package.json` (`ts-fsrs@^5.4.1`).
   - **Why It Matters:** Uses the exact same `ts-fsrs` library already integrated in Portolan (`v6.0.1`), adapted specifically for DSA problem revision queues. Note: Portolan should adopt its FSRS queue logic while avoiding punitive streaks (per Phase E learning science).
2. **`Yin-Shen/dsa-tutor` (NONE, Python/HTML)**
   - **Key Paths:** `server.py`, `data/curriculum.json`.
   - **Why It Matters:** Proves the viability of a local-first DSA tutor using `sqlite3` + Ollama (`localhost:11434`) + a 5-second subprocess judge. Because it is unlicensed (`NONE`), Portolan must independently reimplement this pattern in TypeScript/Electron + Pyodide.
3. **`algorithm-visualizer/algorithm-visualizer` (MIT, JavaScript)**
   - **Key Paths:** `src/core/` (tracer abstractions).
   - **Why It Matters:** The MIT-licensed `src/core/` tracer API can be adapted into React 19 for step-by-step array/graph/tree execution visualization.

## 3. Code Execution & Static Analysis Cluster
1. **`pyodide/pyodide` (MPL-2.0, WASM/TS)**
   - **Key Paths:** `src/core/{pyproxy.ts, main.c}`, `src/js/`.
   - **Why It Matters:** Runs real CPython 3.x inside an Electron WebWorker with zero Docker, zero Rails/Postgres (`judge0`), and zero Linux cgroups (`piston`). Ideal for 4 GB/8 GB Windows/macOS student laptops!
2. **`tree-sitter/tree-sitter` (MIT, C/Rust/WASM)**
   - **Key Paths:** `lib/src/{parser.c, query.c}`, `crates/tags/`.
   - **Why It Matters:** `web-tree-sitter` (WASM) allows Portolan to parse student code locally to detect complexity anti-patterns (e.g., nested loops, repeated linear scans inside loops), extract AST symbols for chunking, and verify code structure deterministically before calling any LLM.

## 4. Opportunity, Job & Resume Cluster
1. **`Mersetti/ats-job-board-apis` (MIT)**
   - **Why It Matters:** Documents public, unauthenticated, ToS-safe JSON endpoints for 11 major ATS providers (Greenhouse, Lever, Ashby, Workday, Workable, Recruitee, Personio, SmartRecruiters, Breezy, Teamtailor, Rippling). Eliminates brittle HTML scraping!
2. **`vesaias/JobNavigator` (MIT, Python)**
   - **Key Paths:** `backend/{scraper, analyzer, autofill_schema.py, mcp_server.py}`.
   - **Why It Matters:** Clean structured job-matching and profile-autofill schema.
3. **`reactive-resume/reactive-resume` (MIT, TypeScript)**
   - **Key Paths:** `packages/{schema, pdf, docx, mcp}`.
   - **Why It Matters:** Battle-tested MIT TypeScript resume JSON schema + PDF/DOCX export packages—far cleaner than building PDF resume layout from scratch.
4. **`srbhr/Resume-Matcher` (Apache-2.0, Python)**
   - **Key Paths:** `apps/backend/app/{llm.py, pdf.py, redaction.py, host_guard.py}`.
   - **Why It Matters:** Demonstrates PII redaction (`redaction.py`) and host egress guards (`host_guard.py`) before sending resume/JD matching prompts to external LLMs.
5. **Local Sibling `HACKATHON RADAR` (`c:\Users\smara\Desktop\PROJECTS\HACKATHON RADAR`):**
   - **Key Paths:** `backend/app/services/{scoring.py, eligibility_and_ranking.py}`, `backend/app/adapters/{global_sources.py, datasets.py}`, `backend/app/core/security.py` (`validate_public_url`).
   - **Why It Matters:** Already has SSRF-protected URL parsing, deterministic 4-axis scoring, and Hugging Face / GitHub adapters—can be ported directly into Portolan Radar's TypeScript/SQLite service without Docker/Postgres/Celery.

## 5. Local AI, Search & Evaluation Cluster
1. **`huggingface/transformers.js` (Apache-2.0, JS)**
   - **Key Paths:** `packages/transformers/src/{pipelines.js, env.js, cache_utils.js}`.
   - **Why It Matters:** Enables in-process local embeddings (for `sqlite-vec`) and optional Whisper STT without requiring Ollama to be installed.
2. **`promptfoo/promptfoo` (MIT, TypeScript)**
   - **Key Paths:** `src/{evaluate.ts, evaluator.ts, assertions/, providers/}`.
   - **Why It Matters:** TypeScript-native CI evaluation harness to regression-test Portolan's Socratic Tutor, citation grounding, and answer-withholding guardrails.
