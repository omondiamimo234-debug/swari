import React, { useEffect, useRef, useState } from 'react';
import { Layers, Play, RotateCcw, Shield, Volume2, VolumeX } from 'lucide-react';
import { CasinoGame, CasinoWalletMode } from '../../types/sportsbook';
import { casinoAudio, isCasinoMuted, setCasinoMuted } from '../../utils/casinoAudio';
import { logRealCasinoHistory, requestCasinoOutcome } from '../../utils/casinoControlClient';
import { readActiveGameState, writeActiveGameState } from '../../utils/walletPersistence';

interface CardTableArenaProps {
  game: CasinoGame;
  userId?: string | null;
  customImageUrl?: string;
  walletMode?: CasinoWalletMode;
  balance: number;
  isLoggedIn: boolean;
  isPaused?: boolean;
  onWalletDelta: (delta: number, label: string) => boolean;
  onInPlayStakeChange?: (stake: number) => void;
  onOpenWallet: () => void;
  onLogin: () => void;
}

type Suit = '♠' | '♥' | '♦' | '♣';
interface Card {
  rank: string;
  suit: Suit;
  value: number; // Blackjack value (A=11)
  baccValue: number; // Baccarat value (0-9)
  dtValue: number; // Dragon Tiger rank (A=1..K=13)
}

const SUITS: Suit[] = ['♠', '♥', '♦', '♣'];
const RANKS = [
  { rank: 'A', bj: 11, bacc: 1, dt: 1 },
  { rank: '2', bj: 2, bacc: 2, dt: 2 },
  { rank: '3', bj: 3, bacc: 3, dt: 3 },
  { rank: '4', bj: 4, bacc: 4, dt: 4 },
  { rank: '5', bj: 5, bacc: 5, dt: 5 },
  { rank: '6', bj: 6, bacc: 6, dt: 6 },
  { rank: '7', bj: 7, bacc: 7, dt: 7 },
  { rank: '8', bj: 8, bacc: 8, dt: 8 },
  { rank: '9', bj: 9, bacc: 9, dt: 9 },
  { rank: '10', bj: 10, bacc: 0, dt: 10 },
  { rank: 'J', bj: 10, bacc: 0, dt: 11 },
  { rank: 'Q', bj: 10, bacc: 0, dt: 12 },
  { rank: 'K', bj: 10, bacc: 0, dt: 13 },
];

function drawCard(): Card {
  const suit = SUITS[Math.floor(Math.random() * SUITS.length)];
  const r = RANKS[Math.floor(Math.random() * RANKS.length)];
  return { rank: r.rank, suit, value: r.bj, baccValue: r.bacc, dtValue: r.dt };
}

function calcBlackjackTotal(hand: Card[]): { total: number; soft: boolean } {
  let sum = hand.reduce((acc, c) => acc + c.value, 0);
  let aces = hand.filter((c) => c.rank === 'A').length;
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces -= 1;
  }
  return { total: sum, soft: aces > 0 };
}

function calcBaccaratScore(hand: Card[]): number {
  return hand.reduce((acc, c) => acc + c.baccValue, 0) % 10;
}

const PlayingCardView: React.FC<{ card?: Card; faceDown?: boolean }> = ({ card, faceDown }) => {
  if (faceDown || !card) {
    return (
      <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl border-2 border-amber-300/45 bg-gradient-to-br from-emerald-900 via-slate-900 to-emerald-950 shadow-[0_12px_24px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] flex items-center justify-center animate-card-3d-deal">
        <div className="w-10 h-16 rounded-lg border border-amber-300/30 bg-emerald-950/70 flex items-center justify-center">
          <Shield className="w-5 h-5 text-amber-300/80" />
        </div>
      </div>
    );
  }
  const isRed = card.suit === '♥' || card.suit === '♦';
  return (
    <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl border border-slate-200 bg-gradient-to-br from-white via-slate-50 to-slate-200 shadow-[0_14px_26px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,1)] p-1.5 sm:p-2 flex flex-col justify-between select-none animate-card-3d-deal">
      <div
        className={`text-xs sm:text-sm font-black leading-none flex items-center gap-0.5 ${
          isRed ? 'text-rose-600' : 'text-slate-900'
        }`}
      >
        <span>{card.rank}</span>
        <span>{card.suit}</span>
      </div>
      <div
        className={`text-2xl sm:text-3xl text-center leading-none ${
          isRed ? 'text-rose-600' : 'text-slate-900'
        }`}
      >
        {card.suit}
      </div>
      <div
        className={`text-xs sm:text-sm font-black leading-none flex items-center justify-end gap-0.5 rotate-180 ${
          isRed ? 'text-rose-600' : 'text-slate-900'
        }`}
      >
        <span>{card.rank}</span>
        <span>{card.suit}</span>
      </div>
    </div>
  );
};

interface TableVisualSkin {
  railBorder: string;
  feltBg: string;
  arcBorder: string;
  arcLabel: string;
  plaqueText: string;
  badgeColor: string;
  shoeAccent: string;
}

