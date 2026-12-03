import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderGit2,
  Loader2,
  Trophy,
  UserCheck,
} from 'lucide-react';
import {
  downloadExcelBuffer,
  extractIsoDate,
  generateAchievementsExcel,
  generateCertificationsExcel,
  generateJoiningApplicationsExcel,
  generateProjectsExcel,
  GeneratedExcelResult,
} from '../../lib/excelReports';
import { logExcelExport } from '../../services/portalService';
import {
  Achievement,
  CertificateRecord,
  ClubId,
  ClubInfo,
  MembershipApplication,
  ProjectSubmission,
  UserProfile,
} from '../../types/portal';

type ReportKind = 'joining' | 'projects' | 'certificates' | 'achievements';

interface CardFilterState {
  clubFilter: 'all' | ClubId;
  statusFilter: string;
  dateFrom: string;
  dateTo: string;
  mode: 'filtered' | 'all';
}

interface ExcelReportsModuleProps {
  clubs: Record<ClubId, ClubInfo>;
  allowedClubs: ClubId[];
  applications: MembershipApplication[];
  projects: ProjectSubmission[];
  certificates: CertificateRecord[];
  achievements: Achievement[];
  actorProfile: UserProfile;
  onBanner: (msg: { type: 'ok' | 'err'; text: string } | null) => void;
}

const DEFAULT_FILTER = (allowedClubs: ClubId[]): CardFilterState => ({
  clubFilter: allowedClubs.length === 1 ? allowedClubs[0] : 'all',
  statusFilter: 'all',
  dateFrom: '',
  dateTo: '',
  mode: 'filtered',
});

