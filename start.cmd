@echo off
setlocal
cd /d "%~dp0"
set "PATH=%~dp0runtime\node-v24.21.0-win-x64;%PATH%"
set "TEMP=%~dp0work\tmp"
set "TMP=%~dp0work\tmp"
set "ELECTRON_RUN_AS_NODE="
set "NEST_TEST_MODE="
set "NEST_TEST_RUN="
"%~dp0node_modules\electron\dist\electron.exe" . %*
if errorlevel 1 pause
