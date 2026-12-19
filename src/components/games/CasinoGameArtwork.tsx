import React from 'react';
import { ASSETS } from '../../data/sportsbookData';
import { CasinoGame } from '../../types/sportsbook';

function resolveGameCover(game: CasinoGame, customImageUrl?: string): string {
  const custom = (customImageUrl || '').trim();
  if (custom) return custom;
  if (game.imageUrl) return game.imageUrl;
  return ASSETS.coverAviator;
}

export const CasinoGameArtwork: React.FC<{ game: CasinoGame; customImageUrl?: string }> = ({
  game,
  customImageUrl,
}) => {
  const coverSrc = resolveGameCover(game, customImageUrl);

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950">
      <img
        src={coverSrc}
        alt={game.title}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent"
      />
      {game.engine === 'crash' && (
        <div className="absolute bottom-2 right-2 font-mono text-[11px] font-black text-white bg-black/70 border border-white/15 px-2 py-0.5 rounded">
          {game.maxMultiplier}
        </div>
      )}
      {game.engine === 'wheel' && (
        <div className="absolute top-2 right-2 px-2 py-0.5 rounded border border-amber-400/60 bg-slate-950/85 font-mono text-[10px] font-black text-amber-300">
          40x
        </div>
      )}
      <div className="absolute bottom-2 left-2.5 right-12 truncate text-xs font-black text-white drop-shadow">
        {game.title}
      </div>
    </div>
  );
};

