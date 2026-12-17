# Phase 6 Performance Benchmark Report

## 1. Compiled Bundle Sizes
Measured on disk after `npm run build`:
- `apps/desktop/dist`: **`15.44 MB`**
- `packages/domain/dist`: **`0.80 MB`**
- `packages/core/dist`: **`0.64 MB`**
- `packages/gateways/dist`: **`0.38 MB`**

## 2. Live Electron Startup, Career Latency & Process-Tree Memory
Measured via CDP (`benchmark-phase6.mjs`) against `apps/desktop/dist/main/index.js` in isolated `PORTOLAN_USER_DATA_DIR` and `PORTOLAN_DATA_ROOT` (`PORTOLAN_ENABLE_KERNEL` unset, Mode 0):

| Metric | Cold Launch | Warm Launch |
| :--- | ---: | ---: |
| CDP Ready | `646 ms` | `573 ms` |
| Interactive (`#spine-nav-career` + IPC ready) | `1,807 ms` | `1,503 ms` |
| Idle Process-Tree Working Set (`5` processes) | `504.00 MB` | `502.67 MB` |
| Career Workspace Load (`#spine-nav-career` -> `Career Navigator`) | `558 ms` | `357 ms` |
| `careerOverview` IPC | `2.70 ms` | `1.80 ms` |
| `careerAnalyzeJobAlignment` IPC | `5.90 ms` | `3.30 ms` |
| `careerExportPdfResume` (`BrowserWindow.printToPDF()` + `pdfjs-dist`) | `1,056.10 ms` | `506.70 ms` |
| Interview Cycle (`interviewStart` + `interviewSubmitAnswer`) | `13.40 ms` | `13.80 ms` |
| Local SQL Exercise (`careerRunSqlExercise`) | `5.10 ms` | `4.80 ms` |
| Post-Transitions Working Set (`6` surface switches, `5` processes) | `542.99 MB` (`+38.99 MB`) | `563.61 MB` (`+60.94 MB`) |
