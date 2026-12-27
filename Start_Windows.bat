@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 24 with npm first. & pause & exit /b 1)
where npm >nul 2>&1 || (echo Install npm first. & pause & exit /b 1)
if not exist node_modules\tsx\package.json (
  call npm ci --omit=dev --ignore-scripts --no-audit --no-fund
  if errorlevel 1 (pause & exit /b 1)
)
set HOST=127.0.0.1
set PORT=3000
echo Powerplay will open at http://127.0.0.1:3000
start "" /b node tools/open.cjs
call npm start
pause