export function ExcelReportsModule({
  clubs,
  allowedClubs,
  applications,
  projects,
  certificates,
  achievements,
  actorProfile,
  onBanner,
}: ExcelReportsModuleProps) {
  const [filters, setFilters] = useState<Record<ReportKind, CardFilterState>>({
    joining: DEFAULT_FILTER(allowedClubs),
    projects: DEFAULT_FILTER(allowedClubs),
    certificates: DEFAULT_FILTER(allowedClubs),
    achievements: DEFAULT_FILTER(allowedClubs),
  });

  const [generating, setGenerating] = useState<Record<ReportKind, boolean>>({
    joining: false,
    projects: false,
    certificates: false,
    achievements: false,
  });

  const [generated, setGenerated] = useState<Partial<Record<ReportKind, GeneratedExcelResult>>>({});
  const [cardNotice, setCardNotice] = useState<Partial<Record<ReportKind, { type: 'warn' | 'ok'; text: string }>>>({});

  const updateFilter = (kind: ReportKind, patch: Partial<CardFilterState>) => {
    setFilters((prev) => ({
      ...prev,
      [kind]: { ...prev[kind], ...patch },
    }));
    setGenerated((prev) => {
      const next = { ...prev };
      delete next[kind];
      return next;
    });
    setCardNotice((prev) => {
      const next = { ...prev };
      delete next[kind];
      return next;
    });
  };

  const matchDateRange = (isoDate: string, from: string, to: string): boolean => {
    if (!from && !to) return true;
    if (!isoDate) return false;
    if (from && isoDate < from) return false;
    if (to && isoDate > to) return false;
    return true;
  };

  const matchStatus = (raw: string, wanted: string): boolean => {
    if (wanted === 'all') return true;
    if (wanted === 'modification_required') {
      return raw === 'modification_required' || raw === 'changes_requested';
    }
    return raw === wanted;
  };

  const filteredData = useMemo(() => {
    const jf = filters.joining;
    const joiningRows =
      jf.mode === 'all'
        ? applications
        : applications.filter((a) => {
            if (jf.clubFilter !== 'all' && a.clubId !== jf.clubFilter) return false;
            if (!matchStatus(a.status, jf.statusFilter)) return false;
            return matchDateRange(extractIsoDate(a.createdAt), jf.dateFrom, jf.dateTo);
          });

    const pf = filters.projects;
    const projectRows =
      pf.mode === 'all'
        ? projects
        : projects.filter((p) => {
            if (pf.clubFilter !== 'all' && p.clubId !== pf.clubFilter) return false;
            if (!matchStatus(p.status, pf.statusFilter)) return false;
            return matchDateRange(extractIsoDate(p.createdAt), pf.dateFrom, pf.dateTo);
          });

    const cf = filters.certificates;
    const certRows =
      cf.mode === 'all'
        ? certificates
        : certificates.filter((c) => {
            if (cf.clubFilter !== 'all' && c.clubId !== cf.clubFilter) return false;
            const st =
              c.approvalStatus || (c.publicationStatus === 'draft' ? 'pending' : 'approved');
            if (!matchStatus(st, cf.statusFilter)) return false;
            return matchDateRange(
              extractIsoDate(c.issuedAt, c.issueDate),
              cf.dateFrom,
              cf.dateTo
            );
          });

    const af = filters.achievements;
    const achRows =
      af.mode === 'all'
        ? achievements
        : achievements.filter((a) => {
            if (af.clubFilter !== 'all' && a.clubId !== af.clubFilter) return false;
            const st =
              a.approvalStatus || (a.status === 'draft' ? 'pending' : 'approved');
            if (!matchStatus(st, af.statusFilter)) return false;
            return matchDateRange(
              extractIsoDate(a.createdAt, a.achievementDate),
              af.dateFrom,
              af.dateTo
            );
          });

    return {
      joining: joiningRows,
      projects: projectRows,
      certificates: certRows,
      achievements: achRows,
    };
  }, [filters, applications, projects, certificates, achievements]);

  const handleGenerate = async (kind: ReportKind) => {
    setGenerating((p) => ({ ...p, [kind]: true }));
    setCardNotice((p) => ({ ...p, [kind]: undefined }));
    onBanner(null);

    try {
      const f = filters[kind];
      const targetClubs =
        f.mode === 'filtered' && f.clubFilter !== 'all' ? [f.clubFilter] : allowedClubs;

      let res: GeneratedExcelResult;
      if (kind === 'joining') {
        if (filteredData.joining.length === 0) {
          setCardNotice((p) => ({
            ...p,
            joining: { type: 'warn', text: 'No joining applications match the selected filters.' },
          }));
          return;
        }
        res = await generateJoiningApplicationsExcel(
          filteredData.joining,
          clubs,
          actorProfile,
          targetClubs
        );
      } else if (kind === 'projects') {
        if (filteredData.projects.length === 0) {
          setCardNotice((p) => ({
            ...p,
            projects: { type: 'warn', text: 'No project submissions match the selected filters.' },
          }));
          return;
        }
        res = await generateProjectsExcel(
          filteredData.projects,
          clubs,
          actorProfile,
          targetClubs
        );
      } else if (kind === 'certificates') {
        if (filteredData.certificates.length === 0) {
          setCardNotice((p) => ({
            ...p,
            certificates: { type: 'warn', text: 'No certificates match the selected filters.' },
          }));
          return;
        }
        res = await generateCertificationsExcel(
          filteredData.certificates,
          clubs,
          actorProfile,
          targetClubs
        );
      } else {
        if (filteredData.achievements.length === 0) {
          setCardNotice((p) => ({
            ...p,
            achievements: { type: 'warn', text: 'No achievements match the selected filters.' },
          }));
          return;
        }
        res = await generateAchievementsExcel(
          filteredData.achievements,
          clubs,
          actorProfile,
          targetClubs
        );
      }

      setGenerated((p) => ({ ...p, [kind]: res }));
      setCardNotice((p) => ({
        ...p,
        [kind]: {
          type: 'ok',
          text: `Workbook ready: ${res.filename} (${res.rowCount} record${res.rowCount === 1 ? '' : 's'}).`,
        },
      }));
    } catch (err) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to generate Excel workbook.',
      });
    } finally {
      setGenerating((p) => ({ ...p, [kind]: false }));
    }
  };

  const handleDownload = async (kind: ReportKind) => {
    const file = generated[kind];
    if (!file) return;
    downloadExcelBuffer(file.buffer, file.filename);
    const f = filters[kind];
    const clubScope: ClubId | 'both' =
      f.mode === 'filtered' && f.clubFilter !== 'all'
        ? f.clubFilter
        : allowedClubs.length === 1
        ? allowedClubs[0]
        : 'both';
    await logExcelExport({
      reportType: kind,
      clubScope,
      rowCount: file.rowCount,
      filename: file.filename,
      actor: actorProfile,
    });
    onBanner({
      type: 'ok',
      text: `Downloaded ${file.filename} (${file.rowCount} rows) and recorded audit log.`,
    });
  };

  const cards: {
    kind: ReportKind;
    title: string;
    subtitle: string;
    defaultFilename: string;
    Icon: React.ComponentType<{ className?: string }>;
    matchCount: number;
    totalCount: number;
  }[] = [
    {
      kind: 'joining',
      title: '1. Joining Applications Report',
      subtitle:
        'Exports student profile, registration number, department, year, section, interests, dual-approval stages, and review status.',
      defaultFilename: `Joining_Applications_${new Date().getFullYear()}.xlsx`,
      Icon: UserCheck,
      matchCount: filteredData.joining.length,
      totalCount: applications.length,
    },
    {
      kind: 'projects',
      title: '2. Projects Report',
      subtitle:
        'Exports project titles, categories, submitters, team members, technologies, URLs, publication status, and reviewer feedback.',
      defaultFilename: `Projects_Report_${new Date().getFullYear()}.xlsx`,
      Icon: FolderGit2,
      matchCount: filteredData.projects.length,
      totalCount: projects.length,
    },
    {
      kind: 'certificates',
      title: '3. Certifications Report',
      subtitle:
        'Exports certificate numbers, titles, issuing organizations, external IDs, recipients, issue dates, validity, and approval status.',
      defaultFilename: `Certifications_Report_${new Date().getFullYear()}.xlsx`,
      Icon: Award,
      matchCount: filteredData.certificates.length,
      totalCount: certificates.length,
    },
    {
      kind: 'achievements',
      title: '4. Achievements Report',
      subtitle:
        'Exports achievement titles, categories, levels, events, dates, recipients, recognition details, and approval status.',
      defaultFilename: `Achievements_Report_${new Date().getFullYear()}.xlsx`,
      Icon: Trophy,
      matchCount: filteredData.achievements.length,
      totalCount: achievements.length,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            Excel (.xlsx) Report Generator &amp; Export Center
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Generate genuine formatted `.xlsx` workbooks directly from live database records with
            frozen headers, auto-filters, and zero sensitive credential fields. Restricted to Super
            Admins, Faculty Coordinators, and Club Presidents.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {cards.map((card) => {
          const f = filters[card.kind];
          const gen = generated[card.kind];
          const notice = cardNotice[card.kind];
          const isGen = generating[card.kind];
          const Icon = card.Icon;

          return (
            <div
              key={card.kind}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Icon className="w-4 h-4 text-blue-700" />
                      {card.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">{card.subtitle}</p>
                  </div>
                  <span className="font-mono text-[11px] px-2 py-1 bg-slate-100 text-slate-700 rounded border border-slate-200 shrink-0 tabular-nums">
                    {card.matchCount} / {card.totalCount}
                  </span>
                </div>

                {/* Mode Toggle */}
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => updateFilter(card.kind, { mode: 'filtered' })}
                    className={`px-3 py-1.5 font-semibold rounded-lg border ${
                      f.mode === 'filtered'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Filtered Records
                  </button>
                  <button
                    type="button"
                    onClick={() => updateFilter(card.kind, { mode: 'all' })}
                    className={`px-3 py-1.5 font-semibold rounded-lg border ${
                      f.mode === 'all'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    All Permitted ({card.totalCount})
                  </button>
                </div>

                {f.mode === 'filtered' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200/80 rounded-lg p-3.5">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Club Filter</label>
                      <select
                        value={f.clubFilter}
                        disabled={allowedClubs.length === 1}
                        onChange={(e) =>
                          updateFilter(card.kind, {
                            clubFilter: e.target.value as 'all' | ClubId,
                          })
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white disabled:opacity-60"
                      >
                        {allowedClubs.length > 1 && <option value="all">All Permitted Clubs</option>}
                        {allowedClubs.map((cid) => (
                          <option key={cid} value={cid}>
                            {clubs[cid].name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Approval Status</label>
                      <select
                        value={f.statusFilter}
                        onChange={(e) =>
                          updateFilter(card.kind, { statusFilter: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                      >
                        <option value="all">All Statuses</option>
                        <option value="pending">Pending</option>
                        <option value="under_review">Under Review</option>
                        <option value="modification_required">Modification Required</option>
                        <option value="approved">Approved</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Date From</label>
                      <input
                        type="date"
                        value={f.dateFrom}
                        onChange={(e) => updateFilter(card.kind, { dateFrom: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Date To</label>
                      <input
                        type="date"
                        value={f.dateTo}
                        onChange={(e) => updateFilter(card.kind, { dateTo: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                      />
                    </div>
                  </div>
                )}

                {notice && (
                  <div
                    className={`p-3 rounded-lg text-xs border flex items-center gap-2 ${
                      notice.type === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    {notice.type === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{notice.text}</span>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                <span className="font-mono text-[11px] text-slate-500">
                  {card.defaultFilename}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isGen}
                    onClick={() => handleGenerate(card.kind)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
                  >
                    {isGen ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                    )}
                    {isGen ? 'Generating...' : 'Generate Excel'}
                  </button>
                  <button
                    type="button"
                    disabled={!gen}
                    onClick={() => handleDownload(card.kind)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-300 rounded-lg hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Excel
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
