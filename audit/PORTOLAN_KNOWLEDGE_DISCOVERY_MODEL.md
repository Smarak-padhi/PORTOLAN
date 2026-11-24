# Portolan Knowledge Discovery Model
## Four-Tier Relationship Taxonomy & Provenance Invariants

**Mission ID:** `PORTOLAN-ROADMAP-007`  
**Document Ref:** `audit/PORTOLAN_KNOWLEDGE_DISCOVERY_MODEL.md`  
**Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Date:** 2026-11-24  
**Status:** Approved & Implemented  

---

## 1. Executive Axiom & Epistemological Stance

Portolan adheres to a strict epistemological boundary:

> **Portolan is a map for navigating what you know — not an autonomous agent that decides what your knowledge means.**

Academic tools often fabricate certainty by presenting statistical cosine similarities or unverified LLM associations as "facts" or "graph links". This pollutes knowledge graphs with hallucinations and confuses students.

Portolan defines an explicit **Four-Tier Relationship Taxonomy**:

```mermaid
flowchart TD
    subgraph Tiers["Four-Tier Relationship Taxonomy"]
        T1["1. Source-Backed Connection\n(Verified Citation, Document Anchor, Explicit Reference)"]
        T2["2. System-Derived Connection\n(Deterministic: Same Course, Shared Verified Topic)"]
        T3["3. Suggested Connection\n(Candidate match pending review: Shared concept, Lexical overlap)"]
        T4["4. User-Created Connection\n(Deliberate student linkage with personal note/rationale)"]
    end

    T3 -- "Student accepts in Discovery Inbox" --> T4
    T3 -- "Student dismisses" --> Discard["Dismissed (Suppressed from repeating)"]
    T1 -. "Evidence anchor" .-> T4
```

---

## 2. Taxonomy Definitions & Provenance Rules

### Tier 1: Source-Backed Connections (`SOURCE_BACKED`)
- **Definition:** Direct, indisputable relationship supported by verifiable text in primary source files.
- **Evidence Anchor:** Exact document ID, page number, citation chunk ID, and source excerpt text.
- **Examples:**
  - Course syllabus explicitly citing textbook chapter (e.g. *Boyd Ch 4, p. 128*).
  - Milestone explicitly linked to a homework problem set file and cited section.
  - Research paper citation explicitly citing prior work (e.g., *He et al. 2015*).
- **Mutability:** Derived and refreshed from documents; cannot be overwritten by user edits without updating the source citation.

### Tier 2: System-Derived Connections (`SYSTEM_DERIVED`)
- **Definition:** Inferred via deterministic metadata or catalog structures without machine learning hallucination.
- **Evidence Anchor:** Shared metadata attributes (e.g., shared `courseId`, shared subject code, or identical verified topic label).
- **Examples:**
  - Two lecture files grouped because both reside in `course_cs182` folder root.
  - A note and a document sharing the exact normalized topic `"Convex Optimization"`.
- **Presentation:** Displayed with dashed lines or distinct subtle indicators on the map; never promoted to source-backed.

### Tier 3: Suggested Connections (`SUGGESTED`)
- **Definition:** Candidate relationships identified by discovery algorithms (shared extracted concepts, cross-course terminology overlap, assignment-to-lecture relevance).
- **Review Lifecycle:**
  - `PENDING`: Awaiting student inspection in the Discovery Inbox.
  - `ACCEPTED`: Explicitly approved by the student → converted into a User-Created / Accepted Link.
  - `DISMISSED`: Rejected by the student → suppressed from future discovery runs unless new source evidence appears.
  - `SUPERSEDED`: Replaced by a more specific, higher-confidence suggestion or direct source citation.
- **Invariant:** **Suggested connections NEVER appear as established graph edges or nodes on the knowledge map until student acceptance.**

### Tier 4: User-Created Connections (`USER_CREATED`)
- **Definition:** Deliberate links forged by the student through the cartographic canvas, note editor, or by accepting a suggested connection.
- **Attributes:** Source node ID, Target node ID, Relationship kind (e.g., `explains`, `prerequisite_for`, `implements`, `complements`), user notes/explanation, timestamp.
- **Invariant:** User-created connections retain user authorship provenance and are never silently converted into immutable source citations.
