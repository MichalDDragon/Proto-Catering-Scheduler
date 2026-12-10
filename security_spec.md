# Security Specification — Mise & Dispatch

## Data Invariants
1. **PII Isolation**: `/users/{userId}` contains `email` and `phone`. Only the owning user (`request.auth.uid == userId`) or a verified admin (`isAdmin()`) may read it. Non-PII crew display names live in `/teamDirectory/{userId}`.
2. **No Self-Assigned Admin Roles**: Standard users registering in `/users/{userId}` can only create with `role == 'employee'` unless they are the bootstrapped admin email (`michaladickson@gmail.com` with `email_verified == true`). Users cannot escalate their own `role` field on update.
3. **Master Gate on Subcollections**: `/opportunities/{opportunityId}/claims/{userId}`, `/standards/{standardId}/acknowledgments/{userId}`, and `/procedures/{procedureId}/runs/{runId}` require the parent document to exist before creation.
4. **Terminal State Locking**: Once a `DeliveryDispatch` reaches `status == 'delivered'`, a `WorkOpportunity` reaches `status == 'completed'` or `'cancelled'`, or a `ProcedureRun` reaches `status == 'completed'`, non-admin updates are blocked.
5. **Temporal Integrity**: `createdAt` and `updatedAt` (and `acknowledgedAt`) must equal `request.time` on create/update; `createdAt` and creator/owner IDs are immutable after creation.
6. **Strict Key & Size Enforcement**: Every create enforces `hasAll` + `hasOnly`; every update enforces `isValid[Entity](incoming())` AND `affectedKeys().hasOnly(...)`; every string has `.size()` bounds; every array has `.size() <= MAX`.
7. **Secure List Queries**: No blanket `allow list: if isSignedIn();`. Team-visible collections require `resource.data.visibility == 'team'`; private subcollections restrict `list` to `resource.data.userId == request.auth.uid || isAdmin()`.

## The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Self-Promotion on Create**: Non-admin creates `/users/{uid}` with `role: "manager"`.
2. **Role Escalation on Update**: Employee updates `/users/{uid}` with `role: "manager"`.
3. **PII Snooping**: Employee reads another user's `/users/{otherUid}`.
4. **Shadow Field Injection**: Manager creates `/opportunities/{id}` with extra field `isVerified: true`.
5. **ID Poisoning**: User creates `/opportunities/bad id with spaces and $ymbols` or >128-char ID.
6. **Email Spoofing**: Unverified token (`email_verified: false`) with admin email attempts write.
7. **Orphaned Claim**: Employee creates `/opportunities/nonexistent/claims/{uid}`.
8. **Identity Spoofing on Claim**: Employee creates `/opportunities/{id}/claims/{otherUid}` with `userId: otherUid`.
9. **Terminal State Tampering**: Employee modifies a `/deliveries/{id}` whose existing status is `"delivered"`.
10. **Client Timestamp Forgery**: User writes `createdAt` set to a past timestamp instead of `request.time`.
11. **Oversized Array / String Poisoning**: Manager writes 25 items into `Procedure.steps` (max 20) or >1000 chars into `notes`.
12. **Unfiltered Collection Scraping**: Unauthenticated or unverified user lists `/deliveries` or `/users`.
