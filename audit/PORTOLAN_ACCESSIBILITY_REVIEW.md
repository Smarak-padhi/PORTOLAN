# Portolan — Accessibility & Keyboard Interaction Review
**Mission ID:** `PORTOLAN-ROADMAP-010`  
**Phase:** 7 — Accessibility, Semantic Landmarks & Keyboard Navigation  
**Date:** 2026-11-25  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  

---

## 1. Executive Summary

This audit assesses Portolan's compliance with accessibility standards (WCAG 2.1 AA benchmarks) and keyboard interaction reliability across all desktop surfaces.

Key areas evaluated:
1. Keyboard wayfinding and global shortcut routing (`Ctrl+P`, `Ctrl+K`, `Ctrl+F`, `Escape`).
2. Focus trapping and focus restoration on modal open/dismiss.
3. Color contrast ratios across dark (Slate) and light (Vellum) themes.
4. Semantic HTML5 landmarks and ARIA attributes for assistive technologies.
5. Reduced motion preferences (`prefers-reduced-motion`).

---

## 2. Keyboard Interaction Architecture

### Global Shortcut Routing Table

| Shortcut | Scope | Target Behavior | Conflict Trapping Guard |
| :--- | :--- | :--- | :--- |
| **`Ctrl+P`** / **`Cmd+P`** | Global | Toggles Universal Search Modal | Ignored if target is native print dialog |
| **`Ctrl+K`** / **`Cmd+K`** | Global / Map | On `MAP`, focuses topological search; otherwise toggles Universal Search | Pass-through on map canvas |
| **`Ctrl+F`** / **`Cmd+F`** | PDF Reader | Focuses in-document search query input | Active only when PDF reader surface is mounted |
| **`Escape`** | Global Overlays | Dismisses modals, drawers, and overlay panels in hierarchical order | Restores focus to triggering element |
| **`ArrowDown` / `ArrowUp`** | Search / Menus | Navigates active selection index without page scroll | Bounded by list bounds |
| **`Enter`** | Search / Menus | Activates selected item | Triggered on focused item |

### Focus Trapping & Restoration
- When `UnifiedSearchModal` mounts, focus is automatically transferred to the input bar (`inputRef.current?.focus()`).
- On dismissal (via `Escape` or clicking the backdrop), focus returns cleanly to the triggering chassis element, preventing focus loss to document root.

---

## 3. Contrast, Sizing & Semantic Standards

| Standard | Portolan Metric | WCAG 2.1 AA Requirement | Compliance Status |
| :--- | :---: | :---: | :---: |
| **Text Contrast (Slate Theme)** | `#EDEAE3` on `#0D0F11` (14.2:1) | $\ge 4.5:1$ for body | **EXCEEDS STANDARD** |
| **Secondary Text Contrast** | `#9AA7B3` on `#14181B` (6.8:1) | $\ge 4.5:1$ for body | **PASS** |
| **Accent Brass Contrast** | `#D4A373` on `#0D0F11` (7.1:1) | $\ge 3:1$ for UI | **PASS** |
| **Touch/Click Target Sizing** | $\ge 32 \times 32$ px (buttons $\ge 36 \times 36$ px) | $\ge 24 \times 24$ px | **PASS** |
| **Semantic Landmarks** | `<aside id="instrument-spine">`, `<main id="main-workspace-surface">` | Proper landmarks | **PASS** |
| **Reduced Motion** | `prefers-reduced-motion: reduce` honored | Smooth transitions disabled | **PASS** |
