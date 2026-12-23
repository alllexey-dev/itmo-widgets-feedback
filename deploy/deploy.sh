#!/usr/bin/env bash
# Ship the committed HEAD to the server and rebuild the container: git archive -> app/,
# SQLite backup (last 10 kept), docker compose up --build, wait until healthy.
set -euo pipefail

SERVER=${SERVER:-alllexey.dev}
STACK_DIR=${STACK_DIR:-/mnt/raid/srv/web/feedback}
BACKUP_DIR=${BACKUP_DIR:-/mnt/raid/backups/deploys/feedback}

cd "$(git rev-parse --show-toplevel)"
if [[ -n $(git status --porcelain --untracked-files=no) ]]; then
  echo "warning: uncommitted changes are not deployed, only HEAD is" >&2
fi
rev=$(git rev-parse --short=12 HEAD)

ssh "$SERVER" "rm -rf '$STACK_DIR/app.new' && mkdir -p '$STACK_DIR/app.new' && mkdir -p '$STACK_DIR/data'"
git archive HEAD | ssh "$SERVER" "tar -x -C '$STACK_DIR/app.new'"
ssh "$SERVER" bash -s -- "$STACK_DIR" "$BACKUP_DIR" "$rev" <<'REMOTE'
set -euo pipefail
stack=$1 backups=$2 rev=$3
cd "$stack"
if [[ ! -f .env ]]; then
  echo "$stack/.env is missing: FEEDBACK_SECRET and FEEDBACK_SITE_SECRET" >&2
  exit 1
fi
# Before anything changes: without the secret the new container would not start.
if ! grep -q '^FEEDBACK_SITE_SECRET=.' .env; then
  echo "$stack/.env has no FEEDBACK_SITE_SECRET, the secret of the service \`ideas\` in the cabinet" >&2
  exit 1
fi
if [[ -f data/feedback.db ]]; then
  install -d -m 700 "$backups"
  out="$backups/$(date -u +%Y%m%dT%H%M%SZ)-$rev.sqlite"
  python3 - data/feedback.db "$out" <<'PY'
import sqlite3
import sys

src, dst = sqlite3.connect(sys.argv[1]), sqlite3.connect(sys.argv[2])
src.backup(dst)
dst.close()
src.close()
PY
  gzip "$out"
  ls -1t "$backups"/*.sqlite.gz | tail -n +11 | xargs -r rm --
  echo "backup: $out.gz (uploads are not in it: data/uploads stays in place)"
fi
rm -rf app
mv app.new app
cp app/deploy/compose.yml compose.yml
echo "$rev" > REVISION
docker compose up -d --build --remove-orphans --wait --wait-timeout 180
docker image prune -f > /dev/null
docker compose ps
REMOTE
