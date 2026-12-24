#!/bin/bash
set -eu
cd "$(dirname "$0")"
echo "Starting Wedding Prep. Keep Docker Desktop open."
if ! docker info >/dev/null 2>&1; then
  echo "Open Docker Desktop and wait for the engine to start. Then open this file again."
  exit 1
fi
docker compose -f compose.local.yaml up -d --build --wait app || { echo "Setup stopped. Check the error above and the troubleshooting section in README.md."; exit 1; }
echo "For this laptop only, log in with the password wedding."
echo "In Host controls, choose Welcome for the slideshow or Game lobby for the QR code."
echo "For this laptop test, open the player link here. Phones need the Wi-Fi setup in README.md."
echo "Player: http://127.0.0.1:3090/play"
echo "Projector: http://127.0.0.1:3090/screen"
echo "Editor: http://127.0.0.1:3090/admin"
open "http://127.0.0.1:3090/admin"
read -r -p "Press Return to close this window. The app stays running." _ || true
