import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  ExternalLink,
  Code2,
  Users,
  Star,
  CheckCircle2,
  AlertCircle,
  Trophy,
  Award,
  Clock,
  Trash2,
  UserPlus,
  Send,
  Pencil,
  Eye,
  FileText,
  X,
  Video,
  RotateCcw,
} from 'lucide-react';
import {
  CertificateRecord,
  ClubId,
  ClubMembership,
  MembershipApplication,
  MonthlyPerformer,
  PerformanceRule,
  ProjectStatus,
  ProjectSubmission,
  ScoreTransaction,
  TimelineEntry,
  UserProfile,
} from '../../types/portal';
import {
  CERTIFICATE_TYPES,
  FEEDBACK_CATEGORIES,
  PERFORMANCE_CATEGORIES,
  PROJECT_CATEGORIES,
  TIMELINE_CATEGORIES,
} from '../../lib/clubDefaults';
import { isSafeUrl } from '../../lib/firebase';
import { isSeniorClubAdmin } from '../../lib/permissions';
import { SafeImage } from '../common/SafeImage';
import { FileUploader } from '../common/FileUploader';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { StatusBadge } from '../common/StatusBadge';
import { CertificateCard, CertificateEmptyState } from '../common/CertificateCanvas';
import {
  awardScorePoints,
  createTimelineEntry,
  deleteCertificate,
  deleteProject,
  deleteTimelineEntry,
  issueCertificate,
  resubmitMembershipApplication,
  resubmitUserCertificate,
  reviewProject,
  revokeCertificate,
  sendTransactionalEmail,
  submitFeedback,
  submitMembershipApplication,
  submitProject,
  submitUserCertificate,
  updateCertificate,
  updateProject,
} from '../../services/portalService';

function getProjectYear(p: ProjectSubmission): string {
  const sec = (p.createdAt as { seconds?: number } | undefined)?.seconds;
  if (sec) return String(new Date(sec * 1000).getFullYear());
  return String(new Date().getFullYear());
}

