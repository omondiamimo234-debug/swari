import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  History,
  Lock,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { MOST_PLAYED_GAME_SLIDES } from '../data/featuredSlides';
import { CASINO_GAMES, CASINO_PROVIDERS } from '../data/sportsbookData';
import {
  CasinoCategory,
  CasinoGame,
  CasinoHistoryItem,
  CasinoPublicConfig,
} from '../types/sportsbook';
import {
  getCachedDemoState,
  getCachedPublicCasinoConfig,
  isGamePausedInConfig,
  subscribeDemoWallet,
  subscribePublicCasinoConfig,
} from '../utils/casinoControlClient';
import { CasinoGamePlayView } from './CasinoGamePlayView';
import { CrashGameArena } from './CrashGameArena';
import { CasinoGameArtwork } from './games/CasinoGameArtwork';
import { unlockCrashAudio } from '../utils/crashAudio';
import type { SupportTopic } from './SupportModal';

const CATEGORIES: { id: 'all' | CasinoCategory; label: string }[] = [
  { id: 'all', label: 'All games' },
  { id: 'crash', label: 'Crash games' },
  { id: 'instant', label: 'Instant arcade' },
  { id: 'slots', label: 'Video & fruit slots' },
  { id: 'table', label: 'Table & card poker' },
  { id: 'virtuals', label: 'Virtuals' },
];

const CATEGORY_LABEL: Record<CasinoCategory, string> = {
  crash: 'Crash',
  instant: 'Instant',
  slots: 'Slot',
  table: 'Table',
  virtuals: 'Virtual',
};

interface CasinoViewProps {
  onLogin: () => void;
  onSelectGame?: (game: CasinoGame) => void;
  phoneNumber?: string;
  displayName?: string;
  userEmail?: string;
  balance?: number;
  isLoggedIn?: boolean;
  heroBgUrl?: string;
  heroBgType?: 'image' | 'video';
  casinoGameImages?: Record<string, string>;
  onWalletDelta?: (delta: number, label: string) => boolean;
  onOpenWallet?: () => void;
  onSavePhone?: (phone: string) => Promise<{ ok: boolean; error?: string }>;
  onOpenSupport?: (topic: SupportTopic) => void;
}

