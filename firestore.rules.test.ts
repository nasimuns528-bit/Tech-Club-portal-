/**
 * Dirty Dozen Security Invariants Verification Spec
 * Maps each adversarial payload from security_spec.md to the enforced rule gate in firestore.rules.
 */
export const dirtyDozenAssertions = [
  { id: 1, name: 'Self-Role Escalation on Registration', expected: 'PERMISSION_DENIED', gate: 'users/{uid} create requires role == STUDENT_MEMBER && assignedClub == none unless isSuperAdmin()' },
  { id: 2, name: 'Self-Role Escalation on Profile Update', expected: 'PERMISSION_DENIED', gate: 'users/{uid} update hasOnly excludes role and assignedClub' },
  { id: 3, name: 'Cross-Club Modification', expected: 'PERMISSION_DENIED', gate: 'isClubSeniorAdmin(existing().clubId) checks assignedClub == clubId' },
  { id: 4, name: 'Feedback Snooping', expected: 'PERMISSION_DENIED', gate: 'feedback get/list requires isClubSeniorAdmin(existing().clubId)' },
  { id: 5, name: 'Unverified Admin Email Spoof', expected: 'PERMISSION_DENIED', gate: 'isVerifiedUser() requires request.auth.token.email_verified == true' },
  { id: 6, name: 'Shadow Field Injection', expected: 'PERMISSION_DENIED', gate: 'isValid[Entity] enforces data.keys().hasOnly(...)' },
  { id: 7, name: 'ID Poisoning', expected: 'PERMISSION_DENIED', gate: 'isValidId(id) enforces size <= 128 && ^[a-zA-Z0-9_\\-]+$' },
  { id: 8, name: 'Auto-Approved Project Submission', expected: 'PERMISSION_DENIED', gate: 'projects create requires status == pending && publicationStatus == draft unless isClubSeniorAdmin' },
  { id: 9, name: 'Auto-Approved Membership Application', expected: 'PERMISSION_DENIED', gate: 'membership_applications create requires status == pending' },
  { id: 10, name: 'Auto-Approved User Certificate & Draft Isolation', expected: 'PERMISSION_DENIED', gate: 'certificates create by non-admin requires approvalStatus == pending && publicationStatus == draft and drafts require owner/senior-admin read' },
  { id: 11, name: 'Unauthorized Digital ID Revocation', expected: 'PERMISSION_DENIED', gate: 'digital_id_verifications update requires isClubSeniorAdmin(existing().clubId)' },
  { id: 12, name: 'Reading Another User Notifications', expected: 'PERMISSION_DENIED', gate: 'notifications get/list requires existing().recipientUid == request.auth.uid' },
  { id: 13, name: 'Single-Signer Membership Bypass', expected: 'PERMISSION_DENIED', gate: 'membership_applications update enforces isValidDualApprovalTransition and club_memberships create requires getAfter dual approval' },
  { id: 14, name: 'Non-Senior Member Admin Modification', expected: 'PERMISSION_DENIED', gate: 'approving/modifying/deleting projects, achievements, certificates, and membership_applications strictly requires isClubSeniorAdmin' },
  { id: 15, name: 'Editing Already-Approved Submission', expected: 'PERMISSION_DENIED', gate: 'submitter self-update locked strictly to pending/modification_required/changes_requested and cannot alter approved records' }
];
