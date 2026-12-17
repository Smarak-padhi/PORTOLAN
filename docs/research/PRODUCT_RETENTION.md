# Phase E — Knowledge Retention vs. Product Retention Framework

> **Core Principle:** Portolan must never optimize for compulsive engagement, screen time, punitive streaks, or AI dependency. Students should return voluntarily because they experience genuine competence growth.

---

## 1. Distinguishing the Two Retention Axes

| Dimension | Knowledge Retention (Learning Integrity) | Product Retention (Healthy Voluntary Return) |
|---|---|---|
| **What it measures** | Durable, unassisted human capability after time passes | Voluntary, uncoerced return to Portolan for meaningful work |
| **Primary Metrics** | 1. **Delayed Unassisted Recall:** FSRS review accuracy at >=7d and >=30d without AI hints.<br>2. **Transfer Score:** Accuracy on novel-context/paraphrased problems.<br>3. **Code Reading & Debugging:** Independent bug-finding and output prediction.<br>4. **Calibration Accuracy:** Confidence prediction vs. actual score (Brier score). | 1. **Voluntary Active Weeks:** Weeks with >=2 purposeful study/build sessions.<br>2. **Reasoning Turn Depth:** Median substantive turns per tutor session (avoiding quick-prompt clicking).<br>3. **Plan Follow-Through:** % of self-chosen milestones completed.<br>4. **Low Notification Mute Rate:** Users keeping Study Guardian enabled. |
| **Anti-Metrics (Never Optimize)** | Assisted practice accuracy (can be +48% while unassisted drops -17%!) | Raw DAU, session duration, streak length, prompt count, XP/points |

---

## 2. Portolan North Star & Guardrails
- **North Star Metric:** **Learning-Adjusted Retention** = `(Delayed Unassisted Recall & Transfer Gain) / Active Study Time`.
- **Crutch Velocity Alert:** Flag any topic where `Assisted Practice Accuracy > 85%` AND `Delayed Unassisted Recall < 60%` — automatically trigger an unassisted cold-start check or *Teach Portolan* session.
- **Anti-Burnout De-load:** When FSRS due queue exceeds 2x daily cap, offer a 1-click "Stabilize Backlog" mode that prioritizes high-leverage leeches and pauses new card generation.
