#!/usr/bin/env bash
set -euo pipefail

# Kredibly II — Automated Daily PostgreSQL Backup to Cloudflare R2 (Zero-dependency Node SigV4)
# Scheduled via crontab at 01:00 UTC (2:00 AM WAT):
#   0 1 * * * bash /root/Kredibly-II/scripts/backup-db-r2.sh >> /var/log/kredibly-backup.log 2>&1

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/../Backend/.env"

if [ ! -f "$ENV_FILE" ]; then
  echo "[$(date -u +%FT%TZ)] ERROR: $ENV_FILE not found"
  exit 1
fi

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
OBJECT_KEY="kredibly-db-${TIMESTAMP}.sql.gz"
TMP_FILE="/tmp/${OBJECT_KEY}"
trap 'rm -f "$TMP_FILE"' EXIT

# Strip Prisma-specific ?schema= query param that pg_dump rejects
PG_URI="${DATABASE_URL%%\?*}"

echo "[$(date -u +%FT%TZ)] Starting PostgreSQL backup..."
pg_dump "$PG_URI" --no-owner --no-acl | gzip -9 > "$TMP_FILE"

FILE_SIZE="$(du -h "$TMP_FILE" | cut -f1)"
echo "[$(date -u +%FT%TZ)] Dump compressed (${FILE_SIZE}). Uploading ${OBJECT_KEY} to R2 bucket ${R2_BUCKET}..."

TMP_FILE="$TMP_FILE" OBJECT_KEY="$OBJECT_KEY" node - <<'NODE_EOF'
const fs = require("fs");
const crypto = require("crypto");

(async () => {
  const endpoint = process.env.R2_ENDPOINT.replace(/\/$/, "");
  const bucket = process.env.R2_BUCKET || "kredibly-db-backups";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const key = process.env.OBJECT_KEY;
  const body = fs.readFileSync(process.env.TMP_FILE);

  const url = new URL(`${endpoint}/${bucket}/${key}`);
  const host = url.host;
  const region = "auto";
  const service = "s3";

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);

  const payloadHash = crypto.createHash("sha256").update(body).digest("hex");
  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    "PUT",
    url.pathname,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    crypto.createHash("sha256").update(canonicalRequest).digest("hex"),
  ].join("\n");

  const hmac = (k, d) => crypto.createHmac("sha256", k).update(d).digest();
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign)
    .digest("hex");

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(url.toString(), {
    method: "PUT",
    headers: {
      Host: host,
      "Content-Type": "application/gzip",
      "Content-Length": String(body.length),
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: authorization,
    },
    body,
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error(`R2 upload failed (${res.status}): ${errText}`);
    process.exit(1);
  }
})();
NODE_EOF

echo "[$(date -u +%FT%TZ)] SUCCESS: Uploaded ${OBJECT_KEY} (${FILE_SIZE}) to R2."
