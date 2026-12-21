import React from 'react';
import { Banknote, FileText, HelpCircle, History, Star, X } from 'lucide-react';
import { CasinoGame, WalletLedgerEntry } from '../../types/sportsbook';

export type CrashMenuModalType =
  | 'free_bets'
  | 'history'
  | 'limits'
  | 'how_to_play'
  | 'rules'
  | null;

interface CrashMenuModalProps {
  type: CrashMenuModalType;
  game: CasinoGame;
  walletLedger: WalletLedgerEntry[];
  onClose: () => void;
}

export const CrashMenuModal: React.FC<CrashMenuModalProps> = ({
  type,
  game,
  walletLedger,
  onClose,
}) => {
  if (!type) return null;

  const titleMap: Record<Exclude<CrashMenuModalType, null>, { label: string; icon: React.ReactNode }> = {
    free_bets: { label: 'Free Bets', icon: <Star className="w-4 h-4 text-amber-400" /> },
    history: { label: 'My Bet History', icon: <History className="w-4 h-4 text-emerald-400" /> },
    limits: { label: 'Game Limits', icon: <Banknote className="w-4 h-4 text-emerald-400" /> },
    how_to_play: { label: 'How To Play', icon: <HelpCircle className="w-4 h-4 text-sky-400" /> },
    rules: { label: 'Game Rules', icon: <FileText className="w-4 h-4 text-slate-300" /> },
  };

  const gameHistory = walletLedger.filter((entry) =>
    (entry.label || '').toLowerCase().includes(game.title.toLowerCase()) ||
    (entry.label || '').toLowerCase().includes(game.id.toLowerCase())
  );

  const meta = titleMap[type];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={meta.label}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] max-h-[85vh] flex flex-col rounded-2xl overflow-hidden border border-[#32353B] bg-[#1B1D21] text-white shadow-2xl"
      >
        <div className="flex items-center justify-between px-4 py-3 bg-[#15171A] border-b border-[#2B2E34]">
          <div className="flex items-center gap-2 text-sm font-bold">
            {meta.icon}
            <span>{meta.label}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto text-sm text-slate-200 flex flex-col gap-3">
          {type === 'free_bets' && (
            <div className="rounded-xl bg-[#121417] border border-[#2A2D33] p-5 text-center flex flex-col items-center gap-2">
              <Star className="w-8 h-8 text-amber-400/70" />
              <div className="font-semibold text-white">No Active Free Bets</div>
              <p className="text-xs text-slate-400 leading-relaxed max-w-xs">
                Promo free bets awarded to your SwariBet account for {game.title} will appear here automatically.
              </p>
            </div>
          )}

          {type === 'history' && (
            gameHistory.length === 0 ? (
              <div className="rounded-xl bg-[#121417] border border-[#2A2D33] p-5 text-center text-xs text-slate-400">
                No recent bets recorded for {game.title} yet. Place a bet and cash out before the crash to see your entries here.
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-[#2A2D33] rounded-xl bg-[#121417] border border-[#2A2D33] overflow-hidden">
                {gameHistory.slice(0, 30).map((entry) => {
                  const isWin = entry.delta >= 0;
                  return (
                    <div key={entry.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-white truncate">{entry.label}</div>
                        <div className="text-[11px] text-slate-400">{entry.timestamp}</div>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          isWin ? 'text-[#4ADE80]' : 'text-slate-300'
                        }`}
                      >
                        {isWin ? '+' : ''}
                        {entry.delta.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{' '}
                        KES
                      </span>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {type === 'limits' && (
            <div className="flex flex-col divide-y divide-[#2A2D33] rounded-xl bg-[#121417] border border-[#2A2D33] text-xs">
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-slate-400">Minimum bet (KES)</span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {game.minBet.toFixed(2)} KES
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-slate-400">Maximum bet (KES)</span>
                <span className="font-mono font-bold text-white tabular-nums">50,000.00 KES</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-slate-400">Maximum multiplier</span>
                <span className="font-mono font-bold text-[#4ADE80] tabular-nums">
                  {game.maxMultiplier}
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-slate-400">Maximum win per bet</span>
                <span className="font-mono font-bold text-[#4ADE80] tabular-nums">
                  1,500,000.00 KES
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-slate-400">Theoretical RTP</span>
                <span className="font-mono font-bold text-white tabular-nums">{game.rtp}</span>
              </div>
            </div>
          )}

          {type === 'how_to_play' && (
            <div className="flex flex-col gap-3 text-xs text-slate-300 leading-relaxed">
              <div className="rounded-xl bg-[#121417] border border-[#2A2D33] p-3.5">
                <div className="font-bold text-white mb-1">1. Place a Bet Before Takeoff</div>
                Use either panel to choose your KES stake (or set Auto Cash Out) and tap <span className="text-[#4ADE80] font-semibold">Bet</span> before the round starts.
              </div>
              <div className="rounded-xl bg-[#121417] border border-[#2A2D33] p-3.5">
                <div className="font-bold text-white mb-1">2. Watch the Multiplier Rise</div>
                Your potential payout equals your stake multiplied by the live multiplier displayed in the center stage.
              </div>
              <div className="rounded-xl bg-[#121417] border border-[#2A2D33] p-3.5">
                <div className="font-bold text-white mb-1">3. Cash Out Before the Crash</div>
                Tap <span className="text-amber-400 font-semibold">Cash Out</span> before the round ends to lock your winnings directly into your SwariBet wallet.
              </div>
            </div>
          )}

          {type === 'rules' && (
            <ul className="flex flex-col gap-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
              <li>Each round multiplier starts at 1.00× and climbs until the cryptographically determined crash point.</li>
              <li>You may place up to two independent bets simultaneously on the same round.</li>
              <li>Auto Cash Out settles automatically when the live multiplier reaches or passes your chosen target before the crash.</li>
              <li>Rounds use Provably Fair SHA-512 verification — click any past multiplier pill or Provably Fair Settings to inspect seeds.</li>
              <li>If a round ends before you cash out, the active stake for that panel is lost. Play responsibly (18+).</li>
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
