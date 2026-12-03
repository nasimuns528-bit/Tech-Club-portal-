import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Trash2,
  Pin,
  Archive,
  Search,
  Download,
  ExternalLink,
  Calendar,
  MapPin,
  CheckCircle2,
  X,
  FileText,
  Trophy,
  Image as ImageIcon,
  Pencil,
  Eye,
  LayoutGrid,
  List,
  ChevronLeft,
  ChevronRight,
  Columns3,
} from 'lucide-react';
import {
  Achievement,
  AchievementLevel,
  Announcement,
  ClubEvent,
  ClubId,
  ClubReport,
  EventRegistration,
  GalleryImage,
  UserProfile,
} from '../../types/portal';
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_LEVELS,
  ANNOUNCEMENT_CATEGORIES,
  GALLERY_CATEGORIES,
  REPORT_CATEGORIES,
} from '../../lib/clubDefaults';
import { isSafeUrl } from '../../lib/firebase';
import { SafeImage } from '../common/SafeImage';
import { FileUploader, MultiImageUploader } from '../common/FileUploader';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { StatusBadge } from '../common/StatusBadge';
import {
  addGalleryImage,
  addReport,
  createAchievement,
  createAnnouncement,
  createEvent,
  deleteAchievement,
  deleteAnnouncement,
  deleteEvent,
  deleteGalleryImage,
  deleteReport,
  registerForEvent,
  resubmitAchievement,
  updateAchievement,
  updateAnnouncement,
  updateEvent,
  updateGalleryImage,
} from '../../services/portalService';

