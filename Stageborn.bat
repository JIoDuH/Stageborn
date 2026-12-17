@echo off
setlocal
cd /d "%~dp0" || goto fail
if not exist package.json (
  echo Put this launcher next to package.json in the Stageborn folder.
  goto fail
)
where node.exe >nul 2>&1 || goto missing
where npm.cmd >nul 2>&1 || goto missing
node -e "for(const n of Object.keys({...require('./package.json').dependencies,...require('./package.json').devDependencies}))require.resolve(n)" >nul 2>&1
if errorlevel 1 (
  echo Installing Stageborn dependencies...
  call npm install --include=dev --ignore-scripts
  if errorlevel 1 goto fail
)
call npm start
if errorlevel 1 goto fail
exit /b 0
:missing
echo Install Node.js 22 LTS from https://nodejs.org/ and reopen this launcher.
:fail
echo Stageborn could not start. Please send the console output to the developer.
pause
exit /b 1
