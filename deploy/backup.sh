#!/usr/bin/env bash
# Daily backup, run from cron on the VPS:  0 2 * * * /root/SAMS/deploy/backup.sh >> /var/log/sams-backup.log 2>&1
#
#   1. skips if nothing was written since the last run (still makes one copy a week)
#   2. dumps the local database to a dated file (kept permanently on the 1st of each month, 30 days otherwise)
#   3. checks the dump can be read back (pg_restore --list), so a broken file never replaces a good one
#   4. uploads it to Cloudflare R2 with rclone (when BACKUP_REMOTE is set), which checks the upload against the local file
#
# Needs: pg_dump, pg_restore, psql (apt install postgresql-client) and rclone with an R2 remote
# (see deploy/CLOUDFLARE.md). Settings come from the project's .env or the environment:
#   DATABASE_URL     the live (local) database
#   BACKUP_REMOTE    rclone target, e.g. r2:sams-backups; without it dumps stay on this server only
#   BACKUP_DIR       default /var/backups/sams
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# Read only the keys we need: .env holds values like `Name <a@b>` that a shell cannot source.
env_get() { [ -f "$ROOT/.env" ] && sed -n "s/^$1=//p" "$ROOT/.env" | tail -1 | sed 's/^"\(.*\)"$/\1/'; }
for k in DATABASE_URL BACKUP_REMOTE BACKUP_DIR; do
  [ -z "${!k:-}" ] && v="$(env_get "$k" || true)" && [ -n "$v" ] && export "$k=$v"
done

: "${DATABASE_URL:?DATABASE_URL is not set}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/sams}"
KEEP_DAYS="${KEEP_DAYS:-30}"
mkdir -p "$BACKUP_DIR"
umask 077

log() { echo "$(date '+%F %T') $*"; }
q() { psql "$1" -X -A -t -v ON_ERROR_STOP=1 -c "$2"; }

# 1. change check: total writes the server has counted, plus the ISO week so a copy is made at least weekly
FINGERPRINT="$(q "$DATABASE_URL" "select coalesce(sum(n_tup_ins+n_tup_upd+n_tup_del),0) from pg_stat_user_tables"):$(date +%G%V)"
if [ -f "$BACKUP_DIR/.fingerprint" ] && [ "$(cat "$BACKUP_DIR/.fingerprint")" = "$FINGERPRINT" ]; then
  log "no changes since the last backup, skipping"
  exit 0
fi

# 2. dump
STAMP="$(date +%Y%m%d)"
DUMP="$BACKUP_DIR/sams-$STAMP.dump"
pg_dump "$DATABASE_URL" -Fc --no-owner --no-privileges -f "$DUMP.tmp"

# 3. the archive must list every table the database has
TABLES="$(q "$DATABASE_URL" "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")"
IN_DUMP="$(pg_restore --list "$DUMP.tmp" | grep -c ' TABLE DATA public ' || true)"
if [ "$IN_DUMP" -lt "$TABLES" ]; then
  log "ERROR: dump has data for $IN_DUMP of $TABLES tables, keeping the previous backup"
  rm -f "$DUMP.tmp"
  exit 1
fi
mv "$DUMP.tmp" "$DUMP"
log "dumped $(du -h "$DUMP" | cut -f1) to $DUMP ($IN_DUMP tables)"

# 4. off-site copy on Cloudflare R2
if [ -n "${BACKUP_REMOTE:-}" ]; then
  rclone copy "$DUMP" "$BACKUP_REMOTE"
  log "copied to $BACKUP_REMOTE"
else
  log "WARNING: BACKUP_REMOTE is not set, the dump is only on this server"
fi

echo "$FINGERPRINT" > "$BACKUP_DIR/.fingerprint"
date +%s > "$BACKUP_DIR/last-success"

# retention: dailies expire after KEEP_DAYS, the dump from the 1st of each month is kept forever
find "$BACKUP_DIR" -name 'sams-*.dump' -mtime +"$KEEP_DAYS" ! -name 'sams-??????01.dump' -delete
log "done"
