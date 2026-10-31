<div align="center">

# SAMS — Student Attendance Management System

**Attendance, leave, routines and alerts for universities, colleges and schools.**
One web app, one API, and a mobile app on the way.

![React](https://img.shields.io/badge/React_19-20232a?logo=react&logoColor=61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646cff?logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express_5-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-336791?logo=postgresql&logoColor=white)
![Drizzle](https://img.shields.io/badge/Drizzle_ORM-c5f74f?logo=drizzle&logoColor=black)
![Expo](https://img.shields.io/badge/Expo-000020?logo=expo&logoColor=white)

[Screenshots](#screenshots) · [Features](#features) · [Architecture](#architecture) · [API](#api-overview) · [Deployment](#deployment) · [Testing](#testing)

</div>

---

## Why SAMS

Paper registers and spreadsheets break down once a department has several sections and a few hundred students. SAMS gives each person the view they need:

- **Class representatives and teachers** mark a class in seconds, on a phone or a laptop.
- **Students** see their attendance, routine and announcements, send leave requests and check in by QR code.
- **Admins** import a whole class from a spreadsheet or a photo, set the rules, read reports and see who changed what.

The academic structure is configurable, so the same install fits a university (8 semesters), a college (2 years) or a school (one class per year). Nothing is hard-wired to one institution.

## Screenshots

<p align="center">
  <img src="docs/screenshots/landing.png" alt="Landing page" width="900">
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/signin.png" alt="Sign in"><br><sub><b>Sign in</b> with a student ID or email, with first-login setup built in.</sub></td>
    <td width="50%"><img src="docs/screenshots/admin-import.png" alt="Import students"><br><sub><b>Import</b> a class from Excel, CSV or a photo of a list.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/admin-reports.png" alt="Reports and analytics"><br><sub><b>Reports</b> with filters, charts, and PDF and Excel export.</sub></td>
    <td width="50%"><img src="docs/screenshots/admin-settings.png" alt="Academic structure settings"><br><sub><b>Settings</b> that fit a university, a college or a school.</sub></td>
  </tr>
</table>

## Features

| Area | What it does |
|------|--------------|
| **Attendance** | Mark a whole section in one screen, edit a record later, or let students check in by scanning a session QR code. Works offline and syncs when the connection returns. |
| **Counting rule** | *Attended* = present + late. Excused classes are left out of the total, so approved leave never hurts a student. |
| **Alerts** | In-app, push, email and SMS, each switchable per person. Triggers: three absences in a row, low attendance, new announcements for your section, leave decisions, class reminders 30 minutes before, and a weekly summary on Sundays. |
| **Leave** | Students request leave for chosen courses. Staff approve or reject, and approved days become excused automatically. |
| **Import** | Add classes, sections and students from Excel, CSV or a **photo of a list** (OCR) with a preview you can correct before saving. |
| **Routine** | Weekly class routine. Admins edit everything; a CR edits only their own section. |
| **Reports** | PDF and Excel exports with summary figures, per-student and per-course sheets, and below-threshold rows highlighted. |
| **Accounts** | First sign-in with ID and ID, then a forced password change and a verified email (6-digit code). Resets go only to a verified address. |
| **Activity log** | Admins see every change with who, what and when. Entries older than 180 days are removed daily. |
| **Public lookup** | Anyone with a student ID can look up that student's attendance, no sign-in needed. |
| **Themes** | One design system with light and dark mode and a smooth theme transition. |

### Roles

| Role | Can do |
|------|--------|
| **Admin** | Everything: students, courses, imports, settings, reports, leave, announcements, routine, activity log, password resets. |
| **Teacher** | Mark attendance, see students and reports, review leave and post announcements for their own scope. |
| **CR** (class representative) | A teacher account tied to one section. Marks that section and edits its routine; sees only its students. A CR follows their cohort's batch, so the semester moves up with the students. |
| **Student** | Own attendance, courses, routine, announcements, leave, QR check-in, notifications and profile. |

## Configuration

Create a single `.env` at the repository root (it is git-ignored). Only the first three are required in production.

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Postgres connection string (Neon). |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Random strings, 32+ characters in production (`openssl rand -base64 48`). |
| `CLIENT_URL`, `SERVER_URL` | Public URLs, used for CORS and links inside emails. |
| `PORT` | API port. Default `5005`; production uses `3003`. |
| `JWT_ACCESS_EXPIRY`, `JWT_REFRESH_EXPIRY` | Token lifetimes. Defaults `15m` and `7d`. |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Email codes, password resets and alerts. The sender must be on a domain verified in Resend; the shared `onboarding@resend.dev` address only delivers to your own account. |
| `CLOUDINARY_CLOUD_NAME`, `_API_KEY`, `_API_SECRET` | Profile photos. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web push keys. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Optional SMS alerts. |
| `ALLOW_ADMIN_REGISTER`, `ALLOW_STUDENT_REGISTER` | Open sign-up switches. Keep `false` in production. |
| `LOCAL_DB` | **Development only.** Folder for the embedded database. Ignored in production. |
| `VITE_API_URL` | Client only. API base URL; leave unset when nginx serves `/api` on the same origin. |

> Real `.env` files are never committed. `.env.*` is ignored; only the `*.example` files are tracked.

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        W["Web app<br/>React + Vite + PWA"]
        M["Mobile app<br/>Expo (React Native)"]
    end

    subgraph API["API · Express 5 + TypeScript"]
        R["Routes /api/v1"] --> MW["Auth · Roles · Audit · Rate limit"] --> S["Services"]
        J["Scheduler<br/>reminders · weekly summary · term rollover"]
    end

    DB[("PostgreSQL<br/>Neon · Drizzle ORM")]
    X["Resend · Web push · Twilio · Cloudinary"]

    W --> R
    M --> R
    S --> DB
    J --> S
    S --> X
```

- **Versioned API.** `/api/v1` is the stable path for the mobile app; `/api` serves the web app.
- **Sessions.** Short-lived access token plus a refresh token. The web app keeps the refresh token in an httpOnly cookie; the mobile app (`X-Client: mobile`) receives it in the response body for secure storage.
- **Configurable terms.** A setting chooses the term name, how many terms there are, how long each lasts and when new batches start. Each student's semester is derived from their batch year and capped at the last term.
- **Alerts.** One dispatcher fans a message out to in-app, push, email and SMS according to each user's preferences. Email goes only to a verified address.
- **Audit trail.** One middleware records every successful change by a signed-in user, so new routes are covered automatically.

### First sign-in flow

```mermaid
sequenceDiagram
    participant S as Student
    participant A as API
    S->>A: Sign in with ID and ID
    A-->>S: Token flagged "must change password"
    S->>A: Any other request
    A-->>S: 403 PASSWORD_CHANGE_REQUIRED
    S->>A: Change password
    A-->>S: Fresh token
    S->>A: Add email
    A-->>S: 6-digit code (by email)
    S->>A: Enter code
    A-->>S: Email verified, alerts and resets now reach this inbox
```

### Project layout

```text
.
├── client/        Web app: React 19, Vite, Tailwind, TanStack Query, Zustand, framer-motion
│   └── src/       pages · layouts · components · hooks · services · store · config
├── server/        API: Express 5, Drizzle ORM, Zod
│   ├── src/       routes · controllers · services · middleware · models · utils · scripts
│   └── test/      unit tests and API checks
├── mobile/        Expo app (sign-in and student summary so far)
├── deploy/        nginx configs, deploy and preflight scripts
├── ecosystem.config.cjs   PM2 process file
└── update.sh      one-step production update
```

## Data model

Core tables (Drizzle schema in [`server/src/models/schema.ts`](server/src/models/schema.ts)):

| Group | Tables |
|-------|--------|
| People | `users`, `students`, `teachers` (CRs have `staff_type = 'cr'`) |
| Academics | `departments`, `courses`, `student_courses`, `class_routine`, `academic_faculty`, `section_representatives` |
| Attendance | `class_sessions`, `attendance`, `session_qr_tokens`, `leave_requests`, `leave_request_courses` |
| Communication | `announcements`, `notifications`, `notification_preferences`, `push_subscriptions` |
| Security | `refresh_tokens`, `password_reset_tokens`, `email_otps`, `audit_logs` |
| Settings | `system_settings` |

## API overview

Base path `/api/v1`. All routes except `/public/*` and the sign-in group need a bearer token.

| Group | Endpoints |
|-------|-----------|
| **Auth** `/auth` | `POST /login` · `/logout` · `/refresh-token` · `/forgot-password` · `/reset-password` · `GET /me` · `PATCH /change-password` · `POST /email/request-code` · `/email/verify` |
| **Public** `/public` | `GET /config` · `GET /students/:studentId` |
| **Students** `/admin/students` | list · get · profile · create · update · delete · `POST /:id/reset-password` |
| **Import** `/admin/import` | `GET /template` · `POST /students/preview` · `/validate` · `/commit` |
| **Courses** `/admin/courses` | list · create · update · delete · enrol · enrolled students |
| **Sessions** `/admin/sessions` | list · create · `GET/POST /:id/attendance` · `POST /:id/qr` |
| **Attendance** `/admin/attendance` | `PATCH /:id` |
| **Routine** `/admin/routine` | list · create · update · delete · bulk import |
| **Leave** `/admin/leave` | inbox · review |
| **Announcements** `/admin/announcements` | list · create · update · delete |
| **Reports** `/admin/reports` | attendance · export (PDF/Excel) · dashboard · trend · low-attendance · settings |
| **Activity log** `/admin/logs` | `GET /?q=&role=&before=&limit=` (admin only) |
| **Student** `/student` | profile · courses · attendance · QR check-in · leave · routine · announcements · notifications |
| **Alerts** `/alerts` | preferences · push subscription · weekly defaulters |

Responses use one envelope: `{ success, data?, message?, meta? }`.

## Security

- Passwords are hashed with bcrypt; refresh tokens are stored hashed and rotated on use.
- New accounts must replace the ID/ID password before the API will serve anything else.
- Password-reset links and OTP codes go only to an email the user has proved they own. Codes expire after 10 minutes and lock after 5 wrong tries.
- Role checks sit on every route; teachers and CRs are further limited to their own section's data.
- Helmet headers, CORS limited to `CLIENT_URL`, and strict rate limits on sign-in routes in production.
- Uploaded images are checked by content, not just file name.
- Once an admin exists, further admin sign-up is closed; open sign-up is off by default in production.

## Testing

```bash
cd server
npm test                # unit tests: semester maths, audit labels, photo parsing
npm run test:smoke      # first sign-in, forced password change, email code, reset, activity log
npm run test:cr         # a CR can edit only their own section's routine
npx tsc --noEmit        # type check
```

`test:smoke` and `test:cr` call a running development server (`npm run dev` with `LOCAL_DB` set). CI (`.github/workflows/ci.yml`) runs type checks, unit tests and the client build on every push.

## Deployment

Production runs on a VPS with nginx in front and PM2 supervising a single API process. The scheduler lives inside that process, so **keep it at one instance**.

```bash
bash deploy/preflight.sh     # checks the server before first deploy
bash deploy/deploy.sh        # install, build, start or reload PM2
bash update.sh               # later: pull main, rebuild, publish the site, reload the API
```

- nginx serves the built client and proxies `/api` to `127.0.0.1:3003` ([`deploy/nginx`](deploy/nginx)).
- The setup is built to share a VPS with other sites without touching them; see [`deploy/COEXISTENCE.md`](deploy/COEXISTENCE.md).
- After pulling a release that changes the schema, run `npm run db:push`. If it offers to truncate a table, answer **No**.

## Mobile app

`mobile/` is an Expo (React Native) app that talks to `/api/v1`. It currently has sign-in and a student summary; QR check-in is next.

## Roadmap

See [`New Features.md`](New%20Features.md) for planned work. Near-term items:

- QR check-in and offline marking in the mobile app
- A real-email requirement for staff accounts
- Course titles for imported programs
- Phone-width and accessibility pass across every staff page

## License

Private project. All rights reserved unless a license file says otherwise.
