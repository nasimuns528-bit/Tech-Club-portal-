import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  FileText,
  Trophy,
  Megaphone,
  Award,
  Clock,
  Loader2,
  Menu,
  X,
} from 'lucide-react';
import { SiteHeader } from '../components/layout/SiteHeader';
import { ClubEmblem } from '../components/common/ClubLogos';
import { SafeImage } from '../components/common/SafeImage';
import { ClubAboutSection } from '../components/club/ClubAboutSection';
import {
  AchievementsSection,
  AnnouncementsSection,
  EventsSection,
  GallerySection,
  ReportsSection,
} from '../components/club/ClubContentSections';
import {
  CertificatesSection,
  FeedbackSection,
  JoinClubSection,
  LeaderboardSection,
  MembersSection,
  ProjectsSection,
  TimelineSection,
} from '../components/club/ClubCommunitySections';
import { useAuth } from '../context/AuthContext';
import { canManageClub, isSeniorClubAdmin } from '../lib/permissions';
import { AIDS_BANNER_PATH, CYBER_BANNER_PATH, DEFAULT_CLUBS } from '../lib/clubDefaults';
import {
  fetchAchievements,
  fetchAllClubMembers,
  fetchAnnouncements,
  fetchCertificates,
  fetchClub,
  fetchEvents,
  fetchGallery,
  fetchMonthlyPerformers,
  fetchMyApplications,
  fetchMyEventRegistrations,
  fetchMyMemberships,
  fetchPerformanceRules,
  fetchProjects,
  fetchPublicClubMembers,
  fetchReports,
  fetchScoreTransactions,
  fetchTimeline,
} from '../services/portalService';
import {
  Achievement,
  Announcement,
  CertificateRecord,
  ClubEvent,
  ClubId,
  ClubInfo,
  ClubMembership,
  ClubReport,
  EventRegistration,
  GalleryImage,
  MembershipApplication,
  MonthlyPerformer,
  PerformanceRule,
  ProjectSubmission,
  ScoreTransaction,
  TimelineEntry,
} from '../types/portal';

const NAV_TABS = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'events', label: 'Events' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'reports', label: 'Reports' },
  { id: 'projects', label: 'Projects' },
  { id: 'members', label: 'Members' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'certificates', label: 'Certificates' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'join', label: 'Join Club' },
] as const;

