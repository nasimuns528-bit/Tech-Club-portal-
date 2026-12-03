import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Ban,
  AlertCircle,
  Search,
  Loader2,
  Download,
  FileText,
} from 'lucide-react';
import { SiteHeader } from '../components/layout/SiteHeader';
import { CollegeCrest } from '../components/common/ClubLogos';
import { SafeImage } from '../components/common/SafeImage';
import { isSafeUrl } from '../lib/firebase';
import { verifyCertificateByNumber, verifyDigitalId } from '../services/portalService';
import { CertificateRecord, DigitalIdVerification } from '../types/portal';
import { COLLEGE_NAME } from '../lib/clubDefaults';

export function VerifyLookupPage() {
  const [mode, setMode] = useState<'member' | 'certificate'>('member');
  const [code, setCode] = useState('');
  const navigate = useNavigate();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim();
    if (!cleaned) return;
    if (mode === 'member') {
      navigate(`/verify/member/${encodeURIComponent(cleaned)}`);
    } else {
      navigate(`/verify/certificate/${encodeURIComponent(cleaned)}`);
    }
  };

  return (
    <div className="min-h-screen flex flex-col portal-light-surface">
      <SiteHeader />
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-14">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <div className="flex items-center gap-2.5">
              <CollegeCrest className="w-8 h-8 shrink-0" />
              <p className="text-xs font-semibold text-blue-800">{COLLEGE_NAME}</p>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-2">
              Credential Verification Portal
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Verify an official GITAMW Technical Club Digital ID token or Certificate Number.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setMode('member')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                mode === 'member'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Digital Club ID
            </button>
            <button
              type="button"
              onClick={() => setMode('certificate')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                mode === 'certificate'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Certificate Number
            </button>
          </div>

          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={
                mode === 'member'
                  ? 'Enter verification token from QR code'
                  : 'e.g. GITAMW-CA-2026-XXXXXXXX'
              }
              className="flex-1 px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              required
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              Verify
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

export function VerifyMemberPage() {
  const { token } = useParams<{ token: string }>();
  const [record, setRecord] = useState<DigitalIdVerification | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await verifyDigitalId(token);
        if (active) setRecord(res);
      } catch {
        if (active) setError('Unable to verify Digital ID token.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen flex flex-col portal-light-surface">
      <SiteHeader />
      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-14">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-600">
            <CollegeCrest className="w-7 h-7 shrink-0" />
            <span>{COLLEGE_NAME} · Digital ID Verification</span>
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Verifying membership record...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          ) : !record ? (
            <div className="p-5 rounded-lg bg-slate-50 border border-slate-200 text-center space-y-2">
              <AlertCircle className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-base font-semibold text-slate-900">Invalid Digital Club ID</p>
              <p className="text-xs text-slate-600">
                No active or historical membership matches this verification identifier.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div
                className={`flex items-center gap-2.5 p-3.5 rounded-lg border text-sm font-semibold ${
                  record.status === 'active'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : record.status === 'revoked'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                {record.status === 'active' ? (
                  <ShieldCheck className="w-5 h-5 shrink-0" />
                ) : record.status === 'revoked' ? (
                  <Ban className="w-5 h-5 shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 shrink-0" />
                )}
                <span>
                  Membership Status:{' '}
                  {record.status === 'active'
                    ? 'Valid & Active'
                    : record.status === 'revoked'
                    ? 'Revoked'
                    : 'Inactive'}
                </span>
              </div>

              <div className="flex items-center gap-4">
                {record.photoUrl && (
                  <SafeImage
                    src={record.photoUrl}
                    alt={record.fullName}
                    className="w-16 h-16 rounded-lg object-cover border border-slate-200"
                  />
                )}
                <div>
                  <h1 className="text-xl font-bold text-slate-900">{record.fullName}</h1>
                  <p className="text-sm text-slate-600">
                    {record.clubName} · {record.designation}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Membership ID</dt>
                  <dd className="font-mono font-medium text-slate-900 mt-0.5 tabular-nums">
                    {record.membershipCode}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Student ID</dt>
                  <dd className="font-mono font-medium text-slate-900 mt-0.5 tabular-nums">
                    {record.studentId}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Academic Year</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{record.academicYear}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export function VerifyCertificatePage() {
  const { certCode } = useParams<{ certCode: string }>();
  const [cert, setCert] = useState<CertificateRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!certCode) {
        setLoading(false);
        return;
      }
      try {
        const res = await verifyCertificateByNumber(certCode);
        if (active) setCert(res);
      } catch {
        if (active) setError('Unable to verify certificate.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [certCode]);

  return (
    <div className="min-h-screen flex flex-col portal-light-surface">
      <SiteHeader />
      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-14">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-600">
            <CollegeCrest className="w-7 h-7 shrink-0" />
            <span>{COLLEGE_NAME} · Certificate Verification</span>
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Checking certificate authenticity...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          ) : !cert ? (
            <div className="p-5 rounded-lg bg-slate-50 border border-slate-200 text-center space-y-2">
              <AlertCircle className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-base font-semibold text-slate-900">Invalid Certificate ID</p>
              <p className="text-xs text-slate-600">
                No issued certificate matches <span className="font-mono">{certCode}</span>.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div
                className={`flex items-center gap-2.5 p-3.5 rounded-lg border text-sm font-semibold ${
                  cert.status === 'valid'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {cert.status === 'valid' ? (
                  <ShieldCheck className="w-5 h-5 shrink-0" />
                ) : (
                  <Ban className="w-5 h-5 shrink-0" />
                )}
                <span>
                  {cert.status === 'valid'
                    ? 'Authentic & Valid Certificate'
                    : `Certificate Revoked${cert.revokedReason ? ` — ${cert.revokedReason}` : ''}`}
                </span>
              </div>

              <div>
                <p className="text-xs text-slate-500">{cert.certificateType}</p>
                <h1 className="text-xl font-bold text-slate-900 mt-0.5">{cert.title}</h1>
                <p className="text-sm text-slate-600 mt-1">
                  Issued to <span className="font-semibold text-slate-900">{cert.recipientName}</span>
                  {cert.recipientStudentId ? (
                    <span className="font-mono text-xs text-slate-500 ml-1 tabular-nums">
                      ({cert.recipientStudentId})
                    </span>
                  ) : null}
                </p>
                {cert.description && (
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{cert.description}</p>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Certificate Number</dt>
                  <dd className="font-mono font-medium text-slate-900 mt-0.5 tabular-nums">
                    {cert.certificateNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Issuing Club</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {cert.clubName}
                    {cert.issuingOrganization ? ` (${cert.issuingOrganization})` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Event / Activity</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{cert.eventName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Issue Date</dt>
                  <dd className="font-medium text-slate-900 mt-0.5 tabular-nums">
                    {cert.issueDate}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-slate-500">Authorized Signatory</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {cert.signatoryName} · {cert.signatoryDesignation}
                  </dd>
                </div>
              </dl>

              {cert.status === 'valid' && cert.fileUrl && isSafeUrl(cert.fileUrl) && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-700">
                      Official Certificate Document
                    </span>
                    <a
                      href={cert.fileUrl}
                      download={cert.fileName || `${cert.certificateNumber}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Certificate
                    </a>
                  </div>
                  {cert.fileUrl.toLowerCase().endsWith('.pdf') ? (
                    <div className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                      <FileText className="w-4 h-4 text-red-600 shrink-0" />
                      <span className="truncate">{cert.fileName || 'Certificate Document (PDF)'}</span>
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                      <SafeImage
                        src={cert.fileUrl}
                        alt={cert.title}
                        className="w-full max-h-80 object-contain"
                        fallbackTitle={cert.title}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
