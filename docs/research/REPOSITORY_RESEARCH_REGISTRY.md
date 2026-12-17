# Phase C — Complete Repository & Platform Research Registry

> **Methodology:** Every repository was inspected read-only via `gh api` (metadata, license, language, stars, last push, root/src tree, dependency manifests) and `search_web` without cloning or blindly executing third-party code.

---

## Summary Counts
- **Total Registry Entries Inspected:** 86 GitHub repositories (Groups A–M) + 13 external coding/curriculum platforms.
- **Canonical Redirects / Renames Resolved:**
  - `SimplifyJobs/Summer2026-Internships` → `SimplifyJobs/Summer2027-Internships`
  - `Hexraei/hackathon_finder` → `Hexraei/Hackathon_Finder`
  - `AmruthPillai/Reactive-Resume` → `reactive-resume/reactive-resume`
  - `open-spaced-repetition/fsrs-benchmark` → `open-spaced-repetition/srs-benchmark`
  - `explodinggradients/ragas` → `vibrantlabsai/ragas`
- **404 / Unavailable:** `aryancodes12-bit/PlacementOS` (not found; public `PlacementOS` repos exist under `vansh070605/PlacementOS` and `asmitamanral/PlacementOS`).
- **Archived:** `codemirror/dev` (`archived: true`, moved to `@codemirror/*` packages).

---

## Group A — Closest Engineering Companion & Student Ecosystems
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `Siva-Sainath/student_catalyst` | https://github.com/Siva-Sainath/student_catalyst | NONE | TS/Py | 2026-07-08 | **Inspiration** | Unlicensed; closest multi-module student OS (`src/app/`, `mac-backend/agents/{ai_agent,rag,jobs,hermes_harness}.py`) |
| `aryancodes12-bit/PlacementOS` | N/A (404) | — | — | — | **Deprioritized** | 404 Not Found |
| `atulsingh1501/PrepTrack` | https://github.com/atulsingh1501/PrepTrack | NOASSERTION | JS | 2026-05-27 | **Inspiration** | MERN placement tracker (`client/`, `server/`) |
| `prinshu-ag/student-academic-placement-hub` | https://github.com/prinshu-ag/student-academic-placement-hub | NONE | JS | 2026-11-06 | **Deprioritized** | Unlicensed MERN lab project |

