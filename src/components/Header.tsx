import React, { useEffect, useState } from 'react';
import { Bell, BellRing, Menu, Search, ShieldCheck, User } from 'lucide-react';
import { NavSection } from '../types/sportsbook';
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
  const safeBalance = Number.isFinite(Number(balance)) ? Number(balance) : 0;
  const formattedExact = safeBalance.toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const formattedWhole =
    safeBalance === 0 ? '0.00' : Math.floor(safeBalance).toLocaleString('en-KE');

  return (
    <header className="sticky top-0 z-40 w-full max-w-full overflow-x-clip border-b border-slate-200 dark:border-[#30445F] bg-white/95 dark:bg-[#071426]/95 backdrop-blur-md">
      <div className="max-w-[1440px] w-full mx-auto px-2.5 sm:px-4 lg:px-6 h-14 flex items-center justify-between gap-1.5 sm:gap-4 min-w-0">
        {/* Zone 1: Mobile Menu + Brand Logo */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink">
          {onToggleMobileMenu && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              aria-label="Open navigation menu"
              className="md:hidden min-w-[40px] min-h-[40px] -ml-1 flex items-center justify-center rounded-lg text-slate-700 dark:text-[#AAB6C8] hover:bg-slate-100 dark:hover:bg-[#172A42] hover:text-white cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectSection('sports')}
            className="flex items-center gap-1.5 sm:gap-2 text-base sm:text-xl font-extrabold tracking-tight font-display text-slate-900 dark:text-white whitespace-nowrap min-w-0 max-w-full overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3F500] rounded"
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
                className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/35 shrink-0"
              >
                Logo error
              </span>
            ) : null}
            <span className="truncate">
              {siteName === 'SwariBet' ? (
                <>
                  Swari<span className="text-[#A3F500]">Bet</span>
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
                className={`relative py-4 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3F500] rounded ${
                  isActive
                    ? 'text-slate-950 dark:text-white font-semibold'
                    : 'text-slate-600 dark:text-[#AAB6C8] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'live' && liveCount > 0 && (
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#EF4444] text-white leading-none tabular-nums">
                    {liveCount}
                  </span>
                )}
                {item.id === 'jackpots' && (
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FFB020]/15 text-[#FFB020] border border-[#FFB020]/30 leading-none">
                    {formatCompactPrize(megaJackpotPrize)}
                  </span>
                )}
                {item.id === 'messages' && Boolean(unreadNotifCount && unreadNotifCount > 0) && (
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#EF4444] text-white leading-none tabular-nums">
                    {unreadNotifCount! > 9 ? '9+' : unreadNotifCount}
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[#A3F500] shadow-[0_0_8px_rgba(163,245,0,0.65)]"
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
                  ? 'text-[#A3F500] font-semibold'
                  : 'text-[#FFB020] hover:text-[#A3F500]'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin</span>
              {activeSection === 'admin' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-[#A3F500]"
                />
              )}
            </button>
          )}
        </nav>

        {/* Zone 3: Logged-in Balance + Notifications + Account Icon */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isLoggedIn && (
            <button
              type="button"
              onClick={onOpenWallet}
              title={
                lastWalletEvent
                  ? `${lastWalletEvent.label} (${lastWalletEvent.delta < 0 ? '-' : '+'}KES ${Math.abs(lastWalletEvent.delta).toLocaleString('en-KE')})`
                  : 'Open Wallet & M-Pesa'
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#30445F] bg-slate-100 dark:bg-[#14243A] hover:border-[#A3F500] px-3 min-h-[36px] py-1.5 transition-colors cursor-pointer"
            >
              <span className="text-[11px] sm:text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                <span className="text-slate-500 dark:text-[#A3F500] font-bold mr-1">KES</span>
                <span className="sm:hidden">{formattedWhole}</span>
                <span className="hidden sm:inline">{formattedExact}</span>
              </span>
              {lastWalletEvent && (
                <span
                  key={lastWalletEvent.id}
                  className={`font-mono text-[10px] font-extrabold tabular-nums px-1.5 py-0.5 rounded-full leading-none ${
                    lastWalletEvent.delta < 0
                      ? 'bg-[#EF4444]/15 text-[#EF4444]'
                      : 'bg-[#22C55E]/15 text-[#22C55E]'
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
              className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full border border-[#FFB020]/40 bg-[#FFB020]/10 text-[#FFB020] cursor-pointer"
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
                  ? 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E] hover:bg-[#22C55E]/25'
                  : 'border-slate-200 dark:border-[#30445F] bg-slate-100 dark:bg-[#14243A] text-slate-600 dark:text-[#AAB6C8] hover:border-[#A3F500]'
              }`}
            >
              {notificationsEnabled ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
              {Boolean(unreadNotifCount && unreadNotifCount > 0) && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-black leading-4 text-center">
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
                ? 'bg-[#A3F500] border-[#C6FF4D] text-[#071426] shadow-[0_0_12px_rgba(163,245,0,0.4)]'
                : 'border-[#A3F500]/40 bg-[#A3F500]/10 text-[#A3F500] hover:bg-[#A3F500]/20'
            }`}
          >
            <User className="w-4 h-4" />
          </button>

          {onToggleSearch && (
            <button
              type="button"
              onClick={onToggleSearch}
              aria-label="Search matches"
              className="md:hidden min-w-[40px] min-h-[40px] -mr-1 flex items-center justify-center rounded-lg text-slate-700 dark:text-[#AAB6C8] hover:bg-slate-100 dark:hover:bg-[#172A42] cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
