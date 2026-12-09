#!/usr/bin/env bash
# One-time move of the live data from Neon to the Postgres on this VPS. Stop the API first (pm2 stop attendance-api)
# so nothing is written during the copy. Run from the project root:
#   NEON_URL='postgresql://...neon.tech/...?sslmode=require' DATABASE_URL='postgresql://sams:...@127.0.0.1:5432/sams' \
#     bash deploy/migrate-from-neon.sh
# The target must be an empty database. The copy is one transaction: if anything fails, the target stays empty.
set -euo pipefail

: "${NEON_URL:?NEON_URL is not set}"
: "${DATABASE_URL:?DATABASE_URL is not set}"
q() { psql "$1" -X -A -t -v ON_ERROR_STOP=1 -c "$2"; }

if [ "$(q "$DATABASE_URL" "select count(*) from information_schema.tables where table_schema='public'")" != "0" ]; then
  echo "Target database already has tables; refusing to overwrite it." >&2
  exit 1
fi

DUMP="$(mktemp --suffix=.dump)"
trap 'rm -f "$DUMP"' EXIT
pg_dump "$NEON_URL" -Fc --no-owner --no-privileges -f "$DUMP"
pg_restore -d "$DATABASE_URL" --no-owner --no-privileges --single-transaction "$DUMP"

COUNT_SQL="$(q "$NEON_URL" "select string_agg(format('select %L as t, count(*) as n from public.%I', table_name, table_name), ' union all ' order by table_name) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")"
if ! diff <(q "$NEON_URL" "$COUNT_SQL order by 1") <(q "$DATABASE_URL" "$COUNT_SQL order by 1"); then
  echo "ERROR: row counts differ between Neon and the VPS database (lines above)." >&2
  exit 1
fi
echo "Copied: every table has the same row count on both sides. Point DATABASE_URL in the project's .env at the VPS database."