## Group B — DSA & Programming Education
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `bhouvana/AlgorithmAtlas` | https://github.com/bhouvana/AlgorithmAtlas | NONE | TS/Rust | 2026-07-13 | **Inspiration** | Unlicensed; multi-engine notebook/plugin architecture (`packages/{notebook-kernel,plugin-sdk,rust-engine,wasm-engine}`) |
| `Yin-Shen/dsa-tutor` | https://github.com/Yin-Shen/dsa-tutor | NONE | Py/HTML | 2026-06-12 | **Independent Reimplementation** | Unlicensed; validates local-first `sqlite3` + Ollama + 5s subprocess judge (`server.py`, `data/curriculum.json`) |
| `algorithm-visualizer/algorithm-visualizer` | https://github.com/algorithm-visualizer/algorithm-visualizer | MIT | JS | 2024-06-09 | **Adaptation** | `src/core/` tracer model (dated React 16 UI) |
| `exercism/website` | https://github.com/exercism/website | AGPL-3.0 | Ruby | 2026-12-16 | **Deprioritized** | AGPL-3.0 + README forbids reuse/forking |
| `exercism/python-analyzer` | https://github.com/exercism/python-analyzer | AGPL-3.0 | Py | 2026-12-03 | **Inspiration** | AGPL-3.0; AST-based feedback rules |
| `freeCodeCamp/freeCodeCamp` | https://github.com/freeCodeCamp/freeCodeCamp | BSD-3-Clause | TS | 2026-12-16 | **Integration** | `curriculum/` structured CS exercises |
| `TheOdinProject/curriculum` | https://github.com/TheOdinProject/curriculum | NOASSERTION | MD | 2026-12-16 | **Inspiration** | Project-first web curriculum structure |
| `ossu/computer-science` | https://github.com/ossu/computer-science | MIT | HTML/MD | 2026-12-09 | **Integration** | `CURRICULAR_GUIDELINES.md` CS degree map |
| `pykt-team/pykt-toolkit` | https://github.com/pykt-team/pykt-toolkit | MIT | Py | 2026-10-18 | **Inspiration** | Knowledge tracing models (DKT/SAKT) |
| `PrairieLearn/PrairieLearn` | https://github.com/PrairieLearn/PrairieLearn | NOASSERTION | TS/Py | 2026-12-16 | **Inspiration** | Parameterized mastery assessments |
| `pmorvalho/MENTOR` | https://github.com/pmorvalho/MENTOR | MIT | Py | 2025-11-12 | **Inspiration** | Automated repair/hinting research |
| `GLEAM-Lab/CREF` | https://github.com/GLEAM-Lab/CREF | MIT | Py | 2025-01-03 | **Inspiration** | Code review & educational feedback |
| `shiwwamm/SolveCue` | https://github.com/shiwwamm/SolveCue | NONE | TS | 2026-07-30 | **Independent Reimplementation** | `src/scheduler/`, `src/capture/capture-problem.ts` |
| `omarzayedbeshir/AlgoSRS` | https://github.com/omarzayedbeshir/AlgoSRS | MIT | TS/Go | 2026-08-03 | **Adaptation** | Uses `ts-fsrs@^5.4.1`; `src/lib/{fsrs,queue,streak,leetcode}.ts` |
| `Sundramrai3691/ReHash` | https://github.com/Sundramrai3691/ReHash | NONE | JS | 2026-05-12 | **Independent Reimplementation** | `extension/{striver-sheet,mistake-tags}.js` |
| `Adityaaun/LeetCode-AI-Assistant---Chrome-Extension` | https://github.com/Adityaaun/LeetCode-AI-Assistant---Chrome-Extension | NONE | JS | 2025-09-16 | **Deprioritized** | Unlicensed thin wrapper |
| `ecco2000/Leetly-AI` | https://github.com/ecco2000/Leetly-AI | MIT | TS | 2026-07-12 | **Inspiration** | Chrome extension hint UX |

## Group C — Project Discovery & Engineering Mentorship
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `codecrafters-io/build-your-own-x` | https://github.com/codecrafters-io/build-your-own-x | NONE | MD | 2026-11-19 | **Inspiration** | Curated project taxonomy |
| `practical-tutorials/project-based-learning` | https://github.com/practical-tutorials/project-based-learning | MIT | MD | 2026-12-14 | **Integration** | Permissive MIT project catalog |
| `codecrafters-io/build-your-own-redis` | https://github.com/codecrafters-io/build-your-own-redis | MIT | Shell | 2026-12-14 | **Adaptation** | `course-definition.yml` + `stage_descriptions/` |
| `codecrafters-io/interpreter-tester` | https://github.com/codecrafters-io/interpreter-tester | NONE | Go | 2026-02-08 | **Inspiration** | Stage-by-stage black-box CLI test harness |
| `uczltw6/project-mentor` | https://github.com/uczltw6/project-mentor | MIT | Py | 2026-10-26 | **Adaptation** | Zero-dep `tools/repository_scan.py` + `skills/project-mentor/` |
| `VicBa2000/socratiskill` | https://github.com/VicBa2000/socratiskill | MIT | TS | 2026-10-09 | **Adaptation** | `scripts/{adjust-hint,antipatterns,axis-state,build-journal,drill,hint-state,pick-review,taxonomy}.ts` |
| `WarlCang/interview-my-project` | https://github.com/WarlCang/interview-my-project | MIT | JS | 2026-09-04 | **Adaptation** | `agents/decision-scout.md` + `skills/interview-my-project/` |
| `skygazer42/RepoCoach` | https://github.com/skygazer42/RepoCoach | MIT | TS | 2026-12-01 | **Adaptation** | `src/server/voice-relay-prompts.ts`, `tests/answer-quality.test.ts` |
| `microsoft/codetour` | https://github.com/microsoft/codetour | MIT | TS | 2026-05-05 | **Adaptation** | `schema.json`, `.tours/` guided codebase walkthroughs |

