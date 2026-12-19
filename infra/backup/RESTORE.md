# Backups and restore

## What runs

| Layer | What | When | Kept | Where |
|---|---|---|---|---|
| App backup (`backup.sh`) | PostgreSQL dump + uploaded photos | Nightly ~03:30 | 14 days | `/var/backups/look-immo` on the VPS |
| Contabo Auto Backup | Whole VPS disk (includes the files above) | Daily | 10 days | Contabo control panel → Auto Backup |

Check the last run: `systemctl status look-immo-backup.service` or
`journalctl -u look-immo-backup.service -n 20`. Run one now:
`systemctl start look-immo-backup.service`.

## Restore the database

**Always rehearse into a scratch database first.** Restoring over production
replaces every row written since the backup.

```bash
f=/var/backups/look-immo/db-YYYYMMDD-HHMM.dump

# 1. Rehearse: restore into a throwaway DB and inspect it
docker exec look-immo-db sh -c 'createdb -U "$POSTGRES_USER" restore_test'
docker exec -i look-immo-db sh -c 'pg_restore -U "$POSTGRES_USER" -d restore_test --no-owner --exit-on-error' < "$f"
docker exec -it look-immo-db sh -c 'psql -U "$POSTGRES_USER" -d restore_test'   # look around, \q to quit

# 2a. Recover only some rows: copy them out of restore_test with psql.

# 2b. Full restore over production (stops the app while it runs):
docker compose stop backend frontend
docker exec -i look-immo-db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --exit-on-error' < "$f"
docker compose up -d backend frontend

# 3. Clean up
docker exec look-immo-db sh -c 'dropdb -U "$POSTGRES_USER" restore_test'
```

## Restore photos

```bash
t=/var/backups/look-immo/uploads-YYYYMMDD-HHMM.tar.gz
tar -xzf "$t" -C /var/lib/docker/volumes/look-immotn_uploads_data/_data
```

## Optional: off-site copy to object storage

Contabo Auto Backup already copies the backup folder off the server daily.
For a copy that doesn't depend on Contabo, create a bucket (Backblaze B2,
Cloudflare R2, Contabo Object Storage…) and an access key limited to it, then
create `/root/.backup-offsite.env` on the VPS (`chmod 600`):

```
RCLONE_CONFIG_OFFSITE_TYPE=s3
RCLONE_CONFIG_OFFSITE_PROVIDER=Other
RCLONE_CONFIG_OFFSITE_ENDPOINT=https://<provider endpoint>
RCLONE_CONFIG_OFFSITE_ACCESS_KEY_ID=<key id>
RCLONE_CONFIG_OFFSITE_SECRET_ACCESS_KEY=<secret>
BACKUP_BUCKET=<bucket name>
```

The next nightly run uploads automatically and keeps 30 days there; test it
now with `systemctl start look-immo-backup.service` and check the journal for
`off-site: copied`.
