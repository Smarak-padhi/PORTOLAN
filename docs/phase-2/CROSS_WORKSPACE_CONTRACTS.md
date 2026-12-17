# Cross-Workspace Contracts & End-to-End Journeys

> **Note:** These 5 journeys validate the shared `@portolan/domain` contracts across workspaces. Production implementation of DSA Lab, Project Studio, Radar, and Career remains scheduled for Phases 2–4.

---

## 1. Validation Journeys (A–E)
- **Journey A — Academic Learning → DSA:** Student studies linked lists in `Academic` → solves exercises at `assistanceLevel === 0` (`INDEPENDENTLY_DEMONSTRATED` / `RETAINED`) → `DSA Lab` queries `EvidencePort.listSkills({ domain: 'data-structures' })` and skips trivial linked-list intro drills in favor of medium pointer-manipulation + FSRS spaced review.
- **Journey B — DSA Optimization:** Student submits a working $O(N^2)$ nested-loop solution → `DSA Lab` verifies correctness via test suite **first**, runs empirical $T(2N)/T(N)$ timing + structural AST cues (never claiming exact Big-O from naive loop-count heuristics), and triggers Stage 3–5 assistance (*"What data structure avoids the inner linear scan?"*).
- **Journey C — Project Architecture Mentorship:** Student picks a project → `Project Studio` asks for scale/offline/budget constraints before any stack is named, presents trade-offs, logs an `ArchitecturalDecisionRecord` (`chosenOption`, `rejectedAlternatives`, `tradeOffs`), and probes reasoning (`EXPLAINED`).
- **Journey D — Hackathon Readiness:** `Hackathon Radar` emits a `RadarFeedEnvelope` (`@portolan/domain/src/radar/types.ts`) → Companion diffs `opportunity.eligibility.requiredSkills` against verified `SkillRecord[]` → surfaces missing prerequisites and a milestone prep plan.
- **Journey E — Placement Readiness:** Student imports a job description → Companion compares job requirements against `DemonstratedAbility[]` + `EngineeringPassport` → outputs a factual gap list and study plan without fabricating resume claims or unverified proficiencies.

---

## 2. Shared Integration Contracts
- All cross-workspace communication flows through `@portolan/domain` types (`SkillRecord`, `DemonstratedAbility`, `MistakeRecord`, `ArchitecturalDecisionRecord`, `RadarFeedEnvelope`, `CompanionEvent`) keyed by stable `skillId` / `conceptId` / `projectId` UUIDs—zero direct cross-module imports between workspaces.
