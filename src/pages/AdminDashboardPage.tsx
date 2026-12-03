import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Award,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderGit2,
  Loader2,
  Mail,
  MessageSquare,
  Plus,
  QrCode,
  Settings,
  Shield,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { SiteHeader } from '../components/layout/SiteHeader';
import { FileUploader } from '../components/common/FileUploader';
import {
  CategoryDistributionChart,
  ComparisonBarChart,
  HorizontalBarChart,
} from '../components/common/SimpleCharts';
import { ContentManagementModule } from '../components/admin/ContentManagementModule';
import { SubmissionsReviewModule } from '../components/admin/SubmissionsReviewModule';
import { ExcelReportsModule } from '../components/admin/ExcelReportsModule';
import { StatusBadge } from '../components/common/StatusBadge';
import { useAuth } from '../context/AuthContext';
import {
  BOOTSTRAP_SUPER_ADMIN_EMAIL,
  getClubLabel,
  getRoleLabel,
  isAnyClubManager,
  isClubPresidentUser,
  isFacultyCoordinatorUser,
  isSeniorClubAdmin,
  isSuperAdmin,
} from '../lib/permissions';
import {
  DEFAULT_CLUBS,
  PERFORMANCE_CATEGORIES,
} from '../lib/clubDefaults';
import {
  awardScorePoints,
  fetchAchievements,
  fetchActivityLogs,
  fetchAllClubMembers,
  fetchAllUsers,
  fetchAnnouncements,
  fetchCertificates,
  fetchClubApplications,
  fetchClubFeedback,
  fetchClubs,
  fetchEmailLogs,
  fetchEvents,
  fetchGallery,
  fetchMonthlyPerformers,
  fetchPerformanceRules,
  fetchProjects,
  fetchScoreTransactions,
  reviewMembershipApplication,
  saveClubInfo,
  saveMonthlyPerformer,
  savePerformanceRule,
  updateFeedbackReview,
  updateMembershipRecord,
  updateUserRoleAssignment,
} from '../services/portalService';
import {
  Achievement,
  ActivityLog,
  Announcement,
  CertificateRecord,
  ClubEvent,
  ClubId,
  ClubInfo,
  ClubMembership,
  ClubScope,
  EmailLog,
  FeedbackItem,
  GalleryImage,
  MembershipApplication,
  MonthlyPerformer,
  PerformanceRule,
  ProjectSubmission,
  ScoreTransaction,
  UserProfile,
  UserRole,
} from '../types/portal';

type AdminTab =
  | 'overview'
  | 'review'
  | 'excel'
  | 'content'
  | 'applications'
  | 'members'
  | 'leaderboard'
  | 'certificates'
  | 'projects'
  | 'feedback'
  | 'logos'
  | 'roles'
  | 'logs';

interface AiInsightsPayload {
  summary: string;
  participationTrends: string[];
  areasForImprovement: string[];
  feedbackThemes: string[];
  recommendations: string[];
  inactivePatternObservations: string;
}

