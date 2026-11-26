# PORTOLAN — EVOLUTION 017
## Phase A: FR-015-03 Structured Tag Matching

**File:** `apps/desktop/src/tutor/contextAssemblyService.ts` (`matchesCourseMetadata` & `queryPersonalNotes`)  
**Tests:** `apps/desktop/src/__tests__/evolution-017-hardening.test.ts`

---

## 1. Implemented Fix **[IMPLEMENTED & AUTOMATED-TESTED]**

- Replaced fragile SQL `tags_json LIKE '%CS202%'` substring matching with:
  1. Escaped SQL keyword `LIKE ... ESCAPE '\'` parameterization for `title` and `original_text`.
  2. Structured `JSON.parse(tagsJson)` array inspection (`matchesCourseMetadata`), matching **exact** normalized (`trim().toLowerCase()`) equality against `courseId`, `course.code`, or `course.title` (or `subject` column).
- **Verified Edge Cases:**
  - `CS202` no longer false-positives on `CS202L`.
  - Spaces, punctuation (`"Algorithmen & Bäume (2026)"`), Unicode, JSON-escaped quotes (`'Quote "Test"'`), SQL wildcards (`100%_coverage`), empty strings, and malformed JSON (`"{not-valid-json"`) all behave safely without crashing.
