#!/usr/bin/env bash
# Health monitor for the Luz Roja production stack.
# Sends Telegram alerts on state transitions only (OK->FAIL, FAIL->OK, reminders).
# Suggested cron (run every 5 minutes as root or a docker-group user):
#   */5 * * * * /opt/luzroja/infra/scripts/monitor.sh >> /var/log/luzroja-monitor.log 2>&1
#
# Options:
#   --test     send a test Telegram message and exit
#   --dry-run  run checks and print alerts without sending or updating state
set -uo pipefail

SCRIPT_PATH="$(readlink -f "${BASH_SOURCE[0]}" 2>/dev/null || printf '%s' "${BASH_SOURCE[0]}")"
SCRIPT_DIR="$(cd "$(dirname "${SCRIPT_PATH}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
COMPOSE_FILE="${COMPOSE_FILE:-${REPO_ROOT}/infra/docker-compose.prod.yml}"
COMPOSE_ENV_FILE="${COMPOSE_ENV_FILE:-${REPO_ROOT}/infra/.env}"
BACKEND_ENV_FILE="${BACKEND_ENV_FILE:-${REPO_ROOT}/backend/.env}"
STATE_DIR="${STATE_DIR:-/var/tmp/luzroja-monitor}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/luzroja}"
BACKUP_MAX_AGE_HOURS="${BACKUP_MAX_AGE_HOURS:-36}"
DISK_MAX_PCT="${DISK_MAX_PCT:-85}"
SITE_URL="${SITE_URL:-https://luzroja.vip}"
FRONTEND_CHECK_URL="${FRONTEND_CHECK_URL:-${SITE_URL%/}/en/}"
BACKEND_CHECK_URL="${BACKEND_CHECK_URL:-${SITE_URL%/}/api/health}"
CERT_HOST="${CERT_HOST:-luzroja.vip}"
CERT_PORT="${CERT_PORT:-443}"
CERT_PATH="${CERT_PATH:-/etc/letsencrypt/live/luzroja.vip/fullchain.pem}"
CERT_WARN_DAYS="${CERT_WARN_DAYS:-14}"
CERT_CHECK_ENABLED="${CERT_CHECK_ENABLED:-1}"
ALERT_REMINDER_SECONDS="${ALERT_REMINDER_SECONDS:-21600}"
TELEGRAM_ENV_FILE="${TELEGRAM_ENV_FILE:-}"
MONITOR_VERBOSE="${MONITOR_VERBOSE:-0}"
MODE="${1:-}"
REQUIRED_SERVICES=(frontend backend scheduler worker postgres redis)

COMPOSE=(docker compose --env-file "${COMPOSE_ENV_FILE}" -f "${COMPOSE_FILE}")

log() {
  printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"
}

read_env() {
  local key="$1"
  shift
  local current="${!key:-}"
  if [ -n "${current}" ]; then
    printf '%s' "${current}"
    return
  fi
  local file value
  for file in "$@"; do
    [ -n "${file}" ] && [ -r "${file}" ] || continue
    value="$(grep -E "^[[:space:]]*(export[[:space:]]+)?${key}=" "${file}" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '\r' | \
      sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'\$//")"
    if [ -n "${value}" ]; then
      printf '%s' "${value}"
      return
    fi
  done
}

TELEGRAM_BOT_TOKEN="$(read_env TELEGRAM_BOT_TOKEN "${TELEGRAM_ENV_FILE}" "${BACKEND_ENV_FILE}")"
TELEGRAM_ADMIN_CHAT_IDS="$(read_env TELEGRAM_ADMIN_CHAT_IDS "${TELEGRAM_ENV_FILE}" "${BACKEND_ENV_FILE}")"

