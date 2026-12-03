import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderGit2,
  Image as ImageIcon,
  MessageSquareWarning,
  Plus,
  RotateCcw,
  Search,
  Trophy,
  X,
} from 'lucide-react';
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_LEVELS,
  CERTIFICATE_TYPES,
  GALLERY_CATEGORIES,
  PROJECT_CATEGORIES,
} from '../../lib/clubDefaults';
import { isSafeUrl } from '../../lib/firebase';
import { isSeniorClubAdmin } from '../../lib/permissions';
import {
  addGalleryImage,
  createAchievement,
  deleteAchievement,
  deleteCertificate,
  deleteGalleryImage,
  deleteProject,
  issueCertificate,
  reviewProject,
  revokeCertificate,
  sendTransactionalEmail,
  submitProject,
  updateAchievement,
  updateCertificate,
  updateGalleryImage,
  updateProject,
} from '../../services/portalService';
import {
  Achievement,
  AchievementLevel,
  CertificateRecord,
  ClubId,
  ClubInfo,
  ClubMembership,
  GalleryImage,
  ProjectStatus,
  ProjectSubmission,
  UserProfile,
} from '../../types/portal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { FileUploader, MultiImageUploader } from '../common/FileUploader';
import { SafeImage } from '../common/SafeImage';

export type ContentSubTab = 'certificates' | 'projects' | 'achievements' | 'gallery';

interface ContentManagementModuleProps {
  clubs: Record<ClubId, ClubInfo>;
  allowedClubs: ClubId[];
  scopeFilter: 'all' | ClubId;
  members: ClubMembership[];
  certificates: CertificateRecord[];
  projects: ProjectSubmission[];
  achievements: Achievement[];
  gallery: GalleryImage[];
  actorProfile: UserProfile;
  firebaseEmail?: string | null;
  emailVerified?: boolean;
  onReload: () => Promise<void>;
  onBanner: (msg: { type: 'ok' | 'err'; text: string } | null) => void;
  initialSubTab?: ContentSubTab;
}

const PAGE_SIZE = 10;

function formatDateCell(ts: unknown, fallback?: string): string {
  if (ts && typeof ts === 'object' && 'seconds' in ts) {
    const sec = Number((ts as { seconds: number }).seconds || 0);
    if (sec > 0) {
      return new Date(sec * 1000).toISOString().slice(0, 10);
    }
  }
  if (typeof ts === 'string' && ts.trim()) {
    return ts.slice(0, 10);
  }
  return fallback || '—';
}

function getTimestampSeconds(ts: unknown, fallbackDate?: string): number {
  if (ts && typeof ts === 'object' && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds || 0);
  }
  if (fallbackDate) {
    const ms = Date.parse(fallbackDate);
    return Number.isNaN(ms) ? 0 : Math.floor(ms / 1000);
  }
  return 0;
}

