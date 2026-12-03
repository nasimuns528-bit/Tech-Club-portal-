# Security Specification — GITAMW Unified Technical Clubs Management Portal

## 1. Data Invariants
1. **Role Escalation Prevention**: A user profile created via self-registration MUST always have `role == "STUDENT_MEMBER"` and `assignedClub == "none"`. Users cannot update their own `role` or `assignedClub`. Only `SUPER_ADMIN` can alter roles or club assignments.
2. **Club & Senior Admin Isolation**: Only `SUPER_ADMIN`, `FACULTY_COORDINATOR`, and `CLUB_PRESIDENT` (`isClubSeniorAdmin(clubId)`) have submission review, approval, modification, publication, deletion, and Excel export permissions, strictly scoped to their `assignedClub` (unless `role == "SUPER_ADMIN"` or `assignedClub == "both"`). `AUTHORIZED_CLUB_LEAD` and `STUDENT_MEMBER` do NOT have administrative approval or modification access over user submissions.
3. **PII Isolation**: Public collections (`club_memberships`, `digital_id_verifications`, `certificates`) never store `email` or `contactNumber`. Feedback (`feedback`) is strictly private (`create`-only for public, `read`/`update` only for `SUPER_ADMIN` or respective club Faculty Coordinator / President).
4. **Duplicate Prevention**: `membership_applications` uses deterministic ID `${clubId}_${applicantUid}`; `event_registrations` uses `${eventId}_${userUid}`; `monthly_performers` uses `${clubId}_${monthKey}`.
5. **Mandatory Pending Approval & Draft Isolation**:
   - User-submitted Joining Applications MUST start with `status == "pending"`, `presidentApprovalStatus == "pending"`, and `facultyApprovalStatus == "pending"`. Both the Club President and Faculty Coordinator must approve before `status` transitions to `"approved"` and `club_memberships` can be created (`getAfter` invariant).
   - User-submitted Projects MUST start with `status == "pending"` and `publicationStatus == "draft"`.
   - User-submitted Certificates MUST start with `approvalStatus == "pending"` and `publicationStatus == "draft"` (`status == "valid"`).
   - User-submitted Achievements MUST start with `approvalStatus == "pending"` and `status == "draft"`.
   - Unapproved/unpublished submissions (`pending`, `under_review`, `rejected`, `modification_required`, `changes_requested`, `draft`) are unreadable by public visitors and restricted strictly to the original submitter and `isClubSeniorAdmin(clubId)`.
   - Original submitters can edit and resubmit their own record ONLY while in `modification_required` / `changes_requested` (or unreviewed `pending`), which resets the status back to `pending`. Approved records cannot be modified directly by regular users.
6. **Immutability & Audit Integrity**: `activity_logs` and `score_transactions` are append-only (`update`/`delete` forbidden on `activity_logs`). Bounded `statusHistory` arrays (max 30 entries) track reviewer/submitter status transitions.

## 2. Dirty Dozen Adversarial Payloads
1. **Self-Role Escalation on Registration**: `POST /users/{uid}` with `{ role: "SUPER_ADMIN", assignedClub: "both" }` -> **DENIED**.
2. **Self-Role Escalation on Profile Update**: `PATCH /users/{uid}` changing `role` to `"FACULTY_COORDINATOR"` -> **DENIED**.
3. **Cross-Club Modification**: Cyber Aegis Club President updating a `projects` or `certificates` doc with `clubId: "ai-ds"` -> **DENIED**.
4. **Feedback Snooping**: Public visitor or Student Member listing `feedback` -> **DENIED**.
5. **Unverified Admin Email Spoof**: Request with `email == "shaiknasimoon09@gmail.com"` and `email_verified == false` -> **DENIED**.
6. **Shadow Field Injection**: Creating an `achievements`, `certificates`, `projects`, or `membership_applications` doc with unexpected key `isOfficialOverride: true` -> **DENIED** (`hasOnly` check).
7. **ID Poisoning**: Document ID longer than 128 chars or containing `../` -> **DENIED** (`isValidId`).
8. **Auto-Approved Project Submission**: Student creating `projects` doc with `status: "approved"` or `publicationStatus: "published"` -> **DENIED**.
9. **Auto-Approved Membership Application**: Student creating `membership_applications` doc with `status: "approved"` -> **DENIED**.
10. **Auto-Approved User Certificate & Draft Exposure**: Verified student creating `certificates` doc with `approvalStatus: "approved"` or `publicationStatus: "published"`, OR public visitor reading `draft`/`pending` certificate -> **DENIED**.
11. **Unauthorized Digital ID Revocation**: Student updating `digital_id_verifications` -> **DENIED**.
12. **Reading Another User's Notifications**: User A reading `notifications` where `recipientUid == User B` -> **DENIED**.
13. **Single-Signer Membership Bypass**: Club President approving `status: "approved"` while `facultyApprovalStatus == "pending"` (or vice-versa) -> **DENIED** (`isValidDualApprovalTransition` & `getAfter` gate).
14. **Non-Senior Member Admin Modification**: `AUTHORIZED_CLUB_LEAD` or `STUDENT_MEMBER` approving/rejecting/modifying/deleting another member's `projects`, `achievements`, `certificates`, or `membership_applications` -> **DENIED** (`isClubSeniorAdmin` required).
15. **Editing Already-Approved Submission**: Original submitter attempting to edit their own `membership_applications`, `projects`, `certificates`, or `achievements` after it reached `approved` -> **DENIED**.
