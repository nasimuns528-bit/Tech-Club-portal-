import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LogOut,
  Save,
  Shield,
  Award,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Eye,
  EyeOff,
  FolderGit2,
  Trophy,
  FileCheck2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';
import { SiteHeader } from '../components/layout/SiteHeader';
import { DigitalIdCard } from '../components/common/DigitalIdCard';
import { CertificateCard, CertificateEmptyState } from '../components/common/CertificateCanvas';
import { FileUploader } from '../components/common/FileUploader';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  CategoryDistributionChart,
  HorizontalBarChart,
} from '../components/common/SimpleCharts';
import { useAuth } from '../context/AuthContext';
import { CLUB_POSITIONS } from '../lib/clubDefaults';
import { getClubLabel, getRoleLabel, isAnyClubManager } from '../lib/permissions';
import {
  fetchClubs,
  fetchMyAchievements,
  fetchMyApplications,
  fetchMyCertificates,
  fetchMyEventRegistrations,
  fetchMyMemberships,
  fetchMyProjects,
  fetchScoreTransactions,
  updateOwnProfile,
} from '../services/portalService';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Achievement,
  CertificateRecord,
  ClubId,
  ClubInfo,
  ClubMembership,
  EventRegistration,
  MembershipApplication,
  ProjectSubmission,
  ScoreTransaction,
  StatusHistoryEntry,
} from '../types/portal';