const TABLE_SKINS: Record<string, TableVisualSkin> = {
  'blackjack-nairobi': {
    railBorder: 'border-[#4A2511]',
    feltBg: 'radial-gradient(ellipse at 50% 20%, rgba(16,130,82,0.72) 0%, rgba(7,58,36,0.94) 68%, rgba(4,28,18,0.98) 100%)',
    arcBorder: 'border-amber-300/35',
    arcLabel: 'BLACKJACK PAYS 3 TO 2 · DEALER STANDS ON ALL 17 · NAIROBI VIP',
    plaqueText: 'text-amber-200',
    badgeColor: '#FFB020',
    shoeAccent: 'border-amber-400/45',
  },
  'single-deck-blackjack': {
    railBorder: 'border-[#271C19]',
    feltBg: 'radial-gradient(ellipse at 50% 20%, rgba(14,104,142,0.74) 0%, rgba(8,48,74,0.95) 68%, rgba(4,24,42,0.98) 100%)',
    arcBorder: 'border-sky-300/35',
    arcLabel: 'SINGLE DECK 21 · BLACKJACK PAYS 3 TO 2 · INSURANCE 2 TO 1',
    plaqueText: 'text-sky-200',
    badgeColor: '#38BDF8',
    shoeAccent: 'border-sky-400/50',
  },
  'european-21-blackjack': {
    railBorder: 'border-[#3E2414]',
    feltBg: 'radial-gradient(ellipse at 50% 20%, rgba(6,95,70,0.78) 0%, rgba(6,44,36,0.95) 70%, rgba(3,22,18,0.98) 100%)',
    arcBorder: 'border-emerald-300/40',
    arcLabel: 'EUROPEAN 21 · NO HOLE CARD · DEALER STANDS ON ALL 17',
    plaqueText: 'text-emerald-200',
    badgeColor: '#10B981',
    shoeAccent: 'border-emerald-400/45',
  },
  'speed-baccarat': {
    railBorder: 'border-[#451A1A]',
    feltBg: 'radial-gradient(ellipse at 50% 22%, rgba(136,19,55,0.68) 0%, rgba(62,12,28,0.94) 68%, rgba(28,5,14,0.98) 100%)',
    arcBorder: 'border-rose-300/35',
    arcLabel: 'SPEED BACCARAT · TIE PAYS 8 TO 1 · NATURAL 8 & 9 STANDS',
    plaqueText: 'text-amber-200',
    badgeColor: '#F43F5E',
    shoeAccent: 'border-rose-400/45',
  },
  'mini-punto-banco': {
    railBorder: 'border-[#2E1A47]',
    feltBg: 'radial-gradient(ellipse at 50% 22%, rgba(67,56,202,0.66) 0%, rgba(30,27,75,0.94) 68%, rgba(15,12,42,0.98) 100%)',
    arcBorder: 'border-amber-300/40',
    arcLabel: 'MINI PUNTO BANCO · PUNTO 1:1 · BANCO 0.95:1 · EGALITE 8:1',
    plaqueText: 'text-amber-200',
    badgeColor: '#A855F7',
    shoeAccent: 'border-indigo-400/45',
  },
  'dragon-tiger': {
    railBorder: 'border-[#451A03]',
    feltBg: 'radial-gradient(ellipse at 50% 22%, rgba(153,27,27,0.68) 0%, rgba(55,14,14,0.94) 68%, rgba(22,6,6,0.98) 100%)',
    arcBorder: 'border-amber-400/45',
    arcLabel: 'DRAGON VS TIGER · HIGH CARD WINS · TIE PAYS 11 TO 1',
    plaqueText: 'text-amber-300',
    badgeColor: '#EF4444',
    shoeAccent: 'border-amber-400/50',
  },
};

const ClayChipStack: React.FC<{ amount: number; unitLabel: string }> = ({ amount, unitLabel }) => (
  <div className="flex flex-col items-center gap-1 animate-chip-place select-none">
    <div className="relative w-12 h-12 rounded-full border-[4px] border-dashed border-amber-300 bg-gradient-to-br from-rose-600 via-rose-700 to-rose-900 shadow-[0_6px_0_#4c0519,0_10px_20px_rgba(0,0,0,0.65)] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border border-white/50 bg-[#071426]/85 flex flex-col items-center justify-center leading-none">
        <span className="font-mono text-[9px] font-black text-amber-300">{amount}</span>
        <span className="text-[6px] font-bold text-slate-300">{unitLabel}</span>
      </div>
    </div>
  </div>
);

interface PersistedBlackjackState {
  activeBet: number;
  bjPhase: 'player' | 'dealer';
  playerHand: Card[];
  dealerHand: Card[];
  targetWinner?: 'player' | 'dealer' | 'tie';
}

