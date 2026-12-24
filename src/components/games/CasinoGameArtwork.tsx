import React, { useState } from 'react';
import { ASSETS } from '../../data/sportsbookData';
import { CasinoGame } from '../../types/sportsbook';
import { resolveAiImage, resolveAiImageLocalFallback } from '../../utils/aiImageResolver';

function resolveGameCover(game: CasinoGame, customImageUrl?: string): string {
  const custom = (customImageUrl || '').trim();
  if (custom) return resolveAiImage(custom);
  if (game.imageUrl) return resolveAiImage(game.imageUrl);
  return ASSETS.coverAviator;
}

function hashGameId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

const ArtMotifWatermark: React.FC<{ game: CasinoGame }> = ({ game }) => {
  const c = game.accentColor || '#A3F500';
  switch (game.engine) {
    case 'blackjack':
    case 'baccarat':
    case 'videopoker':
    case 'hilo':
      return (
        <svg viewBox="0 0 80 80" className="w-14 h-14 opacity-25">
          <rect x="14" y="14" width="32" height="46" rx="5" fill="#071426" stroke={c} strokeWidth="2.5" transform="rotate(-10 30 37)" />
          <rect x="34" y="20" width="32" height="46" rx="5" fill="#071426" stroke="#FFFFFF" strokeWidth="2" transform="rotate(8 50 43)" />
          <text x="50" y="50" textAnchor="middle" fill={c} fontSize="20" fontWeight="900">
            {game.engine === 'blackjack' ? '21' : game.engine === 'videopoker' ? 'A♠' : '♦'}
          </text>
        </svg>
      );
    case 'roulette':
      return (
        <svg viewBox="0 0 80 80" className="w-14 h-14 opacity-30">
          <circle cx="40" cy="40" r="30" fill="none" stroke={c} strokeWidth="3" strokeDasharray="8 5" />
          <circle cx="40" cy="40" r="18" fill="none" stroke="#FBBF24" strokeWidth="2" />
          <circle cx="40" cy="40" r="5" fill="#FBBF24" />
        </svg>
      );
    case 'slot':
      return (
        <svg viewBox="0 0 80 80" className="w-14 h-14 opacity-28">
          <rect x="12" y="20" width="56" height="40" rx="6" fill="#071426" stroke={c} strokeWidth="2.5" />
          <line x1="31" y1="22" x2="31" y2="58" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.5" />
          <line x1="49" y1="22" x2="49" y2="58" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.5" />
          <text x="21" y="46" textAnchor="middle" fill="#FACC15" fontSize="14" fontWeight="900">7</text>
          <text x="40" y="46" textAnchor="middle" fill="#FACC15" fontSize="14" fontWeight="900">7</text>
          <text x="59" y="46" textAnchor="middle" fill="#FACC15" fontSize="14" fontWeight="900">7</text>
        </svg>
      );
    case 'keno':
    case 'plinko':
    case 'wheel':
      return (
        <svg viewBox="0 0 80 80" className="w-14 h-14 opacity-30">
          <circle cx="28" cy="30" r="13" fill={c} fillOpacity="0.35" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="52" cy="46" r="15" fill="#F59E0B" fillOpacity="0.35" stroke="#FDE047" strokeWidth="2" />
          <text x="52" y="51" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="900">80</text>
        </svg>
      );
    case 'scratch':
    case 'coinflip':
      return (
        <svg viewBox="0 0 80 80" className="w-14 h-14 opacity-30">
          <circle cx="40" cy="40" r="24" fill="#F59E0B" fillOpacity="0.35" stroke="#FDE047" strokeWidth="2.5" />
          <polygon points="40,22 46,35 60,35 49,44 53,58 40,49 27,58 31,44 20,35 34,35" fill="#FDE047" />
        </svg>
      );
    default:
      return null;
  }
};

export const CasinoGameArtwork: React.FC<{ game: CasinoGame; customImageUrl?: string }> = ({
  game,
  customImageUrl,
}) => {
  const [fallbackStep, setFallbackStep] = useState<0 | 1 | 2>(0);
  const primarySrc = resolveGameCover(game, customImageUrl);
  const localSrc = resolveAiImageLocalFallback(primarySrc);
  const coverSrc = fallbackStep === 0 ? primarySrc : localSrc || primarySrc;
  const hash = hashGameId(game.id);
  const delaySec = -(hash % 16);
  const hueDeg = ((hash % 7) - 3) * 14;
  const originPos = hash % 2 === 1 ? '65% 40%' : '35% 55%';

  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{
        background: `radial-gradient(circle at ${(hash % 60) + 20}% 25%, ${game.accentColor}55, #090D14 78%)`,
      }}
    >
      {fallbackStep < 2 ? (
        <img
          src={coverSrc}
          alt={game.title}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() =>
            setFallbackStep((prev) => (prev === 0 && localSrc && localSrc !== primarySrc ? 1 : 2))
          }
          style={{
            animationDelay: `${delaySec}s`,
            filter: `hue-rotate(${hueDeg}deg) saturate(1.12) contrast(1.04)`,
            transformOrigin: originPos,
          }}
          className="w-full h-full object-cover animate-cinema-kenburns transition-transform duration-500 group-hover:scale-110"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center p-4 text-center">
          <span className="text-sm font-black tracking-tight text-white">{game.title}</span>
        </div>
      )}

      {/* Per-game custom accent tint & watermark graphic */}
      <div
        aria-hidden="true"
        style={{
          background: `linear-gradient(${(hash % 4) * 45 + 135}deg, ${game.accentColor}42 0%, transparent 56%, rgba(7,20,38,0.88) 100%)`,
        }}
        className="pointer-events-none absolute inset-0"
      />
      <div className="pointer-events-none absolute top-2 right-2">
        <ArtMotifWatermark game={game} />
      </div>
      <div
        aria-hidden="true"
        style={{ animationDelay: `${(delaySec % 6) - 1}s` }}
        className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-cinema-sheen"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-transparent"
      />
      <div
        aria-hidden="true"
        style={{ borderColor: `${game.accentColor}55` }}
        className="pointer-events-none absolute inset-1 rounded-lg border opacity-75"
      />
      <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2">
        <span className="truncate text-xs font-extrabold text-white drop-shadow">
          {game.title}
        </span>
        <span
          style={{ color: game.accentColor }}
          className="font-mono text-[10px] font-black shrink-0 drop-shadow"
        >
          {game.maxMultiplier}
        </span>
      </div>
    </div>
  );
};