// --- PROJECTS SHOWCASE ---
export function ProjectsSection({
  clubId,
  projects,
  canManage,
  canUpload = canManage,
  isActiveMember = false,
  actor,
  emailVerified,
  onReload,
}: {
  clubId: ClubId;
  projects: ProjectSubmission[];
  canManage: boolean;
  canUpload?: boolean;
  isActiveMember?: boolean;
  actor: UserProfile | null;
  emailVerified: boolean;
  onReload: () => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectSubmission | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(
    clubId === 'cyber-aegis' ? 'Security Tooling' : 'Machine Learning'
  );
  const [techText, setTechText] = useState('');
  const [teamText, setTeamText] = useState('');
  const [projectLeader, setProjectLeader] = useState('');
  const [mentorName, setMentorName] = useState('');
  const [problemStatement, setProblemStatement] = useState('');
  const [proposedSolution, setProposedSolution] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [liveUrl, setLiveUrl] = useState('');
  const [projectUrl, setProjectUrl] = useState('');
  const [demoVideoUrl, setDemoVideoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [reportUrl, setReportUrl] = useState('');
  const [reportName, setReportName] = useState('');
  const [supportingDocUrl, setSupportingDocUrl] = useState('');
  const [supportingDocName, setSupportingDocName] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  // Search, filter & sort
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [yearFilter, setYearFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');

  // Modals
  const [detailProject, setDetailProject] = useState<ProjectSubmission | null>(null);
  const [feedbackModalProj, setFeedbackModalProj] = useState<ProjectSubmission | null>(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [confirmDeleteProj, setConfirmDeleteProj] = useState<ProjectSubmission | null>(null);
  const [deletingProj, setDeletingProj] = useState(false);

  const resetForm = () => {
    setEditingProject(null);
    setTitle('');
    setCategory(clubId === 'cyber-aegis' ? 'Security Tooling' : 'Machine Learning');
    setTechText('');
    setTeamText('');
    setProjectLeader(actor?.fullName || '');
    setMentorName('');
    setProblemStatement('');
    setProposedSolution('');
    setGithubUrl('');
    setLiveUrl('');
    setProjectUrl('');
    setDemoVideoUrl('');
    setDescription('');
    setImageUrl('');
    setReportUrl('');
    setReportName('');
    setSupportingDocUrl('');
    setSupportingDocName('');
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (p: ProjectSubmission) => {
    setEditingProject(p);
    setTitle(p.title);
    setCategory(p.category);
    setTechText(p.technologies.join(', '));
    setTeamText(p.teamMembers.join(', '));
    setProjectLeader(p.projectLeader || '');
    setMentorName(p.mentorName || '');
    setProblemStatement(p.problemStatement || '');
    setProposedSolution(p.proposedSolution || '');
    setGithubUrl(p.githubUrl || '');
    setLiveUrl(p.liveUrl || '');
    setProjectUrl(p.projectUrl || '');
    setDemoVideoUrl(p.demoVideoUrl || '');
    setDescription(p.description);
    setImageUrl(p.imageUrl || '');
    setReportUrl(p.reportUrl || '');
    setReportName(p.reportName || '');
    setSupportingDocUrl(p.supportingDocUrl || '');
    setSupportingDocName(p.supportingDocName || '');
    setShowForm(true);
  };

  const categoryOptions = useMemo(
    () => [
      'All',
      ...Array.from(new Set([...PROJECT_CATEGORIES, ...projects.map((p) => p.category)])),
    ],
    [projects]
  );

  const yearOptions = useMemo(
    () => ['All', ...Array.from(new Set(projects.map(getProjectYear))).sort().reverse()],
    [projects]
  );

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (catFilter !== 'All' && p.category !== catFilter) return false;
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (yearFilter !== 'All' && getProjectYear(p) !== yearFilter) return false;
      if (
        q &&
        !`${p.title} ${p.description} ${p.category} ${p.projectLeader || ''} ${p.technologies.join(' ')} ${p.teamMembers.join(' ')}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
      const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
      return sortBy === 'oldest' ? ta - tb : tb - ta;
    });
  }, [projects, search, catFilter, statusFilter, yearFilter, sortBy]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !emailVerified || !canUpload) {
      setMsg('Only verified active club members or Club Admins can submit projects.');
      return;
    }
    if (description.trim().length < 5) {
      setMsg('Project description must be at least 5 characters.');
      return;
    }
    setSaving(true);
    setMsg('');
    try {
      const technologies = techText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const teamMembers = teamText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (technologies.length === 0 || teamMembers.length === 0) {
        setMsg('Please specify at least one technology and one team member.');
        setSaving(false);
        return;
      }

      if (editingProject) {
        const nextStatus: ProjectStatus = canManage ? editingProject.status : 'pending';
        await updateProject(
          editingProject,
          {
            title: title.trim(),
            description: description.trim(),
            problemStatement: problemStatement.trim(),
            proposedSolution: proposedSolution.trim(),
            category: category.trim(),
            technologies,
            teamMembers,
            projectLeader: projectLeader.trim(),
            mentorName: mentorName.trim(),
            imageUrl: imageUrl.trim(),
            demoVideoUrl: demoVideoUrl.trim(),
            githubUrl: githubUrl.trim(),
            liveUrl: liveUrl.trim(),
            projectUrl: projectUrl.trim(),
            reportUrl: reportUrl.trim(),
            reportName: reportName.trim(),
            supportingDocUrl: supportingDocUrl.trim(),
            supportingDocName: supportingDocName.trim(),
            status: nextStatus,
          },
          actor
        );
        setMsg(
          canManage
            ? 'Project details updated.'
            : 'Updated project resubmitted for Club President / Faculty Coordinator review.'
        );
      } else {
        await submitProject(
          {
            clubId,
            title: title.trim(),
            description: description.trim(),
            problemStatement: problemStatement.trim() || undefined,
            proposedSolution: proposedSolution.trim() || undefined,
            category: category.trim(),
            technologies,
            teamMembers,
            projectLeader: projectLeader.trim() || undefined,
            mentorName: mentorName.trim() || undefined,
            imageUrl: imageUrl || undefined,
            demoVideoUrl: demoVideoUrl.trim() || undefined,
            githubUrl: githubUrl.trim() || undefined,
            liveUrl: liveUrl.trim() || undefined,
            projectUrl: projectUrl.trim() || undefined,
            reportUrl: reportUrl || undefined,
            reportName: reportName || undefined,
            supportingDocUrl: supportingDocUrl || undefined,
            supportingDocName: supportingDocName || undefined,
            status: canManage ? 'approved' : 'pending',
            submittedByUid: actor.uid,
            submittedByName: actor.fullName,
          },
          actor
        );
        setMsg(
          canManage
            ? 'Project published to the showcase.'
            : 'Project submitted with Pending status. It will appear publicly once approved by the Club President or Faculty Coordinator.'
        );
      }

      resetForm();
      setShowForm(false);
      await onReload();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Projects Showcase</h2>
          <p className="text-sm text-slate-600 mt-1">
            Student-built software, security research tools, and data science prototypes.
          </p>
        </div>
        {canUpload ? (
          <button
            type="button"
            onClick={() => (showForm ? setShowForm(false) : openCreateForm())}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showForm ? 'Close Form' : 'Submit Project'}
          </button>
        ) : actor && !canManage ? (
          <Link
            to={`/clubs/${clubId}/join`}
            className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            {isActiveMember && !emailVerified
              ? 'Verify Email to Submit Project'
              : 'Join Club to Submit Project'}
          </Link>
        ) : null}
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
          {msg}
        </div>
      )}

      {showForm && actor && canUpload && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              {editingProject ? 'Edit Project Submission' : 'Submit Student Project'}
            </h3>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <input
              type="text"
              required
              placeholder="Project Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {PROJECT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Project Leader Name"
              value={projectLeader}
              onChange={(e) => setProjectLeader(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Technologies (comma-separated: Python, React)"
              value={techText}
              onChange={(e) => setTechText(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Team Members (comma-separated)"
              value={teamText}
              onChange={(e) => setTeamText(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Faculty / Industry Mentor (optional)"
              value={mentorName}
              onChange={(e) => setMentorName(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="url"
              placeholder="Project URL Link (optional — Drive, Docs, Notebook, Deploy)"
              value={projectUrl}
              onChange={(e) => setProjectUrl(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="url"
              placeholder="GitHub Repository URL (optional)"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="url"
              placeholder="Live Demo URL (optional)"
              value={liveUrl}
              onChange={(e) => setLiveUrl(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="url"
              placeholder="Demo Video URL (optional)"
              value={demoVideoUrl}
              onChange={(e) => setDemoVideoUrl(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <textarea
              rows={2}
              placeholder="Problem Statement (optional)"
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <textarea
              rows={2}
              placeholder="Proposed Solution & Architecture (optional)"
              value={proposedSolution}
              onChange={(e) => setProposedSolution(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <textarea
            rows={3}
            required
            minLength={5}
            placeholder="Overall project summary and key outcomes (min 5 characters)..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FileUploader
              bucket="projects"
              label="Project Thumbnail / Screenshot (PNG/JPEG/WebP)"
              currentUrl={imageUrl}
              onUploaded={(res) => setImageUrl(res.url)}
              onClear={() => setImageUrl('')}
            />
            <FileUploader
              bucket="projects"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              label="Project Report / Documentation (PDF or Image)"
              currentUrl={reportUrl}
              onUploaded={(res) => {
                setReportUrl(res.url);
                setReportName(res.fileName);
              }}
              onClear={() => {
                setReportUrl('');
                setReportName('');
              }}
            />
            <FileUploader
              bucket="projects"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              label="Supporting Document / Diagram (optional PDF or Image)"
              currentUrl={supportingDocUrl}
              onUploaded={(res) => {
                setSupportingDocUrl(res.url);
                setSupportingDocName(res.fileName);
              }}
              onClear={() => {
                setSupportingDocUrl('');
                setSupportingDocName('');
              }}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
            >
              {saving
                ? 'Saving...'
                : editingProject
                ? canManage
                  ? 'Save Changes'
                  : 'Resubmit Project'
                : 'Submit Project'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap gap-2.5 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search projects, tech stack, team..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          {categoryOptions.map((c) => (
            <option key={c} value={c}>
              {c === 'All' ? 'All Categories' : c}
            </option>
          ))}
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
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Statuses</option>
          <option value="approved">Approved / Published</option>
          <option value="archived">Archived</option>
          {(canManage || projects.some((p) => p.submittedByUid === actor?.uid)) && (
            <>
              <option value="pending">Pending Review</option>
              <option value="under_review">Under Review</option>
              <option value="modification_required">Modification Required</option>
              <option value="changes_requested">Changes Requested</option>
              <option value="rejected">Rejected</option>
            </>
          )}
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

      {filteredProjects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Code2 className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">No projects published yet.</p>
          <p className="text-xs text-slate-500 mt-1">
            Approved student projects will be showcased here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((p) => {
            const isOwner = Boolean(actor && p.submittedByUid === actor.uid);
            const canMemberEdit =
              canUpload &&
              isOwner &&
              (p.status === 'pending' ||
                p.status === 'changes_requested' ||
                p.status === 'modification_required');
            return (
              <div
                key={p.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {p.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setDetailProject(p)}
                      className="block w-full aspect-video bg-slate-100 overflow-hidden"
                    >
                      <SafeImage
                        src={p.imageUrl}
                        alt={p.title}
                        className="w-full h-full object-cover"
                        fallbackTitle={p.title}
                      />
                    </button>
                  )}
                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>{p.category}</span>
                      {p.status !== 'approved' && <StatusBadge status={p.status} />}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">{p.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                      {p.description}
                    </p>
                    {p.reviewFeedback && (isOwner || canManage) && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                        <span className="font-semibold">Reviewer Note:</span> {p.reviewFeedback}
                      </div>
                    )}
                    <p className="text-xs text-slate-500">
                      Stack: {p.technologies.join(' · ')}
                    </p>
                    <p className="text-xs text-slate-500">
                      Team: {p.teamMembers.join(', ')}
                    </p>
                  </div>
                </div>
                <div className="px-5 py-3 border-t border-slate-100 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setDetailProject(p)}
                        className="inline-flex items-center gap-1 font-medium text-slate-800 hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Details
                      </button>
                      {p.projectUrl && isSafeUrl(p.projectUrl) && (
                        <a
                          href={p.projectUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Project URL
                        </a>
                      )}
                      {p.githubUrl && isSafeUrl(p.githubUrl) && (
                        <a
                          href={p.githubUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          GitHub
                        </a>
                      )}
                      {p.liveUrl && isSafeUrl(p.liveUrl) && (
                        <a
                          href={p.liveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Demo
                        </a>
                      )}
                      {p.reportUrl && isSafeUrl(p.reportUrl) && (
                        <a
                          href={p.reportUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Report
                        </a>
                      )}
                      {p.supportingDocUrl && isSafeUrl(p.supportingDocUrl) && (
                        <a
                          href={p.supportingDocUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Document
                        </a>
                      )}
                    </div>

                    {(canManage || canMemberEdit) && actor && (
                      <button
                        type="button"
                        onClick={() => openEditForm(p)}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        {canMemberEdit && !canManage ? 'Edit & Resubmit' : 'Edit'}
                      </button>
                    )}
                  </div>

                  {canManage && actor && (
                    <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
                      {p.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await reviewProject(p, 'approved', actor);
                            await onReload();
                          }}
                          className="font-semibold text-emerald-700 hover:underline"
                        >
                          Approve
                        </button>
                      )}
                      {p.status !== 'modification_required' && p.status !== 'changes_requested' && (
                        <button
                          type="button"
                          onClick={() => {
                            setFeedbackText(p.reviewFeedback || '');
                            setFeedbackModalProj(p);
                          }}
                          className="font-semibold text-blue-700 hover:underline"
                        >
                          Request Modification
                        </button>
                      )}
                      {p.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await reviewProject(p, 'rejected', actor);
                            await onReload();
                          }}
                          className="font-semibold text-amber-700 hover:underline"
                        >
                          Reject
                        </button>
                      )}
                      {p.status !== 'archived' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await reviewProject(p, 'archived', actor);
                            await onReload();
                          }}
                          className="text-slate-600 hover:underline"
                        >
                          Archive
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteProj(p)}
                        className="text-red-600 hover:underline ml-auto"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Project Details Modal */}
      {detailProject && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">
                  {detailProject.category} · Submitted by {detailProject.submittedByName}
                </p>
                <h3 className="text-base font-semibold text-slate-900">{detailProject.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailProject(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
              {detailProject.imageUrl && (
                <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-100 max-h-72">
                  <SafeImage
                    src={detailProject.imageUrl}
                    alt={detailProject.title}
                    className="w-full h-full object-cover"
                    fallbackTitle={detailProject.title}
                  />
                </div>
              )}
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-700">Project Summary</p>
                <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                  {detailProject.description}
                </p>
              </div>
              {detailProject.problemStatement && (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-700">Problem Statement</p>
                  <p className="text-slate-600 leading-relaxed whitespace-pre-line">
                    {detailProject.problemStatement}
                  </p>
                </div>
              )}
              {detailProject.proposedSolution && (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-700">Proposed Solution</p>
                  <p className="text-slate-600 leading-relaxed whitespace-pre-line">
                    {detailProject.proposedSolution}
                  </p>
                </div>
              )}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <dt className="text-slate-500">Technologies</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {detailProject.technologies.join(' · ')}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Team Members</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {detailProject.teamMembers.join(', ')}
                  </dd>
                </div>
                {detailProject.projectLeader && (
                  <div>
                    <dt className="text-slate-500">Project Leader</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">
                      {detailProject.projectLeader}
                    </dd>
                  </div>
                )}
                {detailProject.mentorName && (
                  <div>
                    <dt className="text-slate-500">Mentor</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">
                      {detailProject.mentorName}
                    </dd>
                  </div>
                )}
              </dl>
              <div className="flex flex-wrap gap-2.5 pt-3 border-t border-slate-100 text-xs">
                {detailProject.projectUrl && isSafeUrl(detailProject.projectUrl) && (
                  <a
                    href={detailProject.projectUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-indigo-800 border border-indigo-200 bg-indigo-50 rounded-lg hover:bg-indigo-100"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Project URL Link
                  </a>
                )}
                {detailProject.githubUrl && isSafeUrl(detailProject.githubUrl) && (
                  <a
                    href={detailProject.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    GitHub Repository
                  </a>
                )}
                {detailProject.liveUrl && isSafeUrl(detailProject.liveUrl) && (
                  <a
                    href={detailProject.liveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Live Deployment
                  </a>
                )}
                {detailProject.demoVideoUrl && isSafeUrl(detailProject.demoVideoUrl) && (
                  <a
                    href={detailProject.demoVideoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-50"
                  >
                    <Video className="w-3.5 h-3.5" />
                    Watch Demo Video
                  </a>
                )}
                {detailProject.reportUrl && isSafeUrl(detailProject.reportUrl) && (
                  <a
                    href={detailProject.reportUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {detailProject.reportName || 'Download Project Report'}
                  </a>
                )}
                {detailProject.supportingDocUrl && isSafeUrl(detailProject.supportingDocUrl) && (
                  <a
                    href={detailProject.supportingDocUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {detailProject.supportingDocName || 'Supporting Document'}
                  </a>
                )}
              </div>

              {(canManage || (actor && detailProject.submittedByUid === actor.uid)) &&
                detailProject.statusHistory &&
                detailProject.statusHistory.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <p className="text-xs font-semibold text-slate-700">Submission History</p>
                    <div className="space-y-1.5 text-xs">
                      {detailProject.statusHistory.map((h, i) => (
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
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Request Modifications Feedback Modal */}
      {feedbackModalProj && actor && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await reviewProject(
                feedbackModalProj,
                'modification_required',
                actor,
                feedbackText.trim()
              );
              setFeedbackModalProj(null);
              await onReload();
            }}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Request Project Modifications
            </h3>
            <p className="text-xs text-slate-600">
              Specify the updates required for "{feedbackModalProj.title}" so the submitter can
              revise and resubmit.
            </p>
            <textarea
              rows={3}
              required
              placeholder="Enter actionable reviewer feedback..."
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeedbackModalProj(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
              >
                Send Modification Request
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteProj)}
        title="Delete Project"
        description={`Are you sure you want to permanently delete "${confirmDeleteProj?.title}"?`}
        confirmLabel="Delete"
        busy={deletingProj}
        onConfirm={async () => {
          if (!actor || !confirmDeleteProj) return;
          setDeletingProj(true);
          try {
            await deleteProject(confirmDeleteProj.id, clubId, confirmDeleteProj.title, actor);
            setConfirmDeleteProj(null);
            await onReload();
          } finally {
            setDeletingProj(false);
          }
        }}
        onCancel={() => setConfirmDeleteProj(null)}
      />
    </div>
  );
}

// --- MEMBERS DIRECTORY ---
export function MembersSection({ members }: { members: ClubMembership[] }) {
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('All');

  const years = ['All', ...Array.from(new Set(members.map((m) => m.academicYear)))];
  const filtered = members.filter((m) => {
    if (yearFilter !== 'All' && m.academicYear !== yearFilter) return false;
    if (
      search.trim() &&
      !`${m.fullName} ${m.designation} ${m.department}`
        .toLowerCase()
        .includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Club Membership Directory</h2>
        <p className="text-sm text-slate-600 mt-1">
          Approved active members who opted into public directory listing. Personal contact
          details remain private.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name or designation..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
        >
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Users className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">No approved members listed yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((m) => (
            <div
              key={m.id}
              className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3.5"
            >
              {m.photoUrl ? (
                <SafeImage
                  src={m.photoUrl}
                  alt={m.fullName}
                  className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-sm font-bold text-slate-600 shrink-0">
                  {m.fullName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{m.fullName}</p>
                <p className="text-xs text-slate-600 truncate">
                  {m.designation} · {m.academicYear}
                </p>
                <p className="text-xs text-slate-500 truncate">{m.department}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// --- PERFORMANCE LEADERBOARD & MONTHLY PERFORMER ---
export function LeaderboardSection({
  clubId,
  transactions,
  rules,
  members,
  performers,
  canManage,
  actor,
  onReload,
}: {
  clubId: ClubId;
  transactions: ScoreTransaction[];
  rules: PerformanceRule[];
  members: ClubMembership[];
  performers: MonthlyPerformer[];
  canManage: boolean;
  actor: UserProfile | null;
  onReload: () => Promise<void>;
}) {
  const [period, setPeriod] = useState<'overall' | 'monthly' | 'weekly' | 'semester'>('overall');
  const [selectedMemberUid, setSelectedMemberUid] = useState<string | null>(null);
  const [showAwardForm, setShowAwardForm] = useState(false);

  const [targetMemberUid, setTargetMemberUid] = useState('');
  const [category, setCategory] = useState(PERFORMANCE_CATEGORIES[0]);
  const [points, setPoints] = useState('10');
  const [reason, setReason] = useState('');
  const [activityRefId, setActivityRefId] = useState('');
  const [isCorrection, setIsCorrection] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const currentMonth = new Date().toISOString().slice(0, 7);
  const currentSemester = `${new Date().getFullYear()}-${new Date().getMonth() >= 6 ? 'Odd' : 'Even'}`;

  const filteredTx = useMemo(() => {
    const now = Date.now();
    return transactions.filter((tx) => {
      if (period === 'monthly') return tx.periodMonth === currentMonth;
      if (period === 'semester') return tx.periodSemester === currentSemester;
      if (period === 'weekly') {
        const sec = (tx.createdAt as { seconds?: number })?.seconds || 0;
        return sec > 0 && now - sec * 1000 <= 7 * 24 * 60 * 60 * 1000;
      }
      return true;
    });
  }, [transactions, period, currentMonth, currentSemester]);

  const rankings = useMemo(() => {
    const map = new Map<
      string,
      { memberUid: string; memberName: string; totalPoints: number; entries: number }
    >();
    for (const tx of filteredTx) {
      const prev = map.get(tx.memberUid) || {
        memberUid: tx.memberUid,
        memberName: tx.memberName,
        totalPoints: 0,
        entries: 0,
      };
      prev.totalPoints += tx.points;
      prev.entries += 1;
      map.set(tx.memberUid, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.totalPoints - a.totalPoints);
  }, [filteredTx]);

  const memberHistory = useMemo(
    () =>
      selectedMemberUid
        ? transactions.filter((t) => t.memberUid === selectedMemberUid)
        : [],
    [transactions, selectedMemberUid]
  );

  const handleAward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !targetMemberUid) return;
    const member = members.find((m) => m.memberUid === targetMemberUid);
    if (!member) return;
    setSaving(true);
    setMsg('');
    try {
      await awardScorePoints(
        {
          clubId,
          memberUid: member.memberUid,
          memberName: member.fullName,
          category,
          points: Number(points),
          reason: reason.trim(),
          activityRefId: activityRefId.trim() || undefined,
          periodMonth: currentMonth,
          periodSemester: currentSemester,
          awardedByUid: actor.uid,
          awardedByName: actor.fullName,
          isCorrection,
        },
        actor
      );
      setReason('');
      setActivityRefId('');
      setShowAwardForm(false);
      setMsg('Score transaction recorded with audit trail.');
      await onReload();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to record score.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Performance Leaderboard</h2>
          <p className="text-sm text-slate-600 mt-1">
            Rankings calculated exclusively from audited club contribution transactions.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowAwardForm(!showAwardForm)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Award / Adjust Points
          </button>
        )}
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
          {msg}
        </div>
      )}

      {showAwardForm && canManage && (
        <form
          onSubmit={handleAward}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">
            Record Score Transaction
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <select
              required
              value={targetMemberUid}
              onChange={(e) => setTargetMemberUid(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              <option value="">Select Approved Member...</option>
              {members.map((m) => (
                <option key={m.memberUid} value={m.memberUid}>
                  {m.fullName} ({m.studentId})
                </option>
              ))}
            </select>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                const rule = rules.find((r) => r.category === e.target.value);
                if (rule) setPoints(String(rule.defaultPoints));
              }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              {PERFORMANCE_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input
              type="number"
              required
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              placeholder="Points (negative for correction)"
              className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              required
              placeholder="Contribution reason / activity description"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Unique Activity Ref ID (prevents duplicate awards)"
              value={activityRefId}
              onChange={(e) => setActivityRefId(e.target.value)}
              className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={isCorrection}
                onChange={(e) => setIsCorrection(e.target.checked)}
              />
              Mark as administrative score correction
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAwardForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
              >
                {saving ? 'Recording...' : 'Record Points'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {(
          [
            ['overall', 'Overall'],
            ['semester', 'Semester'],
            ['monthly', 'This Month'],
            ['weekly', 'This Week'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setPeriod(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              period === key
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {rankings.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Trophy className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">
            No performance score records for this period yet.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Rankings appear automatically once coordinators record verified member contributions.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">Rank</th>
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4 text-right">Contributions</th>
                <th className="py-3 px-4 text-right">Total Points</th>
                <th className="py-3 px-4 text-right">History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {rankings.map((row, idx) => (
                <tr key={row.memberUid} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-700">
                    #{idx + 1}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900">{row.memberName}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                    {row.entries}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                    {row.totalPoints}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedMemberUid(
                          selectedMemberUid === row.memberUid ? null : row.memberUid
                        )
                      }
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      {selectedMemberUid === row.memberUid ? 'Hide' : 'View Log'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedMemberUid && memberHistory.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Audited Score History — {memberHistory[0].memberName}
          </h3>
          <div className="divide-y divide-slate-100 text-xs">
            {memberHistory.map((tx) => (
              <div key={tx.id} className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-slate-900">
                    {tx.category} · {tx.reason}
                  </p>
                  <p className="text-slate-500">
                    Awarded by {tx.awardedByName} · {tx.periodMonth}
                    {tx.isCorrection ? ' · Correction' : ''}
                  </p>
                </div>
                <span
                  className={`font-mono tabular-nums font-bold ${
                    tx.points >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {tx.points >= 0 ? `+${tx.points}` : tx.points}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Monthly Performer Archive */}
      <div className="space-y-4 pt-4 border-t border-slate-200">
        <h3 className="text-lg font-bold text-slate-900">Monthly Performer Archive</h3>
        {performers.length === 0 ? (
          <p className="text-xs text-slate-500">
            No approved Monthly Performers published yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {performers.map((p) => (
              <div
                key={p.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-2"
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {p.monthLabel} · {p.academicYear}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {p.totalPoints} pts
                  </span>
                </div>
                <p className="text-base font-bold text-slate-900">{p.memberName}</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {p.contributionSummary}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// --- TIMELINE ---
export function TimelineSection({
  clubId,
  entries,
  canManage,
  actor,
  onReload,
}: {
  clubId: ClubId;
  entries: TimelineEntry[];
  canManage: boolean;
  actor: UserProfile | null;
  onReload: () => Promise<void>;
}) {
  const [catFilter, setCatFilter] = useState('All');
  const [yearFilter, setYearFilter] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(TIMELINE_CATEGORIES[0]);
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteTl, setConfirmDeleteTl] = useState<TimelineEntry | null>(null);

  const years = ['All', ...Array.from(new Set(entries.map((e) => String(e.year))))];
  const filtered = entries.filter((e) => {
    if (catFilter !== 'All' && e.category !== catFilter) return false;
    if (yearFilter !== 'All' && String(e.year) !== yearFilter) return false;
    return true;
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    setSaving(true);
    try {
      await createTimelineEntry(
        {
          clubId,
          title: title.trim(),
          description: description.trim(),
          category,
          entryDate,
          year: Number(entryDate.slice(0, 4)) || new Date().getFullYear(),
          imageUrl: imageUrl || undefined,
          linkedEntityType: 'manual',
          createdBy: actor.uid,
        },
        actor
      );
      setTitle('');
      setDescription('');
      setImageUrl('');
      setShowForm(false);
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Club Activity Timeline</h2>
          <p className="text-sm text-slate-600 mt-1">
            Chronological history from club inauguration to latest milestones.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Add Milestone
          </button>
        )}
      </div>

      {showForm && canManage && (
        <form
          onSubmit={handleAdd}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              required
              placeholder="Milestone Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              {TIMELINE_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input
              type="date"
              required
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <textarea
            rows={2}
            required
            placeholder="Milestone description..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <FileUploader
            bucket="gallery"
            label="Milestone Photograph (optional)"
            currentUrl={imageUrl}
            onUploaded={(res) => setImageUrl(res.url)}
            onClear={() => setImageUrl('')}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
            >
              {saving ? 'Saving...' : 'Save Milestone'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-3">
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Categories</option>
          {TIMELINE_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
        >
          {years.map((y) => (
            <option key={y}>{y === 'All' ? 'All Years' : y}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Clock className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">No timeline milestones recorded yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row gap-4 justify-between"
            >
              <div className="space-y-1.5">
                <p className="text-xs text-slate-500">
                  {item.entryDate} · {item.category}
                </p>
                <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
              </div>
              <div className="flex items-start gap-3 shrink-0">
                {item.imageUrl && (
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-24 h-16 rounded-lg object-cover border border-slate-200"
                  />
                )}
                {canManage && actor && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTl(item)}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteTl)}
        title="Delete Timeline Milestone"
        description={`Are you sure you want to delete "${confirmDeleteTl?.title}"?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!actor || !confirmDeleteTl) return;
          await deleteTimelineEntry(confirmDeleteTl.id, clubId, confirmDeleteTl.title, actor);
          setConfirmDeleteTl(null);
          await onReload();
        }}
        onCancel={() => setConfirmDeleteTl(null)}
      />
    </div>
  );
}

// --- CERTIFICATES ---
export function CertificatesSection({
  clubId,
  clubName,
  certificates,
  members = [],
  canManage = false,
  actor = null,
  emailVerified = false,
  onReload,
}: {
  clubId?: ClubId;
  clubName?: string;
  certificates: CertificateRecord[];
  members?: ClubMembership[];
  canManage?: boolean;
  actor?: UserProfile | null;
  emailVerified?: boolean;
  onReload?: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [eventFilter, setEventFilter] = useState('All');
  const [yearFilter, setYearFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'recipient'>('newest');

  const [showForm, setShowForm] = useState(false);
  const [editingCert, setEditingCert] = useState<CertificateRecord | null>(null);
  const [recipientUid, setRecipientUid] = useState('');
  const [recipientName, setRecipientName] = useState(actor?.fullName || '');
  const [recipientStudentId, setRecipientStudentId] = useState(actor?.studentId || '');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [certificateType, setCertificateType] = useState(CERTIFICATE_TYPES[0]);
  const [issuingOrganization, setIssuingOrganization] = useState('');
  const [externalCertificateId, setExternalCertificateId] = useState('');
  const [title, setTitle] = useState('');
  const [eventName, setEventName] = useState('');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [signatoryName, setSignatoryName] = useState(actor?.fullName || '');
  const [signatoryDesignation, setSignatoryDesignation] = useState(
    'Faculty Coordinator — Dept. of CSE'
  );
  const [publicationStatus, setPublicationStatus] = useState<'published' | 'draft'>('published');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const [revokeTarget, setRevokeTarget] = useState<CertificateRecord | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [confirmDeleteCert, setConfirmDeleteCert] = useState<CertificateRecord | null>(null);

  const seniorAccess = Boolean(
    canManage && clubId && isSeniorClubAdmin(actor, clubId, actor?.email, emailVerified)
  );
  const canSubmitOwn = Boolean(actor && emailVerified && clubId && !seniorAccess);

  const eventOptions = useMemo(
    () => ['All', ...Array.from(new Set(certificates.map((c) => c.eventName).filter(Boolean)))],
    [certificates]
  );

  const yearOptions = useMemo(
    () => [
      'All',
      ...Array.from(new Set(certificates.map((c) => c.issueDate.slice(0, 4)).filter(Boolean)))
        .sort()
        .reverse(),
    ],
    [certificates]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = certificates.filter((c) => {
      if (catFilter !== 'All' && c.certificateType !== catFilter) return false;
      if (eventFilter !== 'All' && c.eventName !== eventFilter) return false;
      if (yearFilter !== 'All' && !c.issueDate.startsWith(yearFilter)) return false;
      if (
        q &&
        !`${c.certificateNumber} ${c.recipientName} ${c.recipientStudentId || ''} ${c.title} ${c.eventName} ${c.issuingOrganization || ''} ${c.externalCertificateId || ''} ${c.description || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return a.issueDate.localeCompare(b.issueDate);
      if (sortBy === 'recipient') return a.recipientName.localeCompare(b.recipientName);
      return b.issueDate.localeCompare(a.issueDate);
    });
  }, [certificates, search, catFilter, eventFilter, yearFilter, sortBy]);

  const resetForm = () => {
    setEditingCert(null);
    setRecipientUid('');
    setRecipientName(seniorAccess ? '' : actor?.fullName || '');
    setRecipientStudentId(seniorAccess ? '' : actor?.studentId || '');
    setRecipientEmail('');
    setCertificateType(CERTIFICATE_TYPES[0]);
    setIssuingOrganization(seniorAccess ? clubName || 'GITAMW Technical Club' : '');
    setExternalCertificateId('');
    setTitle('');
    setEventName('');
    setIssueDate(new Date().toISOString().slice(0, 10));
    setDescription('');
    setFileUrl('');
    setFileName('');
    setSignatoryName(actor?.fullName || '');
    setSignatoryDesignation('Faculty Coordinator — Dept. of CSE');
    setPublicationStatus('published');
  };

  const openEditForm = (cert: CertificateRecord) => {
    setEditingCert(cert);
    setRecipientUid(cert.recipientUid || '');
    setRecipientName(cert.recipientName);
    setRecipientStudentId(cert.recipientStudentId || '');
    setRecipientEmail('');
    setCertificateType(cert.certificateType);
    setIssuingOrganization(cert.issuingOrganization || cert.signatoryName || '');
    setExternalCertificateId(cert.externalCertificateId || '');
    setTitle(cert.title);
    setEventName(cert.eventName);
    setIssueDate(cert.issueDate);
    setDescription(cert.description || '');
    setFileUrl(cert.fileUrl || '');
    setFileName(cert.fileName || '');
    setSignatoryName(cert.signatoryName);
    setSignatoryDesignation(cert.signatoryDesignation);
    setPublicationStatus(cert.publicationStatus || 'published');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !clubId || !clubName) return;
    setSaving(true);
    setMsg('');
    try {
      if (!seniorAccess) {
        if (!emailVerified) {
          setMsg('Please verify your email address before submitting a certificate.');
          setSaving(false);
          return;
        }
        if (editingCert) {
          await resubmitUserCertificate(
            editingCert,
            {
              certificateType,
              issuingOrganization: issuingOrganization.trim(),
              externalCertificateId: externalCertificateId.trim(),
              recipientName: recipientName.trim() || actor.fullName,
              recipientStudentId: recipientStudentId.trim(),
              title: title.trim(),
              description: description.trim(),
              eventName: eventName.trim(),
              issueDate,
              fileUrl,
              fileName,
            },
            actor
          );
          setMsg(
            `Certificate ${editingCert.certificateNumber} updated and resubmitted for approval.`
          );
        } else {
          const submitted = await submitUserCertificate(
            {
              clubId,
              clubName,
              certificateType,
              issuingOrganization: issuingOrganization.trim(),
              externalCertificateId: externalCertificateId.trim() || undefined,
              recipientName: recipientName.trim() || actor.fullName,
              recipientStudentId: recipientStudentId.trim() || undefined,
              title: title.trim(),
              description: description.trim() || undefined,
              eventName: eventName.trim(),
              issueDate,
              fileUrl: fileUrl || undefined,
              fileName: fileName || undefined,
            },
            actor
          );
          setMsg(
            `Certificate ${submitted.certificateNumber} submitted with Pending status. It will appear publicly once verified by the Club President or Faculty Coordinator.`
          );
        }
      } else if (editingCert) {
        await updateCertificate(
          editingCert,
          {
            certificateType,
            issuingOrganization: issuingOrganization.trim() || undefined,
            externalCertificateId: externalCertificateId.trim() || undefined,
            recipientUid: recipientUid || undefined,
            recipientName: recipientName.trim(),
            recipientStudentId: recipientStudentId.trim() || undefined,
            title: title.trim(),
            description: description.trim() || undefined,
            eventName: eventName.trim(),
            issueDate,
            fileUrl: fileUrl || undefined,
            fileName: fileName || undefined,
            signatoryName: signatoryName.trim() || actor.fullName,
            signatoryDesignation: signatoryDesignation.trim(),
            publicationStatus,
            approvalStatus:
              publicationStatus === 'published'
                ? 'approved'
                : editingCert.approvalStatus || 'approved',
          },
          actor
        );
        setMsg(`Updated certificate ${editingCert.certificateNumber}.`);
      } else {
        const issued = await issueCertificate(
          {
            clubId,
            clubName,
            certificateType,
            issuingOrganization: issuingOrganization.trim() || undefined,
            externalCertificateId: externalCertificateId.trim() || undefined,
            recipientUid: recipientUid || undefined,
            recipientName: recipientName.trim(),
            recipientStudentId: recipientStudentId.trim() || undefined,
            title: title.trim(),
            description: description.trim() || undefined,
            eventName: eventName.trim(),
            issueDate,
            fileUrl: fileUrl || undefined,
            fileName: fileName || undefined,
            signatoryName: signatoryName.trim() || actor.fullName,
            signatoryDesignation: signatoryDesignation.trim(),
            publicationStatus,
            issuedByUid: actor.uid,
          },
          actor
        );

        if (recipientEmail.trim() && publicationStatus === 'published') {
          await sendTransactionalEmail({
            clubId,
            clubName,
            category: 'Certificates',
            recipientEmail: recipientEmail.trim(),
            subject: `Certificate Issued: ${title.trim()} (${issued.certificateNumber})`,
            text: `Congratulations ${recipientName.trim()},\n\nYour certificate "${title.trim()}" (${issued.certificateNumber}) has been issued by ${clubName}.\n\nVerify online at: ${window.location.origin}/verify/certificate/${issued.certificateNumber}`,
            dedupKey: `cert_${issued.certificateNumber}`,
            sentByUid: actor.uid,
          });
        }
        setMsg(`Certificate ${issued.certificateNumber} saved (${publicationStatus}).`);
      }
      resetForm();
      setShowForm(false);
      if (onReload) await onReload();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to save certificate.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Club Certificates</h2>
          <p className="text-sm text-slate-600 mt-1">
            Search verified club certificates, submit your own earned certificates for approval,
            or verify authenticity by Certificate ID.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {(seniorAccess || canSubmitOwn) && clubId && (
            <button
              type="button"
              onClick={() => {
                if (showForm) {
                  resetForm();
                  setShowForm(false);
                } else {
                  resetForm();
                  setShowForm(true);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {showForm
                ? 'Close Form'
                : seniorAccess
                ? 'Issue / Upload Certificate'
                : 'Submit My Certificate'}
            </button>
          )}
          {actor && !emailVerified && !seniorAccess && clubId && (
            <Link
              to="/dashboard"
              className="px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap"
            >
              Verify Email to Submit Certificate
            </Link>
          )}
          <Link
            to="/verify"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Award className="w-4 h-4" />
            Open Verification Page
          </Link>
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
          {msg}
        </div>
      )}

      {showForm && (seniorAccess || canSubmitOwn) && clubId && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              {editingCert
                ? `Edit Certificate (${editingCert.certificateNumber})`
                : seniorAccess
                ? 'Issue / Upload Club Certificate'
                : 'Submit Certificate for Verification'}
            </h3>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {seniorAccess && (
              <select
                value={recipientUid}
                onChange={(e) => {
                  const uid = e.target.value;
                  setRecipientUid(uid);
                  const m = members.find((mem) => mem.memberUid === uid);
                  if (m) {
                    setRecipientName(m.fullName);
                    setRecipientStudentId(m.studentId);
                  }
                }}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Link Club Member (optional)</option>
                {members.map((m) => (
                  <option key={m.id} value={m.memberUid}>
                    {m.fullName} ({m.studentId})
                  </option>
                ))}
              </select>
            )}
            <select
              value={certificateType}
              onChange={(e) => setCertificateType(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              {CERTIFICATE_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <input
              type="date"
              required
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            {!seniorAccess && (
              <input
                type="text"
                required
                placeholder="Issuing Organization (e.g. Coursera, NPTEL, IEEE, GITAMW)"
                value={issuingOrganization}
                onChange={(e) => setIssuingOrganization(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Recipient / Student Full Name"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Registration / Student ID"
              value={recipientStudentId}
              onChange={(e) => setRecipientStudentId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            {seniorAccess && !editingCert ? (
              <input
                type="email"
                placeholder="Recipient Email (optional notice)"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            ) : (
              <input
                type="text"
                placeholder="External Certificate / Credential ID (optional)"
                value={externalCertificateId}
                onChange={(e) => setExternalCertificateId(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Certificate Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Related Event / Workshop / Course Name"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            {seniorAccess && (
              <>
                <input
                  type="text"
                  required
                  placeholder="Authorized Signatory Name"
                  value={signatoryName}
                  onChange={(e) => setSignatoryName(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Signatory Designation"
                  value={signatoryDesignation}
                  onChange={(e) => setSignatoryDesignation(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </>
            )}
          </div>

          <textarea
            rows={2}
            placeholder="Certificate description / skills earned (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />

          <FileUploader
            bucket="certificates"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            label={
              seniorAccess
                ? 'Certificate Image or PDF File (optional — or auto-generate official QR PNG)'
                : 'Upload Certificate PDF or Image'
            }
            currentUrl={fileUrl}
            onUploaded={(res) => {
              setFileUrl(res.url);
              setFileName(res.fileName);
            }}
            onClear={() => {
              setFileUrl('');
              setFileName('');
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {seniorAccess ? (
              <select
                value={publicationStatus}
                onChange={(e) =>
                  setPublicationStatus(e.target.value as 'published' | 'draft')
                }
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="published">Published (Visible &amp; Verifiable)</option>
                <option value="draft">Draft (Admins Only)</option>
              </select>
            ) : (
              <span className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                Submitted certificates start as Pending and are reviewed by your Club President or
                Faculty Coordinator before publishing.
              </span>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg disabled:opacity-50"
              >
                {saving
                  ? 'Saving...'
                  : editingCert
                  ? seniorAccess
                    ? 'Update Certificate'
                    : 'Resubmit Certificate'
                  : seniorAccess
                  ? 'Save Certificate'
                  : 'Submit Certificate'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap gap-2.5 items-center">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by student name, ID, event, or cert ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Categories</option>
          {CERTIFICATE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        {eventOptions.length > 1 && (
          <select
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            {eventOptions.map((ev) => (
              <option key={ev} value={ev}>
                {ev === 'All' ? 'All Events' : ev}
              </option>
            ))}
          </select>
        )}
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
          onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'recipient')}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="recipient">Recipient A–Z</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <CertificateEmptyState />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((cert) => {
            const isOwner = Boolean(actor && cert.submittedByUid === actor.uid);
            const approval = cert.approvalStatus || 'approved';
            const canMemberResubmit = Boolean(
              !seniorAccess &&
                isOwner &&
                emailVerified &&
                (approval === 'pending' || approval === 'modification_required')
            );
            const showStatusBanner =
              (isOwner || seniorAccess) &&
              (approval !== 'approved' || Boolean(cert.reviewFeedback));
            return (
              <CertificateCard
                key={cert.id}
                certificate={cert}
                actionSlot={
                  seniorAccess || canMemberResubmit || showStatusBanner ? (
                    <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                      {showStatusBanner && (
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                          <StatusBadge status={approval} />
                          {cert.reviewFeedback && (
                            <span className="text-[11px] text-slate-700">
                              <strong className="font-semibold">Reviewer Note:</strong>{' '}
                              {cert.reviewFeedback}
                            </span>
                          )}
                        </div>
                      )}
                      {canMemberResubmit && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => openEditForm(cert)}
                            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit &amp; Resubmit
                          </button>
                        </div>
                      )}
                      {seniorAccess && actor && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            {(approval === 'approved' || cert.publicationStatus === 'published') && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await updateCertificate(
                                    cert,
                                    {
                                      publicationStatus:
                                        cert.publicationStatus === 'draft' ? 'published' : 'draft',
                                    },
                                    actor
                                  );
                                  if (onReload) await onReload();
                                }}
                                className="font-medium text-slate-600 hover:text-slate-900"
                              >
                                {cert.publicationStatus === 'draft' ? 'Publish' : 'Move to Draft'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditForm(cert)}
                              className="font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                          </div>
                          <div className="flex items-center gap-3">
                            {cert.status === 'valid' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRevokeReason('');
                                  setRevokeTarget(cert);
                                }}
                                className="font-medium text-amber-700 hover:underline inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Revoke
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCert(cert)}
                              className="font-medium text-red-600 hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : undefined
                }
              />
            );
          })}
        </div>
      )}

      {/* Revoke Certificate Modal */}
      {revokeTarget && actor && (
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
                revokeReason.trim() || 'Revoked by club administrator',
                actor
              );
              setRevokeTarget(null);
              if (onReload) await onReload();
            }}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">Revoke Certificate</h3>
            <p className="text-xs text-slate-600">
              Revoking <span className="font-mono">{revokeTarget.certificateNumber}</span> for{' '}
              <span className="font-medium">{revokeTarget.recipientName}</span> will show it as
              revoked on public verification checks.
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

      <ConfirmDialog
        open={Boolean(confirmDeleteCert)}
        title="Delete Certificate"
        description={`Are you sure you want to permanently delete certificate "${confirmDeleteCert?.certificateNumber}" for ${confirmDeleteCert?.recipientName}?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!actor || !confirmDeleteCert || !clubId) return;
          await deleteCertificate(
            confirmDeleteCert.id,
            clubId,
            confirmDeleteCert.certificateNumber,
            actor
          );
          setConfirmDeleteCert(null);
          if (onReload) await onReload();
        }}
        onCancel={() => setConfirmDeleteCert(null)}
      />
    </div>
  );
}

// --- FEEDBACK ---
export function FeedbackSection({
  clubId,
  clubName,
  actor,
}: {
  clubId: ClubId;
  clubName: string;
  actor: UserProfile | null;
}) {
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [name, setName] = useState(actor?.fullName || '');
  const [email, setEmail] = useState(actor?.email || '');
  const [category, setCategory] = useState(FEEDBACK_CATEGORIES[0]);
  const [rating, setRating] = useState(5);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (description.trim().length < 5) {
      setError('Please enter at least 5 characters of feedback.');
      return;
    }
    setSubmitting(true);
    try {
      await submitFeedback({
        clubId,
        submitterUid: isAnonymous ? undefined : actor?.uid,
        name: isAnonymous ? undefined : name.trim() || undefined,
        email: isAnonymous ? undefined : email.trim() || undefined,
        category,
        rating,
        description: description.trim(),
        isAnonymous,
      });
      setSubmitted(true);
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Share Feedback — {clubName}</h2>
        <p className="text-sm text-slate-600 mt-1">
          Feedback submissions are strictly private and visible only to authorized faculty
          coordinators and club administrators.
        </p>
      </div>

      {submitted ? (
        <div className="bg-white border border-emerald-200 rounded-xl p-8 text-center space-y-3">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
          <h3 className="text-lg font-semibold text-slate-900">
            Thank you for your feedback
          </h3>
          <p className="text-sm text-slate-600">
            Your feedback for {clubName} has been recorded for faculty review.
          </p>
          <button
            type="button"
            onClick={() => setSubmitted(false)}
            className="px-4 py-2 text-xs font-semibold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Submit Another Response
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
            />
            Submit anonymously (omit name and email)
          </label>

          {!isAnonymous && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Name (optional)
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                {FEEDBACK_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Rating (1 to 5 Stars)
              </label>
              <div className="flex items-center gap-1.5 py-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= rating
                          ? 'text-amber-500 fill-amber-500'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-2 text-xs font-mono text-slate-600">{rating}/5</span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Feedback Description
            </label>
            <textarea
              rows={4}
              required
              minLength={5}
              placeholder="Be the first to share your feedback or suggestions for improvement..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Submitting...' : 'Submit Feedback'}
          </button>
        </form>
      )}
    </div>
  );
}

// --- JOIN OUR CLUB ---
export function JoinClubSection({
  clubId,
  clubName,
  actor,
  emailVerified,
  existingApplication,
  onSubmitted,
}: {
  clubId: ClubId;
  clubName: string;
  actor: UserProfile | null;
  emailVerified: boolean;
  existingApplication?: MembershipApplication;
  onSubmitted: () => Promise<void>;
}) {
  const [fullName, setFullName] = useState(actor?.fullName || '');
  const [studentId, setStudentId] = useState(actor?.studentId || '');
  const [department, setDepartment] = useState(
    actor?.department || 'Computer Science and Engineering'
  );
  const [academicYear, setAcademicYear] = useState(actor?.academicYear || 'II Year');
  const [section, setSection] = useState('');
  const [email, setEmail] = useState(actor?.email || '');
  const [contactNumber, setContactNumber] = useState('');
  const [areasOfInterest, setAreasOfInterest] = useState('');
  const [technicalSkills, setTechnicalSkills] = useState('');
  const [motivation, setMotivation] = useState('');
  const [editingRevision, setEditingRevision] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const startRevision = (app: MembershipApplication) => {
    setFullName(app.fullName);
    setStudentId(app.studentId);
    setDepartment(app.department);
    setAcademicYear(app.academicYear);
    setSection(app.section || '');
    setEmail(app.email);
    setContactNumber(app.contactNumber);
    setAreasOfInterest(app.areasOfInterest);
    setTechnicalSkills(app.technicalSkills);
    setMotivation(app.motivation);
    setError('');
    setEditingRevision(true);
  };

  if (!actor) {
    return (
      <div className="max-w-xl bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
        <UserPlus className="w-8 h-8 text-slate-600 mx-auto" />
        <h2 className="text-xl font-bold text-slate-900">Join {clubName}</h2>
        <p className="text-sm text-slate-600">
          Please sign in with your student account to submit a membership application and track
          approval status.
        </p>
        <Link
          to="/login"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
        >
          Sign In to Apply
        </Link>
      </div>
    );
  }

  if ((existingApplication && !editingRevision) || success) {
    const status = existingApplication?.status || 'pending';
    return (
      <div className="max-w-2xl bg-white border border-slate-200 rounded-xl p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono text-slate-500">
              {existingApplication ? `Application ID: ${existingApplication.id}` : 'Submitted'}
            </p>
            <h2 className="text-xl font-bold text-slate-900 mt-0.5">{clubName}</h2>
          </div>
          <StatusBadge status={status} />
        </div>
        <p className="text-sm text-slate-600">
          {status === 'approved'
            ? 'Your membership has been approved by both the Club President and Faculty Coordinator. Approved membership records are locked against direct member edits—view and download your Digital Club ID from your personal dashboard.'
            : status === 'rejected'
            ? `Your application was reviewed and declined. ${existingApplication?.reviewNotes || ''}`
            : status === 'modification_required'
            ? `Modifications were requested by the review committee: ${existingApplication?.reviewNotes || 'Please update your details and resubmit.'}`
            : status === 'under_review'
            ? 'Your application is currently under review by the Club President and Faculty Coordinator.'
            : 'Joining this club requires dual approval from both the Club President and the Club Faculty Coordinator.'}
        </p>

        {existingApplication && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 block">1. Club President</span>
                <span
                  className={`font-semibold capitalize ${
                    (existingApplication.presidentApprovalStatus || 'pending') === 'approved'
                      ? 'text-emerald-700'
                      : existingApplication.presidentApprovalStatus === 'rejected'
                      ? 'text-red-700'
                      : 'text-amber-700'
                  }`}
                >
                  {(existingApplication.presidentApprovalStatus || 'pending').replace(/_/g, ' ')}
                </span>
                {existingApplication.presidentReviewNotes && (
                  <p className="text-slate-600 mt-1">{existingApplication.presidentReviewNotes}</p>
                )}
              </div>
              <div>
                <span className="text-slate-500 block">2. Faculty Coordinator</span>
                <span
                  className={`font-semibold capitalize ${
                    (existingApplication.facultyApprovalStatus || 'pending') === 'approved'
                      ? 'text-emerald-700'
                      : existingApplication.facultyApprovalStatus === 'rejected'
                      ? 'text-red-700'
                      : 'text-amber-700'
                  }`}
                >
                  {(existingApplication.facultyApprovalStatus || 'pending').replace(/_/g, ' ')}
                </span>
                {existingApplication.facultyReviewNotes && (
                  <p className="text-slate-600 mt-1">{existingApplication.facultyReviewNotes}</p>
                )}
              </div>
            </div>

            {existingApplication.statusHistory && existingApplication.statusHistory.length > 0 && (
              <div className="space-y-1.5 text-xs">
                <p className="font-semibold text-slate-700">Application History</p>
                {existingApplication.statusHistory.map((h, idx) => (
                  <div
                    key={`${h.timestamp}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80"
                  >
                    <div>
                      <span className="font-semibold capitalize text-slate-800">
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
            )}
          </>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {existingApplication?.status === 'modification_required' && emailVerified && (
            <button
              type="button"
              onClick={() => startRevision(existingApplication)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-600"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit &amp; Resubmit Application
            </button>
          )}
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
          >
            Go to My Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!emailVerified) {
      setError('Please verify your email address before submitting an application.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingRevision && existingApplication) {
        await resubmitMembershipApplication(
          existingApplication,
          {
            fullName: fullName.trim(),
            studentId: studentId.trim(),
            department: department.trim(),
            academicYear,
            section: section.trim(),
            email: email.trim(),
            contactNumber: contactNumber.trim(),
            areasOfInterest: areasOfInterest.trim(),
            technicalSkills: technicalSkills.trim(),
            motivation: motivation.trim(),
          },
          actor
        );
        setEditingRevision(false);
        setSuccess(true);
      } else {
        await submitMembershipApplication({
          clubId,
          applicantUid: actor.uid,
          fullName: fullName.trim(),
          studentId: studentId.trim(),
          department: department.trim(),
          academicYear,
          section: section.trim() || undefined,
          email: email.trim(),
          contactNumber: contactNumber.trim(),
          areasOfInterest: areasOfInterest.trim(),
          technicalSkills: technicalSkills.trim(),
          motivation: motivation.trim(),
        });
        setSuccess(true);
      }
      await onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {editingRevision ? `Revise & Resubmit — ${clubName}` : `Apply to Join ${clubName}`}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Submit your student application. Approved members receive an active Digital Club ID
            with QR verification.
          </p>
        </div>
        {editingRevision && (
          <button
            type="button"
            onClick={() => setEditingRevision(false)}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
          >
            Cancel Revision
          </button>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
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
              Registration / Student ID
            </label>
            <input
              type="text"
              required
              placeholder="e.g. 23XX1A0501"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
            <input
              type="text"
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Academic Year
              </label>
              <select
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option>I Year</option>
                <option>II Year</option>
                <option>III Year</option>
                <option>IV Year</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Section</label>
              <input
                type="text"
                required
                maxLength={20}
                placeholder="e.g. A"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Contact Number
            </label>
            <input
              type="tel"
              required
              minLength={6}
              placeholder="+91 9XXXXXXXXX"
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Areas of Interest
          </label>
          <input
            type="text"
            required
            placeholder={
              clubId === 'cyber-aegis'
                ? 'e.g. Ethical Hacking, Cryptography, Network Security'
                : 'e.g. Machine Learning, NLP, Data Visualization'
            }
            value={areasOfInterest}
            onChange={(e) => setAreasOfInterest(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Technical Skills
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Python, Linux, SQL, JavaScript"
            value={technicalSkills}
            onChange={(e) => setTechnicalSkills(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Motivation for Joining
          </label>
          <textarea
            rows={3}
            required
            minLength={5}
            placeholder="Share what you hope to learn and contribute..."
            value={motivation}
            onChange={(e) => setMotivation(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
        >
          {submitting
            ? 'Submitting Application...'
            : editingRevision
            ? 'Resubmit Membership Application'
            : 'Submit Membership Application'}
        </button>
      </form>
    </div>
  );
}
