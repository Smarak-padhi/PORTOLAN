# Functional Regression Report (Phase 12.5)

All 5 maintained verification lanes + packaged Windows portable CDP E2E passed on `1f5c9e9`:

| Lane / Check | Result | Details |
|---|---|---|
| `npm audit --omit=dev` | `PASS` (`0` vulnerabilities) | Zero new dependencies added |
| `npm run build` | `PASS` (`10.59 MB / 12.00 MB`, `59` files) | All 4 workspaces built + budget verified |
| `npm run typecheck` | `PASS` (`0` errors) | `@gravitas/core`, `@portolan/domain`, `@gravitas/gateways`, `@portolan/desktop` |
| `npm run test:kernel` | `PASS` (`51/51`) | Gravitas K0 WorkSession Kernel suite |
| `npm test` | `PASS` (`148/148` files, `1403/1403` tests, `42.89s`) | Includes `phase12DesignSystem.test.ts`, `phase125Round1.test.ts`, `phase125Round2.test.ts` |
| `npm run test:gravitas` | `PASS` (`8/8` files, `430/430` tests, `145.42s`) | Security, path containment, provenance, repo binding |
| `npm run package:windows` | `PASS` (`103` scanned files, `0` forbidden) | `Portolan-Portable-x64.zip` (`146.24 MiB`), `Portolan-Setup-x64.exe` (`146.26 MiB`) |
| Packaged Portable CDP E2E | `PASS` (`7/7` journeys + `restartPersistence`) | Stripped `PATH`, isolated `userData`, `0` console/page errors |
| Live Electron + Playwright Visual Check | `PASS` (`0` console/page errors) | All 6 workspaces, 4 themes, `1.0x` and `fontScale = 1.15`, `0` horizontal overflow |
