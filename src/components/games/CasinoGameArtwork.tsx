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

function staggerDelaySec(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return -(Math.abs(hash) % 16);
}

export const CasinoGameArtwork: React.FC<{ game: CasinoGame; customImageUrl?: string }> = ({
  game,
  customImageUrl,
}) => {
  const [fallbackStep, setFallbackStep] = useState<0 | 1 | 2>(0);
  const primarySrc = resolveGameCover(game, customImageUrl);
  const localSrc = resolveAiImageLocalFallback(primarySrc);
  const coverSrc = fallbackStep === 0 ? primarySrc : localSrc || primarySrc;
  const delaySec = staggerDelaySec(game.id);

  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{
        background: `radial-gradient(circle at 25% 25%, ${game.accentColor}44, #090D14 75%)`,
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
          style={{ animationDelay: `${delaySec}s` }}
          className="w-full h-full object-cover animate-cinema-kenburns transition-transform duration-500 group-hover:scale-110"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center p-4 text-center">
          <span className="text-sm font-black tracking-tight text-white">{game.title}</span>
        </div>
      )}
      <div
        aria-hidden="true"
        style={{ animationDelay: `${(delaySec % 6) - 1}s` }}
        className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-cinema-sheen"
      />
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(circle at 50% 0%, ${game.accentColor}30, transparent 60%)`,
        }}
        className="pointer-events-none absolute inset-0"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/15 to-transparent"
      />
      <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2">
        <span className="truncate text-xs font-extrabold text-white drop-shadow">
          {game.title}
        </span>
        <span className="font-mono text-[10px] font-bold text-slate-200 shrink-0 drop-shadow">
          {game.maxMultiplier}
        </span>
      </div>
    </div>
  );
};
