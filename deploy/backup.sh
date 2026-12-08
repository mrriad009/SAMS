#!/usr/bin/env bash
# Daily backup, run from cron on the VPS:  0 2 * * * /var/www/samsbd.online/deploy/backup.sh >> /var/log/sams-backup.log 2>&1
#
#   1. skips if nothing was written since the last run (so Neon is not woken for nothing)
#   2. dumps the local database to a dated file (kept permanently on the 1st of each month, 30 days otherwise)
#   3. restores that dump into Neon in ONE transaction (a failed copy leaves the last good copy untouched)
#   4. compares row counts table by table and fails loudly on any difference
#   5. optionally pushes the dump off-site with rclone
#
# Needs: pg_dump, pg_restore, psql (apt install postgresql-client). Settings come from server/.env or the environment:
#   DATABASE_URL     the live (local) database
#   NEON_BACKUP_URL  Neon connection string used only as the backup target
#   BACKUP_DIR       default /var/backups/sams
#   BACKUP_REMOTE    optional rclone target, e.g. r2:sams-backups
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -f "$ROOT/server/.env" ]; then set -a; . "$ROOT/server/.env"; set +a; fi

: "${DATABASE_URL:?DATABASE_URL is not set}"
: "${NEON_BACKUP_URL:?NEON_BACKUP_URL is not set}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/sams}"
KEEP_DAYS="${KEEP_DAYS:-30}"
NEON_LIMIT_MB="${NEON_LIMIT_MB:-512}"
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
mv "$DUMP.tmp" "$DUMP"
log "dumped $(du -h "$DUMP" | cut -f1) to $DUMP"

# 3. restore into Neon, all or nothing
pg_restore -d "$NEON_BACKUP_URL" --clean --if-exists --no-owner --no-privileges --single-transaction "$DUMP"
log "restored into Neon"

# 4. verify: same row count in every table on both sides
COUNT_SQL="$(q "$DATABASE_URL" "select string_agg(format('select %L as t, count(*) as n from public.%I', table_name, table_name), ' union all ' order by table_name) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")"
LOCAL_COUNTS="$(q "$DATABASE_URL" "$COUNT_SQL order by 1")"
NEON_COUNTS="$(q "$NEON_BACKUP_URL" "$COUNT_SQL order by 1")"
if [ "$LOCAL_COUNTS" != "$NEON_COUNTS" ]; then
  log "ERROR: row counts differ between local and Neon"
  diff <(echo "$LOCAL_COUNTS") <(echo "$NEON_COUNTS") || true
  exit 1
fi
log "verified $(echo "$LOCAL_COUNTS" | wc -l | tr -d ' ') tables match"

# Neon storage warning at 70% of the plan limit
NEON_MB="$(q "$NEON_BACKUP_URL" "select pg_database_size(current_database())/1024/1024")"
if [ "$NEON_MB" -gt $((NEON_LIMIT_MB * 70 / 100)) ]; then
  log "WARNING: Neon copy is ${NEON_MB} MB of ${NEON_LIMIT_MB} MB, plan an upgrade or trim"
fi

# 5. off-site copy (optional)
if [ -n "${BACKUP_REMOTE:-}" ]; then
  rclone copy "$DUMP" "$BACKUP_REMOTE" && log "copied off-site to $BACKUP_REMOTE"
fi

echo "$FINGERPRINT" > "$BACKUP_DIR/.fingerprint"
date +%s > "$BACKUP_DIR/last-success"

# retention: dailies expire after KEEP_DAYS, the dump from the 1st of each month is kept forever
find "$BACKUP_DIR" -name 'sams-*.dump' -mtime +"$KEEP_DAYS" ! -name 'sams-??????01.dump' -delete
log "done"
