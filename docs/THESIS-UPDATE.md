# Thesis update — December 2026

The June draft (`Riad-CSE-898-extended(Final).docx`) describes SAMS before it went live. Since then the system was deployed to production, got a native Android app, and gained automated tests. This file lists what in the draft is now out of date and gives replacement text in the same voice. Copy each block into the matching section.

## 1. Sections to change in the draft

| Draft section | What it says now | What is true now |
|---|---|---|
| 2.2 System Architecture and Design, Fig. 2.1 | PostgreSQL on NeonDB | PostgreSQL 14 on our own VPS; website on Cloudflare Pages; see §2 below and `docs/deployment.svg` |
| 2.3 Technology Stack, Table 2.2 | NeonDB; web only | add the rows in §5 |
| 3.3 Testing and Validation | "I tested by hand… No full unit suite. No production deploy." | replace with §4 |
| 4.2 Mobile Access | "This is not a second codebase and it is not a store app." | keep the PWA paragraph, then add §3 (native app) |
| 5.3 Recommendations and Future Work | "Deploy the system on production hosting…", "Keep the installed web app… unless the department later asks for a store build" | both are done; use §6 |

## 2. Production deployment (new section after 2.2, or in Chapter IV)

SAMS runs at **samsbd.online**. The first plan was hosted Postgres on NeonDB. In December the free plan's monthly compute quota ran out and the live API answered every request with a server error until the month reset. That outage decided the design: the database had to live somewhere with no monthly meter.

The system now has three parts.

- **Website on Cloudflare Pages.** Vite builds the React app into static files. Cloudflare serves them from its edge, so the site loads fast and costs nothing to host. `www.samsbd.online` redirects to the bare domain with a Cloudflare redirect rule.
- **API and database on a VPS.** The Express API runs under pm2 on port 3003, behind nginx, at `api.samsbd.online`. PostgreSQL 14 runs on the same machine and only listens on 127.0.0.1, so nothing outside the server can reach it. Let's Encrypt (certbot) gives the API its TLS certificate.
- **Cloudflare in front of both.** DNS moved from Namecheap to Cloudflare. Every request reaches the VPS through Cloudflare, which hides the server's address and absorbs junk traffic.

Two details took the most care.

1. **The real client IP.** Behind two proxies, Express would see Cloudflare's address for every user, and the login rate limit would lock out the whole university at once. nginx trusts only Cloudflare's published IP ranges and reads `CF-Connecting-IP`. Requests that come through the website's `/api` proxy (a small Cloudflare Pages Function) carry the visitor's IP in a header that the API only believes when a shared secret key comes with it.
2. **Sign-in across sub-domains.** The website calls `api.samsbd.online` directly. The refresh token is an HTTP-only cookie scoped to `/api/auth`, marked `Secure` and `SameSite=None`, and CORS allows only `https://samsbd.online`. The phone app has no cookie jar, so it sends `X-Client: mobile` and gets the refresh token in the response body instead, which it keeps in the Android Keystore.

**Backups.** A cron job runs `deploy/backup.sh` at 2 a.m. It skips the dump when nothing changed since the last one, checks that every table made it into the dump before replacing the previous file, keeps 30 days of dailies plus the first dump of each month, and can copy each dump to Cloudflare R2 off the server. I restored a dump into an empty database and compared row counts with the live one: 74 users, 26 students and 79 courses on both sides.

**Updating.** `update.sh` on the server pulls the branch, runs `npm ci` and the TypeScript build, and reloads only the `attendance-api` process. The VPS also hosts other projects, so the scripts never touch their pm2 processes or nginx sites. The website deploys with one command (`npm run deploy` in `client/`).

## 3. Native Android app (add to 4.2 Mobile Access)

The PWA covers the browser. Three things pushed me to a store app anyway: the QR check-in needs a camera that opens instantly, class reminders need real push notifications on Android, and a CR in a basement classroom needs a sheet that works with no signal. The app lives in `mobile/` and is built with **Expo SDK 54 (React Native 0.81, new architecture)** and **expo-router**. It is a second client, not a second backend: it talks to the same Express API under `/api/v1`.

**Screens by role.**

