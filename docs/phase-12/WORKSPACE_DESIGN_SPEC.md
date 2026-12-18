# Workspace Design Specification

All six primary workspaces share the Phase 12 semantic token palette, `Newsreader` editorial headings, `Plus Jakarta Sans` UI body, and zero-overlap responsive layouts verified at `1366×768` and `1280×720`.

1. **Compass (`DailyCompassView` + Meridian Dock):**
   - Hero header (*"Your course today"*) with theme-appropriate cartographic/celestial ornament and single primary CTA (`Start study session`).
   - Available/planned/buffer time budget (`90 min available`), prioritized actionable items (`Start`, `Postpone`, `Dismiss`, `Complete`), upcoming exam/due review/project milestone cards.
   - Right-hand **Meridian Dock** (`CompanionDialogueFlap`) with live `Connected` / `Offline` pill, active context chips, and direct prompt composer.
2. **Courses (`AcademicIntelligencePanel`):**
   - Course switcher, University & Syllabus extractor, Local/Drive/Web Resource Navigator, PDF reader + OCR ingestion, Study Folio Markdown + KaTeX editor, and FSRS Flashcard review.
3. **Practice (`DsaWorkspace`):**
   - Lazy-loaded split layout: Curriculum/problem browser + statement/examples/hints/evidence on the left; CodeMirror 6 editor (`DsaCodeEditor`), wrapped action toolbar (`Run Tests`, `Submit & Record Evidence`), stdout/test-case results, and Optimization Mentor on the right.
4. **Projects (`ProjectStudioWorkspace`):**
   - 18-dossier Project Catalogue, custom project creation, read-only Repository Intelligence scanner, 10-step Design Mentor + ADR generator, Walkthroughs/Mermaid diagrams, and Defense Coach.
5. **Career & Radar (`CareerWorkspace` & `RadarWorkspace`):**
   - Unified hub with clean sub-tabs separating Hackathon & Opportunity Radar, Target Role Roadmaps, Resume Vault + PDF export, SQL Practice Runner, and Interview Lab.
6. **Companion (`UniversalCompanionView`):**
   - Full-canvas Meridian conversation, 8-stage Learning Evidence inspector with reversible overrides, Knowledge Map (`KnowledgeGraph`), and editable Personal Memory vault.
