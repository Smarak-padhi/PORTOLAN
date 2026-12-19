# Component Reference Evaluation (18 Owner-Supplied URLs)

All 18 URLs returned HTTP 200 and were inspected via live browser session (`browser` subagent across `21st.dev`, `shadcn/ui`, and `skiper-ui.com`) without bypassing auth or paywalls.

| Reference URL | Purpose & Observed Interaction | License / Deps | Portolan Equivalent & Disposition |
|---|---|---|---|
| `https://21st.dev/@designali-in/components/shiny-button` | Animated CTA sheen/hover button | React + Tailwind | **Adopt selectively:** `SelectiveShinyButton.tsx` (one-shot hover/milestone sheen on primary Compass CTA, no constant glow) |
| `https://21st.dev/@berlix/components/checkbox` | Minimalistic animated checkbox | `motion`, React, Tailwind | **Adopt:** `PortolanCheckbox.tsx` replacing unused `.tactile-checkbox` & all raw TSX checkboxes |
| `https://21st.dev/@uiable/components/checkbox-todo-list` | Interactive task list with strike-through & progress | MIT; `lucide-react`, `framer-motion` | **Adopt:** `DailyCompassView` interactive checklist with undo toast & real progress |
| `https://21st.dev/@cycloto/components/scroll-gradient-reveal` | Pinned WebGL/CSS scroll reveal hero | MIT; React, Tailwind | **Deferred to Phase 13:** Public website / landing page scope (Section 25) |
| `https://21st.dev/@chetanverma16/components/animated-tabs` | Animated active tab indicator | MIT; `framer-motion` | **Adopt:** `LazyMotion` `layoutId` active indicator in `InstrumentSpine` & workspace tabs |
| `https://21st.dev/@xevrion/components/xevrion-collapsible-sidebar` | Smooth collapse to icon rail with label hide | MIT; `motion` | **Adopt:** Refined `InstrumentSpine.tsx` (`56px`/`216px`, `180–240ms`, collapsed tooltips, persisted default) |
| `https://21st.dev/@ln-dev7/components/dorpdown-navigation` | Grouped navigation submenus | MIT; `lucide-react`, `framer-motion` | **Adopt pattern:** Consolidated double tab bars in `App.tsx` without competing nav |
| `https://21st.dev/@shaban/components/search-modal` | Categorized keyboard command modal | `lucide-react`, React | **Adopt:** Upgraded `UnifiedSearchModal.tsx` (`>`, `@`, `#`, `?` prefixes, quick commands, `lucide-react`) |
| `https://21st.dev/@ddoemonn/components/reorder-list` | Pointer + keyboard reorderable list | MIT; `motion` | **Adopt:** Pointer + keyboard task reordering in `DailyCompassView.tsx` |
| `https://21st.dev/@preetsuthar17/components/resizable` | Accessible split panels | `react-resizable-panels`, `lucide-react` | **Original lightweight equivalent:** `ResizableSplitPane.tsx` (avoids adding new package, fits bundle budget) |
| `https://21st.dev/@ddoemonn/components/task-steps` | Animated step checklist (`Queued` -> `Done`) | MIT; `motion` | **Adopt selectively:** Real-state step rail in Onboarding & `MeridianActivityBar` |
| `https://21st.dev/@monolythdev/components/ai-agent-pipeline` | Live agent node flow & execution log | MIT; `framer-motion` | **Adopt cautiously:** Optional `"View activity"` drawer in Companion showing **only** real observable events |
| `https://github.com/shadcn-ui/ui` & `https://ui.shadcn.com/docs/components` | 60+ accessible Radix/Base primitives & Command/AI elements | MIT open source | **Conceptual reference:** Adapted accessibility/focus/keyboard patterns directly into token-driven TSX |
| `https://skiper-ui.com/` & `https://skiper-ui.com/v1/preview/skiper2` | Dynamic Island multi-state morphing pill | Freemium (`Motion.dev`) | **Original adaptation:** `MeridianActivityBar.tsx` in topbar (no iOS notch imitation, real tasks only) |
| `https://skiper-ui.com/v1/skiper4` & `https://skiper-ui.com/v1/skiper26` | Animated theme toggles + View Transition API | Free w/ attribution (`framer-motion`) | **Original adaptation:** `document.startViewTransition` theme switch in `App.tsx` + `PersonalCompassModal` |
