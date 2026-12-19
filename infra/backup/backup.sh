#!/usr/bin/env bash
# Nightly backup of the LOOK IMMO database and uploaded photos.
# Installed as a systemd timer by infra/backup/install.sh; restore steps are
# in infra/backup/RESTORE.md.
#
#  - Database: pg_dump custom format (compressed, restorable with pg_restore),
#    checked by listing its contents before it is kept.
#  - Photos: tar.gz of the uploads Docker volume.
#  - Kept 14 days in /var/backups/look-immo.
#  - Off-site: if /root/.backup-offsite.env exists, each night's files are
#    copied to the S3-compatible bucket it describes (rclone), and copies
#    older than 30 days are removed there. Without that file the off-site
#    step is skipped with a warning — local backups still run.
set -euo pipefail

DEST=/var/backups/look-immo
UPLOADS=/var/lib/docker/volumes/look-immotn_uploads_data/_data
KEEP_DAYS=14
OFFSITE_KEEP_DAYS=30
ts=$(date +%Y%m%d-%H%M)
mkdir -p "$DEST"
chmod 700 "$DEST"

log() { echo "$(date '+%F %T') $*"; }

# ── Database ──────────────────────────────────────────────────────────────
db_tmp="$DEST/.db-$ts.dump.partial"
docker exec look-immo-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner' > "$db_tmp"
# A dump that pg_restore can't read is not a backup.
docker exec -i look-immo-db pg_restore --list < "$db_tmp" > /dev/null
mv "$db_tmp" "$DEST/db-$ts.dump"
log "database: $(du -h "$DEST/db-$ts.dump" | cut -f1)"

# ── Photos ────────────────────────────────────────────────────────────────
up_tmp="$DEST/.uploads-$ts.tar.gz.partial"
tar -czf "$up_tmp" -C "$UPLOADS" .
mv "$up_tmp" "$DEST/uploads-$ts.tar.gz"
log "photos:   $(du -h "$DEST/uploads-$ts.tar.gz" | cut -f1)"

# ── Local retention ───────────────────────────────────────────────────────
find "$DEST" -maxdepth 1 -type f \( -name 'db-*.dump' -o -name 'uploads-*.tar.gz' \) -mtime +"$KEEP_DAYS" -delete
find "$DEST" -maxdepth 1 -type f -name '.*.partial' -delete

# ── Off-site copy ─────────────────────────────────────────────────────────
if [ -f /root/.backup-offsite.env ]; then
  # Defines RCLONE_CONFIG_OFFSITE_* (type, provider, keys, endpoint) and BACKUP_BUCKET.
  set -a; . /root/.backup-offsite.env; set +a
  rclone copy "$DEST" "offsite:$BACKUP_BUCKET/look-immo" \
    --include "db-$ts.dump" --include "uploads-$ts.tar.gz" --s3-no-check-bucket
  rclone delete "offsite:$BACKUP_BUCKET/look-immo" --min-age "${OFFSITE_KEEP_DAYS}d" --s3-no-check-bucket
  log "off-site: copied to bucket $BACKUP_BUCKET"
else
  log "WARNING off-site: /root/.backup-offsite.env missing — backup kept on this server only"
fi

log "backup OK"
