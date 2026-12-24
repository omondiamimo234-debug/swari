import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, Coins, RefreshCw, Share2, ShieldCheck, Wallet } from 'lucide-react';
import {
  CasinoDemoWalletState,
  CasinoGame,
  CasinoPublicConfig,
  CasinoWalletMode,
  WalletLedgerEntry,
} from '../types/sportsbook';
import {
  getCachedDemoState,
  getCachedPublicCasinoConfig,
  isGamePausedInConfig,
  refillDemoWalletServer,
  sendDemoWalletDelta,
  subscribeDemoWallet,
  subscribePublicCasinoConfig,
} from '../utils/casinoControlClient';
import { CardTableArena } from './games/CardTableArena';
import { CoinFlipArena } from './games/CoinFlipArena';
import { HiLoArena } from './games/HiLoArena';
import { InstantGamesArena } from './games/InstantGamesArena';
import { KenoArena } from './games/KenoArena';
import { RouletteArena } from './games/RouletteArena';
import { ScratchCardArena } from './games/ScratchCardArena';
import { SlotMachineArena } from './games/SlotMachineArena';
import { VideoPokerArena } from './games/VideoPokerArena';
import { VirtualMatchArena } from './games/VirtualMatchArena';
import type { SupportTopic } from './SupportModal';

const WALLET_MODE_KEY = 'swaribet_casino_wallet_mode';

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
  onOpenSupport?: (topic: SupportTopic) => void;
}

