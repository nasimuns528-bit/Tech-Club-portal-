import { isSafeUrl } from '../../lib/firebase';
import { COLLEGE_LOGO_PATH, CYBER_AEGIS_LOGO_PATH } from '../../lib/clubDefaults';
import { ClubId } from '../../types/portal';

export function CollegeCrest({ logoUrl, className = 'w-9 h-9' }: { logoUrl?: string; className?: string }) {
  const resolvedSrc = logoUrl && isSafeUrl(logoUrl) ? logoUrl : COLLEGE_LOGO_PATH;
  return (
    <img
      src={resolvedSrc}
      alt="GITAMW Logo"
      referrerPolicy="no-referrer"
      className={`${className} object-contain rounded-lg bg-white p-0.5 border border-slate-200/80`}
    />
  );
}

export function ClubEmblem({
  clubId,
  logoUrl,
  className = 'w-11 h-11',
}: {
  clubId: ClubId;
  logoUrl?: string;
  className?: string;
}) {
  if (logoUrl && isSafeUrl(logoUrl)) {
    return (
      <img
        src={logoUrl}
        alt={clubId === 'cyber-aegis' ? 'Cyber Aegis Club Logo' : 'AI & DS Club Logo'}
        referrerPolicy="no-referrer"
        className={`${className} object-cover ${
          clubId === 'cyber-aegis' ? 'rounded-full ring-2 ring-sky-400/40' : 'rounded-lg'
        }`}
      />
    );
  }

  if (clubId === 'cyber-aegis') {
    return (
      <img
        src={CYBER_AEGIS_LOGO_PATH}
        alt="Cyber Aegis Club Logo"
        referrerPolicy="no-referrer"
        className={`${className} object-cover rounded-full ring-2 ring-sky-400/40 bg-[#061224]`}
      />
    );
  }

  return (
    <svg viewBox="0 0 44 44" className={className} fill="none" aria-label="AI & DS Club Emblem">
      <rect width="44" height="44" rx="10" fill="#181030" stroke="#4C1D95" strokeWidth="1.2" />
      <circle cx="15" cy="16" r="3" stroke="#A78BFA" strokeWidth="1.7" />
      <circle cx="29" cy="16" r="3" stroke="#60A5FA" strokeWidth="1.7" />
      <circle cx="22" cy="29" r="3.2" stroke="#C4B5FD" strokeWidth="1.7" />
      <path d="M17.5 17.5L20.5 26.5M26.5 17.5L23.5 26.5M18 16H26" stroke="#8B5CF6" strokeWidth="1.6" />
    </svg>
  );
}
