/**
 * Pure Context Budgeting & Cost Estimation (Zero Dependencies)
 *
 * Implements deterministic token estimation, message truncation/prioritization,
 * and per-model USD cost estimation for the unified AI Gateway.
 */

import type {
  AiContextBoundary,
  AiContextBudgetResult,
  AiMessage,
  AiProviderId,
} from './types.js'

export interface AiModelPricing {
  readonly inputPer1MUsd: number
  readonly outputPer1MUsd: number
}

const MODEL_PRICING_TABLE: Readonly<Record<string, AiModelPricing>> = {
  // OpenAI
  'gpt-4o-mini': { inputPer1MUsd: 0.15, outputPer1MUsd: 0.6 },
  'gpt-4o': { inputPer1MUsd: 2.5, outputPer1MUsd: 10.0 },
  'gpt-4.1-mini': { inputPer1MUsd: 0.4, outputPer1MUsd: 1.6 },
  'gpt-4.1': { inputPer1MUsd: 2.0, outputPer1MUsd: 8.0 },
  'o4-mini': { inputPer1MUsd: 1.1, outputPer1MUsd: 4.4 },
  // Anthropic
  'claude-3-5-haiku-latest': { inputPer1MUsd: 0.8, outputPer1MUsd: 4.0 },
  'claude-3-7-sonnet-latest': { inputPer1MUsd: 3.0, outputPer1MUsd: 15.0 },
  'claude-sonnet-4-20250514': { inputPer1MUsd: 3.0, outputPer1MUsd: 15.0 },
  // Gemini
  'gemini-2.5-flash': { inputPer1MUsd: 0.15, outputPer1MUsd: 0.6 },
  'gemini-2.5-pro': { inputPer1MUsd: 1.25, outputPer1MUsd: 10.0 },
  // Groq
  'llama-3.3-70b-versatile': { inputPer1MUsd: 0.59, outputPer1MUsd: 0.79 },
  'llama-3.1-8b-instant': { inputPer1MUsd: 0.05, outputPer1MUsd: 0.08 },
  // OpenRouter free / default
  'meta-llama/llama-3.3-70b-instruct:free': { inputPer1MUsd: 0, outputPer1MUsd: 0 },
}

const PROVIDER_FALLBACK_PRICING: Readonly<Record<AiProviderId, AiModelPricing>> = {
  deterministic: { inputPer1MUsd: 0, outputPer1MUsd: 0 },
  'local-ollama': { inputPer1MUsd: 0, outputPer1MUsd: 0 },
  'chatgpt-siwc': { inputPer1MUsd: 0, outputPer1MUsd: 0 }, // Covered by ChatGPT subscription
  openai: { inputPer1MUsd: 0.5, outputPer1MUsd: 1.5 },
  groq: { inputPer1MUsd: 0.59, outputPer1MUsd: 0.79 },
  openrouter: { inputPer1MUsd: 0.5, outputPer1MUsd: 1.5 },
  gemini: { inputPer1MUsd: 0.15, outputPer1MUsd: 0.6 },
  anthropic: { inputPer1MUsd: 0.8, outputPer1MUsd: 4.0 },
}

export function estimateTokenCount(text: string): number {
  if (!text) return 0
  return Math.max(1, Math.ceil(text.length / 4))
}

export function estimateMessageTokens(message: AiMessage): number {
  let total = 4 + estimateTokenCount(message.content)
  if (message.parts && message.parts.length > 0) {
    let partsTokens = 0
    for (const part of message.parts) {
      if (part.type === 'text') {
        partsTokens += estimateTokenCount(part.text)
      } else if (part.type === 'image_base64') {
        partsTokens += 256
      }
    }
    total = Math.max(total, 4 + partsTokens)
  }
  return total
}

export function estimateMessagesTokens(messages: readonly AiMessage[]): number {
  let total = 0
  for (const m of messages) {
    total += estimateMessageTokens(m)
  }
  return total
}

export function estimateCostUsd(
  providerId: AiProviderId,
  modelId: string,
  promptTokens: number,
  completionTokens: number
): number {
  if (providerId === 'deterministic' || providerId === 'local-ollama' || providerId === 'chatgpt-siwc') {
    return 0
  }
  const pricing = MODEL_PRICING_TABLE[modelId] ?? PROVIDER_FALLBACK_PRICING[providerId]
  const inputCost = (Math.max(0, promptTokens) / 1_000_000) * pricing.inputPer1MUsd
  const outputCost = (Math.max(0, completionTokens) / 1_000_000) * pricing.outputPer1MUsd
  return Math.round((inputCost + outputCost) * 1_000_000) / 1_000_000
}

/**
 * Prioritizes system prompt + most recent user/assistant turns within
 * `boundary.maxContextTokens - boundary.maxOutputTokens`.
 * Truncates oversized individual messages cleanly if needed.
 */
export function applyContextBudget(
  messages: readonly AiMessage[],
  boundary: AiContextBoundary
): AiContextBudgetResult {
  const availableInputTokens = Math.max(
    128,
    boundary.maxContextTokens - Math.max(0, boundary.maxOutputTokens)
  )

  if (messages.length === 0) {
    return {
      messages: [],
      estimatedInputTokens: 0,
      truncated: false,
      omittedMessagesCount: 0,
    }
  }

  const systemMessages = messages.filter((m) => m.role === 'system')
  const nonSystemMessages = messages.filter((m) => m.role !== 'system')

  const keptSystem: AiMessage[] = []
  let usedTokens = 0
  let truncated = false

  for (const sys of systemMessages) {
    const tokens = 4 + estimateTokenCount(sys.content)
    if (usedTokens + tokens <= Math.floor(availableInputTokens * 0.45)) {
      keptSystem.push(sys)
      usedTokens += tokens
    } else {
      const budgetChars = Math.max(120, Math.floor(availableInputTokens * 0.35) * 4)
      const clipped =
        sys.content.length > budgetChars
          ? `${sys.content.slice(0, budgetChars)}\n[...system context truncated for token budget]`
          : sys.content
      keptSystem.push({ role: 'system', content: clipped })
      usedTokens += 4 + estimateTokenCount(clipped)
      truncated = true
      break
    }
  }

  const keptTail: AiMessage[] = []
  let omittedMessagesCount = 0

  for (let i = nonSystemMessages.length - 1; i >= 0; i--) {
    const msg = nonSystemMessages[i]!
    const msgTokens = estimateMessageTokens(msg)

    if (usedTokens + msgTokens <= availableInputTokens) {
      keptTail.unshift(msg)
      usedTokens += msgTokens
    } else if (keptTail.length === 0) {
      // Must preserve at least the latest user message, truncated to fit remaining budget
      const imageParts = msg.parts?.filter((p) => p.type === 'image_base64') ?? []
      const imageTokens = imageParts.length * 256
      const remainingTokens = Math.max(32, availableInputTokens - usedTokens - 4 - imageTokens)
      const maxChars = remainingTokens * 4
      const clipped =
        msg.content.length > maxChars
          ? `${msg.content.slice(0, maxChars)}\n[...truncated to fit context budget]`
          : msg.content
      keptTail.unshift({
        role: msg.role,
        content: clipped,
        ...(imageParts.length > 0
          ? { parts: [{ type: 'text' as const, text: clipped }, ...imageParts] }
          : {}),
      })
      usedTokens += 4 + estimateTokenCount(clipped) + imageTokens
      truncated = true
    } else {
      omittedMessagesCount += 1
      truncated = true
    }
  }

  return {
    messages: [...keptSystem, ...keptTail],
    estimatedInputTokens: usedTokens,
    truncated,
    omittedMessagesCount,
  }
}
