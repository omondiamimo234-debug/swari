import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Share2 } from 'lucide-react';
import { CasinoGame, CasinoPublicConfig, WalletLedgerEntry } from '../types/sportsbook';
import {
  getCachedPublicCasinoConfig,
  isGamePausedInConfig,
  subscribePublicCasinoConfig,
} from '../utils/casinoControlClient';
import { CardTableArena } from './games/CardTableArena';
import { InstantGamesArena } from './games/InstantGamesArena';
import { RouletteArena } from './games/RouletteArena';
import { SlotMachineArena } from './games/SlotMachineArena';
import { VirtualMatchArena } from './games/VirtualMatchArena';

interface CasinoGamePlayViewProps {
  game: CasinoGame;
  userId?: string | null;
  customImageUrl?: string;
  balance: number;
  isLoggedIn?: boolean;
  walletLedger?: WalletLedgerEntry[];
  onWalletDelta: (delta: number, label: string) => boolean;
  onBackToCasino: () => void;
  onOpenWallet?: () => void;
  onLogin?: () => void;
}

export const CasinoGamePlayView: React.FC<CasinoGamePlayViewProps> = ({
  game,
  userId = null,
  customImageUrl,
  balance,
  isLoggedIn = true,
  walletLedger = [],
  onWalletDelta,
  onBackToCasino,
  onOpenWallet,
  onLogin,
}) => {
  const [copiedShare, setCopiedShare] = useState(false);
  const [inPlayStake, setInPlayStake] = useState(0);
  const [casinoConfig, setCasinoConfig] = useState<CasinoPublicConfig>(() =>
    getCachedPublicCasinoConfig()
  );
  const handleOpenWallet = onOpenWallet || onLogin || (() => {});
  const handleLogin = onLogin || (() => {});
  const isPausedByAdmin = isGamePausedInConfig(casinoConfig, game.id);

  useEffect(() => {
    setInPlayStake(0);
  }, [game.id]);

  useEffect(() => {
    return subscribePublicCasinoConfig((cfg) => setCasinoConfig(cfg));
  }, []);

  const handleShareGame = async () => {
    const shareUrl = `${window.location.origin}${game.playPath}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${game.title} | SwariBet Casino`,
          text: `${game.provider} · RTP ${game.rtp}`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 2200);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Compact Game Toolbar */}
      <div className="sb-card rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5 sm:p-4 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToCasino}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] hover:bg-slate-100 dark:hover:bg-[#172A42] text-xs font-semibold text-slate-700 dark:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Casino
          </button>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            {game.title}
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleShareGame()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] hover:bg-slate-100 dark:hover:bg-[#172A42] text-xs font-semibold text-slate-700 dark:text-white cursor-pointer"
          >
            {copiedShare ? <Check className="w-3.5 h-3.5 text-[#A3F500]" /> : <Share2 className="w-3.5 h-3.5 text-[#00B8FF]" />}
            <span>{copiedShare ? 'Copied' : 'Share'}</span>
          </button>
        </div>
      </div>

      {isPausedByAdmin && (
        <div className="rounded-xl border border-[#FFB020]/40 bg-[#FFB020]/15 px-4 py-2.5 text-xs font-bold text-amber-700 dark:text-[#FFB020]">
          {game.title} is temporarily paused by Admin. New bets are disabled until resumed.
        </div>
      )}

      {/* Specialized Game Engine Router */}
      {game.engine === 'slot' && (
        <SlotMachineArena
          game={game}
          userId={userId}
          customImageUrl={customImageUrl}
          balance={balance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={onWalletDelta}
          onInPlayStakeChange={setInPlayStake}
          onOpenWallet={handleOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {game.engine === 'roulette' && (
        <RouletteArena
          game={game}
          userId={userId}
          customImageUrl={customImageUrl}
          balance={balance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={onWalletDelta}
          onInPlayStakeChange={setInPlayStake}
          onOpenWallet={handleOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {(game.engine === 'blackjack' || game.engine === 'baccarat') && (
        <CardTableArena
          game={game}
          userId={userId}
          customImageUrl={customImageUrl}
          balance={balance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={onWalletDelta}
          onInPlayStakeChange={setInPlayStake}
          onOpenWallet={handleOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {(game.engine === 'mines' ||
        game.engine === 'plinko' ||
        game.engine === 'wheel' ||
        game.engine === 'dice') && (
        <InstantGamesArena
          game={game}
          userId={userId}
          customImageUrl={customImageUrl}
          balance={balance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={onWalletDelta}
          onInPlayStakeChange={setInPlayStake}
          onOpenWallet={handleOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {game.engine === 'virtual' && (
        <VirtualMatchArena
          game={game}
          userId={userId}
          customImageUrl={customImageUrl}
          balance={balance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={onWalletDelta}
          onInPlayStakeChange={setInPlayStake}
          onOpenWallet={handleOpenWallet}
          onLogin={handleLogin}
        />
      )}
    </div>
  );
};
