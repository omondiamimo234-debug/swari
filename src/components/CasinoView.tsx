import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Gamepad2, Play, Search, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { CASINO_GAMES, CASINO_PROVIDERS } from '../data/sportsbookData';
import { MOST_PLAYED_GAME_SLIDES } from '../data/featuredSlides';
import { CasinoCategory, CasinoGame } from '../types/sportsbook';
import { CasinoGamePlayView } from './CasinoGamePlayView';
import { CrashGameArena } from './CrashGameArena';
import { CasinoGameArtwork } from './games/CasinoGameArtwork';

const CATEGORIES: { id: 'all' | CasinoCategory; label: string }[] = [
  { id: 'all', label: 'All games' },
  { id: 'crash', label: 'Crash games' },
  { id: 'instant', label: 'Instant arcade' },
  { id: 'slots', label: 'Video slots' },
  { id: 'table', label: 'Table & live' },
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

  useEffect(() => {
    if (casinoHeroSlides.length <= 1) return;
    const t = window.setInterval(() => {
      setHeroSlideIdx((i) => (i + 1) % casinoHeroSlides.length);
    }, 5200);
    return () => window.clearInterval(t);
  }, [casinoHeroSlides.length]);

  const activeCasinoSlide = casinoHeroSlides[heroSlideIdx] || casinoHeroSlides[0];

  const filteredGames = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CASINO_GAMES.filter((game) => {
      if (category !== 'all' && game.category !== category) return false;
      if (provider !== 'All Studios' && game.provider !== provider) return false;
      if (!q) return true;
      return `${game.title} ${game.provider} ${game.category} ${game.tagline}`
        .toLowerCase()
        .includes(q);
    });
  }, [category, provider, query]);

  const handleWalletDelta = (delta: number, label: string) => {
    if (!onWalletDelta) {
      onLogin();
      return false;
    }
    return onWalletDelta(delta, label);
  };

  const launchGame = (game: CasinoGame) => {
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
      {/* Clean Full-Bleed 3D Widescreen Slideshow (Betika Casino Lobby Style) */}
      <section className="relative overflow-hidden rounded-2xl bg-[#070B12] border border-slate-800/80 aspect-[16/7] min-h-[210px] max-h-[340px] flex items-end p-4 sm:p-6">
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
          className="absolute inset-0 bg-gradient-to-r from-[#06090F]/82 via-[#06090F]/35 to-transparent pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#06090F]/80 to-transparent pointer-events-none"
        />

        {casinoHeroSlides.length > 1 && (
          <div className="hidden sm:flex items-center gap-1.5 absolute top-3.5 right-3.5 z-20">
            <button
              type="button"
              aria-label="Previous featured game"
              onClick={() =>
                setHeroSlideIdx((i) => (i - 1 + casinoHeroSlides.length) % casinoHeroSlides.length)
              }
              className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer border border-white/15"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next featured game"
              onClick={() => setHeroSlideIdx((i) => (i + 1) % casinoHeroSlides.length)}
              className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer border border-white/15"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="relative z-10 w-full flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-bold tracking-wide drop-shadow-sm">
              <Sparkles className="w-4 h-4" />
              <span>{activeCasinoSlide ? activeCasinoSlide.kicker : 'SwariBet Native Casino'}</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black text-white mt-1.5 tracking-tight drop-shadow [text-wrap:balance]">
              {activeCasinoSlide ? activeCasinoSlide.title : 'Aviator, Slots, Mines, Roulette & Live Tables.'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 mt-1.5 drop-shadow-sm max-w-xl">
              {activeCasinoSlide
                ? activeCasinoSlide.subtitle
                : `All ${CASINO_GAMES.length} casino games run natively inside SwariBet and settle directly in Kenyan Shillings (KSh).`}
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
                      idx === heroSlideIdx ? 'w-7 bg-amber-400' : 'w-2 bg-white/35 hover:bg-white/60'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {activeCasinoSlide && (
              <a
                href={activeCasinoSlide.href}
                onClick={(e) => {
                  e.preventDefault();
                  const found = CASINO_GAMES.find((g) => g.id === activeCasinoSlide.gameId);
                  if (found) launchGame(found);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-3 text-xs font-black cursor-pointer shadow-lg whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{activeCasinoSlide.ctaLabel}</span>
              </a>
            )}
            {isLoggedIn && (
              <div className="rounded-xl bg-black/65 border border-white/15 px-3.5 py-2 shadow-lg">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  Real KES Wallet
                </div>
                <div
                  className={`font-mono text-sm sm:text-base font-black tabular-nums ${
                    balance <= 0 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  KSh {balance.toLocaleString('en-KE', { minimumFractionDigits: 2 })}
                </div>
              </div>
            )}
            {onOpenWallet && (
              <button
                type="button"
                onClick={isLoggedIn ? onOpenWallet : onLogin}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-4 py-3 text-xs font-black cursor-pointer shadow-lg whitespace-nowrap shrink-0"
              >
                <Wallet className="w-4 h-4" />
                {isLoggedIn ? 'Deposit M-Pesa' : 'Sign In to Play'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Flagship Studio Spotlight (6 Distinct Redesigned Games) */}
      <section aria-label="Featured casino games" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {['aviator', 'jetx', 'spaceman', 'sweet-bonanza', 'gates-olympus', 'swari-roulette']
          .map((id) => CASINO_GAMES.find((g) => g.id === id))
          .filter((g): g is CasinoGame => Boolean(g))
          .map((fg, idx) => (
            <button
              key={fg.id}
              type="button"
              onClick={() => launchGame(fg)}
              className="group relative aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 hover:border-amber-500/70 transition-colors cursor-pointer text-left bg-[#0B111B]"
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
                className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent"
              />
              <div className="absolute inset-x-2.5 bottom-2 flex items-end justify-between gap-1">
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-300 truncate">{fg.provider}</div>
                  <div className="text-xs font-extrabold text-white truncate leading-tight">
                    {fg.title}
                  </div>
                </div>
                <Play className="w-3.5 h-3.5 text-amber-400 fill-current shrink-0 mb-0.5" />
              </div>
            </button>
          ))}
      </section>

      {/* Filters & Search */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-3 sm:p-4 flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                category === item.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_220px] gap-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Aviator, Sweet Bonanza, Mines, Roulette, Blackjack..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            aria-label="Filter by studio"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
          >
            {CASINO_PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{filteredGames.length} playable games · Stakes from KSh 10</span>
          <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" /> Real KES M-Pesa Settlement
          </span>
        </div>
      </div>

      {/* Game Grid */}
      {filteredGames.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-12 text-center text-sm text-slate-500 dark:text-slate-400 flex flex-col items-center gap-3">
          <Gamepad2 className="w-8 h-8 text-slate-400" />
          <span>No games match your search or studio filter.</span>
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setProvider('All Studios');
              setQuery('');
            }}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
          {filteredGames.map((game) => (
            <article
              key={game.id}
              onClick={() => launchGame(game)}
              className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] hover:border-emerald-500/60 transition-colors group cursor-pointer flex flex-col"
            >
              <div className="relative aspect-[4/3] bg-slate-950 overflow-hidden">
                <CasinoGameArtwork game={game} customImageUrl={casinoGameImages?.[game.id]} />
              </div>

              <div className="p-3 flex flex-col flex-1 justify-between gap-2.5">
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {CATEGORY_LABEL[game.category]} · {game.provider} · RTP {game.rtp}
                  </div>
                  <h3 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white leading-snug truncate">
                    {game.title}
                  </h3>
                  <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Min KSh {game.minBet} · Max {game.maxMultiplier}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    launchGame(game);
                  }}
                  className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white py-2 text-xs font-bold inline-flex justify-center items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" /> Play KES
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
