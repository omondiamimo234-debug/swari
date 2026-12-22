import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Headset, Sparkles, X } from 'lucide-react';
import { DEFAULT_SUPPORT_FLASH_ADVERTS } from '../data/featuredSlides';
import { CASINO_GAMES } from '../data/sportsbookData';
import { CasinoGame, FlashAdvertPoster, NavSection } from '../types/sportsbook';
import type { SupportTopic } from './SupportModal';
import { resolveAiImage, resolveAiImageLocalFallback } from '../utils/aiImageResolver';

interface FlashAdvertOverlayProps {
  flashAdverts: FlashAdvertPoster[];
  forcedFlash?: FlashAdvertPoster | null;
  triggerKey?: number;
  onClearForced?: () => void;
  onNavigate: (target: NavSection) => void;
  onOpenGame?: (game: CasinoGame) => void;
  onOpenSupport?: (topic: SupportTopic) => void;
}

const VALID_SECTIONS: NavSection[] = [
  'sports',
  'live',
  'jackpots',
  'casino',
  'virtual',
  'aviator',
  'mybets',
  'profile',
];

const VALID_SUPPORT_TOPICS: SupportTopic[] = [
  'chat',
  'help',
  'faqs',
  'contact',
  'about',
  'terms',
  'privacy',
  'responsible',
  'download_app',
];

const FLASH_DURATION_MS = 1_000;
const FLASH_INDEX_KEY = 'swaribet_flash_pool_idx_v3';

function nextPoolIndex(poolLength: number): number {
  if (poolLength <= 1) return 0;
  try {
    const prev = Number(sessionStorage.getItem(FLASH_INDEX_KEY) || '0');
    const idx = Number.isFinite(prev) && prev >= 0 ? Math.floor(prev) % poolLength : 0;
    sessionStorage.setItem(FLASH_INDEX_KEY, String((idx + 1) % poolLength));
    return idx;
  } catch {
    return 0;
  }
}

function isFlashVideo(ad: FlashAdvertPoster): boolean {
  return Boolean(
    ad.mediaType === 'video' ||
      ad.imageUrl?.includes('/adaptive_video') ||
      /\.(mp4|webm|mov|m4v|m3u8)(\?|$)/i.test(ad.imageUrl || '')
  );
}

function isSupportTarget(rawTarget?: string): boolean {
  const t = (rawTarget || '').trim().toLowerCase();
  return t === 'support' || t.startsWith('support:') || t === '/support';
}

function parseSupportTopic(rawTarget?: string): SupportTopic {
  const t = (rawTarget || '').trim().toLowerCase();
  if (t.includes(':')) {
    const part = t.split(':')[1] as SupportTopic;
    if (VALID_SUPPORT_TOPICS.includes(part)) return part;
  }
  return 'chat';
}

