# Security Specification — CargoRate Hub Firestore Rules

## 1. Data Invariants
1. Unauthenticated or unverified-email requests are denied across all collections.
2. New non-admin Google logins can ONLY create `/users/{uid}` with `role == 'member'` and `accessStatus == 'pending'`.
3. Only `isAdmin()` (owner admin `datapro.vandana@gmail.com` or verified UIDs in `/admins/{uid}`) can approve, decline, restrict, suspend, ban, or promote users, and manage `/admins/{adminUid}` (without deleting their own marker).
4. Users whose status is `declined` may resubmit their own access request back to `pending` (modifying only `accessStatus`, `requestNote`, `requestedAt`, `lastLoginAt`, `displayName`, `resubmitCount`). Users who are `banned`, `restricted`, `suspended`, or `revoked` cannot self-resubmit or restore access.
5. PII (`email`, `photoUrl`) is isolated in `/users/{uid}/private/profile`, readable only by the owner or an admin.
6. User subcollections (`/users/{uid}/tariffs/{tariffId}` and `/users/{uid}/savedLanes/{laneId}`) and `/searchLogs/{logId}` enforce a Master Gate requiring `/users/{uid}.accessStatus == 'approved'`.
7. `/loginLogs/{logId}` and `/searchLogs/{logId}` are append-only (`create` with server timestamp `request.time`, matching `uid` and verified `email`); updates and deletes are strictly forbidden, and `list` is restricted to `isAdmin()` or the document owner.
8. All document IDs (`uid`, `tariffId`, `laneId`, `logId`, `adminUid`) must match `^[a-zA-Z0-9_\-]+$` and length `<= 128`, with `.size()` guards on all strings and lists.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read** on `/users/u1/tariffs/t1` -> `PERMISSION_DENIED`.
2. **Self-assigned admin escalation** creating `/users/u2` with `role: "admin"` or `accessStatus: "approved"` as non-admin -> `PERMISSION_DENIED`.
3. **Banned user self-resubmit** updating `/users/u2` `accessStatus` from `"banned"` to `"pending"` or `"approved"` as owner -> `PERMISSION_DENIED`.
4. **Restricted/suspended user self-resubmit** updating `/users/u2` `accessStatus` from `"suspended"`/`"restricted"` to `"pending"` as owner -> `PERMISSION_DENIED`.
5. **Shadow/ghost field** on user update (`{ ..., isSuperAdmin: true }`) -> `PERMISSION_DENIED`.
6. **Non-admin admin promotion** creating `/admins/u2` while signed in as member `u2` -> `PERMISSION_DENIED`.
7. **Cross-user read** of `/users/u1/private/profile` by `u2` -> `PERMISSION_DENIED`.
8. **Pending/declined/banned Master Gate bypass** creating `/users/u2/tariffs/t1` or `/searchLogs/s1` when `/users/u2.accessStatus != "approved"` -> `PERMISSION_DENIED`.
9. **Search log spoofing** creating `/searchLogs/s1` with `uid: "u1"` or mismatched `userEmail` while signed in as `u2` -> `PERMISSION_DENIED`.
10. **Timestamp forgery** creating `/searchLogs/s1` or `/loginLogs/l1` with client backdated timestamp `!= request.time` -> `PERMISSION_DENIED`.
11. **Array poisoning** creating `/searchLogs/s1` with `rateLines` containing > 9 entries or non-string element -> `PERMISSION_DENIED`.
12. **Blanket list scraping** querying `/users`, `/loginLogs`, `/searchLogs`, or `/admins` as non-admin without owner filter -> `PERMISSION_DENIED`.