export const CasinoView: React.FC<CasinoViewProps> = ({
  onLogin,
  onSelectGame,
  balance = 0,
  isLoggedIn = false,
  heroBgUrl,
  heroBgType,
  casinoGameImages,
  onWalletDelta,
  onOpenWallet,
  onOpenSupport,
}) => {
  const [category, setCategory] = useState<'all' | CasinoCategory>(() => {
    if (typeof window === 'undefined') return 'all';
    const cat = new URLSearchParams(window.location.search).get('category')?.toLowerCase() || '';
    if (cat.includes('spin') || cat.includes('slot')) return 'slots';
    if (cat.includes('crash')) return 'crash';
    if (cat.includes('table') || cat.includes('live')) return 'table';
    if (cat.includes('instant')) return 'instant';
    if (cat.includes('virtual')) return 'virtuals';
    return 'all';
  });
  const [provider, setProvider] = useState<string>('All Studios');
  const [query, setQuery] = useState<string>('');
  const [activeLocalGame, setActiveLocalGame] = useState<CasinoGame | null>(null);
  const casinoHeroSlides = useMemo(() => MOST_PLAYED_GAME_SLIDES, []);
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);

  const [casinoConfig, setCasinoConfig] = useState<CasinoPublicConfig>(() =>
    getCachedPublicCasinoConfig()
  );
  const [casinoHistory, setCasinoHistory] = useState<CasinoHistoryItem[]>(
    () => getCachedDemoState().history
  );
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  useEffect(() => {
    return subscribePublicCasinoConfig((cfg) => setCasinoConfig(cfg));
  }, []);

  useEffect(() => {
    return subscribeDemoWallet((_w, h) => {
      setCasinoHistory(h);
    });
  }, []);

  const spotlightTrackRef = useRef<HTMLDivElement | null>(null);
  const spotlightPausedRef = useRef(false);

  const spotlightGames = useMemo(
    () =>
      [
        'aviator',
        'lucky-777-fruit',
        'keno-80',
        'jacks-or-better',
        'safari-scratch',
        'golden-coin-flip',
        'hi-lo-streak',
        'limbo',
        'plinko',
        'mines',
        'mega-wheel',
        'dice',
        'swari-roulette',
        'blackjack-nairobi',
        'speed-baccarat',
        'sweet-bonanza',
      ]
        .map((id) => CASINO_GAMES.find((g) => g.id === id))
        .filter((g): g is CasinoGame => Boolean(g)),
    []
  );

  useEffect(() => {
    if (casinoHeroSlides.length <= 1) return;
    const t = window.setInterval(() => {
      setHeroSlideIdx((i) => (i + 1) % casinoHeroSlides.length);
    }, 5200);
    return () => window.clearInterval(t);
  }, [casinoHeroSlides.length]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      const el = spotlightTrackRef.current;
      if (!el || spotlightPausedRef.current) return;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 8) return;
      if (el.scrollLeft + 190 >= maxScroll - 4) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: 190, behavior: 'smooth' });
      }
    }, 2400);

    return () => window.clearInterval(timer);
  }, [spotlightGames.length]);

  const stepSpotlight = (dir: -1 | 1) => {
    const el = spotlightTrackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) return;
    if (dir > 0 && el.scrollLeft + 220 >= maxScroll - 4) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
    } else if (dir < 0 && el.scrollLeft <= 4) {
      el.scrollTo({ left: maxScroll, behavior: 'smooth' });
    } else {
      el.scrollBy({ left: dir * 280, behavior: 'smooth' });
    }
  };

  const activeCasinoSlide = casinoHeroSlides[heroSlideIdx] || casinoHeroSlides[0];

  const filteredGames = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = CASINO_GAMES.filter((game) => {
      if (category !== 'all' && game.category !== category) return false;
      if (provider !== 'All Studios' && game.provider !== provider) return false;
      if (!q) return true;
      return `${game.title} ${game.provider} ${game.category} ${game.engine} ${game.tagline}`
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort(
      (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured))
    );
  }, [category, provider, query]);

  const handleWalletDelta = (delta: number, label: string) => {
    if (!onWalletDelta) {
      onLogin();
      return false;
    }
    return onWalletDelta(delta, label);
  };

  const launchGame = (game: CasinoGame) => {
    if (isGamePausedInConfig(casinoConfig, game.id)) {
      return;
    }
    if (game.engine === 'crash') {
      unlockCrashAudio();
    }
    if (onSelectGame) {
      onSelectGame(game);
      return;
    }
    setActiveLocalGame(game);
  };

  if (activeLocalGame) {
    if (activeLocalGame.engine === 'crash') {
      return (
        <CrashGameArena
          game={activeLocalGame}
          customImageUrl={casinoGameImages?.[activeLocalGame.id]}
          balance={balance}
          isLoggedIn={isLoggedIn}
          onWalletDelta={handleWalletDelta}
          onSelectGame={(peer) => setActiveLocalGame(peer)}
          onBackToCasino={() => setActiveLocalGame(null)}
          onOpenWallet={onOpenWallet || onLogin}
        />
      );
    }
    return (
      <CasinoGamePlayView
        game={activeLocalGame}
        customImageUrl={casinoGameImages?.[activeLocalGame.id]}
        balance={balance}
        isLoggedIn={isLoggedIn}
        onWalletDelta={handleWalletDelta}
        onBackToCasino={() => setActiveLocalGame(null)}
        onOpenWallet={onOpenWallet || onLogin}
        onLogin={onLogin}
        onOpenSupport={onOpenSupport}
      />
    );
  }

  const isBgVideo =
    heroBgType === 'video' ||
    Boolean(
      heroBgUrl &&
        (heroBgUrl.includes('/adaptive_video') || /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(heroBgUrl))
    );

  return (
    <div className="flex flex-col gap-5">
      {/* Clean Full-Bleed 3D Widescreen Slideshow */}
      <section className="relative overflow-hidden rounded-2xl bg-[#071426] border border-[#30445F] aspect-[16/7] min-h-[210px] max-h-[340px] flex items-end p-4 sm:p-6">
        {heroBgUrl ? (
          <>
            {isBgVideo ? (
              <video
                src={heroBgUrl}
                autoPlay
                muted
                loop
                playsInline
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
            ) : (
              <img
                src={heroBgUrl}
                alt="SwariBet Casino"
                loading="eager"
                decoding="async"
                fetchPriority="high"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
            )}
          </>
        ) : activeCasinoSlide ? (
          <img
            key={activeCasinoSlide.imageUrl}
            src={activeCasinoSlide.imageUrl}
            alt={activeCasinoSlide.title}
            loading="eager"
            decoding="async"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
          />
        ) : null}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#071426]/88 via-[#071426]/45 to-transparent pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#071426]/85 to-transparent pointer-events-none"
        />

        {casinoHeroSlides.length > 1 && (
          <div className="hidden sm:flex items-center gap-1.5 absolute top-3.5 right-3.5 z-20">
            <button
              type="button"
              aria-label="Previous featured game"
              onClick={() =>
                setHeroSlideIdx((i) => (i - 1 + casinoHeroSlides.length) % casinoHeroSlides.length)
              }
              className="w-8 h-8 rounded-full bg-[#071426]/70 hover:bg-[#14243A] text-white flex items-center justify-center cursor-pointer border border-[#30445F]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next featured game"
              onClick={() => setHeroSlideIdx((i) => (i + 1) % casinoHeroSlides.length)}
              className="w-8 h-8 rounded-full bg-[#071426]/70 hover:bg-[#14243A] text-white flex items-center justify-center cursor-pointer border border-[#30445F]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="relative z-10 w-full flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-[#FFB020] text-xs font-bold tracking-wide drop-shadow-sm">
              <Sparkles className="w-4 h-4" />
              <span>{activeCasinoSlide ? activeCasinoSlide.kicker : 'SwariBet Native Casino'}</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black text-white mt-1.5 tracking-tight drop-shadow [text-wrap:balance]">
              {activeCasinoSlide
                ? activeCasinoSlide.title
                : 'Aviator, Fruit Slots, Keno, Poker & Live Tables.'}
            </h1>
            <p className="text-xs sm:text-sm text-[#AAB6C8] mt-1.5 drop-shadow-sm max-w-xl">
              {activeCasinoSlide
                ? activeCasinoSlide.subtitle
                : `All ${CASINO_GAMES.length} casino games run natively inside SwariBet with server CSPRNG & instant settlement.`}
            </p>
            {casinoHeroSlides.length > 1 && (
              <div className="flex items-center gap-1.5 mt-3">
                {casinoHeroSlides.map((sl, idx) => (
                  <button
                    key={sl.id}
                    type="button"
                    aria-label={`Show ${sl.title}`}
                    onClick={() => setHeroSlideIdx(idx)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === heroSlideIdx ? 'w-7 bg-[#A3F500]' : 'w-2 bg-white/35 hover:bg-white/60'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Flagship Studio Spotlight — Compact Auto-Sliding Single Row */}
      <section
        aria-label="Featured live casino games"
        onMouseEnter={() => {
          spotlightPausedRef.current = true;
        }}
        onMouseLeave={() => {
          spotlightPausedRef.current = false;
        }}
        onTouchStart={() => {
          spotlightPausedRef.current = true;
        }}
        onTouchEnd={() => {
          spotlightPausedRef.current = false;
        }}
        className="flex flex-col gap-2"
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse shrink-0" />
            <span className="truncate">LIVE CASINO FLOOR · ALL {CASINO_GAMES.length} REGISTERED GAMES</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline text-[11px] font-mono text-emerald-600 dark:text-[#22C55E] font-bold">
              BCLB 42098
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Scroll live games left"
                onClick={() => stepSpotlight(-1)}
                className="w-7 h-7 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] text-slate-700 dark:text-[#AAB6C8] hover:text-white hover:border-[#A3F500] flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Scroll live games right"
                onClick={() => stepSpotlight(1)}
                className="w-7 h-7 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] text-slate-700 dark:text-[#AAB6C8] hover:text-white hover:border-[#A3F500] flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div
          ref={spotlightTrackRef}
          className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth pb-0.5"
        >
          {spotlightGames.map((fg, idx) => {
            const disabled = isGamePausedInConfig(casinoConfig, fg.id);
            return (
              <button
                key={fg.id}
                type="button"
                disabled={disabled}
                onClick={() => launchGame(fg)}
                className={`group relative w-[154px] sm:w-[174px] h-[90px] shrink-0 snap-start rounded-xl overflow-hidden border border-slate-200 dark:border-[#30445F] transition-colors text-left bg-[#071426] ${
                  disabled
                    ? 'opacity-55 cursor-not-allowed'
                    : 'hover:border-[#A3F500]/75 cursor-pointer'
                }`}
              >
                <img
                  src={(casinoGameImages?.[fg.id] || '').trim() || fg.imageUrl}
                  alt={fg.title}
                  referrerPolicy="no-referrer"
                  style={{ animationDelay: `${-(idx * 3)}s` }}
                  className="w-full h-full object-cover animate-cinema-kenburns transition-transform duration-500 group-hover:scale-110"
                />
                <div
                  aria-hidden="true"
                  style={{ animationDelay: `${-(idx * 1.1)}s` }}
                  className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-cinema-sheen"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#071426]/95 via-[#071426]/30 to-transparent"
                />
                {!disabled && (
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#071426]/85 border border-[#22C55E]/60 text-[#22C55E] text-[9px] font-black uppercase inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                    LIVE
                  </span>
                )}
                <div className="absolute inset-x-2 bottom-1.5 flex items-end justify-between gap-1">
                  <div className="min-w-0">
                    <div className="text-[9px] text-[#AAB6C8] truncate">{fg.provider}</div>
                    <div className="text-[11px] font-extrabold text-white truncate leading-tight">
                      {fg.title}
                    </div>
                  </div>
                  {disabled ? (
                    <Lock className="w-3.5 h-3.5 text-[#EF4444] shrink-0 mb-0.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5 text-[#A3F500] fill-current shrink-0 mb-0.5" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filters, Search & Neon History Bar */}
      <div className="sb-card rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3 sm:p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  category === item.id
                    ? 'bg-[#A3F500] text-[#071426] font-extrabold shadow-sm shadow-[#A3F500]/25'
                    : 'bg-slate-100 dark:bg-[#071426] border border-transparent dark:border-[#30445F] text-slate-600 dark:text-[#AAB6C8] hover:bg-slate-200 dark:hover:bg-[#172A42] dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHistoryModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-bold text-slate-700 dark:text-white hover:border-[#A3F500] cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-[#00B8FF]" />
              History ({casinoHistory.length})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_220px] gap-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Fruit Slots, Keno, Video Poker, Scratch Cards, Hi-Lo, Coin Flip, Roulette..."
              className="sb-input w-full rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#A3F500]"
            />
          </div>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            aria-label="Filter by studio"
            className="sb-input rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] px-3 py-2.5 text-sm text-slate-900 dark:text-white"
          >
            {CASINO_PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#AAB6C8]">
          <span>{filteredGames.length} live games · Server CSPRNG · Registered BCLB 42098</span>
          <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-[#22C55E] font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" /> All Games Live &amp; Registered (BCLB 42098)
          </span>
        </div>
      </div>

      {/* Game Grid */}
      {filteredGames.length === 0 ? (
        <div className="sb-card rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-12 text-center text-sm text-slate-500 dark:text-[#AAB6C8] flex flex-col items-center gap-3">
          <Gamepad2 className="w-8 h-8 text-[#64748B]" />
          <span>No games match your search or studio filter.</span>
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setProvider('All Studios');
              setQuery('');
            }}
            className="sb-btn-lime px-4 py-2 rounded-lg text-xs font-extrabold cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
          {filteredGames.map((game) => {
            const disabled = isGamePausedInConfig(casinoConfig, game.id);
            return (
              <article
                key={game.id}
                onClick={() => !disabled && launchGame(game)}
                className={`sb-card overflow-hidden rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] transition-colors group flex flex-col ${
                  disabled
                    ? 'opacity-60 cursor-not-allowed'
                    : 'hover:border-[#A3F500]/70 cursor-pointer'
                }`}
              >
                <div className="relative aspect-[4/3] bg-[#071426] overflow-hidden">
                  <CasinoGameArtwork game={game} customImageUrl={casinoGameImages?.[game.id]} />
                  {!disabled ? (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#071426]/85 border border-[#22C55E]/60 text-[#22C55E] text-[9px] font-black uppercase inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                      LIVE
                    </span>
                  ) : (
                    <div className="absolute inset-0 bg-[#071426]/80 flex flex-col items-center justify-center gap-1 text-[#EF4444]">
                      <Lock className="w-5 h-5" />
                      <span className="text-[11px] font-black uppercase tracking-wide">
                        Disabled by Admin
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-3 flex flex-col flex-1 justify-between gap-2.5">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8] truncate">
                      {CATEGORY_LABEL[game.category]} · {game.provider} · RTP {game.rtp}
                    </div>
                    <h3 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white leading-snug truncate">
                      {game.title}
                    </h3>
                    <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#64748B]">
                      Min KSh {game.minBet} · Max {game.maxMultiplier}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={(e) => {
                      e.stopPropagation();
                      launchGame(game);
                    }}
                    className={`w-full rounded-lg py-2 min-h-[40px] text-xs font-extrabold inline-flex justify-center items-center gap-1.5 ${
                      disabled
                        ? 'bg-slate-700 text-slate-300 cursor-not-allowed'
                        : 'sb-btn-lime cursor-pointer'
                    }`}
                  >
                    {disabled ? (
                      <>
                        <Lock className="w-3.5 h-3.5" /> Disabled
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" /> Play
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* SwariBet Registered Casino & BCLB 42098 Compliance Notice */}
      <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] px-4 py-3 text-[11px] text-slate-600 dark:text-[#AAB6C8] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono font-bold text-slate-800 dark:text-white border border-slate-300 dark:border-[#30445F] bg-slate-100 dark:bg-[#14243A] rounded px-1.5 py-0.5 shrink-0">
            18+
          </span>
          <span>
            All {CASINO_GAMES.length} casino games are <strong className="text-[#22C55E]">LIVE</strong> &amp; registered on this website. Licensed and regulated by the Betting Control and Licensing Board of Kenya (<strong className="font-mono text-slate-900 dark:text-white">BCLB 42098</strong>). Play responsibly.
          </span>
        </div>
        {onOpenSupport && (
          <div className="flex items-center gap-2 font-medium shrink-0">
            <button
              type="button"
              onClick={() => onOpenSupport('responsible')}
              className="text-[#00B8FF] hover:underline cursor-pointer"
            >
              Responsible gaming
            </button>
            <span aria-hidden="true" className="text-[#64748B]">·</span>
            <button
              type="button"
              onClick={() => onOpenSupport('terms')}
              className="text-[#00B8FF] hover:underline cursor-pointer"
            >
              Terms
            </button>
            <span aria-hidden="true" className="text-[#64748B]">·</span>
            <button
              type="button"
              onClick={() => onOpenSupport('privacy')}
              className="text-[#00B8FF] hover:underline cursor-pointer"
            >
              Privacy
            </button>
          </div>
        )}
      </div>

      {/* Neon Game History Modal */}
      {showHistoryModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-[#30445F] bg-[#101F33] text-white shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
            <div className="px-5 py-4 border-b border-[#30445F] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-[#00B8FF]" />
                <h2 className="text-base font-black">Casino Game History (Neon PostgreSQL)</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1 flex flex-col gap-2">
              {casinoHistory.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#AAB6C8]">
                  No casino rounds recorded yet. Play any game in Demo or Real KES mode to populate Neon history!
                </div>
              ) : (
                casinoHistory.map((item) => {
                  const won = item.payout > 0;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#30445F] bg-[#071426] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white flex items-center gap-2">
                          <span>{item.gameTitle}</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#14243A] text-[10px] font-mono uppercase text-[#AAB6C8]">
                            {item.walletMode === 'real' ? 'KES' : 'DEMO'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#AAB6C8] mt-0.5">
                          {item.outcomeSummary}
                        </div>
                        {item.rngProofHash && (
                          <div className="text-[10px] font-mono text-[#64748B] mt-0.5">
                            SHA-256: {item.rngProofHash}
                          </div>
                        )}
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-[11px] text-[#AAB6C8]">
                          Stake {item.stake.toLocaleString()}
                        </div>
                        <div className={`font-black ${won ? 'text-[#A3F500]' : 'text-[#EF4444]'}`}>
                          {won ? `+${item.payout.toLocaleString()} (${item.multiplier}x)` : '0'}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