export function MemberDashboardPage() {
  const {
    firebaseUser,
    profile,
    authReady,
    signOut,
    refreshProfile,
    resendVerification,
  } = useAuth();
  const navigate = useNavigate();

  const [memberships, setMemberships] = useState<ClubMembership[]>([]);
  const [applications, setApplications] = useState<MembershipApplication[]>([]);
  const [projects, setProjects] = useState<ProjectSubmission[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [registrations, setRegistrations] = useState<EventRegistration[]>([]);
  const [scores, setScores] = useState<ScoreTransaction[]>([]);
  const [clubs, setClubs] = useState<Record<ClubId, ClubInfo> | null>(null);
  const [loading, setLoading] = useState(true);
  const [trackerTab, setTrackerTab] = useState<
    'all' | 'joining' | 'projects' | 'certificates' | 'achievements'
  >('all');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [clubPosition, setClubPosition] = useState('');
  const [studentId, setStudentId] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('II Year');
  const [photoUrl, setPhotoUrl] = useState('');
  const [emailNotificationsEnabled, setEmailNotificationsEnabled] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [verifyNotice, setVerifyNotice] = useState('');

  useEffect(() => {
    if (authReady && !firebaseUser) {
      navigate('/login', { replace: true });
    }
  }, [authReady, firebaseUser, navigate]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || '');
      setContactEmail(profile.contactEmail || firebaseUser?.email || '');
      setClubPosition(profile.clubPosition || '');
      setStudentId(profile.studentId || '');
      setDepartment(profile.department || 'Computer Science and Engineering');
      setAcademicYear(profile.academicYear || 'II Year');
      setPhotoUrl(profile.photoUrl || '');
      setEmailNotificationsEnabled(profile.emailNotificationsEnabled ?? true);
    }
  }, [profile, firebaseUser?.email]);

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [mems, apps, myProjs, myAchs, certs, regs, clubMap, caScores, aiScores] =
        await Promise.all([
          fetchMyMemberships(firebaseUser.uid),
          fetchMyApplications(firebaseUser.uid),
          fetchMyProjects(firebaseUser.uid),
          fetchMyAchievements(firebaseUser.uid),
          fetchMyCertificates(firebaseUser.uid),
          fetchMyEventRegistrations(firebaseUser.uid),
          fetchClubs(),
          fetchScoreTransactions('cyber-aegis'),
          fetchScoreTransactions('ai-ds'),
        ]);
      setMemberships(mems);
      setApplications(apps);
      setProjects(myProjs);
      setAchievements(myAchs);
      setCertificates(certs);
      setRegistrations(regs);
      setClubs(clubMap);
      setScores(
        [...caScores, ...aiScores].filter((s) => s.memberUid === firebaseUser.uid)
      );
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (authReady && firebaseUser) {
      loadData();
    }
  }, [authReady, firebaseUser, loadData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingProfile(true);
    setProfileMsg('');
    try {
      await updateOwnProfile(firebaseUser.uid, {
        fullName: fullName.trim(),
        contactEmail: contactEmail.trim() || undefined,
        clubPosition: clubPosition.trim() || undefined,
        studentId: studentId.trim() || undefined,
        department: department.trim() || undefined,
        academicYear,
        photoUrl: photoUrl || undefined,
        emailNotificationsEnabled,
      });
      await refreshProfile();
      await loadData();
      setProfileMsg('Profile details, club position, and photo saved.');
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const toggleDirectoryPrivacy = async (mem: ClubMembership) => {
    try {
      await updateDoc(doc(db, 'club_memberships', mem.id), {
        showInPublicDirectory: !mem.showInPublicDirectory,
        updatedAt: serverTimestamp(),
      });
      await loadData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `club_memberships/${mem.id}`);
    }
  };

  const pointsByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tx of scores) {
      const cat = tx.category || 'Contribution';
      map[cat] = (map[cat] || 0) + tx.points;
    }
    return Object.entries(map)
      .map(([label, value]) => ({ label, value }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [scores]);

  const officialCertificates = useMemo(
    () =>
      certificates.filter(
        (c) =>
          (c.publicationStatus ?? 'published') === 'published' &&
          (c.approvalStatus ?? 'approved') === 'approved'
      ),
    [certificates]
  );

  const submittedCertificates = useMemo(
    () =>
      certificates.filter(
        (c) => c.submittedByUid === firebaseUser?.uid || c.approvalStatus !== 'approved'
      ),
    [certificates, firebaseUser?.uid]
  );

  const certificatesByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const cert of officialCertificates) {
      const cat = cert.certificateType || 'Other';
      map[cat] = (map[cat] || 0) + 1;
    }
    return Object.entries(map)
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
  }, [officialCertificates]);

  const submissionRows = useMemo(() => {
    const formatDate = (val: unknown, fallback?: string): string => {
      if (val && typeof val === 'object' && 'seconds' in val) {
        const sec = Number((val as { seconds: number }).seconds || 0);
        if (sec > 0) return new Date(sec * 1000).toISOString().slice(0, 10);
      }
      if (typeof val === 'string' && val.trim()) return val.slice(0, 10);
      return fallback || '—';
    };

    type TrackerRow = {
      key: string;
      kind: 'joining' | 'projects' | 'certificates' | 'achievements';
      kindLabel: string;
      id: string;
      clubId: ClubId;
      clubName: string;
      title: string;
      subtitle: string;
      submittedDate: string;
      status: string;
      feedback?: string;
      history?: StatusHistoryEntry[];
      actionPath: string;
      canRevise: boolean;
    };

    const rows: TrackerRow[] = [];

    for (const app of applications) {
      const pres = app.presidentApprovalStatus || 'pending';
      const fac = app.facultyApprovalStatus || 'pending';
      rows.push({
        key: `joining_${app.id}`,
        kind: 'joining',
        kindLabel: 'Joining Application',
        id: app.id,
        clubId: app.clubId,
        clubName: app.clubId === 'cyber-aegis' ? 'Cyber Aegis Club' : 'AI & DS Club',
        title: `${app.fullName} (${app.studentId})`,
        subtitle: `${app.department} · ${app.academicYear}${app.section ? ` · Sec ${app.section}` : ''} · President: ${pres} · Faculty: ${fac}`,
        submittedDate: formatDate(app.createdAt),
        status: app.status,
        feedback:
          app.reviewNotes ||
          app.presidentReviewNotes ||
          app.facultyReviewNotes ||
          undefined,
        history: app.statusHistory,
        actionPath: `/clubs/${app.clubId}/join`,
        canRevise: app.status === 'modification_required',
      });
    }

    for (const proj of projects) {
      rows.push({
        key: `projects_${proj.id}`,
        kind: 'projects',
        kindLabel: 'Project Submission',
        id: proj.id,
        clubId: proj.clubId,
        clubName: proj.clubId === 'cyber-aegis' ? 'Cyber Aegis Club' : 'AI & DS Club',
        title: proj.title,
        subtitle: `${proj.category} · ${proj.technologies.slice(0, 3).join(', ')}`,
        submittedDate: formatDate(proj.createdAt),
        status: proj.status,
        feedback: proj.reviewFeedback,
        history: proj.statusHistory,
        actionPath: `/clubs/${proj.clubId}/projects`,
        canRevise:
          proj.status === 'pending' ||
          proj.status === 'modification_required' ||
          proj.status === 'changes_requested',
      });
    }

    for (const cert of submittedCertificates) {
      rows.push({
        key: `certificates_${cert.id}`,
        kind: 'certificates',
        kindLabel: 'Certificate Submission',
        id: cert.certificateNumber || cert.id,
        clubId: cert.clubId,
        clubName: cert.clubName,
        title: cert.title,
        subtitle: `${cert.certificateType} · Issuer: ${cert.issuingOrganization || cert.signatoryName}`,
        submittedDate: formatDate(cert.issuedAt, cert.issueDate),
        status: cert.approvalStatus || (cert.publicationStatus === 'published' ? 'approved' : 'pending'),
        feedback: cert.reviewFeedback,
        history: cert.statusHistory,
        actionPath: `/clubs/${cert.clubId}/certificates`,
        canRevise:
          cert.approvalStatus === 'pending' || cert.approvalStatus === 'modification_required',
      });
    }

    for (const ach of achievements) {
      rows.push({
        key: `achievements_${ach.id}`,
        kind: 'achievements',
        kindLabel: 'Achievement Submission',
        id: ach.id,
        clubId: ach.clubId,
        clubName: ach.clubId === 'cyber-aegis' ? 'Cyber Aegis Club' : 'AI & DS Club',
        title: ach.title,
        subtitle: `${ach.category}${ach.level ? ` · ${ach.level}` : ''} · ${ach.eventName}`,
        submittedDate: ach.achievementDate || formatDate(ach.createdAt),
        status: ach.approvalStatus || (ach.status === 'published' ? 'approved' : 'pending'),
        feedback: ach.reviewFeedback,
        history: ach.statusHistory,
        actionPath: `/clubs/${ach.clubId}/achievements`,
        canRevise:
          ach.approvalStatus === 'pending' || ach.approvalStatus === 'modification_required',
      });
    }

    return rows.sort((a, b) => b.submittedDate.localeCompare(a.submittedDate));
  }, [applications, projects, submittedCertificates, achievements]);

  if (!authReady || !firebaseUser) {
    return (
      <div className="min-h-screen flex items-center justify-center portal-light-surface text-sm text-slate-600">
        <Loader2 className="w-4 h-4 animate-spin mr-2" />
        Loading session...
      </div>
    );
  }

  const isManager = isAnyClubManager(
    profile,
    firebaseUser.email,
    firebaseUser.emailVerified
  );
  const totalPoints = scores.reduce((sum, s) => sum + s.points, 0);

  return (
    <div className="min-h-screen flex flex-col portal-light-surface text-slate-900">
      <SiteHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Top User Summary */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-4">
            {profile?.photoUrl && (
              <img
                src={profile.photoUrl}
                alt={profile.fullName}
                className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
              />
            )}
            <div>
              <p className="text-xs font-semibold text-blue-700">
                {profile?.clubPosition
                  ? `${profile.clubPosition} · `
                  : ''}
                {profile ? getRoleLabel(profile.role) : 'Student / Member'} ·{' '}
                {profile ? getClubLabel(profile.assignedClub) : 'Unassigned'}
              </p>
              <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">
                {profile?.fullName || firebaseUser.displayName || firebaseUser.email}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {profile?.contactEmail || firebaseUser.email}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {isManager && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-600"
              >
                <Shield className="w-4 h-4" />
                Open Admin Console
              </Link>
            )}
            <button
              type="button"
              onClick={async () => {
                await signOut();
                navigate('/');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>

        {!firebaseUser.emailVerified && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <div>
                <p className="font-semibold">Email Verification Pending</p>
                <p className="mt-0.5">
                  Verify your email address before submitting club membership applications,
                  project submissions, or event registrations.
                </p>
                {verifyNotice && <p className="mt-1 font-medium text-emerald-800">{verifyNotice}</p>}
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  await resendVerification();
                  setVerifyNotice('Verification email sent.');
                }}
                className="px-3 py-1.5 font-semibold bg-amber-900 text-white rounded-lg"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={refreshProfile}
                className="px-3 py-1.5 font-semibold border border-amber-400 rounded-lg"
              >
                I Verified
              </button>
            </div>
          </div>
        )}

        {/* Stats Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500">Active Memberships</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {memberships.filter((m) => m.status === 'active').length}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500">Registered Events</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {registrations.length}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500">Issued Certificates</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {officialCertificates.length}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
            <p className="text-xs text-slate-500">Earned Contribution Points</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {totalPoints}
            </p>
          </div>
        </div>

        {/* Member Category Analytics */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <HorizontalBarChart
            title="Earned Points by Category"
            subtitle="Contribution score breakdown across technical club activities"
            emptyLabel="No contribution score points recorded yet."
            data={pointsByCategory}
          />
          <CategoryDistributionChart
            title="My Certificates by Category"
            subtitle="Verified certificates issued across club events and roles"
            emptyLabel="No certificates issued to your account yet."
            data={certificatesByCategory}
          />
        </section>

        {/* Digital Club IDs */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">My Digital Club Identity Cards</h2>
          {loading ? (
            <p className="text-xs text-slate-500">Loading Digital IDs...</p>
          ) : memberships.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <span>
                You do not have an approved club membership yet. Apply to join a club to
                receive your QR-verified Digital Club ID.
              </span>
              <div className="flex gap-2 shrink-0">
                <Link
                  to="/clubs/cyber-aegis/join"
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
                >
                  Apply Cyber Aegis
                </Link>
                <Link
                  to="/clubs/ai-ds/join"
                  className="px-3.5 py-2 text-xs font-semibold text-slate-900 border border-slate-300 rounded-lg"
                >
                  Apply AI &amp; DS
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {memberships.map((mem) => (
                <div key={mem.id} className="space-y-2.5">
                  <DigitalIdCard
                    membership={mem}
                    clubLogoUrl={clubs?.[mem.clubId]?.logoUrl}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => toggleDirectoryPrivacy(mem)}
                      className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900"
                    >
                      {mem.showInPublicDirectory ? (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          Listed in public Members Directory (click to hide)
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          Hidden from public Members Directory (click to show)
                        </>
                      )}
                    </button>
                    {mem.status === 'active' && (
                      <div className="flex items-center gap-2 text-xs">
                        <Link
                          to={`/clubs/${mem.clubId}/achievements`}
                          className="px-2.5 py-1 font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100"
                        >
                          Upload Achievement
                        </Link>
                        <Link
                          to={`/clubs/${mem.clubId}/projects`}
                          className="px-2.5 py-1 font-semibold text-violet-700 bg-violet-50 border border-violet-200 rounded-md hover:bg-violet-100"
                        >
                          Submit Project
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Applications & Event Registrations */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Membership Applications
            </h2>
            {applications.length === 0 ? (
              <p className="text-xs text-slate-500">No applications submitted yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {applications.map((app) => {
                  const presStatus = app.presidentApprovalStatus || 'pending';
                  const facStatus = app.facultyApprovalStatus || 'pending';
                  return (
                    <div key={app.id} className="py-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {app.clubId === 'cyber-aegis' ? 'Cyber Aegis Club' : 'AI & DS Club'}
                          </p>
                          <p className="text-xs text-slate-500">
                            Student ID: {app.studentId} · {app.academicYear}
                            {app.section ? ` · Sec ${app.section}` : ''}
                          </p>
                        </div>
                        <StatusBadge status={app.status} />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                          <span className="text-slate-500 block">1. Club President Approval</span>
                          <span
                            className={`font-semibold capitalize ${
                              presStatus === 'approved'
                                ? 'text-emerald-700'
                                : presStatus === 'rejected'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {presStatus}
                            {app.presidentReviewerName ? ` · ${app.presidentReviewerName}` : ''}
                          </span>
                          {app.presidentReviewNotes && (
                            <p className="text-slate-500 mt-0.5">{app.presidentReviewNotes}</p>
                          )}
                        </div>
                        <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                          <span className="text-slate-500 block">2. Faculty Coordinator Approval</span>
                          <span
                            className={`font-semibold capitalize ${
                              facStatus === 'approved'
                                ? 'text-emerald-700'
                                : facStatus === 'rejected'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {facStatus}
                            {app.facultyReviewerName ? ` · ${app.facultyReviewerName}` : ''}
                          </span>
                          {app.facultyReviewNotes && (
                            <p className="text-slate-500 mt-0.5">{app.facultyReviewNotes}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-600" />
              My Event Registrations
            </h2>
            {registrations.length === 0 ? (
              <p className="text-xs text-slate-500">No event registrations yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {registrations.map((reg) => (
                  <div key={reg.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-slate-900">
                        {reg.clubId === 'cyber-aegis' ? 'Cyber Aegis' : 'AI & DS'} Event
                      </p>
                      <p className="text-xs font-mono text-slate-500">{reg.eventId}</p>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700 capitalize">
                      {reg.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Unified Submissions & Approval Tracker */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-blue-700" />
                My Submissions &amp; Approval Tracker
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Track real-time approval status, reviewer notes, and revision requests across
                Joining, Projects, Certifications, and Achievements.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'All', submissionRows.length],
                  ['joining', 'Joining', applications.length],
                  ['projects', 'Projects', projects.length],
                  ['certificates', 'Certifications', submittedCertificates.length],
                  ['achievements', 'Achievements', achievements.length],
                ] as const
              ).map(([id, label, count]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTrackerTab(id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                    trackerTab === id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {label}{' '}
                  <span className="font-mono tabular-nums text-[11px] opacity-80">
                    ({count})
                  </span>
                </button>
              ))}
            </div>
          </div>

          {(() => {
            const visibleRows = submissionRows.filter(
              (r) => trackerTab === 'all' || r.kind === trackerTab
            );
            if (visibleRows.length === 0) {
              return (
                <p className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-lg">
                  No submissions found in this category yet. Use your club portals to submit
                  projects, certifications, achievements, or membership applications.
                </p>
              );
            }
            return (
              <div className="divide-y divide-slate-100">
                {visibleRows.map((row) => {
                  const isExpanded = expandedHistoryId === row.key;
                  const KindIcon =
                    row.kind === 'projects'
                      ? FolderGit2
                      : row.kind === 'achievements'
                      ? Trophy
                      : row.kind === 'certificates'
                      ? Award
                      : Shield;
                  return (
                    <div key={row.key} className="py-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                              <KindIcon className="w-3.5 h-3.5 text-blue-700" />
                              {row.kindLabel}
                            </span>
                            <span>·</span>
                            <span>{row.clubName}</span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">{row.id}</span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">{row.submittedDate}</span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900">{row.title}</p>
                          <p className="text-xs text-slate-500">{row.subtitle}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <StatusBadge status={row.status} />
                          <Link
                            to={row.actionPath}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                              row.canRevise
                                ? 'bg-amber-600 text-white border-amber-600 hover:bg-amber-700'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {row.status === 'modification_required' ||
                            row.status === 'changes_requested'
                              ? 'Edit & Resubmit'
                              : row.canRevise
                              ? 'Edit Submission'
                              : 'Open Section'}
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                      </div>

                      {row.feedback && (
                        <div
                          className={`px-3 py-2 rounded-lg text-xs border ${
                            row.status === 'rejected'
                              ? 'bg-red-50 border-red-200 text-red-900'
                              : row.status === 'approved' || row.status === 'published'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          <span className="font-semibold">Reviewer Note: </span>
                          {row.feedback}
                        </div>
                      )}

                      {row.history && row.history.length > 0 && (
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedHistoryId(isExpanded ? null : row.key)
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                            Status History ({row.history.length})
                          </button>
                          {isExpanded && (
                            <div className="mt-2 space-y-1.5 pl-3 border-l border-slate-200 text-xs">
                              {row.history.map((h, i) => (
                                <div
                                  key={`${h.timestamp}-${i}`}
                                  className="flex flex-wrap items-center justify-between gap-2 text-slate-600"
                                >
                                  <div>
                                    <span className="font-semibold text-slate-800 capitalize">
                                      {h.status.replace(/_/g, ' ')}
                                    </span>{' '}
                                    by {h.actorName}
                                    {h.note ? ` — ${h.note}` : ''}
                                  </div>
                                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                    {h.timestamp.slice(0, 16).replace('T', ' ')}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </section>

        {/* My Certificates */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-slate-700" />
            My Official &amp; Approved Certificates
          </h2>
          {officialCertificates.length === 0 ? (
            <CertificateEmptyState />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {officialCertificates.map((cert) => (
                <CertificateCard key={cert.id} certificate={cert} />
              ))}
            </div>
          )}
        </section>

        {/* Profile Management (Strictly non-privileged fields) */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Personal Information, Club Position &amp; Photo
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Club members can update their personal details, contact email, club position, and
              photo here, and upload achievements or projects through their club portal. Club
              settings, member approvals, and content removal remain exclusively under Club Admin
              control.
            </p>
          </div>

          {profileMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{profileMsg}</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4 max-w-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Contact / Personal Email
                </label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="name@gitamw.edu.in"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Position in the Club
                </label>
                <select
                  value={clubPosition}
                  onChange={(e) => setClubPosition(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Select club position</option>
                  {CLUB_POSITIONS.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Student ID
                </label>
                <input
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Department
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Academic Year
                </label>
                <select
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option>I Year</option>
                  <option>II Year</option>
                  <option>III Year</option>
                  <option>IV Year</option>
                </select>
              </div>
            </div>

            <FileUploader
              bucket="profiles"
              label="Profile Photograph (for Club Profile & Digital ID)"
              currentUrl={photoUrl}
              onUploaded={(res) => setPhotoUrl(res.url)}
              onClear={() => setPhotoUrl('')}
            />

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={emailNotificationsEnabled}
                onChange={(e) => setEmailNotificationsEnabled(e.target.checked)}
              />
              Receive transactional club email notifications (when email service is enabled)
            </label>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              <Save className="w-3.5 h-3.5" />
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