send_telegram() {
  local text="$1" raw chat_id failed=0
  if [ -z "${TELEGRAM_BOT_TOKEN}" ] || [ -z "${TELEGRAM_ADMIN_CHAT_IDS}" ]; then
    log "Telegram is not configured (TELEGRAM_BOT_TOKEN / TELEGRAM_ADMIN_CHAT_IDS); would send: ${text}"
    return 1
  fi
  local IFS=','
  local response http_code body
  for raw in ${TELEGRAM_ADMIN_CHAT_IDS}; do
    chat_id="$(printf '%s' "${raw}" | tr -d '[:space:]')"
    [ -n "${chat_id}" ] || continue
    response="$(curl -sS --max-time 10 -X POST \
      "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      --data-urlencode "chat_id=${chat_id}" \
      --data-urlencode "text=${text}" \
      --data-urlencode "disable_web_page_preview=true" \
      -w $'\n%{http_code}' 2>&1 || true)"
    http_code="$(printf '%s\n' "${response}" | tail -n 1)"
    body="$(printf '%s\n' "${response}" | sed '$d' | tr '\n' ' ' | cut -c1-200)"
    if [ "${http_code}" != "200" ]; then
      log "Telegram send failed for chat ${chat_id} (HTTP ${http_code}): ${body}"
      failed=1
    fi
  done
  return ${failed}
}

if [ "${MODE}" = "--test" ]; then
  if send_telegram "✅ Luz Roja monitor test from $(hostname) at $(date -u +%Y-%m-%dT%H:%M:%SZ)"; then
    echo "Telegram test message sent."
    exit 0
  fi
  echo "Telegram test failed or not configured." >&2
  exit 1
fi

mkdir -p "${STATE_DIR}" 2>/dev/null || true
MESSAGES=()
NOW_TS="$(date +%s)"

record_check() {
  local name="$1" status="$2" detail="$3"
  local state_file="${STATE_DIR}/${name}.state"
  local prev="" last_alert=0
  if [ -f "${state_file}" ]; then
    read -r prev last_alert < "${state_file}" || true
  fi
  last_alert="${last_alert:-0}"

  if [ "${MONITOR_VERBOSE}" = "1" ]; then
    log "CHECK ${name}: ${status} — ${detail}"
  fi

  if [ "${status}" = "OK" ]; then
    if [ "${prev}" = "FAIL" ]; then
      MESSAGES+=("✅ RECOVERED: ${name} — ${detail}")
    fi
    if [ "${MODE}" != "--dry-run" ]; then
      printf 'OK 0\n' > "${state_file}" 2>/dev/null || true
    fi
    return
  fi

  if [ "${prev}" != "FAIL" ] || [ $((NOW_TS - last_alert)) -ge "${ALERT_REMINDER_SECONDS}" ]; then
    MESSAGES+=("🔴 FAIL: ${name} — ${detail}")
    if [ "${MODE}" != "--dry-run" ]; then
      printf 'FAIL %s\n' "${NOW_TS}" > "${state_file}" 2>/dev/null || true
    fi
  elif [ "${MODE}" != "--dry-run" ]; then
    printf 'FAIL %s\n' "${last_alert}" > "${state_file}" 2>/dev/null || true
  fi
}

# 1) Frontend HTTP
# Follow expected redirects: /en/ redirects to /en/<preferred-category>/ (e.g. /en/women/).
front_http="$(curl -fsSL -o /dev/null --max-time 10 -w '%{http_code}' "${FRONTEND_CHECK_URL}" 2>/dev/null || true)"
front_http="${front_http:-000}"
if [ "${front_http}" = "200" ]; then
  record_check frontend OK "HTTP 200 ${FRONTEND_CHECK_URL}"
else
  record_check frontend FAIL "HTTP ${front_http} ${FRONTEND_CHECK_URL}"
fi

# 2) Backend health
backend_body="$(curl -fsS --max-time 10 "${BACKEND_CHECK_URL}" 2>/dev/null || true)"
if printf '%s' "${backend_body}" | grep -q '"status"[[:space:]]*:[[:space:]]*"ok"'; then
  record_check backend OK "HTTP ok ${BACKEND_CHECK_URL}"
else
  record_check backend FAIL "unhealthy or unreachable ${BACKEND_CHECK_URL}"
fi

# 3) Docker Compose services
if command -v docker >/dev/null 2>&1; then
  running="$("${COMPOSE[@]}" ps --services --filter status=running 2>/dev/null || true)"
  missing=()
  for svc in "${REQUIRED_SERVICES[@]}"; do
    if ! printf '%s\n' "${running}" | grep -qx "${svc}"; then
      missing+=("${svc}")
    fi
  done
  if [ "${#missing[@]}" -eq 0 ] && [ -n "${running}" ]; then
    record_check docker_services OK "all required services running"
  else
    record_check docker_services FAIL "missing/not running: ${missing[*]:-unable to query compose}"
  fi