## Group D — Hackathon, Opportunity & Job Discovery
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `ChaitanyaGidwani/opportunity-radar` | https://github.com/ChaitanyaGidwani/opportunity-radar | NONE | Py/TS | 2026-12-04 | **Inspiration** | Opportunity aggregation concepts |
| `BigAnomaly/hackathon-aggregator` | https://github.com/BigAnomaly/hackathon-aggregator | NONE | MD | — | **Deprioritized** | README-only Apify wrapper |
| `Hexraei/Hackathon_Finder` | https://github.com/Hexraei/Hackathon_Finder | NONE | Py | 2026-02-21 | **Inspiration** | Hackathon filtering concepts |
| `SEPURI-SAI-KRISHNA/Hackathon-Radar` | https://github.com/SEPURI-SAI-KRISHNA/Hackathon-Radar | NONE | TS | 2026-12-16 | **Independent Reimplementation** | `scrapers/sources/`, `schema.sql` |
| `neelamnagarajgithub/swe-index` | https://github.com/neelamnagarajgithub/swe-index | GPL-3.0 | Py/TS | 2026-08-31 | **Inspiration** | GPL-3.0; SWE job index UX |
| `vesaias/JobNavigator` | https://github.com/vesaias/JobNavigator | MIT | Py | 2026-12-05 | **Adaptation** | `backend/{scraper,analyzer,autofill_schema.py,mcp_server.py}` |
| `Shanupower/career-os` | https://github.com/Shanupower/career-os | AGPL-3.0 | TS | 2026-07-02 | **Inspiration** | AGPL-3.0; career OS UI ideas |
| `SimplifyJobs/Summer2027-Internships` | https://github.com/SimplifyJobs/Summer2027-Internships | NONE | Py | 2026-12-17 | **Integration** | Link-out/attribution internship feed |
| `Mersetti/ats-job-board-apis` | https://github.com/Mersetti/ats-job-board-apis | MIT | MD/JSON | 2026-10-14 | **Integration** | Public unauthenticated JSON endpoints for 11 ATS providers |
| `SammyUrfen/JobAggregator` | https://github.com/SammyUrfen/JobAggregator | NONE | Py | 2026-09-15 | **Independent Reimplementation** | `src/job_aggregator/{sources,pipeline,storage}` |
| `jonahr4/InternAtlas` | https://github.com/jonahr4/InternAtlas | NONE | TS | 2026-09-26 | **Inspiration** | Internship tracker UX |

## Group E — Resume & Portfolio Intelligence
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `reactive-resume/reactive-resume` | https://github.com/reactive-resume/reactive-resume | MIT | TS | 2026-12-13 | **Integration / Adaptation** | `packages/{schema,pdf,docx,mcp}` |
| `srbhr/Resume-Matcher` | https://github.com/srbhr/Resume-Matcher | Apache-2.0 | Py | 2026-12-16 | **Adaptation** | `apps/backend/app/{llm.py,pdf.py,redaction.py,host_guard.py}` |
| `Shehryar-coder/AI-Portfolio-Analyzer` | https://github.com/Shehryar-coder/AI-Portfolio-Analyzer | NONE | Py | 2026-06-25 | **Deprioritized** | Thin unlicensed prototype |

## Group F — Learning Memory & Research Intelligence
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `open-spaced-repetition/ts-fsrs` | https://github.com/open-spaced-repetition/ts-fsrs | MIT | TS | 2026-12-17 | **Integration** | Already integrated (`v6.0.1`) |
| `open-spaced-repetition/srs-benchmark` | https://github.com/open-spaced-repetition/srs-benchmark | NONE | Py | 2026-11-19 | **Deprioritized** | PyTorch research suite |
| `ankitects/anki` | https://github.com/ankitects/anki | AGPL-3.0 | Rust/Py | 2026-12-16 | **Inspiration** | AGPL-3.0; deck/FSRS patterns |
| `stanford-oval/storm` | https://github.com/stanford-oval/storm | MIT | Py | 2025-09-30 | **Inspiration** | Multi-perspective grounded synthesis |
| `HKUDS/LightRAG` | https://github.com/HKUDS/LightRAG | MIT | Py | 2026-12-16 | **Inspiration** | Dual-level graph + vector RAG |

