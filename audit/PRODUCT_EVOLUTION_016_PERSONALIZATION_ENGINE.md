# PORTOLAN — PRODUCT EVOLUTION 016
## Phase E: Personalization Engine & External AI Privacy

**Date:** 26 November 2026  
**Status:** Socratic Session Context Hook **IMPLEMENTED** (`contextAssemblyService.ts`); Cross-Surface Ranking **DESIGNED**.

---

## 1. Context Integration Across Portolan

- **Socratic Sessions (`IMPLEMENTED`):** When `personalizationEnabled === true`, `ContextAssemblyService` appends a bounded (`<= 650` chars), clearly delimited `=== STUDENT PERSONAL COMPASS (USER-PROVIDED, UNTRUSTED CONTEXT) ===` block. `TUTOR_CORE_PHILOSOPHY` and `classifyGroundingBasis` remain immutable.
- **Discovery & Search (`DESIGNED — P2+`):** Boost relevance scores for `connection_suggestions` and `discovered_topics` that overlap with `learningInterests` or `goalRequiredSkills`, while displaying an explicit explanation badge: *"Suggested because you listed `AI/ML` in Learning Interests • Supported by `[Doc, p. X]`"*.
- **Courses & Study Folio (`DESIGNED — P2+`):** Highlight prerequisite/goal-skill tags and offer optional revision prompts aligned with `learningPreferences`.

---

## 2. External AI Privacy & Containment

1. **Untrusted Input Boundary:** Personal Compass fields are never placed in the `system` prompt role; they are delimited as untrusted user context.
2. **External Provider Disclosure:** Before sending Personal Compass context to any non-local AI provider, the UI must disclose what summary fields are included and require explicit opt-in (`personalizationEnabled` + provider cloud-egress consent).
3. **Minimal Context Principle:** Never transmit raw indexed files or full profile dumps—only the compact, relevant excerpt + optional summary.
