#!/usr/bin/env bash
set -euo pipefail
FILE="${1:-}"
if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "Usage: ./scripts/restore.sh <path-to-backup.sql.gz>"
  exit 1
fi
echo "Restoring PostgreSQL database from ${FILE} ..."
gunzip -c "$FILE" | docker compose exec -T postgres psql -U "${POSTGRES_USER:-hiresphere}" "${POSTGRES_DB:-hiresphere}"
echo "Restore complete."
