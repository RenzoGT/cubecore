@echo off
setlocal
if "%~1"=="" (
  node "%~dp0tools\herdr\cc.mjs" start
) else (
  node "%~dp0tools\herdr\cc.mjs" %*
)
exit /b %errorlevel%
