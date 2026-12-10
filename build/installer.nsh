; Oficina virtual: extra steps for the electron-builder NSIS installer.
; On uninstall, take the office's hooks and status line out of Claude Code's
; settings first: they run this app's exe, which is about to be removed.
; Not on an update: the new Setup runs the OLD uninstaller with --updated, and
; the office it installs starts again with the same hooks; taking the status
; line out there lost it on every update (2026-12-10).
!macro customUnInstall
  ${ifNot} ${isUpdated}
    ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --oficina-uninstall-hooks'
  ${endIf}
!macroend
