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

export interface CrashFreeBetItem {
  id: string;
  amount: number;
  gameId?: string;
  note?: string;
  source?: 'admin' | 'rain';
  createdAtMs: number;
}

interface CrashMenuModalProps {
  type: CrashMenuModalType;
  game: CasinoGame;
  walletLedger: WalletLedgerEntry[];
  freeBets?: CrashFreeBetItem[];
  onSelectFreeBet?: (voucher: CrashFreeBetItem) => void;
  onClose: () => void;
}

export const CrashMenuModal: React.FC<CrashMenuModalProps> = ({
  type,
  game,
  walletLedger,
  freeBets = [],
  onSelectFreeBet,
  onClose,
}) => {
  if (!type) return null;

  const titleMap: Record<Exclude<CrashMenuModalType, null>, { label: string; icon: React.ReactNode }> = {
    free_bets: { label: 'Free Bets', icon: <Star className="w-4 h-4 text-[#FFB020]" /> },
    history: { label: 'My Bet History', icon: <History className="w-4 h-4 text-[#A3F500]" /> },
    limits: { label: 'Game Limits', icon: <Banknote className="w-4 h-4 text-[#A3F500]" /> },
    how_to_play: { label: 'How To Play', icon: <HelpCircle className="w-4 h-4 text-[#00B8FF]" /> },
    rules: { label: 'Game Rules', icon: <FileText className="w-4 h-4 text-[#AAB6C8]" /> },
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071426]/80 backdrop-blur-sm p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] max-h-[85vh] flex flex-col rounded-2xl overflow-hidden border border-[#30445F] bg-[#101F33] text-white shadow-2xl"
      >
        <div className="flex items-center justify-between px-4 py-3 bg-[#14243A] border-b border-[#30445F]">
          <div className="flex items-center gap-2 text-sm font-bold">
            {meta.icon}
            <span>{meta.label}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full bg-[#172A42] hover:bg-[#30445F] flex items-center justify-center text-[#AAB6C8] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto text-sm text-[#AAB6C8] flex flex-col gap-3">
          {type === 'free_bets' && (
            freeBets.length === 0 ? (
              <div className="rounded-xl bg-[#071426] border border-[#30445F] p-5 text-center flex flex-col items-center gap-2">
                <Star className="w-8 h-8 text-[#FFB020]" />
                <div className="font-semibold text-white">No Active Free Bets</div>
                <p className="text-xs text-[#AAB6C8] leading-relaxed max-w-xs">
                  Promo free bets awarded to your SwariBet account or claimed from Free Bet Rain in chat will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="text-xs text-[#AAB6C8] flex items-center justify-between px-1">
                  <span>
                    <span className="font-bold text-[#FFB020]">{freeBets.length}</span> active free bet{freeBets.length === 1 ? '' : 's'}
                  </span>
                  <span className="font-mono text-[11px] text-[#AAB6C8]">
                    Total KES {freeBets.reduce((acc, f) => acc + f.amount, 0).toLocaleString()}
                  </span>
                </div>
                <div className="flex flex-col gap-2 max-h-72 overflow-y-auto">
                  {freeBets.map((fb) => (
                    <div
                      key={fb.id}
                      className="rounded-xl bg-[#071426] border border-[#FFB020]/35 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Star className="w-3.5 h-3.5 text-[#FFB020] shrink-0" />
                          <span className="font-mono font-extrabold text-sm text-white">
                            KES {fb.amount.toLocaleString()}
                          </span>
                          <span className="text-[10px] font-bold uppercase text-[#FFB020]">
                            {fb.source === 'rain' ? 'Rain' : 'Bonus'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate mt-0.5">
                          {fb.note || `Valid on ${game.title}`}
                        </div>
                      </div>
                      {onSelectFreeBet && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectFreeBet(fb);
                            onClose();
                          }}
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-[#A3F500] hover:bg-[#B7FF2E] text-[#071426] text-xs font-extrabold cursor-pointer"
                        >
                          Use Now
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )
          )}

          {type === 'history' && (
            gameHistory.length === 0 ? (
              <div className="rounded-xl bg-[#071426] border border-[#30445F] p-5 text-center text-xs text-[#AAB6C8]">
                No recent bets recorded for {game.title} yet. Place a bet and cash out before the crash to see your entries here.
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-[#30445F] rounded-xl bg-[#071426] border border-[#30445F] overflow-hidden">
                {gameHistory.slice(0, 30).map((entry) => {
                  const isWin = entry.delta >= 0;
                  return (
                    <div key={entry.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-white truncate">{entry.label}</div>
                        <div className="text-[11px] text-[#64748B]">{entry.timestamp}</div>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          isWin ? 'text-[#22C55E]' : 'text-[#AAB6C8]'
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
            <div className="flex flex-col divide-y divide-[#30445F] rounded-xl bg-[#071426] border border-[#30445F] text-xs">
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-[#AAB6C8]">Minimum bet (KES)</span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {game.minBet.toFixed(2)} KES
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-[#AAB6C8]">Maximum bet (KES)</span>
                <span className="font-mono font-bold text-white tabular-nums">50,000.00 KES</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-[#AAB6C8]">Maximum multiplier</span>
                <span className="font-mono font-bold text-[#A3F500] tabular-nums">
                  {game.maxMultiplier}
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-[#AAB6C8]">Maximum win per bet</span>
                <span className="font-mono font-bold text-[#A3F500] tabular-nums">
                  1,500,000.00 KES
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-[#AAB6C8]">Theoretical RTP</span>
                <span className="font-mono font-bold text-white tabular-nums">{game.rtp}</span>
              </div>
            </div>
          )}

          {type === 'how_to_play' && (
            <div className="flex flex-col gap-3 text-xs text-[#AAB6C8] leading-relaxed">
              <div className="rounded-xl bg-[#071426] border border-[#30445F] p-3.5">
                <div className="font-bold text-white mb-1">1. Place a Bet Before Takeoff</div>
                Use either panel to choose your KES stake (or set Auto Cash Out) and tap <span className="text-[#A3F500] font-semibold">Bet</span> before the round starts.
              </div>
              <div className="rounded-xl bg-[#071426] border border-[#30445F] p-3.5">
                <div className="font-bold text-white mb-1">2. Watch the Multiplier Rise</div>
                Your potential payout equals your stake multiplied by the live multiplier displayed in the center stage.
              </div>
              <div className="rounded-xl bg-[#071426] border border-[#30445F] p-3.5">
                <div className="font-bold text-white mb-1">3. Cash Out Before the Crash</div>
                Tap <span className="text-[#FFB020] font-semibold">Cash Out</span> before the round ends to lock your winnings directly into your SwariBet wallet.
              </div>
            </div>
          )}

          {type === 'rules' && (
            <ul className="flex flex-col gap-2 text-xs text-[#AAB6C8] leading-relaxed list-disc pl-4">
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
