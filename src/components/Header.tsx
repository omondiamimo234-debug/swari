import React, { useEffect, useState } from 'react';
import { Bell, BellRing, Menu, Search, ShieldCheck, User } from 'lucide-react';
import { NavSection } from '../types/sportsbook';
import { PWAInstallButton } from './PWAInstallButton';
import { withAssetVersion } from '../utils/assetVersion';

interface HeaderProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  balance: number;
  lastWalletEvent?: { id: string; delta: number; label: string } | null;
  isLoggedIn: boolean;
  isAdmin?: boolean;
  liveCount?: number;
  megaJackpotPrize?: number;
  siteName?: string;
  logoUrl?: string;
  appLogoUrl?: string;
  brandVersion?: string;
  openingAnimationUrl?: string;
  notificationsEnabled?: boolean;
  unreadNotifCount?: number;
  onToggleNotifications?: () => void;
  onOpenMessages?: () => void;
  onOpenWallet: () => void;
  onOpenAccount: () => void;
  onToggleMobileMenu?: () => void;
  onToggleSearch?: () => void;
}

function formatCompactPrize(amount: number): string {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return '50M';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(n % 1_000_000_000 === 0 ? 0 : 1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(Math.round(n));
}

const NAV_ITEMS: { id: NavSection; label: string }[] = [
  { id: 'sports', label: 'Sports' },
  { id: 'live', label: 'Live' },
  { id: 'jackpots', label: 'Jackpot' },
  { id: 'casino', label: 'Casino' },
  { id: 'virtual', label: 'Virtuals' },
  { id: 'mybets', label: 'My Bets' },
  { id: 'messages', label: 'Messages' },
];

export const Header: React.FC<HeaderProps> = ({
  activeSection,
  onSelectSection,
  balance,
  lastWalletEvent = null,
  isLoggedIn,
  isAdmin = false,
  liveCount = 0,
  megaJackpotPrize = 50_000_000,
  siteName = 'SwariBet',
  logoUrl = '',
  appLogoUrl = '',
  brandVersion = '',
  openingAnimationUrl = '',
  notificationsEnabled = false,
  unreadNotifCount = 0,
  onToggleNotifications,
  onOpenMessages,
  onOpenWallet,
  onOpenAccount,
  onToggleMobileMenu,
  onToggleSearch,
}) => {
  const rawDisplayLogo = logoUrl || appLogoUrl;
  const displayLogo = withAssetVersion(rawDisplayLogo, brandVersion);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [displayLogo]);
  const formattedWhole = Math.floor(balance).toLocaleString('en-KE');
  const formattedExact = balance.toLocaleString('en-KE', {
    minimumFractionDigits: balance > 0 ? 2 : 0,
    maximumFractionDigits: 2,
  });

  return (
    <header className="sticky top-0 z-40 w-full max-w-full overflow-x-clip border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0B111B]/95 backdrop-blur-md">
      <div className="max-w-[1440px] w-full mx-auto px-2.5 sm:px-4 lg:px-6 h-14 flex items-center justify-between gap-1.5 sm:gap-4 min-w-0">
        {/* Zone 1: Mobile Menu + Brand Logo */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink">
          {onToggleMobileMenu && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              aria-label="Open navigation menu"
              className="md:hidden min-w-[40px] min-h-[40px] -ml-1 flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectSection('sports')}
            className="flex items-center gap-1.5 sm:gap-2 text-base sm:text-xl font-extrabold tracking-tight font-display text-slate-900 dark:text-white whitespace-nowrap min-w-0 max-w-full overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
          >
            {displayLogo && !logoLoadFailed ? (
              <img
                src={displayLogo}
                alt={siteName}
                decoding="sync"
                fetchPriority="high"
                onError={() => setLogoLoadFailed(true)}
                className="w-7 h-7 sm:w-9 sm:h-9 object-contain bg-transparent border-0 shrink-0 select-none"
              />
            ) : logoLoadFailed ? (
              <span
                title={`Active logo failed to load: ${rawDisplayLogo}`}
                className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-500/15 text-rose-500 border border-rose-500/30 shrink-0"
              >
                Logo error
              </span>
            ) : null}
            <span className="truncate">
              {siteName === 'SwariBet' ? (
                <>
                  Swari<span className="text-amber-500 dark:text-amber-400">Bet</span>
                </>
              ) : (
                siteName
              )}
            </span>
          </button>
        </div>

        {/* Zone 2: Primary Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative py-4 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded ${
                  isActive
                    ? 'text-slate-950 dark:text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'live' && liveCount > 0 && (
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-500 text-white leading-none tabular-nums">
                    {liveCount}
                  </span>
                )}
                {item.id === 'jackpots' && (
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 leading-none">
                    {formatCompactPrize(megaJackpotPrize)}
                  </span>
                )}
                {item.id === 'messages' && Boolean(unreadNotifCount && unreadNotifCount > 0) && (
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-500 text-white leading-none tabular-nums">
                    {unreadNotifCount! > 9 ? '9+' : unreadNotifCount}
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-amber-500 dark:bg-amber-400"
                  />
                )}
              </button>
            );
          })}
          {isAdmin && (
            <button
              type="button"
              onClick={() => onSelectSection('admin')}
              className={`relative py-4 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeSection === 'admin'
                  ? 'text-amber-500 font-semibold'
                  : 'text-amber-600 dark:text-amber-400 hover:opacity-80'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin</span>
            </button>
          )}
        </nav>

        {/* Zone 3: Install App + Logged-in Balance + Account Icon */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton
            variant="header"
            siteName={siteName}
            logoUrl={logoUrl}
            appLogoUrl={appLogoUrl}
            brandVersion={brandVersion}
            openingAnimationUrl={openingAnimationUrl}
          />

          {isLoggedIn && (
            <button
              type="button"
              onClick={onOpenWallet}
              title={
                lastWalletEvent
                  ? `${lastWalletEvent.label} (${lastWalletEvent.delta < 0 ? '-' : '+'}KES ${Math.abs(lastWalletEvent.delta).toLocaleString('en-KE')})`
                  : 'Open Wallet & M-Pesa'
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700/80 bg-slate-100 dark:bg-[#151E2E] hover:border-amber-500/50 px-3 min-h-[34px] py-1.5 transition-colors cursor-pointer"
            >
              <span className="text-[11px] sm:text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                <span className="text-slate-500 dark:text-slate-400 font-semibold mr-1">KES</span>
                <span className="sm:hidden">{formattedWhole}</span>
                <span className="hidden sm:inline">{formattedExact}</span>
              </span>
              {lastWalletEvent && (
                <span
                  key={lastWalletEvent.id}
                  className={`font-mono text-[10px] font-extrabold tabular-nums px-1.5 py-0.5 rounded-full leading-none ${
                    lastWalletEvent.delta < 0
                      ? 'bg-rose-500/15 text-rose-500'
                      : 'bg-emerald-500/15 text-emerald-500'
                  }`}
                >
                  {lastWalletEvent.delta < 0 ? '-' : '+'}
                  {Math.round(Math.abs(lastWalletEvent.delta)).toLocaleString('en-KE')}
                </span>
              )}
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => onSelectSection('admin')}
              aria-label="Admin Studio"
              title="Admin Studio"
              className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/10 text-amber-500 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
            </button>
          )}

          {(onOpenMessages || onToggleNotifications) && (
            <button
              type="button"
              onClick={onOpenMessages || onToggleNotifications}
              aria-label="Messages and notifications"
              title="Messages & Notifications"
              className={`relative min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full border transition-colors cursor-pointer ${
                notificationsEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#151E2E] text-slate-600 dark:text-slate-300 hover:border-amber-500/50'
              }`}
            >
              {notificationsEnabled ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
              {Boolean(unreadNotifCount && unreadNotifCount > 0) && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-black leading-4 text-center">
                  {unreadNotifCount! > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAccount}
            aria-label={isLoggedIn ? 'Open profile' : 'Open account'}
            title={isLoggedIn ? 'Profile & Wallet' : 'Account / Sign in'}
            className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full border transition-colors cursor-pointer ${
              activeSection === 'profile' || activeSection === 'login' || activeSection === 'register'
                ? 'bg-amber-500 border-amber-400 text-slate-950'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-500 hover:bg-amber-500/25'
            }`}
          >
            <User className="w-4 h-4" />
          </button>

          {onToggleSearch && (
            <button
              type="button"
              onClick={onToggleSearch}
              aria-label="Search matches"
              className="md:hidden min-w-[40px] min-h-[40px] -mr-1 flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
