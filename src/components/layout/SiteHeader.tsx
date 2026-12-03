import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, Bell } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isAnyClubManager } from '../../lib/permissions';
import { CollegeCrest } from '../common/ClubLogos';
import { NotificationDrawer } from '../common/NotificationDrawer';

export function SiteHeader({
  collegeLogoUrl,
  dark = false,
  accent,
}: {
  collegeLogoUrl?: string;
  dark?: boolean;
  accent?: 'cyber' | 'aids';
}) {
  const { firebaseUser, profile, unreadCount } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const isManager = isAnyClubManager(
    profile,
    firebaseUser?.email,
    firebaseUser?.emailVerified
  );

  const navItems = [
    {
      label: 'Home',
      to: '/',
      lightClass: 'text-blue-700 hover:text-blue-800',
      lightActiveClass: 'text-blue-800',
      darkClass: 'text-sky-300 hover:text-sky-200',
      darkActiveClass: 'text-sky-200',
      dotClass: 'bg-blue-500',
      mobileLightBg: 'bg-blue-50 text-blue-800 border-blue-200',
      mobileDarkBg: 'bg-blue-950/60 text-sky-200 border-sky-800/70',
      glowColor: dark ? 'rgba(56, 189, 248, 0.6)' : 'rgba(37, 99, 235, 0.45)',
      glowBg: dark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(37, 99, 235, 0.08)',
    },
    {
      label: 'Cyber Aegis',
      to: '/clubs/cyber-aegis',
      lightClass: 'text-teal-700 hover:text-teal-800',
      lightActiveClass: 'text-teal-800',
      darkClass: 'text-teal-300 hover:text-teal-200',
      darkActiveClass: 'text-teal-200',
      dotClass: 'bg-teal-500',
      mobileLightBg: 'bg-teal-50 text-teal-800 border-teal-200',
      mobileDarkBg: 'bg-teal-950/60 text-teal-200 border-teal-800/70',
      glowColor: dark ? 'rgba(45, 212, 191, 0.65)' : 'rgba(13, 148, 136, 0.48)',
      glowBg: dark ? 'rgba(45, 212, 191, 0.14)' : 'rgba(13, 148, 136, 0.09)',
    },
    {
      label: 'AI & DS',
      to: '/clubs/ai-ds',
      lightClass: 'text-violet-700 hover:text-violet-800',
      lightActiveClass: 'text-violet-800',
      darkClass: 'text-violet-300 hover:text-violet-200',
      darkActiveClass: 'text-violet-200',
      dotClass: 'bg-violet-500',
      mobileLightBg: 'bg-violet-50 text-violet-800 border-violet-200',
      mobileDarkBg: 'bg-violet-950/60 text-violet-200 border-violet-800/70',
      glowColor: dark ? 'rgba(167, 139, 250, 0.65)' : 'rgba(124, 58, 237, 0.48)',
      glowBg: dark ? 'rgba(167, 139, 250, 0.15)' : 'rgba(124, 58, 237, 0.08)',
    },
    {
      label: 'Verify',
      to: '/verify',
      lightClass: 'text-emerald-700 hover:text-emerald-800',
      lightActiveClass: 'text-emerald-800',
      darkClass: 'text-emerald-300 hover:text-emerald-200',
      darkActiveClass: 'text-emerald-200',
      dotClass: 'bg-emerald-500',
      mobileLightBg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      mobileDarkBg: 'bg-emerald-950/60 text-emerald-200 border-emerald-800/70',
      glowColor: dark ? 'rgba(52, 211, 153, 0.62)' : 'rgba(5, 150, 105, 0.45)',
      glowBg: dark ? 'rgba(52, 211, 153, 0.14)' : 'rgba(5, 150, 105, 0.08)',
    },
    ...(isManager
      ? [
          {
            label: 'Admin',
            to: '/admin',
            lightClass: 'text-amber-700 hover:text-amber-800',
            lightActiveClass: 'text-amber-800',
            darkClass: 'text-amber-300 hover:text-amber-200',
            darkActiveClass: 'text-amber-200',
            dotClass: 'bg-amber-500',
            mobileLightBg: 'bg-amber-50 text-amber-800 border-amber-200',
            mobileDarkBg: 'bg-amber-950/60 text-amber-200 border-amber-800/70',
            glowColor: dark ? 'rgba(251, 191, 36, 0.6)' : 'rgba(217, 119, 6, 0.45)',
            glowBg: dark ? 'rgba(251, 191, 36, 0.14)' : 'rgba(217, 119, 6, 0.09)',
          },
        ]
      : []),
  ];

  return (
    <>
      <header
        className={`sticky top-0 z-40 border-b ${
          dark
            ? accent === 'cyber'
              ? 'bg-[#041022]/95 border-teal-900/70 text-white backdrop-blur-md'
              : 'bg-[#0B071C]/95 border-violet-950 text-white backdrop-blur-md'
            : 'bg-white/95 border-slate-200/90 text-slate-900 backdrop-blur-md shadow-xs'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <CollegeCrest logoUrl={collegeLogoUrl} className="w-9 h-9" />
            <span className="font-display font-bold text-lg tracking-tight">
              GITAMW
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-3 text-[15px] font-semibold">
            {navItems.map((item) => {
              const active =
                item.to === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  data-active={active}
                  style={
                    {
                      '--tab-glow': item.glowColor,
                      '--tab-glow-bg': item.glowBg,
                    } as React.CSSProperties
                  }
                  className={`nav-link-underline nav-tab-glow inline-flex items-center gap-2 px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 ${
                    dark
                      ? active
                        ? item.darkActiveClass
                        : item.darkClass
                      : active
                      ? item.lightActiveClass
                      : item.lightClass
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-xs shrink-0 ${item.dotClass} ${
                      active ? 'opacity-100 scale-125' : 'opacity-75'
                    }`}
                  />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {firebaseUser && (
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                className={`relative p-2 rounded-lg transition-colors ${
                  dark
                    ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
                aria-label="Open notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            <Link
              to={firebaseUser ? '/dashboard' : '/login'}
              className={`hidden sm:inline-flex items-center px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                dark
                  ? 'bg-white text-slate-900 hover:bg-slate-100'
                  : 'bg-blue-700 text-white hover:bg-blue-800'
              }`}
            >
              {firebaseUser ? 'Dashboard' : 'Login'}
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className={`md:hidden p-2 rounded-lg ${
                dark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-100'
              }`}
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div
            className={`md:hidden border-t px-4 py-4 space-y-2 ${
              dark
                ? accent === 'cyber'
                  ? 'bg-[#041022] border-teal-900/70'
                  : 'bg-[#0B071C] border-violet-950'
                : 'bg-white border-slate-200'
            }`}
          >
            {navItems.map((item) => {
              const active =
                item.to === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  style={
                    {
                      '--tab-glow': item.glowColor,
                      '--tab-glow-bg': item.glowBg,
                    } as React.CSSProperties
                  }
                  className={`nav-tab-glow flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[15px] font-semibold border ${
                    active
                      ? dark
                        ? item.mobileDarkBg
                        : item.mobileLightBg
                      : dark
                      ? `border-transparent ${item.darkClass} hover:bg-slate-800/70`
                      : `border-transparent ${item.lightClass} hover:bg-slate-50`
                  }`}
                >
                  <span className={`w-2 h-2 rounded-xs shrink-0 ${item.dotClass}`} />
                  {item.label}
                </Link>
              );
            })}
            <Link
              to={firebaseUser ? '/dashboard' : '/login'}
              onClick={() => setMobileOpen(false)}
              className={`block px-3 py-2.5 rounded-lg text-[15px] font-semibold text-center ${
                dark ? 'bg-white text-slate-900' : 'bg-blue-700 text-white'
              }`}
            >
              {firebaseUser ? 'Dashboard' : 'Login'}
            </Link>
          </div>
        )}
      </header>

      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
    </>
  );
}
