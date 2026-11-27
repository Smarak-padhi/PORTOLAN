# Portolan — Product Evolution 019: Lessons Learned

**Mission:** `PORTOLAN-ROADMAP-019`  
**Date:** 2026-11-27

---

1. **Test fresh-profile cross-surface flows end-to-end:** Unit tests for `SocraticTutorEngine` and `IdeasVault` passed independently, yet on a brand-new local profile (`Showcase2026`), calling `saveSessionNote` before ever visiting `ADA_FOLIO` crashed with `no such table: ideas_vault`. Live E2E on a clean profile caught this real presentation blocker.
2. **Real WinForms GUI automation catches child-dialog subtleties:** `Portolan-Setup.exe` spawns its completion `MessageBox` as a child of the setup form (`TreeScope.Descendants`, not `TreeScope.Children` of desktop root), and `Uninstall.cmd` exits with code `1` when `rd /s /q` self-deletes its own directory even after cleaning all binaries, shortcuts, and registry keys.
3. **Never conflate automated UI timings with human-spoken rehearsals:** Automated Playwright cycles prove UI stability (`~2.1 s` across 6 destinations) and crash recovery (`~1.7 s`), while human comprehension and spoken pacing still require a live presenter dry-run.
4. **Always isolate `PORTOLAN_DATA_ROOT` before launching `Portolan-Setup.exe`:** Passing `PORTOLAN_DATA_ROOT` in the installer's parent environment ensures that clicking `"Yes"` to launch Portolan immediately after setup still leaves `%APPDATA%\Portolan` completely untouched.
