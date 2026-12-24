@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "& ([scriptblock]::Create([IO.File]::ReadAllText((Join-Path (Get-Location).Path 'launch.ps1')))) -Portal student"
if errorlevel 1 pause
