@echo off
setlocal
cd /d "%~dp0"
set "TEMP=%~dp0work\tmp"
set "TMP=%~dp0work\tmp"
set "ELECTRON_RUN_AS_NODE="
set "NEST_TEST_MODE="
set "NEST_TEST_RUN="
"%~dp0desktop-v0.10.1\NestLibrary.exe" %*
if errorlevel 1 pause
