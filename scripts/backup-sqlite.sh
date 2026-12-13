#!/usr/bin/env bash
set -euo pipefail

# Safe online SQLite WAL backup script (host file or running Docker container)
# Host mode:
#   ./scripts/backup-sqlite.sh [db_path=cms-api/cms.db] [backup_dir=backups] [retention_days=14]
# Docker mode:
#   ./scripts/backup-sqlite.sh --docker [container=ravif-cms-api] [backup_dir=backups] [retention_days=14] [--with-uploads]

MODE="host"
WITH_UPLOADS=0
POSITIONAL=()

for arg in "$@"; do
  case "$arg" in
    --docker)
      MODE="docker"
      ;;
    --with-uploads)
      WITH_UPLOADS=1
      ;;
    *)
      POSITIONAL+=("$arg")
      ;;
  esac
done

STAMP="$(date -u +%Y%m%d-%H%M%S)"
TMP_SNAP=""
TMP_GZ=""
TMP_TAR=""
CONTAINER=""
SNAP_CONTAINER=""

cleanup() {
  rm -f "$TMP_SNAP" "$TMP_GZ" "$TMP_TAR" 2>/dev/null || true
  if [[ "$MODE" == "docker" && -n "$CONTAINER" && -n "$SNAP_CONTAINER" ]]; then
    docker exec "$CONTAINER" rm -f "$SNAP_CONTAINER" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if [[ "$MODE" == "docker" ]]; then
  CONTAINER="${POSITIONAL[0]:-ravif-cms-api}"
  BACKUP_DIR="${POSITIONAL[1]:-backups}"
  RETENTION_DAYS="${POSITIONAL[2]:-14}"

  if ! command -v docker >/dev/null 2>&1; then
    echo "error: docker CLI is required for --docker mode" >&2
    exit 1
  fi
  if [[ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null || true)" != "true" ]]; then
    echo "error: container '$CONTAINER' is not running" >&2
    exit 1
  fi

  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"

  SNAP_CONTAINER="/tmp/cms-snap-${STAMP}.db"
  TMP_GZ="${BACKUP_DIR}/.cms-${STAMP}.db.gz.tmp"
  FINAL_GZ="${BACKUP_DIR}/cms-${STAMP}.db.gz"

  docker exec "$CONTAINER" sqlite3 /data/cms.db ".timeout 5000" ".backup '${SNAP_CONTAINER}'"

  INTEGRITY="$(docker exec "$CONTAINER" sqlite3 "$SNAP_CONTAINER" "PRAGMA integrity_check;" | tr -d '\r')"
  if [[ "$INTEGRITY" != "ok" ]]; then
    echo "error: integrity_check failed: $INTEGRITY" >&2
    exit 1
  fi

  (
    umask 077
    docker exec "$CONTAINER" cat "$SNAP_CONTAINER" | gzip -9 -c > "$TMP_GZ"
  )
  chmod 600 "$TMP_GZ"
  mv "$TMP_GZ" "$FINAL_GZ"

  docker exec "$CONTAINER" rm -f "$SNAP_CONTAINER" >/dev/null 2>&1 || true
  SNAP_CONTAINER=""

  find "$BACKUP_DIR" -maxdepth 1 -type f -name 'cms-*.db.gz' -mtime +"$RETENTION_DAYS" -delete
  echo "backup ok: $FINAL_GZ ($(du -h "$FINAL_GZ" | cut -f1))"

  if (( WITH_UPLOADS == 1 )); then
    TMP_TAR="${BACKUP_DIR}/.uploads-${STAMP}.tar.gz.tmp"
    FINAL_TAR="${BACKUP_DIR}/uploads-${STAMP}.tar.gz"
    (
      umask 077
      docker exec "$CONTAINER" tar -C /data -czf - uploads > "$TMP_TAR"
    )
    chmod 600 "$TMP_TAR"
    mv "$TMP_TAR" "$FINAL_TAR"
    find "$BACKUP_DIR" -maxdepth 1 -type f -name 'uploads-*.tar.gz' -mtime +"$RETENTION_DAYS" -delete
    echo "uploads backup ok: $FINAL_TAR ($(du -h "$FINAL_TAR" | cut -f1))"
  fi
else
  DB_PATH="${POSITIONAL[0]:-cms-api/cms.db}"
  BACKUP_DIR="${POSITIONAL[1]:-backups}"
  RETENTION_DAYS="${POSITIONAL[2]:-14}"

  if ! command -v sqlite3 >/dev/null 2>&1; then
    echo "error: sqlite3 CLI is required for safe WAL backups" >&2
    exit 1
  fi
  if [[ ! -f "$DB_PATH" ]]; then
    echo "error: database file not found at $DB_PATH" >&2
    exit 1
  fi

  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"

  TMP_SNAP="${BACKUP_DIR}/.cms-${STAMP}.db.tmp"
  TMP_GZ="${BACKUP_DIR}/.cms-${STAMP}.db.gz.tmp"
  FINAL_GZ="${BACKUP_DIR}/cms-${STAMP}.db.gz"

  # Online atomic snapshot compatible with active WAL writers
  sqlite3 "$DB_PATH" ".timeout 5000" ".backup '${TMP_SNAP}'"

  # Verify snapshot integrity before archiving
  INTEGRITY="$(sqlite3 "$TMP_SNAP" "PRAGMA integrity_check;" | tr -d '\r')"
  if [[ "$INTEGRITY" != "ok" ]]; then
    echo "error: integrity_check failed: $INTEGRITY" >&2
    exit 1
  fi

  (
    umask 077
    gzip -9 -c "$TMP_SNAP" > "$TMP_GZ"
  )
  chmod 600 "$TMP_GZ"
  mv "$TMP_GZ" "$FINAL_GZ"
  rm -f "$TMP_SNAP"
  TMP_SNAP=""

  # Prune backups older than retention window
  find "$BACKUP_DIR" -maxdepth 1 -type f -name 'cms-*.db.gz' -mtime +"$RETENTION_DAYS" -delete

  echo "backup ok: $FINAL_GZ ($(du -h "$FINAL_GZ" | cut -f1))"
fi
