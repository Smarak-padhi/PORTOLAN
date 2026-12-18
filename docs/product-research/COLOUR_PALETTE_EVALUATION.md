# Colour Palette Evaluation & WCAG 2.2 Audit (R5)

**Verification Method:** All contrast ratios below were **mathematically calculated directly from the stated 6-digit hex values** using the W3C WCAG 2.2 relative luminance formula ($L = 0.2126 R + 0.7152 G + 0.0722 B$, $CR = (L_1 + 0.05)/(L_2 + 0.05)$). Zero ratios are estimated or copied.

---

## 1. Existing Portolan Codebase Audit (`telemetryCodexTokens.ts`)

| System | Pair | Hex Values | Calculated CR | WCAG 2.2 AA (4.5:1 / 3:1) |
|---|---|---|---|---|
| **Telemetry Slate (Dark)** | `bgMain` / `textPrimary` | `#0D0F11` / `#EDEAE3` | **15.98:1** | Pass (AAA) |
| **Telemetry Slate (Dark)** | `bgMain` / `textMuted` | `#0D0F11` / `#677582` | **4.06:1** | **FAIL** (< 4.5:1 normal text) |
| **Telemetry Slate (Dark)** | `bgMain` / `accentBrass` | `#0D0F11` / `#D4A373` | **8.49:1** | Pass (AAA) |
| **Telemetry Vellum (Light)** | `bgMain` / `textPrimary` | `#F7F4EB` / `#24211D` | **14.57:1** | Pass (AAA) |
| **Telemetry Vellum (Light)** | `bgMain` / `textMuted` | `#F7F4EB` / `#7D7466` | **4.19:1** | **FAIL** (< 4.5:1 normal text) |
| **Telemetry Vellum (Light)** | `bgMain` / `accentBrass` | `#F7F4EB` / `#9E542C` | **5.08:1** | Pass (AA) |

---

## 2. Supplied Candidate Palettes: Critical Light-Mode Warning

Testing the raw warm secondary accents from the 3 supplied palettes against their own light backgrounds reveals severe contrast failures if used on text, icons, or chart borders in light mode:
- **Deep Harbour:** `#F9F6EE` vs `#F4C779` = **1.46:1** (**FAIL**)
- **Atlantic Blue:** `#F5F8FF` vs `#FFB59C` = **1.60:1** (**FAIL**)
- **Coastal Pine:** `#F7F7EE` vs `#E6CC82` = **1.46:1** (**FAIL**)

**Rule:** Warm sand/coral/gold accents in dark mode **must** map to darkened light-mode semantic tokens (`#8A5A00`, `#9E3E1F`, `#7A5E14`) when rendered on light parchment/vellum surfaces.

---

## 3. Six Evaluated Palette Systems (WCAG 2.2 Verified)

Each system below pairs the dark and light tokens with tuned `textSecondary`, `textMuted`, and darkened light-mode secondary accents so **every** text and interactive pair clears AA (`>= 4.5:1`).

