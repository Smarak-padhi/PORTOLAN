# Phase I — AI Provider & Dependency Strategy

> **Core Mandate:** Ollama must NOT be a mandatory dependency. Portolan must deliver high value on 4 GB / 8 GB student laptops with no dedicated GPU and no large model downloads.

---

## 1. Deterministic vs. AI Workloads (Eliminating Unnecessary LLM Calls)
| Capability | Deterministic / Algorithmic Engine (Zero LLM) | When LLM Adds Genuine Value |
|---|---|---|
| **Document Indexing & Search** | `pdfjs-dist` + SQLite FTS5 + BM25 + `transformers.js` MiniLM embeddings (~23 MB ONNX) | Query expansion, multi-doc synthesis |
| **Spaced Repetition** | `ts-fsrs` scheduling, confidence calibration, leech detection | Generating paraphrased/transfer card variants |
| **DSA Correctness & Complexity** | **Pyodide (WASM)** unit tests + `web-tree-sitter` AST anti-patterns + empirical timing ($T(2N)/T(N)$) | Socratic hints, explaining *why* a hash map fits |
| **Assignment Breakdown** | Heading/rubric parser + deadline slicer | Customizing milestones to student's weak topics |
| **Hackathon & Job Radar** | 11 ATS JSON APIs (`ats-job-board-apis`) + Codeforces API + SSRF-safe RSS/OpenGraph + deterministic 4-axis scoring (`HACKATHON RADAR`) | Tailoring cover/prep plans (with PII redaction) |
| **Project Discovery & Repo Scan** | `project-mentor` style AST/file/manifest scanner | Architecture trade-off defense & Socratic probing |

---

## 2. Five Supported AI Usage Modes

| Mode | Runtime / Credentials | Student Laptop Fit (4/8 GB) | Privacy / Egress | Notes |
|---|---|---|---|---|
| **Mode 0: Zero Generative AI** | Pure deterministic + FTS5 + FSRS + Pyodide + `tree-sitter` | **Excellent** (0 VRAM, 0 API cost) | **100% Offline** | App must be 100% usable in Mode 0. |
| **Mode 1: In-Process Micro-Models** | `transformers.js` (ONNX WASM/WebGPU) for embeddings (`all-MiniLM-L6-v2`, ~23 MB) & optional Whisper | **Good** (runs on CPU/iGPU) | **100% Offline** (after 1-time opt-in weight download) | Powers `VectorSearchService` without Ollama! |
| **Mode 2: Optional Local LLM** | `LocalOllamaAdapter` (`127.0.0.1:11434`) or `web-llm` (WebGPU) | **8–16 GB RAM** (1B–3B models); poor on 4 GB | **100% Offline** | Never auto-required; warn that 1B–3B models have reasoning limits. |
| **Mode 3: User-Provided API Keys (BYOK)** | OpenAI, Anthropic, Google Gemini API, Groq, OpenRouter | **Excellent** (zero local RAM/GPU load) | **Explicit Opt-In Egress** + PII redaction (`Resume-Matcher` pattern) | Stored in OS keychain via Electron `safeStorage` (fixing volatile broker). |
| **Mode 4: Future Managed Service** | Portolan-hosted proxy with token budgets | **Excellent** | Explicit opt-in + user-controlled data policy | Optional future tier; never required for core features. |

---

## 3. Official Provider Rules & Free-Tier Reality (Verified 2026)
- **Consumer Subscriptions Are NOT APIs:**
  - **Anthropic (Claude Pro/Max):** Consumer OAuth in third-party harnesses is **strictly prohibited** and actively blocked at runtime; requires Anthropic Console API key.
  - **OpenAI (ChatGPT Plus/Pro):** Consumer Terms forbid third-party app embedding; requires OpenAI Platform API key.
  - **No session-cookie scraping or unauthorized browser automation** will ever be used in Portolan.
- **Legitimate Free-Tier APIs (with Honest Privacy Warnings):**
  - **Google Gemini API Free Tier (AI Studio):** $0, no card required (~5–10 RPM). **Warning:** Free-tier prompts may be used by Google to improve models—Portolan must display a clear privacy notice before enabling.
  - **Groq Free Tier:** ~30 RPM / ~1,000 RPD / ~8,000 TPM; Groq states API prompts are **not** used for training.
  - **OpenRouter `:free`:** 20 RPM / 50 RPD (`<$10` credits) or 1,000 RPD (`>=$10` credits); subject to upstream provider logging.
  - **GitHub Models:** **Retired July 30, 2026** — do NOT implement.

---

## 4. Cost, Token-Budget & Hybrid Routing Design
- **Context Compression:** Send only top-3 FTS5/vector chunks (<=1,200 tokens) + structured AST summary rather than raw files.
- **Response Caching:** Cache deterministic explanations, rubric parses, and embedding vectors in SQLite keyed by `(content_hash, prompt_version)`.
- **Hybrid Task Router:** Route trivial classification/tagging to Mode 0/1; route Socratic hints & project defense to user's chosen Mode 2 or Mode 3 provider with per-session token budget caps.
