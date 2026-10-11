@echo off
setlocal
cd /d "%~dp0"
set "PATH=%~dp0runtime\node-v24.21.0-win-x64;%PATH%"
set "TEMP=%~dp0work\tmp"
set "TMP=%~dp0work\tmp"
set "electron_config_cache=%~dp0work\electron-cache"
"%~dp0runtime\node-v24.21.0-win-x64\node.exe" "%~dp0runtime\node-v24.21.0-win-x64\node_modules\npm\bin\npm-cli.js" --prefix . --cache "%~dp0work\npm-cache" --userconfig "%~dp0work\npm-user.conf" --globalconfig "%~dp0work\npm-global.conf" %*
exit /b %errorlevel%
