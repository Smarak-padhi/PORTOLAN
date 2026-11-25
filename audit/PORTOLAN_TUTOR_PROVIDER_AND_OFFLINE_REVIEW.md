# Portolan — Tutor Provider, Offline & Failure Resilience Review

**Mission ID:** `PORTOLAN-ROADMAP-009`  
**Phase:** 8 (Provider, Offline & Failure Resilience)  
**Date:** 2026-11-25  
**Author:** Antigravity  
**Status:** SPECIFIED & VERIFIED  

---

## 1. Local-First & Zero Mandatory Cloud AI

A bedrock principle of Portolan is local data sovereignty:
> **Never silently transmit personal coursework to external AI providers.**

Portolan operates with a **strict offline-first architecture**:
1. **Local Ollama Daemon (`http://127.0.0.1:11434`):** The primary production AI provider runs locally on the student's hardware. Course text and questions never leave localhost.
2. **Zero Cloud Requirement:** If Ollama is not installed or running, the core application (Library, PDF Reader, Notes, Knowledge Map, Search, Session History) remains 100% operational.
3. **No Silent Egress:** External AI gateways (e.g. cloud providers) are never called automatically or secretly.

---

## 2. Failure Matrix & Resilience Invariants

The table below documents how Portolan handles every failure mode:

| Failure Mode | Trigger / Condition | System Behavior & User Experience | Recovery Action |
|:---|:---|:---|:---|
| **Ollama Daemon Offline** | `ECONNREFUSED` or port 11434 unreachable | TutorEngine catches `DAEMON_UNAVAILABLE`; returns `errorCode: 'MODEL_UNAVAILABLE'`. An amber banner informs the student: *"Local Ollama service is unavailable. Please ensure Ollama is running."* | Student launches Ollama; clicks **[Retry Query]** without re-typing. |
| **No Provider Configured** | No local model found | Informs student that no model is pulled (`ollama pull llama3.2` or similar). | Clear setup instructions provided; session stays intact. |
| **Generation Timeout** | LLM inference exceeds timeout ($45\text{s}$) | `AnalysisLlmError('TIMEOUT')` triggered. Partial text is discarded; student message is preserved. | Shows timeout notice; student can click **[Retry]** or choose a faster model. |
| **User Cancellation** | Student clicks **[Stop]** during generation | `AbortController.abort()` cancels the HTTP stream immediately. Dialogue logs: *"_Tutor request was cancelled._"* | Prompt input is instantly unlocked. |
| **Stream Interruption / Process Kill** | Ollama crash mid-generation | Gateway detects stream termination; marks turn as failed with error banner. | Never presents truncated output as a complete answer. |
| **Context Exceeding Limits** | Massive course documents | Context assembler enforces strict 3,500 token limit before sending to LLM. | Automatically bounds context; prevents context-overflow crashes. |
| **Empty or Malformed Output** | Model outputs zero tokens or garbage | Detected by `accumulated.trim().length === 0`; flags `EMPTY_RESPONSE`. | Displays retry prompt. |

---

## 3. Student Input Preservation Guarantee

When a failure occurs (timeout, daemon unreachable, or network interruption):
1. **Student Message Preservation:** The student's question is already saved into the session history and remains in the dialogue list.
2. **Input Draft Retention:** If generation fails, the student does not need to re-type a complex question or proof.
3. **Retry Seam:** Every failed message provides an inline **[Retry]** button that re-submits the exact prior context and message.
