@echo off
cd /d %~dp0
rem refresh PATH so freshly installed tools (node, yt-dlp, ffmpeg) are found
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')"`) do set "PATH=%%i;%PATH%;%LOCALAPPDATA%\Microsoft\WinGet\Links"
where node >nul 2>nul || (echo Node.js paoa jayni. README step 1 dekho. & pause & exit /b)
if not exist node_modules call npm install
npm start
pause