export function AdminDashboardPage() {
  const { firebaseUser, profile, authReady, getIdToken } = useAuth();
  const navigate = useNavigate();

  const superAdmin = isSuperAdmin(
    profile,
    firebaseUser?.email,
    firebaseUser?.emailVerified
  );
  const anyManager = isAnyClubManager(
    profile,
    firebaseUser?.email,
    firebaseUser?.emailVerified
  );

  const allowedClubs: ClubId[] = useMemo(() => {
    if (superAdmin || profile?.assignedClub === 'both') {
      return ['cyber-aegis', 'ai-ds'];
    }
    if (profile?.assignedClub === 'cyber-aegis') return ['cyber-aegis'];
    if (profile?.assignedClub === 'ai-ds') return ['ai-ds'];
    return [];
  }, [superAdmin, profile?.assignedClub]);

  const [scopeFilter, setScopeFilter] = useState<'all' | ClubId>('all');
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Server health
  const [serverHealth, setServerHealth] = useState<{
    aiConfigured: boolean;
    emailConfigured: boolean;
  }>({ aiConfigured: false, emailConfigured: false });

  // Data collections
  const [clubs, setClubs] = useState<Record<ClubId, ClubInfo>>(DEFAULT_CLUBS);
  const [applications, setApplications] = useState<MembershipApplication[]>([]);
  const [members, setMembers] = useState<ClubMembership[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [gallery, setGallery] = useState<GalleryImage[]>([]);
  const [projects, setProjects] = useState<ProjectSubmission[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [rules, setRules] = useState<PerformanceRule[]>([]);
  const [transactions, setTransactions] = useState<ScoreTransaction[]>([]);
  const [performers, setPerformers] = useState<MonthlyPerformer[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);

  // Overview AI Insights
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiInsights, setAiInsights] = useState<AiInsightsPayload | null>(null);

  // Filters & interactive forms
  const [appFilter, setAppFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});
  const [designationMap, setDesignationMap] = useState<Record<string, string>>({});
  const [memberSearch, setMemberSearch] = useState('');
  const [feedbackFilter, setFeedbackFilter] = useState<'all' | 'unreviewed' | 'reviewed'>('all');
  const [feedbackNotesMap, setFeedbackNotesMap] = useState<Record<string, string>>({});
  const [userSearch, setUserSearch] = useState('');

  // Leaderboard & Monthly performer state
  const [ruleClub, setRuleClub] = useState<ClubId>('cyber-aegis');
  const [ruleCategory, setRuleCategory] = useState(PERFORMANCE_CATEGORIES[0]);
  const [rulePoints, setRulePoints] = useState('10');
  const [ruleDesc, setRuleDesc] = useState('');

  const [scoreClub, setScoreClub] = useState<ClubId>('cyber-aegis');
  const [scoreMemberUid, setScoreMemberUid] = useState('');
  const [scoreCategory, setScoreCategory] = useState(PERFORMANCE_CATEGORIES[0]);
  const [scorePoints, setScorePoints] = useState('10');
  const [scoreReason, setScoreReason] = useState('');
  const [scoreRefId, setScoreRefId] = useState('');
  const [scoreMonth, setScoreMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [scoreSemester, setScoreSemester] = useState('2026-Sem1');
  const [scoreIsCorrection, setScoreIsCorrection] = useState(false);

  const [spotlightClub, setSpotlightClub] = useState<ClubId>('cyber-aegis');
  const [spotlightMonth, setSpotlightMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [spotlightSummary, setSpotlightSummary] = useState('');
  const [spotlightAchievements, setSpotlightAchievements] = useState('');

  // Logo editor state
  const [collegeLogoDraft, setCollegeLogoDraft] = useState('');
  const [caLogoDraft, setCaLogoDraft] = useState('');
  const [aiLogoDraft, setAiLogoDraft] = useState('');
  const [savingLogos, setSavingLogos] = useState(false);

  useEffect(() => {
    if (authReady && (!firebaseUser || !anyManager)) {
      navigate(firebaseUser ? '/dashboard' : '/login', { replace: true });
    }
  }, [authReady, firebaseUser, anyManager, navigate]);

  useEffect(() => {
    if (allowedClubs.length === 1) {
      setScopeFilter(allowedClubs[0]);
      setRuleClub(allowedClubs[0]);
      setScoreClub(allowedClubs[0]);
      setSpotlightClub(allowedClubs[0]);
    }
  }, [allowedClubs]);

  const activeClubs: ClubId[] = useMemo(() => {
    if (scopeFilter === 'all') return allowedClubs;
    return allowedClubs.includes(scopeFilter) ? [scopeFilter] : allowedClubs;
  }, [scopeFilter, allowedClubs]);

  const hasSeniorAccessAny = useMemo(
    () =>
      activeClubs.some((cid) =>
        isSeniorClubAdmin(profile, cid, firebaseUser?.email, firebaseUser?.emailVerified)
      ),
    [activeClubs, profile, firebaseUser]
  );

  const loadAll = useCallback(async () => {
    if (!firebaseUser || allowedClubs.length === 0) return;
    setLoading(true);
    try {
      const clubsMap = await fetchClubs();
      setClubs(clubsMap);
      setCollegeLogoDraft(clubsMap['cyber-aegis'].collegeLogoUrl || clubsMap['ai-ds'].collegeLogoUrl || '');
      setCaLogoDraft(clubsMap['cyber-aegis'].logoUrl || '');
      setAiLogoDraft(clubsMap['ai-ds'].logoUrl || '');

      const seniorClubs = allowedClubs.filter((cid) =>
        isSeniorClubAdmin(profile, cid, firebaseUser.email, firebaseUser.emailVerified)
      );

      const [
        achLists,
        annLists,
        evtLists,
        galLists,
        projLists,
        memLists,
        ruleLists,
        txLists,
        perfLists,
        certLists,
        appLists,
        fbLists,
        actLists,
        mailLists,
        allUsers,
        healthRes,
      ] = await Promise.all([
        Promise.all(
          allowedClubs.map((c) =>
            fetchAchievements(c, seniorClubs.includes(c), firebaseUser.uid)
          )
        ),
        Promise.all(allowedClubs.map((c) => fetchAnnouncements(c, true))),
        Promise.all(allowedClubs.map((c) => fetchEvents(c))),
        Promise.all(allowedClubs.map((c) => fetchGallery(c, true))),
        Promise.all(
          allowedClubs.map((c) => fetchProjects(c, seniorClubs.includes(c), firebaseUser.uid))
        ),
        Promise.all(allowedClubs.map((c) => fetchAllClubMembers(c))),
        Promise.all(allowedClubs.map((c) => fetchPerformanceRules(c))),
        Promise.all(allowedClubs.map((c) => fetchScoreTransactions(c))),
        Promise.all(allowedClubs.map((c) => fetchMonthlyPerformers(c, true))),
        Promise.all(
          allowedClubs.map((c) =>
            fetchCertificates(c, seniorClubs.includes(c), firebaseUser.uid)
          )
        ),
        Promise.all(seniorClubs.map((c) => fetchClubApplications(c))),
        Promise.all(seniorClubs.map((c) => fetchClubFeedback(c))),
        Promise.all(seniorClubs.map((c) => fetchActivityLogs(c))),
        Promise.all(seniorClubs.map((c) => fetchEmailLogs(c))),
        anyManager ? fetchAllUsers() : Promise.resolve([] as UserProfile[]),
        fetch('/api/health').then((r) => r.json()).catch(() => ({})),
      ]);

      setAchievements(achLists.flat());
      setAnnouncements(annLists.flat());
      setEvents(evtLists.flat());
      setGallery(galLists.flat());
      setProjects(projLists.flat());
      setMembers(memLists.flat());
      setRules(ruleLists.flat());
      setTransactions(txLists.flat());
      setPerformers(perfLists.flat());
      setCertificates(certLists.flat());
      setApplications(appLists.flat());
      setFeedback(fbLists.flat());
      setActivityLogs(actLists.flat());
      setEmailLogs(mailLists.flat());
      setUsers(allUsers);

      setServerHealth({
        aiConfigured: Boolean(healthRes?.aiConfigured),
        emailConfigured: Boolean(healthRes?.emailConfigured),
      });
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load administrative records.',
      });
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, allowedClubs, profile, anyManager]);

  useEffect(() => {
    if (authReady && firebaseUser && anyManager) {
      loadAll();
    }
  }, [authReady, firebaseUser, anyManager, loadAll]);

  // Scoped datasets based on scopeFilter
  const scopedMembers = useMemo(
    () => members.filter((m) => activeClubs.includes(m.clubId)),
    [members, activeClubs]
  );
  const scopedApps = useMemo(
    () => applications.filter((a) => activeClubs.includes(a.clubId)),
    [applications, activeClubs]
  );
  const scopedAch = useMemo(
    () => achievements.filter((a) => activeClubs.includes(a.clubId)),
    [achievements, activeClubs]
  );
  const scopedAnn = useMemo(
    () => announcements.filter((a) => activeClubs.includes(a.clubId)),
    [announcements, activeClubs]
  );
  const scopedEvents = useMemo(
    () => events.filter((e) => activeClubs.includes(e.clubId)),
    [events, activeClubs]
  );
  const scopedGallery = useMemo(
    () => gallery.filter((g) => activeClubs.includes(g.clubId)),
    [gallery, activeClubs]
  );
  const scopedProjects = useMemo(
    () => projects.filter((p) => activeClubs.includes(p.clubId)),
    [projects, activeClubs]
  );
  const scopedFeedback = useMemo(
    () => feedback.filter((f) => activeClubs.includes(f.clubId)),
    [feedback, activeClubs]
  );
  const scopedRules = useMemo(
    () => rules.filter((r) => activeClubs.includes(r.clubId)),
    [rules, activeClubs]
  );
  const scopedTx = useMemo(
    () => transactions.filter((t) => activeClubs.includes(t.clubId)),
    [transactions, activeClubs]
  );
  const scopedPerformers = useMemo(
    () => performers.filter((p) => activeClubs.includes(p.clubId)),
    [performers, activeClubs]
  );
  const scopedCerts = useMemo(
    () => certificates.filter((c) => activeClubs.includes(c.clubId)),
    [certificates, activeClubs]
  );
  const scopedActivityLogs = useMemo(
    () =>
      activityLogs.filter(
        (l) => l.clubId === 'both' || activeClubs.includes(l.clubId as ClubId)
      ),
    [activityLogs, activeClubs]
  );
  const scopedEmailLogs = useMemo(
    () =>
      emailLogs.filter(
        (l) => l.clubId === 'both' || activeClubs.includes(l.clubId as ClubId)
      ),
    [emailLogs, activeClubs]
  );

  // Strictly aggregated, non-PII metrics for Charts & Gemini AI
  const aggregatedMetrics = useMemo(() => {
    const feedbackCategories: Record<string, number> = {};
    const ratingSum = scopedFeedback.reduce((s, f) => s + f.rating, 0);
    for (const f of scopedFeedback) {
      feedbackCategories[f.category] = (feedbackCategories[f.category] || 0) + 1;
    }
    return {
      scope: scopeFilter === 'all' ? 'All Authorized Clubs' : clubs[scopeFilter].name,
      totalMembers: scopedMembers.length,
      activeMembers: scopedMembers.filter((m) => m.status === 'active').length,
      inactiveOrRevokedMembers: scopedMembers.filter((m) => m.status !== 'active').length,
      pendingApplications: scopedApps.filter((a) => a.status === 'pending').length,
      approvedApplications: scopedApps.filter((a) => a.status === 'approved').length,
      publishedAchievements: scopedAch.filter((a) => a.status === 'published').length,
      publishedAnnouncements: scopedAnn.filter((a) => a.status === 'published').length,
      upcomingEvents: scopedEvents.filter((e) => e.status === 'upcoming').length,
      completedEvents: scopedEvents.filter((e) => e.status === 'completed').length,
      approvedProjects: scopedProjects.filter((p) => p.status === 'approved').length,
      pendingProjects: scopedProjects.filter((p) => p.status === 'pending').length,
      issuedCertificates: scopedCerts.filter((c) => c.status === 'valid').length,
      scoreTransactionsCount: scopedTx.length,
      feedbackCount: scopedFeedback.length,
      unreviewedFeedbackCount: scopedFeedback.filter((f) => f.status === 'unreviewed').length,
      averageFeedbackRating:
        scopedFeedback.length > 0 ? Number((ratingSum / scopedFeedback.length).toFixed(2)) : 0,
      feedbackCategoryCounts: feedbackCategories,
      anonymizedFeedbackNotes: scopedFeedback
        .slice(0, 15)
        .map((f) => `[${f.category} · ${f.rating}/5]: ${f.description.slice(0, 180)}`),
    };
  }, [
    scopeFilter,
    clubs,
    scopedMembers,
    scopedApps,
    scopedAch,
    scopedAnn,
    scopedEvents,
    scopedProjects,
    scopedCerts,
    scopedTx,
    scopedFeedback,
  ]);

  const categoryAnalytics = useMemo(() => {
    const countBy = <T,>(items: T[], getKey: (item: T) => string) => {
      const map: Record<string, number> = {};
      for (const item of items) {
        const key = getKey(item) || 'Uncategorized';
        map[key] = (map[key] || 0) + 1;
      }
      return Object.entries(map)
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value);
    };

    return {
      projectsByCategory: countBy(scopedProjects, (p) => p.category),
      certificatesByCategory: countBy(scopedCerts, (c) => c.certificateType),
      achievementsByCategory: countBy(scopedAch, (a) => a.category),
      eventsByCategory: countBy(scopedEvents, (e) => e.eventType),
    };
  }, [scopedProjects, scopedCerts, scopedAch, scopedEvents]);

  const usersByUid = useMemo(() => {
    const map: Record<string, UserProfile> = {};
    for (const u of users) {
      map[u.uid] = u;
    }
    return map;
  }, [users]);

  const topCandidate = useMemo(() => {
    const map = new Map<string, { memberUid: string; memberName: string; totalPoints: number }>();
    for (const tx of transactions) {
      if (tx.clubId !== spotlightClub || tx.periodMonth !== spotlightMonth) continue;
      const cur = map.get(tx.memberUid) || {
        memberUid: tx.memberUid,
        memberName: tx.memberName,
        totalPoints: 0,
      };
      cur.totalPoints += tx.points;
      map.set(tx.memberUid, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.totalPoints - a.totalPoints);
  }, [transactions, spotlightClub, spotlightMonth]);

  if (!authReady || !firebaseUser || !anyManager) {
    return (
      <div className="min-h-screen flex items-center justify-center portal-light-surface text-sm text-slate-600">
        <Loader2 className="w-4 h-4 animate-spin mr-2" />
        Verifying administrative access...
      </div>
    );
  }

  const actorProfile: UserProfile = profile || {
    uid: firebaseUser.uid,
    email: firebaseUser.email || '',
    fullName: firebaseUser.displayName || firebaseUser.email || 'Administrator',
    role: superAdmin ? 'SUPER_ADMIN' : 'AUTHORIZED_CLUB_LEAD',
    assignedClub: superAdmin ? 'both' : 'none',
    emailNotificationsEnabled: true,
  };

  const handleGenerateAiInsights = async () => {
    setAiLoading(true);
    setAiError('');
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Authentication session required.');
      const res = await fetch('/api/analytics/ai-insights', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          metrics: aggregatedMetrics,
          clubScope: aggregatedMetrics.scope,
          timeframeLabel: 'Current Database Snapshot',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to generate AI insights.');
      }
      setAiInsights(data.insights as AiInsightsPayload);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI insights.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(aggregatedMetrics, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gitamw-club-analytics-${scopeFilter}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Scope', aggregatedMetrics.scope],
      ['Total Members', String(aggregatedMetrics.totalMembers)],
      ['Active Members', String(aggregatedMetrics.activeMembers)],
      ['Pending Applications', String(aggregatedMetrics.pendingApplications)],
      ['Published Achievements', String(aggregatedMetrics.publishedAchievements)],
      ['Published Announcements', String(aggregatedMetrics.publishedAnnouncements)],
      ['Upcoming Events', String(aggregatedMetrics.upcomingEvents)],
      ['Completed Events', String(aggregatedMetrics.completedEvents)],
      ['Approved Projects', String(aggregatedMetrics.approvedProjects)],
      ['Issued Valid Certificates', String(aggregatedMetrics.issuedCertificates)],
      ['Feedback Entries', String(aggregatedMetrics.feedbackCount)],
      ['Average Feedback Rating', String(aggregatedMetrics.averageFeedbackRating)],
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gitamw-club-metrics-${scopeFilter}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReviewApp = async (
    app: MembershipApplication,
    stage: 'president' | 'faculty',
    decision: 'approved' | 'rejected'
  ) => {
    setBannerMsg(null);
    try {
      const result = await reviewMembershipApplication({
        application: app,
        stage,
        decision,
        reviewNotes: reviewNotesMap[app.id] || '',
        designation: designationMap[app.id] || 'Member',
        actor: actorProfile,
        clubName: clubs[app.clubId].name,
      });
      const stageLabel = stage === 'president' ? 'Club President' : 'Faculty Coordinator';
      setBannerMsg({
        type: 'ok',
        text:
          result.overallStatus === 'approved'
            ? `Both approvals complete: ${app.fullName} is now an active member with a Digital Club ID.`
            : result.overallStatus === 'rejected'
            ? `${stageLabel} rejected the application for ${app.fullName}.`
            : `${stageLabel} approval recorded for ${app.fullName}. Awaiting the second stage approval.`,
      });
      await loadAll();
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to review application.',
      });
    }
  };

  const handleUpdateMembership = async (
    mem: ClubMembership,
    updates: { status?: 'active' | 'inactive' | 'revoked'; designation?: string }
  ) => {
    setBannerMsg(null);
    try {
      await updateMembershipRecord(mem, updates, actorProfile);
      setBannerMsg({
        type: 'ok',
        text: `Updated Digital Club ID status for ${mem.fullName}.`,
      });
      await loadAll();
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update membership record.',
      });
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerMsg(null);
    try {
      await savePerformanceRule(
        {
          clubId: ruleClub,
          category: ruleCategory.trim(),
          defaultPoints: Number(rulePoints) || 0,
          description: ruleDesc.trim(),
          active: true,
        },
        actorProfile
      );
      setRuleDesc('');
      setBannerMsg({ type: 'ok', text: `Saved scoring rule for ${clubs[ruleClub].name}.` });
      await loadAll();
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save rule.',
      });
    }
  };

  const handleAwardPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerMsg(null);
    const member = members.find(
      (m) => m.clubId === scoreClub && m.memberUid === scoreMemberUid
    );
    if (!member) {
      setBannerMsg({ type: 'err', text: 'Select an active club member first.' });
      return;
    }
    try {
      await awardScorePoints(
        {
          clubId: scoreClub,
          memberUid: member.memberUid,
          memberName: member.fullName,
          category: scoreCategory,
          points: Number(scorePoints) || 0,
          reason: scoreReason.trim(),
          activityRefId: scoreRefId.trim() || undefined,
          periodMonth: scoreMonth,
          periodSemester: scoreSemester.trim(),
          awardedByUid: actorProfile.uid,
          awardedByName: actorProfile.fullName,
          isCorrection: scoreIsCorrection,
        },
        actorProfile
      );
      setScoreReason('');
      setScoreRefId('');
      setBannerMsg({
        type: 'ok',
        text: `Recorded ${scorePoints} pts for ${member.fullName}.`,
      });
      await loadAll();
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to award points.',
      });
    }
  };

  const handleApproveMonthlyPerformer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerMsg(null);
    const candidate = topCandidate[0];
    if (!candidate) {
      setBannerMsg({
        type: 'err',
        text: 'No score transactions exist for this club and month yet.',
      });
      return;
    }
    const mem = members.find(
      (m) => m.clubId === spotlightClub && m.memberUid === candidate.memberUid
    );
    const [yr, mo] = spotlightMonth.split('-');
    const monthLabel = new Date(Number(yr), Number(mo) - 1, 1).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
    try {
      await saveMonthlyPerformer(
        {
          clubId: spotlightClub,
          monthKey: spotlightMonth,
          monthLabel,
          academicYear: mem?.academicYear || 'Current Academic Year',
          memberUid: candidate.memberUid,
          memberName: candidate.memberName,
          photoUrl: mem?.photoUrl,
          totalPoints: candidate.totalPoints,
          contributionSummary:
            spotlightSummary.trim() ||
            `Top contributor in ${clubs[spotlightClub].name} for ${monthLabel}.`,
          achievementsSummary: spotlightAchievements.trim() || undefined,
          status: 'approved',
        },
        actorProfile
      );
      setSpotlightSummary('');
      setSpotlightAchievements('');
      setBannerMsg({
        type: 'ok',
        text: `Approved & published ${candidate.memberName} as Monthly Performer for ${monthLabel}.`,
      });
      await loadAll();
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to publish Monthly Performer.',
      });
    }
  };

  const handleSaveLogos = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLogos(true);
    setBannerMsg(null);
    try {
      for (const cid of allowedClubs) {
        const current = clubs[cid];
        await saveClubInfo(
          cid,
          {
            ...current,
            collegeLogoUrl: collegeLogoDraft.trim(),
            logoUrl: cid === 'cyber-aegis' ? caLogoDraft.trim() : aiLogoDraft.trim(),
          },
          actorProfile
        );
      }
      setBannerMsg({ type: 'ok', text: 'College and club branding logos saved.' });
      await loadAll();
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save logo settings.',
      });
    } finally {
      setSavingLogos(false);
    }
  };

  const tabs: { id: AdminTab; label: string; show: boolean }[] = [
    { id: 'overview', label: 'Overview & AI Analytics', show: true },
    { id: 'review', label: 'Review Submissions', show: hasSeniorAccessAny },
    { id: 'excel', label: 'Excel Reports', show: hasSeniorAccessAny },
    { id: 'content', label: 'Content Management', show: true },
    { id: 'applications', label: 'Membership Approvals', show: hasSeniorAccessAny },
    { id: 'members', label: 'Members & Digital IDs', show: true },
    { id: 'leaderboard', label: 'Leaderboard & Spotlight', show: true },
    { id: 'certificates', label: 'Certificates', show: hasSeniorAccessAny },
    { id: 'projects', label: 'Projects Review', show: hasSeniorAccessAny },
    { id: 'feedback', label: 'Feedback Inbox', show: hasSeniorAccessAny },
    { id: 'logos', label: 'Logos & Club Content', show: true },
    { id: 'roles', label: 'User Roles', show: superAdmin },
    { id: 'logs', label: 'Audit & Email Logs', show: hasSeniorAccessAny },
  ];

  const activeTabLabel = tabs.find((t) => t.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen flex flex-col portal-light-surface text-slate-900">
      <SiteHeader collegeLogoUrl={collegeLogoDraft || clubs['cyber-aegis'].collegeLogoUrl} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500">
          <Link to="/" className="hover:text-slate-900">
            Portal
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-700 font-medium">Admin Console</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-900 font-semibold">{activeTabLabel}</span>
        </nav>

        {/* Admin Header */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-blue-700">
              {getRoleLabel(actorProfile.role)} · {getClubLabel(actorProfile.assignedClub)}
            </p>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              GITAMW Technical Clubs Control Console
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Role-scoped club administration, digital credentials, analytics, and audit logs.
            </p>
          </div>

          {allowedClubs.length > 1 && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              {(['all', 'cyber-aegis', 'ai-ds'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setScopeFilter(s)}
                  style={
                    {
                      '--tab-glow':
                        s === 'cyber-aegis'
                          ? 'rgba(13, 148, 136, 0.45)'
                          : s === 'ai-ds'
                          ? 'rgba(124, 58, 237, 0.45)'
                          : 'rgba(37, 99, 235, 0.4)',
                    } as React.CSSProperties
                  }
                  className={`admin-tab-glow px-3 py-1.5 text-xs font-medium rounded-md ${
                    scopeFilter === s
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  {s === 'all' ? 'All Clubs' : s === 'cyber-aegis' ? 'Cyber Aegis' : 'AI & DS'}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Tab Bar */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
          {tabs
            .filter((t) => t.show)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                style={{ '--tab-glow': 'rgba(37, 99, 235, 0.42)' } as React.CSSProperties}
                className={`admin-tab-glow px-3.5 py-2 text-xs font-semibold rounded-lg ${
                  activeTab === t.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-blue-50/70 hover:text-blue-900 hover:border-blue-300'
                }`}
              >
                {t.label}
              </button>
            ))}
        </div>

        {bannerMsg && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
              bannerMsg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {bannerMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{bannerMsg.text}</span>
          </div>
        )}

        {loading ? (
          <div className="py-20 flex items-center justify-center text-sm text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin mr-2" />
            Loading database records...
          </div>
        ) : (
          <>
            {/* OVERVIEW & AI ANALYTICS */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" /> Active Members
                    </p>
                    <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {aggregatedMetrics.activeMembers}
                    </p>
                  </div>
                  {hasSeniorAccessAny && (
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs text-slate-500 flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5" /> Pending Applications
                      </p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {aggregatedMetrics.pendingApplications}
                      </p>
                    </div>
                  )}
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <BarChart3 className="w-3.5 h-3.5" /> Events (Upcoming / Done)
                    </p>
                    <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {aggregatedMetrics.upcomingEvents} / {aggregatedMetrics.completedEvents}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5" /> Achievements
                    </p>
                    <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {aggregatedMetrics.publishedAchievements}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <FolderGit2 className="w-3.5 h-3.5" /> Approved Projects
                    </p>
                    <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {aggregatedMetrics.approvedProjects}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5" /> Issued Certificates
                    </p>
                    <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {aggregatedMetrics.issuedCertificates}
                    </p>
                  </div>
                  {hasSeniorAccessAny && (
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs text-slate-500 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5" /> Unreviewed Feedback
                      </p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {aggregatedMetrics.unreviewedFeedbackCount}
                      </p>
                    </div>
                  )}
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <QrCode className="w-3.5 h-3.5" /> Avg Feedback Rating
                    </p>
                    <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {aggregatedMetrics.feedbackCount > 0
                        ? `${aggregatedMetrics.averageFeedbackRating} / 5`
                        : '—'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <HorizontalBarChart
                    title="Real Content & Activity Breakdown"
                    data={[
                      { label: 'Active Members', value: aggregatedMetrics.activeMembers, color: '#0F172A' },
                      { label: 'Published Announcements', value: aggregatedMetrics.publishedAnnouncements, color: '#1E40AF' },
                      { label: 'Club Events', value: scopedEvents.length, color: '#0891B2' },
                      { label: 'Published Achievements', value: aggregatedMetrics.publishedAchievements, color: '#059669' },
                      { label: 'Approved Projects', value: aggregatedMetrics.approvedProjects, color: '#7C3AED' },
                      { label: 'Valid Certificates', value: aggregatedMetrics.issuedCertificates, color: '#B45309' },
                    ]}
                  />

                  {allowedClubs.length === 2 && scopeFilter === 'all' ? (
                    <ComparisonBarChart
                      title="Club Comparison: Cyber Aegis vs AI & DS"
                      seriesAName="Cyber Aegis"
                      seriesBName="AI & DS Club"
                      categories={['Active Members', 'Events', 'Achievements', 'Projects', 'Certificates']}
                      valuesA={[
                        members.filter((m) => m.clubId === 'cyber-aegis' && m.status === 'active').length,
                        events.filter((e) => e.clubId === 'cyber-aegis').length,
                        achievements.filter((a) => a.clubId === 'cyber-aegis' && a.status === 'published').length,
                        projects.filter((p) => p.clubId === 'cyber-aegis' && p.status === 'approved').length,
                        certificates.filter((c) => c.clubId === 'cyber-aegis' && c.status === 'valid').length,
                      ]}
                      valuesB={[
                        members.filter((m) => m.clubId === 'ai-ds' && m.status === 'active').length,
                        events.filter((e) => e.clubId === 'ai-ds').length,
                        achievements.filter((a) => a.clubId === 'ai-ds' && a.status === 'published').length,
                        projects.filter((p) => p.clubId === 'ai-ds' && p.status === 'approved').length,
                        certificates.filter((c) => c.clubId === 'ai-ds' && c.status === 'valid').length,
                      ]}
                    />
                  ) : (
                    <HorizontalBarChart
                      title="Feedback Submissions by Category"
                      emptyLabel="No feedback records recorded yet."
                      data={Object.entries(aggregatedMetrics.feedbackCategoryCounts).map(
                        ([label, value]) => ({
                          label,
                          value,
                          color: '#4F46E5',
                        })
                      )}
                    />
                  )}
                </div>

                {/* Category Analysis Charts */}
                <div className="space-y-4">
                  <div>
                    <h2 className="text-base font-display font-bold text-slate-900">
                      Category Analysis Across Club Records
                    </h2>
                    <p className="text-xs text-slate-500">
                      Live breakdown by category across submitted projects, issued certificates,
                      achievements, and scheduled events.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <HorizontalBarChart
                      title="Projects by Category"
                      subtitle="Distribution across club project domains"
                      emptyLabel="No projects submitted yet."
                      data={categoryAnalytics.projectsByCategory}
                    />
                    <CategoryDistributionChart
                      title="Certificates by Category"
                      subtitle="Share of certificates issued per category"
                      emptyLabel="No certificates issued yet."
                      data={categoryAnalytics.certificatesByCategory}
                    />
                    <HorizontalBarChart
                      title="Achievements by Category"
                      subtitle="Hackathons, CTFs, workshops, and competition records"
                      emptyLabel="No achievements published yet."
                      data={categoryAnalytics.achievementsByCategory}
                    />
                    <CategoryDistributionChart
                      title="Events by Category"
                      subtitle="Workshops, hackathons, seminars, and drives"
                      emptyLabel="No events scheduled yet."
                      data={categoryAnalytics.eventsByCategory}
                    />
                  </div>
                </div>

                {/* Export & Gemini AI Analytics */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-blue-700" />
                        AI-Powered Club Insights (Gemini)
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Analyzes strictly aggregated, non-PII club metrics from the database above.
                        {!serverHealth.aiConfigured &&
                          ' Configure GEMINI_API_KEY in server secrets to enable AI synthesis.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleDownloadCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Export CSV
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadJson}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export JSON
                      </button>
                      <button
                        type="button"
                        onClick={handleGenerateAiInsights}
                        disabled={aiLoading}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-600 disabled:opacity-60"
                      >
                        {aiLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        {aiLoading ? 'Analyzing...' : 'Generate AI Insights'}
                      </button>
                    </div>
                  </div>

                  {aiError && (
                    <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      {aiError}
                    </div>
                  )}

                  {aiInsights && (
                    <div className="border-t border-slate-100 pt-5 grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
                      <div className="md:col-span-2 bg-slate-50 border border-slate-200 rounded-lg p-4">
                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                          AI Executive Summary (Derived from DB Totals)
                        </p>
                        <p className="text-slate-800 leading-relaxed">{aiInsights.summary}</p>
                      </div>

                      <div>
                        <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-2">
                          Participation Trends
                        </h3>
                        <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                          {aiInsights.participationTrends.map((t, i) => (
                            <li key={i}>{t}</li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-2">
                          Areas for Improvement
                        </h3>
                        <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                          {aiInsights.areasForImprovement.map((t, i) => (
                            <li key={i}>{t}</li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-2">
                          Feedback Themes &amp; Engagement
                        </h3>
                        <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4 mb-3">
                          {aiInsights.feedbackThemes.map((t, i) => (
                            <li key={i}>{t}</li>
                          ))}
                        </ul>
                        <p className="text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">Inactive Member Observation: </span>
                          {aiInsights.inactivePatternObservations}
                        </p>
                      </div>

                      <div>
                        <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-2">
                          Actionable Recommendations
                        </h3>
                        <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                          {aiInsights.recommendations.map((t, i) => (
                            <li key={i}>{t}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* REVIEW SUBMISSIONS QUEUE */}
            {activeTab === 'review' && hasSeniorAccessAny && (
              <SubmissionsReviewModule
                clubs={clubs}
                allowedClubs={allowedClubs}
                scopeFilter={scopeFilter}
                applications={scopedApps}
                projects={scopedProjects}
                certificates={scopedCerts}
                achievements={scopedAch}
                actorProfile={actorProfile}
                firebaseEmail={firebaseUser.email}
                emailVerified={firebaseUser.emailVerified}
                onReload={loadAll}
                onBanner={setBannerMsg}
              />
            )}

            {/* EXCEL REPORTS GENERATOR */}
            {activeTab === 'excel' && hasSeniorAccessAny && (
              <ExcelReportsModule
                clubs={clubs}
                allowedClubs={allowedClubs}
                applications={scopedApps}
                projects={scopedProjects}
                certificates={scopedCerts}
                achievements={scopedAch}
                actorProfile={actorProfile}
                onBanner={setBannerMsg}
              />
            )}

            {/* MEMBERSHIP APPROVALS */}
            {activeTab === 'applications' && hasSeniorAccessAny && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Membership Applications (Dual Approval)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Every candidate requires independent approval from both the Club President
                      and the Faculty Coordinator before club membership and Digital ID are
                      activated.
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                    {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setAppFilter(st)}
                        className={`px-3 py-1 text-xs font-medium rounded-md capitalize ${
                          appFilter === st
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {scopedApps.filter((a) => appFilter === 'all' || a.status === appFilter).length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                    No {appFilter === 'all' ? '' : appFilter} membership applications found.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {scopedApps
                      .filter((a) => appFilter === 'all' || a.status === appFilter)
                      .map((app) => {
                        const presStatus = app.presidentApprovalStatus || 'pending';
                        const facStatus = app.facultyApprovalStatus || 'pending';
                        const canApprovePresident = isClubPresidentUser(
                          profile,
                          app.clubId,
                          firebaseUser.email,
                          firebaseUser.emailVerified
                        );
                        const canApproveFaculty = isFacultyCoordinatorUser(
                          profile,
                          app.clubId,
                          firebaseUser.email,
                          firebaseUser.emailVerified
                        );
                        const approvedStagesCount =
                          (presStatus === 'approved' ? 1 : 0) + (facStatus === 'approved' ? 1 : 0);

                        return (
                          <div
                            key={app.id}
                            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <p className="text-xs font-medium text-blue-700">
                                  {clubs[app.clubId].name} · {app.academicYear}
                                  {app.section ? ` · Sec ${app.section}` : ''} · {app.department}
                                </p>
                                <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                                  {app.fullName}{' '}
                                  <span className="font-mono text-xs text-slate-500">
                                    ({app.studentId})
                                  </span>
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {app.email} · {app.contactNumber}
                                </p>
                              </div>
                              <div className="text-right">
                                <StatusBadge status={app.status} />
                                <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                                  {approvedStagesCount}/2 approvals
                                </p>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600 bg-slate-50 p-3.5 rounded-lg">
                              <div>
                                <span className="font-semibold text-slate-800 block mb-0.5">
                                  Areas of Interest
                                </span>
                                {app.areasOfInterest}
                              </div>
                              <div>
                                <span className="font-semibold text-slate-800 block mb-0.5">
                                  Technical Skills
                                </span>
                                {app.technicalSkills}
                              </div>
                              <div>
                                <span className="font-semibold text-slate-800 block mb-0.5">
                                  Motivation
                                </span>
                                {app.motivation}
                              </div>
                            </div>

                            {app.status !== 'approved' && (canApprovePresident || canApproveFaculty) && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                                <input
                                  type="text"
                                  placeholder="Initial Designation (default: Member)"
                                  value={designationMap[app.id] || ''}
                                  onChange={(e) =>
                                    setDesignationMap((prev) => ({
                                      ...prev,
                                      [app.id]: e.target.value,
                                    }))
                                  }
                                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                                />
                                <input
                                  type="text"
                                  placeholder="Optional review note for your decision stage"
                                  value={reviewNotesMap[app.id] || ''}
                                  onChange={(e) =>
                                    setReviewNotesMap((prev) => ({
                                      ...prev,
                                      [app.id]: e.target.value,
                                    }))
                                  }
                                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                                />
                              </div>
                            )}

                            {/* Two-Stage Approval Panels */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                              {/* Stage 1: Club President */}
                              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-slate-900">
                                    Stage 1 · Club President Decision
                                  </span>
                                  <span
                                    className={`text-xs font-semibold capitalize ${
                                      presStatus === 'approved'
                                        ? 'text-emerald-700'
                                        : presStatus === 'rejected'
                                        ? 'text-red-700'
                                        : 'text-amber-700'
                                    }`}
                                  >
                                    {presStatus}
                                  </span>
                                </div>
                                {app.presidentReviewerName && (
                                  <p className="text-[11px] text-slate-600">
                                    Reviewed by: <span className="font-medium">{app.presidentReviewerName}</span>
                                  </p>
                                )}
                                {app.presidentReviewNotes && (
                                  <p className="text-[11px] text-slate-500 italic">
                                    “{app.presidentReviewNotes}”
                                  </p>
                                )}
                                {app.status !== 'approved' &&
                                  presStatus !== 'approved' &&
                                  canApprovePresident && (
                                    <div className="flex flex-wrap gap-2 pt-1">
                                      <button
                                        type="button"
                                        onClick={() => handleReviewApp(app, 'president', 'approved')}
                                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-600 whitespace-nowrap"
                                      >
                                        Approve (President)
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleReviewApp(app, 'president', 'rejected')}
                                        className="px-3.5 py-1.5 text-xs font-semibold text-red-700 border border-red-300 rounded-lg hover:bg-red-50 whitespace-nowrap"
                                      >
                                        Reject (President)
                                      </button>
                                    </div>
                                  )}
                              </div>

                              {/* Stage 2: Faculty Coordinator */}
                              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-slate-900">
                                    Stage 2 · Faculty Coordinator Decision
                                  </span>
                                  <span
                                    className={`text-xs font-semibold capitalize ${
                                      facStatus === 'approved'
                                        ? 'text-emerald-700'
                                        : facStatus === 'rejected'
                                        ? 'text-red-700'
                                        : 'text-amber-700'
                                    }`}
                                  >
                                    {facStatus}
                                  </span>
                                </div>
                                {app.facultyReviewerName && (
                                  <p className="text-[11px] text-slate-600">
                                    Reviewed by: <span className="font-medium">{app.facultyReviewerName}</span>
                                  </p>
                                )}
                                {app.facultyReviewNotes && (
                                  <p className="text-[11px] text-slate-500 italic">
                                    “{app.facultyReviewNotes}”
                                  </p>
                                )}
                                {app.status !== 'approved' &&
                                  facStatus !== 'approved' &&
                                  canApproveFaculty && (
                                    <div className="flex flex-wrap gap-2 pt-1">
                                      <button
                                        type="button"
                                        onClick={() => handleReviewApp(app, 'faculty', 'approved')}
                                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-600 whitespace-nowrap"
                                      >
                                        Approve (Faculty)
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleReviewApp(app, 'faculty', 'rejected')}
                                        className="px-3.5 py-1.5 text-xs font-semibold text-red-700 border border-red-300 rounded-lg hover:bg-red-50 whitespace-nowrap"
                                      >
                                        Reject (Faculty)
                                      </button>
                                    </div>
                                  )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {/* MEMBERS & DIGITAL IDS */}
            {activeTab === 'members' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-slate-900">
                    Club Members &amp; Digital Club IDs
                  </h2>
                  <input
                    type="text"
                    placeholder="Search member name, student ID, or code..."
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    className="w-full sm:w-72 px-3.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Member</th>
                        <th className="px-4 py-3 font-semibold">Club</th>
                        <th className="px-4 py-3 font-semibold">Membership ID</th>
                        <th className="px-4 py-3 font-semibold">Designation</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold">Verification &amp; Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {scopedMembers
                        .filter((m) => {
                          const q = memberSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            m.fullName.toLowerCase().includes(q) ||
                            m.studentId.toLowerCase().includes(q) ||
                            m.membershipCode.toLowerCase().includes(q)
                          );
                        })
                        .map((mem) => {
                          const canSenior = isSeniorClubAdmin(
                            profile,
                            mem.clubId,
                            firebaseUser.email,
                            firebaseUser.emailVerified
                          );
                          const userRec = usersByUid[mem.memberUid];
                          const avatarUrl = mem.photoUrl || userRec?.photoUrl;
                          const displayMail = userRec?.contactEmail || userRec?.email;
                          return (
                            <tr key={mem.id}>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2.5">
                                  {avatarUrl ? (
                                    <img
                                      src={avatarUrl}
                                      alt={mem.fullName}
                                      className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
                                    />
                                  ) : (
                                    <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-[11px] font-bold text-slate-600 shrink-0">
                                      {mem.fullName.slice(0, 2).toUpperCase()}
                                    </div>
                                  )}
                                  <div>
                                    <p className="font-semibold text-slate-900">{mem.fullName}</p>
                                    <p className="text-slate-500 font-mono text-[11px]">
                                      {mem.studentId} · {mem.academicYear}
                                    </p>
                                    {displayMail && (
                                      <p className="text-slate-400 text-[11px]">{displayMail}</p>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-slate-700">
                                {clubs[mem.clubId].name}
                              </td>
                              <td className="px-4 py-3 font-mono tabular-nums text-slate-700">
                                {mem.membershipCode}
                              </td>
                              <td className="px-4 py-3">
                                {canSenior ? (
                                  <input
                                    type="text"
                                    defaultValue={mem.designation}
                                    onBlur={(e) => {
                                      const val = e.target.value.trim();
                                      if (val && val !== mem.designation) {
                                        handleUpdateMembership(mem, { designation: val });
                                      }
                                    }}
                                    className="px-2 py-1 border border-slate-200 rounded text-xs w-36"
                                  />
                                ) : (
                                  mem.designation
                                )}
                              </td>
                              <td className="px-4 py-3 capitalize font-semibold">
                                <span
                                  className={
                                    mem.status === 'active'
                                      ? 'text-emerald-700'
                                      : mem.status === 'revoked'
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                  }
                                >
                                  {mem.status}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Link
                                    to={`/verify/member/${mem.verificationToken}`}
                                    className="text-blue-700 hover:underline inline-flex items-center gap-1"
                                  >
                                    Verify <ExternalLink className="w-3 h-3" />
                                  </Link>
                                  {canSenior && (
                                    <select
                                      value={mem.status}
                                      onChange={(e) =>
                                        handleUpdateMembership(mem, {
                                          status: e.target.value as
                                            | 'active'
                                            | 'inactive'
                                            | 'revoked',
                                        })
                                      }
                                      className="px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                                    >
                                      <option value="active">Active</option>
                                      <option value="inactive">Inactive</option>
                                      <option value="revoked">Revoked</option>
                                    </select>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                  {scopedMembers.length === 0 && (
                    <p className="p-8 text-center text-xs text-slate-500">
                      No approved club members yet.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* LEADERBOARD & MONTHLY PERFORMER */}
            {activeTab === 'leaderboard' && (
              <div className="space-y-8">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Award Points */}
                  <form
                    onSubmit={handleAwardPoints}
                    className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                  >
                    <h2 className="text-base font-semibold text-slate-900">
                      Award Contribution Points
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Club</label>
                        <select
                          value={scoreClub}
                          onChange={(e) => {
                            setScoreClub(e.target.value as ClubId);
                            setScoreMemberUid('');
                          }}
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        >
                          {allowedClubs.map((c) => (
                            <option key={c} value={c}>
                              {clubs[c].name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Member</label>
                        <select
                          value={scoreMemberUid}
                          onChange={(e) => setScoreMemberUid(e.target.value)}
                          required
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        >
                          <option value="">Select active member</option>
                          {members
                            .filter((m) => m.clubId === scoreClub && m.status === 'active')
                            .map((m) => (
                              <option key={m.id} value={m.memberUid}>
                                {m.fullName} ({m.studentId})
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Category
                        </label>
                        <select
                          value={scoreCategory}
                          onChange={(e) => {
                            const cat = e.target.value;
                            setScoreCategory(cat);
                            const matched = rules.find(
                              (r) => r.clubId === scoreClub && r.category === cat && r.active
                            );
                            if (matched) setScorePoints(String(matched.defaultPoints));
                          }}
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        >
                          {PERFORMANCE_CATEGORIES.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Points (use negative only for audited correction)
                        </label>
                        <input
                          type="number"
                          required
                          value={scorePoints}
                          onChange={(e) => setScorePoints(e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Month (YYYY-MM)
                        </label>
                        <input
                          type="month"
                          required
                          value={scoreMonth}
                          onChange={(e) => setScoreMonth(e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Semester Label
                        </label>
                        <input
                          type="text"
                          required
                          value={scoreSemester}
                          onChange={(e) => setScoreSemester(e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <input
                      type="text"
                      required
                      placeholder="Reason / Contribution details"
                      value={scoreReason}
                      onChange={(e) => setScoreReason(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <input
                        type="text"
                        placeholder="Optional Activity Ref ID (prevents duplicate award)"
                        value={scoreRefId}
                        onChange={(e) => setScoreRefId(e.target.value)}
                        className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={scoreIsCorrection}
                          onChange={(e) => setScoreIsCorrection(e.target.checked)}
                        />
                        Mark as audited score correction
                      </label>
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Record Points Transaction
                    </button>
                  </form>

                  {/* Configure Scoring Rules */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-semibold text-slate-900">
                      Configurable Scoring Rules
                    </h2>
                    <form onSubmit={handleAddRule} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <select
                          value={ruleClub}
                          onChange={(e) => setRuleClub(e.target.value as ClubId)}
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        >
                          {allowedClubs.map((c) => (
                            <option key={c} value={c}>
                              {clubs[c].name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={ruleCategory}
                          onChange={(e) => setRuleCategory(e.target.value)}
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        >
                          {PERFORMANCE_CATEGORIES.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          required
                          value={rulePoints}
                          onChange={(e) => setRulePoints(e.target.value)}
                          placeholder="Points"
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Rule description (optional)"
                          value={ruleDesc}
                          onChange={(e) => setRuleDesc(e.target.value)}
                          className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-600"
                        >
                          Save Rule
                        </button>
                      </div>
                    </form>

                    <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto text-xs">
                      {scopedRules.map((r) => (
                        <div key={r.id} className="py-2 flex items-center justify-between">
                          <div>
                            <p className="font-semibold text-slate-900">
                              {r.category}{' '}
                              <span className="text-slate-400 font-normal">
                                ({clubs[r.clubId].name})
                              </span>
                            </p>
                            {r.description && <p className="text-slate-500">{r.description}</p>}
                          </div>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            +{r.defaultPoints} pts
                          </span>
                        </div>
                      ))}
                      {scopedRules.length === 0 && (
                        <p className="py-6 text-center text-slate-500">
                          No custom rules configured yet.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Monthly Performer Approval (Senior Admin / Faculty Coordinator) */}
                {hasSeniorAccessAny && (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Monthly Performer Approval &amp; Archive
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Calculates rankings strictly from recorded monthly points. Recognition is
                        published only after explicit Faculty Coordinator / Club President approval.
                      </p>
                    </div>

                    <form onSubmit={handleApproveMonthlyPerformer} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <select
                          value={spotlightClub}
                          onChange={(e) => setSpotlightClub(e.target.value as ClubId)}
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        >
                          {allowedClubs
                            .filter((c) =>
                              isSeniorClubAdmin(
                                profile,
                                c,
                                firebaseUser.email,
                                firebaseUser.emailVerified
                              )
                            )
                            .map((c) => (
                              <option key={c} value={c}>
                                {clubs[c].name}
                              </option>
                            ))}
                        </select>
                        <input
                          type="month"
                          value={spotlightMonth}
                          onChange={(e) => setSpotlightMonth(e.target.value)}
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                        <div className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
                          <span className="text-slate-500">Top Candidate:</span>
                          <span className="font-semibold text-slate-900">
                            {topCandidate[0]
                              ? `${topCandidate[0].memberName} (${topCandidate[0].totalPoints} pts)`
                              : 'No transactions'}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder="Contribution summary for spotlight"
                          value={spotlightSummary}
                          onChange={(e) => setSpotlightSummary(e.target.value)}
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                        <input
                          type="text"
                          placeholder="Key achievements summary (optional)"
                          value={spotlightAchievements}
                          onChange={(e) => setSpotlightAchievements(e.target.value)}
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={!topCandidate[0]}
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-600 disabled:opacity-50"
                      >
                        Approve &amp; Publish Monthly Performer
                      </button>
                    </form>

                    {scopedPerformers.length > 0 && (
                      <div className="pt-4 border-t border-slate-100 divide-y divide-slate-100 text-xs">
                        {scopedPerformers.map((p) => (
                          <div key={p.id} className="py-2.5 flex items-center justify-between">
                            <div>
                              <p className="font-semibold text-slate-900">
                                {p.monthLabel} · {p.memberName} ({clubs[p.clubId].name})
                              </p>
                              <p className="text-slate-500">{p.contributionSummary}</p>
                            </div>
                            <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                              {p.totalPoints} pts · {p.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* CONTENT MANAGEMENT (CERTIFICATES, PROJECTS, ACHIEVEMENTS, GALLERY) */}
            {(activeTab === 'content' ||
              ((activeTab === 'certificates' || activeTab === 'projects') &&
                hasSeniorAccessAny)) && (
              <ContentManagementModule
                clubs={clubs}
                allowedClubs={allowedClubs}
                scopeFilter={scopeFilter}
                members={scopedMembers}
                certificates={scopedCerts}
                projects={scopedProjects}
                achievements={scopedAch}
                gallery={scopedGallery}
                actorProfile={actorProfile}
                firebaseEmail={firebaseUser.email}
                emailVerified={firebaseUser.emailVerified}
                onReload={loadAll}
                onBanner={setBannerMsg}
                initialSubTab={
                  activeTab === 'projects' ? 'projects' : 'certificates'
                }
              />
            )}

            {/* FEEDBACK INBOX */}
            {activeTab === 'feedback' && hasSeniorAccessAny && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Private Club Feedback Inbox
                    </h2>
                    <p className="text-xs text-slate-500">
                      Visible exclusively to authorized senior club administrators and faculty
                      coordinators.
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                    {(['all', 'unreviewed', 'reviewed'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setFeedbackFilter(st)}
                        className={`px-3 py-1 text-xs font-medium rounded-md capitalize ${
                          feedbackFilter === st
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {scopedFeedback.filter((f) => feedbackFilter === 'all' || f.status === feedbackFilter)
                  .length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                    No feedback submissions found.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {scopedFeedback
                      .filter((f) => feedbackFilter === 'all' || f.status === feedbackFilter)
                      .map((fb) => (
                        <div
                          key={fb.id}
                          className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900">
                              {clubs[fb.clubId].name} · {fb.category} · Rating{' '}
                              <span className="font-mono">{fb.rating}/5</span> ·{' '}
                              {fb.isAnonymous
                                ? 'Anonymous Submitter'
                                : `${fb.name || 'Member'}${fb.email ? ` (${fb.email})` : ''}`}
                            </p>
                            <span
                              className={`text-xs font-semibold capitalize ${
                                fb.status === 'reviewed' ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {fb.status}
                            </span>
                          </div>
                          <p className="text-sm text-slate-700 leading-relaxed">{fb.description}</p>
                          <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
                            <input
                              type="text"
                              placeholder="Internal admin review note"
                              defaultValue={fb.adminNotes || ''}
                              onChange={(e) =>
                                setFeedbackNotesMap((prev) => ({
                                  ...prev,
                                  [fb.id]: e.target.value,
                                }))
                              }
                              className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await updateFeedbackReview(
                                  fb,
                                  {
                                    status: fb.status === 'reviewed' ? 'unreviewed' : 'reviewed',
                                    adminNotes: feedbackNotesMap[fb.id] ?? fb.adminNotes ?? '',
                                  },
                                  actorProfile
                                );
                                await loadAll();
                              }}
                              className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg"
                            >
                              {fb.status === 'reviewed' ? 'Reopen as Unreviewed' : 'Mark Reviewed'}
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}

            {/* LOGOS & CLUB CONTENT */}
            {activeTab === 'logos' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleSaveLogos}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                >
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                      <Settings className="w-4 h-4 text-slate-700" />
                      College &amp; Club Logo Assets
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Upload official PNG/JPEG/WebP logos to replace the default geometric crests
                      across the portal.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <FileUploader
                      bucket="logos"
                      label="College Logo (GITAMW)"
                      currentUrl={collegeLogoDraft}
                      onUploaded={(r) => setCollegeLogoDraft(r.url)}
                      onClear={() => setCollegeLogoDraft('')}
                    />
                    {allowedClubs.includes('cyber-aegis') && (
                      <FileUploader
                        bucket="logos"
                        label="Cyber Aegis Club Logo"
                        currentUrl={caLogoDraft}
                        onUploaded={(r) => setCaLogoDraft(r.url)}
                        onClear={() => setCaLogoDraft('')}
                      />
                    )}
                    {allowedClubs.includes('ai-ds') && (
                      <FileUploader
                        bucket="logos"
                        label="AI & DS Club Logo"
                        currentUrl={aiLogoDraft}
                        onUploaded={(r) => setAiLogoDraft(r.url)}
                        onClear={() => setAiLogoDraft('')}
                      />
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={savingLogos}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                  >
                    {savingLogos ? 'Saving Logos...' : 'Save Branding Logos'}
                  </button>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {allowedClubs.map((cid) => (
                    <div
                      key={cid}
                      className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                    >
                      <h3 className="text-base font-semibold text-slate-900">
                        Manage {clubs[cid].name} Modules
                      </h3>
                      <p className="text-xs text-slate-500">
                        Edit Mission, Vision, Faculty Coordinator, Leadership, Achievements,
                        Announcements, Events, Gallery, Reports, and Timeline directly inside the
                        club portal.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {[
                          ['About & Leadership', 'about'],
                          ['Achievements', 'achievements'],
                          ['Announcements', 'announcements'],
                          ['Events', 'events'],
                          ['Gallery', 'gallery'],
                          ['Reports', 'reports'],
                          ['Timeline', 'timeline'],
                        ].map(([label, sec]) => (
                          <Link
                            key={sec}
                            to={`/clubs/${cid}/${sec}`}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                          >
                            {label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* USER ROLES (SUPER ADMIN ONLY) */}
            {activeTab === 'roles' && superAdmin && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                      <Shield className="w-5 h-5 text-blue-700" />
                      User Role &amp; Club Assignment Governance
                    </h2>
                    <p className="text-xs text-slate-500">
                      Only Super Admin ({BOOTSTRAP_SUPER_ADMIN_EMAIL}) can assign elevated club
                      permissions.
                    </p>
                  </div>
                  <input
                    type="text"
                    placeholder="Filter by name or email..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="w-full sm:w-64 px-3.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-4 py-3 font-semibold">User</th>
                        <th className="px-4 py-3 font-semibold">Student ID / Dept</th>
                        <th className="px-4 py-3 font-semibold">Role</th>
                        <th className="px-4 py-3 font-semibold">Assigned Club Scope</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {users
                        .filter((u) => {
                          const q = userSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            u.fullName.toLowerCase().includes(q) ||
                            u.email.toLowerCase().includes(q)
                          );
                        })
                        .map((u) => {
                          const isRootBootstrap = u.email === BOOTSTRAP_SUPER_ADMIN_EMAIL;
                          return (
                            <tr key={u.uid}>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2.5">
                                  {u.photoUrl ? (
                                    <img
                                      src={u.photoUrl}
                                      alt={u.fullName}
                                      className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
                                    />
                                  ) : (
                                    <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-[11px] font-bold text-slate-600 shrink-0">
                                      {u.fullName.slice(0, 2).toUpperCase()}
                                    </div>
                                  )}
                                  <div>
                                    <p className="font-semibold text-slate-900">{u.fullName}</p>
                                    <p className="text-slate-500">{u.contactEmail || u.email}</p>
                                    {u.clubPosition && (
                                      <p className="text-[11px] font-medium text-blue-700">
                                        {u.clubPosition}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-slate-600">
                                {u.studentId || '—'} · {u.department || 'CSE'}
                              </td>
                              <td className="px-4 py-3">
                                <select
                                  value={u.role}
                                  disabled={isRootBootstrap}
                                  onChange={async (e) => {
                                    const nextRole = e.target.value as UserRole;
                                    const nextScope: ClubScope =
                                      nextRole === 'SUPER_ADMIN'
                                        ? 'both'
                                        : u.assignedClub === 'none' && nextRole !== 'STUDENT_MEMBER'
                                        ? 'cyber-aegis'
                                        : nextRole === 'STUDENT_MEMBER'
                                        ? 'none'
                                        : u.assignedClub;
                                    await updateUserRoleAssignment(
                                      u,
                                      nextRole,
                                      nextScope,
                                      actorProfile
                                    );
                                    await loadAll();
                                  }}
                                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white disabled:opacity-60"
                                >
                                  <option value="STUDENT_MEMBER">Student / Member</option>
                                  <option value="AUTHORIZED_CLUB_LEAD">Authorized Club Lead</option>
                                  <option value="CLUB_PRESIDENT">Club President</option>
                                  <option value="FACULTY_COORDINATOR">Faculty Coordinator</option>
                                  <option value="SUPER_ADMIN">Super Admin</option>
                                </select>
                              </td>
                              <td className="px-4 py-3">
                                <select
                                  value={u.assignedClub}
                                  disabled={isRootBootstrap || u.role === 'STUDENT_MEMBER'}
                                  onChange={async (e) => {
                                    await updateUserRoleAssignment(
                                      u,
                                      u.role,
                                      e.target.value as ClubScope,
                                      actorProfile
                                    );
                                    await loadAll();
                                  }}
                                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white disabled:opacity-60"
                                >
                                  <option value="none">Unassigned</option>
                                  <option value="cyber-aegis">Cyber Aegis Club</option>
                                  <option value="ai-ds">AI &amp; DS Club</option>
                                  <option value="both">Both Clubs</option>
                                </select>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* AUDIT & EMAIL LOGS */}
            {activeTab === 'logs' && hasSeniorAccessAny && (
              <div className="space-y-6">
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Mail className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Transactional Email &amp; AI Service Status
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Email delivery via Resend:{' '}
                        <span className="font-semibold">
                          {serverHealth.emailConfigured
                            ? 'Configured'
                            : 'Pending Configuration (set RESEND_API_KEY and EMAIL_FROM in server secrets)'}
                        </span>{' '}
                        · Gemini Analytics:{' '}
                        <span className="font-semibold">
                          {serverHealth.aiConfigured
                            ? 'Configured'
                            : 'Pending Configuration (set GEMINI_API_KEY in server secrets)'}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Administrative Audit Trail
                    </h3>
                    <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto text-xs">
                      {scopedActivityLogs.map((log) => (
                        <div key={log.id} className="py-2.5">
                          <p className="font-semibold text-slate-900">
                            {log.action}{' '}
                            <span className="font-normal text-slate-500">
                              ({log.clubId}) · {log.actorName}
                            </span>
                          </p>
                          <p className="text-slate-600 mt-0.5">{log.details}</p>
                        </div>
                      ))}
                      {scopedActivityLogs.length === 0 && (
                        <p className="py-8 text-center text-slate-500">
                          No audit actions logged yet.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Email Notification Delivery Log
                    </h3>
                    <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto text-xs">
                      {scopedEmailLogs.map((mail) => (
                        <div key={mail.id} className="py-2.5 flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-slate-900">{mail.subject}</p>
                            <p className="text-slate-500">
                              To: {mail.recipientEmail} · {mail.category}
                            </p>
                            {mail.errorMessage && (
                              <p className="text-red-600 mt-0.5">{mail.errorMessage}</p>
                            )}
                          </div>
                          <span
                            className={`font-semibold shrink-0 ${
                              mail.status === 'sent'
                                ? 'text-emerald-700'
                                : mail.status === 'failed'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {mail.status === 'pending_configuration' ? 'Pending Config' : mail.status}
                          </span>
                        </div>
                      ))}
                      {scopedEmailLogs.length === 0 && (
                        <p className="py-8 text-center text-slate-500">
                          No transactional email attempts logged yet.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
