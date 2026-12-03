import ExcelJS from 'exceljs';
import {
  Achievement,
  CertificateRecord,
  ClubId,
  ClubInfo,
  MembershipApplication,
  ProjectSubmission,
  UserProfile,
} from '../types/portal';

export interface GeneratedExcelResult {
  buffer: ArrayBuffer;
  filename: string;
  rowCount: number;
}

export function assertCanExportExcel(actor: UserProfile, allowedClubs: ClubId[]): void {
  const allowedRoles = ['SUPER_ADMIN', 'FACULTY_COORDINATOR', 'CLUB_PRESIDENT'];
  if (!allowedRoles.includes(actor.role) || allowedClubs.length === 0) {
    throw new Error(
      'Access denied: Only Super Admins, Faculty Coordinators, and Club Presidents can generate or download Excel reports.'
    );
  }
}

export function formatExcelTimestamp(val: unknown, fallback?: string): string {
  if (val && typeof val === 'object' && 'seconds' in val) {
    const sec = Number((val as { seconds: number }).seconds || 0);
    if (sec > 0) {
      return new Date(sec * 1000).toISOString().slice(0, 16).replace('T', ' ');
    }
  }
  if (typeof val === 'string' && val.trim()) {
    return val.trim().slice(0, 16).replace('T', ' ');
  }
  return fallback || '—';
}

export function extractIsoDate(val: unknown, fallback?: string): string {
  if (val && typeof val === 'object' && 'seconds' in val) {
    const sec = Number((val as { seconds: number }).seconds || 0);
    if (sec > 0) {
      return new Date(sec * 1000).toISOString().slice(0, 10);
    }
  }
  if (typeof val === 'string' && val.trim()) {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      return trimmed.slice(0, 10);
    }
    const parsed = Date.parse(trimmed);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString().slice(0, 10);
    }
  }
  if (fallback && /^\d{4}-\d{2}-\d{2}/.test(fallback)) {
    return fallback.slice(0, 10);
  }
  return '';
}

function safeCellText(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val).replace(/\r\n/g, '\n').trim();
  // Neutralize spreadsheet formula injection characters if any user-entered text starts with =, +, -, @
  if (/^[=+\-@]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

interface ColumnDef {
  header: string;
  key: string;
  minWidth?: number;
  maxWidth?: number;
  wrapText?: boolean;
}

async function buildFormattedWorkbook(params: {
  sheetName: string;
  headerHex: string;
  columns: ColumnDef[];
  rows: Record<string, string>[];
}): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'GITAMW Technical Clubs Portal';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(params.sheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = params.columns.map((col) => {
    const maxLen = params.rows.reduce((max, r) => {
      const val = r[col.key] || '';
      const firstLineLen = val.split('\n')[0]?.length || 0;
      return Math.max(max, firstLineLen);
    }, col.header.length);
    const width = Math.min(
      col.maxWidth ?? 42,
      Math.max(col.minWidth ?? 14, maxLen + 4)
    );
    return {
      header: col.header,
      key: col.key,
      width,
    };
  });

  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = {
      name: 'Calibri',
      size: 11,
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: params.headerHex },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: 'left',
      wrapText: false,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });

  params.rows.forEach((rowObj, idx) => {
    const dataRow = sheet.addRow(rowObj);
    const isEven = idx % 2 === 1;
    dataRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = params.columns[colNumber - 1];
      cell.font = {
        name: 'Calibri',
        size: 10,
        color: { argb: 'FF0F172A' },
      };
      if (isEven) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
      cell.alignment = {
        vertical: 'top',
        horizontal: 'left',
        wrapText: Boolean(colDef?.wrapText),
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: params.columns.length },
  };

  const out = await workbook.xlsx.writeBuffer();
  return out instanceof ArrayBuffer ? out : new Uint8Array(out).buffer;
}