export const CasinoGamePlayView: React.FC<CasinoGamePlayViewProps> = ({
  game,
  userId = null,
  customImageUrl,
  balance,
  isLoggedIn = true,
  onWalletDelta,
  onBackToCasino,
  onOpenWallet,
  onLogin,
  onOpenSupport,
}) => {
  const [copiedShare, setCopiedShare] = useState(false);
  const [inPlayStake, setInPlayStake] = useState(0);
  const [casinoConfig, setCasinoConfig] = useState<CasinoPublicConfig>(() =>
    getCachedPublicCasinoConfig()
  );
  const [demoWallet, setDemoWallet] = useState<CasinoDemoWalletState | null>(
    () => getCachedDemoState().wallet
  );
  const [localDemoBalance, setLocalDemoBalance] = useState<number>(
    () => getCachedDemoState().wallet?.balance ?? 10000
  );
  const [refillingDemo, setRefillingDemo] = useState(false);

  const [walletMode, setWalletMode] = useState<CasinoWalletMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.sessionStorage.getItem(WALLET_MODE_KEY);
      if (saved === 'demo' || saved === 'real') return saved;
    }
    return isLoggedIn && balance > 0 ? 'real' : 'demo';
  });

  const switchWalletMode = (mode: CasinoWalletMode) => {
    setWalletMode(mode);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(WALLET_MODE_KEY, mode);
    }
  };

  useEffect(() => {
    setInPlayStake(0);
  }, [game.id]);

  useEffect(() => {
    return subscribePublicCasinoConfig((cfg) => setCasinoConfig(cfg));
  }, []);

  useEffect(() => {
    return subscribeDemoWallet((w) => {
      if (w) {
        setDemoWallet(w);
        setLocalDemoBalance(w.balance);
      }
    });
  }, []);

  const handleLogin = onLogin || (() => {});
  const isPausedByAdmin = isGamePausedInConfig(casinoConfig, game.id);
  const effectiveBalance = walletMode === 'demo' ? localDemoBalance : balance;

  const handleRefillDemo = async () => {
    if (refillingDemo) return;
    setRefillingDemo(true);
    const res = await refillDemoWalletServer();
    if (res.ok && res.wallet) {
      setDemoWallet(res.wallet);
      setLocalDemoBalance(res.wallet.balance);
    }
    setRefillingDemo(false);
  };

  const handleEffectiveOpenWallet = () => {
    if (walletMode === 'demo') {
      void handleRefillDemo();
      return;
    }
    if (onOpenWallet) onOpenWallet();
    else handleLogin();
  };

  const handleEffectiveWalletDelta = useCallback(
    (delta: number, label: string): boolean => {
      if (walletMode === 'real') {
        return onWalletDelta(delta, label);
      }
      if (delta < 0 && localDemoBalance + delta < 0) {
        return false;
      }
      setLocalDemoBalance((prev) => Math.max(0, Math.round((prev + delta) * 100) / 100));
      void sendDemoWalletDelta({
        delta,
        gameId: game.id,
        gameTitle: game.title,
        engine: game.engine,
        label,
      });
      return true;
    },
    [walletMode, onWalletDelta, localDemoBalance, game.id, game.title, game.engine]
  );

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
      {/* Game Toolbar with Demo / Real KES Switcher */}
      <div className="sb-card rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5 sm:p-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToCasino}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] hover:bg-slate-100 dark:hover:bg-[#172A42] text-xs font-semibold text-slate-700 dark:text-white cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Casino
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight truncate">
                {game.title}
              </h1>
              {!isPausedByAdmin && (
                <span className="px-1.5 py-0.5 rounded bg-[#22C55E]/15 border border-[#22C55E]/40 text-[#22C55E] text-[9px] font-black uppercase inline-flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                  LIVE · BCLB 42098
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Wallet Mode Switcher */}
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-[#071426] border border-slate-200 dark:border-[#30445F] p-0.5">
            <button
              type="button"
              disabled={inPlayStake > 0}
              onClick={() => switchWalletMode('demo')}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                walletMode === 'demo'
                  ? 'bg-[#FFB020] text-[#071426]'
                  : 'text-slate-600 dark:text-[#AAB6C8]'
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              Demo ({localDemoBalance.toLocaleString()})
            </button>
            <button
              type="button"
              disabled={inPlayStake > 0}
              onClick={() => switchWalletMode('real')}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                walletMode === 'real'
                  ? 'bg-[#A3F500] text-[#071426]'
                  : 'text-slate-600 dark:text-[#AAB6C8]'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              Real Money ({balance.toLocaleString()} KES)
            </button>
          </div>

          {walletMode === 'demo' && (
            <button
              type="button"
              disabled={refillingDemo}
              onClick={() => void handleRefillDemo()}
              title="Reset demo balance to 10,000 DEMO in Neon PostgreSQL"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border border-[#FFB020]/40 bg-[#FFB020]/10 hover:bg-[#FFB020]/20 text-[11px] font-bold text-[#FFB020] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${refillingDemo ? 'animate-spin' : ''}`} />
              Refill Demo
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleShareGame()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] hover:bg-slate-100 dark:hover:bg-[#172A42] text-xs font-semibold text-slate-700 dark:text-white cursor-pointer"
          >
            {copiedShare ? (
              <Check className="w-3.5 h-3.5 text-[#A3F500]" />
            ) : (
              <Share2 className="w-3.5 h-3.5 text-[#00B8FF]" />
            )}
            <span>{copiedShare ? 'Copied' : 'Share'}</span>
          </button>
        </div>
      </div>

      {walletMode === 'demo' && (
        <div className="rounded-xl border border-[#FFB020]/40 bg-[#FFB020]/10 px-4 py-2.5 text-xs font-bold text-[#FFB020] flex flex-wrap items-center justify-between gap-2">
          <span>
            Demo Mode Active · Playing with practice chips (No withdrawals allowed on Demo balance)
          </span>
          <button
            type="button"
            disabled={inPlayStake > 0}
            onClick={() => switchWalletMode('real')}
            className="px-3 py-1 rounded-lg bg-[#A3F500] hover:bg-[#b5ff1f] text-[#071426] text-[11px] font-black cursor-pointer disabled:opacity-50"
          >
            Switch to Real Money
          </button>
        </div>
      )}

      {isPausedByAdmin && (
        <div className="rounded-xl border border-[#EF4444]/45 bg-[#EF4444]/15 px-4 py-3 text-xs font-bold text-[#EF4444] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{game.title} is currently disabled by Admin. New bets are blocked until re-enabled.</span>
        </div>
      )}

      {/* Specialized Game Engine Router (All 16 Game Types) */}
      {game.engine === 'slot' && (
        <SlotMachineArena
          game={game}
          userId={userId}
          customImageUrl={customImageUrl}
          walletMode={walletMode}
          balance={effectiveBalance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={handleEffectiveWalletDelta}
          onInPlayStakeChange={setInPlayStake}
          onOpenWallet={handleEffectiveOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {game.engine === 'roulette' && (
        <RouletteArena
          game={game}
          userId={userId}
          customImageUrl={customImageUrl}
          walletMode={walletMode}
          balance={effectiveBalance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={handleEffectiveWalletDelta}
          onInPlayStakeChange={setInPlayStake}
          onOpenWallet={handleEffectiveOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {(game.engine === 'blackjack' || game.engine === 'baccarat') && (
        <CardTableArena
          game={game}
          userId={userId}
          customImageUrl={customImageUrl}
          walletMode={walletMode}
          balance={effectiveBalance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={handleEffectiveWalletDelta}
          onInPlayStakeChange={setInPlayStake}
          onOpenWallet={handleEffectiveOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {(game.engine === 'mines' ||
        game.engine === 'plinko' ||
        game.engine === 'wheel' ||
        game.engine === 'dice' ||
        game.engine === 'limbo') && (
        <InstantGamesArena
          game={game}
          userId={userId}
          customImageUrl={customImageUrl}
          walletMode={walletMode}
          balance={effectiveBalance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={handleEffectiveWalletDelta}
          onInPlayStakeChange={setInPlayStake}
          onOpenWallet={handleEffectiveOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {game.engine === 'keno' && (
        <KenoArena
          game={game}
          walletMode={walletMode}
          balance={effectiveBalance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={handleEffectiveWalletDelta}
          onOpenWallet={handleEffectiveOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {game.engine === 'scratch' && (
        <ScratchCardArena
          game={game}
          walletMode={walletMode}
          balance={effectiveBalance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={handleEffectiveWalletDelta}
          onOpenWallet={handleEffectiveOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {game.engine === 'coinflip' && (
        <CoinFlipArena
          game={game}
          customImageUrl={customImageUrl}
          walletMode={walletMode}
          balance={effectiveBalance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={handleEffectiveWalletDelta}
          onOpenWallet={handleEffectiveOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {game.engine === 'hilo' && (
        <HiLoArena
          game={game}
          customImageUrl={customImageUrl}
          walletMode={walletMode}
          balance={effectiveBalance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={handleEffectiveWalletDelta}
          onOpenWallet={handleEffectiveOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {game.engine === 'videopoker' && (
        <VideoPokerArena
          game={game}
          customImageUrl={customImageUrl}
          walletMode={walletMode}
          balance={effectiveBalance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={handleEffectiveWalletDelta}
          onOpenWallet={handleEffectiveOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {game.engine === 'virtual' && (
        <VirtualMatchArena
          game={game}
          userId={userId}
          customImageUrl={customImageUrl}
          walletMode={walletMode}
          balance={effectiveBalance}
          isLoggedIn={isLoggedIn}
          isPaused={isPausedByAdmin}
          onWalletDelta={handleEffectiveWalletDelta}
          onInPlayStakeChange={setInPlayStake}
          onOpenWallet={handleEffectiveOpenWallet}
          onLogin={handleLogin}
        />
      )}

      {demoWallet && walletMode === 'demo' && (
        <div className="text-[11px] text-slate-500 dark:text-[#7B8FA8] flex flex-wrap items-center justify-between gap-2 px-1 font-mono">
          <span>
            Demo Player: {demoWallet.playerKey.slice(0, 16)} · Wagered: {demoWallet.totalWagered.toLocaleString()} DEMO · Won: {demoWallet.totalWon.toLocaleString()} DEMO
          </span>
          <span>Persisted in Neon PostgreSQL</span>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] px-3.5 py-2.5 text-[11px] text-slate-500 dark:text-[#AAB6C8] flex flex-wrap items-center justify-between gap-2">
        <span>
          Registered on SwariBet · Licensed and regulated by the Betting Control and Licensing Board of Kenya (<strong className="font-mono text-slate-900 dark:text-white">BCLB 42098</strong>). Play responsibly.
        </span>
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
    </div>
  );
};
