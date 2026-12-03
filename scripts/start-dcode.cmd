@echo off
setlocal
rem Windows launcher: calls Git Bash start-dcode.sh
rem Usage: scripts\start-dcode.cmd [workspace] [--port 3030] [--no-log]
set "ROOT=%~dp0.."

where bash >nul 2>nul
if errorlevel 1 (
  echo bash not found. Install Git for Windows and add Git\bin to PATH.
  exit /b 1
)

bash "%ROOT%\scripts\start-dcode.sh" %*
exit /b %ERRORLEVEL%
