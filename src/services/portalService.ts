import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  deleteFileFromServer,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { DEFAULT_CLUBS } from '../lib/clubDefaults';
import {
  Achievement,
  ActivityLog,
  Announcement,
  CertificateRecord,
  ClubEvent,
  ClubId,
  ClubInfo,
  ClubMembership,
  ClubReport,
  ClubScope,
  DigitalIdVerification,
  EmailLog,
  EventRegistration,
  FeedbackItem,
  GalleryImage,
  MembershipApplication,
  MonthlyPerformer,
  PerformanceRule,
  ProjectStatus,
  ProjectSubmission,
  ScoreTransaction,
  StatusHistoryEntry,
  SubmissionApprovalStatus,
  TimelineEntry,
  UserProfile,
  UserRole,
} from '../types/portal';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function generateSecureToken(length = 20): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function getTimeSeconds(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds || 0);
  }
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isNaN(ms) ? 0 : Math.floor(ms / 1000);
  }
  return 0;
}

function appendStatusHistory(
  prev: StatusHistoryEntry[] | undefined,
  entry: Omit<StatusHistoryEntry, 'timestamp'>
): StatusHistoryEntry[] {
  const next: StatusHistoryEntry = {
    status: entry.status,
    actorUid: entry.actorUid,
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    ...(entry.note?.trim() ? { note: entry.note.trim().slice(0, 400) } : {}),
    timestamp: new Date().toISOString(),
  };
  return [...(prev || []), next].slice(-30);
}

function isManagerActor(actor: UserProfile): boolean {
  return [
    'SUPER_ADMIN',
    'FACULTY_COORDINATOR',
    'CLUB_PRESIDENT',
    'AUTHORIZED_CLUB_LEAD',
  ].includes(actor.role);
}

function isSeniorAdminActor(actor: UserProfile): boolean {
  return ['SUPER_ADMIN', 'FACULTY_COORDINATOR', 'CLUB_PRESIDENT'].includes(actor.role);
}

export async function logExcelExport(params: {
  reportType: string;
  clubScope: ClubId | 'both';
  rowCount: number;
  filename: string;
  actor: UserProfile;
}) {
  await logActivity({
    clubId: params.clubScope,
    actorUid: params.actor.uid,
    actorName: params.actor.fullName,
    actorRole: params.actor.role,
    action: `Exported ${params.reportType} Excel report`,
    entityType: 'excel_reports',
    entityId: params.filename,
    details: `${params.filename} (${params.rowCount} record${params.rowCount === 1 ? '' : 's'})`,
  });
}

