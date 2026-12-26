#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${REPO_ROOT}/deploy/.env"
COMPOSE_FILE="${REPO_ROOT}/deploy/docker-compose.yml"

NO_PULL=0
for arg in "$@"; do
  case "$arg" in
    --no-pull)
      NO_PULL=1
      ;;
    *)
      echo "usage: $0 [--no-pull]" >&2
      exit 2
      ;;
  esac
done

cd "$REPO_ROOT"

if (( NO_PULL == 0 )); then
  echo "[1/5] Pulling latest changes..."
  git pull --ff-only
else
  echo "[1/5] Skipping git pull (--no-pull)."
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "error: missing deploy/.env. Copy deploy/.env.example or run ./scripts/init-env.sh" >&2
  exit 1
fi

chmod 600 "$ENV_FILE"

read_env_val() {
  local key="$1"
  local val
  val="$(grep -E "^${key}=" "$ENV_FILE" | tail -n1 | cut -d= -f2- | tr -d '\r' || true)"
  if [[ ${#val} -ge 2 && ( ( "$val" == \'*\' ) || ( "$val" == \"*\" ) ) ]]; then
    val="${val:1:${#val}-2}"
  fi
  printf '%s' "$val"
}

ADMIN_HASH="$(read_env_val ADMIN_PASSWORD_HASH)"
SESSION_SECRET="$(read_env_val SESSION_SECRET)"
COOKIE_SECURE="$(read_env_val COOKIE_SECURE)"
TUNNEL_TOKEN="$(read_env_val TUNNEL_TOKEN)"
APP_PORT="$(read_env_val APP_PORT)"
APP_PORT="${APP_PORT:-8088}"

if [[ -z "$ADMIN_HASH" || "$ADMIN_HASH" == *"CHANGE_ME"* || ! "$ADMIN_HASH" =~ ^\$argon2 ]]; then
  echo "error: invalid or placeholder ADMIN_PASSWORD_HASH in deploy/.env" >&2
  exit 1
fi

if [[ -z "$TUNNEL_TOKEN" || "$TUNNEL_TOKEN" == *"CHANGE_ME"* ]]; then
  echo "error: invalid or placeholder TUNNEL_TOKEN in deploy/.env" >&2
  exit 1
fi

MIN_SECRET=32
if [[ "$COOKIE_SECURE" != "true" && "$COOKIE_SECURE" != "1" && "$COOKIE_SECURE" != "TRUE" ]]; then
  MIN_SECRET=16
fi
if [[ -z "$SESSION_SECRET" || "$SESSION_SECRET" == *"change-this"* || "$SESSION_SECRET" == *"CHANGE_ME"* ]] || (( ${#SESSION_SECRET} < MIN_SECRET )); then
  echo "error: SESSION_SECRET in deploy/.env must be >= ${MIN_SECRET} chars and non-placeholder" >&2
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "error: docker is required" >&2
  exit 1
fi

API_STATUS="$(docker inspect -f '{{.State.Status}}' ravif-cms-api 2>/dev/null || true)"
API_RESTARTING="$(docker inspect -f '{{.State.Restarting}}' ravif-cms-api 2>/dev/null || true)"
if [[ "$API_STATUS" == "running" && "$API_RESTARTING" != "true" ]]; then
  echo "[2/5] Running pre-deploy SQLite WAL backup..."
  if ! "${REPO_ROOT}/scripts/backup-sqlite.sh" --docker ravif-cms-api "${REPO_ROOT}/backups" 14; then
    echo "warning: pre-deploy backup skipped because ravif-cms-api was not ready; continuing deploy..." >&2
  fi
else
  echo "[2/5] Skipping pre-deploy backup (ravif-cms-api status: ${API_STATUS:-not created})."
fi

echo "[3/5] Building images sequentially (prevents VPS RAM/CPU thrashing)..."
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" build web
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" build cms-api
echo "[3/5] Starting hardened containers..."
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --remove-orphans

echo "[4/5] Waiting for loopback healthcheck on http://127.0.0.1:${APP_PORT}/api/health ..."
HEALTH_OK=0
for _ in $(seq 1 45); do
  BODY=""
  if command -v curl >/dev/null 2>&1; then
    BODY="$(curl -fsS --max-time 2 "http://127.0.0.1:${APP_PORT}/api/health" 2>/dev/null || true)"
  elif command -v python3 >/dev/null 2>&1; then
    BODY="$(python3 -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:${APP_PORT}/api/health', timeout=2).read().decode())" 2>/dev/null || true)"
  fi
  if [[ "$BODY" == *'"db_ok":true'* || "$BODY" == *'"db_ok": true'* ]]; then
    HEALTH_OK=1
    break
  fi
  sleep 1
done

if (( HEALTH_OK == 0 )); then
  echo "error: healthcheck failed after 45s. Recent logs:" >&2
  docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" logs --tail=30 >&2 || true
  exit 1
fi

echo "[5/5] Deployment healthy!"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" ps
echo "Tunnel target: http://127.0.0.1:${APP_PORT}"