else
  record_check docker_services FAIL "docker command not found"
fi

# 4) Postgres and Redis readiness
if "${COMPOSE[@]}" exec -T postgres sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"' >/dev/null 2>&1; then
  record_check postgres OK "pg_isready"
else
  record_check postgres FAIL "pg_isready failed"
fi
if "${COMPOSE[@]}" exec -T redis redis-cli ping 2>/dev/null | grep -q '^PONG'; then
  record_check redis OK "redis PONG"
else
  record_check redis FAIL "redis ping failed"
fi

# 5) Root disk usage
disk_pct="$(df -P / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')"
if [[ "${disk_pct}" =~ ^[0-9]+$ ]] && [ "${disk_pct}" -le "${DISK_MAX_PCT}" ]; then
  record_check disk OK "${disk_pct}% used (limit ${DISK_MAX_PCT}%)"
else
  record_check disk FAIL "${disk_pct:-unknown}% used (limit ${DISK_MAX_PCT}%)"
fi

# 6) Latest PostgreSQL backup age
backup_limit_min=$((BACKUP_MAX_AGE_HOURS * 60))
if [ -d "${BACKUP_DIR}" ] && find "${BACKUP_DIR}" -maxdepth 1 -name 'luzroja-db-*.sql.gz' -mmin "-${backup_limit_min}" 2>/dev/null | grep -q .; then
  record_check backup OK "backup newer than ${BACKUP_MAX_AGE_HOURS}h in ${BACKUP_DIR}"
else
  latest_backup="$(ls -1t "${BACKUP_DIR}"/luzroja-db-*.sql.gz 2>/dev/null | head -1 || true)"
  record_check backup FAIL "no ${BACKUP_DIR}/luzroja-db-*.sql.gz newer than ${BACKUP_MAX_AGE_HOURS}h${latest_backup:+ (latest: ${latest_backup})}"
fi

# 7) TLS certificate expiry (prefer live TLS handshake so non-root runs work)
if [ "${CERT_CHECK_ENABLED}" = "1" ]; then
  end_date=""
  if command -v openssl >/dev/null 2>&1; then
    end_date="$(timeout 8 openssl s_client -servername "${CERT_HOST}" -connect "${CERT_HOST}:${CERT_PORT}" </dev/null 2>/dev/null | \
      openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2- || true)"
    if [ -z "${end_date}" ] && [ -r "${CERT_PATH}" ]; then
      end_date="$(openssl x509 -enddate -noout -in "${CERT_PATH}" 2>/dev/null | cut -d= -f2- || true)"
    fi
  elif [ -r "${CERT_PATH}" ]; then
    end_date="$(openssl x509 -enddate -noout -in "${CERT_PATH}" 2>/dev/null | cut -d= -f2- || true)"
  fi

  if [ -n "${end_date}" ]; then
    end_ts="$(date -d "${end_date}" +%s 2>/dev/null || echo 0)"
    if [ "${end_ts}" -gt 0 ]; then
      days_left=$(( (end_ts - NOW_TS) / 86400 ))
      if [ "${days_left}" -ge "${CERT_WARN_DAYS}" ]; then
        record_check cert OK "${CERT_HOST}:${CERT_PORT} expires in ${days_left} days"
      else
        record_check cert FAIL "${CERT_HOST}:${CERT_PORT} expires in ${days_left} days"
      fi
    else
      record_check cert FAIL "could not parse certificate expiry"
    fi
  else
    record_check cert FAIL "could not read certificate expiry from ${CERT_HOST}:${CERT_PORT} (or ${CERT_PATH})"
  fi
fi

if [ "${#MESSAGES[@]}" -gt 0 ]; then
  msg="🖥️ Luz Roja monitor ($(hostname)) — $(date -u +%Y-%m-%dT%H:%M:%SZ)"$'\n'"$(printf '%s\n' "${MESSAGES[@]}")"
  if [ "${MODE}" = "--dry-run" ]; then
    printf '%s\n' "${msg}"
  else
    log "Sending alert with ${#MESSAGES[@]} item(s)"
    send_telegram "${msg}" || true
  fi
  exit 0
fi

log "all checks OK"
if [ "${MODE}" = "--dry-run" ]; then
  echo "All checks OK."
fi