export const CardTableArena: React.FC<CardTableArenaProps> = ({
  game,
  userId = null,
  customImageUrl,
  walletMode = 'real',
  balance,
  isLoggedIn,
  isPaused = false,
  onWalletDelta,
  onInPlayStakeChange,
  onOpenWallet,
  onLogin,
}) => {
  const unitLabel = walletMode === 'demo' ? 'DEMO' : 'KSh';
  const stageBg = (customImageUrl || '').trim() || game.imageUrl;
  const isBlackjack = game.engine === 'blackjack';
  const isDragonTiger = game.themeKey === 'dragontiger';
  const tableSkin =
    TABLE_SKINS[game.id] ||
    TABLE_SKINS[isBlackjack ? 'blackjack-nairobi' : isDragonTiger ? 'dragon-tiger' : 'speed-baccarat'];

  const savedBj = isBlackjack
    ? readActiveGameState<PersistedBlackjackState>(userId, game.id)
    : null;

  const [stake, setStake] = useState<number>(Math.max(game.minBet, 50));
  const [activeBet, setActiveBet] = useState<number>(() =>
    savedBj?.activeBet ? savedBj.activeBet : 0
  );
  const [bjPhase, setBjPhase] = useState<'idle' | 'player' | 'dealer' | 'settled'>(() =>
    savedBj?.bjPhase ? savedBj.bjPhase : 'idle'
  );
  const [playerHand, setPlayerHand] = useState<Card[]>(() =>
    savedBj?.playerHand || []
  );
  const [dealerHand, setDealerHand] = useState<Card[]>(() =>
    savedBj?.dealerHand || []
  );
  const [hideHoleCard, setHideHoleCard] = useState(() =>
    savedBj?.bjPhase === 'dealer' ? false : true
  );

  // Baccarat / Dragon Tiger states
  const [baccPick, setBaccPick] = useState<'sideA' | 'sideB' | 'tie'>('sideA');
  const [sideAHand, setSideAHand] = useState<Card[]>([]);
  const [sideBHand, setSideBHand] = useState<Card[]>([]);
  const [baccDealing, setBaccDealing] = useState(false);

  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(
    () =>
      savedBj?.activeBet
        ? {
            type: 'info',
            text: `Resumed active hand (KSh ${savedBj.activeBet.toLocaleString()} staked). Hit or Stand to finish.`,
          }
        : null
  );
  const [muted, setMuted] = useState<boolean>(() => isCasinoMuted());
  const timersRef = useRef<number[]>([]);
  const mountedGameIdRef = useRef<string>(game.id);
  const bjTargetWinnerRef = useRef<'player' | 'dealer' | 'tie' | null>(
    savedBj?.targetWinner || null
  );
  const dealLockRef = useRef(false);

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    clearTimers();
    if (isBlackjack) {
      const restored = readActiveGameState<PersistedBlackjackState>(userId, game.id);
      if (restored && restored.activeBet > 0 && (restored.bjPhase === 'player' || restored.bjPhase === 'dealer')) {
        setActiveBet(restored.activeBet);
        setPlayerHand(restored.playerHand || []);
        setDealerHand(restored.dealerHand || []);
        setHideHoleCard(restored.bjPhase !== 'dealer');
        setBjPhase(restored.bjPhase);
        setStatusMsg({
          type: 'info',
          text: `Resumed active hand (KSh ${restored.activeBet.toLocaleString()} staked). Finish your hand.`,
        });
        if (restored.bjPhase === 'dealer' && mountedGameIdRef.current === game.id) {
          // Resume interrupted dealer turn safely
          const t = window.setTimeout(() => {
            runDealerTurn(restored.playerHand || [], restored.dealerHand || [], restored.activeBet);
          }, 250);
          timersRef.current.push(t);
        }
      } else {
        setBjPhase('idle');
        setPlayerHand([]);
        setDealerHand([]);
        setStatusMsg(null);
      }
    } else {
      setBjPhase('idle');
      setPlayerHand([]);
      setDealerHand([]);
      setStatusMsg(null);
    }
    mountedGameIdRef.current = game.id;
    setSideAHand([]);
    setSideBHand([]);
    setBaccDealing(false);
    return () => clearTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.id, isBlackjack, userId]);

  useEffect(() => {
    if (!isBlackjack) {
      onInPlayStakeChange?.(0);
      return;
    }
    if ((bjPhase === 'player' || bjPhase === 'dealer') && activeBet > 0) {
      writeActiveGameState<PersistedBlackjackState>(userId, game.id, {
        activeBet,
        bjPhase,
        playerHand,
        dealerHand,
        targetWinner: bjTargetWinnerRef.current || undefined,
      });
      onInPlayStakeChange?.(activeBet);
    } else {
      writeActiveGameState(userId, game.id, null);
      onInPlayStakeChange?.(0);
    }
  }, [isBlackjack, userId, game.id, bjPhase, activeBet, playerHand, dealerHand, onInPlayStakeChange]);

  const playerEval = calcBlackjackTotal(playerHand);
  const dealerVisibleHand = hideHoleCard ? dealerHand.slice(0, 1) : dealerHand;
  const dealerEval = calcBlackjackTotal(dealerVisibleHand);

  const makeCardForValue = (targetVal: number, mode: 'dt' | 'bacc'): Card => {
    const suit = SUITS[Math.floor(Math.random() * SUITS.length)];
    const matched = RANKS.filter((r) => (mode === 'dt' ? r.dt === targetVal : r.bacc === targetVal));
    const r = matched[Math.floor(Math.random() * matched.length)] || RANKS[0];
    return { rank: r.rank, suit, value: r.bj, baccValue: r.bacc, dtValue: r.dt };
  };

  const buildControlledBlackjackStart = (
    winner: 'player' | 'dealer' | 'tie'
  ): { pHand: Card[]; dHand: Card[] } => {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const pHand = [drawCard(), drawCard()];
      const dHand = [drawCard(), drawCard()];
      const pt = calcBlackjackTotal(pHand).total;
      const dt = calcBlackjackTotal(dHand).total;
      if (winner === 'player' && pt <= 20 && dt <= 20 && pt >= 12) {
        return { pHand, dHand };
      }
      if (winner === 'dealer' && pt <= 18 && dt >= 16) {
        return { pHand, dHand };
      }
      if (winner === 'tie' && pt <= 20 && dt <= 20) {
        return { pHand, dHand };
      }
    }
    return { pHand: [drawCard(), drawCard()], dHand: [drawCard(), drawCard()] };
  };

  const startBlackjackDeal = async () => {
    if (bjPhase === 'player' || bjPhase === 'dealer' || dealLockRef.current) return;
    if (isPaused) {
      setStatusMsg({ type: 'err', text: `${game.title} is temporarily paused by Admin.` });
      return;
    }
    if (walletMode === 'real' && !isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play Blackjack.' });
      onLogin();
      return;
    }
    if (balance < stake || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? `Insufficient Demo Chips (${balance.toLocaleString()} DEMO). Tap Refill Demo Chips.`
            : `Balance KSh ${balance.toLocaleString('en-KE')} is below stake KSh ${stake}. Deposit via M-Pesa.`,
      });
      return;
    }

    dealLockRef.current = true;
    const serverRes = await requestCasinoOutcome(game.id, { stake });
    dealLockRef.current = false;
    if (!serverRes.ok) {
      setStatusMsg({ type: 'err', text: serverRes.error || `${game.title} cannot deal right now.` });
      return;
    }

    const ok = onWalletDelta(-stake, `${game.title} Deal`);
    if (!ok) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? 'Insufficient Demo Chips. Tap Refill Demo Chips.'
            : 'Insufficient wallet balance. Deposit via M-Pesa.',
      });
      return;
    }

    const targetWinner: 'player' | 'dealer' | 'tie' =
      serverRes.outcome?.winner === 'player' || serverRes.outcome?.winner === 'tie'
        ? serverRes.outcome.winner
        : 'dealer';
    bjTargetWinnerRef.current = targetWinner;

    clearTimers();
    casinoAudio.cardFlip();
    const { pHand, dHand } = buildControlledBlackjackStart(targetWinner);
    setActiveBet(stake);
    setPlayerHand(pHand);
    setDealerHand(dHand);
    setHideHoleCard(true);
    setStatusMsg(null);

    const pTotal = calcBlackjackTotal(pHand).total;
    const dTotal = calcBlackjackTotal(dHand).total;

    if (pTotal === 21) {
      setHideHoleCard(false);
      setBjPhase('settled');
      if (dTotal === 21) {
        onWalletDelta(stake, `${game.title} Push`);
        setStatusMsg({ type: 'info', text: `Both hit Blackjack! Push — ${unitLabel} ${stake} returned.` });
        if (walletMode === 'real') {
          void logRealCasinoHistory({
            gameId: game.id,
            gameTitle: game.title,
            engine: game.engine,
            stake,
            payout: stake,
            multiplier: 1,
            outcomeSummary: 'Blackjack Push (21 vs 21)',
          });
        }
      } else {
        const win = Math.round(stake * 2.5);
        onWalletDelta(win, `${game.title} Blackjack 3:2`);
        casinoAudio.win(true);
        setStatusMsg({ type: 'ok', text: `BLACKJACK 21! Paid 3:2 · Won ${unitLabel} ${win.toLocaleString()}!` });
        if (walletMode === 'real') {
          void logRealCasinoHistory({
            gameId: game.id,
            gameTitle: game.title,
            engine: game.engine,
            stake,
            payout: win,
            multiplier: 2.5,
            outcomeSummary: 'Natural Blackjack 21 (3:2)',
          });
        }
      }
      return;
    }

    setBjPhase('player');
  };

  const runDealerTurn = (finalPlayerHand: Card[], currentDealerHand: Card[], betAmt: number) => {
    setBjPhase('dealer');
    setHideHoleCard(false);
    casinoAudio.cardFlip();

    const pTotal = calcBlackjackTotal(finalPlayerHand).total;
    const workingDealer = [...currentDealerHand];

    const targetWinner = bjTargetWinnerRef.current;

    const stepDealer = () => {
      const dEval = calcBlackjackTotal(workingDealer);
      if (dEval.total < 17) {
        const t = window.setTimeout(() => {
          workingDealer.push(drawCard());
          setDealerHand([...workingDealer]);
          casinoAudio.cardFlip();
          stepDealer();
        }, 480);
        timersRef.current.push(t);
      } else {
        const t = window.setTimeout(() => {
          // Align final dealer score subtly with server-predetermined round outcome
          let finalDealer = [...workingDealer];
          if (targetWinner && pTotal <= 21) {
            const dNow = calcBlackjackTotal(finalDealer).total;
            const naturalWinner: 'player' | 'dealer' | 'tie' =
              dNow > 21 || pTotal > dNow ? 'player' : pTotal === dNow ? 'tie' : 'dealer';
            if (naturalWinner !== targetWinner) {
              for (let k = 0; k < 25; k += 1) {
                const c1 = drawCard();
                const c2 = drawCard();
                const cand = [c1, c2];
                let ct = calcBlackjackTotal(cand).total;
                while (ct < 17) {
                  cand.push(drawCard());
                  ct = calcBlackjackTotal(cand).total;
                }
                const candWinner: 'player' | 'dealer' | 'tie' =
                  ct > 21 || pTotal > ct ? 'player' : pTotal === ct ? 'tie' : 'dealer';
                if (candWinner === targetWinner) {
                  finalDealer = cand;
                  setDealerHand(finalDealer);
                  break;
                }
              }
            }
          }
          bjTargetWinnerRef.current = null;
          setBjPhase('settled');
          const dFinal = calcBlackjackTotal(finalDealer).total;
          if (dFinal > 21 || pTotal > dFinal) {
            const win = Math.round(betAmt * 2);
            onWalletDelta(win, `${game.title} Win`);
            casinoAudio.win();
            setStatusMsg({
              type: 'ok',
              text: `${dFinal > 21 ? `Dealer Busts (${dFinal})!` : `You win ${pTotal} vs ${dFinal}!`} Won ${unitLabel} ${win.toLocaleString()}`,
            });
            if (walletMode === 'real') {
              void logRealCasinoHistory({
                gameId: game.id,
                gameTitle: game.title,
                engine: game.engine,
                stake: betAmt,
                payout: win,
                multiplier: 2,
                outcomeSummary: `Blackjack Win (${pTotal} vs ${dFinal})`,
              });
            }
          } else if (pTotal === dFinal) {
            onWalletDelta(betAmt, `${game.title} Push`);
            setStatusMsg({
              type: 'info',
              text: `Push (${pTotal} vs ${dFinal}) · ${unitLabel} ${betAmt.toLocaleString()} returned.`,
            });
            if (walletMode === 'real') {
              void logRealCasinoHistory({
                gameId: game.id,
                gameTitle: game.title,
                engine: game.engine,
                stake: betAmt,
                payout: betAmt,
                multiplier: 1,
                outcomeSummary: `Blackjack Push (${pTotal} vs ${dFinal})`,
              });
            }
          } else {
            casinoAudio.lose();
            setStatusMsg({
              type: 'info',
              text: `Dealer wins ${dFinal} vs ${pTotal}. Deal next hand.`,
            });
            if (walletMode === 'real') {
              void logRealCasinoHistory({
                gameId: game.id,
                gameTitle: game.title,
                engine: game.engine,
                stake: betAmt,
                payout: 0,
                multiplier: 0,
                outcomeSummary: `Dealer Wins (${dFinal} vs ${pTotal})`,
              });
            }
          }
        }, 350);
        timersRef.current.push(t);
      }
    };

    stepDealer();
  };

  const handleHit = () => {
    if (bjPhase !== 'player') return;
    casinoAudio.cardFlip();
    const nextHand = [...playerHand, drawCard()];
    setPlayerHand(nextHand);
    const { total } = calcBlackjackTotal(nextHand);
    if (total > 21) {
      setHideHoleCard(false);
      setBjPhase('settled');
      casinoAudio.lose();
      setStatusMsg({ type: 'info', text: `Bust (${total})! House takes this hand.` });
    } else if (total === 21) {
      runDealerTurn(nextHand, dealerHand, activeBet);
    }
  };

  const handleStand = () => {
    if (bjPhase !== 'player') return;
    runDealerTurn(playerHand, dealerHand, activeBet);
  };

  const handleDouble = () => {
    if (bjPhase !== 'player' || playerHand.length !== 2) return;
    if (balance < activeBet) {
      setStatusMsg({
        type: 'err',
        text: `Need KSh ${activeBet.toLocaleString()} more to Double Down.`,
      });
      return;
    }
    const ok = onWalletDelta(-activeBet, `${game.title} Double Down`);
    if (!ok) return;

    const doubledBet = activeBet * 2;
    setActiveBet(doubledBet);
    casinoAudio.cardFlip();
    const nextHand = [...playerHand, drawCard()];
    setPlayerHand(nextHand);
    const { total } = calcBlackjackTotal(nextHand);
    if (total > 21) {
      setHideHoleCard(false);
      setBjPhase('settled');
      casinoAudio.lose();
      setStatusMsg({ type: 'info', text: `Double Down Bust (${total})!` });
    } else {
      runDealerTurn(nextHand, dealerHand, doubledBet);
    }
  };

  // Baccarat & Dragon Tiger round
  const dealBaccaratOrDT = async () => {
    if (baccDealing || dealLockRef.current) return;
    if (isPaused) {
      setStatusMsg({ type: 'err', text: `${game.title} is temporarily paused by Admin.` });
      return;
    }
    if (walletMode === 'real' && !isLoggedIn) {
      setStatusMsg({ type: 'err', text: `Sign in and deposit via M-Pesa to play ${game.title}.` });
      onLogin();
      return;
    }
    if (balance < stake || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? `Insufficient Demo Chips (${balance.toLocaleString()} DEMO). Tap Refill Demo Chips.`
            : `Balance KSh ${balance.toLocaleString('en-KE')} is below stake KSh ${stake}. Deposit via M-Pesa.`,
      });
      return;
    }

    dealLockRef.current = true;
    const serverRes = await requestCasinoOutcome(game.id, { stake, pick: baccPick });
    dealLockRef.current = false;
    if (!serverRes.ok) {
      setStatusMsg({ type: 'err', text: serverRes.error || `${game.title} cannot deal right now.` });
      return;
    }

    const ok = onWalletDelta(-stake, `${game.title} Wager`);
    if (!ok) return;

    const serverWinner: 'player' | 'dealer' | 'tie' =
      serverRes.outcome?.winner === 'player' || serverRes.outcome?.winner === 'tie'
        ? serverRes.outcome.winner
        : 'dealer';
    // Desired winner side relative to player's pick (Admin 'player' = user wins, 'dealer' = house wins, 'tie' = draw)
    const desiredSide: 'sideA' | 'sideB' | 'tie' =
      serverWinner === 'tie'
        ? 'tie'
        : serverWinner === 'player'
        ? baccPick === 'tie'
          ? 'tie'
          : baccPick
        : baccPick === 'sideA'
        ? 'sideB'
        : 'sideA';

    clearTimers();
    setBaccDealing(true);
    setSideAHand([]);
    setSideBHand([]);
    setStatusMsg(null);

    if (isDragonTiger) {
      let dRank = 8;
      let tRank = 8;
      if (desiredSide === 'sideA') {
        dRank = 7 + Math.floor(Math.random() * 7);
        tRank = 1 + Math.floor(Math.random() * (dRank - 1));
      } else if (desiredSide === 'sideB') {
        tRank = 7 + Math.floor(Math.random() * 7);
        dRank = 1 + Math.floor(Math.random() * (tRank - 1));
      } else {
        dRank = 2 + Math.floor(Math.random() * 11);
        tRank = dRank;
      }
      const dCard = makeCardForValue(dRank, 'dt');
      const tCard = makeCardForValue(tRank, 'dt');
      setSideAHand([dCard]);
      casinoAudio.cardFlip();

      const tid = window.setTimeout(() => {
        setSideBHand([tCard]);
        casinoAudio.cardFlip();
        setBaccDealing(false);

        const winner: 'sideA' | 'sideB' | 'tie' =
          dCard.dtValue > tCard.dtValue
            ? 'sideA'
            : tCard.dtValue > dCard.dtValue
            ? 'sideB'
            : 'tie';

        if (winner === baccPick) {
          const mult = winner === 'tie' ? 12 : 2;
          const win = Math.round(stake * mult);
          onWalletDelta(win, `${game.title} Win`);
          casinoAudio.win(winner === 'tie');
          setStatusMsg({
            type: 'ok',
            text: `${winner === 'sideA' ? 'DRAGON' : winner === 'sideB' ? 'TIGER' : 'TIE'} wins! Paid ${unitLabel} ${win.toLocaleString()}`,
          });
        } else if (winner === 'tie' && baccPick !== 'tie') {
          const refund = Math.round(stake * 0.5);
          onWalletDelta(refund, `${game.title} Tie Half Return`);
          setStatusMsg({
            type: 'info',
            text: `Tie (${dCard.rank} vs ${tCard.rank}) · 50% stake returned (${unitLabel} ${refund}).`,
          });
        } else {
          casinoAudio.lose();
          setStatusMsg({
            type: 'info',
            text: `${winner === 'sideA' ? 'Dragon' : 'Tiger'} won (${dCard.rank} vs ${tCard.rank}).`,
          });
        }
      }, 550);
      timersRef.current.push(tid);
      return;
    }

    // Authentic Baccarat deal aligned to server-resolved side outcome
    let p: Card[] = [drawCard(), drawCard()];
    let b: Card[] = [drawCard(), drawCard()];
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const candP = [drawCard(), drawCard()];
      const candB = [drawCard(), drawCard()];
      const ps = calcBaccaratScore(candP);
      const bs = calcBaccaratScore(candB);
      const w = ps > bs ? 'sideA' : bs > ps ? 'sideB' : 'tie';
      if (w === desiredSide && (ps >= 8 || bs >= 8 || attempt > 25)) {
        p = candP;
        b = candB;
        break;
      }
      if (w === desiredSide) {
        p = candP;
        b = candB;
      }
    }
    setSideAHand([p[0]]);
    casinoAudio.cardFlip();

    const t1 = window.setTimeout(() => {
      setSideBHand([b[0]]);
      casinoAudio.cardFlip();
    }, 260);
    const t2 = window.setTimeout(() => {
      setSideAHand([...p]);
      casinoAudio.cardFlip();
    }, 520);
    const t3 = window.setTimeout(() => {
      setSideBHand([...b]);
      casinoAudio.cardFlip();

      let pScore = calcBaccaratScore(p);
      let bScore = calcBaccaratScore(b);
      const finalP = [...p];
      const finalB = [...b];

      if (pScore < 8 && bScore < 8) {
        let pThird: Card | null = null;
        if (pScore <= 5) {
          pThird = drawCard();
          finalP.push(pThird);
        }
        if (!pThird) {
          if (bScore <= 5) finalB.push(drawCard());
        } else {
          const tv = pThird.baccValue;
          if (
            bScore <= 2 ||
            (bScore === 3 && tv !== 8) ||
            (bScore === 4 && tv >= 2 && tv <= 7) ||
            (bScore === 5 && tv >= 4 && tv <= 7) ||
            (bScore === 6 && (tv === 6 || tv === 7))
          ) {
            finalB.push(drawCard());
          }
        }
      }

      const finish = () => {
        setSideAHand(finalP);
        setSideBHand(finalB);
        setBaccDealing(false);
        pScore = calcBaccaratScore(finalP);
        bScore = calcBaccaratScore(finalB);

        const winner: 'sideA' | 'sideB' | 'tie' =
          pScore > bScore ? 'sideA' : bScore > pScore ? 'sideB' : 'tie';

        if (winner === baccPick) {
          const mult = winner === 'tie' ? 9 : winner === 'sideB' ? 1.95 : 2;
          const win = Math.round(stake * mult);
          onWalletDelta(win, `${game.title} Win`);
          casinoAudio.win(winner === 'tie');
          setStatusMsg({
            type: 'ok',
            text: `${winner === 'sideA' ? 'Player' : winner === 'sideB' ? 'Banker' : 'Tie'} (${pScore}-${bScore}) · Won ${unitLabel} ${win.toLocaleString()}!`,
          });
          if (walletMode === 'real') {
            void logRealCasinoHistory({
              gameId: game.id,
              gameTitle: game.title,
              engine: game.engine,
              stake,
              payout: win,
              multiplier: mult,
              outcomeSummary: `Baccarat ${winner.toUpperCase()} (${pScore}-${bScore})`,
            });
          }
        } else if (winner === 'tie' && baccPick !== 'tie') {
          onWalletDelta(stake, `${game.title} Tie Push`);
          setStatusMsg({ type: 'info', text: `Tie ${pScore}-${bScore} · Stake ${unitLabel} ${stake} returned.` });
        } else {
          casinoAudio.lose();
          setStatusMsg({
            type: 'info',
            text: `${winner === 'sideA' ? 'Player' : 'Banker'} won ${pScore}-${bScore}.`,
          });
          if (walletMode === 'real') {
            void logRealCasinoHistory({
              gameId: game.id,
              gameTitle: game.title,
              engine: game.engine,
              stake,
              payout: 0,
              multiplier: 0,
              outcomeSummary: `Baccarat ${winner.toUpperCase()} (${pScore}-${bScore})`,
            });
          }
        }
      };

      if (finalP.length > 2 || finalB.length > 2) {
        const t4 = window.setTimeout(() => {
          casinoAudio.cardFlip();
          finish();
        }, 420);
        timersRef.current.push(t4);
      } else {
        finish();
      }
    }, 780);
    timersRef.current.push(t1, t2, t3);
  };

  const toggleMute = () => {
    const next = !muted;
    setCasinoMuted(next);
    setMuted(next);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#30445F] bg-gradient-to-br from-[#14243A] via-[#071426] to-[#101F33] p-4 sm:p-6 shadow-2xl">
      {/* Living Casino Studio Backdrop */}
      {stageBg && (
        <img
          src={stageBg}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none animate-cinema-kenburns"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-gradient-to-br from-[#071426]/90 via-[#071426]/80 to-[#071426]/94"
      />
      <div
        aria-hidden="true"
        className="absolute inset-y-0 -left-1/3 w-1/2 pointer-events-none bg-gradient-to-r from-transparent via-[#A3F500]/10 to-transparent animate-cinema-sheen"
      />

      <div className="relative z-10 flex flex-col gap-5">
      {/* Table Top Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <Layers className="w-5 h-5 text-[#FFB020]" />
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white leading-none">{game.title}</h2>
            <div className="text-[11px] text-[#AAB6C8] mt-1">
              {isBlackjack
                ? 'Blackjack pays 3:2 · Dealer stands on all 17s · Instant KES settlement'
                : isDragonTiger
                ? 'Dragon vs Tiger 1:1 · Tie 11:1 · High card wins (K high, A low)'
                : 'Player 1:1 · Banker 0.95:1 · Tie 8:1 · Classic 9-point rules'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
          className="p-2 rounded-lg bg-[#101F33] border border-[#30445F] text-white cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Realistic Casino Felt Play Surface with Mahogany/Leather Rail, Chip Rack & Card Shoe */}
      {isBlackjack ? (
        <div
          className={`relative rounded-[28px] border-[10px] ${tableSkin.railBorder} shadow-[0_24px_48px_rgba(0,0,0,0.75),inset_0_0_0_2px_rgba(255,215,128,0.22)] overflow-hidden`}
        >
          <div
            style={{ background: tableSkin.feltBg }}
            className="relative p-5 sm:p-8 flex flex-col items-center gap-5 shadow-[inset_0_0_60px_rgba(0,0,0,0.72)]"
          >
            {/* Overhead Studio Felt Chandelier Sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 -left-1/4 w-1/2 bg-gradient-to-r from-transparent via-white/5 to-transparent animate-felt-shimmer"
            />

            {/* Top Table Hardware: Chip Bank Rack & Acrylic Dealer Shoe */}
            <div className="w-full flex items-start justify-between gap-3">
              <div className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/45 border border-white/15 shadow-inner">
                {['bg-rose-600', 'bg-sky-600', 'bg-emerald-600', 'bg-amber-500', 'bg-slate-800'].map((c, idx) => (
                  <span
                    key={idx}
                    className={`w-4 h-4 rounded-full border-2 border-dashed border-white/70 ${c} shadow`}
                  />
                ))}
                <span className="ml-1.5 text-[9px] font-mono uppercase tracking-wider text-amber-200/80">
                  VIP Bank
                </span>
              </div>

              {/* Dealer Zone */}
              <div className="flex-1 flex flex-col items-center gap-2">
                <div className="px-3 py-0.5 rounded-full bg-black/35 border border-white/10 text-xs font-bold uppercase tracking-wider text-emerald-100">
                  Dealer {dealerHand.length > 0 ? `· ${dealerEval.total}` : ''}
                </div>
                <div className="flex items-center justify-center gap-2.5 min-h-[112px]">
                  {dealerHand.length === 0 ? (
                    <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl border-2 border-dashed border-white/25 bg-black/15 flex items-center justify-center text-xs text-white/55">
                      Dealer
                    </div>
                  ) : (
                    dealerHand.map((card, i) => (
                      <PlayingCardView key={i} card={card} faceDown={i === 1 && hideHoleCard} />
                    ))
                  )}
                </div>
              </div>

              {/* Realistic Acrylic Card Shoe */}
              <div
                className={`hidden sm:flex flex-col items-center justify-center px-3 py-2 rounded-lg bg-slate-950/70 border ${tableSkin.shoeAccent} shadow-lg -rotate-6`}
              >
                <div className="w-10 h-14 rounded border border-white/30 bg-gradient-to-br from-slate-700 to-slate-900 shadow-inner flex items-center justify-center">
                  <Shield className="w-4 h-4 text-amber-300/80" />
                </div>
                <span className="text-[8px] font-mono uppercase text-slate-300 mt-1">Shoe</span>
              </div>
            </div>

            {/* Curved Printed Felt Rule Arc Plaque */}
            <div
              className={`w-full max-w-xl rounded-[999px] border ${tableSkin.arcBorder} bg-black/25 px-4 py-1.5 text-center text-[10px] sm:text-[11px] font-black tracking-[0.16em] uppercase ${tableSkin.plaqueText} shadow-inner`}
            >
              {tableSkin.arcLabel}
            </div>

            {/* Player Betting Spot + Active Clay Chip Stack */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-5 w-full">
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center justify-center gap-2.5 min-h-[112px]">
                  {playerHand.length === 0 ? (
                    <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl border-2 border-dashed border-white/25 bg-black/15 flex items-center justify-center text-xs text-white/55">
                      Your Hand
                    </div>
                  ) : (
                    playerHand.map((card, i) => <PlayingCardView key={i} card={card} />)
                  )}
                </div>
                <div className="px-3 py-0.5 rounded-full bg-black/35 border border-white/10 text-xs font-bold uppercase tracking-wider text-white">
                  Your Hand{' '}
                  {playerHand.length > 0
                    ? `· ${playerEval.total}${playerEval.soft ? ' (Soft)' : ''}`
                    : ''}
                </div>
              </div>

              {/* Painted Felt Betting Circle with Interactive Chip Stack */}
              <div className="flex flex-col items-center gap-1">
                <div className="w-20 h-20 rounded-full border-2 border-dashed border-amber-300/60 bg-black/25 shadow-[inset_0_0_16px_rgba(0,0,0,0.65)] flex items-center justify-center">
                  <ClayChipStack
                    amount={bjPhase === 'player' || bjPhase === 'dealer' ? activeBet : stake}
                    unitLabel={unitLabel}
                  />
                </div>
                <span className="text-[9px] font-mono uppercase tracking-wider text-amber-200/80">
                  {bjPhase === 'player' || bjPhase === 'dealer' ? 'Active Bet' : 'Bet Box'}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`relative rounded-[28px] border-[10px] ${tableSkin.railBorder} shadow-[0_24px_48px_rgba(0,0,0,0.75),inset_0_0_0_2px_rgba(255,215,128,0.22)] overflow-hidden`}
        >
          <div
            style={{ background: tableSkin.feltBg }}
            className="relative p-5 sm:p-7 flex flex-col gap-5 shadow-[inset_0_0_60px_rgba(0,0,0,0.72)]"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 -left-1/4 w-1/2 bg-gradient-to-r from-transparent via-white/5 to-transparent animate-felt-shimmer"
            />

            <div
              className={`w-full max-w-xl mx-auto rounded-full border ${tableSkin.arcBorder} bg-black/25 px-4 py-1 text-center text-[10px] font-black tracking-[0.16em] uppercase ${tableSkin.plaqueText}`}
            >
              {tableSkin.arcLabel}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-sky-300/20 bg-black/20 p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  {isDragonTiger ? 'DRAGON' : 'PLAYER'}{' '}
                  {sideAHand.length > 0
                    ? `· ${isDragonTiger ? sideAHand[0].rank : calcBaccaratScore(sideAHand)}`
                    : ''}
                </div>
                <div className="flex items-center justify-center gap-2 min-h-[112px]">
                  {sideAHand.length === 0 ? (
                    <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl border-2 border-dashed border-sky-400/35 bg-black/15 flex items-center justify-center text-xs text-sky-200/55">
                      {isDragonTiger ? 'Dragon' : 'Player'}
                    </div>
                  ) : (
                    sideAHand.map((c, i) => <PlayingCardView key={i} card={c} />)
                  )}
                </div>
              </div>

              <div className="flex flex-col items-center gap-2 rounded-2xl border border-rose-300/20 bg-black/20 p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-rose-300">
                  {isDragonTiger ? 'TIGER' : 'BANKER'}{' '}
                  {sideBHand.length > 0
                    ? `· ${isDragonTiger ? sideBHand[0].rank : calcBaccaratScore(sideBHand)}`
                    : ''}
                </div>
                <div className="flex items-center justify-center gap-2 min-h-[112px]">
                  {sideBHand.length === 0 ? (
                    <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl border-2 border-dashed border-rose-400/35 bg-black/15 flex items-center justify-center text-xs text-rose-200/55">
                      {isDragonTiger ? 'Tiger' : 'Banker'}
                    </div>
                  ) : (
                    sideBHand.map((c, i) => <PlayingCardView key={i} card={c} />)
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 max-w-lg mx-auto w-full">
              {(
                [
                  {
                    id: 'sideA',
                    label: isDragonTiger ? 'Dragon (1:1)' : 'Player (1:1)',
                    activeCls: 'bg-[#00B8FF] border-[#00B8FF] text-[#071426] shadow-lg shadow-[#00B8FF]/25',
                  },
                  {
                    id: 'tie',
                    label: isDragonTiger ? 'Tie (11:1)' : 'Tie (8:1)',
                    activeCls: 'bg-[#A3F500] border-[#A3F500] text-[#071426] shadow-lg shadow-[#A3F500]/25',
                  },
                  {
                    id: 'sideB',
                    label: isDragonTiger ? 'Tiger (1:1)' : 'Banker (0.95:1)',
                    activeCls: 'bg-[#FFB020] border-[#FFB020] text-[#071426] shadow-lg shadow-[#FFB020]/25',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={baccDealing}
                  onClick={() => {
                    casinoAudio.chip();
                    setBaccPick(opt.id);
                  }}
                  className={`relative py-3 px-2 rounded-xl border-2 text-xs font-extrabold cursor-pointer disabled:opacity-60 transition-transform active:scale-95 ${
                    baccPick === opt.id
                      ? opt.activeCls
                      : 'bg-black/45 border-white/20 text-[#AAB6C8] hover:border-[#A3F500]/60'
                  }`}
                >
                  {opt.label}
                  {baccPick === opt.id && (
                    <span className="ml-1.5 inline-flex w-4 h-4 rounded-full bg-[#071426] text-amber-300 text-[9px] font-black items-center justify-center animate-chip-place">
                      ●
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {statusMsg && (
        <div
          className={`px-3.5 py-2.5 rounded-lg text-xs font-bold flex flex-wrap items-center gap-2 ${
            statusMsg.type === 'err'
              ? 'bg-[#EF4444]/20 border border-[#EF4444]/40 text-white'
              : statusMsg.type === 'ok'
              ? 'bg-[#22C55E]/20 border border-[#22C55E]/45 text-white'
              : 'bg-[#14243A] border border-[#30445F] text-[#AAB6C8]'
          }`}
        >
          <span>{statusMsg.text}</span>
          {statusMsg.type === 'err' && (
            <button
              type="button"
              onClick={onOpenWallet}
              className="px-2.5 py-1 rounded bg-[#A3F500] hover:bg-[#B7FF2E] text-[#071426] text-[11px] font-extrabold cursor-pointer"
            >
              {walletMode === 'demo' ? 'Refill Demo Chips' : 'Deposit M-Pesa'}
            </button>
          )}
        </div>
      )}

      {/* Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#30445F]">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs text-[#AAB6C8] font-semibold mr-1">Bet ({unitLabel}):</span>
          {[50, 100, 250, 500, 1000].map((amt) => (
            <button
              key={amt}
              type="button"
              disabled={bjPhase === 'player' || bjPhase === 'dealer' || baccDealing}
              onClick={() => {
                casinoAudio.chip();
                setStake(amt);
              }}
              className={`px-3 py-1.5 min-h-[44px] rounded-lg font-mono text-xs font-bold border cursor-pointer disabled:opacity-50 ${
                stake === amt
                  ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                  : 'bg-[#071426] border-[#30445F] text-white'
              }`}
            >
              {amt}
            </button>
          ))}
        </div>

        {isBlackjack ? (
          bjPhase === 'player' ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleHit}
                className="px-5 py-2.5 min-h-[44px] rounded-xl sb-btn-lime text-sm font-black cursor-pointer"
              >
                HIT
              </button>
              <button
                type="button"
                onClick={handleStand}
                className="px-5 py-2.5 min-h-[44px] rounded-xl sb-btn-amber text-sm font-black cursor-pointer"
              >
                STAND
              </button>
              {playerHand.length === 2 && (
                <button
                  type="button"
                  onClick={handleDouble}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl sb-btn-blue text-sm font-black cursor-pointer"
                >
                  DOUBLE (2x)
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              disabled={bjPhase === 'dealer' || isPaused}
              onClick={() => void startBlackjackDeal()}
              className="px-7 py-2.5 min-h-[44px] rounded-xl sb-btn-lime disabled:opacity-60 text-sm font-black inline-flex items-center gap-2 cursor-pointer"
            >
              {bjPhase === 'settled' ? (
                <>
                  <RotateCcw className="w-4 h-4" />
                  New Hand · {unitLabel} {stake}
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  Deal Hand · {unitLabel} {stake}
                </>
              )}
            </button>
          )
        ) : (
          <button
            type="button"
            disabled={baccDealing || isPaused}
            onClick={() => void dealBaccaratOrDT()}
            className="px-7 py-2.5 min-h-[44px] rounded-xl sb-btn-lime disabled:opacity-60 text-sm font-black inline-flex items-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            {baccDealing ? 'Dealing...' : `Deal · ${unitLabel} ${stake}`}
          </button>
        )}
      </div>
      </div>
    </div>
  );
};
