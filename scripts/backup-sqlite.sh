#!/usr/bin/env bash
set -euo pipefail

# Safe online SQLite WAL backup script (cron-ready)
# Example daily cron (03:15 WIB):
#   15 3 * * * /srv/ravif-personal/scripts/backup-sqlite.sh /srv/data/cms.db /srv/backups 14

DB_PATH="${1:-cms-api/cms.db}"
BACKUP_DIR="${2:-backups}"
RETENTION_DAYS="${3:-14}"

if ! command -v sqlite3 >/dev/null 2>&1; then
  echo "error: sqlite3 CLI is required for safe WAL backups" >&2
  exit 1
fi

if [[ ! -f "$DB_PATH" ]]; then
  echo "error: database file not found at $DB_PATH" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"

STAMP="$(date -u +%Y%m%d-%H%M%S)"
TMP_SNAP="${BACKUP_DIR}/.cms-${STAMP}.db.tmp"
FINAL_GZ="${BACKUP_DIR}/cms-${STAMP}.db.gz"

trap 'rm -f "$TMP_SNAP"' EXIT

# Online atomic snapshot compatible with active WAL writers
sqlite3 "$DB_PATH" ".timeout 5000" ".backup '${TMP_SNAP}'"

# Verify snapshot integrity before archiving
INTEGRITY="$(sqlite3 "$TMP_SNAP" "PRAGMA integrity_check;")"
if [[ "$INTEGRITY" != "ok" ]]; then
  echo "error: integrity_check failed: $INTEGRITY" >&2
  exit 1
fi

gzip -9 -c "$TMP_SNAP" > "$FINAL_GZ"
rm -f "$TMP_SNAP"

# Prune backups older than retention window
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'cms-*.db.gz' -mtime +"$RETENTION_DAYS" -delete

echo "backup ok: $FINAL_GZ ($(du -h "$FINAL_GZ" | cut -f1))"
