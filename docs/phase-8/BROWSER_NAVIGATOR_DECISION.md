# Browser Navigator Architecture Decision

Adopted **Option E (Controlled Tiered Combination)**: deterministic HTTP + official API adapters first, on-demand isolated `playwright-core` deferred to Phase 11 for JS-only portals, and zero permanent background browsers. See [RESOURCE_NAVIGATOR_ARCHITECTURE.md](./RESOURCE_NAVIGATOR_ARCHITECTURE.md).
