#!/usr/bin/env bash
set -euo pipefail

# Kredibly II — Automated Daily PostgreSQL Backup to Cloudflare R2 (S3-compatible)
# Scheduled via crontab at 01:00 UTC (2:00 AM WAT):
#   0 1 * * * bash /root/Kredibly-II/scripts/backup-db-r2.sh >> /var/log/kredibly-backup.log 2>&1

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/../Backend/.env"

if [ ! -f "$ENV_FILE" ]; then
  echo "[$(date -u +%FT%TZ)] ERROR: $ENV_FILE not found"
  exit 1
fi

# Safely load required variables from Backend/.env
set -a
# shellcheck disable=SC1090
source <(grep -E '^(DATABASE_URL|R2_ENDPOINT|R2_BUCKET|R2_ACCESS_KEY_ID|R2_SECRET_ACCESS_KEY)=' "$ENV_FILE")
set +a

: "${DATABASE_URL:?Missing DATABASE_URL in Backend/.env}"
: "${R2_ENDPOINT:?Missing R2_ENDPOINT in Backend/.env}"
: "${R2_BUCKET:=kredibly-db-backups}"
: "${R2_ACCESS_KEY_ID:?Missing R2_ACCESS_KEY_ID in Backend/.env}"
: "${R2_SECRET_ACCESS_KEY:?Missing R2_SECRET_ACCESS_KEY in Backend/.env}"

TIMESTAMP="$(date -u +%Y-%m-%d_%H%M%S)"
TMP_FILE="/tmp/kredibly-db-${TIMESTAMP}.sql.gz"
trap 'rm -f "$TMP_FILE"' EXIT

echo "[$(date -u +%FT%TZ)] Starting PostgreSQL backup..."
pg_dump "$DATABASE_URL" --no-owner --no-acl | gzip -9 > "$TMP_FILE"

FILE_SIZE="$(du -h "$TMP_FILE" | cut -f1)"
echo "[$(date -u +%FT%TZ)] Dump compressed (${FILE_SIZE}). Uploading to R2 bucket ${R2_BUCKET}..."

AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" \
AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
AWS_DEFAULT_REGION="auto" \
aws s3 cp "$TMP_FILE" "s3://${R2_BUCKET}/kredibly-db-${TIMESTAMP}.sql.gz" \
  --endpoint-url "$R2_ENDPOINT" \
  --only-show-errors

echo "[$(date -u +%FT%TZ)] SUCCESS: Uploaded kredibly-db-${TIMESTAMP}.sql.gz (${FILE_SIZE}) to R2."
