#!/usr/bin/env bash
# Copies the code to a server over ssh and (re)starts the containers there with Docker Compose.
#   DEPLOY_HOST=user@your-server ./deploy/deploy.sh
# DEPLOY_HOST is anything ssh accepts (user@host or a Host from ~/.ssh/config). DEPLOY_DIR is the folder on the
# server, ~/wedding-prep by default. Your event.json and slideshow albums go up with the code. The quiz and its
# photos do not: they are edited in /admin on the live server, and a deploy must never overwrite them.
set -euo pipefail
HOST="${DEPLOY_HOST:?Set DEPLOY_HOST to your server, e.g. DEPLOY_HOST=user@example.com}"
DIR="${DEPLOY_DIR:-wedding-prep}"
cd "$(dirname "$0")/.."

rsync -az --delete \
  --exclude node_modules --exclude dist --exclude .git --exclude data --exclude .env --exclude wifi.env --exclude '*.tar.gz' --exclude '*.zip' \
  --exclude content/quiz.json --exclude content/media --exclude content/photos --exclude content/photo-locations.json \
  --exclude e2e-screenshots --exclude '*.tsbuildinfo' \
  ./ "$HOST:$DIR/"

ssh "$HOST" "cd $DIR && test -f .env || { echo 'Missing ~/$DIR/.env (copy deploy/env.example)'; exit 1; }; mkdir -p data && sudo docker compose up -d --build && sudo docker compose ps"
