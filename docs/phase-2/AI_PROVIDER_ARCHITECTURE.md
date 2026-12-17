# AI Provider Architecture (Modes 0–4)

> **Core Invariant:** Primary academic, search, FSRS, and evidence workflows operate 100% deterministically in **Mode 0** with zero AI models installed.

---

## 1. Five-Mode Capability & Routing Matrix
| Mode | Engine | Capabilities | Privacy / Egress | Resource Target |
|---|---|---|---|---|
| **Mode 0** | Deterministic rules, FTS5, `ts-fsrs`, `pdfjs-dist`, `tesseract.js` | Search, flashcards, OCR, compass, evidence tracking | **100% Offline** | `0` extra RAM/VRAM |
| **Mode 1** | `transformers.js` (ONNX WASM/CPU, opt-in ~23 MB `all-MiniLM-L6-v2`) | Local embeddings for `VectorSearchService` | **100% Offline** after 1-time opt-in | Lazy-loaded, terminable worker |
| **Mode 2** | `LocalOllamaAdapter` (`127.0.0.1:11434` loopback only) | Chat, streaming, Socratic hints | **100% Offline** (loopback only) | User-managed (`llama3.2:1b`+); warn on 4 GB RAM |
| **Mode 3** | Opt-in BYOK Cloud APIs (OpenAI, Anthropic, Gemini API, Groq, OpenRouter) | Reasoning, complex synthesis, code critique | **Explicit Opt-In Egress** + PII redaction | `0` local GPU/RAM |
| **Mode 4** | Future Managed Portolan Service (deferred) | Managed routing + quotas | Explicit opt-in | `0` local GPU/RAM |

---

## 2. Official Auth, Security & Egress Rules
- **API Keys Only (No Subscription Scraping):** Consumer ChatGPT Plus/Pro and Claude Pro/Max subscriptions do **not** grant third-party API access; Portolan will never extract session cookies, reuse browser tokens, or bundle proxy bypasses. **GitHub Models** was retired July 30, 2026 and is excluded.
- **Credential Storage:** Upgrade `ModelCredentialBroker` (`packages/gateways/src/credentials/modelCredentialBroker.ts`) from volatile `Map` to Electron `safeStorage` encrypted persistence.
- **Egress & Prompt-Injection Controls:**
  1. `networkContainment.ts` blocks all non-loopback hosts unless the user explicitly enables a Mode 3 provider and acknowledges its data policy (with clear warning for free tiers like Gemini AI Studio Free Tier).
  2. Before any Mode 3 call, redact local paths, emails, tokens, and Passport PII; display exact context size and token cap.
  3. Wrap all retrieved PDF/repo chunks in untrusted-data delimiters so document text cannot override system instructions.
  4. Enforce `AbortSignal` cancellation, configurable TTFT/idle timeouts, and graceful fallback to Mode 0 when offline.

## 3. Deterministic vs. Generative Split
- **Strictly Deterministic (No LLM):** FSRS scheduling, Evidence level computation, Crutch Velocity detection, FTS5/RRF search ranking, PDF/OCR ingestion, Passport/Compass storage, `HACKATHON RADAR` scoring.
- **AI-Enhanced (Optional):** Socratic hint phrasing, concept explanations, transfer problem generation, and architectural tradeoff probing.
