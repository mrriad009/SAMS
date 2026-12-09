# Publishing the Android app on Google Play

Package `online.samsbd.app`, version 1.0.0 (versionCode 3). Release builds are signed with the upload key in `mobile/credentials/` (git-ignored). **Back that folder up somewhere safe**: every future update must be signed with the same key.

## 1. Build the release bundle (.aab)

Pick one.

**A. On this PC.** JDK 17 is in `F:\Android\jdk17` and the Android SDK (platform 36, build-tools 36, NDK 27.1) in `F:\Android\Sdk`. A full build takes about 10 minutes.

```powershell
$env:JAVA_HOME = 'F:\Android\jdk17'; $env:ANDROID_HOME = 'F:\Android\Sdk'; $env:GRADLE_USER_HOME = 'F:\Android\gradle'; $env:NODE_ENV = 'production'
cd F:\SAMS\mobile
npx expo prebuild --platform android --clean
Set-Content android\local.properties 'sdk.dir=F:/Android/Sdk'
cd android
.\gradlew assembleRelease bundleRelease
```

The bundle is `mobile/android/app/build/outputs/bundle/release/app-release.aab` (the APK next to it installs directly on a phone). The 1.0.0 build (versionCode 3) is saved in `mobile/dist/`. Use forward slashes in `local.properties`: backslashes are read as escapes and the build fails with "volume label syntax is incorrect".

To try it on the emulator: `F:\Android\Sdk\emulator\emulator.exe -avd sams -dns-server 1.1.1.1` (without `-dns-server` the emulator often cannot resolve names on this PC), then `F:\Android\Sdk\platform-tools\adb.exe install -r <apk>`.

**B. In Expo's cloud (EAS Build)** (needs a free Expo account, no SDK on the PC):

```powershell
cd F:\SAMS\mobile
npx eas-cli login
npx eas-cli build --platform android --profile production
```

On the first build EAS asks about the Android keystore: choose to upload your own, pick `mobile/credentials/sams-upload.keystore`, and type the alias and passwords from `mobile/credentials/keystore.properties`. EAS keeps it for later builds. `--profile preview` builds an installable `.apk` for testing on a phone instead.

Before either: bump `android.versionCode` in `mobile/app.json` for every new upload.

## 2. Play Console set-up (once)

1. Create the app: name **SAMS – Attendance**, default language English, App, Free.
2. **App access**: "All or some functionality is restricted". Add a test login so Google's reviewers can sign in: a student account and a CR account from the seed data (for example a Section 8E student ID with the same password, and `cr8e` / `cr8e`). Change these after review if you like.
3. **Ads**: No ads.
4. **Content rating** questionnaire: category *Utility, productivity, communication or other*; answer No to violence, sexual content, gambling, drugs; "users can interact"; No to sharing location. Result is usually *Everyone*.
5. **Target audience**: 18 and over (university students and staff). Not designed for children.
6. **News app**: No. **Government app**: No. **Financial features**: None. **Health**: None.
7. **Privacy policy URL**: `https://samsbd.online/privacy`
8. **Data safety** (answers that match the code):

| Question | Answer |
|---|---|
| Collects or shares user data? | Collects: yes. Shares with third parties: no (service providers acting for us do not count as sharing). |
| Encrypted in transit? | Yes (HTTPS only) |
| Can users request deletion? | Yes — by email to privacy@samsbd.online or through the department admin (accounts are created by the institution, not in the app) |
| Personal info | Name, Email address, User IDs, Phone number, Address (optional, entered by the department) — collected, required for app functionality and account management |
| Photos | Profile photo, optional, user-provided — app functionality |
| App activity | Other user-generated content (leave requests) — app functionality |
| App info and performance | Not collected (no crash or analytics SDK) |
| Device or other IDs | Push notification token — app functionality |
| Location, contacts, messages, audio, calendar, health, financial, web history | Not collected |

9. **Store listing**:
   - **Short description** (80 chars): `Class attendance, routine and leave for students and class representatives.`
   - **Full description**:

     > SAMS is the attendance app for your department.
     >
     > For students
     > • See your attendance for every course, and how many classes you can still miss and stay above 75%.
     > • Check in to class by scanning the QR code your teacher shows.
     > • Today's classes with room and time, and the full weekly routine.
     > • Apply for leave and follow its status.
     > • Alerts before class, when attendance runs low, and for department announcements.
     >
     > For class representatives and teachers
     > • Opens on the class that is on right now: mark the whole room in a few taps.
     > • Works without signal: attendance saved offline is sent automatically when you are back online.
     > • Students who check in by QR appear on your sheet live.
     >
     > Your account is created by your department. Sign in with your student or staff ID.
     > Website: samsbd.online

   - **App icon**: `mobile/assets/icon.png` exported at 512×512.
   - **Feature graphic**: 1024×500, blue (#2F6BFF) with the SAMS mark and the line "Attendance, without the paperwork."
   - **Phone screenshots** (2–8, 9:16): Welcome, student Home, Attendance, Routine, Inbox, CR Take attendance. Take them on a phone from the installed build.
   - Category **Education**; contact email the one you use for Play.

## 3. Release

1. Testing → **Internal testing** → create a release, upload the `.aab`, add testers (your own Gmail and the CRs), roll out. Testers install from the opt-in link within minutes.
2. Fix anything they find, bump `versionCode`, upload again.
3. New personal developer accounts must run a **closed test with at least 12 testers for 14 days** before production access is granted. Start this early.
4. Production → create a release from the tested bundle → send for review (usually 1–7 days).

## 4. Before each release

- `npm run typecheck` and `npm test` in `mobile/` pass.
- `extra.apiUrl` in `app.json` is `https://api.samsbd.online/api/v1` (not a local address).
- `google-services.json` is present in `mobile/` so push notifications work in the store build.
- versionCode bumped; `version` bumped when the change is visible to users.