export async function generateJoiningApplicationsExcel(
  applications: MembershipApplication[],
  clubs: Record<ClubId, ClubInfo>,
  actor: UserProfile,
  allowedClubs: ClubId[]
): Promise<GeneratedExcelResult> {
  assertCanExportExcel(actor, allowedClubs);
  const scoped = applications.filter((a) => allowedClubs.includes(a.clubId));

  const columns: ColumnDef[] = [
    { header: 'Submission ID', key: 'submissionId', minWidth: 22, maxWidth: 32 },
    { header: 'Student Name', key: 'fullName', minWidth: 20, maxWidth: 28 },
    { header: 'Registration Number', key: 'studentId', minWidth: 18, maxWidth: 22 },
    { header: 'Department', key: 'department', minWidth: 18, maxWidth: 30 },
    { header: 'Year', key: 'academicYear', minWidth: 10, maxWidth: 14 },
    { header: 'Section', key: 'section', minWidth: 10, maxWidth: 14 },
    { header: 'Email', key: 'email', minWidth: 24, maxWidth: 34 },
    { header: 'Phone Number', key: 'contactNumber', minWidth: 16, maxWidth: 20 },
    { header: 'Club Name', key: 'clubName', minWidth: 18, maxWidth: 24 },
    { header: 'Interests', key: 'areasOfInterest', minWidth: 22, maxWidth: 40, wrapText: true },
    { header: 'Technical Skills', key: 'technicalSkills', minWidth: 22, maxWidth: 40, wrapText: true },
    { header: 'Motivation', key: 'motivation', minWidth: 26, maxWidth: 45, wrapText: true },
    { header: 'President Status', key: 'presidentStatus', minWidth: 18, maxWidth: 22 },
    { header: 'Faculty Status', key: 'facultyStatus', minWidth: 18, maxWidth: 22 },
    { header: 'Approval Status', key: 'approvalStatus', minWidth: 20, maxWidth: 24 },
    { header: 'Reviewer Notes', key: 'reviewNotes', minWidth: 24, maxWidth: 40, wrapText: true },
    { header: 'Reviewed By', key: 'reviewedByName', minWidth: 20, maxWidth: 28 },
    { header: 'Reviewed Date', key: 'reviewedDate', minWidth: 18, maxWidth: 22 },
    { header: 'Submission Date', key: 'submissionDate', minWidth: 18, maxWidth: 22 },
  ];

  const rows = scoped.map((app) => ({
    submissionId: safeCellText(app.id),
    fullName: safeCellText(app.fullName),
    studentId: safeCellText(app.studentId),
    department: safeCellText(app.department),
    academicYear: safeCellText(app.academicYear),
    section: safeCellText(app.section || '—'),
    email: safeCellText(app.email),
    contactNumber: safeCellText(app.contactNumber),
    clubName: safeCellText(clubs[app.clubId]?.name || app.clubId),
    areasOfInterest: safeCellText(app.areasOfInterest),
    technicalSkills: safeCellText(app.technicalSkills),
    motivation: safeCellText(app.motivation),
    presidentStatus: safeCellText((app.presidentApprovalStatus || 'pending').replace(/_/g, ' ')),
    facultyStatus: safeCellText((app.facultyApprovalStatus || 'pending').replace(/_/g, ' ')),
    approvalStatus: safeCellText((app.status || 'pending').replace(/_/g, ' ')),
    reviewNotes: safeCellText(
      app.reviewNotes || app.presidentReviewNotes || app.facultyReviewNotes || ''
    ),
    reviewedByName: safeCellText(
      app.reviewedByName || app.facultyReviewerName || app.presidentReviewerName || ''
    ),
    reviewedDate: formatExcelTimestamp(
      app.reviewedAt || app.facultyReviewedAt || app.presidentReviewedAt
    ),
    submissionDate: formatExcelTimestamp(app.createdAt),
  }));

  const buffer = await buildFormattedWorkbook({
    sheetName: 'Joining Applications',
    headerHex: 'FF0F172A',
    columns,
    rows,
  });

  return {
    buffer,
    filename: `Joining_Applications_${new Date().getFullYear()}.xlsx`,
    rowCount: rows.length,
  };
}

