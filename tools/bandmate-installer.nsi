; BandMate Windows installer (NSIS, per-user, unsigned).
; Built with the Linux makensis from the electron-builder
; win-unpacked output, because electron-builder's own NSIS target
; needs Wine on Linux. One-click style per-user install, shortcuts; in-app
; update runs it as: BandMate-<v>-win-x64.exe /S --updated --force-run
; User data (%APPDATA%\BandMate (study data, bandmate-data.json)) is never touched, uninstall
; included.
!ifndef VERSION
  !define VERSION "0.2.1"
!endif
!ifndef APPDIR
  !define APPDIR "..\dist\win-unpacked"
!endif
!ifndef OUTFILE
  !define OUTFILE "..\dist\BandMate-${VERSION}-win-x64.exe"
!endif

Unicode True
Name "BandMate"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\BandMate"
RequestExecutionLevel user
SetCompressor lzma
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "BandMate"
VIAddVersionKey "FileDescription" "BandMate installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

!include "MUI2.nsh"
!include "FileFunc.nsh"
!define MUI_ICON "..\dist\icon.ico"
!define MUI_UNICON "..\dist\icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\BandMate.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Var ForceRun

Function .onInit
  StrCpy $ForceRun "0"
  ${GetParameters} $R0
  ${GetOptions} $R0 "--force-run" $R1
  IfErrors +2
    StrCpy $ForceRun "1"
  ClearErrors
FunctionEnd

Section "BandMate" SecMain
  SetOutPath "$INSTDIR"
  File /r "${APPDIR}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall BandMate.exe"
  CreateShortcut "$DESKTOP\BandMate.lnk" "$INSTDIR\BandMate.exe" "" "$INSTDIR\BandMate.exe" 0
  CreateDirectory "$SMPROGRAMS\BandMate"
  CreateShortcut "$SMPROGRAMS\BandMate\BandMate.lnk" "$INSTDIR\BandMate.exe" "" "$INSTDIR\BandMate.exe" 0
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BandMate" \
    "DisplayName" "BandMate"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BandMate" \
    "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BandMate" \
    "Publisher" "ashley8127"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BandMate" \
    "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BandMate" \
    "UninstallString" '"$INSTDIR\Uninstall BandMate.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BandMate" \
    "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BandMate" \
    "NoRepair" 1
  ; In-app update: silent install, then relaunch when asked.
  IfSilent 0 done
    StrCmp $ForceRun "1" 0 done
      Exec '"$INSTDIR\BandMate.exe"'
  done:
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\BandMate.lnk"
  Delete "$SMPROGRAMS\BandMate\BandMate.lnk"
  RMDir "$SMPROGRAMS\BandMate"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BandMate"
  RMDir /r "$INSTDIR"
  ; %APPDATA%\BandMate (study data, bandmate-data.json) is deliberately kept.
SectionEnd
