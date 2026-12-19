import React, { useEffect, useState } from 'react';
import { OpeningAnimationStyle } from '../types/sportsbook';
import { withAssetVersion } from '../utils/assetVersion';

interface OpeningSplashProps {
  visible: boolean;
  siteName?: string;
  appLogoUrl?: string;
  logoUrl?: string;
  brandVersion?: string;
  animationStyle?: OpeningAnimationStyle;
  animationMediaUrl?: string;
  onFinish: () => void;
}

function isVideoAsset(url?: string): boolean {
  if (!url) return false;
  return url.includes('/adaptive_video') || /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(url);
}

export const OpeningSplash: React.FC<OpeningSplashProps> = ({
  visible,
  siteName = 'SwariBet',
  appLogoUrl = '',
  logoUrl = '',
  brandVersion = '',
  animationStyle = 'kinetic',
  animationMediaUrl = '',
  onFinish,
}) => {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    if (!visible) {
      setFadingOut(false);
      return;
    }
    if (animationStyle === 'none') {
      onFinish();
      return;
    }

    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, 520);

    const closeTimer = window.setTimeout(() => {
      onFinish();
    }, 760);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(closeTimer);
    };
  }, [visible, animationStyle, onFinish]);

  if (!visible || animationStyle === 'none') return null;

  const customMedia = animationMediaUrl.trim();
  const crestLogo = withAssetVersion(appLogoUrl.trim() || logoUrl.trim(), brandVersion);
  const versionedCustomMedia = isVideoAsset(customMedia)
    ? customMedia
    : withAssetVersion(customMedia, brandVersion);
  const isEmerald = animationStyle === 'emerald';
  const isGold = animationStyle === 'gold';

  const glowClass = isEmerald
    ? 'from-emerald-500/25 via-teal-500/10 to-transparent'
    : isGold
    ? 'from-amber-400/30 via-yellow-500/10 to-transparent'
    : 'from-amber-500/25 via-emerald-500/15 to-transparent';

  const ringBorder = isEmerald
    ? 'border-emerald-400/70'
    : isGold
    ? 'border-amber-400/80'
    : 'border-amber-500/70';

  const barGradient = isEmerald
    ? 'from-emerald-400 via-teal-300 to-emerald-500'
    : isGold
    ? 'from-amber-300 via-yellow-400 to-amber-500'
    : 'from-emerald-400 via-amber-400 to-amber-500';

  const cleanName = siteName.trim() || 'SwariBet';
  const isDefaultBrand = cleanName.toLowerCase() === 'swaribet';

  return (
    <div
      role="status"
      aria-label={`${cleanName} launching`}
      onClick={onFinish}
      className={`fixed inset-0 z-[100] bg-[#080D16] flex flex-col items-center justify-center p-6 select-none cursor-pointer transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Stadium Aura Backdrop */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute w-[420px] h-[420px] rounded-full bg-radial ${glowClass} blur-3xl opacity-80`}
      />

      {/* Animated Center Emblem */}
      <div className="relative flex items-center justify-center w-32 h-32">
        <span
          aria-hidden="true"
          className={`absolute inset-0 rounded-full border ${ringBorder} animate-splash-pulse`}
        />
        <span
          aria-hidden="true"
          className="animate-splash-orbit absolute inset-1 rounded-full border-2 border-dashed border-amber-400/50"
        />

        <div
          className={`animate-splash-crest relative w-24 h-24 flex items-center justify-center overflow-hidden ${
            customMedia || crestLogo
              ? 'bg-transparent border-0 shadow-none'
              : 'rounded-2xl bg-[#111927] border border-white/15 shadow-2xl shadow-amber-500/20'
          }`}
        >
          {customMedia ? (
            isVideoAsset(customMedia) ? (
              <video
                src={customMedia}
                autoPlay
                muted
                playsInline
                loop
                className="w-full h-full object-contain bg-transparent"
              />
            ) : (
              <img key={versionedCustomMedia} src={versionedCustomMedia} alt={cleanName} className="w-full h-full object-contain bg-transparent" />
            )
          ) : crestLogo ? (
            <img key={crestLogo} src={crestLogo} alt={cleanName} className="w-full h-full object-contain bg-transparent" />
          ) : (
            <svg
              viewBox="0 0 64 64"
              className="w-14 h-14"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="swariShieldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
              </defs>
              <path
                d="M32 6L52 14V31C52 44 43 53 32 58C21 53 12 44 12 31V14L32 6Z"
                fill="url(#swariShieldGrad)"
                fillOpacity="0.18"
                stroke="url(#swariShieldGrad)"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path
                d="M24 38L30 22L35 30L41 20L37 40H24Z"
                fill="#F59E0B"
              />
            </svg>
          )}
        </div>
      </div>

      {/* Brand Wordmark */}
      <div className="animate-splash-word mt-5 text-center">
        <div className="text-3xl sm:text-4xl font-black font-display tracking-tight text-white">
          {isDefaultBrand ? (
            <>
              Swari<span className="text-amber-400">Bet</span>
            </>
          ) : (
            cleanName
          )}
        </div>
        <div className="mt-1.5 text-[10px] font-mono uppercase tracking-[0.26em] text-slate-400">
          SPORTS · LIVE · JACKPOTS · AVIATOR
        </div>
      </div>

      {/* Kinetic Loading Bar */}
      <div className="mt-6 w-44 h-1 rounded-full bg-white/10 overflow-hidden">
        <div
          className={`h-full w-full rounded-full bg-gradient-to-r ${barGradient} animate-splash-bar`}
        />
      </div>
    </div>
  );
};