export async function generateProjectsExcel(
  projects: ProjectSubmission[],
  clubs: Record<ClubId, ClubInfo>,
  actor: UserProfile,
  allowedClubs: ClubId[]
): Promise<GeneratedExcelResult> {
  assertCanExportExcel(actor, allowedClubs);
  const scoped = projects.filter((p) => allowedClubs.includes(p.clubId));

  const columns: ColumnDef[] = [
    { header: 'Submission ID', key: 'submissionId', minWidth: 20, maxWidth: 28 },
    { header: 'Project Title', key: 'title', minWidth: 22, maxWidth: 36, wrapText: true },
    { header: 'Category', key: 'category', minWidth: 18, maxWidth: 26 },
    { header: 'Club Name', key: 'clubName', minWidth: 18, maxWidth: 24 },
    { header: 'Submitted By', key: 'submittedByName', minWidth: 18, maxWidth: 26 },
    { header: 'Project Leader', key: 'projectLeader', minWidth: 18, maxWidth: 24 },
    { header: 'Mentor', key: 'mentorName', minWidth: 18, maxWidth: 24 },
    { header: 'Team Members', key: 'teamMembers', minWidth: 22, maxWidth: 38, wrapText: true },
    { header: 'Technologies Used', key: 'technologies', minWidth: 22, maxWidth: 36, wrapText: true },
    { header: 'Problem Statement', key: 'problemStatement', minWidth: 26, maxWidth: 42, wrapText: true },
    { header: 'Proposed Solution', key: 'proposedSolution', minWidth: 26, maxWidth: 42, wrapText: true },
    { header: 'Description', key: 'description', minWidth: 28, maxWidth: 45, wrapText: true },
    { header: 'Project URL', key: 'projectUrl', minWidth: 20, maxWidth: 34 },
    { header: 'GitHub URL', key: 'githubUrl', minWidth: 20, maxWidth: 34 },
    { header: 'Live Demo URL', key: 'liveUrl', minWidth: 20, maxWidth: 34 },
    { header: 'Supporting Doc', key: 'supportingDocName', minWidth: 18, maxWidth: 28 },
    { header: 'Publication Status', key: 'publicationStatus', minWidth: 18, maxWidth: 20 },
    { header: 'Approval Status', key: 'approvalStatus', minWidth: 20, maxWidth: 24 },
    { header: 'Reviewer Feedback', key: 'reviewFeedback', minWidth: 24, maxWidth: 40, wrapText: true },
    { header: 'Reviewed By', key: 'reviewedByName', minWidth: 18, maxWidth: 26 },
    { header: 'Reviewed Date', key: 'reviewedDate', minWidth: 18, maxWidth: 22 },
    { header: 'Submission Date', key: 'submissionDate', minWidth: 18, maxWidth: 22 },
  ];

  const rows = scoped.map((proj) => ({
    submissionId: safeCellText(proj.id),
    title: safeCellText(proj.title),
    category: safeCellText(proj.category),
    clubName: safeCellText(clubs[proj.clubId]?.name || proj.clubId),
    submittedByName: safeCellText(proj.submittedByName),
    projectLeader: safeCellText(proj.projectLeader || proj.submittedByName),
    mentorName: safeCellText(proj.mentorName || ''),
    teamMembers: safeCellText((proj.teamMembers || []).join(', ')),
    technologies: safeCellText((proj.technologies || []).join(', ')),
    problemStatement: safeCellText(proj.problemStatement || ''),
    proposedSolution: safeCellText(proj.proposedSolution || ''),
    description: safeCellText(proj.description),
    projectUrl: safeCellText(proj.projectUrl || ''),
    githubUrl: safeCellText(proj.githubUrl || ''),
    liveUrl: safeCellText(proj.liveUrl || ''),
    supportingDocName: safeCellText(
      proj.supportingDocName || proj.reportName || (proj.supportingDocUrl ? 'Attached' : '')
    ),
    publicationStatus: safeCellText(
      proj.publicationStatus || (proj.status === 'approved' ? 'published' : 'draft')
    ),
    approvalStatus: safeCellText((proj.status || 'pending').replace(/_/g, ' ')),
    reviewFeedback: safeCellText(proj.reviewFeedback || ''),
    reviewedByName: safeCellText(proj.reviewedByName || ''),
    reviewedDate: formatExcelTimestamp(proj.reviewedAt),
    submissionDate: formatExcelTimestamp(proj.createdAt),
  }));

  const buffer = await buildFormattedWorkbook({
    sheetName: 'Projects Report',
    headerHex: 'FF1E3A8A',
    columns,
    rows,
  });

  return {
    buffer,
    filename: `Projects_Report_${new Date().getFullYear()}.xlsx`,
    rowCount: rows.length,
  };
}

