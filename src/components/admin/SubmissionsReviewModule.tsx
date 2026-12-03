import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  FileText,
  FolderGit2,
  MessageSquareWarning,
  Pencil,
  Search,
  Trophy,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_LEVELS,
  CERTIFICATE_TYPES,
  PROJECT_CATEGORIES,
} from '../../lib/clubDefaults';
import { isSafeUrl } from '../../lib/firebase';
import {
  isClubPresidentUser,
  isFacultyCoordinatorUser,
  isSuperAdmin,
} from '../../lib/permissions';
import {
  editMembershipApplicationDetails,
  reviewAchievement,
  reviewCertificate,
  reviewMembershipApplication,
  reviewProject,
  toggleProjectPublication,
  updateAchievement,
  updateCertificate,
  updateProject,
} from '../../services/portalService';
import {
  Achievement,
  AchievementLevel,
  CertificateRecord,
  ClubId,
  ClubInfo,
  MembershipApplication,
  ProjectSubmission,
  StatusHistoryEntry,
  UserProfile,
} from '../../types/portal';
import { SafeImage } from '../common/SafeImage';
import { StatusBadge } from '../common/StatusBadge';

type ReviewSubTab = 'joining' | 'projects' | 'certificates' | 'achievements';

interface SubmissionsReviewModuleProps {
  clubs: Record<ClubId, ClubInfo>;
  allowedClubs: ClubId[];
  scopeFilter: 'all' | ClubId;
  applications: MembershipApplication[];
  projects: ProjectSubmission[];
  certificates: CertificateRecord[];
  achievements: Achievement[];
  actorProfile: UserProfile;
  firebaseEmail?: string | null;
  emailVerified?: boolean;
  onReload: () => Promise<void>;
  onBanner: (msg: { type: 'ok' | 'err'; text: string } | null) => void;
}

const PAGE_SIZE = 10;

function formatDateCell(val: unknown, fallback?: string): string {
  if (val && typeof val === 'object' && 'seconds' in val) {
    const sec = Number((val as { seconds: number }).seconds || 0);
    if (sec > 0) return new Date(sec * 1000).toISOString().slice(0, 10);
  }
  if (typeof val === 'string' && val.trim()) return val.slice(0, 10);
  return fallback || '—';
}

function getTimeSeconds(val: unknown, fallback?: string): number {
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds || 0);
  }
  if (fallback) {
    const ms = Date.parse(fallback);
    return Number.isNaN(ms) ? 0 : Math.floor(ms / 1000);
  }
  return 0;
}

