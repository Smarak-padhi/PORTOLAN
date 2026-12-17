# Shared Portolan Companion Architecture

> **Design Principle:** The Companion is a **shared domain intelligence layer** in `@portolan/domain`, NOT a giant centralized god-class, unrestricted autonomous agent, or mandatory cloud service.

---

## 1. Architecture Diagram
```mermaid
flowchart TB
  subgraph Workspaces["Consumer Workspaces (Renderer + IPC)"]
    Learn["Academic Workspace (Courses, Tutor, Folio)"]
    DSA["DSA Lab (Phase 2/3)"]
    Build["Project Studio (Phase 3)"]
    Radar["Hackathon Radar (Contract)"]
    Career["Career & Prep (Phase 4)"]
    CompassUI["Daily Compass Home"]
  end

  subgraph Domain["@portolan/domain (Pure TypeScript, Zero I/O)"]
    Passport["EngineeringPassport"]
    Evidence["LearningEvidenceEngine (8-Stage + Overrides)"]
    Policy["AdaptiveAssistancePolicy (8-Stage Ladder)"]
    Planner["DailyCompassPlanner (Deterministic Priority)"]
    Events["CompanionEvent Log Contract"]
  end

  subgraph Infra["apps/desktop Local Adapters"]
    SQLite["SQLite Companion & Evidence Store"]
    Search["UnifiedSearch + VectorSearch (RRF)"]
    AI["Capability-Based AiGateway (Modes 0-3)"]
  end

  Workspaces --> CompassUI
  Workspaces <--> Domain
  Domain <--> SQLite
  Domain --> Search
  Domain -.->|Optional Opt-In| AI
```

---

## 2. Minimal Domain Boundaries & Ownership
| Module (`@portolan/domain`) | Owns | Does NOT Own |
|---|---|---|
| `passport/` | `EngineeringPassport`, `validatePassport()`, discipline taxonomy | SQLite persistence, PII encryption |
| `evidence/` | `LearningEvidenceLevel`, `DemonstratedAbility`, `EvidenceOverride`, `computeVerifiedEvidenceLevel()`, `detectCrutchVelocity()` | UI rendering, raw PDF storage |
| `assistance/` | `AssistanceStage` (1–8), `selectNextAssistanceStage()`, escape-hatch rules | LLM HTTP calls, prompt templates |
| `compass/` | `DailyBriefingItem[]`, deterministic priority scoring (`buildDailyCompass()`) | Notifications OS daemon |
| `events/` | Typed `CompanionEvent` union (`CONCEPT_EXPOSED`, `ATTEMPT_RECORDED`, `EVIDENCE_VERIFIED`, `MISCONCEPTION_LOGGED`, `ADR_DEFENDED`, `EVIDENCE_CORRECTED`) | Event bus transport |

## 3. Storage & Integration Ports
Workspaces emit `CompanionEvent`s through small typed ports (`PassportPort`, `EvidencePort`, `CompanionEventPort`) implemented by SQLite repositories in `apps/desktop/src/companion/`. Every consumer workspace reads the same `SkillRecord[]` and `MistakeRecord[]` truth without cross-importing each other's internals.