export async function generateCertificationsExcel(
  certificates: CertificateRecord[],
  clubs: Record<ClubId, ClubInfo>,
  actor: UserProfile,
  allowedClubs: ClubId[]
): Promise<GeneratedExcelResult> {
  assertCanExportExcel(actor, allowedClubs);
  const scoped = certificates.filter((c) => allowedClubs.includes(c.clubId));

  const columns: ColumnDef[] = [
    { header: 'Certificate / Submission ID', key: 'certificateNumber', minWidth: 24, maxWidth: 32 },
    { header: 'Certificate Title', key: 'title', minWidth: 24, maxWidth: 36, wrapText: true },
    { header: 'Issuing Organization', key: 'issuingOrganization', minWidth: 22, maxWidth: 32 },
    { header: 'External Credential ID', key: 'externalCertificateId', minWidth: 18, maxWidth: 26 },
    { header: 'Recipient Name', key: 'recipientName', minWidth: 20, maxWidth: 28 },
    { header: 'Registration Number', key: 'recipientStudentId', minWidth: 18, maxWidth: 22 },
    { header: 'Category', key: 'certificateType', minWidth: 18, maxWidth: 26 },
    { header: 'Club Name', key: 'clubName', minWidth: 18, maxWidth: 24 },
    { header: 'Related Event', key: 'eventName', minWidth: 20, maxWidth: 32 },
    { header: 'Issue Date', key: 'issueDate', minWidth: 14, maxWidth: 16 },
    { header: 'Submitted By', key: 'submittedByName', minWidth: 18, maxWidth: 26 },
    { header: 'Credential Validity', key: 'validity', minWidth: 16, maxWidth: 18 },
    { header: 'Publication Status', key: 'publicationStatus', minWidth: 18, maxWidth: 20 },
    { header: 'Approval Status', key: 'approvalStatus', minWidth: 20, maxWidth: 24 },
    { header: 'Reviewer Feedback', key: 'reviewFeedback', minWidth: 24, maxWidth: 40, wrapText: true },
    { header: 'Reviewed By', key: 'reviewedByName', minWidth: 18, maxWidth: 26 },
    { header: 'Reviewed Date', key: 'reviewedDate', minWidth: 18, maxWidth: 22 },
    { header: 'Submission Date', key: 'submittedDate', minWidth: 18, maxWidth: 22 },
    { header: 'Attached File', key: 'fileName', minWidth: 18, maxWidth: 28 },
  ];

  const rows = scoped.map((cert) => ({
    certificateNumber: safeCellText(cert.certificateNumber || cert.id),
    title: safeCellText(cert.title),
    issuingOrganization: safeCellText(cert.issuingOrganization || cert.clubName || cert.signatoryName),
    externalCertificateId: safeCellText(cert.externalCertificateId || ''),
    recipientName: safeCellText(cert.recipientName),
    recipientStudentId: safeCellText(cert.recipientStudentId || ''),
    certificateType: safeCellText(cert.certificateType),
    clubName: safeCellText(clubs[cert.clubId]?.name || cert.clubName),
    eventName: safeCellText(cert.eventName),
    issueDate: safeCellText(cert.issueDate),
    submittedByName: safeCellText(cert.submittedByName || cert.signatoryName),
    validity: safeCellText(cert.status),
    publicationStatus: safeCellText(cert.publicationStatus || 'published'),
    approvalStatus: safeCellText(
      (cert.approvalStatus || (cert.publicationStatus === 'draft' ? 'pending' : 'approved')).replace(/_/g, ' ')
    ),
    reviewFeedback: safeCellText(cert.reviewFeedback || ''),
    reviewedByName: safeCellText(cert.reviewedByName || ''),
    reviewedDate: formatExcelTimestamp(cert.reviewedAt),
    submittedDate: formatExcelTimestamp(cert.issuedAt, cert.issueDate),
    fileName: safeCellText(cert.fileName || (cert.fileUrl ? 'Attached File' : 'Auto QR PNG')),
  }));

  const buffer = await buildFormattedWorkbook({
    sheetName: 'Certifications Report',
    headerHex: 'FF312E81',
    columns,
    rows,
  });

  return {
    buffer,
    filename: `Certifications_Report_${new Date().getFullYear()}.xlsx`,
    rowCount: rows.length,
  };
}