export function ContentManagementModule({
  clubs,
  allowedClubs,
  scopeFilter,
  members,
  certificates,
  projects,
  achievements,
  gallery,
  actorProfile,
  firebaseEmail,
  emailVerified,
  onReload,
  onBanner,
  initialSubTab = 'certificates',
}: ContentManagementModuleProps) {
  const hasSeniorAccess = useMemo(
    () =>
      allowedClubs.some((cid) =>
        isSeniorClubAdmin(actorProfile, cid, firebaseEmail, emailVerified)
      ),
    [allowedClubs, actorProfile, firebaseEmail, emailVerified]
  );

  const [subTab, setSubTab] = useState<ContentSubTab>(
    hasSeniorAccess ? initialSubTab : 'gallery'
  );

  useEffect(() => {
    setSubTab(hasSeniorAccess ? initialSubTab : 'gallery');
  }, [initialSubTab, hasSeniorAccess]);

  // Shared toolbar state
  const [search, setSearch] = useState('');
  const [clubFilter, setClubFilter] = useState<'all' | ClubId>('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [yearFilter, setYearFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [subTab, search, clubFilter, categoryFilter, statusFilter, yearFilter, sortBy, scopeFilter]);

  useEffect(() => {
    setCategoryFilter('All');
    setStatusFilter('All');
    setYearFilter('All');
    setSearch('');
  }, [subTab]);

  // Real DB KPI metrics
  const kpis = useMemo(() => {
    const draftCerts = certificates.filter((c) => c.publicationStatus === 'draft').length;
    const draftAch = achievements.filter((a) => a.status === 'draft').length;
    const draftGal = gallery.filter((g) => g.status === 'draft').length;
    const pendingProjects = projects.filter(
      (p) => p.status === 'pending' || p.status === 'changes_requested'
    ).length;

    return {
      totalCertificates: certificates.length,
      totalProjects: projects.length,
      publishedProjects: projects.filter((p) => p.status === 'approved').length,
      pendingProjects,
      totalAchievements: achievements.length,
      totalGallery: gallery.length,
      pendingApprovals: pendingProjects + draftCerts + draftAch + draftGal,
    };
  }, [certificates, projects, achievements, gallery]);

  // Delete & action confirmation state
  const [deleteConfirm, setDeleteConfirm] = useState<{
    kind: ContentSubTab;
    id: string;
    clubId: ClubId;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Revoke certificate modal
  const [revokeTarget, setRevokeTarget] = useState<CertificateRecord | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  // Project changes-requested feedback modal
  const [changesTarget, setChangesTarget] = useState<ProjectSubmission | null>(null);
  const [changesFeedback, setChangesFeedback] = useState('');

  // View details modal state
  const [viewCert, setViewCert] = useState<CertificateRecord | null>(null);
  const [viewProject, setViewProject] = useState<ProjectSubmission | null>(null);
  const [viewAch, setViewAch] = useState<Achievement | null>(null);
  const [viewAchPhotoIdx, setViewAchPhotoIdx] = useState(0);
  const [viewGallery, setViewGallery] = useState<GalleryImage | null>(null);

  // Add/Edit Certificate Form State
  const [certFormOpen, setCertFormOpen] = useState(false);
  const [editingCert, setEditingCert] = useState<CertificateRecord | null>(null);
  const [certClub, setCertClub] = useState<ClubId>(allowedClubs[0] || 'cyber-aegis');
  const [certRecipientUid, setCertRecipientUid] = useState('');
  const [certRecipientName, setCertRecipientName] = useState('');
  const [certRecipientStudentId, setCertRecipientStudentId] = useState('');
  const [certRecipientEmail, setCertRecipientEmail] = useState('');
  const [certType, setCertType] = useState(CERTIFICATE_TYPES[0]);
  const [certTitle, setCertTitle] = useState('');
  const [certEventName, setCertEventName] = useState('');
  const [certIssueDate, setCertIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [certDescription, setCertDescription] = useState('');
  const [certFileUrl, setCertFileUrl] = useState('');
  const [certFileName, setCertFileName] = useState('');
  const [certSignatoryName, setCertSignatoryName] = useState(actorProfile.fullName);
  const [certSignatoryDesig, setCertSignatoryDesig] = useState('Faculty Coordinator — Dept. of CSE');
  const [certPubStatus, setCertPubStatus] = useState<'published' | 'draft'>('published');

  // Add/Edit Project Form State
  const [projFormOpen, setProjFormOpen] = useState(false);
  const [editingProj, setEditingProj] = useState<ProjectSubmission | null>(null);
  const [projClub, setProjClub] = useState<ClubId>(allowedClubs[0] || 'cyber-aegis');
  const [projTitle, setProjTitle] = useState('');
  const [projCategory, setProjCategory] = useState(PROJECT_CATEGORIES[0]);
  const [projLeader, setProjLeader] = useState('');
  const [projMentor, setProjMentor] = useState('');
  const [projProblem, setProjProblem] = useState('');
  const [projSolution, setProjSolution] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projTech, setProjTech] = useState('');
  const [projTeam, setProjTeam] = useState('');
  const [projGithub, setProjGithub] = useState('');
  const [projLive, setProjLive] = useState('');
  const [projUrl, setProjUrl] = useState('');
  const [projDemo, setProjDemo] = useState('');
  const [projImageUrl, setProjImageUrl] = useState('');
  const [projReportUrl, setProjReportUrl] = useState('');
  const [projReportName, setProjReportName] = useState('');
  const [projStatus, setProjStatus] = useState<ProjectStatus>('approved');
  const [projFeedback, setProjFeedback] = useState('');

  // Add/Edit Achievement Form State
  const [achFormOpen, setAchFormOpen] = useState(false);
  const [editingAch, setEditingAch] = useState<Achievement | null>(null);
  const [achClub, setAchClub] = useState<ClubId>(allowedClubs[0] || 'cyber-aegis');
  const [achTitle, setAchTitle] = useState('');
  const [achCategory, setAchCategory] = useState(ACHIEVEMENT_CATEGORIES[0]);
  const [achLevel, setAchLevel] = useState<AchievementLevel>('College');
  const [achEventName, setAchEventName] = useState('');
  const [achDate, setAchDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [achTeam, setAchTeam] = useState('');
  const [achRecognition, setAchRecognition] = useState('');
  const [achDesc, setAchDesc] = useState('');
  const [achImageUrls, setAchImageUrls] = useState<string[]>([]);
  const [achCertUrl, setAchCertUrl] = useState('');
  const [achStatus, setAchStatus] = useState<'published' | 'draft'>('published');

  // Add/Edit Gallery Form State
  const [galFormOpen, setGalFormOpen] = useState(false);
  const [editingGal, setEditingGal] = useState<GalleryImage | null>(null);
  const [galClub, setGalClub] = useState<ClubId>(allowedClubs[0] || 'cyber-aegis');
  const [galTitle, setGalTitle] = useState('');
  const [galCategory, setGalCategory] = useState(GALLERY_CATEGORIES[0]);
  const [galEventName, setGalEventName] = useState('');
  const [galEventDate, setGalEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [galCaption, setGalCaption] = useState('');
  const [galDesc, setGalDesc] = useState('');
  const [galStatus, setGalStatus] = useState<'published' | 'draft'>('published');
  const [galImageUrls, setGalImageUrls] = useState<string[]>([]);
  const [galSingleUrl, setGalSingleUrl] = useState('');

  const [saving, setSaving] = useState(false);

  const defaultClub = (scopeFilter !== 'all' ? scopeFilter : allowedClubs[0]) || 'cyber-aegis';

  // --- FORM RESET & OPEN HELPERS ---
  const openNewCert = () => {
    setEditingCert(null);
    setCertClub(defaultClub);
    setCertRecipientUid('');
    setCertRecipientName('');
    setCertRecipientStudentId('');
    setCertRecipientEmail('');
    setCertType(CERTIFICATE_TYPES[0]);
    setCertTitle('');
    setCertEventName('');
    setCertIssueDate(new Date().toISOString().slice(0, 10));
    setCertDescription('');
    setCertFileUrl('');
    setCertFileName('');
    setCertSignatoryName(actorProfile.fullName);
    setCertSignatoryDesig('Faculty Coordinator — Dept. of CSE');
    setCertPubStatus('published');
    setCertFormOpen(true);
  };

  const openEditCert = (cert: CertificateRecord) => {
    setEditingCert(cert);
    setCertClub(cert.clubId);
    setCertRecipientUid(cert.recipientUid || '');
    setCertRecipientName(cert.recipientName);
    setCertRecipientStudentId(cert.recipientStudentId || '');
    setCertRecipientEmail('');
    setCertType(cert.certificateType);
    setCertTitle(cert.title);
    setCertEventName(cert.eventName);
    setCertIssueDate(cert.issueDate);
    setCertDescription(cert.description || '');
    setCertFileUrl(cert.fileUrl || '');
    setCertFileName(cert.fileName || '');
    setCertSignatoryName(cert.signatoryName);
    setCertSignatoryDesig(cert.signatoryDesignation);
    setCertPubStatus(cert.publicationStatus || 'published');
    setCertFormOpen(true);
  };

  const openNewProject = () => {
    setEditingProj(null);
    setProjClub(defaultClub);
    setProjTitle('');
    setProjCategory(PROJECT_CATEGORIES[0]);
    setProjLeader('');
    setProjMentor('');
    setProjProblem('');
    setProjSolution('');
    setProjDesc('');
    setProjTech('');
    setProjTeam('');
    setProjGithub('');
    setProjLive('');
    setProjUrl('');
    setProjDemo('');
    setProjImageUrl('');
    setProjReportUrl('');
    setProjReportName('');
    setProjStatus('approved');
    setProjFeedback('');
    setProjFormOpen(true);
  };

  const openEditProject = (proj: ProjectSubmission) => {
    setEditingProj(proj);
    setProjClub(proj.clubId);
    setProjTitle(proj.title);
    setProjCategory(proj.category);
    setProjLeader(proj.projectLeader || '');
    setProjMentor(proj.mentorName || '');
    setProjProblem(proj.problemStatement || '');
    setProjSolution(proj.proposedSolution || '');
    setProjDesc(proj.description);
    setProjTech(proj.technologies.join(', '));
    setProjTeam(proj.teamMembers.join(', '));
    setProjGithub(proj.githubUrl || '');
    setProjLive(proj.liveUrl || '');
    setProjUrl(proj.projectUrl || '');
    setProjDemo(proj.demoVideoUrl || '');
    setProjImageUrl(proj.imageUrl || '');
    setProjReportUrl(proj.reportUrl || '');
    setProjReportName(proj.reportName || '');
    setProjStatus(proj.status);
    setProjFeedback(proj.reviewFeedback || '');
    setProjFormOpen(true);
  };

  const openNewAch = () => {
    setEditingAch(null);
    setAchClub(defaultClub);
    setAchTitle('');
    setAchCategory(ACHIEVEMENT_CATEGORIES[0]);
    setAchLevel('College');
    setAchEventName('');
    setAchDate(new Date().toISOString().slice(0, 10));
    setAchTeam('');
    setAchRecognition('');
    setAchDesc('');
    setAchImageUrls([]);
    setAchCertUrl('');
    setAchStatus('published');
    setAchFormOpen(true);
  };

  const openEditAch = (ach: Achievement) => {
    setEditingAch(ach);
    setAchClub(ach.clubId);
    setAchTitle(ach.title);
    setAchCategory(ach.category);
    setAchLevel(ach.level || 'College');
    setAchEventName(ach.eventName);
    setAchDate(ach.achievementDate);
    setAchTeam((ach.teamMembers || []).join(', '));
    setAchRecognition(ach.recognitionDetails || '');
    setAchDesc(ach.description);
    setAchImageUrls(
      ach.imageUrls && ach.imageUrls.length > 0
        ? ach.imageUrls
        : ach.imageUrl
        ? [ach.imageUrl]
        : []
    );
    setAchCertUrl(ach.certificateUrl || '');
    setAchStatus(ach.status);
    setAchFormOpen(true);
  };

  const openNewGal = () => {
    setEditingGal(null);
    setGalClub(defaultClub);
    setGalTitle('');
    setGalCategory(GALLERY_CATEGORIES[0]);
    setGalEventName('');
    setGalEventDate(new Date().toISOString().slice(0, 10));
    setGalCaption('');
    setGalDesc('');
    setGalStatus('published');
    setGalImageUrls([]);
    setGalSingleUrl('');
    setGalFormOpen(true);
  };

  const openEditGal = (img: GalleryImage) => {
    setEditingGal(img);
    setGalClub(img.clubId);
    setGalTitle(img.title);
    setGalCategory(img.category);
    setGalEventName(img.eventName || '');
    setGalEventDate(img.eventDate || img.uploadDate);
    setGalCaption(img.caption || '');
    setGalDesc(img.description || '');
    setGalStatus(img.status || 'published');
    setGalSingleUrl(img.imageUrl);
    setGalImageUrls([]);
    setGalFormOpen(true);
  };

  // --- SUBMIT HANDLERS ---
  const handleSaveCert = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onBanner(null);
    try {
      if (editingCert) {
        await updateCertificate(
          editingCert,
          {
            certificateType: certType,
            recipientUid: certRecipientUid || undefined,
            recipientName: certRecipientName.trim(),
            recipientStudentId: certRecipientStudentId.trim() || undefined,
            title: certTitle.trim(),
            description: certDescription.trim() || undefined,
            eventName: certEventName.trim(),
            issueDate: certIssueDate,
            fileUrl: certFileUrl || undefined,
            fileName: certFileName || undefined,
            signatoryName: certSignatoryName.trim() || actorProfile.fullName,
            signatoryDesignation: certSignatoryDesig.trim(),
            publicationStatus: certPubStatus,
          },
          actorProfile
        );
        onBanner({
          type: 'ok',
          text: `Certificate ${editingCert.certificateNumber} updated.`,
        });
      } else {
        const issued = await issueCertificate(
          {
            clubId: certClub,
            clubName: clubs[certClub].name,
            certificateType: certType,
            recipientUid: certRecipientUid || undefined,
            recipientName: certRecipientName.trim(),
            recipientStudentId: certRecipientStudentId.trim() || undefined,
            title: certTitle.trim(),
            description: certDescription.trim() || undefined,
            eventName: certEventName.trim(),
            issueDate: certIssueDate,
            fileUrl: certFileUrl || undefined,
            fileName: certFileName || undefined,
            signatoryName: certSignatoryName.trim() || actorProfile.fullName,
            signatoryDesignation: certSignatoryDesig.trim(),
            publicationStatus: certPubStatus,
            issuedByUid: actorProfile.uid,
          },
          actorProfile
        );
        if (certRecipientEmail.trim() && certPubStatus === 'published') {
          await sendTransactionalEmail({
            clubId: certClub,
            clubName: clubs[certClub].name,
            category: 'Certificates',
            recipientEmail: certRecipientEmail.trim(),
            subject: `Certificate Issued: ${certTitle.trim()} (${issued.certificateNumber})`,
            text: `Congratulations ${certRecipientName.trim()},\n\nYour certificate "${certTitle.trim()}" (${issued.certificateNumber}) has been issued by ${clubs[certClub].name}.\n\nVerify online at: ${window.location.origin}/verify/certificate/${issued.certificateNumber}`,
            dedupKey: `cert_${issued.certificateNumber}`,
            sentByUid: actorProfile.uid,
          });
        }
        onBanner({
          type: 'ok',
          text: `Certificate ${issued.certificateNumber} saved (${certPubStatus}).`,
        });
      }
      setCertFormOpen(false);
      await onReload();
    } catch (err) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save certificate.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const techs = projTech
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const team = projTeam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (projDesc.trim().length < 5 || techs.length === 0 || team.length === 0) {
      onBanner({
        type: 'err',
        text: 'Project requires a description (5+ characters), at least one technology, and one team member.',
      });
      return;
    }

    setSaving(true);
    onBanner(null);
    try {
      if (editingProj) {
        await updateProject(
          editingProj,
          {
            title: projTitle.trim(),
            category: projCategory,
            projectLeader: projLeader.trim(),
            mentorName: projMentor.trim(),
            problemStatement: projProblem.trim(),
            proposedSolution: projSolution.trim(),
            description: projDesc.trim(),
            technologies: techs,
            teamMembers: team,
            githubUrl: projGithub.trim(),
            liveUrl: projLive.trim(),
            projectUrl: projUrl.trim(),
            demoVideoUrl: projDemo.trim(),
            imageUrl: projImageUrl.trim(),
            reportUrl: projReportUrl.trim(),
            reportName: projReportName.trim(),
            status: projStatus,
            reviewFeedback: projFeedback.trim(),
          },
          actorProfile
        );
        onBanner({ type: 'ok', text: `Updated project "${projTitle.trim()}".` });
      } else {
        await submitProject({
          clubId: projClub,
          title: projTitle.trim(),
          category: projCategory,
          projectLeader: projLeader.trim() || undefined,
          mentorName: projMentor.trim() || undefined,
          problemStatement: projProblem.trim() || undefined,
          proposedSolution: projSolution.trim() || undefined,
          description: projDesc.trim(),
          technologies: techs,
          teamMembers: team,
          githubUrl: projGithub.trim() || undefined,
          liveUrl: projLive.trim() || undefined,
          projectUrl: projUrl.trim() || undefined,
          demoVideoUrl: projDemo.trim() || undefined,
          imageUrl: projImageUrl || undefined,
          reportUrl: projReportUrl || undefined,
          reportName: projReportName || undefined,
          status: projStatus,
          reviewFeedback: projFeedback.trim() || undefined,
          submittedByUid: actorProfile.uid,
          submittedByName: actorProfile.fullName,
        });
        onBanner({ type: 'ok', text: `Added project "${projTitle.trim()}".` });
      }
      setProjFormOpen(false);
      await onReload();
    } catch (err) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save project.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onBanner(null);
    const teamList = achTeam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      if (editingAch) {
        await updateAchievement(
          editingAch.id,
          {
            clubId: editingAch.clubId,
            title: achTitle.trim(),
            category: achCategory,
            level: achLevel,
            eventName: achEventName.trim(),
            achievementDate: achDate,
            teamMembers: teamList.length > 0 ? teamList : undefined,
            recognitionDetails: achRecognition.trim() || undefined,
            description: achDesc.trim(),
            imageUrls: achImageUrls.length > 0 ? achImageUrls : undefined,
            imageUrl: achImageUrls[0] || undefined,
            certificateUrl: achCertUrl || undefined,
            status: achStatus,
          },
          actorProfile
        );
        onBanner({ type: 'ok', text: `Updated achievement "${achTitle.trim()}".` });
      } else {
        await createAchievement(
          {
            clubId: achClub,
            title: achTitle.trim(),
            category: achCategory,
            level: achLevel,
            eventName: achEventName.trim(),
            achievementDate: achDate,
            teamMembers: teamList.length > 0 ? teamList : undefined,
            recognitionDetails: achRecognition.trim() || undefined,
            description: achDesc.trim(),
            imageUrls: achImageUrls.length > 0 ? achImageUrls : undefined,
            imageUrl: achImageUrls[0] || undefined,
            certificateUrl: achCertUrl || undefined,
            status: achStatus,
            createdBy: actorProfile.uid,
          },
          actorProfile
        );
        onBanner({ type: 'ok', text: `Created achievement "${achTitle.trim()}".` });
      }
      setAchFormOpen(false);
      await onReload();
    } catch (err) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save achievement.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onBanner(null);
    const today = new Date().toISOString().slice(0, 10);
    try {
      if (editingGal) {
        if (!galSingleUrl) {
          onBanner({ type: 'err', text: 'Please upload or keep a valid photograph.' });
          setSaving(false);
          return;
        }
        await updateGalleryImage(
          editingGal,
          {
            title: galTitle.trim(),
            category: galCategory,
            eventName: galEventName.trim() || undefined,
            eventDate: galEventDate || undefined,
            caption: galCaption.trim() || undefined,
            description: galDesc.trim() || undefined,
            imageUrl: galSingleUrl,
            status: galStatus,
          },
          actorProfile
        );
        onBanner({ type: 'ok', text: `Updated photograph "${galTitle.trim()}".` });
      } else {
        if (galImageUrls.length === 0) {
          onBanner({ type: 'err', text: 'Please upload at least one photograph.' });
          setSaving(false);
          return;
        }
        const total = galImageUrls.length;
        for (let i = 0; i < total; i += 1) {
          const itemTitle = total > 1 ? `${galTitle.trim()} #${i + 1}` : galTitle.trim();
          await addGalleryImage(
            {
              clubId: galClub,
              title: itemTitle,
              category: galCategory,
              eventName: galEventName.trim() || undefined,
              eventDate: galEventDate || undefined,
              caption: galCaption.trim() || undefined,
              description: galDesc.trim() || undefined,
              imageUrl: galImageUrls[i],
              uploadDate: today,
              status: galStatus,
              uploadedBy: actorProfile.uid,
            },
            actorProfile
          );
        }
        onBanner({
          type: 'ok',
          text: `Uploaded ${total} gallery photograph${total > 1 ? 's' : ''}.`,
        });
      }
      setGalFormOpen(false);
      await onReload();
    } catch (err) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save gallery photographs.',
      });
    } finally {
      setSaving(false);
    }
  };

  // --- FILTERED & SORTED LISTS ---
  const yearOptions = useMemo(() => {
    const yrs = new Set<string>();
    if (subTab === 'certificates') {
      certificates.forEach((c) => yrs.add(c.issueDate.slice(0, 4)));
    } else if (subTab === 'projects') {
      projects.forEach((p) => {
        const d = formatDateCell(p.createdAt);
        if (d !== '—') yrs.add(d.slice(0, 4));
      });
    } else if (subTab === 'achievements') {
      achievements.forEach((a) => yrs.add(a.achievementDate.slice(0, 4)));
    } else {
      gallery.forEach((g) => yrs.add((g.eventDate || g.uploadDate).slice(0, 4)));
    }
    return ['All', ...Array.from(yrs).filter(Boolean).sort().reverse()];
  }, [subTab, certificates, projects, achievements, gallery]);

  const filteredCerts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = certificates.filter((c) => {
      if (clubFilter !== 'all' && c.clubId !== clubFilter) return false;
      if (categoryFilter !== 'All' && c.certificateType !== categoryFilter) return false;
      if (statusFilter === 'published' && c.publicationStatus === 'draft') return false;
      if (statusFilter === 'draft' && c.publicationStatus !== 'draft') return false;
      if (statusFilter === 'valid' && c.status !== 'valid') return false;
      if (statusFilter === 'revoked' && c.status !== 'revoked') return false;
      if (yearFilter !== 'All' && !c.issueDate.startsWith(yearFilter)) return false;
      if (
        q &&
        !`${c.certificateNumber} ${c.title} ${c.recipientName} ${c.recipientStudentId || ''} ${c.eventName}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return a.issueDate.localeCompare(b.issueDate);
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return b.issueDate.localeCompare(a.issueDate);
    });
  }, [certificates, search, clubFilter, categoryFilter, statusFilter, yearFilter, sortBy]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (clubFilter !== 'all' && p.clubId !== clubFilter) return false;
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (yearFilter !== 'All' && !formatDateCell(p.createdAt).startsWith(yearFilter)) return false;
      if (
        q &&
        !`${p.title} ${p.category} ${p.submittedByName} ${p.projectLeader || ''} ${p.technologies.join(' ')} ${p.teamMembers.join(' ')}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') {
        return getTimestampSeconds(a.createdAt) - getTimestampSeconds(b.createdAt);
      }
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return getTimestampSeconds(b.createdAt) - getTimestampSeconds(a.createdAt);
    });
  }, [projects, search, clubFilter, categoryFilter, statusFilter, yearFilter, sortBy]);

  const filteredAchievements = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = achievements.filter((a) => {
      if (clubFilter !== 'all' && a.clubId !== clubFilter) return false;
      if (categoryFilter !== 'All' && a.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (yearFilter !== 'All' && !a.achievementDate.startsWith(yearFilter)) return false;
      if (
        q &&
        !`${a.title} ${a.eventName} ${a.category} ${a.level || ''} ${(a.teamMembers || []).join(' ')}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return a.achievementDate.localeCompare(b.achievementDate);
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return b.achievementDate.localeCompare(a.achievementDate);
    });
  }, [achievements, search, clubFilter, categoryFilter, statusFilter, yearFilter, sortBy]);

  const filteredGallery = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = gallery.filter((g) => {
      if (clubFilter !== 'all' && g.clubId !== clubFilter) return false;
      if (categoryFilter !== 'All' && g.category !== categoryFilter) return false;
      const gStatus = g.status || 'published';
      if (statusFilter !== 'All' && gStatus !== statusFilter) return false;
      if (yearFilter !== 'All' && !(g.eventDate || g.uploadDate).startsWith(yearFilter)) return false;
      if (
        q &&
        !`${g.title} ${g.category} ${g.eventName || ''} ${g.caption || ''} ${g.description || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      const da = a.eventDate || a.uploadDate;
      const db = b.eventDate || b.uploadDate;
      if (sortBy === 'oldest') return da.localeCompare(db);
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return db.localeCompare(da);
    });
  }, [gallery, search, clubFilter, categoryFilter, statusFilter, yearFilter, sortBy]);

  const activeListLength =
    subTab === 'certificates'
      ? filteredCerts.length
      : subTab === 'projects'
      ? filteredProjects.length
      : subTab === 'achievements'
      ? filteredAchievements.length
      : filteredGallery.length;

  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;

  const pagedCerts = filteredCerts.slice(startIdx, startIdx + PAGE_SIZE);
  const pagedProjects = filteredProjects.slice(startIdx, startIdx + PAGE_SIZE);
  const pagedAchievements = filteredAchievements.slice(startIdx, startIdx + PAGE_SIZE);
  const pagedGallery = filteredGallery.slice(startIdx, startIdx + PAGE_SIZE);

  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    onBanner(null);
    try {
      if (deleteConfirm.kind === 'certificates') {
        await deleteCertificate(
          deleteConfirm.id,
          deleteConfirm.clubId,
          deleteConfirm.label,
          actorProfile
        );
      } else if (deleteConfirm.kind === 'projects') {
        await deleteProject(
          deleteConfirm.id,
          deleteConfirm.clubId,
          deleteConfirm.label,
          actorProfile
        );
      } else if (deleteConfirm.kind === 'achievements') {
        await deleteAchievement(
          deleteConfirm.id,
          deleteConfirm.clubId,
          deleteConfirm.label,
          actorProfile
        );
      } else {
        await deleteGalleryImage(
          deleteConfirm.id,
          deleteConfirm.clubId,
          deleteConfirm.label,
          actorProfile
        );
      }
      onBanner({ type: 'ok', text: `Deleted "${deleteConfirm.label}".` });
      setDeleteConfirm(null);
      await onReload();
    } catch (err) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete record.',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Total Certificates</p>
          <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {kpis.totalCertificates}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Total Projects</p>
          <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {kpis.totalProjects}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Published Projects</p>
          <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {kpis.publishedProjects}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Pending Projects</p>
          <p className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {kpis.pendingProjects}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Achievements</p>
          <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {kpis.totalAchievements}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Gallery Photos</p>
          <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {kpis.totalGallery}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Pending / Drafts</p>
          <p className="text-xl font-bold font-mono tabular-nums text-blue-700 mt-1">
            {kpis.pendingApprovals}
          </p>
        </div>
      </div>

      {/* Sub-Navigation & Add Action */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['certificates', 'Certificates Management', Award, certificates.length, hasSeniorAccess],
              ['projects', 'Projects Management', FolderGit2, projects.length, hasSeniorAccess],
              ['achievements', 'Achievements Management', Trophy, achievements.length, hasSeniorAccess],
              ['gallery', 'Photo Gallery Management', ImageIcon, gallery.length, true],
            ] as const
          )
            .filter(([, , , , show]) => show)
            .map(([id, label, Icon, count]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                style={{ '--tab-glow': 'rgba(37, 99, 235, 0.4)' } as React.CSSProperties}
                className={`admin-tab-glow inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                  subTab === id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-blue-50/70 hover:text-blue-900 hover:border-blue-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    subTab === id ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  ({count})
                </span>
              </button>
            ))}
        </div>

        {(hasSeniorAccess || subTab === 'gallery') && (
          <button
            type="button"
            onClick={() => {
              if (subTab === 'certificates') openNewCert();
              else if (subTab === 'projects') openNewProject();
              else if (subTab === 'achievements') openNewAch();
              else openNewGal();
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-600 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {subTab === 'certificates'
              ? 'Add New Certificate'
              : subTab === 'projects'
              ? 'Add New Project'
              : subTab === 'achievements'
              ? 'Add New Achievement'
              : 'Upload Gallery Photos'}
          </button>
        )}
      </div>

      {/* Search, Filters & Sort Toolbar */}
      <div className="flex flex-wrap gap-2.5 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={`Search ${subTab}...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>

        {allowedClubs.length > 1 && scopeFilter === 'all' && (
          <select
            value={clubFilter}
            onChange={(e) => setClubFilter(e.target.value as 'all' | ClubId)}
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
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Categories</option>
          {(subTab === 'certificates'
            ? CERTIFICATE_TYPES
            : subTab === 'projects'
            ? PROJECT_CATEGORIES
            : subTab === 'achievements'
            ? ACHIEVEMENT_CATEGORIES
            : GALLERY_CATEGORIES
          ).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Statuses</option>
          {subTab === 'certificates' ? (
            <>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="valid">Valid</option>
              <option value="revoked">Revoked</option>
            </>
          ) : subTab === 'projects' ? (
            <>
              <option value="pending">Pending</option>
              <option value="under_review">Under Review</option>
              <option value="approved">Approved</option>
              <option value="modification_required">Modification Required</option>
              <option value="changes_requested">Changes Requested</option>
              <option value="rejected">Rejected</option>
              <option value="archived">Archived</option>
            </>
          ) : (
            <>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </>
          )}
        </select>

        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          {yearOptions.map((y) => (
            <option key={y} value={y}>
              {y === 'All' ? 'All Years' : y}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'title')}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="title">Title A–Z</option>
        </select>
      </div>

      {/* CERTIFICATES TABLE */}
      {subTab === 'certificates' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Certificate &amp; ID</th>
                <th className="px-4 py-3 font-semibold">Recipient</th>
                <th className="px-4 py-3 font-semibold">Club &amp; Category</th>
                <th className="px-4 py-3 font-semibold">Attachment</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Dates</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedCerts.map((cert) => {
                const canSenior = isSeniorClubAdmin(
                  actorProfile,
                  cert.clubId,
                  firebaseEmail,
                  emailVerified
                );
                const hasFile = Boolean(cert.fileUrl && isSafeUrl(cert.fileUrl));
                const isDraft = cert.publicationStatus === 'draft';
                return (
                  <tr key={cert.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{cert.title}</p>
                      <p className="font-mono tabular-nums text-[11px] text-slate-500">
                        {cert.certificateNumber}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{cert.recipientName}</p>
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {cert.recipientStudentId || 'No Student ID'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{clubs[cert.clubId].name}</p>
                      <p className="text-[11px] text-slate-500">{cert.certificateType}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {hasFile
                        ? cert.fileUrl?.toLowerCase().endsWith('.pdf')
                          ? 'PDF Attached'
                          : 'Image Attached'
                        : 'Auto QR PNG'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p
                        className={`font-semibold ${
                          cert.status === 'revoked'
                            ? 'text-red-700'
                            : isDraft
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {cert.status === 'revoked'
                          ? 'Revoked'
                          : isDraft
                          ? 'Draft'
                          : 'Published · Valid'}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      <div>Issued: {cert.issueDate}</div>
                      <div>Upd: {formatDateCell(cert.updatedAt, cert.issueDate)}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setViewCert(cert)}
                          className="text-slate-600 hover:text-slate-900 font-medium whitespace-nowrap"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditCert(cert)}
                          className="text-blue-700 hover:underline font-medium whitespace-nowrap"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await updateCertificate(
                              cert,
                              { publicationStatus: isDraft ? 'published' : 'draft' },
                              actorProfile
                            );
                            onBanner({
                              type: 'ok',
                              text: `Certificate ${cert.certificateNumber} ${
                                isDraft ? 'published' : 'moved to draft'
                              }.`,
                            });
                            await onReload();
                          }}
                          className="text-slate-700 hover:underline font-medium whitespace-nowrap"
                        >
                          {isDraft ? 'Publish' : 'Unpublish'}
                        </button>
                        {canSenior && cert.status === 'valid' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRevokeReason('');
                              setRevokeTarget(cert);
                            }}
                            className="text-amber-700 hover:underline font-medium whitespace-nowrap"
                          >
                            Revoke
                          </button>
                        )}
                        {(canSenior || isDraft) && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteConfirm({
                                kind: 'certificates',
                                id: cert.id,
                                clubId: cert.clubId,
                                label: cert.certificateNumber,
                              })
                            }
                            className="text-red-600 hover:underline font-medium whitespace-nowrap"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {pagedCerts.length === 0 && (
            <p className="p-10 text-center text-xs text-slate-500">
              No certificates match the current filters.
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
                <th className="px-4 py-3 font-semibold">Project &amp; Lead</th>
                <th className="px-4 py-3 font-semibold">Club &amp; Category</th>
                <th className="px-4 py-3 font-semibold">Attachments</th>
                <th className="px-4 py-3 font-semibold">Approval Status</th>
                <th className="px-4 py-3 font-semibold">Dates</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedProjects.map((proj) => {
                const statusColor =
                  proj.status === 'approved'
                    ? 'text-emerald-700'
                    : proj.status === 'rejected'
                    ? 'text-red-700'
                    : proj.status === 'archived'
                    ? 'text-slate-500'
                    : 'text-amber-700';
                return (
                  <tr key={proj.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {proj.imageUrl && (
                          <SafeImage
                            src={proj.imageUrl}
                            alt={proj.title}
                            className="w-12 h-9 rounded object-cover border border-slate-200 shrink-0"
                            fallbackTitle={proj.title}
                          />
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate max-w-[200px]">
                            {proj.title}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Lead: {proj.projectLeader || proj.submittedByName}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{clubs[proj.clubId].name}</p>
                      <p className="text-[11px] text-slate-500">{proj.category}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {[
                        proj.imageUrl ? 'Thumb' : null,
                        proj.reportUrl ? 'PDF' : null,
                        proj.projectUrl ? 'URL' : null,
                        proj.githubUrl ? 'Repo' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Text only'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`font-semibold capitalize ${statusColor}`}>
                        {proj.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      <div>Created: {formatDateCell(proj.createdAt)}</div>
                      <div>Upd: {formatDateCell(proj.updatedAt)}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setViewProject(proj)}
                          className="text-slate-600 hover:text-slate-900 font-medium whitespace-nowrap"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditProject(proj)}
                          className="text-blue-700 hover:underline font-medium whitespace-nowrap"
                        >
                          Edit
                        </button>
                        {proj.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await reviewProject(proj, 'approved', actorProfile);
                              onBanner({ type: 'ok', text: `Approved project "${proj.title}".` });
                              await onReload();
                            }}
                            className="text-emerald-700 hover:underline font-medium whitespace-nowrap"
                          >
                            Approve
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setChangesFeedback(proj.reviewFeedback || '');
                            setChangesTarget(proj);
                          }}
                          className="text-amber-700 hover:underline font-medium whitespace-nowrap"
                        >
                          Request Changes
                        </button>
                        {proj.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await reviewProject(proj, 'rejected', actorProfile);
                              onBanner({ type: 'ok', text: `Marked "${proj.title}" as rejected.` });
                              await onReload();
                            }}
                            className="text-red-700 hover:underline font-medium whitespace-nowrap"
                          >
                            Reject
                          </button>
                        )}
                        {proj.status !== 'archived' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await reviewProject(proj, 'archived', actorProfile);
                              onBanner({ type: 'ok', text: `Archived "${proj.title}".` });
                              await onReload();
                            }}
                            className="text-slate-600 hover:underline font-medium whitespace-nowrap"
                          >
                            Archive
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              kind: 'projects',
                              id: proj.id,
                              clubId: proj.clubId,
                              label: proj.title,
                            })
                          }
                          className="text-red-600 hover:underline font-medium whitespace-nowrap"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {pagedProjects.length === 0 && (
            <p className="p-10 text-center text-xs text-slate-500">
              No projects match the current filters.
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
                <th className="px-4 py-3 font-semibold">Achievement &amp; Event</th>
                <th className="px-4 py-3 font-semibold">Club &amp; Category</th>
                <th className="px-4 py-3 font-semibold">Attachments</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Dates</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedAchievements.map((ach) => {
                const photoCount =
                  ach.imageUrls && ach.imageUrls.length > 0
                    ? ach.imageUrls.length
                    : ach.imageUrl
                    ? 1
                    : 0;
                return (
                  <tr key={ach.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{ach.title}</p>
                      <p className="text-[11px] text-slate-500">{ach.eventName}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{clubs[ach.clubId].name}</p>
                      <p className="text-[11px] text-slate-500">
                        {ach.category}
                        {ach.level ? ` · ${ach.level}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {[
                        photoCount > 0 ? `${photoCount} Photo${photoCount > 1 ? 's' : ''}` : null,
                        ach.certificateUrl ? 'Cert Attached' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'None'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`font-semibold capitalize ${
                          ach.status === 'published' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {ach.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      <div>Date: {ach.achievementDate}</div>
                      <div>Upd: {formatDateCell(ach.updatedAt, ach.achievementDate)}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setViewAchPhotoIdx(0);
                            setViewAch(ach);
                          }}
                          className="text-slate-600 hover:text-slate-900 font-medium whitespace-nowrap"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditAch(ach)}
                          className="text-blue-700 hover:underline font-medium whitespace-nowrap"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextStatus = ach.status === 'published' ? 'draft' : 'published';
                            await updateAchievement(
                              ach.id,
                              { clubId: ach.clubId, status: nextStatus },
                              actorProfile
                            );
                            onBanner({
                              type: 'ok',
                              text: `Achievement "${ach.title}" marked as ${nextStatus}.`,
                            });
                            await onReload();
                          }}
                          className="text-slate-700 hover:underline font-medium whitespace-nowrap"
                        >
                          {ach.status === 'published' ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              kind: 'achievements',
                              id: ach.id,
                              clubId: ach.clubId,
                              label: ach.title,
                            })
                          }
                          className="text-red-600 hover:underline font-medium whitespace-nowrap"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {pagedAchievements.length === 0 && (
            <p className="p-10 text-center text-xs text-slate-500">
              No achievements match the current filters.
            </p>
          )}
        </div>
      )}

      {/* GALLERY TABLE */}
      {subTab === 'gallery' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Photograph &amp; Title</th>
                <th className="px-4 py-3 font-semibold">Club &amp; Category</th>
                <th className="px-4 py-3 font-semibold">Event</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Dates</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedGallery.map((img) => {
                const gStatus = img.status || 'published';
                return (
                  <tr key={img.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <SafeImage
                          src={img.imageUrl}
                          alt={img.title}
                          className="w-12 h-9 rounded object-cover border border-slate-200 shrink-0"
                          fallbackTitle={img.title}
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate max-w-[200px]">
                            {img.title}
                          </p>
                          {img.caption && (
                            <p className="text-[11px] text-slate-500 truncate max-w-[200px]">
                              {img.caption}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{clubs[img.clubId].name}</p>
                      <p className="text-[11px] text-slate-500">{img.category}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{img.eventName || '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`font-semibold capitalize ${
                          gStatus === 'published' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {gStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      <div>Date: {img.eventDate || img.uploadDate}</div>
                      <div>Upd: {formatDateCell(img.updatedAt, img.uploadDate)}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setViewGallery(img)}
                          className="text-slate-600 hover:text-slate-900 font-medium whitespace-nowrap"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditGal(img)}
                          className="text-blue-700 hover:underline font-medium whitespace-nowrap"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextStatus = gStatus === 'published' ? 'draft' : 'published';
                            await updateGalleryImage(img, { status: nextStatus }, actorProfile);
                            onBanner({
                              type: 'ok',
                              text: `Photograph "${img.title}" marked as ${nextStatus}.`,
                            });
                            await onReload();
                          }}
                          className="text-slate-700 hover:underline font-medium whitespace-nowrap"
                        >
                          {gStatus === 'published' ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              kind: 'gallery',
                              id: img.id,
                              clubId: img.clubId,
                              label: img.title,
                            })
                          }
                          className="text-red-600 hover:underline font-medium whitespace-nowrap"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {pagedGallery.length === 0 && (
            <p className="p-10 text-center text-xs text-slate-500">
              No photographs match the current filters.
            </p>
          )}
        </div>
      )}

      {/* Pagination Bar */}
      {activeListLength > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 bg-white border border-slate-200 rounded-xl px-4 py-3">
          <span className="font-mono tabular-nums">
            Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, activeListLength)} of{' '}
            {activeListLength} records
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

      {/* ADD / EDIT CERTIFICATE MODAL */}
      {certFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveCert}
            className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingCert
                  ? `Edit Certificate (${editingCert.certificateNumber})`
                  : 'Upload / Issue Certificate'}
              </h3>
              <button
                type="button"
                onClick={() => setCertFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Club</label>
                <select
                  value={certClub}
                  disabled={Boolean(editingCert)}
                  onChange={(e) => setCertClub(e.target.value as ClubId)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white disabled:opacity-60"
                >
                  {allowedClubs.map((cid) => (
                    <option key={cid} value={cid}>
                      {clubs[cid].name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Link Member (optional)
                </label>
                <select
                  value={certRecipientUid}
                  onChange={(e) => {
                    const uid = e.target.value;
                    setCertRecipientUid(uid);
                    const m = members.find(
                      (mem) => mem.clubId === certClub && mem.memberUid === uid
                    );
                    if (m) {
                      setCertRecipientName(m.fullName);
                      setCertRecipientStudentId(m.studentId);
                    }
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Manual entry</option>
                  {members
                    .filter((m) => m.clubId === certClub)
                    .map((m) => (
                      <option key={m.id} value={m.memberUid}>
                        {m.fullName} ({m.studentId})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={certType}
                  onChange={(e) => setCertType(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {CERTIFICATE_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="Recipient / Member Name"
                value={certRecipientName}
                onChange={(e) => setCertRecipientName(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Student ID / Reg. No."
                value={certRecipientStudentId}
                onChange={(e) => setCertRecipientStudentId(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              {!editingCert && (
                <input
                  type="email"
                  placeholder="Recipient Email (optional notice)"
                  value={certRecipientEmail}
                  onChange={(e) => setCertRecipientEmail(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="Certificate Title"
                value={certTitle}
                onChange={(e) => setCertTitle(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Event / Achievement Name"
                value={certEventName}
                onChange={(e) => setCertEventName(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                required
                value={certIssueDate}
                onChange={(e) => setCertIssueDate(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Authorized Signatory Name"
                value={certSignatoryName}
                onChange={(e) => setCertSignatoryName(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Signatory Designation"
                value={certSignatoryDesig}
                onChange={(e) => setCertSignatoryDesig(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <textarea
              rows={2}
              placeholder="Certificate description / citation (optional)"
              value={certDescription}
              onChange={(e) => setCertDescription(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />

            <FileUploader
              bucket="certificates"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              label="Certificate Image or PDF Upload (optional — or auto-generate official QR PNG)"
              currentUrl={certFileUrl}
              onUploaded={(res) => {
                setCertFileUrl(res.url);
                setCertFileName(res.fileName);
              }}
              onClear={() => {
                setCertFileUrl('');
                setCertFileName('');
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <select
                value={certPubStatus}
                onChange={(e) => setCertPubStatus(e.target.value as 'published' | 'draft')}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="published">Published (Visible &amp; Verifiable)</option>
                <option value="draft">Draft (Admins Only)</option>
              </select>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCertFormOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingCert ? 'Update Certificate' : 'Save Certificate'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ADD / EDIT PROJECT MODAL */}
      {projFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProject}
            className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingProj ? `Edit Project: ${editingProj.title}` : 'Add Club Project'}
              </h3>
              <button
                type="button"
                onClick={() => setProjFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={projClub}
                disabled={Boolean(editingProj)}
                onChange={(e) => setProjClub(e.target.value as ClubId)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white disabled:opacity-60"
              >
                {allowedClubs.map((cid) => (
                  <option key={cid} value={cid}>
                    {clubs[cid].name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Project Title"
                value={projTitle}
                onChange={(e) => setProjTitle(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <select
                value={projCategory}
                onChange={(e) => setProjCategory(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {PROJECT_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Project Leader"
                value={projLeader}
                onChange={(e) => setProjLeader(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Faculty / Technical Mentor"
                value={projMentor}
                onChange={(e) => setProjMentor(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <textarea
              rows={2}
              placeholder="Problem statement (optional)"
              value={projProblem}
              onChange={(e) => setProjProblem(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <textarea
              rows={2}
              placeholder="Proposed solution (optional)"
              value={projSolution}
              onChange={(e) => setProjSolution(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <textarea
              rows={3}
              required
              minLength={5}
              placeholder="Project overview & technical implementation..."
              value={projDesc}
              onChange={(e) => setProjDesc(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Technologies (comma separated, e.g. Python, React)"
                value={projTech}
                onChange={(e) => setProjTech(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Team Members (comma separated)"
                value={projTeam}
                onChange={(e) => setProjTeam(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="url"
                placeholder="Project URL Link (optional)"
                value={projUrl}
                onChange={(e) => setProjUrl(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="url"
                placeholder="GitHub Repository URL"
                value={projGithub}
                onChange={(e) => setProjGithub(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="url"
                placeholder="Live Demo URL"
                value={projLive}
                onChange={(e) => setProjLive(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="url"
                placeholder="Demo Video URL"
                value={projDemo}
                onChange={(e) => setProjDemo(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FileUploader
                bucket="projects"
                label="Project Thumbnail Image"
                currentUrl={projImageUrl}
                onUploaded={(r) => setProjImageUrl(r.url)}
                onClear={() => setProjImageUrl('')}
              />
              <FileUploader
                bucket="projects"
                accept="application/pdf"
                label="Project Report PDF (optional)"
                currentUrl={projReportUrl}
                onUploaded={(r) => {
                  setProjReportUrl(r.url);
                  setProjReportName(r.fileName);
                }}
                onClear={() => {
                  setProjReportUrl('');
                  setProjReportName('');
                }}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <select
                value={projStatus}
                onChange={(e) => setProjStatus(e.target.value as ProjectStatus)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="approved">Approved (Published)</option>
                <option value="pending">Pending Review</option>
                <option value="under_review">Under Review</option>
                <option value="modification_required">Modification Required</option>
                <option value="changes_requested">Changes Requested</option>
                <option value="rejected">Rejected</option>
                <option value="archived">Archived</option>
              </select>
              <input
                type="text"
                placeholder="Reviewer feedback / notes (optional)"
                value={projFeedback}
                onChange={(e) => setProjFeedback(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProjFormOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingProj ? 'Update Project' : 'Save Project'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD / EDIT ACHIEVEMENT MODAL */}
      {achFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveAch}
            className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingAch ? `Edit Achievement: ${editingAch.title}` : 'Add Club Achievement'}
              </h3>
              <button
                type="button"
                onClick={() => setAchFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={achClub}
                disabled={Boolean(editingAch)}
                onChange={(e) => setAchClub(e.target.value as ClubId)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white disabled:opacity-60"
              >
                {allowedClubs.map((cid) => (
                  <option key={cid} value={cid}>
                    {clubs[cid].name}
                  </option>
                ))}
              </select>
              <select
                value={achCategory}
                onChange={(e) => setAchCategory(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {ACHIEVEMENT_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                value={achLevel}
                onChange={(e) => setAchLevel(e.target.value as AchievementLevel)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {ACHIEVEMENT_LEVELS.map((lvl) => (
                  <option key={lvl}>{lvl}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="Achievement Title"
                value={achTitle}
                onChange={(e) => setAchTitle(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Event / Competition Name"
                value={achEventName}
                onChange={(e) => setAchEventName(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                required
                value={achDate}
                onChange={(e) => setAchDate(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Recipient / Team Members (comma separated)"
                value={achTeam}
                onChange={(e) => setAchTeam(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Rank / Recognition Details (e.g. 1st Prize)"
                value={achRecognition}
                onChange={(e) => setAchRecognition(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <textarea
              rows={3}
              required
              placeholder="Detailed description of the achievement..."
              value={achDesc}
              onChange={(e) => setAchDesc(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />

            <MultiImageUploader
              bucket="achievements"
              label="Achievement Photos (optional, multiple allowed)"
              urls={achImageUrls}
              maxImages={8}
              onChange={setAchImageUrls}
            />

            <FileUploader
              bucket="certificates"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              label="Supporting Award / Certificate File (optional)"
              currentUrl={achCertUrl}
              onUploaded={(r) => setAchCertUrl(r.url)}
              onClear={() => setAchCertUrl('')}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <select
                value={achStatus}
                onChange={(e) => setAchStatus(e.target.value as 'published' | 'draft')}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="published">Published (Visible)</option>
                <option value="draft">Draft (Admins Only)</option>
              </select>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAchFormOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingAch ? 'Update Achievement' : 'Save Achievement'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ADD / EDIT GALLERY MODAL */}
      {galFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveGal}
            className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingGal ? `Edit Photograph: ${editingGal.title}` : 'Upload Gallery Photographs'}
              </h3>
              <button
                type="button"
                onClick={() => setGalFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={galClub}
                disabled={Boolean(editingGal)}
                onChange={(e) => setGalClub(e.target.value as ClubId)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white disabled:opacity-60"
              >
                {allowedClubs.map((cid) => (
                  <option key={cid} value={cid}>
                    {clubs[cid].name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Photo / Album Title"
                value={galTitle}
                onChange={(e) => setGalTitle(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <select
                value={galCategory}
                onChange={(e) => setGalCategory(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {GALLERY_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Event Name (optional)"
                value={galEventName}
                onChange={(e) => setGalEventName(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                value={galEventDate}
                onChange={(e) => setGalEventDate(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Short Caption (optional)"
                value={galCaption}
                onChange={(e) => setGalCaption(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <textarea
              rows={2}
              placeholder="Photo description / context (optional)"
              value={galDesc}
              onChange={(e) => setGalDesc(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />

            {editingGal ? (
              <FileUploader
                bucket="gallery"
                label="Photograph File"
                currentUrl={galSingleUrl}
                onUploaded={(r) => setGalSingleUrl(r.url)}
                onClear={() => setGalSingleUrl('')}
              />
            ) : (
              <MultiImageUploader
                bucket="gallery"
                label="Select or Drag & Drop Photographs (up to 12)"
                urls={galImageUrls}
                maxImages={12}
                onChange={setGalImageUrls}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <select
                value={galStatus}
                onChange={(e) => setGalStatus(e.target.value as 'published' | 'draft')}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="published">Published (Visible in Gallery)</option>
                <option value="draft">Draft (Admins Only)</option>
              </select>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setGalFormOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingGal ? 'Update Photograph' : 'Save Photographs'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* VIEW CERTIFICATE MODAL */}
      {viewCert && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-slate-500">{viewCert.certificateNumber}</p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">{viewCert.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setViewCert(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {viewCert.fileUrl && isSafeUrl(viewCert.fileUrl) && (
              viewCert.fileUrl.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={viewCert.fileUrl}
                  title={viewCert.title}
                  className="w-full h-80 rounded-lg border border-slate-200"
                />
              ) : (
                <SafeImage
                  src={viewCert.fileUrl}
                  alt={viewCert.title}
                  className="w-full max-h-80 object-contain rounded-lg border border-slate-200 bg-slate-50"
                  fallbackTitle={viewCert.title}
                />
              )
            )}
            <div className="grid grid-cols-2 gap-3 text-xs border-t border-slate-100 pt-4">
              <div>
                <span className="text-slate-500 block">Recipient</span>
                <span className="font-semibold text-slate-900">
                  {viewCert.recipientName}
                  {viewCert.recipientStudentId ? ` (${viewCert.recipientStudentId})` : ''}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Club &amp; Type</span>
                <span className="font-medium text-slate-900">
                  {viewCert.clubName} · {viewCert.certificateType}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Event</span>
                <span className="font-medium text-slate-900">{viewCert.eventName}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Issue Date</span>
                <span className="font-mono text-slate-900">{viewCert.issueDate}</span>
              </div>
              {viewCert.description && (
                <div className="col-span-2">
                  <span className="text-slate-500 block">Description</span>
                  <span className="text-slate-700">{viewCert.description}</span>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <Link
                to={`/verify/certificate/${viewCert.certificateNumber}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Public Verification
              </Link>
              <button
                type="button"
                onClick={() => setViewCert(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW PROJECT MODAL */}
      {viewProject && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-blue-700">
                  {clubs[viewProject.clubId].name} · {viewProject.category} ·{' '}
                  {viewProject.status.replace('_', ' ')}
                </p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">{viewProject.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setViewProject(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {viewProject.imageUrl && isSafeUrl(viewProject.imageUrl) && (
              <SafeImage
                src={viewProject.imageUrl}
                alt={viewProject.title}
                className="w-full max-h-64 object-cover rounded-lg border border-slate-200"
                fallbackTitle={viewProject.title}
              />
            )}
            <div className="space-y-3 text-xs text-slate-700">
              {viewProject.problemStatement && (
                <div>
                  <span className="font-semibold text-slate-900 block">Problem Statement</span>
                  <p className="mt-0.5 leading-relaxed">{viewProject.problemStatement}</p>
                </div>
              )}
              {viewProject.proposedSolution && (
                <div>
                  <span className="font-semibold text-slate-900 block">Proposed Solution</span>
                  <p className="mt-0.5 leading-relaxed">{viewProject.proposedSolution}</p>
                </div>
              )}
              <div>
                <span className="font-semibold text-slate-900 block">Technical Summary</span>
                <p className="mt-0.5 leading-relaxed">{viewProject.description}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <span className="text-slate-500 block">Project Lead &amp; Mentor</span>
                  <span className="font-medium text-slate-900">
                    {viewProject.projectLeader || viewProject.submittedByName}
                    {viewProject.mentorName ? ` · Mentor: ${viewProject.mentorName}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Team Members</span>
                  <span className="font-medium text-slate-900">
                    {viewProject.teamMembers.join(', ')}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block">Technology Stack</span>
                  <span className="font-medium text-slate-900">
                    {viewProject.technologies.join(', ')}
                  </span>
                </div>
              </div>
              {viewProject.reviewFeedback && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                  <span className="font-semibold block">Review Feedback</span>
                  <span>{viewProject.reviewFeedback}</span>
                </div>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100 text-xs">
              {viewProject.projectUrl && isSafeUrl(viewProject.projectUrl) && (
                <a
                  href={viewProject.projectUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 border border-indigo-200 bg-indigo-50 text-indigo-800 rounded-lg hover:bg-indigo-100 font-medium"
                >
                  Project URL Link
                </a>
              )}
              {viewProject.githubUrl && isSafeUrl(viewProject.githubUrl) && (
                <a
                  href={viewProject.githubUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 font-medium"
                >
                  GitHub Repo
                </a>
              )}
              {viewProject.liveUrl && isSafeUrl(viewProject.liveUrl) && (
                <a
                  href={viewProject.liveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 font-medium"
                >
                  Live Demo
                </a>
              )}
              {viewProject.reportUrl && isSafeUrl(viewProject.reportUrl) && (
                <a
                  href={viewProject.reportUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 font-medium"
                >
                  <FileText className="w-3.5 h-3.5" /> Report PDF
                </a>
              )}
              <button
                type="button"
                onClick={() => setViewProject(null)}
                className="px-4 py-1.5 font-semibold text-white bg-slate-900 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW ACHIEVEMENT MODAL */}
      {viewAch && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">
                  {clubs[viewAch.clubId].name} · {viewAch.category}
                  {viewAch.level ? ` · ${viewAch.level}` : ''} · {viewAch.achievementDate}
                </p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">{viewAch.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setViewAch(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {(() => {
              const photos =
                viewAch.imageUrls && viewAch.imageUrls.length > 0
                  ? viewAch.imageUrls
                  : viewAch.imageUrl
                  ? [viewAch.imageUrl]
                  : [];
              if (photos.length === 0) return null;
              return (
                <div className="space-y-2">
                  <SafeImage
                    src={photos[viewAchPhotoIdx] || photos[0]}
                    alt={viewAch.title}
                    className="w-full max-h-72 object-cover rounded-lg border border-slate-200"
                    fallbackTitle={viewAch.title}
                  />
                  {photos.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto">
                      {photos.map((url, idx) => (
                        <button
                          key={`${url}-${idx}`}
                          type="button"
                          onClick={() => setViewAchPhotoIdx(idx)}
                          className={`w-16 h-12 rounded overflow-hidden border-2 shrink-0 ${
                            idx === viewAchPhotoIdx ? 'border-slate-900' : 'border-slate-200'
                          }`}
                        >
                          <img src={url} alt="" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
            <div className="space-y-2 text-xs text-slate-700">
              <p className="leading-relaxed">{viewAch.description}</p>
              <p>
                <span className="font-semibold text-slate-900">Event:</span> {viewAch.eventName}
              </p>
              {viewAch.recognitionDetails && (
                <p>
                  <span className="font-semibold text-slate-900">Recognition:</span>{' '}
                  {viewAch.recognitionDetails}
                </p>
              )}
              {viewAch.teamMembers && viewAch.teamMembers.length > 0 && (
                <p>
                  <span className="font-semibold text-slate-900">Recipients / Team:</span>{' '}
                  {viewAch.teamMembers.join(', ')}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              {viewAch.certificateUrl && isSafeUrl(viewAch.certificateUrl) && (
                <a
                  href={viewAch.certificateUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <FileText className="w-3.5 h-3.5" /> Supporting Certificate
                </a>
              )}
              <button
                type="button"
                onClick={() => setViewAch(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW GALLERY PHOTO MODAL */}
      {viewGallery && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{viewGallery.title}</h3>
                <p className="text-xs text-slate-500">
                  {clubs[viewGallery.clubId].name} · {viewGallery.category} ·{' '}
                  {viewGallery.eventDate || viewGallery.uploadDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewGallery(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 bg-slate-50">
              <SafeImage
                src={viewGallery.imageUrl}
                alt={viewGallery.title}
                className="w-full max-h-[55vh] object-contain rounded-lg bg-white border border-slate-200"
                fallbackTitle={viewGallery.title}
              />
              {viewGallery.caption && (
                <p className="text-xs font-medium text-slate-800">{viewGallery.caption}</p>
              )}
              {viewGallery.description && (
                <p className="text-xs text-slate-600 leading-relaxed">{viewGallery.description}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* REVOKE CERTIFICATE MODAL */}
      {revokeTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await revokeCertificate(
                revokeTarget,
                revokeReason.trim() || 'Revoked by administrator',
                actorProfile
              );
              setRevokeTarget(null);
              onBanner({
                type: 'ok',
                text: `Revoked certificate ${revokeTarget.certificateNumber}.`,
              });
              await onReload();
            }}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-red-600" />
              Revoke Certificate
            </h3>
            <p className="text-xs text-slate-600">
              Revoking <span className="font-mono">{revokeTarget.certificateNumber}</span> for{' '}
              <span className="font-medium">{revokeTarget.recipientName}</span> updates public
              verification immediately.
            </p>
            <input
              type="text"
              required
              placeholder="Revocation reason"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700"
              >
                Confirm Revoke
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REQUEST PROJECT CHANGES MODAL */}
      {changesTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await reviewProject(
                changesTarget,
                'modification_required',
                actorProfile,
                changesFeedback.trim()
              );
              setChangesTarget(null);
              onBanner({
                type: 'ok',
                text: `Requested modifications for "${changesTarget.title}".`,
              });
              await onReload();
            }}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <MessageSquareWarning className="w-4 h-4 text-amber-600" />
              Request Project Modifications
            </h3>
            <p className="text-xs text-slate-600">
              Provide actionable feedback for{' '}
              <span className="font-semibold text-slate-900">{changesTarget.title}</span>.
            </p>
            <textarea
              rows={3}
              required
              placeholder="Describe the requested changes..."
              value={changesFeedback}
              onChange={(e) => setChangesFeedback(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setChangesTarget(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700"
              >
                Send Request
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DELETE CONFIRMATION */}
      <ConfirmDialog
        open={Boolean(deleteConfirm)}
        title="Confirm Deletion"
        description={`Are you sure you want to permanently delete "${deleteConfirm?.label}"? This action cannot be undone.`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteConfirm(null)}
      />
    </div>
  );
}
