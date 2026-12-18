# Website, Distribution & Experience Strategy (R4 & R5)

---

## 1. Official Website & Download Experience (`unslop`-Aligned)

### Narrative & Positioning
- **Headline:** *"Chart your engineering degree—without renting your notes to the cloud."* (Plain, specific, zero hype words like *supercharge*, *unlock*, or *AI-powered*).
- **Visual World:** Deep Harbour (`#0D2233` hero canvas, `#F9F6EE` cream typography, `#73E2CC` primary CTA, `Newsreader` serif display + `Plus Jakarta Sans` UI + `JetBrains Mono` technical specs).
- **Hero Composition:** Asymmetric split or full-bleed product preview showing **Daily Compass + Source-Cited PDF Study** with real synthetic engineering data (`CS301 Operating Systems — Deadlock`, `15 min FSRS queue`), plus **1 primary CTA** (`Download for Windows / macOS / Linux`) and **1 secondary link** (`Read the Architecture & Privacy Spec`).
- **Explicit Transparency Block (Website-to-Download Conversion):**
  - Installer size & RAM footprint upfront (`~110–140 MB` Electron installer; works offline on `8 GB RAM` laptops).
  - Clear AI table: *"Works 100% offline with zero AI (Mode 0). Bring your own API key (Gemini/OpenAI/Groq) or optional local Ollama when you want AI."*

---

## 2. Distribution, Windows Trust & Low-Spec Operations (R4)

| Operational Area | Observed Reality & Primary Evidence | Portolan Strategy |
|---|---|---|
| **Windows Installer Trust & SmartScreen** | Unsigned `.exe` installers trigger Windows Defender SmartScreen *"Windows protected your PC"*, killing student conversion. **Azure Artifact Signing** costs **$9.99/mo** (~$120/yr Basic, 5,000 signatures/mo; regional/org eligibility required); traditional **OV certs** cost **$100–$300/yr**, **EV certs** **$300–$1,200+/yr**—and Microsoft policy means even EV certs still require download reputation telemetry over time. | Budget ~$120–$300/yr for Azure Artifact Signing or OV cloud-HSM signing in GitHub Actions prior to public V1; publish SHA-256 checksums and offer `.zip` portable + Winget/Scoop manifests alongside NSIS `.exe`. |
| **Low-Spec Laptop Operation (`8 GB RAM`)** | Windows 11 + Chrome + VS Code already saturates 8 GB (`r/Btechtards` #5). Local 7B/8B Ollama models need ~7.2 GB download & 8 GB VRAM (`ollama` quickstart). | Keep Electron bundle lean (remove dead `kernel-host` bundle), disable unused background workers, and default to **Mode 0 / lightweight BYOK cloud** rather than pushing local 7B models on 8 GB laptops. |
| **Offline & Limited-Bandwidth Usage** | Hostel Wi-Fi drops & exam-hall prep require full offline resilience. | Keep FSRS, PDF reader, KaTeX, SQLite FTS5, DSA Python runner, and Project Studio **100% functional offline**; bundle fonts and `katex.min.css` locally (`connect-src 'none'`). |
| **Campus & Ambassador Growth** | Indian students discover tools via senior PYQ drives, Striver-style sheets, and peer Discord/WhatsApp groups (`r/Btechtards` #1, #4). | Distribute **University Resource Packs** (JSON starter packs for major Indian & US CS/ECE syllabi) created with student ambassadors; open-source core + transparent privacy builds trust. |
| **Sustainability & Monetization Options (Unfinalized)** | **No monetization model is finalized.** Students exhibit high price sensitivity (`₹0–₹200/mo`). | **Option A:** 100% free open-source core + BYOK (zero server cost). **Option B:** Free local desktop + optional low-cost **Managed AI / Encrypted Sync** (~₹99–₹199/mo in India, $4–$6/mo global, using PPP) once V1 retention is proven. |
| **International Expansion & Accessibility** | WCAG 2.2 AA compliance (`>=4.5:1`), keyboard-first `Ctrl+K` navigation, and non-US-centric academic calendars. | Fix `textMuted` contrast immediately; support semester/quarter/trimester labels and regional exam formats (midsem/endsem, GATE, US midterms). |

---

## 3. Workspace-Specific UX & Design Requirements (R5)

1. **First-Run Onboarding:** 3-step modal (`Track & Semester` -> `Import 1 Syllabus/Folder + Choose Mode 0 or BYOK` -> `Launch Daily Compass`), re-openable anytime from Help.
2. **Daily Compass (Home):** Calm 3-card layout (`Today's Time-Budgeted Plan`, `Due Reviews & Mistakes`, `Upcoming Deadlines`), zero punitive streaks.
3. **Courses (Academic):** Split-pane PDF/PYQ viewer + Markdown/KaTeX notes + inline FSRS cards + grounded Socratic drawer.
4. **Practice (DSA):** Problem list with solo-vs-hint mastery tags, clean code editor, algorithm visualizer, and Mistake Intelligence queue.
5. **Projects:** 18-dossier browser, step-by-step ADR/Design Mentor, read-only repo health, and Defense drill.
6. **Career & Radar:** Pre-populated via University Resource Packs (never an empty dead screen), `.ics` export, honest Resume Vault diff.
7. **Companion & Knowledge Map:** Unified single surface—grounded Q&A with exact local citations on left, interactive Knowledge Map + inspectable Personal Memory on right.
