# Mascot & Character Exploration (R5)

**Current Codebase Reality:** `apps/desktop/src/renderer/components/studio/MascotFamily.tsx` (1,041 lines) and `SpecialistEngine.ts` (1,202 lines) still implement a 5-mascot Gravitas 2.0 cast (`Grav`, `Ada`, `Pixel`, `Cipher`, `Scout`) with 17 broken `.png` asset paths (deleted in Phase 8) and hardcoded author identity strings (`"Hello Smarak!"`).  
**Design Goal:** Replace the broken 5-mascot cast with **one** optional, adult-appropriate nautical companion direction (not finalized) that serves as a calm study guide during onboarding and contextual moments—never a noisy cartoon, never punitive, and **always dismissible / hideable** (`Hide companion` toggle in settings & header).

---

## 1. Five Original Character Concepts

| Concept | Form & Silhouette | Personality & Tone | Adult-Appropriateness & Engineering Fit | Risks |
|---|---|---|---|---|
| **1. Arctic Tern Cartographer** | Clean geometric line-art seabird holding or perched beside a minimalist brass divider/chart mark; 2–3 subtle states (resting, charting, pointing). | Observant, concise, long-distance navigator (arctic terns migrate pole-to-pole). | High: feels like an editorial/brand emblem (akin to O'Reilly/Penguin/Linear craft) rather than a childish pet. Scales cleanly to `16px`–`24px` monochrome SVG. | Can look generic if drawn as a flat clip-art bird; needs crisp geometric origami/cartographic linework. |
| **2. Living Brass Compass / Astrolabe** | Abstract geometric compass needle / gimbal ring that tilts subtly toward the active study target. | Quiet, instrument-like, zero anthropomorphic face. | Highest for skeptical 4th-year/professional engineers who dislike character mascots. | Lower emotional warmth for anxious 1st-year students during onboarding. |
| **3. Lighthouse Keeper (Lantern Emblem)** | Stylized architectural lighthouse silhouette or warm amber beacon beam on dark harbour slate. | Steady, reassuring, "fog-clearing" during exam crunch or missed-session recovery. | High for exam rescue & evening study; fits Deep Harbour palette naturally. | Slightly static; less agile as an inline contextual pointer. |
| **4. Octopus Explorer** | Stylized minimal cephalopod with 4–6 clean vector arms holding chart/code/book/compass tools. | Clever, multi-tasking, curious problem-solver. | Playful & memorable for hackathons/DSA; **risk:** leans playful/GitHub-Octocat-adjacent and may feel too busy at `20px`. | High risk of feeling derivative of GitHub's Octocat or feeling juvenile in formal academic/resume contexts. |
| **5. Paper Chart-Plane / Sextant Sprite** | Minimal folded-vellum chart dart or brass sextant prism. | Crisp, tactical, unobtrusive. | Very clean, zero-cringe; **risk:** less memorable as a named companion. | Low brand recall compared to Arctic Tern or Lighthouse. |

---

## 2. Naming Exploration (Unfinalized Candidates)

| Name | Origin / Maritime Resonance | Tone & Assessment |
|---|---|---|
| **Tern** *(Top candidate if Arctic Tern)* | Directly names the long-distance pelagic navigator; 1 syllable, crisp, memorable, zero-cringe. | Strongest literal + metaphorical fit. |
| **Meridian** *(Top candidate for Instrument/Compass)* | Nautical line of longitude; sounds calm, technical, and adult. | Works best for a compass/astrolabe or minimal companion brand. |
| **Orin** | Short, warm, approachable (echoes "orient"). | Good human-friendly name, slightly generic. |
| **Nori** | Crisp, friendly, 2 syllables. | Feels slightly culinary/casual in some regions. |
| **Pico** | SI prefix ($10^{-12}$) + compact size. | Cute for engineering, less nautical. |
| **Vela** *(New suggestion)* | Southern sky constellation *Vela* (the Sails), used in celestial navigation. | Evocative, distinctive, pairs with both Tern and Astrolabe directions. |
| **Knot** *(New suggestion)* | Nautical speed unit (1 nautical mile/hour) + knowledge graph node/knot. | Clever double meaning for engineering + sailing. |

---

## 3. Interaction Rules: Adult-Appropriate, Contextual, Optional

1. **Progressive Onboarding (Spotlight Tour):** Appears in the 3-step first-run modal and offers an optional 4-stop spotlight tour (`Daily Compass`, `Courses + Citations`, `Practice Lab`, `AI Mode 0/BYOK`). Students can re-trigger it anytime from `Help -> Chart Tour` (fixing the current one-shot `localStorage` trap).
2. **Contextual Guidance Without Noise:** Only surfaces when genuinely useful—e.g., first time opening an empty `Radar` feed, recovering after a 5-day gap (*"Welcome back—let's pick one 15-minute review to restart"* instead of *"You broke your streak!"*), or explaining why an AI turn is blocked in Mode 0.
3. **Strict Anti-Annoyance Controls:**
   - **One-click "Quiet Mode / Hide Companion":** Collapses the character emblem to a plain `16px` compass icon in the rail.
   - **Zero fake chat bubbles:** Never simulate fake background activity (`"Making lo-fi beats..."` in `SpecialistEngine.ts` must be deleted).
   - **Zero guilt/shame copy:** No exclamation-mark cheerleading (`"Amazing job!!"`), no red warning badges for missed study days.
