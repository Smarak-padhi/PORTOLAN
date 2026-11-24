# PORTOLAN — DISCOVERY DATA INTEGRITY & AUDIT TRAIL
**Mission ID:** `PORTOLAN-ROADMAP-007`  
**Phase:** 7 — Non-Destructive Storage, Isolation & Path Containment  
**Status:** IMPLEMENTED & EMPIRICALLY VERIFIED  
**Date:** 2026-11-24  

---

## 1. Zero Modification of Original Academic Materials

Portolan adheres strictly to a read-only policy regarding student source documents:
- Course PDFs, homework files, and textbook chapters remain strictly untouched in their original filesystem paths.
- All discovery metadata, topic indices, occurrences, and connection suggestions are stored within Portolan's local SQLite database (`ideas-vault.db`).
- File access is strictly read-only via Node's `fs` streams and SQLite FTS5 indexers.

---

## 2. Path Traversal & Containment Verification

In `apps/desktop/src/library/libraryStorage.ts`, the `relinkFolderRoot` method was hardened in Loop 008 against path traversal attacks:
```typescript
const isContained = isPathContained(newFilePath, resolvedNewPath)
if (!isContained) {
  throw new Error(`Security Violation: Relinked file path "${newFilePath}" escapes target folder "${resolvedNewPath}"`)
}
```
This guarantees that relative paths inside indexed folders cannot escape the designated folder root boundaries during root re-anchoring operations.

---

## 3. Dual-Namespace IPC Parity & Bridge Isolation

Discovery capabilities are exposed to the sandboxed renderer through strongly-typed IPC bridges supporting dual namespaces:
- `gravitas:discovery-*` (compatibility namespace)
- `portolan:discovery-*` (canonical namespace)

Exposed methods:
- `discoverTopics()`
- `listDiscoveredTopics(filter)`
- `generateConnectionSuggestions(options)`
- `listConnectionSuggestions(filter)`
- `acceptConnectionSuggestion(id, customRelationship)`
- `dismissConnectionSuggestion(id)`
- `getCrossCourseConcepts()`

No arbitrary SQL execution or direct file system write permissions are exposed to the renderer process.