| Role | Tabs and screens |
|---|---|
| Student | Home (overall attendance, quick actions, today's classes with *Now*/*Next*), Attendance (per course, how many classes can still be missed at 75%), Routine (week strip, opens on today), Inbox (alerts and announcements, unread badge), Profile; QR check-in; leave requests |
| CR / teacher | Take attendance (opens on the class that is running now), Account (pending offline saves) |
| Anyone | Welcome, sign in, forgot password, public student look-up |

**Design.** One small design system in `src/theme.ts` and `src/ui.tsx`: Inter and Inter Tight fonts, a blue primary (#2F6BFF), light and dark themes that follow the phone, consistent spacing, rounded cards, and skeleton placeholders instead of spinners. Icon buttons carry accessibility labels, and a light haptic tap confirms selections and saves.

**Offline first.** TanStack Query keeps every screen's last data on the phone for a week, so the app opens with no network. When a CR saves attendance offline, the sheet goes into a local queue and is sent automatically when the phone is back online or the app returns to the foreground; the Account tab shows how many saves are waiting.

**Push.** The app registers its Firebase Cloud Messaging token with the API after sign-in. The server's scheduler sends class reminders 30 minutes before class and a weekly summary on Sundays; alerts also go out for low attendance, announcements and leave decisions. Each user picks which alerts they want.

**Security.** Access and refresh tokens are stored with `expo-secure-store` (Android Keystore). A refresh token is used once and replaced. The release build is shrunk with R8, blocks permissions it does not need (microphone, storage, overlay), and is signed with the project's upload key.

**Small decisions that matter in a classroom.** The staff screen looks up the routine and preselects the course that is running now, or starting within 15 minutes, so marking is one tap away. The routine opens on today even on narrow phones. A session restored from storage is awaited before the app decides you are signed out, so opening a notification never drops you on the welcome screen.

## 4. Testing and Validation (replaces 3.3)

Testing now has three layers: automated unit tests, end-to-end scripts against a running server, and checks on the live production system.

**Table 3.3: Automated tests**

| Suite | Command | What it covers | Result |
|---|---|---|---|
| Server unit | `npm test` (server) | attendance counting rules | 3/3 pass |
| Mobile unit | `npm test` (mobile) | classes still needed or missable at a threshold; picking the class in progress from the routine | 6/6 pass |
| Smoke (end to end) | `npm run test:smoke` | admin creates a student, first sign-in is forced to change the password, email code, password reset, audit log entries | pass |
| CR scope (end to end) | `npm run test:cr` | CR accounts can only see and mark their own semester and section | pass |
| Type checks | `tsc` in server, client, mobile | the whole code base compiles with strict TypeScript | pass |

The GitHub Actions workflow runs on every push: type check and unit tests for the server and the mobile app, type check and production build for the website.

**Table 3.4: End-to-end and production checks**

| Check | Expected | Observed |
|---|---|---|
| CR marks *All present* in the app, student opens Attendance | student's course shows 1/1, 100% | Pass |
| API health over HTTPS at api.samsbd.online | 200 | Pass |
| Website sign-in from samsbd.online | CORS allows the site; refresh cookie is HttpOnly, Secure, SameSite=None | Pass |
| Cookie refresh (web) and body refresh (mobile) | new access token | Pass |
| www.samsbd.online/login?x=1 | 301 to samsbd.online/login?x=1 | Pass |
| Unknown paths on the API host | 404, nothing else exposed | Pass |
| Backup restore into an empty database | same row counts as live | Pass |

**Bugs found while testing, and fixed.**

- Opening the app from a notification or a link showed the welcome screen even though the user was signed in: the tab layouts decided before the saved session had loaded. They now wait for it.
- The show-password icon slipped outside the field on narrow screens.
- On a fresh database the first visitor may register as administrator. The production admin account was created right after deployment, so the server now refuses further admin registration.
- The backup script failed because it loaded the whole `.env` as shell code; it now reads only the three values it needs.

**Limitations.** No load test was run; the VPS is a single machine, so a hardware failure means restoring from backup. iOS is not built yet. Course titles in the routine import are course codes; an admin has to enter the full names.

## 5. Rows to add to Table 2.2 (Technology Stack)

| Layer | Technologies used |
|---|---|
| Mobile app | Expo SDK 54, React Native 0.81, expo-router, TanStack Query (persisted), expo-secure-store, expo-camera, Firebase Cloud Messaging |
| Hosting | Cloudflare Pages + Pages Functions (website), Ubuntu 22.04 VPS with nginx, pm2 and Let's Encrypt (API) |
| Database | PostgreSQL 14 on the VPS (replaces NeonDB), Drizzle ORM |
| Operations | Cloudflare DNS and redirect rules, cron backups with pg_dump, optional Cloudflare R2 off-site copies, GitHub Actions CI |

## 6. Recommendations and Future Work (replaces the first two bullets of 5.3)

- Turn on off-site backups to Cloudflare R2 so a lost server does not mean lost records.
- Publish the Android app on Google Play, first to internal testers (the CRs of one batch), then to all students.
- Build the iOS version from the same code; the app is already written with Expo, so this is mostly signing and store work.
- Enter full course titles for every course code so lists read "CSE 4205 · Software Engineering" instead of the code alone.
- Add a load test before opening the system to every department.
