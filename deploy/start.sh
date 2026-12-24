#!/bin/sh
set -eu

# The live QR must point to the host, never to a guest's own localhost.
: "${ADMIN_PASSWORD:?Set a private host password in ADMIN_PASSWORD}"
export PUBLIC_URL="${PUBLIC_URL:-${RENDER_EXTERNAL_URL:-}}"
: "${PUBLIC_URL:?Set PUBLIC_URL to the address guests can open}"
if [ -n "${RENDER_EXTERNAL_URL:-}" ] && [ "${#ADMIN_PASSWORD}" -lt 12 ]; then
  echo "Set ADMIN_PASSWORD to at least 12 characters in Render, then redeploy." >&2
  exit 1
fi

# Seed the new disk once. Never replace the couple's saved content on restart.
if [ -n "${CONTENT_DIR:-}" ] && [ ! -e "$CONTENT_DIR" ]; then
  mkdir -p "$(dirname "$CONTENT_DIR")"
  staging=$(mktemp -d "${CONTENT_DIR}.init.XXXXXX")
  cp -R /app/content/. "$staging/"
  mv -T "$staging" "$CONTENT_DIR"
fi

exec "$@"
