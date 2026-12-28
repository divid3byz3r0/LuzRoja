#!/usr/bin/env bash
# Nightly PostgreSQL backup for the LuzRoja production stack.
# Example cron (03:15 daily):
#   15 3 * * * /opt/luzroja/infra/scripts/backup-postgres.sh >> /var/log/luzroja-backup.log 2>&1
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
COMPOSE_FILE="${COMPOSE_FILE:-${REPO_ROOT}/infra/docker-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-${REPO_ROOT}/infra/.env}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/luzroja}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

mkdir -p "${BACKUP_DIR}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="${BACKUP_DIR}/luzroja-db-${STAMP}.sql.gz"

docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' | gzip -9 > "${OUT}"

find "${BACKUP_DIR}" -maxdepth 1 -name 'luzroja-db-*.sql.gz' -mtime +"${RETENTION_DAYS}" -delete
echo "Backup written: ${OUT}"
echo "REMINDER: copy backups off-VPS (rclone/scp/Lightsail snapshot)."
