# Theme Specifications

Portolan ships four user-selectable themes controlled by `data-theme` on `document.documentElement` and persisted per profile via `AppearancePreferences` (`updateAppearancePreferences` IPC).

## 1. Celestial Astrolabe (Signature Dark — Default)

- `--bg-app`: `#0B101B`
- `--bg-surface`: `#141C2E`
- `--text-primary`: `#F4F1EA`
- `--accent-primary` (Antique Gold): `#E8B86D`
- `--accent-secondary` (Celestial Blue): `#7CA8E8`
- Subtle astrolabe celestial arc ornament in Daily Compass hero.

## 2. Archival Portolan (Signature Light)

- `--bg-app`: `#FAF6EC`
- `--bg-surface`: `#F0E9D8`
- `--text-primary`: `#171512`
- `--accent-primary` (Copper): `#8F4B18`
- `--accent-secondary` (Verdigris): `#1C6460`
- Subtle cartographic compass/ship etching in Daily Compass hero.

## 3. Obsidian Black (High-Contrast Dark)

- Pure low-glare dark palette (`#050608` app background, `#0E1117` elevated cards, crisp high-contrast ivory foreground and gold/blue focus indicators) for late-night coding and OLED/low-glare environments.

## 4. Paper White (High-Contrast Light)

- Clean neutral paper palette (`#FFFFFF` / `#F7F8FA` surfaces, `#111317` ink text, `#1D4ED8` / `#0F766E` crisp technical accents) for daylight reading and PDF/syllabus review.

## Theme Switching & Persistence

- Live theme switcher available in `PersonalCompassModal` -> `Appearance` tab (`Settings`), persisted in SQLite per profile and restored before/on renderer mount without page reload.