| System | Mode | `bg` / `surf` / `text` | `bg/text` | `surf/text` | `bg/muted` | `surf/muted` | `bg/acc` | `acc/onAcc` | `bg/secAcc` |
|---|---|---|---|---|---|---|---|---|---|
| **1. Deep Harbour** | Dark | `#0D2233` / `#163346` / `#F9F6EE` | **15.03** | **12.18** | **6.06** | **4.91** | **10.42** (`#73E2CC`) | **10.42** | **10.27** (`#F4C779`) |
| **1. Deep Harbour** | Light | `#F9F6EE` / `#EFECE2` / `#0D2233` | **15.03** | **13.73** | **5.16** | **4.71** | **5.91** (`#006B65`) | **5.91** | **5.49** (`#8A5A00`) |
| **2. Atlantic Blue** | Dark | `#111C36` / `#1D2C4B` / `#F5F8FF` | **15.89** | **13.05** | **6.26** | **5.14** | **9.89** (`#A9C7FF`) | **9.89** | **9.93** (`#FFB59C`) |
| **2. Atlantic Blue** | Light | `#F5F8FF` / `#E9EFFC` / `#111C36` | **15.89** | **14.65** | **5.64** | **5.20** | **6.69** (`#244EC3`) | **6.69** | **6.25** (`#9E3E1F`) |
| **3. Coastal Pine** | Dark | `#112B27` / `#1E3A34` / `#F7F7EE` | **13.94** | **11.40** | **5.56** | **4.55** | **10.10** (`#9BE3BE`) | **10.10** | **9.53** (`#E6CC82`) |
| **3. Coastal Pine** | Light | `#F7F7EE` / `#ECECE0` / `#112B27` | **13.94** | **12.61** | **5.19** | **4.70** | **6.93** (`#235F4C`) | **6.93** | **5.67** (`#7A5E14`) |
| **4. Celestial Astrolabe** | Dark | `#0B101B` / `#141C2E` / `#F4F1EA` | **16.86** | **15.07** | **6.23** | **5.57** | **10.42** (`#E8B86D`) | **10.42** | **7.81** (`#7CA8E8`) |
| **4. Celestial Astrolabe** | Light | `#FAF8F3` / `#EFECE3` / `#141926` | **16.53** | **14.85** | **5.60** | **5.03** | **5.54** (`#8B5A12`) | **5.54** | **7.14** (`#245399`) |
| **5. Archival Portolan Vellum** | Dark | `#171512` / `#221F1B` / `#F3EDE2` | **15.64** | **14.08** | **5.51** | **4.96** | **7.60** (`#D99B52`) | **7.60** | **7.28** (`#68B0AB`) |
| **5. Archival Portolan Vellum** | Light | `#FAF6EC` / `#F0E9D8` / `#1F1B16` | **15.86** | **14.15** | **5.70** | **5.09** | **6.10** (`#8F4B18`) | **6.10** | **6.40** (`#1C6460`) |
| **6. Editorial Ink & Chart** | Dark | `#101418` / `#181E24` / `#EEF2F5` | **16.43** | **14.92** | **5.67** | **5.15** | **9.11** (`#63C7B2`) | **9.11** | **8.17** (`#E09F5A`) |
| **6. Editorial Ink & Chart** | Light | `#FFFFFF` / `#F4F6F8` / `#101418` | **18.50** | **17.07** | **5.61** | **5.18** | **6.41** (`#0F6B5B`) | **6.41** | **5.83** (`#995314`) |

---

## 4. Domain-Specific Usability & Display Evaluation

1. **Extended Reading, PDFs & Math Notation:**
   - Pure `#FFFFFF` on budget 250-nit TN/IPS student laptop panels causes glare during 3-hour exam cramming; **warm vellum (`#F9F6EE`)** in Deep Harbour Light reduces peak luminance glare while retaining **15.03:1** ink contrast (`#0D2233`).
   - Embedded PDFs (`PortolanEmbeddedPdfReader`) are white-background documents; on dark themes (`#0D2233`), a harsh white rectangle can fatigue eyes—pair dark surfaces with an optional subtle sepia/dimming filter on PDF canvas or default reading/academic surfaces to Light Vellum (`#F9F6EE`).
2. **Code Editors & Syntax Highlighting:**
   - `Coastal Pine` (`#112B27`) tints surfaces green, which collides with green "diff added / test passed" syntax tokens and reads as overly saturated (`unslop` color rule: keep app surfaces closer to neutral/deep-slate).
   - `Atlantic Blue` (`#111C36`) risks looking like a generic VS Code/Linear clone and `#244EC3` / `#A9C7FF` lacks distinctive maritime character.
   - **Deep Harbour (`#0D2233` + `#F9F6EE` + `#006B65` / `#73E2CC`)** provides unmistakable maritime-cartographic identity while keeping dark surfaces low-chroma enough for syntax highlighting (`#0D2233` sits near obsidian-navy) and pairing naturally with warm vellum (`#F9F6EE`) for reading.
3. **Color Vision Deficiency (CVD) & Interactive States:**
   - Never encode success/error/mastery solely via red-green; pair semantic hues with distinct iconography (`Check`, `AlertTriangle`, `Clock`) and numeric labels.
   - Focus rings (`:focus-visible`) must use a high-contrast `2px` outline (`#73E2CC` on dark = `10.42:1`; `#006B65` on light = `5.91:1`) to satisfy WCAG 2.2 `2.4.11` / `2.4.13`.

**Recommendation:** Adopt **Deep Harbour** (with tuned `muted` and light-mode `secAcc` tokens above) as the primary app & website system, paired with **Editorial Ink & Chart** as an optional high-neutrality "Focus/Low-Distraction" preset for users on washed-out TN panels.
