@echo off
chcp 65001 >nul
cd /d "%~dp0"
title ADB 블록 자동화
where node >nul 2>nul
if errorlevel 1 (
  echo [오류] Node.js 가 필요합니다. https://nodejs.org 에서 설치해 주세요.
  pause
  exit /b 1
)
if not exist node_modules\blockly (
  echo 처음 실행: 필요한 파일을 설치합니다...
  call npm install
)
node server.js
pause
