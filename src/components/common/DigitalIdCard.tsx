import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, ShieldCheck, Ban, AlertCircle, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ClubMembership } from '../../types/portal';
import { COLLEGE_NAME } from '../../lib/clubDefaults';
import { ClubEmblem } from './ClubLogos';
import { SafeImage } from './SafeImage';

export function DigitalIdCard({
  membership,
  clubLogoUrl,
}: {
  membership: ClubMembership;
  clubLogoUrl?: string;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const verifyPath = `/verify/member/${membership.verificationToken}`;
  const verifyUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${verifyPath}` : verifyPath;

  const clubName =
    membership.clubId === 'cyber-aegis' ? 'Cyber Aegis Club' : 'AI & DS Club';

  useEffect(() => {
    QRCode.toDataURL(verifyUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [verifyUrl]);

  const handleDownload = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 560;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isCyber = membership.clubId === 'cyber-aegis';
    ctx.fillStyle = isCyber ? '#061224' : '#0D091A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Top accent bar
    ctx.fillStyle = isCyber ? '#14B8A6' : '#7C3AED';
    ctx.fillRect(0, 0, canvas.width, 10);

    // Header text
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(COLLEGE_NAME.toUpperCase(), 48, 56);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 34px sans-serif';
    ctx.fillText(clubName, 48, 104);

    ctx.fillStyle = isCyber ? '#5EEAD4' : '#A78BFA';
    ctx.font = '600 18px sans-serif';
    ctx.fillText('OFFICIAL DIGITAL MEMBERSHIP IDENTITY CARD', 48, 138);

    // Divider
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(48, 166);
    ctx.lineTo(912, 166);
    ctx.stroke();

    // Member Info
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 16px sans-serif';
    ctx.fillText('MEMBER NAME', 48, 214);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 30px sans-serif';
    ctx.fillText(membership.fullName, 48, 250);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 16px sans-serif';
    ctx.fillText('STUDENT ID', 48, 304);
    ctx.fillText('DESIGNATION', 320, 304);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 22px monospace';
    ctx.fillText(membership.studentId, 48, 336);
    ctx.font = '600 22px sans-serif';
    ctx.fillText(membership.designation, 320, 336);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 16px sans-serif';
    ctx.fillText('ACADEMIC YEAR & DEPT', 48, 392);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '500 20px sans-serif';
    ctx.fillText(`${membership.academicYear} · ${membership.department}`, 48, 424);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 16px sans-serif';
    ctx.fillText('MEMBERSHIP ID', 48, 478);
    ctx.fillStyle = isCyber ? '#5EEAD4' : '#C4B5FD';
    ctx.font = '600 22px monospace';
    ctx.fillText(membership.membershipCode, 48, 512);

    ctx.fillStyle = membership.status === 'active' ? '#34D399' : '#F87171';
    ctx.font = '700 18px sans-serif';
    ctx.fillText(`STATUS: ${membership.status.toUpperCase()}`, 440, 512);

    // QR Code
    if (qrDataUrl) {
      const qrImg = new Image();
      qrImg.src = qrDataUrl;
      await new Promise((res) => {
        qrImg.onload = res;
        qrImg.onerror = res;
      });
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(676, 200, 236, 236);
      ctx.drawImage(qrImg, 688, 212, 212, 212);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 14px sans-serif';
      ctx.fillText('SCAN TO VERIFY', 726, 462);
    }

    const link = document.createElement('a');
    link.download = `${membership.membershipCode}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const isCyber = membership.clubId === 'cyber-aegis';

  return (
    <div
      className={`rounded-xl border overflow-hidden ${
        isCyber
          ? 'cyber-dark-bg border-sky-800/70 text-white'
          : 'aids-dark-bg border-violet-900/60 text-white'
      }`}
    >
      <div
        className={`h-1.5 w-full ${
          isCyber ? 'bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-500' : 'bg-violet-500'
        }`}
      />
      <div className="p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <ClubEmblem clubId={membership.clubId} logoUrl={clubLogoUrl} className="w-11 h-11 shrink-0" />
            <div>
              <p className="text-xs text-slate-400">{COLLEGE_NAME}</p>
              <h3 className="text-base font-bold tracking-tight text-white">{clubName}</h3>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-medium">
            {membership.status === 'active' ? (
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                Active
              </span>
            ) : membership.status === 'revoked' ? (
              <span className="inline-flex items-center gap-1 text-red-400">
                <Ban className="w-4 h-4" />
                Revoked
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-400">
                <AlertCircle className="w-4 h-4" />
                Inactive
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 pt-3 border-t border-white/10">
          <div className="flex items-center gap-4 min-w-0">
            {membership.photoUrl && (
              <SafeImage
                src={membership.photoUrl}
                alt={membership.fullName}
                className="w-16 h-16 rounded-lg object-cover border border-white/15 shrink-0"
              />
            )}
            <div className="space-y-1.5 min-w-0">
              <p className="text-lg font-bold text-white truncate">{membership.fullName}</p>
              <p className="text-xs text-slate-300">
                {membership.designation} · {membership.academicYear}
              </p>
              <p className="text-xs text-slate-400">{membership.department}</p>
              <p className="text-xs font-mono text-slate-300 tabular-nums">
                ID: {membership.studentId} · {membership.membershipCode}
              </p>
            </div>
          </div>

          {qrDataUrl && (
            <div className="bg-white p-2 rounded-lg shrink-0">
              <img src={qrDataUrl} alt="Digital ID Verification QR" className="w-24 h-24" />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
          <Link
            to={verifyPath}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Public Verification Page
          </Link>
          <button
            type="button"
            onClick={handleDownload}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              isCyber
                ? 'bg-gradient-to-r from-teal-400 to-sky-400 text-slate-950 hover:from-teal-300 hover:to-sky-300'
                : 'bg-violet-500 text-white hover:bg-violet-400'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Download Digital ID
          </button>
        </div>
      </div>
    </div>
  );
}