export function ClubPortalPage({ forcedClubId }: { forcedClubId: ClubId }) {
  const { section } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const { firebaseUser, profile } = useAuth();

  const activeTab = section && NAV_TABS.some((t) => t.id === section) ? section : 'home';
  const clubId = forcedClubId;
  const isCyber = clubId === 'cyber-aegis';
  const canManage = canManageClub(
    profile,
    clubId,
    firebaseUser?.email,
    firebaseUser?.emailVerified
  );
  const canSeniorManage = isSeniorClubAdmin(
    profile,
    clubId,
    firebaseUser?.email,
    firebaseUser?.emailVerified
  );

  const [club, setClub] = useState<ClubInfo>(DEFAULT_CLUBS[clubId]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [gallery, setGallery] = useState<GalleryImage[]>([]);
  const [reports, setReports] = useState<ClubReport[]>([]);
  const [projects, setProjects] = useState<ProjectSubmission[]>([]);
  const [members, setMembers] = useState<ClubMembership[]>([]);
  const [allMembers, setAllMembers] = useState<ClubMembership[]>([]);
  const [transactions, setTransactions] = useState<ScoreTransaction[]>([]);
  const [rules, setRules] = useState<PerformanceRule[]>([]);
  const [performers, setPerformers] = useState<MonthlyPerformer[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [myApps, setMyApps] = useState<MembershipApplication[]>([]);
  const [myMemberships, setMyMemberships] = useState<ClubMembership[]>([]);
  const [myRegistrations, setMyRegistrations] = useState<EventRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [mobileSubNav, setMobileSubNav] = useState(false);

  const loadClubData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        clubData,
        achData,
        annData,
        evData,
        galData,
        repData,
        projData,
        pubMemData,
        txData,
        ruleData,
        perfData,
        certData,
        timeData,
      ] = await Promise.all([
        fetchClub(clubId),
        fetchAchievements(clubId, canSeniorManage, firebaseUser?.uid),
        fetchAnnouncements(clubId, canManage),
        fetchEvents(clubId),
        fetchGallery(clubId, canManage),
        fetchReports(clubId),
        fetchProjects(clubId, canSeniorManage, firebaseUser?.uid),
        fetchPublicClubMembers(clubId),
        fetchScoreTransactions(clubId),
        fetchPerformanceRules(clubId),
        fetchMonthlyPerformers(clubId, canManage),
        fetchCertificates(clubId, canSeniorManage, firebaseUser?.uid),
        fetchTimeline(clubId),
      ]);

      setClub(clubData);
      setAchievements(achData);
      setAnnouncements(annData);
      setEvents(evData);
      setGallery(galData);
      setReports(repData);
      setProjects(projData);
      setMembers(pubMemData);
      setTransactions(txData);
      setRules(ruleData);
      setPerformers(perfData);
      setCertificates(certData);
      setTimeline(timeData);

      if (canManage) {
        const fullMembers = await fetchAllClubMembers(clubId);
        setAllMembers(fullMembers);
      } else {
        setAllMembers(pubMemData);
      }

      if (firebaseUser) {
        const [apps, regs, mems] = await Promise.all([
          fetchMyApplications(firebaseUser.uid),
          fetchMyEventRegistrations(firebaseUser.uid),
          fetchMyMemberships(firebaseUser.uid),
        ]);
        setMyApps(apps);
        setMyRegistrations(regs);
        setMyMemberships(mems);
      } else {
        setMyApps([]);
        setMyRegistrations([]);
        setMyMemberships([]);
      }
    } finally {
      setLoading(false);
    }
  }, [clubId, canManage, canSeniorManage, firebaseUser]);

  useEffect(() => {
    loadClubData();
  }, [loadClubData]);

  const myClubApp = myApps.find((a) => a.clubId === clubId);
  const isActiveClubMember = myMemberships.some(
    (m) => m.clubId === clubId && m.status === 'active'
  );
  const emailVerified = Boolean(firebaseUser?.emailVerified);
  const canMemberUpload = canManage || (isActiveClubMember && emailVerified);
  const latestPerformer = performers.find((p) => p.status === 'approved');
  const upcomingEvents = events.filter((e) => e.status === 'upcoming');
  const recentAnnouncements = announcements.filter((a) => a.status === 'published').slice(0, 4);
  const recentAchievements = achievements
    .filter((a) => a.status === 'published' && (a.approvalStatus ?? 'approved') === 'approved')
    .slice(0, 3);
  const bannerImage = isCyber ? CYBER_BANNER_PATH : AIDS_BANNER_PATH;

  return (
    <div
      className={`min-h-screen flex flex-col text-slate-900 ${
        isCyber ? 'cyber-light-surface' : 'aids-light-surface'
      }`}
    >
      <SiteHeader collegeLogoUrl={club.collegeLogoUrl} dark accent={isCyber ? 'cyber' : 'aids'} />

      {/* Club Masthead Banner */}
      <section
        className={`relative overflow-hidden border-b ${
          isCyber
            ? 'cyber-dark-bg border-sky-900/70 text-white'
            : 'aids-dark-bg border-violet-950 text-white'
        }`}
      >
        <img
          src={bannerImage}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-15"
        />
        <div
          className={`relative z-10 h-1 w-full ${
            isCyber
              ? 'bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-500'
              : 'bg-gradient-to-r from-indigo-500 via-violet-500 to-purple-400'
          }`}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-3.5">
                <ClubEmblem clubId={clubId} logoUrl={club.logoUrl} className="w-14 h-14 shrink-0" />
                <div>
                  <p
                    className={`text-xs font-semibold tracking-wide ${
                      isCyber ? 'text-teal-300' : 'text-violet-300'
                    }`}
                  >
                    {club.subtitle}
                  </p>
                  <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                    {club.name}
                  </h1>
                </div>
              </div>
              <p className={`text-sm font-medium ${isCyber ? 'text-sky-100' : 'text-slate-300'}`}>
                {club.tagline}
              </p>
              <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                {club.welcomeMessage}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={`/clubs/${clubId}/join`}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                    isCyber
                      ? 'bg-gradient-to-r from-teal-400 to-sky-400 text-slate-950 hover:from-teal-300 hover:to-sky-300 shadow-sm'
                      : 'bg-violet-500 text-white hover:bg-violet-400'
                  }`}
                >
                  Join {club.name}
                </Link>
                <Link
                  to={firebaseUser ? '/dashboard' : '/login'}
                  className="px-4 py-2 text-xs font-semibold text-white border border-white/25 rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  {firebaseUser ? 'My Dashboard' : 'Member Login'}
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div
                className={`aspect-video rounded-xl overflow-hidden border ${
                  isCyber ? 'border-sky-400/20 shadow-lg' : 'border-white/10'
                }`}
              >
                <SafeImage
                  src={bannerImage}
                  alt={`${club.name} Studio`}
                  className="w-full h-full object-cover"
                  fallbackTitle={club.name}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Independent Club Portal Sub-Navigation */}
        <div
          className={`relative z-10 border-t ${
            isCyber ? 'border-sky-900/60 bg-[#040C1A]/80' : 'border-white/10 bg-[#090614]/80'
          }`}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between lg:hidden py-2.5">
              <span className="text-xs font-semibold text-slate-300">
                {NAV_TABS.find((t) => t.id === activeTab)?.label}
              </span>
              <button
                type="button"
                onClick={() => setMobileSubNav(!mobileSubNav)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-white px-2.5 py-1.5 rounded-md bg-white/10"
              >
                {mobileSubNav ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                <span>Club Menu</span>
              </button>
            </div>

            <nav className="hidden lg:flex items-center gap-2 overflow-x-auto py-2.5 text-xs font-medium">
              {NAV_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                const targetPath =
                  tab.id === 'home' ? `/clubs/${clubId}` : `/clubs/${clubId}/${tab.id}`;
                return (
                  <Link
                    key={tab.id}
                    to={targetPath}
                    data-active={isActive}
                    style={
                      {
                        '--tab-glow': isCyber
                          ? 'rgba(45, 212, 191, 0.62)'
                          : 'rgba(167, 139, 250, 0.62)',
                        '--tab-glow-bg': isCyber
                          ? 'rgba(45, 212, 191, 0.14)'
                          : 'rgba(167, 139, 250, 0.14)',
                      } as React.CSSProperties
                    }
                    className={`nav-link-underline nav-tab-glow whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-md ${
                      isActive
                        ? isCyber
                          ? 'text-teal-300'
                          : 'text-violet-300'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </nav>

            {mobileSubNav && (
              <div className="lg:hidden pb-4 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {NAV_TABS.map((tab) => {
                  const isActive = activeTab === tab.id;
                  const targetPath =
                    tab.id === 'home' ? `/clubs/${clubId}` : `/clubs/${clubId}/${tab.id}`;
                  return (
                    <Link
                      key={tab.id}
                      to={targetPath}
                      onClick={() => setMobileSubNav(false)}
                      style={
                        {
                          '--tab-glow': isCyber
                            ? 'rgba(45, 212, 191, 0.55)'
                            : 'rgba(167, 139, 250, 0.55)',
                          '--tab-glow-bg': isCyber
                            ? 'rgba(45, 212, 191, 0.14)'
                            : 'rgba(167, 139, 250, 0.14)',
                        } as React.CSSProperties
                      }
                      className={`nav-tab-glow px-3 py-2 rounded-lg text-xs font-medium ${
                        isActive ? 'bg-white text-slate-900' : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading {club.name} records...</span>
          </div>
        ) : activeTab === 'home' ? (
          <div className="space-y-10">
            {/* Real DB KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div
                className={`bg-white/95 border rounded-xl p-5 ${
                  isCyber ? 'border-sky-200/80' : 'border-violet-200/80'
                }`}
              >
                <p className="text-xs text-slate-500">Active Members</p>
                <p
                  className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                    isCyber ? 'text-[#0B1D36]' : 'text-[#1E1038]'
                  }`}
                >
                  {members.length}
                </p>
              </div>
              <div
                className={`bg-white/95 border rounded-xl p-5 ${
                  isCyber ? 'border-sky-200/80' : 'border-violet-200/80'
                }`}
              >
                <p className="text-xs text-slate-500">Total Events</p>
                <p
                  className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                    isCyber ? 'text-[#0B1D36]' : 'text-[#1E1038]'
                  }`}
                >
                  {events.length}
                </p>
              </div>
              <div
                className={`bg-white/95 border rounded-xl p-5 ${
                  isCyber ? 'border-sky-200/80' : 'border-violet-200/80'
                }`}
              >
                <p className="text-xs text-slate-500">Published Achievements</p>
                <p
                  className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                    isCyber ? 'text-[#0B1D36]' : 'text-[#1E1038]'
                  }`}
                >
                  {
                    achievements.filter(
                      (a) => a.status === 'published' && (a.approvalStatus ?? 'approved') === 'approved'
                    ).length
                  }
                </p>
              </div>
              <div
                className={`bg-white/95 border rounded-xl p-5 ${
                  isCyber ? 'border-sky-200/80' : 'border-violet-200/80'
                }`}
              >
                <p className="text-xs text-slate-500">Approved Projects</p>
                <p
                  className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                    isCyber ? 'text-[#0B1D36]' : 'text-[#1E1038]'
                  }`}
                >
                  {
                    projects.filter(
                      (p) => p.status === 'approved' && p.publicationStatus !== 'draft'
                    ).length
                  }
                </p>
              </div>
            </div>

            {/* Monthly Performer Spotlight (if approved) */}
            {latestPerformer && (
              <div
                className={`rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border ${
                  isCyber
                    ? 'cyber-dark-bg border-sky-800/70 text-white'
                    : 'aids-dark-bg border-violet-900/70 text-white'
                }`}
              >
                <div className="space-y-1">
                  <p
                    className={`text-xs font-semibold ${
                      isCyber ? 'text-teal-300' : 'text-violet-300'
                    }`}
                  >
                    Monthly Performer · {latestPerformer.monthLabel}
                  </p>
                  <h2 className="text-xl font-bold">{latestPerformer.memberName}</h2>
                  <p className="text-sm text-slate-300">
                    {latestPerformer.contributionSummary}
                  </p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className={`text-xs ${isCyber ? 'text-sky-200/80' : 'text-violet-200/80'}`}>
                    Verified Score
                  </p>
                  <p className="text-2xl font-bold font-mono tabular-nums">
                    {latestPerformer.totalPoints} pts
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Latest Announcements */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-slate-600" />
                    Latest Announcements
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate(`/clubs/${clubId}/announcements`)}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    View all
                  </button>
                </div>
                {recentAnnouncements.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">No announcements available.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {recentAnnouncements.map((a) => (
                      <div key={a.id} className="py-3">
                        <p className="text-xs text-slate-500">
                          {a.category} · {a.publishedAt}
                        </p>
                        <p className="text-sm font-medium text-slate-900 mt-0.5">{a.title}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Upcoming Events */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-slate-600" />
                    Upcoming Events
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate(`/clubs/${clubId}/events`)}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    View all
                  </button>
                </div>
                {upcomingEvents.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">No upcoming events available.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {upcomingEvents.slice(0, 4).map((ev) => (
                      <div key={ev.id} className="py-3">
                        <p className="text-xs text-slate-500">
                          {ev.eventType} · {ev.eventDate.replace('T', ' ')}
                        </p>
                        <p className="text-sm font-medium text-slate-900 mt-0.5">{ev.title}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Dynamic Recent Activities & Achievements */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-slate-600" />
                    Recent Activities
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate(`/clubs/${clubId}/timeline`)}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    Full timeline
                  </button>
                </div>
                {timeline.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    No club activities logged yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {timeline.slice(0, 4).map((t) => (
                      <div key={t.id} className="py-3">
                        <p className="text-xs text-slate-500">
                          {t.entryDate} · {t.category}
                        </p>
                        <p className="text-sm font-medium text-slate-900 mt-0.5">{t.title}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-slate-600" />
                    Recent Achievements
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate(`/clubs/${clubId}/achievements`)}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    View all
                  </button>
                </div>
                {recentAchievements.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    No achievements published yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {recentAchievements.map((ach) => (
                      <div key={ach.id} className="py-3">
                        <p className="text-xs text-slate-500">
                          {ach.category} · {ach.achievementDate}
                        </p>
                        <p className="text-sm font-medium text-slate-900 mt-0.5">
                          {ach.title}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Quick Links */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">Quick Navigation</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-medium">
                <Link
                  to={`/clubs/${clubId}/projects`}
                  className="p-3 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-between"
                >
                  <span>Projects Showcase</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
                <Link
                  to={`/clubs/${clubId}/leaderboard`}
                  className="p-3 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-between"
                >
                  <span>Leaderboard</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
                <Link
                  to={`/clubs/${clubId}/reports`}
                  className="p-3 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-between"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" /> Reports
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
                <Link
                  to={`/clubs/${clubId}/certificates`}
                  className="p-3 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-between"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" /> Certificates
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              </div>
            </div>
          </div>
        ) : activeTab === 'about' ? (
          <ClubAboutSection
            club={club}
            canEdit={canManage}
            actor={profile}
            onUpdated={(updated) => setClub(updated)}
          />
        ) : activeTab === 'achievements' ? (
          <AchievementsSection
            clubId={clubId}
            items={achievements}
            canManage={canSeniorManage}
            canUpload={canMemberUpload}
            isActiveMember={isActiveClubMember}
            emailVerified={emailVerified}
            actor={profile}
            onReload={loadClubData}
          />
        ) : activeTab === 'announcements' ? (
          <AnnouncementsSection
            clubId={clubId}
            items={announcements}
            canManage={canManage}
            actor={profile}
            onReload={loadClubData}
          />
        ) : activeTab === 'events' ? (
          <EventsSection
            clubId={clubId}
            events={events}
            myRegistrations={myRegistrations}
            canManage={canManage}
            actor={profile}
            emailVerified={emailVerified}
            onReload={loadClubData}
          />
        ) : activeTab === 'gallery' ? (
          <GallerySection
            clubId={clubId}
            images={gallery}
            canManage={canManage}
            actor={profile}
            onReload={loadClubData}
          />
        ) : activeTab === 'reports' ? (
          <ReportsSection
            clubId={clubId}
            reports={reports}
            canManage={canManage}
            actor={profile}
            onReload={loadClubData}
          />
        ) : activeTab === 'projects' ? (
          <ProjectsSection
            clubId={clubId}
            projects={projects}
            canManage={canSeniorManage}
            canUpload={canMemberUpload}
            isActiveMember={isActiveClubMember}
            actor={profile}
            emailVerified={emailVerified}
            onReload={loadClubData}
          />
        ) : activeTab === 'members' ? (
          <MembersSection members={members} />
        ) : activeTab === 'leaderboard' ? (
          <LeaderboardSection
            clubId={clubId}
            transactions={transactions}
            rules={rules}
            members={allMembers}
            performers={performers}
            canManage={canManage}
            actor={profile}
            onReload={loadClubData}
          />
        ) : activeTab === 'timeline' ? (
          <TimelineSection
            clubId={clubId}
            entries={timeline}
            canManage={canManage}
            actor={profile}
            onReload={loadClubData}
          />
        ) : activeTab === 'certificates' ? (
          <CertificatesSection
            clubId={clubId}
            clubName={club.name}
            certificates={certificates}
            members={allMembers}
            canManage={canSeniorManage}
            actor={profile}
            emailVerified={emailVerified}
            onReload={loadClubData}
          />
        ) : activeTab === 'feedback' ? (
          <FeedbackSection clubId={clubId} clubName={club.name} actor={profile} />
        ) : (
          <JoinClubSection
            clubId={clubId}
            clubName={club.name}
            actor={profile}
            emailVerified={Boolean(firebaseUser?.emailVerified)}
            existingApplication={myClubApp}
            onSubmitted={loadClubData}
          />
        )}
      </main>
    </div>
  );
}
