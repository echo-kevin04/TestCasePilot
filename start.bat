@echo off
chcp 65001 >nul
title TestCasePilot - Local Server
cd /d "%~dp0"
echo.
echo ================================================================
echo   Starting TestCasePilot - AI PRD TestCase Generator...
echo ================================================================
echo.

set "PY_CMD="
where python >nul 2>&1
if %errorlevel%==0 set "PY_CMD=python"
if "%PY_CMD%"=="" (
    where py >nul 2>&1
    if %errorlevel%==0 set "PY_CMD=py -3"
)
if "%PY_CMD%"=="" (
    echo [ERROR] Python 3 was not found in PATH.
    echo Please install Python 3.9+ from https://www.python.org and check Add to PATH.
    echo.
    pause
    exit /b 1
)

%PY_CMD% "%~dp0server.py" %*
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] TestCasePilot exited unexpectedly with code %errorlevel%.
    pause
)