// --- ACHIEVEMENTS ---
export function AchievementsSection({
  clubId,
  items,
  canManage,
  canUpload = canManage,
  isActiveMember = false,
  emailVerified = false,
  actor,
  onReload,
}: {
  clubId: ClubId;
  items: Achievement[];
  canManage: boolean;
  canUpload?: boolean;
  isActiveMember?: boolean;
  emailVerified?: boolean;
  actor: UserProfile | null;
  onReload: () => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<Achievement | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(ACHIEVEMENT_CATEGORIES[0]);
  const [level, setLevel] = useState<AchievementLevel>('College');
  const [eventName, setEventName] = useState('');
  const [achievementDate, setAchievementDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [teamText, setTeamText] = useState('');
  const [recognitionDetails, setRecognitionDetails] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [certificateUrl, setCertificateUrl] = useState('');
  const [status, setStatus] = useState<'published' | 'draft'>(
    canManage ? 'published' : 'draft'
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Public filter/view controls
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('All');
  const [filterLevel, setFilterLevel] = useState('All');
  const [filterYear, setFilterYear] = useState('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'timeline'>('grid');

  // Detail & Delete modal state
  const [detailItem, setDetailItem] = useState<Achievement | null>(null);
  const [detailPhotoIdx, setDetailPhotoIdx] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState<Achievement | null>(null);
  const [deleting, setDeleting] = useState(false);

  const resetForm = () => {
    setEditingItem(null);
    setTitle('');
    setCategory(ACHIEVEMENT_CATEGORIES[0]);
    setLevel('College');
    setEventName('');
    setAchievementDate(new Date().toISOString().slice(0, 10));
    setTeamText('');
    setRecognitionDetails('');
    setDescription('');
    setImageUrls([]);
    setCertificateUrl('');
    setStatus(canManage ? 'published' : 'draft');
    setError('');
  };

  const openCreateForm = () => {
    resetForm();
    setNotice('');
    setShowForm(true);
  };

  const openEditForm = (item: Achievement) => {
    setEditingItem(item);
    setTitle(item.title);
    setCategory(item.category);
    setLevel(item.level || 'College');
    setEventName(item.eventName);
    setAchievementDate(item.achievementDate);
    setTeamText((item.teamMembers || []).join(', '));
    setRecognitionDetails(item.recognitionDetails || '');
    setDescription(item.description);
    const imgs =
      item.imageUrls && item.imageUrls.length > 0
        ? item.imageUrls
        : item.imageUrl
        ? [item.imageUrl]
        : [];
    setImageUrls(imgs);
    setCertificateUrl(item.certificateUrl || '');
    setStatus(item.status);
    setError('');
    setShowForm(true);
  };

  const categories = useMemo(
    () => ['All', ...Array.from(new Set([...ACHIEVEMENT_CATEGORIES, ...items.map((i) => i.category)]))],
    [items]
  );
  const years = useMemo(
    () => ['All', ...Array.from(new Set(items.map((i) => i.achievementDate.slice(0, 4)).filter(Boolean)))].sort().reverse(),
    [items]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((i) => {
      if (filterCat !== 'All' && i.category !== filterCat) return false;
      if (filterLevel !== 'All' && (i.level || 'College') !== filterLevel) return false;
      if (filterYear !== 'All' && !i.achievementDate.startsWith(filterYear)) return false;
      if (
        q &&
        !`${i.title} ${i.eventName} ${i.category} ${i.recognitionDetails || ''} ${i.description} ${(i.teamMembers || []).join(' ')}`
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
  }, [items, search, filterCat, filterLevel, filterYear, sortBy]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    setSaving(true);
    setError('');
    try {
      const teamMembers = teamText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const primaryImg = imageUrls[0] || undefined;
      const enforcedStatus: 'published' | 'draft' = canManage ? status : 'draft';

      if (editingItem) {
        if (canManage) {
          await updateAchievement(
            editingItem.id,
            {
              clubId,
              title: title.trim(),
              category,
              level,
              eventName: eventName.trim(),
              achievementDate,
              teamMembers,
              recognitionDetails: recognitionDetails.trim() || undefined,
              description: description.trim(),
              imageUrl: primaryImg,
              imageUrls: imageUrls.length > 0 ? imageUrls : [],
              certificateUrl: certificateUrl || undefined,
              status: enforcedStatus,
              approvalStatus: enforcedStatus === 'published' ? 'approved' : editingItem.approvalStatus,
            },
            actor
          );
          setNotice('Achievement updated.');
        } else {
          await resubmitAchievement(
            editingItem,
            {
              title: title.trim(),
              category,
              level,
              eventName: eventName.trim(),
              achievementDate,
              teamMembers,
              recognitionDetails: recognitionDetails.trim(),
              description: description.trim(),
              imageUrl: primaryImg || '',
              imageUrls: imageUrls.length > 0 ? imageUrls : [],
              certificateUrl: certificateUrl || '',
            },
            actor
          );
          setNotice(
            'Achievement updated and resubmitted with Pending status for Club President / Faculty Coordinator review.'
          );
        }
      } else {
        await createAchievement(
          {
            clubId,
            title: title.trim(),
            category,
            level,
            eventName: eventName.trim(),
            achievementDate,
            teamMembers,
            recognitionDetails: recognitionDetails.trim() || undefined,
            description: description.trim(),
            imageUrl: primaryImg,
            imageUrls: imageUrls.length > 0 ? imageUrls : [],
            certificateUrl: certificateUrl || undefined,
            status: enforcedStatus,
            createdBy: actor.uid,
          },
          actor
        );
        setNotice(
          canManage
            ? 'Achievement saved.'
            : 'Achievement uploaded for Club Admin review & publishing.'
        );
      }
      resetForm();
      setShowForm(false);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save achievement.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!actor || !confirmDelete) return;
    setDeleting(true);
    try {
      await deleteAchievement(confirmDelete.id, clubId, confirmDelete.title, actor);
      setConfirmDelete(null);
      if (detailItem?.id === confirmDelete.id) setDetailItem(null);
      await onReload();
    } finally {
      setDeleting(false);
    }
  };

  const getPhotos = (item: Achievement): string[] => {
    if (item.imageUrls && item.imageUrls.length > 0) return item.imageUrls;
    return item.imageUrl ? [item.imageUrl] : [];
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Club Achievements</h2>
          <p className="text-sm text-slate-600 mt-1">
            Verified competition awards, hackathon recognitions, and student milestones.
          </p>
        </div>
        {canUpload ? (
          <button
            type="button"
            onClick={() => (showForm ? setShowForm(false) : openCreateForm())}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showForm
              ? 'Close Form'
              : canManage
              ? 'Add Achievement'
              : 'Upload My Achievement'}
          </button>
        ) : actor && !canManage ? (
          <Link
            to={`/clubs/${clubId}/join`}
            className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            {isActiveMember && !emailVerified
              ? 'Verify Email to Upload Achievement'
              : 'Join Club to Upload Achievement'}
          </Link>
        ) : null}
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
          {notice}
        </div>
      )}

      {showForm && canUpload && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              {editingItem ? 'Edit Achievement' : 'Record New Achievement'}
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
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <input
              type="text"
              required
              placeholder="Achievement Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Event / Competition Name"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {ACHIEVEMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as AchievementLevel)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {ACHIEVEMENT_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl} Level
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              value={achievementDate}
              onChange={(e) => setAchievementDate(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Prize / Recognition Details (e.g. 1st Prize)"
              value={recognitionDetails}
              onChange={(e) => setRecognitionDetails(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <input
            type="text"
            placeholder="Participating Team Members (comma-separated)"
            value={teamText}
            onChange={(e) => setTeamText(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <textarea
            rows={3}
            required
            placeholder="Description of the achievement..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <MultiImageUploader
              bucket="achievements"
              label="Achievement Photographs (multiple PNG/JPEG/WebP)"
              urls={imageUrls}
              maxImages={8}
              onChange={setImageUrls}
            />
            <FileUploader
              bucket="certificates"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              label="Supporting Certificate / Document (PDF or Image)"
              currentUrl={certificateUrl}
              onUploaded={(res) => setCertificateUrl(res.url)}
              onClear={() => setCertificateUrl('')}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {canManage ? (
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="published">Published (Visible Publicly)</option>
                <option value="draft">Draft (Admins Only)</option>
              </select>
            ) : (
              <span className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                Member submissions are saved as Pending Admin Review until published by a Club Admin.
              </span>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
              >
                {saving
                  ? 'Saving...'
                  : editingItem
                  ? 'Update Achievement'
                  : 'Save Achievement'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search, Filters & View Toggle */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="flex flex-wrap gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search achievements..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
          <select
            value={filterLevel}
            onChange={(e) => setFilterLevel(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="All">All Levels</option>
            {ACHIEVEMENT_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            {years.map((yr) => (
              <option key={yr} value={yr}>
                {yr === 'All' ? 'All Years' : yr}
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

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              viewMode === 'grid'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              viewMode === 'timeline'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Timeline
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Trophy className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">No achievements published yet.</p>
          <p className="text-xs text-slate-500 mt-1">
            Published student awards and competition recognitions will appear here.
          </p>
        </div>
      ) : viewMode === 'timeline' ? (
        <div className="relative pl-6 border-l border-slate-200 space-y-6 ml-2">
          {filtered.map((item) => {
            const photos = getPhotos(item);
            return (
              <div
                key={item.id}
                className="relative bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <span
                  aria-hidden="true"
                  className="absolute -left-[31px] top-6 w-3 h-3 rounded-full bg-slate-900 border-2 border-white"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono tabular-nums font-medium text-slate-700">
                      {item.achievementDate}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.category}</span>
                    {item.level && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{item.level}</span>
                      </>
                    )}
                    {(item.status === 'draft' ||
                      (item.approvalStatus && item.approvalStatus !== 'approved')) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <StatusBadge
                          status={
                            item.approvalStatus && item.approvalStatus !== 'approved'
                              ? item.approvalStatus
                              : 'draft'
                          }
                        />
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDetailPhotoIdx(0);
                        setDetailItem(item);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View Details
                    </button>
                    {actor &&
                      (canManage ||
                        (canUpload &&
                          (item.createdBy === actor.uid || item.submittedByUid === actor.uid) &&
                          item.status === 'draft' &&
                          (!item.approvalStatus ||
                            item.approvalStatus === 'pending' ||
                            item.approvalStatus === 'modification_required'))) && (
                        <button
                          type="button"
                          onClick={() => openEditForm(item)}
                          className="text-xs text-slate-600 hover:text-slate-900"
                        >
                          {!canManage ? 'Edit & Resubmit' : 'Edit'}
                        </button>
                      )}
                    {canManage && actor && (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(item)}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-4">
                  {photos[0] && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailPhotoIdx(0);
                        setDetailItem(item);
                      }}
                      className="w-full sm:w-40 aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 shrink-0 border border-slate-200"
                    >
                      <SafeImage
                        src={photos[0]}
                        alt={item.title}
                        className="w-full h-full object-cover"
                        fallbackTitle={item.title}
                      />
                    </button>
                  )}
                  <div className="space-y-1.5 flex-1">
                    <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                    <p className="text-xs font-medium text-slate-700">
                      {item.eventName}
                      {item.recognitionDetails ? ` · ${item.recognitionDetails}` : ''}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
                    {item.teamMembers && item.teamMembers.length > 0 && (
                      <p className="text-xs text-slate-500">
                        Team: {item.teamMembers.join(', ')}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item) => {
            const photos = getPhotos(item);
            return (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between group"
              >
                <div>
                  {photos[0] && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailPhotoIdx(0);
                        setDetailItem(item);
                      }}
                      className="relative block w-full aspect-video overflow-hidden bg-slate-100 text-left"
                    >
                      <SafeImage
                        src={photos[0]}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        fallbackTitle={item.title}
                      />
                      {photos.length > 1 && (
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 text-[11px] font-mono bg-slate-950/75 text-white rounded">
                          +{photos.length - 1} photos
                        </span>
                      )}
                    </button>
                  )}
                  <div className="p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        {item.category}
                        {item.level ? ` · ${item.level}` : ''} ·{' '}
                        <span className="tabular-nums">{item.achievementDate}</span>
                      </span>
                      {(item.status === 'draft' ||
                        (item.approvalStatus && item.approvalStatus !== 'approved')) && (
                        <StatusBadge
                          status={
                            item.approvalStatus && item.approvalStatus !== 'approved'
                              ? item.approvalStatus
                              : 'draft'
                          }
                        />
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                    <p className="text-xs font-medium text-slate-700">{item.eventName}</p>
                    {item.recognitionDetails && (
                      <p className="text-xs font-semibold text-blue-800">
                        {item.recognitionDetails}
                      </p>
                    )}
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                      {item.description}
                    </p>
                    {item.reviewFeedback &&
                      (canManage ||
                        (actor &&
                          (item.createdBy === actor.uid || item.submittedByUid === actor.uid))) && (
                        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                          <span className="font-semibold">Reviewer Note:</span>{' '}
                          {item.reviewFeedback}
                        </div>
                      )}
                    {item.teamMembers && item.teamMembers.length > 0 && (
                      <p className="text-xs text-slate-500 pt-1">
                        Team: {item.teamMembers.join(', ')}
                      </p>
                    )}
                  </div>
                </div>
                <div className="px-5 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setDetailPhotoIdx(0);
                        setDetailItem(item);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Details
                    </button>
                    {item.certificateUrl && isSafeUrl(item.certificateUrl) && (
                      <a
                        href={item.certificateUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Certificate
                      </a>
                    )}
                  </div>
                  {actor &&
                    (canManage ||
                      (canUpload &&
                        (item.createdBy === actor.uid || item.submittedByUid === actor.uid) &&
                        item.status === 'draft' &&
                        (!item.approvalStatus ||
                          item.approvalStatus === 'pending' ||
                          item.approvalStatus === 'modification_required'))) && (
                      <div className="flex items-center gap-1.5">
                        {canManage && (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateAchievement(
                                item.id,
                                {
                                  clubId,
                                  status: item.status === 'published' ? 'draft' : 'published',
                                  approvalStatus:
                                    item.status === 'published'
                                      ? item.approvalStatus || 'approved'
                                      : 'approved',
                                },
                                actor
                              );
                              await onReload();
                            }}
                            className="text-xs text-slate-500 hover:text-slate-900 px-1.5 py-1"
                          >
                            {item.status === 'published' ? 'Unpublish' : 'Publish'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditForm(item)}
                          className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 rounded-md px-1.5 py-1"
                          title={!canManage ? 'Edit & Resubmit' : 'Edit achievement'}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          {!canManage && <span>Edit &amp; Resubmit</span>}
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(item)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                            title="Delete achievement"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Achievement Detail & Multi-Photo Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">
                  {detailItem.category}
                  {detailItem.level ? ` · ${detailItem.level}` : ''} · {detailItem.achievementDate}
                </p>
                <h3 className="text-base font-semibold text-slate-900">{detailItem.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {(() => {
                const photos = getPhotos(detailItem);
                if (photos.length === 0) return null;
                const safeIdx = Math.min(detailPhotoIdx, photos.length - 1);
                return (
                  <div className="space-y-2.5">
                    <div className="relative bg-slate-950 rounded-lg overflow-hidden flex items-center justify-center max-h-[45vh]">
                      <img
                        src={photos[safeIdx]}
                        alt={detailItem.title}
                        className="max-h-[45vh] w-auto object-contain"
                      />
                      {photos.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setDetailPhotoIdx((safeIdx - 1 + photos.length) % photos.length)
                            }
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailPhotoIdx((safeIdx + 1) % photos.length)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                    {photos.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {photos.map((url, idx) => (
                          <button
                            key={`${url}-${idx}`}
                            type="button"
                            onClick={() => setDetailPhotoIdx(idx)}
                            className={`w-16 h-12 rounded-md overflow-hidden border-2 shrink-0 ${
                              idx === safeIdx ? 'border-slate-900' : 'border-transparent opacity-70'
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

              <div className="space-y-2 text-sm">
                <p className="font-medium text-slate-900">
                  Event: {detailItem.eventName}
                  {detailItem.recognitionDetails ? ` — ${detailItem.recognitionDetails}` : ''}
                </p>
                <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                  {detailItem.description}
                </p>
                {detailItem.teamMembers && detailItem.teamMembers.length > 0 && (
                  <p className="text-xs text-slate-600 pt-1">
                    <span className="font-semibold text-slate-800">Team Members:</span>{' '}
                    {detailItem.teamMembers.join(', ')}
                  </p>
                )}
              </div>

              {detailItem.certificateUrl && isSafeUrl(detailItem.certificateUrl) && (
                <div className="pt-3 border-t border-slate-100">
                  <a
                    href={detailItem.certificateUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Supporting Certificate / Document
                  </a>
                </div>
              )}

              {(canManage ||
                (actor &&
                  (detailItem.createdBy === actor.uid ||
                    detailItem.submittedByUid === actor.uid))) &&
                (detailItem.reviewFeedback ||
                  (detailItem.statusHistory && detailItem.statusHistory.length > 0)) && (
                  <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                    {detailItem.reviewFeedback && (
                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                        <span className="font-semibold">Reviewer Note:</span>{' '}
                        {detailItem.reviewFeedback}
                      </div>
                    )}
                    {detailItem.statusHistory && detailItem.statusHistory.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="font-semibold text-slate-700">Submission History</p>
                        {detailItem.statusHistory.map((h, i) => (
                          <div
                            key={`${h.timestamp}-${i}`}
                            className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2"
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
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete Achievement"
        description={`Are you sure you want to permanently delete "${confirmDelete?.title}"?`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}

// --- ANNOUNCEMENTS ---
export function AnnouncementsSection({
  clubId,
  items,
  canManage,
  actor,
  onReload,
}: {
  clubId: ClubId;
  items: Announcement[];
  canManage: boolean;
  actor: UserProfile | null;
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [showArchived, setShowArchived] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(ANNOUNCEMENT_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteAnn, setConfirmDeleteAnn] = useState<Announcement | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    setSaving(true);
    try {
      await createAnnouncement(
        {
          clubId,
          title: title.trim(),
          description: description.trim(),
          category,
          publishedAt: new Date().toISOString().slice(0, 10),
          expiresAt: expiresAt || undefined,
          attachmentUrl: attachmentUrl || undefined,
          attachmentName: attachmentName || undefined,
          authorUid: actor.uid,
          authorName: actor.fullName,
          status: 'published',
          isPinned,
        },
        actor
      );
      setTitle('');
      setDescription('');
      setExpiresAt('');
      setAttachmentUrl('');
      setAttachmentName('');
      setShowForm(false);
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  const filtered = items.filter((item) => {
    if (!showArchived && item.status === 'archived') return false;
    if (showArchived && item.status !== 'archived') return false;
    if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
    if (
      search.trim() &&
      !`${item.title} ${item.description} ${item.category}`
        .toLowerCase()
        .includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const isRecent = (dateStr: string) => {
    const diff = Date.now() - Date.parse(dateStr);
    return !Number.isNaN(diff) && diff >= 0 && diff <= 7 * 24 * 60 * 60 * 1000;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Announcements &amp; Notices</h2>
          <p className="text-sm text-slate-600 mt-1">
            Official club notices, registration deadlines, and technical session circulars.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" />
            New Announcement
          </button>
        )}
      </div>

      {showForm && canManage && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">Publish Announcement</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              required
              placeholder="Announcement Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="md:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              {ANNOUNCEMENT_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            required
            placeholder="Full announcement details..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Expiry Date (Optional)
              </label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <FileUploader
              bucket="announcements"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              label="Optional Circular / Attachment"
              currentUrl={attachmentUrl}
              onUploaded={(res) => {
                setAttachmentUrl(res.url);
                setAttachmentName(res.fileName);
              }}
              onClear={() => {
                setAttachmentUrl('');
                setAttachmentName('');
              }}
            />
          </div>
          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
              />
              Pin announcement to top
            </label>
            <div className="flex gap-2">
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
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                {saving ? 'Publishing...' : 'Publish'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-1 gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search notices..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          >
            <option value="All">All Categories</option>
            {ANNOUNCEMENT_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => setShowArchived(!showArchived)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border ${
            showArchived
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-300'
          }`}
        >
          <Archive className="w-3.5 h-3.5" />
          {showArchived ? 'Showing Archived' : 'View Archived'}
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-800">No announcements available.</p>
          <p className="text-xs text-slate-500 mt-1">
            Official notices published by coordinators will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  {item.isPinned && (
                    <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                      <Pin className="w-3.5 h-3.5" /> Pinned
                    </span>
                  )}
                  {isRecent(item.publishedAt) && item.status === 'published' && (
                    <span className="font-semibold text-emerald-700">New</span>
                  )}
                  <span>{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>Published {item.publishedAt}</span>
                  {item.expiresAt && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Expires {item.expiresAt}</span>
                    </>
                  )}
                </div>

                {canManage && actor && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await updateAnnouncement(
                          item.id,
                          { clubId, isPinned: !item.isPinned },
                          actor
                        );
                        await onReload();
                      }}
                      className="text-xs text-slate-500 hover:text-slate-900"
                    >
                      {item.isPinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateAnnouncement(
                          item.id,
                          {
                            clubId,
                            status: item.status === 'archived' ? 'published' : 'archived',
                          },
                          actor
                        );
                        await onReload();
                      }}
                      className="text-xs text-slate-500 hover:text-slate-900"
                    >
                      {item.status === 'archived' ? 'Restore' : 'Archive'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAnn(item)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>

              <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                {item.description}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-500">
                <span>Posted by {item.authorName}</span>
                {item.attachmentUrl && (
                  <a
                    href={item.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {item.attachmentName || 'Download Attachment'}
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteAnn)}
        title="Delete Announcement"
        description={`Are you sure you want to delete "${confirmDeleteAnn?.title}"?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!actor || !confirmDeleteAnn) return;
          await deleteAnnouncement(confirmDeleteAnn.id, clubId, confirmDeleteAnn.title, actor);
          setConfirmDeleteAnn(null);
          await onReload();
        }}
        onCancel={() => setConfirmDeleteAnn(null)}
      />
    </div>
  );
}

// --- EVENTS & ACTIVITIES ---
export function EventsSection({
  clubId,
  events,
  myRegistrations,
  canManage,
  actor,
  emailVerified,
  onReload,
}: {
  clubId: ClubId;
  events: ClubEvent[];
  myRegistrations: EventRegistration[];
  canManage: boolean;
  actor: UserProfile | null;
  emailVerified: boolean;
  onReload: () => Promise<void>;
}) {
  const [tab, setTab] = useState<'upcoming' | 'completed'>('upcoming');
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState('Workshop');
  const [eventDate, setEventDate] = useState('');
  const [venueOrLink, setVenueOrLink] = useState('');
  const [isOnline, setIsOnline] = useState(false);
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [maxParticipants, setMaxParticipants] = useState('100');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [confirmDeleteEv, setConfirmDeleteEv] = useState<ClubEvent | null>(null);

  const registeredEventIds = new Set(myRegistrations.map((r) => r.eventId));

  const filtered = events.filter((e) =>
    tab === 'upcoming' ? e.status === 'upcoming' : e.status === 'completed'
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    setSaving(true);
    try {
      await createEvent(
        {
          clubId,
          title: title.trim(),
          description: description.trim(),
          eventType,
          eventDate,
          venueOrLink: venueOrLink.trim(),
          isOnline,
          imageUrl: imageUrl || undefined,
          registrationEnabled,
          maxParticipants: Number(maxParticipants) || 100,
          status: 'upcoming',
          createdBy: actor.uid,
        },
        actor
      );
      setTitle('');
      setDescription('');
      setVenueOrLink('');
      setImageUrl('');
      setShowForm(false);
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  const handleRegister = async (event: ClubEvent) => {
    if (!actor || !emailVerified) {
      setMsg('Please sign in with a verified email account to register for events.');
      return;
    }
    setMsg('');
    try {
      await registerForEvent({
        event,
        userUid: actor.uid,
        studentName: actor.fullName,
        studentId: actor.studentId || 'N/A',
        department: actor.department || 'CSE',
        academicYear: actor.academicYear || 'Student',
        email: actor.email,
      });
      setMsg(`Registered successfully for "${event.title}".`);
      await onReload();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Events &amp; Activities</h2>
          <p className="text-sm text-slate-600 mt-1">
            Workshops, technical sessions, hackathons, and student registration.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" />
            Create Event
          </button>
        )}
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
          {msg}
        </div>
      )}

      {showForm && canManage && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">Create New Club Event</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              required
              placeholder="Event Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              <option>Workshop</option>
              <option>Technical Session</option>
              <option>Hackathon</option>
              <option>Competition</option>
              <option>Guest Lecture</option>
            </select>
            <input
              type="datetime-local"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Venue or Online Meeting Link"
              value={venueOrLink}
              onChange={(e) => setVenueOrLink(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <textarea
            rows={3}
            required
            placeholder="Event description & agenda..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <FileUploader
              bucket="events"
              label="Event Poster / Banner Image"
              currentUrl={imageUrl}
              onUploaded={(res) => setImageUrl(res.url)}
              onClear={() => setImageUrl('')}
            />
            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isOnline}
                  onChange={(e) => setIsOnline(e.target.checked)}
                />
                Online / Virtual Session
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={registrationEnabled}
                  onChange={(e) => setRegistrationEnabled(e.target.checked)}
                />
                Enable Student Registration
              </label>
              <input
                type="number"
                min={1}
                placeholder="Max participants"
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg w-40"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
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
              {saving ? 'Creating...' : 'Create Event'}
            </button>
          </div>
        </form>
      )}

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('upcoming')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === 'upcoming'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Upcoming Events
        </button>
        <button
          type="button"
          onClick={() => setTab('completed')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === 'completed'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Completed Activities
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">
            {tab === 'upcoming'
              ? 'No upcoming events available.'
              : 'No completed events recorded yet.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filtered.map((ev) => {
            const isRegistered = registeredEventIds.has(ev.id);
            return (
              <div
                key={ev.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {ev.imageUrl && (
                    <div className="aspect-video bg-slate-100 overflow-hidden">
                      <SafeImage
                        src={ev.imageUrl}
                        alt={ev.title}
                        className="w-full h-full object-cover"
                        fallbackTitle={ev.title}
                      />
                    </div>
                  )}
                  <div className="p-5 space-y-2.5">
                    <div className="text-xs text-slate-500">
                      {ev.eventType} · {ev.eventDate.replace('T', ' ')}
                    </div>
                    <h3 className="text-lg font-semibold text-slate-900">{ev.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{ev.description}</p>
                    <p className="flex items-center gap-1.5 text-xs text-slate-600 pt-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{ev.venueOrLink}</span>
                    </p>
                  </div>
                </div>
                <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  {ev.status === 'upcoming' && ev.registrationEnabled ? (
                    isRegistered ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        Registered
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRegister(ev)}
                        className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                      >
                        Register Now
                      </button>
                    )
                  ) : (
                    <span className="text-xs text-slate-500">
                      {ev.status === 'completed' ? 'Completed' : 'Registration Closed'}
                    </span>
                  )}

                  {canManage && actor && (
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={async () => {
                          await updateEvent(
                            ev.id,
                            {
                              clubId,
                              status: ev.status === 'upcoming' ? 'completed' : 'upcoming',
                            },
                            actor
                          );
                          await onReload();
                        }}
                        className="text-slate-600 hover:text-slate-900"
                      >
                        {ev.status === 'upcoming' ? 'Mark Completed' : 'Reopen'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteEv(ev)}
                        className="text-red-600 hover:underline"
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

      <ConfirmDialog
        open={Boolean(confirmDeleteEv)}
        title="Delete Event"
        description={`Are you sure you want to delete "${confirmDeleteEv?.title}"?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!actor || !confirmDeleteEv) return;
          await deleteEvent(confirmDeleteEv.id, clubId, confirmDeleteEv.title, actor);
          setConfirmDeleteEv(null);
          await onReload();
        }}
        onCancel={() => setConfirmDeleteEv(null)}
      />
    </div>
  );
}

// --- GALLERY ---
export function GallerySection({
  clubId,
  images,
  canManage,
  actor,
  onReload,
}: {
  clubId: ClubId;
  images: GalleryImage[];
  canManage: boolean;
  actor: UserProfile | null;
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('All');
  const [filterEvent, setFilterEvent] = useState('All');
  const [filterYear, setFilterYear] = useState('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest'>('newest');
  const [layoutMode, setLayoutMode] = useState<'grid' | 'masonry'>('grid');

  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(GALLERY_CATEGORIES[0]);
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<'published' | 'draft'>('published');
  const [uploadUrls, setUploadUrls] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Edit modal state
  const [editingImg, setEditingImg] = useState<GalleryImage | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState(GALLERY_CATEGORIES[0]);
  const [editEventName, setEditEventName] = useState('');
  const [editEventDate, setEditEventDate] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editStatus, setEditStatus] = useState<'published' | 'draft'>('published');
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteImg, setConfirmDeleteImg] = useState<GalleryImage | null>(null);
  const [deletingImg, setDeletingImg] = useState(false);

  const eventOptions = useMemo(
    () => [
      'All',
      ...Array.from(
        new Set(images.map((i) => i.eventName?.trim()).filter((v): v is string => Boolean(v)))
      ),
    ],
    [images]
  );

  const yearOptions = useMemo(
    () => [
      'All',
      ...Array.from(
        new Set(images.map((i) => (i.eventDate || i.uploadDate).slice(0, 4)).filter(Boolean))
      )
        .sort()
        .reverse(),
    ],
    [images]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = images.filter((img) => {
      if (filterCat !== 'All' && img.category !== filterCat) return false;
      if (filterEvent !== 'All' && (img.eventName || '') !== filterEvent) return false;
      if (filterYear !== 'All' && !(img.eventDate || img.uploadDate).startsWith(filterYear)) {
        return false;
      }
      if (
        q &&
        !`${img.title} ${img.caption || ''} ${img.description || ''} ${img.eventName || ''} ${img.category}`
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
      return sortBy === 'oldest' ? da.localeCompare(db) : db.localeCompare(da);
    });
  }, [images, search, filterCat, filterEvent, filterYear, sortBy]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight' && filtered.length > 0) {
        setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % filtered.length));
      }
      if (e.key === 'ArrowLeft' && filtered.length > 0) {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev - 1 + filtered.length) % filtered.length
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, filtered.length]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || uploadUrls.length === 0) return;
    setSaving(true);
    setFormError('');
    try {
      const today = new Date().toISOString().slice(0, 10);
      for (let i = 0; i < uploadUrls.length; i += 1) {
        const photoTitle =
          uploadUrls.length > 1 ? `${title.trim()} (${i + 1})` : title.trim();
        await addGalleryImage(
          {
            clubId,
            title: photoTitle,
            caption: caption.trim() || undefined,
            description: description.trim() || undefined,
            category,
            eventName: eventName.trim() || undefined,
            eventDate: eventDate || today,
            imageUrl: uploadUrls[i],
            uploadDate: today,
            status,
            uploadedBy: actor.uid,
          },
          actor
        );
      }
      setTitle('');
      setCaption('');
      setDescription('');
      setEventName('');
      setUploadUrls([]);
      setShowForm(false);
      await onReload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save gallery photos.');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (img: GalleryImage) => {
    setEditingImg(img);
    setEditTitle(img.title);
    setEditCategory(img.category);
    setEditEventName(img.eventName || '');
    setEditEventDate(img.eventDate || img.uploadDate);
    setEditCaption(img.caption || '');
    setEditDescription(img.description || '');
    setEditImageUrl(img.imageUrl);
    setEditStatus(img.status || 'published');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !editingImg || !editImageUrl) return;
    setSavingEdit(true);
    try {
      await updateGalleryImage(
        editingImg,
        {
          title: editTitle.trim(),
          category: editCategory,
          eventName: editEventName.trim() || undefined,
          eventDate: editEventDate || editingImg.uploadDate,
          caption: editCaption.trim() || undefined,
          description: editDescription.trim() || undefined,
          imageUrl: editImageUrl,
          status: editStatus,
        },
        actor
      );
      setEditingImg(null);
      await onReload();
    } finally {
      setSavingEdit(false);
    }
  };

  const lightboxItem =
    lightboxIdx !== null && filtered[lightboxIdx] ? filtered[lightboxIdx] : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Photo Gallery</h2>
          <p className="text-sm text-slate-600 mt-1">
            Photographs from workshops, hackathons, technical sessions, and club milestones.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showForm ? 'Close Uploader' : 'Upload Photos'}
          </button>
        )}
      </div>

      {showForm && canManage && (
        <form
          onSubmit={handleUpload}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">
            Upload Gallery Photographs
          </h3>
          {formError && <p className="text-xs text-red-600">{formError}</p>}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <input
              type="text"
              required
              placeholder="Photo / Batch Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {GALLERY_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Event Name (optional)"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              placeholder="Short Caption (optional)"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Event / Photo Description (optional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <MultiImageUploader
            bucket="gallery"
            label="Select or Drag & Drop Photographs (PNG/JPEG/WebP)"
            urls={uploadUrls}
            maxImages={10}
            onChange={setUploadUrls}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="published">Published (Visible Publicly)</option>
              <option value="draft">Draft (Admins Only)</option>
            </select>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploadUrls.length === 0}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg disabled:opacity-50"
              >
                {saving
                  ? 'Saving...'
                  : `Save ${uploadUrls.length > 1 ? `${uploadUrls.length} Photos` : 'Photo'}`}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search, Filters & Grid/Masonry Toggle */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="flex flex-wrap gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search gallery photos..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="All">All Categories</option>
            {GALLERY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {eventOptions.length > 1 && (
            <select
              value={filterEvent}
              onChange={(e) => setFilterEvent(e.target.value)}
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
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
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
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest')}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setLayoutMode('grid')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              layoutMode === 'grid'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('masonry')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              layoutMode === 'masonry'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            Masonry
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <ImageIcon className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">No gallery photographs uploaded yet.</p>
        </div>
      ) : (
        <div
          className={
            layoutMode === 'masonry'
              ? 'columns-1 sm:columns-2 lg:columns-3 gap-5 space-y-5'
              : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5'
          }
        >
          {filtered.map((img, idx) => (
            <div
              key={img.id}
              className={`bg-white border border-slate-200 rounded-xl overflow-hidden group ${
                layoutMode === 'masonry' ? 'break-inside-avoid' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className={`block w-full overflow-hidden bg-slate-100 text-left ${
                  layoutMode === 'grid' ? 'aspect-[4/3]' : ''
                }`}
              >
                <SafeImage
                  src={img.imageUrl}
                  alt={img.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  fallbackTitle={img.title}
                />
              </button>
              <div className="p-4 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">
                    {img.category} ·{' '}
                    <span className="tabular-nums">{img.eventDate || img.uploadDate}</span>
                    {img.status === 'draft' && (
                      <span className="ml-1.5 font-semibold text-amber-700">· Draft</span>
                    )}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{img.title}</p>
                  {img.eventName && (
                    <p className="text-xs text-slate-500 mt-0.5">{img.eventName}</p>
                  )}
                  {img.caption && <p className="text-xs text-slate-600 mt-0.5">{img.caption}</p>}
                </div>
                {canManage && actor && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await updateGalleryImage(
                          img,
                          { status: img.status === 'draft' ? 'published' : 'draft' },
                          actor
                        );
                        await onReload();
                      }}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-900 px-1.5 py-1"
                    >
                      {img.status === 'draft' ? 'Publish' : 'Draft'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(img)}
                      className="p-1.5 text-slate-400 hover:text-slate-900"
                      title="Edit photo"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteImg(img)}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                      title="Delete photo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lightbox with Prev/Next Navigation */}
      {lightboxItem && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-5xl w-full bg-white rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <div>
                <p className="text-sm font-semibold text-slate-900">{lightboxItem.title}</p>
                <p className="text-xs text-slate-500">
                  {lightboxItem.category}
                  {lightboxItem.eventName ? ` · ${lightboxItem.eventName}` : ''} ·{' '}
                  {lightboxItem.eventDate || lightboxItem.uploadDate}
                  <span className="ml-2 font-mono tabular-nums">
                    ({lightboxIdx + 1}/{filtered.length})
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative bg-slate-950 flex items-center justify-center max-h-[72vh]">
              <img
                src={lightboxItem.imageUrl}
                alt={lightboxItem.title}
                className="max-h-[72vh] w-auto object-contain"
              />
              {filtered.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIdx((lightboxIdx - 1 + filtered.length) % filtered.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/65 text-white hover:bg-black/85"
                    aria-label="Previous image"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxIdx((lightboxIdx + 1) % filtered.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/65 text-white hover:bg-black/85"
                    aria-label="Next image"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
            {(lightboxItem.caption || lightboxItem.description) && (
              <div className="px-4 py-3 space-y-1 border-t border-slate-100">
                {lightboxItem.caption && (
                  <p className="text-xs font-medium text-slate-800">{lightboxItem.caption}</p>
                )}
                {lightboxItem.description && (
                  <p className="text-xs text-slate-600">{lightboxItem.description}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Gallery Item Modal */}
      {editingImg && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="bg-white border border-slate-200 rounded-xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Edit Photograph</h3>
              <button
                type="button"
                onClick={() => setEditingImg(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Photo Title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {GALLERY_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Event Name"
                value={editEventName}
                onChange={(e) => setEditEventName(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                value={editEventDate}
                onChange={(e) => setEditEventDate(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <input
              type="text"
              placeholder="Caption"
              value={editCaption}
              onChange={(e) => setEditCaption(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <textarea
              rows={2}
              placeholder="Description"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <FileUploader
              bucket="gallery"
              label="Replace Photograph (optional)"
              currentUrl={editImageUrl}
              onUploaded={(res) => setEditImageUrl(res.url)}
            />
            <div className="flex items-center justify-between pt-2">
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as 'published' | 'draft')}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingImg(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit || !editImageUrl}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteImg)}
        title="Delete Photograph"
        description={`Are you sure you want to permanently remove "${confirmDeleteImg?.title}" from the gallery?`}
        confirmLabel="Delete"
        busy={deletingImg}
        onConfirm={async () => {
          if (!actor || !confirmDeleteImg) return;
          setDeletingImg(true);
          try {
            await deleteGalleryImage(confirmDeleteImg.id, clubId, confirmDeleteImg.title, actor);
            setConfirmDeleteImg(null);
            setLightboxIdx(null);
            await onReload();
          } finally {
            setDeletingImg(false);
          }
        }}
        onCancel={() => setConfirmDeleteImg(null)}
      />
    </div>
  );
}

// --- REPORTS ---
export function ReportsSection({
  clubId,
  reports,
  canManage,
  actor,
  onReload,
}: {
  clubId: ClubId;
  reports: ClubReport[];
  canManage: boolean;
  actor: UserProfile | null;
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(REPORT_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteRep, setConfirmDeleteRep] = useState<ClubReport | null>(null);

  const filtered = reports.filter((r) => {
    if (catFilter !== 'All' && r.category !== catFilter) return false;
    if (
      search.trim() &&
      !`${r.title} ${r.description}`.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !fileUrl) return;
    setSaving(true);
    try {
      await addReport(
        {
          clubId,
          title: title.trim(),
          description: description.trim(),
          category,
          fileUrl,
          fileName,
          fileSize,
          uploadDate: new Date().toISOString().slice(0, 10),
          uploadedBy: actor.uid,
        },
        actor
      );
      setTitle('');
      setDescription('');
      setFileUrl('');
      setFileName('');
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
          <h2 className="text-2xl font-bold text-slate-900">Reports &amp; Documentation</h2>
          <p className="text-sm text-slate-600 mt-1">
            Official weekly, monthly, event, and annual documentation archive.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Upload Report
          </button>
        )}
      </div>

      {showForm && canManage && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">Upload Club Report</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              required
              placeholder="Report Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              {REPORT_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <textarea
            rows={2}
            required
            placeholder="Brief report summary..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <FileUploader
            bucket="reports"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            label="Report Document (PDF or Image)"
            currentUrl={fileUrl}
            onUploaded={(res) => {
              setFileUrl(res.url);
              setFileName(res.fileName);
              setFileSize(res.fileSize);
            }}
            onClear={() => {
              setFileUrl('');
              setFileName('');
            }}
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
              disabled={saving || !fileUrl}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg disabled:opacity-50"
            >
              {saving ? 'Uploading...' : 'Save Report'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search reports..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Report Categories</option>
          {REPORT_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <FileText className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800">No reports published yet.</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {filtered.map((rep) => (
            <div
              key={rep.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-xs text-slate-500">
                  {rep.category} · {rep.uploadDate}
                </p>
                <h3 className="text-base font-semibold text-slate-900">{rep.title}</h3>
                <p className="text-xs text-slate-600">{rep.description}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <a
                  href={rep.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  View / Download
                </a>
                {canManage && actor && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteRep(rep)}
                    className="p-2 text-slate-400 hover:text-red-600"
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
        open={Boolean(confirmDeleteRep)}
        title="Delete Report"
        description={`Are you sure you want to delete report "${confirmDeleteRep?.title}"?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!actor || !confirmDeleteRep) return;
          await deleteReport(confirmDeleteRep.id, clubId, confirmDeleteRep.title, actor);
          setConfirmDeleteRep(null);
          await onReload();
        }}
        onCancel={() => setConfirmDeleteRep(null)}
      />
    </div>
  );
}
