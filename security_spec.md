# Security Specification — CargoRate Hub Firestore Rules

## 1. Data Invariants
1. Unauthenticated or unverified-email requests are denied across all collections.
2. Users can only create their own `/users/{uid}` profile with `role == 'member'` (unless verified owner admin `datapro.vandana@gmail.com`) and cannot modify `role`, `accessStatus`, `uid`, or `createdAt` on update.
3. PII (`email`, `photoUrl`) is isolated in `/users/{uid}/private/profile`, readable only by the owner or an admin.
4. User subcollections (`/users/{uid}/tariffs/{tariffId}` and `/users/{uid}/savedLanes/{laneId}`) enforce a Master Gate requiring the parent `/users/{uid}` document to exist with `accessStatus == 'approved'`.
5. `/loginLogs/{logId}` is append-only (`create` with server timestamp `request.time`, matching `uid` and verified `email`); updates and deletes are strictly forbidden.
6. All document IDs (`uid`, `tariffId`, `laneId`, `logId`) must match `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
7. All strings enforce `.size()` upper bounds, and all numeric freight charges enforce `>= 0 && <= 10000000`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read** on `/users/u1/tariffs/t1` -> `PERMISSION_DENIED`.
2. **Self-assigned admin escalation** creating `/users/u2` with `role: "admin"` as non-owner -> `PERMISSION_DENIED`.
3. **Status tampering** updating `/users/u2` `accessStatus` from `"revoked"` to `"approved"` as owner -> `PERMISSION_DENIED`.
4. **Shadow/ghost field** on tariff create (`{ ..., isAdminOverride: true }`) -> `PERMISSION_DENIED`.
5. **Cross-user read** of `/users/u1/private/profile` by `u2` -> `PERMISSION_DENIED`.
6. **Cross-user tariff write** creating `/users/u1/tariffs/t1` authenticated as `u2` -> `PERMISSION_DENIED`.
7. **Revoked-user Master Gate bypass** creating `/users/u2/tariffs/t1` when `/users/u2.accessStatus == "revoked"` -> `PERMISSION_DENIED`.
8. **Log spoofing** creating `/loginLogs/l1` with `uid: "u1"` while signed in as `u2` -> `PERMISSION_DENIED`.
9. **Timestamp forgery** creating `/loginLogs/l1` with client backdated `loginAt` != `request.time` -> `PERMISSION_DENIED`.
10. **Audit log tampering** updating or deleting `/loginLogs/l1` -> `PERMISSION_DENIED`.
11. **ID poisoning** creating `/users/u1/tariffs/${"a".repeat(300)}` -> `PERMISSION_DENIED`.
12. **Blanket list scraping** querying `/loginLogs` without `where('uid', '==', auth.uid)` as non-admin -> `PERMISSION_DENIED`.
