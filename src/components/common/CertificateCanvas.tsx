import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Award,
  Download,
  ExternalLink,
  Eye,
  FileText,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { CertificateRecord } from '../../types/portal';
import { COLLEGE_NAME, DEPARTMENT_NAME } from '../../lib/clubDefaults';
import { isSafeUrl } from '../../lib/firebase';
import { SafeImage } from './SafeImage';

export function CertificateCard({
  certificate,
  actionSlot,
}: {
  certificate: CertificateRecord;
  actionSlot?: React.ReactNode;
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);

  const verifyPath = `/verify/certificate/${certificate.certificateNumber}`;
  const verifyUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${verifyPath}` : verifyPath;

  const hasSafeAttachment = Boolean(certificate.fileUrl && isSafeUrl(certificate.fileUrl));
  const isPdfAttachment = Boolean(
    hasSafeAttachment &&
      (certificate.fileUrl?.toLowerCase().endsWith('.pdf') ||
        certificate.fileName?.toLowerCase().endsWith('.pdf'))
  );

  useEffect(() => {
    QRCode.toDataURL(verifyUrl, {
      width: 200,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [verifyUrl]);

  useEffect(() => {
    if (!previewOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewOpen]);

  const handleDownloadPng = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1400;
    canvas.height = 980;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isCyber = certificate.clubId === 'cyber-aegis';
    const accent = isCyber ? '#0284C7' : '#6D28D9';

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 6;
    ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(52, 52, canvas.width - 104, canvas.height - 104);

    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'center';
    ctx.font = '700 26px sans-serif';
    ctx.fillText(COLLEGE_NAME.toUpperCase(), canvas.width / 2, 130);

    ctx.fillStyle = '#475569';
    ctx.font = '500 20px sans-serif';
    ctx.fillText(`${DEPARTMENT_NAME} · ${certificate.clubName}`, canvas.width / 2, 168);

    ctx.fillStyle = accent;
    ctx.font = '700 24px sans-serif';
    ctx.fillText(certificate.certificateType.toUpperCase(), canvas.width / 2, 260);

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 54px sans-serif';
    ctx.fillText(certificate.title, canvas.width / 2, 332);

    ctx.fillStyle = '#475569';
    ctx.font = '500 24px sans-serif';
    ctx.fillText('This certificate is proudly presented to', canvas.width / 2, 415);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 48px sans-serif';
    ctx.fillText(certificate.recipientName, canvas.width / 2, 488);

    if (certificate.recipientStudentId) {
      ctx.fillStyle = '#64748B';
      ctx.font = '500 20px monospace';
      ctx.fillText(`Student ID: ${certificate.recipientStudentId}`, canvas.width / 2, 530);
    }

    ctx.fillStyle = '#334155';
    ctx.font = '500 24px sans-serif';
    ctx.fillText(`For participation and contribution in ${certificate.eventName}`, canvas.width / 2, 600);
    ctx.fillText(`Issued on ${certificate.issueDate}`, canvas.width / 2, 642);

    ctx.textAlign = 'left';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(130, 810);
    ctx.lineTo(460, 810);
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 22px sans-serif';
    ctx.fillText(certificate.signatoryName, 130, 845);
    ctx.fillStyle = '#475569';
    ctx.font = '500 18px sans-serif';
    ctx.fillText(certificate.signatoryDesignation, 130, 875);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748B';
    ctx.font = '500 16px monospace';
    ctx.fillText(`Certificate ID: ${certificate.certificateNumber}`, canvas.width / 2, 855);
    ctx.fillText(`Status: ${certificate.status.toUpperCase()}`, canvas.width / 2, 885);

    if (qrDataUrl) {
      const qrImg = new Image();
      qrImg.src = qrDataUrl;
      await new Promise((res) => {
        qrImg.onload = res;
        qrImg.onerror = res;
      });
      ctx.drawImage(qrImg, 1120, 730, 160, 160);
    }

    const link = document.createElement('a');
    link.download = `${certificate.certificateNumber}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <>
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          {hasSafeAttachment && !isPdfAttachment && (
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="block w-full aspect-[16/9] rounded-lg overflow-hidden border border-slate-200 bg-slate-50 group"
            >
              <SafeImage
                src={certificate.fileUrl}
                alt={certificate.title}
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                fallbackTitle={certificate.title}
              />
            </button>
          )}

          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>{certificate.certificateType}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{certificate.issueDate}</span>
                {certificate.publicationStatus === 'draft' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-700">Draft</span>
                  </>
                )}
              </div>
              <h3 className="text-base font-semibold text-slate-900">{certificate.title}</h3>
              <p className="text-sm text-slate-600">
                Recipient:{' '}
                <span className="font-medium text-slate-900">{certificate.recipientName}</span>
                {certificate.recipientStudentId ? (
                  <span className="font-mono text-xs text-slate-500 ml-1 tabular-nums">
                    ({certificate.recipientStudentId})
                  </span>
                ) : null}
              </p>
              <p className="text-xs text-slate-500">
                Event: {certificate.eventName}
                {certificate.issuingOrganization ? ` · Issued by ${certificate.issuingOrganization}` : ''}
                {certificate.externalCertificateId ? ` · Credential ID: ${certificate.externalCertificateId}` : ''}
              </p>
              {certificate.description && (
                <p className="text-xs text-slate-600 leading-relaxed pt-1 line-clamp-2">
                  {certificate.description}
                </p>
              )}
            </div>

            <div className="shrink-0">
              {certificate.approvalStatus && certificate.approvalStatus !== 'approved' ? (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold capitalize ${
                    certificate.approvalStatus === 'rejected'
                      ? 'text-red-700'
                      : certificate.approvalStatus === 'under_review'
                      ? 'text-sky-700'
                      : 'text-amber-700'
                  }`}
                >
                  {certificate.approvalStatus.replace(/_/g, ' ')}
                </span>
              ) : certificate.status === 'valid' ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <ShieldCheck className="w-4 h-4" />
                  Valid
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                  <ShieldAlert className="w-4 h-4" />
                  Revoked
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {certificate.certificateNumber}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                Preview
              </button>
              <Link
                to={verifyPath}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Verify
              </Link>
              {hasSafeAttachment && (
                <a
                  href={certificate.fileUrl}
                  download={certificate.fileName || `${certificate.certificateNumber}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {isPdfAttachment ? 'PDF' : 'File'}
                </a>
              )}
              {certificate.status === 'valid' && (
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PNG
                </button>
              )}
            </div>
          </div>

          {actionSlot}
        </div>
      </div>

      {previewOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{certificate.title}</p>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {certificate.certificateNumber} · {certificate.recipientName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
                aria-label="Close preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50">
              {hasSafeAttachment ? (
                isPdfAttachment ? (
                  <iframe
                    src={certificate.fileUrl}
                    title={certificate.title}
                    className="w-full h-[55vh] rounded-lg border border-slate-200 bg-white"
                  />
                ) : (
                  <div className="bg-white border border-slate-200 rounded-lg p-3 flex justify-center">
                    <img
                      src={certificate.fileUrl}
                      alt={certificate.title}
                      className="max-h-[55vh] w-auto object-contain rounded"
                    />
                  </div>
                )
              ) : (
                <div className="bg-white border-2 border-slate-900 rounded-lg p-6 sm:p-8 text-center space-y-4">
                  <p className="text-xs font-bold tracking-wider uppercase text-slate-800">
                    {COLLEGE_NAME}
                  </p>
                  <p className="text-xs text-slate-500">
                    {DEPARTMENT_NAME} · {certificate.clubName}
                  </p>
                  <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">
                    {certificate.certificateType}
                  </p>
                  <h4 className="text-2xl font-bold text-slate-900">{certificate.title}</h4>
                  <p className="text-xs text-slate-500">This certificate is proudly presented to</p>
                  <p className="text-xl font-bold text-slate-900">{certificate.recipientName}</p>
                  {certificate.recipientStudentId && (
                    <p className="text-xs font-mono text-slate-500">
                      Student ID: {certificate.recipientStudentId}
                    </p>
                  )}
                  <p className="text-xs text-slate-600 max-w-xl mx-auto">
                    For achievement and contribution in {certificate.eventName} · Issued{' '}
                    {certificate.issueDate}
                  </p>
                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-left">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        {certificate.signatoryName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {certificate.signatoryDesignation}
                      </p>
                    </div>
                    {qrDataUrl && (
                      <img
                        src={qrDataUrl}
                        alt="Verification QR Code"
                        className="w-16 h-16 border border-slate-200 rounded"
                      />
                    )}
                  </div>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Issuing Club</span>
                  <span className="font-medium text-slate-900">{certificate.clubName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Event / Achievement</span>
                  <span className="font-medium text-slate-900">{certificate.eventName}</span>
                </div>
                {certificate.description && (
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 block">Description</span>
                    <span className="text-slate-700 leading-relaxed">{certificate.description}</span>
                  </div>
                )}
                <div>
                  <span className="text-slate-500 block">Signatory</span>
                  <span className="font-medium text-slate-900">
                    {certificate.signatoryName} · {certificate.signatoryDesignation}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Verification Status</span>
                  <span
                    className={`font-semibold ${
                      certificate.status === 'valid' ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {certificate.status === 'valid' ? 'Valid & Authentic' : 'Revoked'}
                  </span>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-end gap-2.5">
              <Link
                to={verifyPath}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Verification Page
              </Link>
              {hasSafeAttachment && (
                <a
                  href={certificate.fileUrl}
                  download={certificate.fileName || `${certificate.certificateNumber}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Attachment
                </a>
              )}
              {certificate.status === 'valid' && (
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Official PNG
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function CertificateEmptyState() {
  return (
    <div className="border border-slate-200 rounded-xl p-10 text-center bg-white">
      <Award className="w-8 h-8 text-slate-400 mx-auto mb-3" />
      <p className="text-sm font-medium text-slate-800">No certificates have been published yet.</p>
      <p className="text-xs text-slate-500 mt-1">
        Verified certificates issued by club coordinators appear here.
      </p>
    </div>
  );
}
