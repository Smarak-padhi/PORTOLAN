# Adaptive Assistance & Anti-Dependency Policy

> **Shared By:** Academic Socratic Tutor, DSA Lab, Project Mentorship, and Interview Prep.

---

## 1. Eight-Stage Assistance Ladder
| Stage | Name | Behavior | Evidence Impact |
|---|---|---|---|
| **1** | **Prompt Attempt** | Ask student for initial hypothesis, trace, or pseudocode before offering help | Eligible for `INDEPENDENTLY_DEMONSTRATED` |
| **2** | **Surface Reasoning** | Identify what the student already understands and isolate the exact gap | Eligible for `INDEPENDENTLY_DEMONSTRATED` |
| **3** | **Micro-Nudge** | Minimal directional question pointing to the relevant constraint or line | Caps at `GUIDED_SOLVED` |
| **4** | **Concept Explanation** | Explain the underlying principle grounded in ingested notes (`SOURCE_GROUNDED`) | Caps at `GUIDED_SOLVED` |
| **5** | **Strategy Suggestion** | Propose 1–2 candidate approaches/data structures without code | Caps at `GUIDED_SOLVED` |
| **6** | **Partial Scaffolding** | Worked-example fading or Adaptive Parsons blocks with distractors | Caps at `GUIDED_SOLVED` |
| **7** | **Full Solution (Escape Hatch)** | Complete worked solution + step-by-step explanation **when explicitly requested** | Logged as `ASSISTED_WALKTHROUGH`; triggers Stage 8 |
| **8** | **Transfer Problem** | Offer a new, unassisted variant to verify genuine encoding after Stage 6/7 | Eligible for `APPLIED_UNFAMILIAR` |

---

## 2. Anti-Frustration & Empirical Grounding
- **No Socratic Trap:** Students can click **"Explain Directly (Stage 7)"** at any time. Portolan never refuses help or loops endlessly; it simply records the assistance level honestly and offers a Stage 8 transfer check afterward.
- **Empirical Support vs. Product Hypotheses:**
  - *Empirically Supported (`LEARNING_SCIENCE.md`):* Answer-withholding default (Bastani et al., 2025), CodeAid 3-mode scaffolding (Kazemitabaar et al., 2024), Worked-Example Fading (Renkl), Adaptive Parsons (Ericson), Productive Failure (Sinha & Kapur, 2021), Self-Explanation (Bisra et al., 2018).
  - *Experimental Product Hypotheses:* *Teach Portolan* (Protégé mode for CS), `detectCrutchVelocity` thresholds (`>=0.85` / `<0.60`), and Stage 7→8 automatic transfer pairing.
