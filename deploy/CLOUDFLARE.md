# Production on Cloudflare + VPS (no Neon)

## Architecture

```text
Browser ──> samsbd.online ───────────────> Cloudflare Pages (the React site, static)
              └─ /api/*, /uploads/* ──────> Pages Function (client/functions) ─┐   old app builds, old avatar links
                                                                                │
Browser, app ──> api.samsbd.online ──> Cloudflare proxy ──> nginx (VPS) ──> Express :3003 (PM2) ──> Postgres (VPS, localhost only)
                                                                              │
                                              cron 02:00  deploy/backup.sh ───┴──> Cloudflare R2 bucket sams-backups
```

- **Website**: static files on Cloudflare Pages. It calls `https://api.samsbd.online/api` (set in `client/.env.production`).
- **API**: the same Express server as before, on the VPS behind Cloudflare. nginx reads the visitor IP from Cloudflare, so rate limits and the activity log see real users.
- **Database**: Postgres on the VPS, reachable only from the VPS. No usage limits, no cold starts.
- **Backups**: one dump a day when data changed (at least weekly), checked, then copied to R2. Kept 30 days locally, monthly dumps forever.
- **Mobile app**: new builds call `https://api.samsbd.online/api/v1`. Builds already on phones call `https://samsbd.online/api/v1`; the Pages Function forwards those to the API, with the visitor IP in a header the API trusts only with `EDGE_PROXY_KEY`.
- **Free plan limits**: Pages static requests are unlimited. Only forwarded requests (old app builds) count toward the Workers free quota of 100,000 a day.

## One-time setup

Generate the shared key once and keep it for steps 3 and 5: `openssl rand -hex 32`.

### 1. Cloudflare
1. Add `samsbd.online` to your Cloudflare account and switch the domain's nameservers at the registrar to the two Cloudflare gives you. Skip if the domain is already on Cloudflare.
2. SSL/TLS → Overview → **Full (strict)**.

### 2. Postgres on the VPS
```bash
sudo apt install -y postgresql postgresql-client rclone
sudo -u postgres psql -c "create role sams login password 'CHOOSE-A-PASSWORD'" -c "create database sams owner sams"
```
Postgres listens on localhost only by default; keep it that way.

### 3. Move the data from Neon (skip if production already runs on the VPS database)
`pg_dump` must be the same or newer major version as Neon's server (`psql "$NEON_URL" -Atc 'show server_version'`). If it is older, install the matching client from apt.postgresql.org.
```bash
cd /root/SAMS                      # the project folder on the VPS
pm2 stop attendance-api            # nothing is written during the copy
NEON_URL='postgresql://...neon.tech/...?sslmode=require' \
DATABASE_URL='postgresql://sams:CHOOSE-A-PASSWORD@127.0.0.1:5432/sams' \
  bash deploy/migrate-from-neon.sh
```
It stops with an error if any table's row count differs. Then edit `/root/SAMS/.env` (template: `deploy/.env.production.example`):
`DATABASE_URL` (VPS database), `SERVER_URL=https://api.samsbd.online`, `EDGE_PROXY_KEY`, `BACKUP_REMOTE=r2:sams-backups`.

### 4. API on api.samsbd.online
1. Cloudflare DNS: `A  api  <VPS IP>`, **Proxied**.
2. On the VPS:
   ```bash
   git pull && bash update.sh      # builds and reloads attendance-api with the new .env
   sudo cp deploy/nginx/api.samsbd.online.conf /etc/nginx/sites-available/api.samsbd.online
   sudo ln -sf /etc/nginx/sites-available/api.samsbd.online /etc/nginx/sites-enabled/api.samsbd.online
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d api.samsbd.online
   curl https://api.samsbd.online/api/health    # {"success":true,...}
   ```

### 5. Website on Cloudflare Pages (from your computer, in `client/`)
```bash
npx wrangler@4 login
npx wrangler@4 pages project create sams --production-branch main
npx wrangler@4 pages secret put EDGE_PROXY_KEY --project-name sams    # paste the same key
npm run deploy
```
Then Cloudflare dashboard → Workers & Pages → **sams** → Custom domains → add `samsbd.online` and `www.samsbd.online`. This replaces the old `samsbd.online` DNS record that pointed at the VPS.

Check: open https://samsbd.online, sign in, mark a class, and run `curl https://samsbd.online/api/v1/health` (the path old app builds use).

After it works, remove the old site from the VPS: `sudo rm /etc/nginx/sites-enabled/samsbd.online && sudo nginx -t && sudo systemctl reload nginx`.

### 6. Backups to R2
1. Cloudflare → R2 → create bucket `sams-backups`. R2 → Manage API tokens → create a token with **Object Read & Write** on that bucket. Note the access key ID, secret and the S3 endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`.
2. On the VPS, `rclone config` → new remote named `r2`, type `s3`, provider `Cloudflare`, paste the keys and endpoint. In `~/.config/rclone/rclone.conf` add `no_check_bucket = true` under `[r2]` (a bucket-scoped token cannot list buckets).
3. Run once by hand, then schedule it:
   ```bash
   bash deploy/backup.sh && rclone ls r2:sams-backups
   (crontab -l; echo "0 2 * * * $PWD/deploy/backup.sh >> /var/log/sams-backup.log 2>&1") | crontab -
   ```
4. Prove a restore works: `createdb -U sams -h 127.0.0.1 sams_restore_test && pg_restore -d postgresql://sams:...@127.0.0.1/sams_restore_test --no-owner /var/backups/sams/sams-YYYYMMDD.dump`, look at a few tables, then `dropdb`.

### 7. Mobile release
`mobile/app.json` now points to `api.samsbd.online` with `versionCode` 3. Build the signed release as before (`credentials/keystore.properties` must be present), e.g. `npx expo prebuild -p android` then `cd android && ./gradlew bundleRelease` for Play, or `assembleRelease` for an APK.

### 8. Turn Neon off
After a week of good backups in R2 (`cat /var/backups/sams/last-success`), delete the Neon project from the Neon dashboard.

## Everyday deploys
- API: on the VPS, `bash update.sh`.
- Website: on your computer, `cd client && npm run deploy`.

## Rollback
- Website: Workers & Pages → sams → Deployments → pick an earlier one → Rollback.
- Back to the VPS-served site: remove the custom domain from Pages, point `samsbd.online` at the VPS again, and restore the old nginx site from git history (`git show 8bac493:deploy/nginx/samsbd.online.conf`).
