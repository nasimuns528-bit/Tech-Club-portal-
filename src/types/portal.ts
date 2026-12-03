export type ClubId = 'cyber-aegis' | 'ai-ds';
export type ClubScope = ClubId | 'both' | 'none';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'FACULTY_COORDINATOR'
  | 'CLUB_PRESIDENT'
  | 'AUTHORIZED_CLUB_LEAD'
  | 'STUDENT_MEMBER'
  | 'PUBLIC_VISITOR';

export interface UserProfile {
  uid: string;
  email: string;
  contactEmail?: string;
  fullName: string;
  clubPosition?: string;
  studentId?: string;
  department?: string;
  academicYear?: string;
  photoUrl?: string;
  role: UserRole;
  assignedClub: ClubScope;
  emailNotificationsEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FacultyCoordinatorInfo {
  name: string;
  designation: string;
  department: string;
  email: string;
  photoUrl?: string;
  bio: string;
}

export interface LeadershipEntry {
  name: string;
  designation: string;
  academicYear: string;
  department: string;
  photoUrl?: string;
}

export interface ClubInfo {
  id: ClubId;
  name: string;
  category: string;
  subtitle: string;
  tagline: string;
  description: string;
  welcomeMessage: string;
  logoUrl?: string;
  collegeLogoUrl?: string;
  mission: string;
  vision: string;
  objectives: string[];
  facultyCoordinator: FacultyCoordinatorInfo;
  clubLeadership: LeadershipEntry[];
  officeBearers: LeadershipEntry[];
  contactEmail?: string;
  updatedAt?: unknown;
  updatedBy?: string;
}

export type SubmissionApprovalStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'modification_required';

export interface StatusHistoryEntry {
  status: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  note?: string;
  timestamp: string;
}

export interface MembershipApplication {
  id: string;
  clubId: ClubId;
  applicantUid: string;
  fullName: string;
  studentId: string;
  department: string;
  academicYear: string;
  section?: string;
  email: string;
  contactNumber: string;
  areasOfInterest: string;
  technicalSkills: string;
  motivation: string;
  status: SubmissionApprovalStatus;
  presidentApprovalStatus?: SubmissionApprovalStatus;
  presidentReviewedBy?: string;
  presidentReviewerName?: string;
  presidentReviewNotes?: string;
  presidentReviewedAt?: unknown;
  facultyApprovalStatus?: SubmissionApprovalStatus;
  facultyReviewedBy?: string;
  facultyReviewerName?: string;
  facultyReviewNotes?: string;
  facultyReviewedAt?: unknown;
  reviewNotes?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: unknown;
  statusHistory?: StatusHistoryEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClubMembership {
  id: string;
  clubId: ClubId;
  memberUid: string;
  fullName: string;
  studentId: string;
  department: string;
  academicYear: string;
  designation: string;
  photoUrl?: string;
  membershipCode: string;
  verificationToken: string;
  status: 'active' | 'inactive' | 'revoked';
  showInPublicDirectory: boolean;
  approvedBy?: string;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface DigitalIdVerification {
  verificationToken: string;
  clubId: ClubId;
  clubName: string;
  fullName: string;
  studentId: string;
  membershipCode: string;
  designation: string;
  academicYear: string;
  photoUrl?: string;
  status: 'active' | 'inactive' | 'revoked';
  updatedAt?: unknown;
}

export type AchievementLevel =
  | 'College'
  | 'University'
  | 'State'
  | 'National'
  | 'International'
  | 'Other';

export interface Achievement {
  id: string;
  clubId: ClubId;
  title: string;
  description: string;
  category: string;
  level?: AchievementLevel;
  eventName: string;
  achievementDate: string;
  teamMembers?: string[];
  recognitionDetails?: string;
  imageUrl?: string;
  imageUrls?: string[];
  certificateUrl?: string;
  status: 'published' | 'draft';
  approvalStatus?: SubmissionApprovalStatus;
  submittedByUid?: string;
  submittedByName?: string;
  reviewFeedback?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: unknown;
  statusHistory?: StatusHistoryEntry[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Announcement {
  id: string;
  clubId: ClubId;
  title: string;
  description: string;
  category: string;
  publishedAt: string;
  expiresAt?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  authorUid: string;
  authorName: string;
  status: 'published' | 'draft' | 'archived';
  isPinned: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClubEvent {
  id: string;
  clubId: ClubId;
  title: string;
  description: string;
  eventType: string;
  eventDate: string;
  endTime?: string;
  venueOrLink: string;
  isOnline: boolean;
  imageUrl?: string;
  registrationEnabled: boolean;
  maxParticipants?: number;
  status: 'upcoming' | 'completed' | 'cancelled';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EventRegistration {
  id: string;
  eventId: string;
  clubId: ClubId;
  userUid: string;
  studentName: string;
  studentId: string;
  department: string;
  academicYear: string;
  email: string;
  status: 'registered' | 'attended' | 'cancelled';
  registeredAt?: unknown;
}

export interface GalleryImage {
  id: string;
  clubId: ClubId;
  title: string;
  caption?: string;
  description?: string;
  category: string;
  eventName?: string;
  eventDate?: string;
  imageUrl: string;
  uploadDate: string;
  status?: 'published' | 'draft';
  uploadedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClubReport {
  id: string;
  clubId: ClubId;
  title: string;
  description: string;
  category: string;
  fileUrl: string;
  fileName: string;
  fileSize?: number;
  uploadDate: string;
  uploadedBy: string;
  createdAt?: unknown;
}

export type ProjectStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'modification_required'
  | 'changes_requested'
  | 'archived';

export interface ProjectSubmission {
  id: string;
  clubId: ClubId;
  title: string;
  description: string;
  problemStatement?: string;
  proposedSolution?: string;
  category: string;
  technologies: string[];
  teamMembers: string[];
  projectLeader?: string;
  mentorName?: string;
  imageUrl?: string;
  demoVideoUrl?: string;
  githubUrl?: string;
  liveUrl?: string;
  projectUrl?: string;
  reportUrl?: string;
  reportName?: string;
  supportingDocUrl?: string;
  supportingDocName?: string;
  status: ProjectStatus;
  publicationStatus?: 'published' | 'draft';
  reviewFeedback?: string;
  submittedByUid: string;
  submittedByName: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: unknown;
  statusHistory?: StatusHistoryEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FeedbackItem {
  id: string;
  clubId: ClubId;
  submitterUid?: string;
  name?: string;
  email?: string;
  category: string;
  rating: number;
  description: string;
  isAnonymous: boolean;
  status: 'unreviewed' | 'reviewed';
  adminNotes?: string;
  reviewedBy?: string;
  reviewedAt?: unknown;
  createdAt?: unknown;
}

export interface PerformanceRule {
  id: string;
  clubId: ClubId;
  category: string;
  defaultPoints: number;
  description?: string;
  active: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface ScoreTransaction {
  id: string;
  clubId: ClubId;
  memberUid: string;
  memberName: string;
  category: string;
  points: number;
  reason: string;
  activityRefId?: string;
  periodMonth: string;
  periodSemester: string;
  awardedByUid: string;
  awardedByName: string;
  isCorrection: boolean;
  createdAt?: unknown;
}

export interface MonthlyPerformer {
  id: string;
  clubId: ClubId;
  monthKey: string;
  monthLabel: string;
  academicYear: string;
  memberUid: string;
  memberName: string;
  photoUrl?: string;
  totalPoints: number;
  contributionSummary: string;
  achievementsSummary?: string;
  status: 'recommended' | 'approved';
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: unknown;
  createdAt?: unknown;
}

export interface CertificateRecord {
  id: string;
  certificateNumber: string;
  clubId: ClubId;
  clubName: string;
  certificateType: string;
  issuingOrganization?: string;
  externalCertificateId?: string;
  recipientUid?: string;
  recipientName: string;
  recipientStudentId?: string;
  title: string;
  description?: string;
  eventName: string;
  issueDate: string;
  fileUrl?: string;
  fileName?: string;
  signatoryName: string;
  signatoryDesignation: string;
  publicationStatus?: 'published' | 'draft';
  status: 'valid' | 'revoked';
  approvalStatus?: SubmissionApprovalStatus;
  submittedByUid?: string;
  submittedByName?: string;
  reviewFeedback?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: unknown;
  statusHistory?: StatusHistoryEntry[];
  revokedReason?: string;
  issuedByUid: string;
  issuedAt?: unknown;
  updatedAt?: unknown;
  revokedAt?: unknown;
}

export interface TimelineEntry {
  id: string;
  clubId: ClubId;
  title: string;
  description: string;
  category: string;
  entryDate: string;
  year: number;
  imageUrl?: string;
  linkedEntityType: 'event' | 'achievement' | 'announcement' | 'manual';
  linkedEntityId?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  clubId: ClubId | 'both';
  title: string;
  message: string;
  category: string;
  read: boolean;
  linkUrl?: string;
  createdAt?: unknown;
}

export interface ActivityLog {
  id: string;
  clubId: ClubId | 'both';
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt?: unknown;
}

export interface EmailLog {
  id: string;
  clubId: ClubId | 'both';
  category: string;
  recipientEmail: string;
  subject: string;
  status: 'sent' | 'failed' | 'pending_configuration';
  providerId?: string;
  errorMessage?: string;
  dedupKey?: string;
  sentByUid: string;
  createdAt?: unknown;
}
