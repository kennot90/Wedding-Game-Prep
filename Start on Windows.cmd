@echo off
setlocal
pushd "%~dp0" || exit /b 1
echo Starting Wedding Prep. Keep Docker Desktop open.
docker info >nul 2>&1
if errorlevel 1 (
  echo Open Docker Desktop and wait for the engine to start. Then open this file again.
  goto failed
)
docker compose -f compose.local.yaml up -d --build --wait app
if errorlevel 1 goto failed
echo For this laptop only, log in with the password wedding.
echo In Host controls, choose Game lobby. Then open the player link.
echo Player: http://127.0.0.1:3090/play
echo Projector: http://127.0.0.1:3090/screen
echo Editor: http://127.0.0.1:3090/admin
start "" "http://127.0.0.1:3090/admin"
echo The app stays running when this window closes.
popd
pause
exit /b 0
:failed
echo Setup stopped. Check the error above and the troubleshooting section in README.md.
popd
pause
exit /b 1
