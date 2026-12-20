import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { FlashAdvertPoster, NavSection } from '../types/sportsbook';

interface FlashAdvertOverlayProps {
  flashAdverts: FlashAdvertPoster[];
  forcedFlash?: FlashAdvertPoster | null;
  triggerKey?: number;
  onClearForced?: () => void;
  onNavigate: (target: NavSection) => void;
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

const FLASH_DURATION_MS = 2_000;
const FLASH_INDEX_KEY = 'swaribet_flash_pool_idx_v2';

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

export const FlashAdvertOverlay: React.FC<FlashAdvertOverlayProps> = ({
  flashAdverts,
  forcedFlash,
  triggerKey = 0,
  onClearForced,
  onNavigate,
}) => {
  const activePool = flashAdverts.filter((f) => f.active);
  const activePoolCount = activePool.length;
  const activePoolRef = useRef<FlashAdvertPoster[]>(activePool);
  activePoolRef.current = activePool;

  const [visibleAd, setVisibleAd] = useState<FlashAdvertPoster | null>(null);
  const [progressPct, setProgressPct] = useState(100);
  const shownForTriggerRef = useRef<number>(-1);

  // Immediately show forced preview when Admin clicks "Test"
  useEffect(() => {
    if (!forcedFlash) return;
    setVisibleAd(forcedFlash);
    setProgressPct(100);
  }, [forcedFlash]);

  // Show centered flash advert once on every page refresh (triggerKey=0) and again after every signup/login (triggerKey++)
  useEffect(() => {
    if (forcedFlash || activePoolCount === 0) return;
    if (shownForTriggerRef.current === triggerKey) return;

    const showTimer = window.setTimeout(() => {
      const pool = activePoolRef.current;
      if (pool.length === 0) return;
      shownForTriggerRef.current = triggerKey;
      const idx = nextPoolIndex(pool.length);
      setVisibleAd(pool[idx]);
      setProgressPct(100);
    }, triggerKey === 0 ? 900 : 350);

    return () => window.clearTimeout(showTimer);
  }, [activePoolCount, triggerKey, forcedFlash]);

  // Strictly auto-dismiss after 3 seconds with countdown progress bar
  useEffect(() => {
    if (!visibleAd) return;
    const startedAt = Date.now();

    const finishShow = () => {
      setVisibleAd(null);
      if (forcedFlash && onClearForced) {
        onClearForced();
      }
    };

    const tick = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.max(0, 100 - (elapsed / FLASH_DURATION_MS) * 100);
      setProgressPct(pct);
      if (elapsed >= FLASH_DURATION_MS) {
        window.clearInterval(tick);
        finishShow();
      }
    }, 50);

    return () => window.clearInterval(tick);
  }, [visibleAd, forcedFlash, onClearForced]);

  if (!visibleAd) return null;

  const handleDismiss = () => {
    setVisibleAd(null);
    if (forcedFlash && onClearForced) {
      onClearForced();
    }
  };

  const handleCta = () => {
    const rawTarget = (visibleAd.target || 'sports').trim();
    handleDismiss();
    if (rawTarget.startsWith('http://') || rawTarget.startsWith('https://')) {
      window.location.assign(rawTarget);
      return;
    }
    const nav = VALID_SECTIONS.includes(rawTarget as NavSection)
      ? (rawTarget as NavSection)
      : 'sports';
    onNavigate(nav);
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Flash promotion"
      onClick={handleDismiss}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-[3px] pointer-events-auto animate-[fadeIn_200ms_ease-out]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[440px] max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl border border-amber-500/50 bg-[#101827] text-white shadow-2xl"
      >
        {visibleAd.imageUrl && (
          <div className="relative w-full min-h-[160px] max-h-[60dvh] flex items-center justify-center overflow-hidden bg-slate-950">
            {isFlashVideo(visibleAd) ? (
              <>
                <video
                  src={visibleAd.imageUrl}
                  autoPlay
                  muted
                  loop
                  playsInline
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-35 scale-110 pointer-events-none"
                />
                <video
                  src={visibleAd.imageUrl}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="relative z-10 w-full h-auto max-h-[60dvh] object-contain object-center block"
                />
              </>
            ) : (
              <>
                <img
                  src={visibleAd.imageUrl}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-35 scale-110 pointer-events-none"
                />
                <img
                  src={visibleAd.imageUrl}
                  alt={visibleAd.title}
                  referrerPolicy="no-referrer"
                  className="relative z-10 w-full h-auto max-h-[60dvh] object-contain object-center block"
                />
              </>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close flash advert"
          className="absolute top-2.5 right-2.5 z-20 min-w-[36px] min-h-[36px] rounded-full bg-black/70 hover:bg-black/90 text-white flex items-center justify-center cursor-pointer border border-white/25"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-4 flex flex-col gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Flash Offer</span>
          </div>
          <h3 className="text-base font-extrabold leading-snug text-white pr-4">
            {visibleAd.title}
          </h3>
          {visibleAd.message && (
            <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
              {visibleAd.message}
            </p>
          )}
          <div className="pt-1 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleCta}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer min-h-[38px]"
            >
              <span>{visibleAd.ctaLabel || 'View Offer'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {Math.max(1, Math.ceil((progressPct / 100) * (FLASH_DURATION_MS / 1000)))}s
            </span>
          </div>
        </div>

        {/* 3-second auto-vanish countdown bar */}
        <div className="h-1 w-full bg-slate-800 shrink-0">
          <div
            className="h-full bg-amber-400 transition-[width] duration-75 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
};