export function SubmissionsReviewModule({
  clubs,
  allowedClubs,
  scopeFilter,
  applications,
  projects,
  certificates,
  achievements,
  actorProfile,
  firebaseEmail,
  emailVerified,
  onReload,
  onBanner,
}: SubmissionsReviewModuleProps) {
  const [subTab, setSubTab] = useState<ReviewSubTab>('joining');
  const [search, setSearch] = useState('');
  const [clubFilter, setClubFilter] = useState<'all' | ClubId>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  // View Details Modal
  const [detailTarget, setDetailTarget] = useState<
    | { kind: 'joining'; item: MembershipApplication }
    | { kind: 'projects'; item: ProjectSubmission }
    | { kind: 'certificates'; item: CertificateRecord }
    | { kind: 'achievements'; item: Achievement }
    | null
  >(null);

  // Approve Confirmation Modal
  const [approveTarget, setApproveTarget] = useState<
    | { kind: 'joining'; item: MembershipApplication }
    | { kind: 'projects'; item: ProjectSubmission }
    | { kind: 'certificates'; item: CertificateRecord }
    | { kind: 'achievements'; item: Achievement }
    | null
  >(null);
  const [approveNote, setApproveNote] = useState('');
  const [approveDesignation, setApproveDesignation] = useState('Member');
  const [approvePublishNow, setApprovePublishNow] = useState(true);
  const [approveStage, setApproveStage] = useState<'president' | 'faculty'>('president');

  // Reject / Modification Modal
  const [feedbackModal, setFeedbackModal] = useState<{
    mode: 'rejected' | 'modification_required';
    kind: ReviewSubTab;
    item: MembershipApplication | ProjectSubmission | CertificateRecord | Achievement;
    title: string;
    clubId: ClubId;
  } | null>(null);
  const [feedbackReason, setFeedbackReason] = useState('');

  // Edit Details Modals
  const [editJoining, setEditJoining] = useState<MembershipApplication | null>(null);
  const [ejFullName, setEjFullName] = useState('');
  const [ejStudentId, setEjStudentId] = useState('');
  const [ejDept, setEjDept] = useState('');
  const [ejYear, setEjYear] = useState('');
  const [ejSection, setEjSection] = useState('');
  const [ejPhone, setEjPhone] = useState('');
  const [ejInterests, setEjInterests] = useState('');
  const [ejSkills, setEjSkills] = useState('');
  const [ejMotivation, setEjMotivation] = useState('');

  const [editProj, setEditProj] = useState<ProjectSubmission | null>(null);
  const [epTitle, setEpTitle] = useState('');
  const [epCategory, setEpCategory] = useState(PROJECT_CATEGORIES[0]);
  const [epDesc, setEpDesc] = useState('');
  const [epProblem, setEpProblem] = useState('');
  const [epSolution, setEpSolution] = useState('');
  const [epTech, setEpTech] = useState('');
  const [epTeam, setEpTeam] = useState('');
  const [epProjectUrl, setEpProjectUrl] = useState('');
  const [epGithubUrl, setEpGithubUrl] = useState('');

  const [editCert, setEditCert] = useState<CertificateRecord | null>(null);
  const [ecTitle, setEcTitle] = useState('');
  const [ecOrg, setEcOrg] = useState('');
  const [ecExtId, setEcExtId] = useState('');
  const [ecRecipient, setEcRecipient] = useState('');
  const [ecStudentId, setEcStudentId] = useState('');
  const [ecCategory, setEcCategory] = useState(CERTIFICATE_TYPES[0]);
  const [ecEventName, setEcEventName] = useState('');
  const [ecDate, setEcDate] = useState('');
  const [ecDesc, setEcDesc] = useState('');

  const [editAch, setEditAch] = useState<Achievement | null>(null);
  const [eaTitle, setEaTitle] = useState('');
  const [eaCategory, setEaCategory] = useState(ACHIEVEMENT_CATEGORIES[0]);
  const [eaLevel, setEaLevel] = useState<AchievementLevel>('College');
  const [eaEventName, setEaEventName] = useState('');
  const [eaDate, setEaDate] = useState('');
  const [eaTeam, setEaTeam] = useState('');
  const [eaRecognition, setEaRecognition] = useState('');
  const [eaDesc, setEaDesc] = useState('');

  const superAdmin = isSuperAdmin(actorProfile, firebaseEmail, emailVerified);

  const pendingCounts = useMemo(() => {
    const isActionable = (s?: string) =>
      s === 'pending' || s === 'under_review' || s === 'modification_required' || s === 'changes_requested';
    return {
      joining: applications.filter((a) => isActionable(a.status)).length,
      projects: projects.filter((p) => isActionable(p.status)).length,
      certificates: certificates.filter((c) =>
        isActionable(c.approvalStatus || (c.publicationStatus === 'draft' ? 'pending' : 'approved'))
      ).length,
      achievements: achievements.filter((a) =>
        isActionable(a.approvalStatus || (a.status === 'draft' ? 'pending' : 'approved'))
      ).length,
    };
  }, [applications, projects, certificates, achievements]);

  const normalizeStatusMatch = (rawStatus: string, filter: string): boolean => {
    if (filter === 'all') return true;
    if (filter === 'modification_required') {
      return rawStatus === 'modification_required' || rawStatus === 'changes_requested';
    }
    return rawStatus === filter;
  };

  const filteredJoining = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = applications.filter((a) => {
      if (clubFilter !== 'all' && a.clubId !== clubFilter) return false;
      if (!normalizeStatusMatch(a.status, statusFilter)) return false;
      if (
        q &&
        !`${a.id} ${a.fullName} ${a.studentId} ${a.department} ${a.section || ''} ${a.email} ${a.areasOfInterest}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.fullName.localeCompare(b.fullName);
      if (sortBy === 'oldest') return getTimeSeconds(a.createdAt) - getTimeSeconds(b.createdAt);
      return getTimeSeconds(b.createdAt) - getTimeSeconds(a.createdAt);
    });
  }, [applications, search, clubFilter, statusFilter, sortBy]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (clubFilter !== 'all' && p.clubId !== clubFilter) return false;
      if (!normalizeStatusMatch(p.status, statusFilter)) return false;
      if (
        q &&
        !`${p.id} ${p.title} ${p.submittedByName} ${p.category} ${p.technologies.join(' ')}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'oldest') return getTimeSeconds(a.createdAt) - getTimeSeconds(b.createdAt);
      return getTimeSeconds(b.createdAt) - getTimeSeconds(a.createdAt);
    });
  }, [projects, search, clubFilter, statusFilter, sortBy]);

  const filteredCertificates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = certificates.filter((c) => {
      if (clubFilter !== 'all' && c.clubId !== clubFilter) return false;
      const appStatus =
        c.approvalStatus || (c.publicationStatus === 'draft' ? 'pending' : 'approved');
      if (!normalizeStatusMatch(appStatus, statusFilter)) return false;
      if (
        q &&
        !`${c.certificateNumber} ${c.title} ${c.recipientName} ${c.recipientStudentId || ''} ${c.issuingOrganization || ''} ${c.eventName}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'oldest') {
        return getTimeSeconds(a.issuedAt, a.issueDate) - getTimeSeconds(b.issuedAt, b.issueDate);
      }
      return getTimeSeconds(b.issuedAt, b.issueDate) - getTimeSeconds(a.issuedAt, a.issueDate);
    });
  }, [certificates, search, clubFilter, statusFilter, sortBy]);

  const filteredAchievements = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = achievements.filter((a) => {
      if (clubFilter !== 'all' && a.clubId !== clubFilter) return false;
      const appStatus =
        a.approvalStatus || (a.status === 'draft' ? 'pending' : 'approved');
      if (!normalizeStatusMatch(appStatus, statusFilter)) return false;
      if (
        q &&
        !`${a.id} ${a.title} ${a.eventName} ${a.submittedByName || ''} ${a.category}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'oldest') {
        return (
          getTimeSeconds(a.createdAt, a.achievementDate) -
          getTimeSeconds(b.createdAt, b.achievementDate)
        );
      }
      return (
        getTimeSeconds(b.createdAt, b.achievementDate) -
        getTimeSeconds(a.createdAt, a.achievementDate)
      );
    });
  }, [achievements, search, clubFilter, statusFilter, sortBy]);

  const activeTotal =
    subTab === 'joining'
      ? filteredJoining.length
      : subTab === 'projects'
      ? filteredProjects.length
      : subTab === 'certificates'
      ? filteredCertificates.length
      : filteredAchievements.length;

  const totalPages = Math.max(1, Math.ceil(activeTotal / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;

  const resolveJoiningStage = (app: MembershipApplication): 'president' | 'faculty' => {
    if (superAdmin) {
      if (app.presidentApprovalStatus === 'approved' && app.facultyApprovalStatus !== 'approved') {
        return 'faculty';
      }
      return 'president';
    }
    if (isFacultyCoordinatorUser(actorProfile, app.clubId, firebaseEmail, emailVerified)) {
      return 'faculty';
    }
    return 'president';
  };

  const openApprove = (
    target:
      | { kind: 'joining'; item: MembershipApplication }
      | { kind: 'projects'; item: ProjectSubmission }
      | { kind: 'certificates'; item: CertificateRecord }
      | { kind: 'achievements'; item: Achievement }
  ) => {
    setApproveNote('');
    setApproveDesignation('Member');
    setApprovePublishNow(true);
    if (target.kind === 'joining') {
      setApproveStage(resolveJoiningStage(target.item));
    }
    setApproveTarget(target);
  };

  const handleConfirmApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setBusy(true);
    onBanner(null);
    try {
      if (approveTarget.kind === 'joining') {
        const res = await reviewMembershipApplication({
          application: approveTarget.item,
          stage: approveStage,
          decision: 'approved',
          reviewNotes: approveNote.trim(),
          designation: approveDesignation.trim() || 'Member',
          actor: actorProfile,
          clubName: clubs[approveTarget.item.clubId].name,
        });
        onBanner({
          type: 'ok',
          text:
            res.overallStatus === 'approved'
              ? `Approved ${approveTarget.item.fullName}. Membership and Digital Club ID are now active.`
              : `Recorded ${approveStage === 'president' ? 'Club President' : 'Faculty Coordinator'} approval for ${approveTarget.item.fullName}.`,
        });
      } else if (approveTarget.kind === 'projects') {
        await reviewProject(
          approveTarget.item,
          'approved',
          actorProfile,
          approveNote.trim() || undefined
        );
        onBanner({
          type: 'ok',
          text: `Approved & published project "${approveTarget.item.title}".`,
        });
      } else if (approveTarget.kind === 'certificates') {
        await reviewCertificate(
          approveTarget.item,
          'approved',
          actorProfile,
          approveNote.trim() || undefined,
          approvePublishNow
        );
        onBanner({
          type: 'ok',
          text: `Approved certificate "${approveTarget.item.title}" (${approvePublishNow ? 'Published' : 'Draft'}).`,
        });
      } else {
        await reviewAchievement(
          approveTarget.item,
          'approved',
          actorProfile,
          approveNote.trim() || undefined,
          approvePublishNow
        );
        onBanner({
          type: 'ok',
          text: `Approved achievement "${approveTarget.item.title}" (${approvePublishNow ? 'Published' : 'Draft'}).`,
        });
      }
      setApproveTarget(null);
      await onReload();
    } catch (err) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to approve submission.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleMarkUnderReview = async (
    kind: ReviewSubTab,
    item: MembershipApplication | ProjectSubmission | CertificateRecord | Achievement
  ) => {
    setBusy(true);
    onBanner(null);
    try {
      if (kind === 'joining') {
        const app = item as MembershipApplication;
        await reviewMembershipApplication({
          application: app,
          stage: resolveJoiningStage(app),
          decision: 'under_review',
          reviewNotes: 'Marked under administrative review',
          actor: actorProfile,
          clubName: clubs[app.clubId].name,
        });
      } else if (kind === 'projects') {
        await reviewProject(
          item as ProjectSubmission,
          'under_review',
          actorProfile,
          'Moved to Under Review'
        );
      } else if (kind === 'certificates') {
        await reviewCertificate(
          item as CertificateRecord,
          'under_review',
          actorProfile,
          'Moved to Under Review',
          false
        );
      } else {
        await reviewAchievement(
          item as Achievement,
          'under_review',
          actorProfile,
          'Moved to Under Review',
          false
        );
      }
      onBanner({ type: 'ok', text: 'Submission marked as Under Review.' });
      await onReload();
    } catch (err) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update status.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmFeedbackAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackModal || !feedbackReason.trim()) return;
    setBusy(true);
    onBanner(null);
    try {
      const { mode, kind, item, title } = feedbackModal;
      if (kind === 'joining') {
        const app = item as MembershipApplication;
        await reviewMembershipApplication({
          application: app,
          stage: resolveJoiningStage(app),
          decision: mode,
          reviewNotes: feedbackReason.trim(),
          actor: actorProfile,
          clubName: clubs[app.clubId].name,
        });
      } else if (kind === 'projects') {
        await reviewProject(
          item as ProjectSubmission,
          mode,
          actorProfile,
          feedbackReason.trim()
        );
      } else if (kind === 'certificates') {
        await reviewCertificate(
          item as CertificateRecord,
          mode,
          actorProfile,
          feedbackReason.trim(),
          false
        );
      } else {
        await reviewAchievement(
          item as Achievement,
          mode,
          actorProfile,
          feedbackReason.trim(),
          false
        );
      }
      onBanner({
        type: 'ok',
        text:
          mode === 'rejected'
            ? `Rejected "${title}" with audit feedback.`
            : `Requested modification for "${title}".`,
      });
      setFeedbackModal(null);
      setFeedbackReason('');
      await onReload();
    } catch (err) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to record review decision.',
      });
    } finally {
      setBusy(false);
    }
  };

  const renderStatusHistory = (history?: StatusHistoryEntry[]) => {
    if (!history || history.length === 0) {
      return <p className="text-xs text-slate-500">No status history entries recorded yet.</p>;
    }
    return (
      <div className="space-y-1.5 text-xs">
        {history.map((h, i) => (
          <div
            key={`${h.timestamp}-${i}`}
            className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2"
          >
            <div>
              <span className="font-semibold text-slate-800 capitalize">
                {h.status.replace(/_/g, ' ')}
              </span>
              <span className="text-slate-500"> · {h.actorName}</span>
              {h.note && <p className="text-slate-600 mt-0.5">{h.note}</p>}
            </div>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {h.timestamp.slice(0, 16).replace('T', ' ')}
            </span>
          </div>
        ))}
      </div>
    );
  };

  const canPresFor = (cid: ClubId) =>
    isClubPresidentUser(actorProfile, cid, firebaseEmail, emailVerified);
  const canFacFor = (cid: ClubId) =>
    isFacultyCoordinatorUser(actorProfile, cid, firebaseEmail, emailVerified);

  return (
    <div className="space-y-5">
      {/* Header & 4 Submission Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Centralized Submissions Review &amp; Approval Queue
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Accessible exclusively to Super Admins, Faculty Coordinators, and Club Presidents.
              Every decision updates submission status history and notifies the submitter.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['joining', 'Joining Applications', UserCheck, applications.length, pendingCounts.joining],
              ['projects', 'Project Submissions', FolderGit2, projects.length, pendingCounts.projects],
              ['certificates', 'Certificate Submissions', Award, certificates.length, pendingCounts.certificates],
              ['achievements', 'Achievement Submissions', Trophy, achievements.length, pendingCounts.achievements],
            ] as const
          ).map(([id, label, Icon, total, pending]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSubTab(id);
                setPage(1);
                setStatusFilter('all');
                setSearch('');
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border ${
                subTab === id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
              <span className="font-mono tabular-nums text-[11px] opacity-80">({total})</span>
              {pending > 0 && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded ${
                    subTab === id ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {pending} action
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap gap-2.5 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={`Search ${subTab} by ID, student, title, or club...`}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>

        {allowedClubs.length > 1 && scopeFilter === 'all' && (
          <select
            value={clubFilter}
            onChange={(e) => {
              setClubFilter(e.target.value as 'all' | ClubId);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="all">All Clubs</option>
            {allowedClubs.map((cid) => (
              <option key={cid} value={cid}>
                {clubs[cid].name}
              </option>
            ))}
          </select>
        )}

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="under_review">Under Review</option>
          <option value="modification_required">Modification Required</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'title')}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="title">Name / Title A–Z</option>
        </select>
      </div>

      {/* JOINING APPLICATIONS TABLE */}
      {subTab === 'joining' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Submission ID</th>
                <th className="px-4 py-3 font-semibold">Student</th>
                <th className="px-4 py-3 font-semibold">Submission Date</th>
                <th className="px-4 py-3 font-semibold">Club</th>
                <th className="px-4 py-3 font-semibold">Details &amp; Stages</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredJoining.slice(startIdx, startIdx + PAGE_SIZE).map((app) => {
                const pres = app.presidentApprovalStatus || 'pending';
                const fac = app.facultyApprovalStatus || 'pending';
                const canReviewStage =
                  app.status !== 'approved' &&
                  ((canPresFor(app.clubId) && pres !== 'approved') ||
                    (canFacFor(app.clubId) && fac !== 'approved'));
                return (
                  <tr key={app.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {app.id}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{app.fullName}</p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {app.studentId} · {app.academicYear}
                        {app.section ? ` · Sec ${app.section}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {formatDateCell(app.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                      {clubs[app.clubId].name}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-700 truncate max-w-[220px]">{app.areasOfInterest}</p>
                      <p className="text-[11px] text-slate-500">
                        Pres: <span className="capitalize font-medium">{pres.replace(/_/g, ' ')}</span> · Fac:{' '}
                        <span className="capitalize font-medium">{fac.replace(/_/g, ' ')}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailTarget({ kind: 'joining', item: app })}
                          className="text-slate-600 hover:text-slate-900 font-medium"
                        >
                          View
                        </button>
                        {canReviewStage && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openApprove({ kind: 'joining', item: app })}
                            className="text-emerald-700 hover:underline font-semibold"
                          >
                            Approve
                          </button>
                        )}
                        {app.status !== 'approved' && app.status !== 'under_review' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleMarkUnderReview('joining', app)}
                            className="text-sky-700 hover:underline font-medium"
                          >
                            Under Review
                          </button>
                        )}
                        {app.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setFeedbackReason(app.reviewNotes || '');
                              setFeedbackModal({
                                mode: 'modification_required',
                                kind: 'joining',
                                item: app,
                                title: app.fullName,
                                clubId: app.clubId,
                              });
                            }}
                            className="text-amber-700 hover:underline font-medium"
                          >
                            Modify
                          </button>
                        )}
                        {app.status !== 'approved' && app.status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setFeedbackReason('');
                              setFeedbackModal({
                                mode: 'rejected',
                                kind: 'joining',
                                item: app,
                                title: app.fullName,
                                clubId: app.clubId,
                              });
                            }}
                            className="text-red-700 hover:underline font-medium"
                          >
                            Reject
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditJoining(app);
                            setEjFullName(app.fullName);
                            setEjStudentId(app.studentId);
                            setEjDept(app.department);
                            setEjYear(app.academicYear);
                            setEjSection(app.section || '');
                            setEjPhone(app.contactNumber);
                            setEjInterests(app.areasOfInterest);
                            setEjSkills(app.technicalSkills);
                            setEjMotivation(app.motivation);
                          }}
                          className="text-blue-700 hover:underline font-medium"
                        >
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredJoining.length === 0 && (
            <p className="p-10 text-center text-xs text-slate-500">
              No joining applications match the current filters.
            </p>
          )}
        </div>
      )}

      {/* PROJECTS TABLE */}
      {subTab === 'projects' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Submission ID</th>
                <th className="px-4 py-3 font-semibold">Student / Submitter</th>
                <th className="px-4 py-3 font-semibold">Submission Date</th>
                <th className="px-4 py-3 font-semibold">Club</th>
                <th className="px-4 py-3 font-semibold">Title &amp; Summary</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProjects.slice(startIdx, startIdx + PAGE_SIZE).map((proj) => {
                const isPublished = proj.status === 'approved' && proj.publicationStatus !== 'draft';
                return (
                  <tr key={proj.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {proj.id.slice(0, 12)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{proj.submittedByName}</p>
                      <p className="text-[11px] text-slate-500">{proj.projectLeader || 'Member'}</p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {formatDateCell(proj.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                      {clubs[proj.clubId].name}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 truncate max-w-[220px]">
                        {proj.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {proj.category} · {proj.technologies.slice(0, 3).join(', ')}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={proj.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailTarget({ kind: 'projects', item: proj })}
                          className="text-slate-600 hover:text-slate-900 font-medium"
                        >
                          View
                        </button>
                        {proj.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openApprove({ kind: 'projects', item: proj })}
                            className="text-emerald-700 hover:underline font-semibold"
                          >
                            Approve
                          </button>
                        )}
                        {proj.status !== 'under_review' && proj.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleMarkUnderReview('projects', proj)}
                            className="text-sky-700 hover:underline font-medium"
                          >
                            Under Review
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setFeedbackReason(proj.reviewFeedback || '');
                            setFeedbackModal({
                              mode: 'modification_required',
                              kind: 'projects',
                              item: proj,
                              title: proj.title,
                              clubId: proj.clubId,
                            });
                          }}
                          className="text-amber-700 hover:underline font-medium"
                        >
                          Modify
                        </button>
                        {proj.status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setFeedbackReason('');
                              setFeedbackModal({
                                mode: 'rejected',
                                kind: 'projects',
                                item: proj,
                                title: proj.title,
                                clubId: proj.clubId,
                              });
                            }}
                            className="text-red-700 hover:underline font-medium"
                          >
                            Reject
                          </button>
                        )}
                        {proj.status === 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              await toggleProjectPublication(proj, !isPublished, actorProfile);
                              await onReload();
                              setBusy(false);
                            }}
                            className="text-slate-700 hover:underline font-medium"
                          >
                            {isPublished ? 'Unpublish' : 'Publish'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditProj(proj);
                            setEpTitle(proj.title);
                            setEpCategory(proj.category);
                            setEpDesc(proj.description);
                            setEpProblem(proj.problemStatement || '');
                            setEpSolution(proj.proposedSolution || '');
                            setEpTech(proj.technologies.join(', '));
                            setEpTeam(proj.teamMembers.join(', '));
                            setEpProjectUrl(proj.projectUrl || '');
                            setEpGithubUrl(proj.githubUrl || '');
                          }}
                          className="text-blue-700 hover:underline font-medium"
                        >
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredProjects.length === 0 && (
            <p className="p-10 text-center text-xs text-slate-500">
              No project submissions match the current filters.
            </p>
          )}
        </div>
      )}

      {/* CERTIFICATES TABLE */}
      {subTab === 'certificates' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Submission / Cert ID</th>
                <th className="px-4 py-3 font-semibold">Recipient / Member</th>
                <th className="px-4 py-3 font-semibold">Submission Date</th>
                <th className="px-4 py-3 font-semibold">Club</th>
                <th className="px-4 py-3 font-semibold">Certificate &amp; Issuer</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCertificates.slice(startIdx, startIdx + PAGE_SIZE).map((cert) => {
                const appStatus =
                  cert.approvalStatus ||
                  (cert.publicationStatus === 'draft' ? 'pending' : 'approved');
                const isPublished = (cert.publicationStatus ?? 'published') === 'published';
                return (
                  <tr key={cert.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {cert.certificateNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{cert.recipientName}</p>
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {cert.recipientStudentId || cert.submittedByName || '—'}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {formatDateCell(cert.issuedAt, cert.issueDate)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                      {clubs[cert.clubId].name}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 truncate max-w-[220px]">
                        {cert.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {cert.issuingOrganization || cert.signatoryName} · {cert.certificateType}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex flex-col gap-1 items-start">
                        <StatusBadge status={appStatus} />
                        <span className="text-[10px] text-slate-500 font-mono">
                          {isPublished ? 'Published' : 'Draft'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailTarget({ kind: 'certificates', item: cert })}
                          className="text-slate-600 hover:text-slate-900 font-medium"
                        >
                          View
                        </button>
                        {appStatus !== 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openApprove({ kind: 'certificates', item: cert })}
                            className="text-emerald-700 hover:underline font-semibold"
                          >
                            Approve
                          </button>
                        )}
                        {appStatus !== 'under_review' && appStatus !== 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleMarkUnderReview('certificates', cert)}
                            className="text-sky-700 hover:underline font-medium"
                          >
                            Under Review
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setFeedbackReason(cert.reviewFeedback || '');
                            setFeedbackModal({
                              mode: 'modification_required',
                              kind: 'certificates',
                              item: cert,
                              title: cert.title,
                              clubId: cert.clubId,
                            });
                          }}
                          className="text-amber-700 hover:underline font-medium"
                        >
                          Modify
                        </button>
                        {appStatus !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setFeedbackReason('');
                              setFeedbackModal({
                                mode: 'rejected',
                                kind: 'certificates',
                                item: cert,
                                title: cert.title,
                                clubId: cert.clubId,
                              });
                            }}
                            className="text-red-700 hover:underline font-medium"
                          >
                            Reject
                          </button>
                        )}
                        {appStatus === 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              await updateCertificate(
                                cert,
                                {
                                  publicationStatus: isPublished ? 'draft' : 'published',
                                  approvalStatus: 'approved',
                                },
                                actorProfile
                              );
                              await onReload();
                              setBusy(false);
                            }}
                            className="text-slate-700 hover:underline font-medium"
                          >
                            {isPublished ? 'Unpublish' : 'Publish'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditCert(cert);
                            setEcTitle(cert.title);
                            setEcOrg(cert.issuingOrganization || cert.signatoryName);
                            setEcExtId(cert.externalCertificateId || '');
                            setEcRecipient(cert.recipientName);
                            setEcStudentId(cert.recipientStudentId || '');
                            setEcCategory(cert.certificateType);
                            setEcEventName(cert.eventName);
                            setEcDate(cert.issueDate);
                            setEcDesc(cert.description || '');
                          }}
                          className="text-blue-700 hover:underline font-medium"
                        >
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredCertificates.length === 0 && (
            <p className="p-10 text-center text-xs text-slate-500">
              No certificate submissions match the current filters.
            </p>
          )}
        </div>
      )}

      {/* ACHIEVEMENTS TABLE */}
      {subTab === 'achievements' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Submission ID</th>
                <th className="px-4 py-3 font-semibold">Student / Member</th>
                <th className="px-4 py-3 font-semibold">Submission Date</th>
                <th className="px-4 py-3 font-semibold">Club</th>
                <th className="px-4 py-3 font-semibold">Title &amp; Event</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAchievements.slice(startIdx, startIdx + PAGE_SIZE).map((ach) => {
                const appStatus =
                  ach.approvalStatus || (ach.status === 'draft' ? 'pending' : 'approved');
                const isPublished = ach.status === 'published';
                return (
                  <tr key={ach.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {ach.id.slice(0, 12)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {ach.submittedByName || (ach.teamMembers?.[0] ?? 'Member')}
                      </p>
                      <p className="text-[11px] text-slate-500">{ach.level || 'College'} Level</p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {ach.achievementDate || formatDateCell(ach.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                      {clubs[ach.clubId].name}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 truncate max-w-[220px]">
                        {ach.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {ach.category} · {ach.eventName}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex flex-col gap-1 items-start">
                        <StatusBadge status={appStatus} />
                        <span className="text-[10px] text-slate-500 font-mono">
                          {isPublished ? 'Published' : 'Draft'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailTarget({ kind: 'achievements', item: ach })}
                          className="text-slate-600 hover:text-slate-900 font-medium"
                        >
                          View
                        </button>
                        {appStatus !== 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openApprove({ kind: 'achievements', item: ach })}
                            className="text-emerald-700 hover:underline font-semibold"
                          >
                            Approve
                          </button>
                        )}
                        {appStatus !== 'under_review' && appStatus !== 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleMarkUnderReview('achievements', ach)}
                            className="text-sky-700 hover:underline font-medium"
                          >
                            Under Review
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setFeedbackReason(ach.reviewFeedback || '');
                            setFeedbackModal({
                              mode: 'modification_required',
                              kind: 'achievements',
                              item: ach,
                              title: ach.title,
                              clubId: ach.clubId,
                            });
                          }}
                          className="text-amber-700 hover:underline font-medium"
                        >
                          Modify
                        </button>
                        {appStatus !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setFeedbackReason('');
                              setFeedbackModal({
                                mode: 'rejected',
                                kind: 'achievements',
                                item: ach,
                                title: ach.title,
                                clubId: ach.clubId,
                              });
                            }}
                            className="text-red-700 hover:underline font-medium"
                          >
                            Reject
                          </button>
                        )}
                        {appStatus === 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              await updateAchievement(
                                ach.id,
                                {
                                  clubId: ach.clubId,
                                  status: isPublished ? 'draft' : 'published',
                                  approvalStatus: 'approved',
                                },
                                actorProfile
                              );
                              await onReload();
                              setBusy(false);
                            }}
                            className="text-slate-700 hover:underline font-medium"
                          >
                            {isPublished ? 'Unpublish' : 'Publish'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditAch(ach);
                            setEaTitle(ach.title);
                            setEaCategory(ach.category);
                            setEaLevel(ach.level || 'College');
                            setEaEventName(ach.eventName);
                            setEaDate(ach.achievementDate);
                            setEaTeam((ach.teamMembers || []).join(', '));
                            setEaRecognition(ach.recognitionDetails || '');
                            setEaDesc(ach.description);
                          }}
                          className="text-blue-700 hover:underline font-medium"
                        >
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredAchievements.length === 0 && (
            <p className="p-10 text-center text-xs text-slate-500">
              No achievement submissions match the current filters.
            </p>
          )}
        </div>
      )}

      {/* Pagination */}
      {activeTotal > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 bg-white border border-slate-200 rounded-xl px-4 py-3">
          <span className="font-mono tabular-nums">
            Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, activeTotal)} of {activeTotal}{' '}
            submissions
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <span className="font-mono tabular-nums">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* VIEW DETAILS MODAL */}
      {detailTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-slate-500">{detailTarget.item.id}</p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  {detailTarget.kind === 'joining'
                    ? detailTarget.item.fullName
                    : detailTarget.item.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailTarget.kind === 'joining' && (
              <div className="space-y-3 text-xs text-slate-700">
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200/80">
                  <div>
                    <span className="text-slate-500 block">Registration No.</span>
                    <span className="font-mono font-semibold">{detailTarget.item.studentId}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Department / Year / Section</span>
                    <span className="font-medium">
                      {detailTarget.item.department} · {detailTarget.item.academicYear}
                      {detailTarget.item.section ? ` · Sec ${detailTarget.item.section}` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Email</span>
                    <span className="font-medium">{detailTarget.item.email}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Phone Number</span>
                    <span className="font-mono">{detailTarget.item.contactNumber}</span>
                  </div>
                </div>
                <div>
                  <span className="font-semibold text-slate-900 block">Areas of Interest</span>
                  <p className="mt-0.5">{detailTarget.item.areasOfInterest}</p>
                </div>
                <div>
                  <span className="font-semibold text-slate-900 block">Technical Skills</span>
                  <p className="mt-0.5">{detailTarget.item.technicalSkills}</p>
                </div>
                <div>
                  <span className="font-semibold text-slate-900 block">Motivation</span>
                  <p className="mt-0.5">{detailTarget.item.motivation}</p>
                </div>
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <p className="font-semibold text-slate-900">Status History</p>
                  {renderStatusHistory(detailTarget.item.statusHistory)}
                </div>
              </div>
            )}

            {detailTarget.kind === 'projects' && (
              <div className="space-y-3 text-xs text-slate-700">
                {detailTarget.item.imageUrl && isSafeUrl(detailTarget.item.imageUrl) && (
                  <SafeImage
                    src={detailTarget.item.imageUrl}
                    alt={detailTarget.item.title}
                    className="w-full max-h-56 object-cover rounded-lg border border-slate-200"
                    fallbackTitle={detailTarget.item.title}
                  />
                )}
                <p className="leading-relaxed">{detailTarget.item.description}</p>
                {detailTarget.item.problemStatement && (
                  <div>
                    <span className="font-semibold text-slate-900 block">Problem Statement</span>
                    <p>{detailTarget.item.problemStatement}</p>
                  </div>
                )}
                {detailTarget.item.proposedSolution && (
                  <div>
                    <span className="font-semibold text-slate-900 block">Proposed Solution</span>
                    <p>{detailTarget.item.proposedSolution}</p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {detailTarget.item.projectUrl && isSafeUrl(detailTarget.item.projectUrl) && (
                    <a
                      href={detailTarget.item.projectUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded-lg font-medium"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Project Link
                    </a>
                  )}
                  {detailTarget.item.githubUrl && isSafeUrl(detailTarget.item.githubUrl) && (
                    <a
                      href={detailTarget.item.githubUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded-lg font-medium"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> GitHub
                    </a>
                  )}
                  {detailTarget.item.reportUrl && isSafeUrl(detailTarget.item.reportUrl) && (
                    <a
                      href={detailTarget.item.reportUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded-lg font-medium"
                    >
                      <FileText className="w-3.5 h-3.5" /> Report PDF
                    </a>
                  )}
                  {detailTarget.item.supportingDocUrl &&
                    isSafeUrl(detailTarget.item.supportingDocUrl) && (
                      <a
                        href={detailTarget.item.supportingDocUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded-lg font-medium"
                      >
                        <FileText className="w-3.5 h-3.5" /> Supporting Document
                      </a>
                    )}
                </div>
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <p className="font-semibold text-slate-900">Status History</p>
                  {renderStatusHistory(detailTarget.item.statusHistory)}
                </div>
              </div>
            )}

            {detailTarget.kind === 'certificates' && (
              <div className="space-y-3 text-xs text-slate-700">
                {detailTarget.item.fileUrl && isSafeUrl(detailTarget.item.fileUrl) && (
                  detailTarget.item.fileUrl.toLowerCase().endsWith('.pdf') ? (
                    <iframe
                      src={detailTarget.item.fileUrl}
                      title={detailTarget.item.title}
                      className="w-full h-72 rounded-lg border border-slate-200"
                    />
                  ) : (
                    <SafeImage
                      src={detailTarget.item.fileUrl}
                      alt={detailTarget.item.title}
                      className="w-full max-h-72 object-contain rounded-lg border border-slate-200 bg-slate-50"
                      fallbackTitle={detailTarget.item.title}
                    />
                  )
                )}
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200/80">
                  <div>
                    <span className="text-slate-500 block">Issuing Organization</span>
                    <span className="font-semibold">
                      {detailTarget.item.issuingOrganization || detailTarget.item.signatoryName}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">External Credential ID</span>
                    <span className="font-mono">
                      {detailTarget.item.externalCertificateId || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Recipient</span>
                    <span className="font-semibold">
                      {detailTarget.item.recipientName}{' '}
                      {detailTarget.item.recipientStudentId
                        ? `(${detailTarget.item.recipientStudentId})`
                        : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Event &amp; Issue Date</span>
                    <span>
                      {detailTarget.item.eventName} · {detailTarget.item.issueDate}
                    </span>
                  </div>
                </div>
                {detailTarget.item.description && <p>{detailTarget.item.description}</p>}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <p className="font-semibold text-slate-900">Status History</p>
                  {renderStatusHistory(detailTarget.item.statusHistory)}
                </div>
              </div>
            )}

            {detailTarget.kind === 'achievements' && (
              <div className="space-y-3 text-xs text-slate-700">
                {(detailTarget.item.imageUrls?.[0] || detailTarget.item.imageUrl) && (
                  <SafeImage
                    src={detailTarget.item.imageUrls?.[0] || detailTarget.item.imageUrl!}
                    alt={detailTarget.item.title}
                    className="w-full max-h-56 object-cover rounded-lg border border-slate-200"
                    fallbackTitle={detailTarget.item.title}
                  />
                )}
                <p className="leading-relaxed">{detailTarget.item.description}</p>
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200/80">
                  <div>
                    <span className="text-slate-500 block">Event &amp; Date</span>
                    <span className="font-medium">
                      {detailTarget.item.eventName} · {detailTarget.item.achievementDate}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Category &amp; Level</span>
                    <span className="font-medium">
                      {detailTarget.item.category} · {detailTarget.item.level || 'College'}
                    </span>
                  </div>
                </div>
                {detailTarget.item.certificateUrl &&
                  isSafeUrl(detailTarget.item.certificateUrl) && (
                    <a
                      href={detailTarget.item.certificateUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded-lg font-medium"
                    >
                      <FileText className="w-3.5 h-3.5" /> Supporting Certificate
                    </a>
                  )}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <p className="font-semibold text-slate-900">Status History</p>
                  {renderStatusHistory(detailTarget.item.statusHistory)}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* APPROVE CONFIRMATION MODAL */}
      {approveTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmApprove}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              Confirm Submission Approval
            </h3>
            <p className="text-xs text-slate-600">
              Approve{' '}
              <span className="font-semibold text-slate-900">
                {approveTarget.kind === 'joining'
                  ? approveTarget.item.fullName
                  : approveTarget.item.title}
              </span>
              ?
            </p>

            {approveTarget.kind === 'joining' && (
              <div className="space-y-3">
                {superAdmin && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Approval Stage
                    </label>
                    <select
                      value={approveStage}
                      onChange={(e) => setApproveStage(e.target.value as 'president' | 'faculty')}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="president">Stage 1 · Club President Approval</option>
                      <option value="faculty">Stage 2 · Faculty Coordinator Approval</option>
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Initial Club Designation (on full approval)
                  </label>
                  <input
                    type="text"
                    value={approveDesignation}
                    onChange={(e) => setApproveDesignation(e.target.value)}
                    placeholder="Member"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            )}

            {(approveTarget.kind === 'certificates' || approveTarget.kind === 'achievements') && (
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={approvePublishNow}
                  onChange={(e) => setApprovePublishNow(e.target.checked)}
                />
                Publish publicly immediately after approval
              </label>
            )}

            <textarea
              rows={2}
              placeholder="Optional approval note..."
              value={approveNote}
              onChange={(e) => setApproveNote(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-600 disabled:opacity-50"
              >
                {busy ? 'Approving...' : 'Confirm Approval'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REJECT / REQUEST MODIFICATION MODAL */}
      {feedbackModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmFeedbackAction}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              {feedbackModal.mode === 'rejected' ? (
                <XCircle className="w-4 h-4 text-red-600" />
              ) : (
                <MessageSquareWarning className="w-4 h-4 text-amber-600" />
              )}
              {feedbackModal.mode === 'rejected'
                ? 'Reject Submission'
                : 'Request Submission Modifications'}
            </h3>
            <p className="text-xs text-slate-600">
              Provide a mandatory {feedbackModal.mode === 'rejected' ? 'rejection reason' : 'feedback note'} for{' '}
              <span className="font-semibold text-slate-900">{feedbackModal.title}</span>.
            </p>
            <textarea
              rows={3}
              required
              minLength={3}
              placeholder={
                feedbackModal.mode === 'rejected'
                  ? 'Enter clear reason for rejection...'
                  : 'Describe what needs to be modified before approval...'
              }
              value={feedbackReason}
              onChange={(e) => setFeedbackReason(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeedbackModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-lg disabled:opacity-50 ${
                  feedbackModal.mode === 'rejected'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {busy
                  ? 'Saving...'
                  : feedbackModal.mode === 'rejected'
                  ? 'Confirm Rejection'
                  : 'Send Modification Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT JOINING DETAILS MODAL */}
      {editJoining && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await editMembershipApplicationDetails(
                  editJoining,
                  {
                    fullName: ejFullName.trim(),
                    studentId: ejStudentId.trim(),
                    department: ejDept.trim(),
                    academicYear: ejYear.trim(),
                    section: ejSection.trim() || undefined,
                    contactNumber: ejPhone.trim(),
                    areasOfInterest: ejInterests.trim(),
                    technicalSkills: ejSkills.trim(),
                    motivation: ejMotivation.trim(),
                  },
                  actorProfile
                );
                setEditJoining(null);
                onBanner({ type: 'ok', text: `Updated application details for ${ejFullName.trim()}.` });
                await onReload();
              } catch (err) {
                onBanner({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Unable to update application.',
                });
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Pencil className="w-4 h-4 text-blue-700" />
                Edit Application Details
              </h3>
              <button type="button" onClick={() => setEditJoining(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={ejFullName}
                onChange={(e) => setEjFullName(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Registration Number"
                value={ejStudentId}
                onChange={(e) => setEjStudentId(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Department"
                value={ejDept}
                onChange={(e) => setEjDept(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Year"
                  value={ejYear}
                  onChange={(e) => setEjYear(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Section"
                  value={ejSection}
                  onChange={(e) => setEjSection(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Phone Number"
                value={ejPhone}
                onChange={(e) => setEjPhone(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
              />
              <input
                type="text"
                required
                placeholder="Areas of Interest"
                value={ejInterests}
                onChange={(e) => setEjInterests(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
              />
              <input
                type="text"
                required
                placeholder="Technical Skills"
                value={ejSkills}
                onChange={(e) => setEjSkills(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
              />
              <textarea
                rows={3}
                required
                placeholder="Motivation"
                value={ejMotivation}
                onChange={(e) => setEjMotivation(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditJoining(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
              >
                {busy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT PROJECT DETAILS MODAL */}
      {editProj && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await updateProject(
                  editProj,
                  {
                    title: epTitle.trim(),
                    category: epCategory,
                    description: epDesc.trim(),
                    problemStatement: epProblem.trim(),
                    proposedSolution: epSolution.trim(),
                    technologies: epTech
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                    teamMembers: epTeam
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                    projectUrl: epProjectUrl.trim(),
                    githubUrl: epGithubUrl.trim(),
                  },
                  actorProfile
                );
                setEditProj(null);
                onBanner({ type: 'ok', text: `Updated project "${epTitle.trim()}".` });
                await onReload();
              } catch (err) {
                onBanner({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Unable to update project.',
                });
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Edit Project Submission</h3>
              <button type="button" onClick={() => setEditProj(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="Project Title"
                value={epTitle}
                onChange={(e) => setEpTitle(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <select
                value={epCategory}
                onChange={(e) => setEpCategory(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {PROJECT_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <textarea
                rows={2}
                placeholder="Problem Statement"
                value={epProblem}
                onChange={(e) => setEpProblem(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
              />
              <textarea
                rows={2}
                placeholder="Proposed Solution"
                value={epSolution}
                onChange={(e) => setEpSolution(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
              />
              <textarea
                rows={3}
                required
                placeholder="Technical Description"
                value={epDesc}
                onChange={(e) => setEpDesc(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
              />
              <input
                type="text"
                required
                placeholder="Technologies (comma separated)"
                value={epTech}
                onChange={(e) => setEpTech(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Team Members (comma separated)"
                value={epTeam}
                onChange={(e) => setEpTeam(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="url"
                placeholder="Project URL"
                value={epProjectUrl}
                onChange={(e) => setEpProjectUrl(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="url"
                placeholder="GitHub URL"
                value={epGithubUrl}
                onChange={(e) => setEpGithubUrl(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditProj(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
              >
                {busy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT CERTIFICATE MODAL */}
      {editCert && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await updateCertificate(
                  editCert,
                  {
                    title: ecTitle.trim(),
                    issuingOrganization: ecOrg.trim(),
                    externalCertificateId: ecExtId.trim() || undefined,
                    recipientName: ecRecipient.trim(),
                    recipientStudentId: ecStudentId.trim() || undefined,
                    certificateType: ecCategory,
                    eventName: ecEventName.trim(),
                    issueDate: ecDate,
                    description: ecDesc.trim() || undefined,
                  },
                  actorProfile
                );
                setEditCert(null);
                onBanner({ type: 'ok', text: `Updated certificate "${ecTitle.trim()}".` });
                await onReload();
              } catch (err) {
                onBanner({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Unable to update certificate.',
                });
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Edit Certificate ({editCert.certificateNumber})
              </h3>
              <button type="button" onClick={() => setEditCert(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="Certificate Title"
                value={ecTitle}
                onChange={(e) => setEcTitle(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Issuing Organization"
                value={ecOrg}
                onChange={(e) => setEcOrg(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="External Credential ID"
                value={ecExtId}
                onChange={(e) => setEcExtId(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <select
                value={ecCategory}
                onChange={(e) => setEcCategory(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {CERTIFICATE_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Recipient Name"
                value={ecRecipient}
                onChange={(e) => setEcRecipient(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Registration Number"
                value={ecStudentId}
                onChange={(e) => setEcStudentId(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Event / Program"
                value={ecEventName}
                onChange={(e) => setEcEventName(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                required
                value={ecDate}
                onChange={(e) => setEcDate(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <textarea
                rows={2}
                placeholder="Description"
                value={ecDesc}
                onChange={(e) => setEcDesc(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditCert(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
              >
                {busy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT ACHIEVEMENT MODAL */}
      {editAch && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const team = eaTeam
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                await updateAchievement(
                  editAch.id,
                  {
                    clubId: editAch.clubId,
                    title: eaTitle.trim(),
                    category: eaCategory,
                    level: eaLevel,
                    eventName: eaEventName.trim(),
                    achievementDate: eaDate,
                    teamMembers: team.length > 0 ? team : undefined,
                    recognitionDetails: eaRecognition.trim() || undefined,
                    description: eaDesc.trim(),
                  },
                  actorProfile
                );
                setEditAch(null);
                onBanner({ type: 'ok', text: `Updated achievement "${eaTitle.trim()}".` });
                await onReload();
              } catch (err) {
                onBanner({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Unable to update achievement.',
                });
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Edit Achievement Submission</h3>
              <button type="button" onClick={() => setEditAch(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="Achievement Title"
                value={eaTitle}
                onChange={(e) => setEaTitle(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
              />
              <select
                value={eaCategory}
                onChange={(e) => setEaCategory(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {ACHIEVEMENT_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                value={eaLevel}
                onChange={(e) => setEaLevel(e.target.value as AchievementLevel)}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {ACHIEVEMENT_LEVELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Event Name"
                value={eaEventName}
                onChange={(e) => setEaEventName(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                required
                value={eaDate}
                onChange={(e) => setEaDate(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Team Members (comma separated)"
                value={eaTeam}
                onChange={(e) => setEaTeam(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Recognition / Rank"
                value={eaRecognition}
                onChange={(e) => setEaRecognition(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <textarea
                rows={3}
                required
                placeholder="Description"
                value={eaDesc}
                onChange={(e) => setEaDesc(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditAch(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
              >
                {busy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