export const FlashAdvertOverlay: React.FC<FlashAdvertOverlayProps> = ({
  flashAdverts,
  forcedFlash,
  triggerKey = 0,
  onClearForced,
  onNavigate,
  onOpenGame,
  onOpenSupport,
}) => {
  const adminActivePool = flashAdverts.filter((f) => f.active);
  const activePool = adminActivePool.length > 0 ? adminActivePool : DEFAULT_SUPPORT_FLASH_ADVERTS;
  const activePoolCount = activePool.length;
  const activePoolRef = useRef<FlashAdvertPoster[]>(activePool);
  activePoolRef.current = activePool;

  const [visibleAd, setVisibleAd] = useState<FlashAdvertPoster | null>(null);
  const [imgFallback, setImgFallback] = useState(false);
  const [progressPct, setProgressPct] = useState(100);
  const shownForTriggerRef = useRef<number>(-1);
  const hoveredRef = useRef(false);

  // Preload active flash advert images immediately so they render with zero wait
  useEffect(() => {
    if (typeof window === 'undefined') return;
    activePool.forEach((ad) => {
      if (!ad.imageUrl || isFlashVideo(ad)) return;
      const img = new Image();
      img.decoding = 'async';
      img.src = resolveAiImage(ad.imageUrl);
    });
  }, [activePool]);

  // Immediately show forced preview when Admin clicks "Test"
  useEffect(() => {
    if (!forcedFlash) return;
    setImgFallback(false);
    setVisibleAd(forcedFlash);
    setProgressPct(100);
  }, [forcedFlash]);

  // Show centered flash advert quickly on load (triggerKey=0) and after login/signup (triggerKey++)
  useEffect(() => {
    if (forcedFlash || activePoolCount === 0) return;
    if (shownForTriggerRef.current === triggerKey) return;

    const showTimer = window.setTimeout(() => {
      const pool = activePoolRef.current;
      if (pool.length === 0) return;
      shownForTriggerRef.current = triggerKey;
      const idx = nextPoolIndex(pool.length);
      setImgFallback(false);
      setVisibleAd(pool[idx]);
      setProgressPct(100);
    }, triggerKey === 0 ? 250 : 150);

    return () => window.clearTimeout(showTimer);
  }, [activePoolCount, triggerKey, forcedFlash]);

  // Fast 1-second auto-hide countdown bar (pauses while hovered)
  useEffect(() => {
    if (!visibleAd) return;
    let remainingMs = FLASH_DURATION_MS;
    let lastTick = Date.now();

    const finishShow = () => {
      setVisibleAd(null);
      if (forcedFlash && onClearForced) {
        onClearForced();
      }
    };

    const tick = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;
      if (!hoveredRef.current) {
        remainingMs = Math.max(0, remainingMs - delta);
        setProgressPct((remainingMs / FLASH_DURATION_MS) * 100);
        if (remainingMs <= 0) {
          window.clearInterval(tick);
          finishShow();
        }
      }
    }, 30);

    return () => window.clearInterval(tick);
  }, [visibleAd, forcedFlash, onClearForced]);

  if (!visibleAd) return null;

  const handleDismiss = () => {
    hoveredRef.current = false;
    setVisibleAd(null);
    if (forcedFlash && onClearForced) {
      onClearForced();
    }
  };

  const handleOpenSupport = (topic: SupportTopic = 'chat') => {
    handleDismiss();
    onOpenSupport?.(topic);
  };

  const handleCta = () => {
    const rawTarget = (visibleAd.target || 'sports').trim();
    handleDismiss();

    if (rawTarget.startsWith('http://') || rawTarget.startsWith('https://')) {
      window.location.assign(rawTarget);
      return;
    }

    if (isSupportTarget(rawTarget)) {
      onOpenSupport?.(parseSupportTopic(rawTarget));
      return;
    }

    if (rawTarget.startsWith('/casino/play/') || rawTarget.startsWith('game:')) {
      const matched = rawTarget.startsWith('game:')
        ? CASINO_GAMES.find((g) => g.id === rawTarget.slice('game:'.length))
        : CASINO_GAMES.find((g) => g.playPath === rawTarget);
      if (matched && onOpenGame) {
        onOpenGame(matched);
        return;
      }
    }

    if (rawTarget === '/virtual' || rawTarget === '/virtuals') {
      onNavigate('virtual');
      return;
    }
    if (rawTarget === '/jackpot' || rawTarget === '/jackpots') {
      onNavigate('jackpots');
      return;
    }
    if (rawTarget === '/aviator' || rawTarget === 'aviator') {
      const aviator = CASINO_GAMES.find((g) => g.id === 'aviator');
      if (aviator && onOpenGame) {
        onOpenGame(aviator);
        return;
      }
      onNavigate('aviator');
      return;
    }

    const cleanSec = rawTarget.replace(/^\/+/, '');
    const nav = VALID_SECTIONS.includes(cleanSec as NavSection)
      ? (cleanSec as NavSection)
      : 'sports';
    onNavigate(nav);
  };

  const isSupportAd = isSupportTarget(visibleAd.target);
  const resolvedMediaUrl = visibleAd.imageUrl ? resolveAiImage(visibleAd.imageUrl) : '';
  const fallbackMediaUrl = visibleAd.imageUrl ? resolveAiImageLocalFallback(visibleAd.imageUrl) : '';
  const displayMediaUrl = imgFallback && fallbackMediaUrl ? fallbackMediaUrl : resolvedMediaUrl;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={isSupportAd ? 'Live Support & Help' : 'Featured Offer & Support'}
      onClick={handleDismiss}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#071426]/75 backdrop-blur-xs pointer-events-auto animate-[fadeIn_120ms_ease-out]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onMouseEnter={() => {
          hoveredRef.current = true;
        }}
        onMouseLeave={() => {
          hoveredRef.current = false;
        }}
        className="relative w-full max-w-[460px] max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl sb-card-3d text-white"
      >
        {displayMediaUrl && (
          <div className="relative w-full aspect-[16/9] max-h-[54dvh] overflow-hidden bg-[#071426]">
            {isFlashVideo(visibleAd) ? (
              <video
                src={displayMediaUrl}
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                className="w-full h-full object-cover object-center block"
              />
            ) : (
              <img
                src={displayMediaUrl}
                alt={visibleAd.title}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                referrerPolicy="no-referrer"
                onError={() => {
                  if (!imgFallback && fallbackMediaUrl && fallbackMediaUrl !== resolvedMediaUrl) {
                    setImgFallback(true);
                  }
                }}
                className="w-full h-full object-cover object-center block"
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#101F33] via-[#101F33]/50 to-transparent"
            />
          </div>
        )}

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close flash advert"
          className="absolute top-2.5 right-2.5 z-20 min-w-[34px] min-h-[34px] rounded-full bg-[#071426]/80 hover:bg-[#172A42] text-white flex items-center justify-center cursor-pointer backdrop-blur-sm border border-[#30445F]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative z-10 px-4 pb-4 pt-2 flex flex-col gap-2 shrink-0">
          <div
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide ${
              isSupportAd ? 'text-[#00B8FF]' : 'text-[#A3F500]'
            }`}
          >
            {isSupportAd ? (
              <Headset className="w-3.5 h-3.5" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{isSupportAd ? '24/7 SwariBet Support Desk' : 'Featured on SwariBet'}</span>
          </div>
          <h3 className="text-base font-bold leading-snug text-white pr-2">
            {visibleAd.title}
          </h3>
          {visibleAd.message && (
            <p className="text-xs text-[#AAB6C8] leading-relaxed line-clamp-2">
              {visibleAd.message}
            </p>
          )}
          <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCta}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs cursor-pointer min-h-[36px] whitespace-nowrap shrink-0 sb-btn-lime"
              >
                <span>{visibleAd.ctaLabel || (isSupportAd ? 'Open Live Support' : 'Play Now')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              {onOpenSupport && (
                <button
                  type="button"
                  onClick={() => handleOpenSupport(isSupportAd ? 'help' : 'chat')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#14243A] hover:bg-[#172A42] border border-[#30445F] text-[#00B8FF] text-xs font-semibold cursor-pointer min-h-[36px] whitespace-nowrap shrink-0 transition-colors"
                >
                  <Headset className="w-3.5 h-3.5" />
                  <span>{isSupportAd ? 'Help Centre' : 'Live Support'}</span>
                </button>
              )}
            </div>
            <span className="text-[11px] font-mono text-[#AAB6C8] tabular-nums">
              {Math.max(1, Math.ceil((progressPct / 100) * (FLASH_DURATION_MS / 1000)))}s
            </span>
          </div>
        </div>

        {/* Auto-dismiss countdown bar (pauses on hover) */}
        <div className="h-1 w-full bg-[#071426] shrink-0">
          <div
            className="h-full transition-[width] duration-75 ease-linear bg-gradient-to-r from-[#A3F500] to-[#00B8FF]"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
};
