#!/usr/bin/env bash
set -euo pipefail
BACKUP_DIR="${1:-./backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"
echo "Backing up PostgreSQL database to ${BACKUP_DIR}/hiresphere_${TIMESTAMP}.sql.gz ..."
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER:-hiresphere}" "${POSTGRES_DB:-hiresphere}" | gzip > "${BACKUP_DIR}/hiresphere_${TIMESTAMP}.sql.gz"
echo "Backup complete."
