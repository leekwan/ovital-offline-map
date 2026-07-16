/*
 * 奥维互动地图离线版 —— NSIS 安装脚本
 * ---------------------------------------------------------------
 * 用途：在本机（Windows）生成"一键安装"安装包。
 *
 * 前提（一次联网即可）：
 *   1) 安装 Node.js (https://nodejs.org) 与 NSIS (https://nsis.sourceforge.io)
 *   2) 进入本目录，执行：
 *        npm install
 *        npm install --global electron-builder
 *        npm run dist:win         ← 会生成 dist/ 下的 portable 与 zip
 *      （portable / zip 无需 NSIS）
 *
 * 若需要带"开始菜单 / 卸载"的标准安装包，在 Windows 上安装 NSIS 后，
 * 用本脚本编译（需先将 electron-builder 产出的 win-unpacked 目录放在本脚本同级的 release/ 下）：
 *        makensis installer.nsi
 * 生成 OvitalMap-Setup.exe。
 */
!define APPNAME "奥维互动地图离线版"
!define APPVERSION "1.0.0"
!define PUBLISHER "OvitalMap Replica"
!define INSTDIR "C:\Program Files (x86)\${APPNAME}"

InstallDir "${INSTDIR}"
RequestExecutionLevel admin

Page directory
Page instfiles

Section "Main"
  SetOutPath "$INSTDIR"
  File /r "release\*.*"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "DisplayName" "${APPNAME}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "UninstallString" "$INSTDIR\uninstall.exe"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "Publisher" "${PUBLISHER}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "DisplayVersion" "${APPVERSION}"
  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\奥维互动地图离线版.exe"
  CreateShortCut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\奥维互动地图离线版.exe"
SectionEnd

Section "Uninstall"
  Delete "$INSTDIR\uninstall.exe"
  RMDir /r "$INSTDIR"
  Delete "$DESKTOP\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}"
SectionEnd
