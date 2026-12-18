# Phase 11 AI Provider Architecture, SIWC Feasibility & Cost/Eval Summary

## 1. Unified Provider Matrix (`@portolan/domain` `AiProviderAdapter`)

| Provider ID | Mode | Auth / Storage | Streaming & Cancel | Production Status |
|---|---|---|---|---|
| `deterministic` | `DETERMINISTIC` (Mode 0) | None (100% offline) | Deterministic | **Production-functional** (default) |
| `local-ollama` | `LOCAL_LLM` | Loopback `127.0.0.1` only | SSE + `AbortSignal` | **Production-functional** |
| `chatgpt-siwc` | `BYOK_CLOUD` | OAuth 2.0 + PKCE (`S256`) + Dynamic Client Registration (`safeStorage`) | SSE + `AbortSignal` | **Implemented & unit/mock-OAuth tested** (live `auth.openai.com` depends on user login & OpenAI Developer Terms) |
| `openai`, `groq`, `openrouter`, `gemini`, `anthropic` | `BYOK_CLOUD` | Per-profile `safeStorage` (`ModelCredentialBroker`) + persistent SQLite consent | SSE + `AbortSignal` | **Implemented & unit/mock-fetch tested** (live inference requires owner API keys) |

## 2. Official Sign in with ChatGPT (Phase 11C) Outcome
- **Verified Protocol:** OAuth 2.0 Authorization Code + PKCE (`S256`) + OIDC (`https://auth.openai.com/api/accounts/authorize`, `/oauth/token`) with Dynamic Client Registration (`dynamic_agent_client` + persistent `ext_agent_host_id`) and scopes `openid profile email offline_access resource.invoke chatgpt.tokens.use.direct`.
- **Implementation:** `packages/gateways/src/providers/chatgptSiwcAdapter.ts` + main-process loopback callback in `apps/desktop/src/ai/aiRouterService.ts`, tokens stored per-profile in `safeStorage`. Does not access or imply access to existing ChatGPT conversation history.
- **Compliance Note:** Labelled `"Continue with ChatGPT"` / `"Sign in with ChatGPT"`; BYOK and Ollama remain full alternatives.

## 3. Retrieval & Multimodal Evaluation (Phase 11D)
- **32-Query IR Benchmark (`irEvaluation.test.ts`):**
  - FTS5-only: `MRR@5 = 0.778`, `Recall@5 = 0.778`
  - Hybrid RRF (`sqlite-vec` + 256-dim local deterministic n-gram embeddings, zero Ollama required): `MRR@5 = 1.0`, `Recall@5 = 1.0`, `p95 = 1.6 ms`.
- **Multimodal Vision (`VISION` capability):** Supports `image/png`, `image/jpeg`, `image/webp` via OpenAI, Gemini, Anthropic, OpenRouter, SIWC, and Ollama; **fails closed with `EGRESS_BLOCKED`** unless explicit `multimodalConsent` + provider consent are granted.

## 4. Phase 11I Evaluation Dataset (`phase11iAiEvaluationSuite.test.ts`)
- Covers all 16 Section 10 dimensions in deterministic fixture mode (`$0` external spend). Live-model inference evals were not executed without explicit owner API credentials/spend authorization.