## Group G — Document Processing & Local Search
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `tursodatabase/libsql` | https://github.com/tursodatabase/libsql | MIT | C/Rust | 2026-12-16 | **Deprioritized** | `node:sqlite` suffices |
| `asg017/sqlite-vec` | https://github.com/asg017/sqlite-vec | Apache-2.0/MIT | C | 2026-05-18 | **Integration** | Already in `VectorSearchService` |
| `mozilla/pdf.js` | https://github.com/mozilla/pdf.js | Apache-2.0 | JS | 2026-12-16 | **Integration** | Already in `src/ingestion/` |
| `docling-project/docling` | https://github.com/docling-project/docling | MIT | Py | 2026-12-16 | **Adaptation** | Optional Python sidecar for complex PDFs |
| `microsoft/markitdown` | https://github.com/microsoft/markitdown | MIT | Py | 2026-12-14 | **Adaptation / Inspiration** | Converter registry pattern |
| `naptha/tesseract.js` | https://github.com/naptha/tesseract.js | Apache-2.0 | JS | 2026-05-17 | **Integration** | Already in `ocrService.ts` |

## Group H — Desktop Architecture & Local-First Synchronization
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `tauri-apps/tauri` | https://github.com/tauri-apps/tauri | Apache-2.0/MIT | Rust | 2026-12-17 | **Inspiration / Candidate** | Lightweight WebView alternative (`crates/tauri/src/scope/`) |
| `electron/electron` | https://github.com/electron/electron | MIT | C++/TS | 2026-12-17 | **Integration** | Current runtime (Electron 44) |
| `automerge/automerge` | https://github.com/automerge/automerge | MIT | Rust/JS | 2026-12-16 | **Deprioritized** | Defer CRDTs until P2P sync |
| `yjs/yjs` | https://github.com/yjs/yjs | MIT | JS | 2026-12-14 | **Deprioritized** | Defer until collaborative editing |
| `electric-sql/pglite` | https://github.com/electric-sql/pglite | Apache-2.0 | TS/WASM | 2026-12-16 | **Deprioritized** | `node:sqlite` is faster/lighter |

## Group I — AI Infrastructure & Personal Intelligence
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `mlc-ai/web-llm` | https://github.com/mlc-ai/web-llm | Apache-2.0 | TS | 2026-12-12 | **Adaptation** | Optional WebGPU fallback |
| `huggingface/transformers.js` | https://github.com/huggingface/transformers.js | Apache-2.0 | JS | 2026-12-16 | **Integration / Adaptation** | In-process embeddings/Whisper without Ollama |
| `ggml-org/llama.cpp` | https://github.com/ggml-org/llama.cpp | MIT | C++ | 2026-12-17 | **Inspiration** | Wrapped by Ollama |
| `khoj-ai/khoj` | https://github.com/khoj-ai/khoj | AGPL-3.0 | Py | 2026-08-02 | **Inspiration** | AGPL-3.0; file indexing UX |
| `lfnovo/open-notebook` | https://github.com/lfnovo/open-notebook | MIT | TS/Py | 2026-12-17 | **Inspiration** | `open_notebook/graphs/`, study guides |
| `Mintplex-Labs/anything-llm` | https://github.com/Mintplex-Labs/anything-llm | MIT | JS | 2026-12-17 | **Inspiration / Adaptation** | `collector/`, `server/utils/` provider adapters |
| `ollama/ollama` | https://github.com/ollama/ollama | MIT | Go/C++ | 2026-12-17 | **Integration** | Current local adapter |

