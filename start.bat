@echo off
chcp 65001 >nul
cd /d "%~dp0"
title ADB 블록 자동화
where node >nul 2>nul
if errorlevel 1 (
  echo [오류] Node.js 가 필요합니다. https://nodejs.org 에서 설치해 주세요.
  echo        또는 GitHub Releases 의 설치 파일을 쓰면 Node.js 없이 실행됩니다.
  pause
  exit /b 1
)
if not exist node_modules\blockly (
  echo 처음 실행: 필요한 파일을 설치합니다...
  call npm install
)
if not exist node_modules\electron\dist\electron.exe (
  echo 프로그램 실행 파일을 받는 중...
  node node_modules\electron\install.js
)
rem 데스크톱 프로그램 창으로 실행 (이 검은 창은 바로 닫힙니다)
start "" "node_modules\electron\dist\electron.exe" .
