import React from 'react';
import { Flame, Globe, MessageSquare, Receipt, Trophy, Tv, User, Zap } from 'lucide-react';
import { SPORTS_CATEGORIES } from '../data/sportsbookData';
import { NavSection, SportId } from '../types/sportsbook';
import { PWAInstallButton } from './PWAInstallButton';

interface LeftSidebarProps {
  selectedSport: SportId;
  selectedLeague: string | null;
  onSelectSport: (sport: SportId) => void;
  onSelectLeague: (league: string | null, sport?: SportId) => void;
  onNavigate: (section: NavSection) => void;
  liveCount: number;
  openBetsCount: number;
  unreadNotifCount?: number;
  sportCounts?: Record<string, number>;
  siteName?: string;
  logoUrl?: string;
  appLogoUrl?: string;
  brandVersion?: string;
  openingAnimationUrl?: string;
  popularLeagues?: {
    name: string;
    country: string;
    sport: Exclude<SportId, 'all'>;
    count?: number;
    logo?: string;
  }[];
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  selectedSport,
  selectedLeague,
  onSelectSport,
  onSelectLeague,
  onNavigate,
  liveCount,
  openBetsCount,
  unreadNotifCount = 0,
  sportCounts,
  siteName = 'SwariBet',
  logoUrl = '',
  appLogoUrl = '',
  brandVersion = '',
  openingAnimationUrl = '',
  popularLeagues = [],
}) => {
  return (
    <aside className="hidden lg:flex flex-col w-52 xl:w-60 shrink-0 gap-5">
      {/* Quick Shortcuts */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-3">
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 pb-2">
          Quick Access
        </div>
        <div className="flex flex-col gap-0.5">
          <button
            type="button"
            onClick={() => onNavigate('live')}
            className="flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 whitespace-nowrap">
              <Tv className="w-4 h-4 text-rose-500" />
              Live In-Play
            </span>
            <span className="text-xs font-mono tabular-nums text-rose-500 font-semibold">
              {liveCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('virtual')}
            className="flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 whitespace-nowrap">
              <Zap className="w-4 h-4 text-emerald-500" />
              Virtual Sports
            </span>
            <span className="text-xs font-mono text-slate-400">24/7</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('aviator')}
            className="flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 whitespace-nowrap">
              <Flame className="w-4 h-4 text-amber-500" />
              Aviator Crash
            </span>
            <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
              Play
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('jackpots')}
            className="flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 whitespace-nowrap">
              <Trophy className="w-4 h-4 text-amber-500" />
              Mega Jackpot
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              50M
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('mybets')}
            className="flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 whitespace-nowrap">
              <Receipt className="w-4 h-4 text-sky-500" />
              My Bets
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {openBetsCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('messages')}
            className="flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 whitespace-nowrap">
              <MessageSquare className="w-4 h-4 text-amber-500" />
              Messages
            </span>
            {unreadNotifCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] font-bold font-mono tabular-nums leading-none">
                {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 whitespace-nowrap">
              <User className="w-4 h-4 text-slate-400" />
              Profile &amp; M-Pesa
            </span>
          </button>
          <PWAInstallButton
            variant="sidebar"
            siteName={siteName}
            logoUrl={logoUrl}
            appLogoUrl={appLogoUrl}
            brandVersion={brandVersion}
            openingAnimationUrl={openingAnimationUrl}
          />
        </div>
      </div>

      {/* Popular Leagues */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-3">
        <div className="flex items-center justify-between px-2 pb-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Popular Leagues
          </span>
          {selectedLeague && (
            <button
              type="button"
              onClick={() => onSelectLeague(null)}
              className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex flex-col gap-0.5">
          {popularLeagues.length === 0 ? (
            <div className="px-2.5 py-2 text-xs text-slate-400 dark:text-slate-500">
              Loading live leagues...
            </div>
          ) : (
            popularLeagues.map((league) => {
              const active = selectedLeague === league.name;
              return (
                <button
                  key={league.name}
                  type="button"
                  onClick={() => onSelectLeague(active ? null : league.name, league.sport)}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-sm transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {league.logo && (
                      <img
                        src={league.logo}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                        className="w-4 h-4 rounded-sm object-contain shrink-0"
                      />
                    )}
                    <span className="truncate">{league.name}</span>
                  </span>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                    {league.country}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Sports A-Z */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-3">
        <div className="flex items-center gap-1.5 px-2 pb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <Globe className="w-3.5 h-3.5" />
          <span>All Sports</span>
        </div>
        <div className="flex flex-col gap-0.5">
          {SPORTS_CATEGORIES.map((cat) => {
            const active = selectedSport === cat.id && !selectedLeague;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  onSelectLeague(null);
                  onSelectSport(cat.id);
                }}
                className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <span className="whitespace-nowrap">{cat.label}</span>
                <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                  {sportCounts?.[cat.id] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
