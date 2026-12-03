import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Shield,
  BrainCircuit,
  QrCode,
  Award,
  Mail,
  MapPin,
} from 'lucide-react';
import { SiteHeader } from '../components/layout/SiteHeader';
import { ClubEmblem, CollegeCrest } from '../components/common/ClubLogos';
import { SafeImage } from '../components/common/SafeImage';
import {
  AIDS_BANNER_PATH,
  COLLEGE_NAME,
  CYBER_BANNER_PATH,
  DEFAULT_CLUBS,
  DEPARTMENT_NAME,
  HERO_IMAGE_PATH,
} from '../lib/clubDefaults';
import {
  fetchAchievements,
  fetchClubs,
  fetchEvents,
  fetchPublicClubMembers,
} from '../services/portalService';
import { ClubId, ClubInfo } from '../types/portal';

interface ClubLiveCounts {
  members: number;
  events: number;
  achievements: number;
}

export function LandingPage() {
  const [clubs, setClubs] = useState<Record<ClubId, ClubInfo>>(DEFAULT_CLUBS);
  const [counts, setCounts] = useState<Record<ClubId, ClubLiveCounts>>({
    'cyber-aegis': { members: 0, events: 0, achievements: 0 },
    'ai-ds': { members: 0, events: 0, achievements: 0 },
  });
  const [loadingCounts, setLoadingCounts] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [
          clubsData,
          caMembers,
          caEvents,
          caAch,
          aiMembers,
          aiEvents,
          aiAch,
        ] = await Promise.all([
          fetchClubs(),
          fetchPublicClubMembers('cyber-aegis'),
          fetchEvents('cyber-aegis'),
          fetchAchievements('cyber-aegis', false),
          fetchPublicClubMembers('ai-ds'),
          fetchEvents('ai-ds'),
          fetchAchievements('ai-ds', false),
        ]);
        if (!active) return;
        setClubs(clubsData);
        setCounts({
          'cyber-aegis': {
            members: caMembers.length,
            events: caEvents.length,
            achievements: caAch.length,
          },
          'ai-ds': {
            members: aiMembers.length,
            events: aiEvents.length,
            achievements: aiAch.length,
          },
        });
      } catch {
        // Retain default editable club info on transient error
      } finally {
        if (active) setLoadingCounts(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const collegeLogoUrl =
    clubs['cyber-aegis'].collegeLogoUrl || clubs['ai-ds'].collegeLogoUrl;

  return (
    <div className="min-h-screen flex flex-col portal-light-surface text-slate-900">
      <SiteHeader collegeLogoUrl={collegeLogoUrl} />

      <main className="flex-1">
        {/* Institutional Masthead & Hero */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
            <div className="flex items-center gap-3.5 pb-8 mb-8 border-b border-slate-100">
              <CollegeCrest logoUrl={collegeLogoUrl} className="w-12 h-12 shrink-0" />
              <div>
                <p className="text-base font-bold text-slate-900 tracking-tight">{COLLEGE_NAME}</p>
                <p className="text-xs font-medium text-slate-500">{DEPARTMENT_NAME}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="lg:col-span-6 flex flex-col justify-center space-y-6"
              >
                <div className="space-y-4">
                  <p className="text-sm font-semibold text-blue-800 tracking-wide">
                    GITAMW Unified Technical Clubs Portal
                  </p>
                  <h1
                    className="font-display font-extrabold tracking-tight text-slate-900 leading-[1.08]"
                    style={{
                      fontSize: 'clamp(2.25rem, 4vw, 3.75rem)',
                      textWrap: 'balance',
                    }}
                  >
                    Technical Clubs
                  </h1>
                  <p className="text-xl font-medium text-slate-700">
                    Explore, Learn, Innovate and Build Together.
                  </p>
                  <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                    A centralized academic engineering platform connecting student chapters in
                    cybersecurity, artificial intelligence, and data science—built for real-world
                    projects, verified credentials, and measurable technical growth.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <a
                    href="#clubs"
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-600 transition-colors shadow-xs whitespace-nowrap shrink-0"
                  >
                    <span>Explore Technical Clubs</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <Link
                    to="/verify"
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>Verify ID or Certificate</span>
                  </Link>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.4 }}
                className="lg:col-span-6"
              >
                <div className="h-full min-h-[280px] lg:min-h-[380px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-sm">
                  <SafeImage
                    src={HERO_IMAGE_PATH}
                    alt="Gouthami Institute of Technology and Management for Women Campus"
                    className="w-full h-full object-cover object-center"
                    fallbackTitle="GITAMW Campus"
                  />
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Two Independent Technical Club Cards */}
        <section id="clubs" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Department Technical Chapters
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Select a technical club below to open its independent portal, events calendar,
              projects exhibition, performance leaderboard, and membership workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* CARD 1: CYBER AEGIS CLUB */}
            <motion.div
              whileHover={{ y: -4, scale: 1.008 }}
              transition={{ duration: 0.18 }}
              className="relative rounded-2xl cyber-dark-bg border border-sky-800/70 hover:border-teal-400/60 text-white overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-xl transition-all"
            >
              <img
                src={CYBER_BANNER_PATH}
                alt=""
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-15 mix-blend-luminosity"
              />
              <div className="relative z-10">
                <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-500" />
                <div className="p-7 sm:p-8 space-y-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <ClubEmblem
                        clubId="cyber-aegis"
                        logoUrl={clubs['cyber-aegis'].logoUrl}
                        className="w-16 h-16 shrink-0"
                      />
                      <div>
                        <p className="text-xs font-semibold text-teal-300 tracking-wide">
                          {clubs['cyber-aegis'].subtitle}
                        </p>
                        <h3 className="text-2xl font-bold tracking-tight text-white mt-0.5">
                          CYBER AEGIS
                        </h3>
                      </div>
                    </div>
                    <Shield className="w-5 h-5 text-teal-300 shrink-0" />
                  </div>

                  <p className="text-sm font-medium text-sky-100">
                    {clubs['cyber-aegis'].tagline}
                  </p>

                  <p className="text-sm text-slate-300 leading-relaxed">
                    {clubs['cyber-aegis'].description}
                  </p>

                  <div className="grid grid-cols-3 gap-4 pt-5 border-t border-sky-800/60">
                    <div>
                      <p className="text-xs text-sky-200/80">Members</p>
                      <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                        {loadingCounts ? '—' : counts['cyber-aegis'].members}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-sky-200/80">Events</p>
                      <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                        {loadingCounts ? '—' : counts['cyber-aegis'].events}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-sky-200/80">Achievements</p>
                      <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                        {loadingCounts ? '—' : counts['cyber-aegis'].achievements}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative z-10 px-7 sm:px-8 pb-7 sm:pb-8 pt-2">
                <Link
                  to="/clubs/cyber-aegis"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-slate-950 bg-gradient-to-r from-teal-400 to-sky-400 rounded-lg hover:from-teal-300 hover:to-sky-300 transition-all shadow-sm whitespace-nowrap"
                >
                  <span>Explore Club</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </motion.div>

            {/* CARD 2: AI & DS CLUB */}
            <motion.div
              whileHover={{ y: -4, scale: 1.008 }}
              transition={{ duration: 0.18 }}
              className="relative rounded-2xl aids-dark-bg border border-violet-900/70 hover:border-violet-400/60 text-white overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-xl transition-all"
            >
              <img
                src={AIDS_BANNER_PATH}
                alt=""
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-15 mix-blend-luminosity"
              />
              <div className="relative z-10">
                <div className="h-1.5 w-full bg-gradient-to-r from-indigo-500 via-violet-500 to-purple-400" />
                <div className="p-7 sm:p-8 space-y-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <ClubEmblem
                        clubId="ai-ds"
                        logoUrl={clubs['ai-ds'].logoUrl}
                        className="w-16 h-16 shrink-0"
                      />
                      <div>
                        <p className="text-xs font-semibold text-violet-300 tracking-wide">
                          {clubs['ai-ds'].subtitle}
                        </p>
                        <h3 className="text-2xl font-bold tracking-tight text-white mt-0.5">
                          AI &amp; DS CLUB
                        </h3>
                      </div>
                    </div>
                    <BrainCircuit className="w-5 h-5 text-violet-300 shrink-0" />
                  </div>

                  <p className="text-sm font-medium text-violet-100">
                    {clubs['ai-ds'].tagline}
                  </p>

                  <p className="text-sm text-slate-300 leading-relaxed">
                    {clubs['ai-ds'].description}
                  </p>

                  <div className="grid grid-cols-3 gap-4 pt-5 border-t border-violet-900/60">
                    <div>
                      <p className="text-xs text-violet-200/80">Members</p>
                      <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                        {loadingCounts ? '—' : counts['ai-ds'].members}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-violet-200/80">Events</p>
                      <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                        {loadingCounts ? '—' : counts['ai-ds'].events}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-violet-200/80">Achievements</p>
                      <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                        {loadingCounts ? '—' : counts['ai-ds'].achievements}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative z-10 px-7 sm:px-8 pb-7 sm:pb-8 pt-2">
                <Link
                  to="/clubs/ai-ds"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 rounded-lg hover:from-indigo-500 hover:to-violet-500 transition-all shadow-sm whitespace-nowrap"
                >
                  <span>Explore Club</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Institutional Governance & Capabilities */}
        <section id="about" className="bg-white border-y border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-blue-800">01. Independent Portals</p>
                <h3 className="text-lg font-semibold text-slate-900">
                  Dedicated Club Governance
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Each chapter maintains its own events calendar, announcements, reports archive,
                  project gallery, and faculty-supervised membership approvals.
                </p>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-blue-800">02. Verified Credentials</p>
                <h3 className="text-lg font-semibold text-slate-900">
                  Digital Club IDs &amp; Certificates
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Approved members receive downloadable QR-verified Digital Club IDs and
                  tamper-evident event certificates validated against live institutional records.
                </p>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-blue-800">03. Transparent Recognition</p>
                <h3 className="text-lg font-semibold text-slate-900">
                  Audited Performance &amp; Analytics
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Every point awarded on the leaderboard, Monthly Performer selection, and
                  administrative decision is backed by verifiable records and audit trails.
                </p>
              </div>
            </div>

            <div className="mt-12 pt-8 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Award className="w-5 h-5 text-slate-700 shrink-0" />
                <p className="text-sm text-slate-700">
                  Need to verify a student Digital Club ID or certificate code?
                </p>
              </div>
              <Link
                to="/verify"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Open Verification Portal
              </Link>
            </div>
          </div>
        </section>

        {/* Contact & Institutional Details */}
        <section id="contact" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <h2 className="text-xl font-bold text-slate-900">Institutional Contact</h2>
              <div className="space-y-2 text-sm text-slate-600">
                <p className="flex items-center gap-2.5 font-medium text-slate-800">
                  <CollegeCrest logoUrl={collegeLogoUrl} className="w-7 h-7 shrink-0" />
                  <span>{COLLEGE_NAME}</span>
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>{DEPARTMENT_NAME}</span>
                </p>
                {(clubs['cyber-aegis'].contactEmail || clubs['ai-ds'].contactEmail) && (
                  <p className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>
                      {[clubs['cyber-aegis'].contactEmail, clubs['ai-ds'].contactEmail]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                to="/clubs/cyber-aegis/join"
                className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1D36] rounded-lg hover:bg-[#102A4C] transition-colors whitespace-nowrap"
              >
                Join Cyber Aegis
              </Link>
              <Link
                to="/clubs/ai-ds/join"
                className="px-4 py-2.5 text-xs font-semibold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Join AI &amp; DS Club
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p className="flex items-center gap-2">
            <CollegeCrest logoUrl={collegeLogoUrl} className="w-6 h-6 shrink-0" />
            <span>
              © {new Date().getFullYear()} {COLLEGE_NAME} · {DEPARTMENT_NAME}
            </span>
          </p>
          <div className="flex items-center gap-6">
            <Link to="/clubs/cyber-aegis" className="hover:text-slate-900">
              Cyber Aegis
            </Link>
            <Link to="/clubs/ai-ds" className="hover:text-slate-900">
              AI &amp; DS Club
            </Link>
            <Link to="/verify" className="hover:text-slate-900">
              Verify Credentials
            </Link>
            <Link to="/login" className="hover:text-slate-900">
              Portal Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
