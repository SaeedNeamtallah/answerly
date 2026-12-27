@echo off
title RAGMind - Platform Launcher
chcp 65001 >nul
cls
echo =======================================================
echo           🚀 RAGMind - Launching Platform
echo =======================================================
echo.
set "PROJECT_DIR=c:\Users\saeid\github projects\Active Projects\ragmind discussed"

if not exist "%PROJECT_DIR%" (
    echo [ERROR] Project folder not found at: "%PROJECT_DIR%"
    pause
    exit /b 1
)

cd /d "%PROJECT_DIR%"
call "scripts\dev\run_hybrid_dev.bat"
