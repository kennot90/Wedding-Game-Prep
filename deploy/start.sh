#!/bin/sh
set -eu

# The live QR must point to the host, never to a guest's own localhost.
: "${ADMIN_PASSWORD:?Choose a private ADMIN_PASSWORD in .env or Render before starting. Use at least 12 characters.}"
export PUBLIC_URL="${PUBLIC_URL:-${RENDER_EXTERNAL_URL:-}}"
: "${PUBLIC_URL:?Set PUBLIC_URL to the address guests can open}"
if [ "${LAPTOP_ONLY:-}" = 1 ] && [ "$ADMIN_PASSWORD" = wedding ]; then
  echo "Laptop rehearsal uses the sample password. Set ADMIN_PASSWORD in .env and reopen the launcher to change it."
fi

# Seed the new disk once. Never replace the couple's saved content on restart.
if [ -n "${CONTENT_DIR:-}" ] && [ ! -e "$CONTENT_DIR" ]; then
  mkdir -p "$(dirname "$CONTENT_DIR")"
  staging=$(mktemp -d "${CONTENT_DIR}.init.XXXXXX")
  cp -R /app/content/. "$staging/"
  mv -T "$staging" "$CONTENT_DIR"
fi

exec "$@"