## Group J — Code Execution & Interactive Environments
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `judge0/judge0` | https://github.com/judge0/judge0 | GPL-3.0 | Ruby | 2026-12-14 | **Deprioritized** | GPL-3.0 + Docker/Rails/Postgres server |
| `engineer-man/piston` | https://github.com/engineer-man/piston | MIT | JS | 2026-07-31 | **Deprioritized** | Linux cgroup container server |
| `pyodide/pyodide` | https://github.com/pyodide/pyodide | MPL-2.0 | Py/C/TS | 2026-12-17 | **Integration** | Sandboxed WASM CPython in WebWorker |
| `microsoft/monaco-editor` | https://github.com/microsoft/monaco-editor | MIT | JS/TS | 2026-12-14 | **Integration / Adaptation** | Full IDE code lab |
| `codemirror/dev` | https://github.com/codemirror/dev | MIT | JS | 2026-04-15 | **Deprioritized (Archived)** | Use `@codemirror/*` packages |
| `tree-sitter/tree-sitter` | https://github.com/tree-sitter/tree-sitter | MIT | Rust/C | 2026-12-16 | **Adaptation** | `web-tree-sitter` WASM AST analysis |
| `skulpt/skulpt` | https://github.com/skulpt/skulpt | MIT | Py/JS | 2026-12-10 | **Deprioritized** | Inferior to Pyodide |
| `jupyterlite/jupyterlite` | https://github.com/jupyterlite/jupyterlite | BSD-3-Clause | TS/Py | 2026-12-15 | **Inspiration** | Client-side Pyodide notebook UX |
| `jupyterlab/jupyterlab` | https://github.com/jupyterlab/jupyterlab | BSD-3-Clause | TS/Py | 2026-12-16 | **Deprioritized** | Too heavy / server-coupled |

## Group K — Knowledge Workspaces & Visual Design
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `penpot/penpot` | https://github.com/penpot/penpot | MPL-2.0 | Clojure/TS | 2026-12-17 | **Deprioritized** | Design tool outside scope |
| `AppFlowy-IO/AppFlowy` | https://github.com/AppFlowy-IO/AppFlowy | AGPL-3.0 | Dart/Rust | 2026-12-11 | **Deprioritized** | AGPL-3.0 + Flutter |
| `logseq/logseq` | https://github.com/logseq/logseq | AGPL-3.0 | ClojureScript | 2026-12-17 | **Inspiration** | AGPL-3.0; block-level backlinks |
| `obsidianmd/obsidian-sample-plugin` | https://github.com/obsidianmd/obsidian-sample-plugin | 0BSD | TS | 2026-12-17 | **Inspiration** | Clean plugin manifest API |
| `zotero/zotero` | https://github.com/zotero/zotero | AGPL-3.0 | JS | 2026-12-16 | **Inspiration** | AGPL-3.0; CSL/BibTeX citation models |

## Group L — AI Evaluation & Quality Assurance
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `HumanSignal/label-studio` | https://github.com/HumanSignal/label-studio | Apache-2.0 | Py/TS | 2026-12-17 | **Deprioritized** | Heavy Django labeling app |
| `promptfoo/promptfoo` | https://github.com/promptfoo/promptfoo | MIT | TS | 2026-12-16 | **Integration (Dev/CI)** | TS-native evals for Tutor/Breaker |
| `openai/evals` | https://github.com/openai/evals | MIT | Py | 2026-04-14 | **Deprioritized** | Python-centric; `promptfoo` fits better |
| `vibrantlabsai/ragas` | https://github.com/vibrantlabsai/ragas | Apache-2.0 | Py | 2026-11-14 | **Independent Reimplementation** | Faithfulness & context-recall formulas |
| `langfuse/langfuse` | https://github.com/langfuse/langfuse | MIT+EE | TS | 2026-12-17 | **Inspiration** | Local SQLite trace/span schema |

## Group M — Reverse-Engineering Infrastructure
| Repository | Canonical URL | License | Lang | Last Push | Classification | Reason / Key Paths |
|---|---|---|---|---|---|---|
| `morluto/rea` | https://github.com/morluto/rea | MIT | TS | 2026-12-17 | **External Dev Tool Only** | Node `>=24.22.1` mismatch, 43 deps; see `REA_EVALUATION.md` |