export async function generateAchievementsExcel(
  achievements: Achievement[],
  clubs: Record<ClubId, ClubInfo>,
  actor: UserProfile,
  allowedClubs: ClubId[]
): Promise<GeneratedExcelResult> {
  assertCanExportExcel(actor, allowedClubs);
  const scoped = achievements.filter((a) => allowedClubs.includes(a.clubId));

  const columns: ColumnDef[] = [
    { header: 'Submission ID', key: 'submissionId', minWidth: 20, maxWidth: 28 },
    { header: 'Achievement Title', key: 'title', minWidth: 24, maxWidth: 36, wrapText: true },
    { header: 'Category', key: 'category', minWidth: 18, maxWidth: 26 },
    { header: 'Level', key: 'level', minWidth: 14, maxWidth: 18 },
    { header: 'Event Name', key: 'eventName', minWidth: 20, maxWidth: 32 },
    { header: 'Club Name', key: 'clubName', minWidth: 18, maxWidth: 24 },
    { header: 'Achievement Date', key: 'achievementDate', minWidth: 16, maxWidth: 18 },
    { header: 'Team Members / Recipients', key: 'teamMembers', minWidth: 22, maxWidth: 38, wrapText: true },
    { header: 'Recognition Details', key: 'recognitionDetails', minWidth: 20, maxWidth: 32, wrapText: true },
    { header: 'Description', key: 'description', minWidth: 28, maxWidth: 45, wrapText: true },
    { header: 'Submitted By', key: 'submittedByName', minWidth: 18, maxWidth: 26 },
    { header: 'Publication Status', key: 'publicationStatus', minWidth: 18, maxWidth: 20 },
    { header: 'Approval Status', key: 'approvalStatus', minWidth: 20, maxWidth: 24 },
    { header: 'Reviewer Feedback', key: 'reviewFeedback', minWidth: 24, maxWidth: 40, wrapText: true },
    { header: 'Reviewed By', key: 'reviewedByName', minWidth: 18, maxWidth: 26 },
    { header: 'Reviewed Date', key: 'reviewedDate', minWidth: 18, maxWidth: 22 },
    { header: 'Submission Date', key: 'submittedDate', minWidth: 18, maxWidth: 22 },
    { header: 'Supporting Certificate', key: 'supportingCertificate', minWidth: 18, maxWidth: 24 },
  ];

  const rows = scoped.map((ach) => ({
    submissionId: safeCellText(ach.id),
    title: safeCellText(ach.title),
    category: safeCellText(ach.category),
    level: safeCellText(ach.level || 'College'),
    eventName: safeCellText(ach.eventName),
    clubName: safeCellText(clubs[ach.clubId]?.name || ach.clubId),
    achievementDate: safeCellText(ach.achievementDate),
    teamMembers: safeCellText((ach.teamMembers || []).join(', ')),
    recognitionDetails: safeCellText(ach.recognitionDetails || ''),
    description: safeCellText(ach.description),
    submittedByName: safeCellText(ach.submittedByName || ''),
    publicationStatus: safeCellText(ach.status),
    approvalStatus: safeCellText(
      (ach.approvalStatus || (ach.status === 'published' ? 'approved' : 'pending')).replace(/_/g, ' ')
    ),
    reviewFeedback: safeCellText(ach.reviewFeedback || ''),
    reviewedByName: safeCellText(ach.reviewedByName || ''),
    reviewedDate: formatExcelTimestamp(ach.reviewedAt),
    submittedDate: formatExcelTimestamp(ach.createdAt, ach.achievementDate),
    supportingCertificate: safeCellText(ach.certificateUrl ? 'Attached' : 'None'),
  }));

  const buffer = await buildFormattedWorkbook({
    sheetName: 'Achievements Report',
    headerHex: 'FF064E3B',
    columns,
    rows,
  });

  return {
    buffer,
    filename: `Achievements_Report_${new Date().getFullYear()}.xlsx`,
    rowCount: rows.length,
  };
}

export function downloadExcelBuffer(buffer: ArrayBuffer, filename: string): void {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