export async function logActivity(params: {
  clubId: ClubId | 'both';
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
}) {
  try {
    await addDoc(collection(db, 'activity_logs'), {
      ...params,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log fallback
  }
}

export async function createNotification(params: {
  recipientUid: string;
  clubId: ClubId | 'both';
  title: string;
  message: string;
  category: string;
  linkUrl?: string;
}) {
  try {
    await addDoc(
      collection(db, 'notifications'),
      stripUndefined({
        ...params,
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  } catch {
    // Best-effort notification creation
  }
}

export async function markNotificationRead(id: string) {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function sendTransactionalEmail(params: {
  clubId: ClubId | 'both';
  clubName: string;
  category: string;
  recipientEmail: string;
  subject: string;
  text: string;
  dedupKey?: string;
  sentByUid: string;
}): Promise<{ status: 'sent' | 'failed' | 'pending_configuration'; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { status: 'pending_configuration' };

  try {
    const token = await user.getIdToken();
    const resp = await fetch('/api/notifications/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        to: params.recipientEmail,
        subject: params.subject,
        text: params.text,
        clubName: params.clubName,
        category: params.category,
        dedupKey: params.dedupKey,
      }),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      status?: 'sent' | 'failed' | 'pending_configuration' | 'duplicate_prevented';
      providerId?: string;
      error?: string;
    };

    if (data.status === 'duplicate_prevented') {
      return { status: 'sent' };
    }

    const logStatus: 'sent' | 'failed' | 'pending_configuration' =
      data.status === 'sent'
        ? 'sent'
        : data.status === 'failed'
        ? 'failed'
        : 'pending_configuration';

    await addDoc(
      collection(db, 'email_logs'),
      stripUndefined({
        clubId: params.clubId,
        category: params.category,
        recipientEmail: params.recipientEmail,
        subject: params.subject,
        status: logStatus,
        providerId: data.providerId || undefined,
        errorMessage: data.error || undefined,
        dedupKey: params.dedupKey || undefined,
        sentByUid: params.sentByUid,
        createdAt: serverTimestamp(),
      })
    );

    return { status: logStatus, error: data.error };
  } catch {
    return { status: 'failed', error: 'Unable to reach email service.' };
  }
}

// --- CLUBS ---
export async function fetchClubs(): Promise<Record<ClubId, ClubInfo>> {
  const result: Record<ClubId, ClubInfo> = {
    'cyber-aegis': { ...DEFAULT_CLUBS['cyber-aegis'] },
    'ai-ds': { ...DEFAULT_CLUBS['ai-ds'] },
  };
  try {
    const snap = await getDocs(collection(db, 'clubs'));
    snap.forEach((d) => {
      const id = d.id as ClubId;
      if (id === 'cyber-aegis' || id === 'ai-ds') {
        result[id] = { ...result[id], ...(d.data() as Partial<ClubInfo>), id };
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'clubs');
  }
  return result;
}

export async function fetchClub(clubId: ClubId): Promise<ClubInfo> {
  try {
    const snap = await getDoc(doc(db, 'clubs', clubId));
    if (snap.exists()) {
      return { ...DEFAULT_CLUBS[clubId], ...(snap.data() as Partial<ClubInfo>), id: clubId };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `clubs/${clubId}`);
  }
  return { ...DEFAULT_CLUBS[clubId] };
}

export async function saveClubInfo(clubId: ClubId, data: ClubInfo, actor: UserProfile) {
  try {
    const ref = doc(db, 'clubs', clubId);
    const payload = stripUndefined({
      ...data,
      id: clubId,
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
    await setDoc(ref, payload);
    await logActivity({
      clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Updated club profile & about content',
      entityType: 'clubs',
      entityId: clubId,
      details: `Updated institutional details for ${data.name}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clubs/${clubId}`);
  }
}

// --- ACHIEVEMENTS ---
export async function fetchAchievements(
  clubId: ClubId,
  includeDrafts = false,
  myUid?: string
): Promise<Achievement[]> {
  try {
    const list: Achievement[] = [];
    const seen = new Set<string>();
    if (includeDrafts) {
      const snap = await getDocs(
        query(collection(db, 'achievements'), where('clubId', '==', clubId))
      );
      snap.forEach((d) => {
        seen.add(d.id);
        list.push({ id: d.id, ...(d.data() as Omit<Achievement, 'id'>) });
      });
    } else {
      const queries = [
        getDocs(
          query(
            collection(db, 'achievements'),
            where('clubId', '==', clubId),
            where('status', '==', 'published')
          )
        ),
      ];
      if (myUid) {
        queries.push(
          getDocs(
            query(
              collection(db, 'achievements'),
              where('clubId', '==', clubId),
              where('createdBy', '==', myUid)
            )
          ),
          getDocs(
            query(
              collection(db, 'achievements'),
              where('clubId', '==', clubId),
              where('submittedByUid', '==', myUid)
            )
          )
        );
      }
      const snaps = await Promise.all(queries);
      for (const snap of snaps) {
        snap.forEach((d) => {
          if (!seen.has(d.id)) {
            const item = { id: d.id, ...(d.data() as Omit<Achievement, 'id'>) };
            const isOwn = Boolean(
              myUid && (item.createdBy === myUid || item.submittedByUid === myUid)
            );
            const isApprovedPublished =
              item.status === 'published' && (item.approvalStatus ?? 'approved') === 'approved';
            if (isOwn || isApprovedPublished) {
              seen.add(d.id);
              list.push(item);
            }
          }
        });
      }
    }
    return list.sort((a, b) => b.achievementDate.localeCompare(a.achievementDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'achievements');
  }
}

export async function fetchMyAchievements(uid: string): Promise<Achievement[]> {
  try {
    const [byCreator, bySubmitter] = await Promise.all([
      getDocs(query(collection(db, 'achievements'), where('createdBy', '==', uid))),
      getDocs(query(collection(db, 'achievements'), where('submittedByUid', '==', uid))),
    ]);
    const map = new Map<string, Achievement>();
    [byCreator, bySubmitter].forEach((snap) => {
      snap.docs.forEach((d) => {
        if (!map.has(d.id)) {
          map.set(d.id, { id: d.id, ...(d.data() as Omit<Achievement, 'id'>) });
        }
      });
    });
    return Array.from(map.values()).sort((a, b) =>
      b.achievementDate.localeCompare(a.achievementDate)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'achievements');
  }
}

export async function createAchievement(
  payload: Omit<Achievement, 'id' | 'createdAt' | 'updatedAt'>,
  actor: UserProfile
) {
  try {
    const isSenior = isSeniorAdminActor(actor);
    const resolvedStatus: 'published' | 'draft' = isSenior ? payload.status : 'draft';
    const resolvedApproval: SubmissionApprovalStatus = isSenior
      ? resolvedStatus === 'published'
        ? 'approved'
        : payload.approvalStatus || 'pending'
      : 'pending';
    const history = appendStatusHistory(payload.statusHistory, {
      status: resolvedApproval,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      note:
        resolvedStatus === 'published'
          ? 'Published by club administrator'
          : 'Achievement submitted for approval',
    });

    const ref = await addDoc(
      collection(db, 'achievements'),
      stripUndefined({
        ...payload,
        status: resolvedStatus,
        approvalStatus: resolvedApproval,
        submittedByUid: payload.submittedByUid || actor.uid,
        submittedByName: payload.submittedByName || actor.fullName,
        statusHistory: history,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    if (isManagerActor(actor)) {
      await logActivity({
        clubId: payload.clubId,
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: `Created achievement (${resolvedStatus})`,
        entityType: 'achievements',
        entityId: ref.id,
        details: payload.title,
      });
    }
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'achievements');
  }
}

export async function updateAchievement(id: string, payload: Partial<Achievement>, actor: UserProfile) {
  try {
    const sanitized = { ...payload };
    if (sanitized.status === 'published' && !sanitized.approvalStatus) {
      sanitized.approvalStatus = 'approved';
    }
    await updateDoc(
      doc(db, 'achievements', id),
      stripUndefined({
        ...sanitized,
        updatedAt: serverTimestamp(),
      })
    );
    if (payload.clubId && isManagerActor(actor)) {
      await logActivity({
        clubId: payload.clubId,
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'Updated achievement',
        entityType: 'achievements',
        entityId: id,
        details: payload.title || id,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `achievements/${id}`);
  }
}

export async function resubmitAchievement(
  ach: Achievement,
  updates: Partial<Achievement>,
  actor: UserProfile
) {
  try {
    const history = appendStatusHistory(ach.statusHistory, {
      status: 'pending',
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      note: 'Resubmitted by member after modification request',
    });
    await updateDoc(
      doc(db, 'achievements', ach.id),
      stripUndefined({
        title: updates.title ?? ach.title,
        description: updates.description ?? ach.description,
        category: updates.category ?? ach.category,
        level: updates.level ?? ach.level,
        eventName: updates.eventName ?? ach.eventName,
        achievementDate: updates.achievementDate ?? ach.achievementDate,
        teamMembers: updates.teamMembers ?? ach.teamMembers,
        recognitionDetails: updates.recognitionDetails ?? ach.recognitionDetails,
        imageUrl: updates.imageUrl !== undefined ? updates.imageUrl : ach.imageUrl,
        imageUrls: updates.imageUrls !== undefined ? updates.imageUrls : ach.imageUrls,
        certificateUrl: updates.certificateUrl !== undefined ? updates.certificateUrl : ach.certificateUrl,
        status: 'draft',
        approvalStatus: 'pending',
        statusHistory: history,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `achievements/${ach.id}`);
  }
}

export async function reviewAchievement(
  ach: Achievement,
  decision: SubmissionApprovalStatus,
  actor: UserProfile,
  reviewFeedback?: string,
  publishNow = true
) {
  try {
    const nextStatus: 'published' | 'draft' =
      decision === 'approved' && publishNow ? 'published' : 'draft';
    const history = appendStatusHistory(ach.statusHistory, {
      status: decision,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      note: reviewFeedback?.trim() || (nextStatus === 'published' ? 'Approved & Published' : undefined),
    });

    await updateDoc(
      doc(db, 'achievements', ach.id),
      stripUndefined({
        approvalStatus: decision,
        status: nextStatus,
        reviewFeedback:
          reviewFeedback !== undefined ? reviewFeedback : ach.reviewFeedback || '',
        reviewedBy: actor.uid,
        reviewedByName: actor.fullName,
        reviewedAt: serverTimestamp(),
        statusHistory: history,
        updatedAt: serverTimestamp(),
      })
    );

    await logActivity({
      clubId: ach.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: `Achievement ${decision}${nextStatus === 'published' ? ' & published' : ''}`,
      entityType: 'achievements',
      entityId: ach.id,
      details: reviewFeedback ? `${ach.title} — ${reviewFeedback}` : ach.title,
    });

    const recipientUid = ach.submittedByUid || ach.createdBy;
    if (recipientUid && recipientUid !== actor.uid) {
      const label =
        decision === 'approved'
          ? nextStatus === 'published'
            ? 'Approved & Published'
            : 'Approved (Draft)'
          : decision === 'modification_required'
          ? 'Modification Requested'
          : decision === 'under_review'
          ? 'Under Review'
          : 'Rejected';
      await createNotification({
        recipientUid,
        clubId: ach.clubId,
        title: `Achievement ${label}`,
        message: reviewFeedback
          ? `Your achievement "${ach.title}" status is ${label}: ${reviewFeedback}`
          : `Your achievement "${ach.title}" has been marked as ${label}.`,
        category: 'Achievements',
        linkUrl: '/dashboard',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `achievements/${ach.id}`);
  }
}

export async function deleteAchievement(id: string, clubId: ClubId, title: string, actor: UserProfile) {
  try {
    await deleteDoc(doc(db, 'achievements', id));
    await logActivity({
      clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Deleted achievement',
      entityType: 'achievements',
      entityId: id,
      details: title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `achievements/${id}`);
  }
}

// --- ANNOUNCEMENTS ---
export async function fetchAnnouncements(clubId: ClubId, includeDrafts = false): Promise<Announcement[]> {
  try {
    const q = includeDrafts
      ? query(collection(db, 'announcements'), where('clubId', '==', clubId))
      : query(
          collection(db, 'announcements'),
          where('clubId', '==', clubId),
          where('status', 'in', ['published', 'archived'])
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }))
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.publishedAt.localeCompare(a.publishedAt);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'announcements');
  }
}

export async function createAnnouncement(
  payload: Omit<Announcement, 'id' | 'createdAt' | 'updatedAt'>,
  actor: UserProfile
) {
  try {
    const ref = await addDoc(
      collection(db, 'announcements'),
      stripUndefined({
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      clubId: payload.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Published announcement',
      entityType: 'announcements',
      entityId: ref.id,
      details: payload.title,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'announcements');
  }
}

export async function updateAnnouncement(id: string, payload: Partial<Announcement>, actor: UserProfile) {
  try {
    await updateDoc(
      doc(db, 'announcements', id),
      stripUndefined({
        ...payload,
        updatedAt: serverTimestamp(),
      })
    );
    if (payload.clubId) {
      await logActivity({
        clubId: payload.clubId,
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'Updated announcement',
        entityType: 'announcements',
        entityId: id,
        details: payload.title || id,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `announcements/${id}`);
  }
}

export async function deleteAnnouncement(id: string, clubId: ClubId, title: string, actor: UserProfile) {
  try {
    await deleteDoc(doc(db, 'announcements', id));
    await logActivity({
      clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Deleted announcement',
      entityType: 'announcements',
      entityId: id,
      details: title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${id}`);
  }
}

// --- EVENTS & REGISTRATIONS ---
export async function fetchEvents(clubId: ClubId): Promise<ClubEvent[]> {
  try {
    const q = query(collection(db, 'events'), where('clubId', '==', clubId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ClubEvent, 'id'>) }))
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'events');
  }
}

export async function createEvent(
  payload: Omit<ClubEvent, 'id' | 'createdAt' | 'updatedAt'>,
  actor: UserProfile
) {
  try {
    const ref = await addDoc(
      collection(db, 'events'),
      stripUndefined({
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      clubId: payload.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Created event',
      entityType: 'events',
      entityId: ref.id,
      details: payload.title,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'events');
  }
}

export async function updateEvent(id: string, payload: Partial<ClubEvent>, actor: UserProfile) {
  try {
    await updateDoc(
      doc(db, 'events', id),
      stripUndefined({
        ...payload,
        updatedAt: serverTimestamp(),
      })
    );
    if (payload.clubId) {
      await logActivity({
        clubId: payload.clubId,
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'Updated event',
        entityType: 'events',
        entityId: id,
        details: payload.title || id,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `events/${id}`);
  }
}

export async function deleteEvent(id: string, clubId: ClubId, title: string, actor: UserProfile) {
  try {
    await deleteDoc(doc(db, 'events', id));
    await logActivity({
      clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Deleted event',
      entityType: 'events',
      entityId: id,
      details: title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${id}`);
  }
}

export async function registerForEvent(params: {
  event: ClubEvent;
  userUid: string;
  studentName: string;
  studentId: string;
  department: string;
  academicYear: string;
  email: string;
}) {
  const regId = `${params.event.id}_${params.userUid}`;
  const regRef = doc(db, 'event_registrations', regId);
  try {
    const existing = await getDoc(regRef);
    if (existing.exists()) {
      throw new Error('You have already registered for this event.');
    }
    await setDoc(regRef, {
      eventId: params.event.id,
      clubId: params.event.clubId,
      userUid: params.userUid,
      studentName: params.studentName,
      studentId: params.studentId,
      department: params.department,
      academicYear: params.academicYear,
      email: params.email,
      status: 'registered',
      registeredAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('already registered')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `event_registrations/${regId}`);
  }
}

export async function fetchMyEventRegistrations(userUid: string): Promise<EventRegistration[]> {
  try {
    const q = query(collection(db, 'event_registrations'), where('userUid', '==', userUid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventRegistration, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'event_registrations');
  }
}

export async function fetchClubEventRegistrations(clubId: ClubId): Promise<EventRegistration[]> {
  try {
    const q = query(collection(db, 'event_registrations'), where('clubId', '==', clubId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventRegistration, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'event_registrations');
  }
}

// --- GALLERY ---
export async function fetchGallery(clubId: ClubId, includeDrafts = false): Promise<GalleryImage[]> {
  try {
    const q = includeDrafts
      ? query(collection(db, 'gallery_images'), where('clubId', '==', clubId))
      : query(
          collection(db, 'gallery_images'),
          where('clubId', '==', clubId),
          where('status', '==', 'published')
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryImage, 'id'>) }))
      .sort((a, b) => (b.eventDate || b.uploadDate).localeCompare(a.eventDate || a.uploadDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'gallery_images');
  }
}

export async function addGalleryImage(
  payload: Omit<GalleryImage, 'id' | 'createdAt' | 'updatedAt'>,
  actor: UserProfile
) {
  try {
    const ref = await addDoc(
      collection(db, 'gallery_images'),
      stripUndefined({
        ...payload,
        status: payload.status || 'published',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      clubId: payload.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: `Uploaded gallery image (${payload.status || 'published'})`,
      entityType: 'gallery_images',
      entityId: ref.id,
      details: payload.title,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'gallery_images');
  }
}

export async function updateGalleryImage(
  img: GalleryImage,
  updates: Partial<GalleryImage>,
  actor: UserProfile
) {
  try {
    await updateDoc(
      doc(db, 'gallery_images', img.id),
      stripUndefined({
        ...updates,
        status: updates.status || img.status || 'published',
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      clubId: img.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Updated gallery photograph',
      entityType: 'gallery_images',
      entityId: img.id,
      details: updates.title || img.title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `gallery_images/${img.id}`);
  }
}

export async function deleteGalleryImage(id: string, clubId: ClubId, title: string, actor: UserProfile) {
  try {
    await deleteDoc(doc(db, 'gallery_images', id));
    await logActivity({
      clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Deleted gallery image',
      entityType: 'gallery_images',
      entityId: id,
      details: title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `gallery_images/${id}`);
  }
}

// --- REPORTS ---
export async function fetchReports(clubId: ClubId): Promise<ClubReport[]> {
  try {
    const q = query(collection(db, 'reports'), where('clubId', '==', clubId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ClubReport, 'id'>) }))
      .sort((a, b) => b.uploadDate.localeCompare(a.uploadDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reports');
  }
}

export async function addReport(
  payload: Omit<ClubReport, 'id' | 'createdAt'>,
  actor: UserProfile
) {
  try {
    const ref = await addDoc(
      collection(db, 'reports'),
      stripUndefined({
        ...payload,
        createdAt: serverTimestamp(),
      })
    );
    await logActivity({
      clubId: payload.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Uploaded report document',
      entityType: 'reports',
      entityId: ref.id,
      details: payload.title,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'reports');
  }
}

export async function deleteReport(id: string, clubId: ClubId, title: string, actor: UserProfile) {
  try {
    await deleteDoc(doc(db, 'reports', id));
    await logActivity({
      clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Deleted report document',
      entityType: 'reports',
      entityId: id,
      details: title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reports/${id}`);
  }
}

// --- PROJECTS ---
export async function fetchProjects(
  clubId: ClubId,
  includeAll = false,
  myUid?: string
): Promise<ProjectSubmission[]> {
  try {
    const list: ProjectSubmission[] = [];
    const seen = new Set<string>();
    if (includeAll) {
      const snap = await getDocs(query(collection(db, 'projects'), where('clubId', '==', clubId)));
      snap.forEach((d) => {
        seen.add(d.id);
        list.push({ id: d.id, ...(d.data() as Omit<ProjectSubmission, 'id'>) });
      });
    } else {
      const queries = [
        getDocs(
          query(
            collection(db, 'projects'),
            where('clubId', '==', clubId),
            where('status', '==', 'approved')
          )
        ),
        getDocs(
          query(
            collection(db, 'projects'),
            where('clubId', '==', clubId),
            where('status', '==', 'archived')
          )
        ),
      ];
      if (myUid) {
        queries.push(
          getDocs(
            query(
              collection(db, 'projects'),
              where('clubId', '==', clubId),
              where('submittedByUid', '==', myUid)
            )
          )
        );
      }
      const snaps = await Promise.all(queries);
      for (const snap of snaps) {
        snap.forEach((d) => {
          if (!seen.has(d.id)) {
            const p = { id: d.id, ...(d.data() as Omit<ProjectSubmission, 'id'>) };
            const isOwn = Boolean(myUid && p.submittedByUid === myUid);
            const isPublic =
              (p.status === 'approved' || p.status === 'archived') &&
              p.publicationStatus !== 'draft';
            if (isOwn || isPublic) {
              seen.add(d.id);
              list.push(p);
            }
          }
        });
      }
    }
    return list.sort((a, b) => getTimeSeconds(b.createdAt) - getTimeSeconds(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'projects');
  }
}

export async function fetchMyProjects(uid: string): Promise<ProjectSubmission[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'projects'), where('submittedByUid', '==', uid))
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectSubmission, 'id'>) }))
      .sort((a, b) => getTimeSeconds(b.createdAt) - getTimeSeconds(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'projects');
  }
}

export async function submitProject(
  payload: Omit<ProjectSubmission, 'id' | 'createdAt' | 'updatedAt'>,
  actor?: UserProfile
) {
  try {
    const resolvedStatus: ProjectStatus = payload.status || 'pending';
    const resolvedPub: 'published' | 'draft' =
      resolvedStatus === 'approved' ? 'published' : 'draft';
    const history = appendStatusHistory(payload.statusHistory, {
      status: resolvedStatus,
      actorUid: actor?.uid || payload.submittedByUid,
      actorName: actor?.fullName || payload.submittedByName,
      actorRole: actor?.role || 'STUDENT_MEMBER',
      note:
        resolvedStatus === 'approved'
          ? 'Submitted & published by administrator'
          : 'Project submitted for review',
    });

    const ref = await addDoc(
      collection(db, 'projects'),
      stripUndefined({
        ...payload,
        status: resolvedStatus,
        publicationStatus: resolvedPub,
        statusHistory: history,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'projects');
  }
}

const PROJECT_OPTIONAL_STRING_FIELDS = [
  'problemStatement',
  'proposedSolution',
  'projectLeader',
  'mentorName',
  'imageUrl',
  'demoVideoUrl',
  'githubUrl',
  'liveUrl',
  'projectUrl',
  'reportUrl',
  'reportName',
  'supportingDocUrl',
  'supportingDocName',
  'reviewFeedback',
] as const;

export async function updateProject(
  project: ProjectSubmission,
  updates: Partial<ProjectSubmission>,
  actor: UserProfile
) {
  try {
    const isResubmitting =
      !isSeniorAdminActor(actor) || updates.status === 'pending';
    const nextHistory =
      updates.status === 'pending' && project.status !== 'pending'
        ? appendStatusHistory(project.statusHistory, {
            status: 'pending',
            actorUid: actor.uid,
            actorName: actor.fullName,
            actorRole: actor.role,
            note: 'Resubmitted after modification request',
          })
        : updates.statusHistory;

    const payload: Record<string, unknown> = {
      ...stripUndefined({
        ...updates,
        ...(isResubmitting && updates.status === 'pending' ? { publicationStatus: 'draft' } : {}),
        ...(nextHistory ? { statusHistory: nextHistory } : {}),
      } as Record<string, unknown>),
      updatedAt: serverTimestamp(),
    };
    for (const field of PROJECT_OPTIONAL_STRING_FIELDS) {
      if (field in updates && updates[field] === '') {
        payload[field] = deleteField();
      }
    }

    await updateDoc(doc(db, 'projects', project.id), payload);

    if (
      project.imageUrl &&
      'imageUrl' in updates &&
      updates.imageUrl !== project.imageUrl
    ) {
      void deleteFileFromServer(project.imageUrl);
    }
    if (
      project.reportUrl &&
      'reportUrl' in updates &&
      updates.reportUrl !== project.reportUrl
    ) {
      void deleteFileFromServer(project.reportUrl);
    }
    if (
      project.supportingDocUrl &&
      'supportingDocUrl' in updates &&
      updates.supportingDocUrl !== project.supportingDocUrl
    ) {
      void deleteFileFromServer(project.supportingDocUrl);
    }

    if (isSeniorAdminActor(actor)) {
      await logActivity({
        clubId: project.clubId,
        actorUid: actor.uid,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'Updated project details',
        entityType: 'projects',
        entityId: project.id,
        details: updates.title || project.title,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${project.id}`);
  }
}

export async function reviewProject(
  project: ProjectSubmission,
  status: ProjectStatus,
  actor: UserProfile,
  reviewFeedback?: string
) {
  try {
    const publicationStatus: 'published' | 'draft' =
      status === 'approved' ? 'published' : 'draft';
    const history = appendStatusHistory(project.statusHistory, {
      status,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      note: reviewFeedback?.trim() || undefined,
    });

    await updateDoc(
      doc(db, 'projects', project.id),
      stripUndefined({
        status,
        publicationStatus,
        reviewedBy: actor.uid,
        reviewedByName: actor.fullName,
        reviewedAt: serverTimestamp(),
        reviewFeedback: reviewFeedback !== undefined ? reviewFeedback : project.reviewFeedback,
        statusHistory: history,
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      clubId: project.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: `Project ${status}`,
      entityType: 'projects',
      entityId: project.id,
      details: reviewFeedback ? `${project.title} — ${reviewFeedback}` : project.title,
    });
    const statusLabel =
      status === 'approved'
        ? 'Approved & Published'
        : status === 'modification_required' || status === 'changes_requested'
        ? 'Modification Requested'
        : status === 'under_review'
        ? 'Under Review'
        : status === 'rejected'
        ? 'Rejected'
        : status === 'archived'
        ? 'Archived'
        : 'Reviewed';
    if (project.submittedByUid) {
      await createNotification({
        recipientUid: project.submittedByUid,
        clubId: project.clubId,
        title: `Project ${statusLabel}`,
        message: reviewFeedback
          ? `Your project "${project.title}" status is ${statusLabel}: ${reviewFeedback}`
          : `Your project "${project.title}" has been marked as ${statusLabel}.`,
        category: 'Projects',
        linkUrl: '/dashboard',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${project.id}`);
  }
}

export async function toggleProjectPublication(
  project: ProjectSubmission,
  publish: boolean,
  actor: UserProfile
) {
  return reviewProject(
    project,
    publish ? 'approved' : 'under_review',
    actor,
    publish ? 'Published to club showcase' : 'Moved back to under review (unpublished)'
  );
}

export async function deleteProject(id: string, clubId: ClubId, title: string, actor: UserProfile) {
  try {
    const ref = doc(db, 'projects', id);
    const snap = await getDoc(ref).catch(() => null);
    const existingData = snap?.exists() ? (snap.data() as Partial<ProjectSubmission>) : null;
    await deleteDoc(ref);
    if (existingData?.imageUrl) {
      void deleteFileFromServer(existingData.imageUrl);
    }
    if (existingData?.reportUrl) {
      void deleteFileFromServer(existingData.reportUrl);
    }
    if (existingData?.supportingDocUrl) {
      void deleteFileFromServer(existingData.supportingDocUrl);
    }
    await logActivity({
      clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Deleted project',
      entityType: 'projects',
      entityId: id,
      details: title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `projects/${id}`);
  }
}

// --- MEMBERSHIP APPLICATIONS & MEMBERS & DIGITAL ID ---
export async function submitMembershipApplication(
  payload: Omit<MembershipApplication, 'id' | 'status' | 'createdAt' | 'updatedAt'>
) {
  const appId = `${payload.clubId}_${payload.applicantUid}`;
  const appRef = doc(db, 'membership_applications', appId);
  try {
    const existing = await getDoc(appRef);
    if (existing.exists()) {
      const prev = existing.data() as MembershipApplication;
      throw new Error(
        `You already have a ${prev.status} membership application for this club.`
      );
    }
    const history = appendStatusHistory([], {
      status: 'pending',
      actorUid: payload.applicantUid,
      actorName: payload.fullName,
      actorRole: 'STUDENT_MEMBER',
      note: 'Submitted club membership application',
    });
    await setDoc(
      appRef,
      stripUndefined({
        ...payload,
        status: 'pending',
        presidentApprovalStatus: 'pending',
        facultyApprovalStatus: 'pending',
        statusHistory: history,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return appId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already have')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `membership_applications/${appId}`);
  }
}

export async function resubmitMembershipApplication(
  application: MembershipApplication,
  updates: Partial<
    Pick<
      MembershipApplication,
      | 'fullName'
      | 'studentId'
      | 'department'
      | 'academicYear'
      | 'section'
      | 'email'
      | 'contactNumber'
      | 'areasOfInterest'
      | 'technicalSkills'
      | 'motivation'
    >
  >,
  actor: UserProfile
) {
  const appRef = doc(db, 'membership_applications', application.id);
  try {
    const nextPres: SubmissionApprovalStatus =
      application.presidentApprovalStatus === 'approved' ? 'approved' : 'pending';
    const nextFac: SubmissionApprovalStatus =
      application.facultyApprovalStatus === 'approved' ? 'approved' : 'pending';
    const history = appendStatusHistory(application.statusHistory, {
      status: 'pending',
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      note: 'Applicant updated and resubmitted membership application',
    });

    await updateDoc(
      appRef,
      stripUndefined({
        fullName: updates.fullName ?? application.fullName,
        studentId: updates.studentId ?? application.studentId,
        department: updates.department ?? application.department,
        academicYear: updates.academicYear ?? application.academicYear,
        section: updates.section !== undefined ? updates.section : application.section,
        email: updates.email ?? application.email,
        contactNumber: updates.contactNumber ?? application.contactNumber,
        areasOfInterest: updates.areasOfInterest ?? application.areasOfInterest,
        technicalSkills: updates.technicalSkills ?? application.technicalSkills,
        motivation: updates.motivation ?? application.motivation,
        status: 'pending',
        presidentApprovalStatus: nextPres,
        facultyApprovalStatus: nextFac,
        statusHistory: history,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `membership_applications/${application.id}`);
    throw error;
  }
}

export async function editMembershipApplicationDetails(
  application: MembershipApplication,
  updates: Partial<
    Pick<
      MembershipApplication,
      | 'fullName'
      | 'studentId'
      | 'department'
      | 'academicYear'
      | 'section'
      | 'contactNumber'
      | 'areasOfInterest'
      | 'technicalSkills'
      | 'motivation'
    >
  >,
  actor: UserProfile
) {
  const appRef = doc(db, 'membership_applications', application.id);
  try {
    const history = appendStatusHistory(application.statusHistory, {
      status: application.status,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      note: 'Application details updated by club administrator',
    });
    await updateDoc(
      appRef,
      stripUndefined({
        fullName: updates.fullName ?? application.fullName,
        studentId: updates.studentId ?? application.studentId,
        department: updates.department ?? application.department,
        academicYear: updates.academicYear ?? application.academicYear,
        section: updates.section !== undefined ? updates.section : application.section,
        contactNumber: updates.contactNumber ?? application.contactNumber,
        areasOfInterest: updates.areasOfInterest ?? application.areasOfInterest,
        technicalSkills: updates.technicalSkills ?? application.technicalSkills,
        motivation: updates.motivation ?? application.motivation,
        presidentApprovalStatus: application.presidentApprovalStatus || 'pending',
        facultyApprovalStatus: application.facultyApprovalStatus || 'pending',
        statusHistory: history,
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      clubId: application.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Edited membership application details',
      entityType: 'membership_applications',
      entityId: application.id,
      details: `${updates.fullName || application.fullName} (${updates.studentId || application.studentId})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `membership_applications/${application.id}`);
    throw error;
  }
}

export async function fetchMyApplications(uid: string): Promise<MembershipApplication[]> {
  try {
    const q = query(collection(db, 'membership_applications'), where('applicantUid', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MembershipApplication, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'membership_applications');
  }
}

export async function fetchClubApplications(clubId: ClubId): Promise<MembershipApplication[]> {
  try {
    const q = query(collection(db, 'membership_applications'), where('clubId', '==', clubId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MembershipApplication, 'id'>),
      }))
      .sort((a, b) => getTimeSeconds(b.createdAt) - getTimeSeconds(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'membership_applications');
  }
}

export async function reviewMembershipApplication(params: {
  application: MembershipApplication;
  stage: 'president' | 'faculty';
  decision: 'approved' | 'rejected' | 'under_review' | 'modification_required';
  reviewNotes?: string;
  designation?: string;
  actor: UserProfile;
  clubName: string;
}) {
  const { application, stage, decision, reviewNotes, designation, actor, clubName } = params;
  const appRef = doc(db, 'membership_applications', application.id);
  try {
    const freshSnap = await getDoc(appRef);
    const current = freshSnap.exists()
      ? ({ id: freshSnap.id, ...(freshSnap.data() as Omit<MembershipApplication, 'id'>) })
      : application;

    const currentPres: SubmissionApprovalStatus = current.presidentApprovalStatus || 'pending';
    const currentFac: SubmissionApprovalStatus = current.facultyApprovalStatus || 'pending';

    const nextPres: SubmissionApprovalStatus = stage === 'president' ? decision : currentPres;
    const nextFac: SubmissionApprovalStatus = stage === 'faculty' ? decision : currentFac;

    let overallStatus: SubmissionApprovalStatus = 'pending';
    if (nextPres === 'rejected' || nextFac === 'rejected') {
      overallStatus = 'rejected';
    } else if (nextPres === 'approved' && nextFac === 'approved') {
      overallStatus = 'approved';
    } else if (decision === 'modification_required') {
      overallStatus = 'modification_required';
    } else if (decision === 'under_review') {
      overallStatus = 'under_review';
    }

    const stageLabel = stage === 'president' ? 'Club President' : 'Faculty Coordinator';
    const combinedSummaryNotes =
      reviewNotes?.trim() ||
      (overallStatus === 'approved'
        ? `Approved by both Club President and Faculty Coordinator`
        : `${stageLabel}: ${decision.replace(/_/g, ' ')}`);

    const history = appendStatusHistory(current.statusHistory, {
      status: overallStatus,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      note: `${stageLabel}: ${decision.replace(/_/g, ' ')}${reviewNotes?.trim() ? ` — ${reviewNotes.trim()}` : ''}`,
    });

    const stagePatch =
      stage === 'president'
        ? {
            presidentApprovalStatus: decision,
            presidentReviewedBy: actor.uid,
            presidentReviewerName: actor.fullName,
            presidentReviewNotes: reviewNotes || '',
            presidentReviewedAt: serverTimestamp(),
            facultyApprovalStatus: currentFac,
          }
        : {
            facultyApprovalStatus: decision,
            facultyReviewedBy: actor.uid,
            facultyReviewerName: actor.fullName,
            facultyReviewNotes: reviewNotes || '',
            facultyReviewedAt: serverTimestamp(),
            presidentApprovalStatus: currentPres,
          };

    const batch = writeBatch(db);
    batch.update(
      appRef,
      stripUndefined({
        ...stagePatch,
        status: overallStatus,
        reviewNotes: combinedSummaryNotes,
        reviewedBy: actor.uid,
        reviewedByName: actor.fullName,
        reviewedAt: serverTimestamp(),
        statusHistory: history,
        updatedAt: serverTimestamp(),
      })
    );

    if (overallStatus === 'approved') {
      const memId = `${current.clubId}_${current.applicantUid}`;
      const memRef = doc(db, 'club_memberships', memId);
      const existingMem = await getDoc(memRef);

      if (!existingMem.exists()) {
        let applicantPhotoUrl: string | undefined;
        let applicantPosition: string | undefined;
        try {
          const userSnap = await getDoc(doc(db, 'users', current.applicantUid));
          if (userSnap.exists()) {
            const u = userSnap.data() as UserProfile;
            applicantPhotoUrl = u.photoUrl;
            applicantPosition = u.clubPosition;
          }
        } catch {
          // Optional enrichment
        }

        const resolvedDesignation = designation?.trim() || applicantPosition?.trim() || 'Member';
        const verificationToken = generateSecureToken(24);
        const prefix = current.clubId === 'cyber-aegis' ? 'CA' : 'AIDS';
        const membershipCode = `GITAMW-${prefix}-${new Date().getFullYear()}-${generateSecureToken(6).toUpperCase()}`;

        batch.set(
          memRef,
          stripUndefined({
            clubId: current.clubId,
            memberUid: current.applicantUid,
            fullName: current.fullName,
            studentId: current.studentId,
            department: current.department,
            academicYear: current.academicYear,
            designation: resolvedDesignation,
            photoUrl: applicantPhotoUrl || undefined,
            membershipCode,
            verificationToken,
            status: 'active',
            showInPublicDirectory: true,
            approvedBy: actor.uid,
            joinedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );

        const verRef = doc(db, 'digital_id_verifications', verificationToken);
        batch.set(
          verRef,
          stripUndefined({
            verificationToken,
            clubId: current.clubId,
            clubName,
            fullName: current.fullName,
            studentId: current.studentId,
            membershipCode,
            designation: resolvedDesignation,
            academicYear: current.academicYear,
            photoUrl: applicantPhotoUrl || undefined,
            status: 'active',
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    await batch.commit();

    await logActivity({
      clubId: current.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: `${stageLabel} ${decision.replace(/_/g, ' ')} membership (Overall: ${overallStatus})`,
      entityType: 'membership_applications',
      entityId: current.id,
      details: `${current.fullName} (${current.studentId})`,
    });

    const awaitingLabel =
      nextPres === 'approved' && nextFac === 'pending'
        ? 'Faculty Coordinator'
        : nextFac === 'approved' && nextPres === 'pending'
        ? 'Club President'
        : '';

    const notifTitle =
      overallStatus === 'approved'
        ? 'Membership Approved by President & Faculty Coordinator'
        : overallStatus === 'rejected'
        ? `Membership Application Declined (${stageLabel})`
        : overallStatus === 'modification_required'
        ? `Membership Modification Requested (${stageLabel})`
        : overallStatus === 'under_review'
        ? `Membership Application Under Review (${stageLabel})`
        : `${stageLabel} Approved — Awaiting ${awaitingLabel}`;

    const notifMessage =
      overallStatus === 'approved'
        ? `Welcome to ${clubName}. Both your Club President and Faculty Coordinator approved your application. Your Digital Club ID is now active.`
        : overallStatus === 'rejected'
        ? `Your application to ${clubName} was declined during ${stageLabel} review. ${reviewNotes || ''}`
        : overallStatus === 'modification_required'
        ? `Changes requested for your ${clubName} application during ${stageLabel} review: ${reviewNotes || 'Please update and resubmit.'}`
        : overallStatus === 'under_review'
        ? `Your ${clubName} application is currently under review by the ${stageLabel}.`
        : `Your ${clubName} application received ${stageLabel} approval (1/2) and is now awaiting ${awaitingLabel} approval.`;

    await createNotification({
      recipientUid: current.applicantUid,
      clubId: current.clubId,
      title: notifTitle,
      message: notifMessage,
      category: 'Membership',
      linkUrl: '/dashboard',
    });

    if (overallStatus === 'approved' || overallStatus === 'rejected') {
      await sendTransactionalEmail({
        clubId: current.clubId,
        clubName,
        category: 'Membership',
        recipientEmail: current.email,
        subject: `${clubName} Membership Application ${overallStatus === 'approved' ? 'Approved' : 'Update'}`,
        text:
          overallStatus === 'approved'
            ? `Congratulations ${current.fullName},\n\nBoth the Club President and Faculty Coordinator have approved your membership application for ${clubName} at GITAMW. You can access your Digital Club ID from your member dashboard.`
            : `Hello ${current.fullName},\n\nThank you for applying to ${clubName}. Your application was not approved during ${stageLabel} review. ${reviewNotes || ''}`,
        dedupKey: `app_${current.id}_${overallStatus}`,
        sentByUid: actor.uid,
      });
    }
    return { overallStatus, nextPres, nextFac };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `membership_applications/${application.id}`);
    throw error;
  }
}

export async function fetchPublicClubMembers(clubId: ClubId): Promise<ClubMembership[]> {
  try {
    const q = query(
      collection(db, 'club_memberships'),
      where('clubId', '==', clubId),
      where('status', '==', 'active'),
      where('showInPublicDirectory', '==', true)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ClubMembership, 'id'>) }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'club_memberships');
  }
}

export async function fetchAllClubMembers(clubId: ClubId): Promise<ClubMembership[]> {
  try {
    const q = query(collection(db, 'club_memberships'), where('clubId', '==', clubId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ClubMembership, 'id'>) }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'club_memberships');
  }
}

export async function fetchMyMemberships(uid: string): Promise<ClubMembership[]> {
  try {
    const q = query(collection(db, 'club_memberships'), where('memberUid', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClubMembership, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'club_memberships');
  }
}

export async function updateMembershipRecord(
  membership: ClubMembership,
  updates: { status?: 'active' | 'inactive' | 'revoked'; designation?: string; showInPublicDirectory?: boolean },
  actor: UserProfile
) {
  try {
    const batch = writeBatch(db);
    const memRef = doc(db, 'club_memberships', membership.id);
    batch.update(
      memRef,
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );

    if (updates.status || updates.designation) {
      const verRef = doc(db, 'digital_id_verifications', membership.verificationToken);
      batch.update(
        verRef,
        stripUndefined({
          status: updates.status || membership.status,
          designation: updates.designation || membership.designation,
          updatedAt: serverTimestamp(),
        })
      );
    }

    await batch.commit();
    await logActivity({
      clubId: membership.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Updated membership / Digital ID',
      entityType: 'club_memberships',
      entityId: membership.id,
      details: `${membership.fullName} -> ${updates.status || membership.status}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `club_memberships/${membership.id}`);
  }
}

export async function verifyDigitalId(token: string): Promise<DigitalIdVerification | null> {
  try {
    const snap = await getDoc(doc(db, 'digital_id_verifications', token));
    if (!snap.exists()) return null;
    return snap.data() as DigitalIdVerification;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `digital_id_verifications/${token}`);
  }
}

// --- FEEDBACK ---
export async function submitFeedback(
  payload: Omit<FeedbackItem, 'id' | 'status' | 'createdAt'>
) {
  const rateRes = await fetch('/api/public/rate-check', { method: 'POST' });
  if (rateRes.status === 429) {
    throw new Error('Too many feedback submissions recently. Please wait a few minutes.');
  }
  try {
    const ref = await addDoc(
      collection(db, 'feedback'),
      stripUndefined({
        ...payload,
        status: 'unreviewed',
        createdAt: serverTimestamp(),
      })
    );
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'feedback');
  }
}

export async function fetchClubFeedback(clubId: ClubId): Promise<FeedbackItem[]> {
  try {
    const q = query(collection(db, 'feedback'), where('clubId', '==', clubId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<FeedbackItem, 'id'>) }))
      .sort((a, b) => getTimeSeconds(b.createdAt) - getTimeSeconds(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'feedback');
  }
}

export async function updateFeedbackReview(
  item: FeedbackItem,
  updates: { status: 'unreviewed' | 'reviewed'; adminNotes?: string },
  actor: UserProfile
) {
  try {
    await updateDoc(
      doc(db, 'feedback', item.id),
      stripUndefined({
        status: updates.status,
        adminNotes: updates.adminNotes || '',
        reviewedBy: actor.uid,
        reviewedAt: serverTimestamp(),
      })
    );
    await logActivity({
      clubId: item.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: `Marked feedback as ${updates.status}`,
      entityType: 'feedback',
      entityId: item.id,
      details: item.category,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `feedback/${item.id}`);
  }
}

// --- LEADERBOARD & PERFORMANCE RULES ---
export async function fetchPerformanceRules(clubId: ClubId): Promise<PerformanceRule[]> {
  try {
    const q = query(collection(db, 'performance_rules'), where('clubId', '==', clubId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PerformanceRule, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'performance_rules');
  }
}

export async function savePerformanceRule(
  rule: Omit<PerformanceRule, 'id' | 'updatedAt'> & { id?: string },
  actor: UserProfile
) {
  const id = rule.id || `${rule.clubId}_${rule.category.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`.slice(0, 120);
  try {
    await setDoc(
      doc(db, 'performance_rules', id),
      stripUndefined({
        clubId: rule.clubId,
        category: rule.category,
        defaultPoints: rule.defaultPoints,
        description: rule.description || '',
        active: rule.active,
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `performance_rules/${id}`);
  }
}

export async function fetchScoreTransactions(clubId: ClubId): Promise<ScoreTransaction[]> {
  try {
    const q = query(collection(db, 'score_transactions'), where('clubId', '==', clubId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ScoreTransaction, 'id'>) }))
      .sort((a, b) => getTimeSeconds(b.createdAt) - getTimeSeconds(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'score_transactions');
  }
}

export async function awardScorePoints(
  payload: Omit<ScoreTransaction, 'id' | 'createdAt'>,
  actor: UserProfile
) {
  try {
    if (payload.activityRefId && !payload.isCorrection) {
      const dupCheck = await getDocs(
        query(
          collection(db, 'score_transactions'),
          where('clubId', '==', payload.clubId),
          where('memberUid', '==', payload.memberUid),
          where('activityRefId', '==', payload.activityRefId)
        )
      );
      if (!dupCheck.empty) {
        throw new Error('Points have already been awarded to this member for this activity reference.');
      }
    }

    const ref = await addDoc(
      collection(db, 'score_transactions'),
      stripUndefined({
        ...payload,
        createdAt: serverTimestamp(),
      })
    );

    await logActivity({
      clubId: payload.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: payload.isCorrection ? 'Score correction recorded' : 'Awarded leaderboard points',
      entityType: 'score_transactions',
      entityId: ref.id,
      details: `${payload.memberName}: ${payload.points > 0 ? '+' : ''}${payload.points} pts (${payload.category})`,
    });

    return ref.id;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already been awarded')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, 'score_transactions');
  }
}

// --- MONTHLY PERFORMER ---
export async function fetchMonthlyPerformers(clubId: ClubId, includeRecommended = false): Promise<MonthlyPerformer[]> {
  try {
    const q = includeRecommended
      ? query(collection(db, 'monthly_performers'), where('clubId', '==', clubId))
      : query(
          collection(db, 'monthly_performers'),
          where('clubId', '==', clubId),
          where('status', '==', 'approved')
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MonthlyPerformer, 'id'>) }))
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'monthly_performers');
  }
}

export async function saveMonthlyPerformer(
  payload: Omit<MonthlyPerformer, 'id' | 'createdAt' | 'approvedAt'>,
  actor: UserProfile
) {
  const id = `${payload.clubId}_${payload.monthKey}`;
  const ref = doc(db, 'monthly_performers', id);
  try {
    const existing = await getDoc(ref);
    await setDoc(
      ref,
      stripUndefined({
        ...payload,
        approvedByUid: payload.status === 'approved' ? actor.uid : undefined,
        approvedByName: payload.status === 'approved' ? actor.fullName : undefined,
        approvedAt: payload.status === 'approved' ? serverTimestamp() : undefined,
        createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      })
    );

    await logActivity({
      clubId: payload.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: `Monthly Performer ${payload.status}`,
      entityType: 'monthly_performers',
      entityId: id,
      details: `${payload.monthLabel}: ${payload.memberName} (${payload.totalPoints} pts)`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `monthly_performers/${id}`);
  }
}

// --- CERTIFICATES ---
export async function fetchCertificates(
  clubId: ClubId,
  includeDrafts = false,
  myUid?: string
): Promise<CertificateRecord[]> {
  try {
    const list: CertificateRecord[] = [];
    const seen = new Set<string>();
    if (includeDrafts) {
      const snap = await getDocs(
        query(collection(db, 'certificates'), where('clubId', '==', clubId))
      );
      snap.forEach((d) => {
        seen.add(d.id);
        list.push({ id: d.id, ...(d.data() as Omit<CertificateRecord, 'id'>) });
      });
    } else {
      const queries = [
        getDocs(
          query(
            collection(db, 'certificates'),
            where('clubId', '==', clubId),
            where('publicationStatus', '==', 'published')
          )
        ),
      ];
      if (myUid) {
        queries.push(
          getDocs(
            query(
              collection(db, 'certificates'),
              where('clubId', '==', clubId),
              where('submittedByUid', '==', myUid)
            )
          ),
          getDocs(
            query(
              collection(db, 'certificates'),
              where('clubId', '==', clubId),
              where('recipientUid', '==', myUid)
            )
          )
        );
      }
      const snaps = await Promise.all(queries);
      for (const snap of snaps) {
        snap.forEach((d) => {
          if (!seen.has(d.id)) {
            const cert = { id: d.id, ...(d.data() as Omit<CertificateRecord, 'id'>) };
            const isOwn = Boolean(
              myUid && (cert.submittedByUid === myUid || cert.recipientUid === myUid)
            );
            const isApprovedPublic =
              (cert.publicationStatus ?? 'published') === 'published' &&
              (cert.approvalStatus ?? 'approved') === 'approved';
            if (isOwn || isApprovedPublic) {
              seen.add(d.id);
              list.push(cert);
            }
          }
        });
      }
    }
    return list.sort((a, b) => b.issueDate.localeCompare(a.issueDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'certificates');
  }
}

export async function fetchMyCertificates(uid: string): Promise<CertificateRecord[]> {
  try {
    const [asRecipient, asSubmitter] = await Promise.all([
      getDocs(query(collection(db, 'certificates'), where('recipientUid', '==', uid))),
      getDocs(query(collection(db, 'certificates'), where('submittedByUid', '==', uid))),
    ]);
    const map = new Map<string, CertificateRecord>();
    [asRecipient, asSubmitter].forEach((snap) => {
      snap.docs.forEach((d) => {
        if (!map.has(d.id)) {
          map.set(d.id, { id: d.id, ...(d.data() as Omit<CertificateRecord, 'id'>) });
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => b.issueDate.localeCompare(a.issueDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'certificates');
  }
}

export async function issueCertificate(
  payload: Omit<CertificateRecord, 'id' | 'certificateNumber' | 'status' | 'issuedAt' | 'updatedAt'>,
  actor: UserProfile
): Promise<CertificateRecord> {
  const prefix = payload.clubId === 'cyber-aegis' ? 'CA' : 'AIDS';
  const certNumber = `GITAMW-${prefix}-${new Date().getFullYear()}-${generateSecureToken(8).toUpperCase()}`;
  const publicationStatus = payload.publicationStatus || 'published';
  const approvalStatus: SubmissionApprovalStatus =
    publicationStatus === 'published' ? 'approved' : payload.approvalStatus || 'approved';
  const history = appendStatusHistory(payload.statusHistory, {
    status: approvalStatus,
    actorUid: actor.uid,
    actorName: actor.fullName,
    actorRole: actor.role,
    note: publicationStatus === 'published' ? 'Issued and published by administrator' : 'Created as draft',
  });
  try {
    const ref = await addDoc(
      collection(db, 'certificates'),
      stripUndefined({
        ...payload,
        publicationStatus,
        approvalStatus,
        submittedByUid: payload.submittedByUid || actor.uid,
        submittedByName: payload.submittedByName || actor.fullName,
        statusHistory: history,
        certificateNumber: certNumber,
        status: 'valid',
        issuedByUid: actor.uid,
        issuedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await logActivity({
      clubId: payload.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: `Created certificate (${publicationStatus})`,
      entityType: 'certificates',
      entityId: ref.id,
      details: `${certNumber} -> ${payload.recipientName}`,
    });

    if (payload.recipientUid && publicationStatus === 'published') {
      await createNotification({
        recipientUid: payload.recipientUid,
        clubId: payload.clubId,
        title: 'New Certificate Issued',
        message: `You received "${payload.title}" (${certNumber}). View or download it in your dashboard.`,
        category: 'Certificates',
        linkUrl: '/dashboard',
      });
    }

    return {
      id: ref.id,
      certificateNumber: certNumber,
      ...payload,
      publicationStatus,
      approvalStatus,
      status: 'valid',
      statusHistory: history,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'certificates');
  }
}

export async function submitUserCertificate(
  payload: {
    clubId: ClubId;
    clubName: string;
    certificateType: string;
    issuingOrganization: string;
    externalCertificateId?: string;
    recipientName: string;
    recipientStudentId?: string;
    title: string;
    description?: string;
    eventName: string;
    issueDate: string;
    fileUrl?: string;
    fileName?: string;
  },
  actor: UserProfile
): Promise<CertificateRecord> {
  const prefix = payload.clubId === 'cyber-aegis' ? 'CA' : 'AIDS';
  const certNumber = `GITAMW-${prefix}-SUB-${new Date().getFullYear()}-${generateSecureToken(6).toUpperCase()}`;
  const history = appendStatusHistory([], {
    status: 'pending',
    actorUid: actor.uid,
    actorName: actor.fullName,
    actorRole: actor.role,
    note: 'Submitted certificate for verification and approval',
  });
  const docPayload: Omit<CertificateRecord, 'id' | 'issuedAt' | 'updatedAt'> = {
    certificateNumber: certNumber,
    clubId: payload.clubId,
    clubName: payload.clubName,
    certificateType: payload.certificateType,
    issuingOrganization: payload.issuingOrganization.trim(),
    ...(payload.externalCertificateId?.trim()
      ? { externalCertificateId: payload.externalCertificateId.trim() }
      : {}),
    recipientUid: actor.uid,
    recipientName: payload.recipientName.trim() || actor.fullName,
    ...(payload.recipientStudentId?.trim()
      ? { recipientStudentId: payload.recipientStudentId.trim() }
      : {}),
    title: payload.title.trim(),
    ...(payload.description?.trim() ? { description: payload.description.trim() } : {}),
    eventName: payload.eventName.trim(),
    issueDate: payload.issueDate,
    ...(payload.fileUrl ? { fileUrl: payload.fileUrl } : {}),
    ...(payload.fileName ? { fileName: payload.fileName } : {}),
    signatoryName: payload.issuingOrganization.trim() || 'Issuing Authority',
    signatoryDesignation: 'Submitted Credential (Pending Review)',
    publicationStatus: 'draft',
    status: 'valid',
    approvalStatus: 'pending',
    submittedByUid: actor.uid,
    submittedByName: actor.fullName,
    statusHistory: history,
    issuedByUid: actor.uid,
  };
  try {
    const ref = await addDoc(
      collection(db, 'certificates'),
      stripUndefined({
        ...docPayload,
        issuedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return {
      id: ref.id,
      ...docPayload,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'certificates');
  }
}

export async function resubmitUserCertificate(
  cert: CertificateRecord,
  updates: Partial<CertificateRecord>,
  actor: UserProfile
) {
  const history = appendStatusHistory(cert.statusHistory, {
    status: 'pending',
    actorUid: actor.uid,
    actorName: actor.fullName,
    actorRole: actor.role,
    note: 'Resubmitted certificate after modification request',
  });
  try {
    await updateDoc(
      doc(db, 'certificates', cert.id),
      stripUndefined({
        certificateType: updates.certificateType ?? cert.certificateType,
        issuingOrganization: updates.issuingOrganization ?? cert.issuingOrganization,
        externalCertificateId:
          updates.externalCertificateId !== undefined
            ? updates.externalCertificateId
            : cert.externalCertificateId,
        recipientName: updates.recipientName ?? cert.recipientName,
        recipientStudentId:
          updates.recipientStudentId !== undefined
            ? updates.recipientStudentId
            : cert.recipientStudentId,
        title: updates.title ?? cert.title,
        description:
          updates.description !== undefined ? updates.description : cert.description,
        eventName: updates.eventName ?? cert.eventName,
        issueDate: updates.issueDate ?? cert.issueDate,
        fileUrl: updates.fileUrl !== undefined ? updates.fileUrl : cert.fileUrl,
        fileName: updates.fileName !== undefined ? updates.fileName : cert.fileName,
        signatoryName: updates.issuingOrganization ?? cert.signatoryName,
        signatoryDesignation: cert.signatoryDesignation,
        approvalStatus: 'pending',
        publicationStatus: 'draft',
        statusHistory: history,
        updatedAt: serverTimestamp(),
      })
    );
    if (cert.fileUrl && 'fileUrl' in updates && updates.fileUrl !== cert.fileUrl) {
      void deleteFileFromServer(cert.fileUrl);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `certificates/${cert.id}`);
  }
}

export async function reviewCertificate(
  cert: CertificateRecord,
  decision: SubmissionApprovalStatus,
  actor: UserProfile,
  reviewFeedback?: string,
  publishNow = true
) {
  const nextPub: 'published' | 'draft' =
    decision === 'approved' && publishNow ? 'published' : 'draft';
  const history = appendStatusHistory(cert.statusHistory, {
    status: decision,
    actorUid: actor.uid,
    actorName: actor.fullName,
    actorRole: actor.role,
    note: reviewFeedback?.trim() || (nextPub === 'published' ? 'Approved & Published' : undefined),
  });
  try {
    await updateDoc(
      doc(db, 'certificates', cert.id),
      stripUndefined({
        approvalStatus: decision,
        publicationStatus: nextPub,
        reviewFeedback:
          reviewFeedback !== undefined ? reviewFeedback : cert.reviewFeedback || '',
        reviewedBy: actor.uid,
        reviewedByName: actor.fullName,
        reviewedAt: serverTimestamp(),
        statusHistory: history,
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      clubId: cert.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: `Certificate ${decision}${nextPub === 'published' ? ' & published' : ''}`,
      entityType: 'certificates',
      entityId: cert.id,
      details: `${cert.certificateNumber} — ${cert.title}`,
    });

    const targetUid = cert.submittedByUid || cert.recipientUid;
    if (targetUid && targetUid !== actor.uid) {
      const label =
        decision === 'approved'
          ? nextPub === 'published'
            ? 'Approved & Published'
            : 'Approved (Draft)'
          : decision === 'modification_required'
          ? 'Modification Requested'
          : decision === 'under_review'
          ? 'Under Review'
          : 'Rejected';
      await createNotification({
        recipientUid: targetUid,
        clubId: cert.clubId,
        title: `Certificate ${label}`,
        message: reviewFeedback
          ? `Your certificate "${cert.title}" (${cert.certificateNumber}) status is ${label}: ${reviewFeedback}`
          : `Your certificate "${cert.title}" (${cert.certificateNumber}) has been marked as ${label}.`,
        category: 'Certificates',
        linkUrl: '/dashboard',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `certificates/${cert.id}`);
  }
}

export async function updateCertificate(
  cert: CertificateRecord,
  updates: Partial<CertificateRecord>,
  actor: UserProfile
) {
  const nextPub = updates.publicationStatus || cert.publicationStatus || 'published';
  const nextApproval: SubmissionApprovalStatus =
    updates.approvalStatus ||
    (nextPub === 'published' ? 'approved' : cert.approvalStatus || 'approved');
  try {
    await updateDoc(
      doc(db, 'certificates', cert.id),
      stripUndefined({
        ...updates,
        publicationStatus: nextPub,
        approvalStatus: nextApproval,
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      clubId: cert.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Updated certificate',
      entityType: 'certificates',
      entityId: cert.id,
      details: `${cert.certificateNumber} — ${updates.title || cert.title} (${nextPub})`,
    });
    if (
      cert.publicationStatus === 'draft' &&
      nextPub === 'published' &&
      (updates.recipientUid || cert.recipientUid || cert.submittedByUid)
    ) {
      await createNotification({
        recipientUid: (updates.recipientUid || cert.recipientUid || cert.submittedByUid)!,
        clubId: cert.clubId,
        title: 'New Certificate Published',
        message: `Your certificate "${updates.title || cert.title}" (${cert.certificateNumber}) is now available.`,
        category: 'Certificates',
        linkUrl: '/dashboard',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `certificates/${cert.id}`);
  }
}

export async function revokeCertificate(cert: CertificateRecord, reason: string, actor: UserProfile) {
  try {
    await updateDoc(doc(db, 'certificates', cert.id), {
      status: 'revoked',
      publicationStatus: cert.publicationStatus || 'published',
      revokedReason: reason.trim() || 'Revoked by club administrator',
      revokedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      clubId: cert.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Revoked certificate',
      entityType: 'certificates',
      entityId: cert.id,
      details: `${cert.certificateNumber} — ${reason}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `certificates/${cert.id}`);
  }
}

export async function deleteCertificate(
  id: string,
  clubId: ClubId,
  label: string,
  actor: UserProfile
) {
  try {
    await deleteDoc(doc(db, 'certificates', id));
    await logActivity({
      clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Deleted certificate',
      entityType: 'certificates',
      entityId: id,
      details: label,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `certificates/${id}`);
  }
}

export async function verifyCertificateByNumber(certNo: string): Promise<CertificateRecord | null> {
  try {
    const q = query(
      collection(db, 'certificates'),
      where('certificateNumber', '==', certNo.trim().toUpperCase()),
      where('publicationStatus', '==', 'published')
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    const cert = { id: d.id, ...(d.data() as Omit<CertificateRecord, 'id'>) };
    if ((cert.approvalStatus ?? 'approved') !== 'approved') return null;
    return cert;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'certificates');
  }
}

// --- TIMELINE ---
export async function fetchTimeline(clubId: ClubId): Promise<TimelineEntry[]> {
  try {
    const q = query(collection(db, 'timeline_entries'), where('clubId', '==', clubId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TimelineEntry, 'id'>) }))
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'timeline_entries');
  }
}

export async function createTimelineEntry(
  payload: Omit<TimelineEntry, 'id' | 'createdAt' | 'updatedAt'>,
  actor: UserProfile
) {
  try {
    if (payload.linkedEntityId && payload.linkedEntityType !== 'manual') {
      const dup = await getDocs(
        query(
          collection(db, 'timeline_entries'),
          where('clubId', '==', payload.clubId),
          where('linkedEntityId', '==', payload.linkedEntityId)
        )
      );
      if (!dup.empty) {
        throw new Error('This record is already linked to a timeline entry.');
      }
    }

    const ref = await addDoc(
      collection(db, 'timeline_entries'),
      stripUndefined({
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await logActivity({
      clubId: payload.clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Added timeline entry',
      entityType: 'timeline_entries',
      entityId: ref.id,
      details: payload.title,
    });
    return ref.id;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already linked')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, 'timeline_entries');
  }
}

export async function deleteTimelineEntry(id: string, clubId: ClubId, title: string, actor: UserProfile) {
  try {
    await deleteDoc(doc(db, 'timeline_entries', id));
    await logActivity({
      clubId,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Deleted timeline entry',
      entityType: 'timeline_entries',
      entityId: id,
      details: title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `timeline_entries/${id}`);
  }
}

// --- USERS, AUDIT LOGS & EMAIL LOGS ---
export async function fetchAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserRoleAssignment(
  targetUser: UserProfile,
  role: UserRole,
  assignedClub: ClubScope,
  actor: UserProfile
) {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.uid), {
      role,
      assignedClub,
      updatedAt: serverTimestamp(),
    });
    if (role === 'SUPER_ADMIN') {
      batch.set(doc(db, 'admins', targetUser.uid), { assignedBy: actor.uid });
    } else if (targetUser.role === 'SUPER_ADMIN') {
      batch.delete(doc(db, 'admins', targetUser.uid));
    }
    await batch.commit();

    await logActivity({
      clubId: assignedClub === 'none' ? 'both' : assignedClub,
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'Updated user role assignment',
      entityType: 'users',
      entityId: targetUser.uid,
      details: `${targetUser.email} -> ${role} (${assignedClub})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function updateOwnProfile(
  uid: string,
  updates: {
    fullName: string;
    contactEmail?: string;
    clubPosition?: string;
    studentId?: string;
    department?: string;
    academicYear?: string;
    photoUrl?: string;
    emailNotificationsEnabled: boolean;
  }
) {
  try {
    await updateDoc(
      doc(db, 'users', uid),
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );

    // Sync public-safe club member directory / card fields onto active club memberships
    try {
      const memSnap = await getDocs(
        query(collection(db, 'club_memberships'), where('memberUid', '==', uid))
      );
      if (!memSnap.empty) {
        const batch = writeBatch(db);
        memSnap.docs.forEach((d) => {
          batch.update(
            d.ref,
            stripUndefined({
              fullName: updates.fullName,
              designation: updates.clubPosition?.trim() ? updates.clubPosition.trim() : undefined,
              photoUrl: updates.photoUrl ? updates.photoUrl : undefined,
              updatedAt: serverTimestamp(),
            })
          );
        });
        await batch.commit();
      }
    } catch {
      // Membership sync is best-effort if no memberships exist or restricted
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchActivityLogs(clubId?: ClubId): Promise<ActivityLog[]> {
  try {
    const q = clubId
      ? query(collection(db, 'activity_logs'), where('clubId', '==', clubId))
      : collection(db, 'activity_logs');
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLog, 'id'>) }))
      .sort((a, b) => getTimeSeconds(b.createdAt) - getTimeSeconds(a.createdAt))
      .slice(0, 100);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'activity_logs');
  }
}

export async function fetchEmailLogs(clubId?: ClubId): Promise<EmailLog[]> {
  try {
    const q = clubId
      ? query(collection(db, 'email_logs'), where('clubId', '==', clubId))
      : collection(db, 'email_logs');
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<EmailLog, 'id'>) }))
      .sort((a, b) => getTimeSeconds(b.createdAt) - getTimeSeconds(a.createdAt))
      .slice(0, 100);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'email_logs');
  }
}
