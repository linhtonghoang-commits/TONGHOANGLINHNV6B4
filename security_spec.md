# Security Specification (`studentRuns` & `admins`)

## 1. Data Invariants
1. Every `studentRuns/{runId}` document MUST either be created by an authenticated, email-verified user (`ownerUid == request.auth.uid`) OR submitted through the write-only student dropbox (`request.auth == null && ownerUid == 'student_guest'`), always with `syncedToDrive == false` on creation and server-verified `createdAt == request.time`.
2. Unauthenticated callers (`request.auth == null`) have ZERO `get`, `list`, `update`, or `delete` access to `studentRuns`. Only the verified Teacher (`linh.tonghoang@gmail.com` or an entry in `/admins/{uid}`) can `list`, `get`, `update` (only `syncedToDrive`), or `delete` any student's run across the classroom.
3. Document IDs (`runId`, `adminUid`) MUST match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
4. All strings have strict min/max lengths matching `firebase-blueprint.json`, and integers (`score`, `correct`, `total`, `maxCombo`) have strict numeric bounds.
5. Client writes to `/admins/{adminUid}` are strictly denied (`if false`) so no user can self-assign teacher/admin privileges.

## 2. Dirty Dozen Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Read / List Scraping**: `auth == null` attempting `get(/studentRuns/run_1)` or `list(/studentRuns)`.
2. **Unauthenticated Update / Delete**: `auth == null` attempting to modify `score` or delete `/studentRuns/run_1`.
3. **Guest Impersonating Real UID**: `auth == null` creating `/studentRuns/run_1` with `ownerUid: 'some_real_uid'` instead of `'student_guest'`.
4. **Signed-in UID Spoofing**: Student A (`uid_a`) creates `/studentRuns/run_1` with `ownerUid: 'uid_b'`.
5. **Pre-marked Sync Bypass**: Student creates `/studentRuns/run_1` with `syncedToDrive: true`.
6. **Client Timestamp Forgery**: Student creates `/studentRuns/run_1` with forged `createdAt` != `request.time`.
7. **Shadow / Ghost Field Injection**: Student creates `/studentRuns/run_1` with extra field `isAdmin: true`.
8. **Oversized String DoS**: Student creates `/studentRuns/run_1` with `name` of 500 chars (> 60) or `runId` of 300 chars (> 128).
9. **Score / Correct Tampering**: Student creates `/studentRuns/run_1` with `score: -10` or `correct: 99` (> 24).
10. **Blanket List Scraping**: Signed-in non-teacher queries `/studentRuns` without `where('ownerUid', '==', auth.uid)`.
11. **Student Self-Update / Delete**: Signed-in non-teacher updates their own `score` or deletes their submitted run.
12. **Admin Privilege Escalation & Email Spoof**: Non-teacher writes `/admins/{uid}` with `{ role: 'teacher' }`, or unverified account claims teacher email (`email_verified == false`).
