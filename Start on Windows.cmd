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
echo Use your ADMIN_PASSWORD from .env or the laptop rehearsal password wedding.
echo Before inviting guests, choose a private password of at least 12 characters.
echo Open the password help on the host login page for setup steps.
echo In Host controls, choose Welcome for the slideshow or Game lobby for the QR code.
echo For this laptop test, open the player link here. To join from a phone, follow docs/PHONE-REHEARSAL.md.
echo Player: http://127.0.0.1:3090/play
echo Projector: http://127.0.0.1:3090/screen
echo Editor: http://127.0.0.1:3090/admin
start "" "http://127.0.0.1:3090/admin"
echo The app stays running when this window closes.
popd
pause
exit /b 0
:failed
echo Setup stopped. If you set ADMIN_PASSWORD in .env, use at least 12 characters. Check the error above and docs/LAPTOP.md.
popd
pause
exit /b 1
