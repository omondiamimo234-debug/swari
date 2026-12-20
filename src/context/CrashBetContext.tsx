import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CASINO_GAMES } from '../data/sportsbookData';
import { casinoAudio } from '../utils/casinoAudio';
import { playCrashCashout } from '../utils/crashAudio';
import { subscribePublicCasinoConfig } from '../utils/casinoControlClient';
import {
  getCrashRoundSnapshot,
  getRoundCrashPointStatus,
  pollServerCrashState,
  syncServerClock,
} from '../utils/crashScheduleEngine';

export interface CrashPanelState {
  stake: number;
  placedRoundKey: string | null;
  queuedFromRoundKey: string | null;
  queuedForNextRound: boolean;
  cashedOutAt: number | null;
  lastWinAmount: number | null;
  autoCashOut: boolean;
  autoTarget: number;
}

export interface GamePanelsPair {
  panel1: CrashPanelState;
  panel2: CrashPanelState;
}

function defaultPair(minBet: number): GamePanelsPair {
  return {
    panel1: {
      stake: Math.max(minBet, 100),
      placedRoundKey: null,
      queuedFromRoundKey: null,
      queuedForNextRound: false,
      cashedOutAt: null,
      lastWinAmount: null,
      autoCashOut: false,
      autoTarget: 2.0,
    },
    panel2: {
      stake: Math.max(minBet, 200),
      placedRoundKey: null,
      queuedFromRoundKey: null,
      queuedForNextRound: false,
      cashedOutAt: null,
      lastWinAmount: null,
      autoCashOut: true,
      autoTarget: 1.75,
    },
  };
}

const CRASH_STORAGE_PREFIX = 'swaribet_crash_panels_v1_';

function readStoredPanels(userId: string | null): Record<string, GamePanelsPair> {
  if (!userId || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${CRASH_STORAGE_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, GamePanelsPair>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStoredPanels(userId: string | null, data: Record<string, GamePanelsPair>): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${CRASH_STORAGE_PREFIX}${userId}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function nextRoundKeyFor(roundKey: string): string | null {
  const parts = String(roundKey || '').split(':');
  if (parts.length !== 3) return null;
  const [gameId, dayStr, roundStr] = parts;
  const day = Number(dayStr);
  const idx = Number(roundStr);
  if (!gameId || !Number.isInteger(day) || !Number.isInteger(idx)) return null;
  return `${gameId}:${day}:${idx + 1}`;
}

interface CrashBetContextValue {
  panelsByGame: Record<string, GamePanelsPair>;
  totalInPlayStake: number;
  getGameInPlayStake: (gameId: string) => number;
  getPanels: (gameId: string, minBet: number) => GamePanelsPair;
  updatePanel: (
    gameId: string,
    minBet: number,
    which: 1 | 2,
    updater: (prev: CrashPanelState) => CrashPanelState
  ) => void;
  placeOrCashout: (
    gameId: string,
    gameTitle: string,
    minBet: number,
    which: 1 | 2,
    balance: number,
    isLoggedIn: boolean,
    onWalletDelta: (delta: number, label: string) => boolean
  ) => string | null;
  tickAutoSettlement: (
    gameId: string,
    gameTitle: string,
    onWalletDelta: (delta: number, label: string) => boolean
  ) => string | null;
}

const CrashBetContext = createContext<CrashBetContextValue | null>(null);

export const CrashBetProvider: React.FC<{
  children: React.ReactNode;
  userId?: string | null;
  walletReady?: boolean;
  onWalletDelta: (delta: number, label: string) => boolean;
}> = ({ children, userId = null, walletReady = true, onWalletDelta }) => {
  const [panelsByGame, setPanelsByGame] = useState<Record<string, GamePanelsPair>>(() =>
    readStoredPanels(userId)
  );
  const panelsRef = useRef(panelsByGame);
  panelsRef.current = panelsByGame;

  const userIdRef = useRef<string | null>(userId);
  userIdRef.current = userId;

  const walletDeltaRef = useRef(onWalletDelta);
  walletDeltaRef.current = onWalletDelta;

  useEffect(() => {
    syncServerClock();
    const unsub = subscribePublicCasinoConfig(() => {});
    const onControlUpdate = () => {
      const entries = Object.keys(panelsRef.current);
      for (const gid of entries) {
        void pollServerCrashState(gid);
      }
    };
    window.addEventListener('swaribet:casino-control-updated', onControlUpdate);
    return () => {
      unsub();
      window.removeEventListener('swaribet:casino-control-updated', onControlUpdate);
    };
  }, []);

  // Hydrate persisted active Crash rounds when userId loads/changes across refresh
  useEffect(() => {
    const loaded = readStoredPanels(userId);
    panelsRef.current = loaded;
    setPanelsByGame(loaded);
  }, [userId]);

  // Persist Crash panels immediately on any state change
  useEffect(() => {
    writeStoredPanels(userId, panelsByGame);
  }, [userId, panelsByGame]);

  const getPanels = useCallback((gameId: string, minBet: number): GamePanelsPair => {
    return panelsRef.current[gameId] || defaultPair(minBet);
  }, []);

  const updatePanel = useCallback(
    (
      gameId: string,
      minBet: number,
      which: 1 | 2,
      updater: (prev: CrashPanelState) => CrashPanelState
    ) => {
      setPanelsByGame((prev) => {
        const curPair = prev[gameId] || defaultPair(minBet);
        const key = which === 1 ? 'panel1' : 'panel2';
        const nextPair = {
          ...curPair,
          [key]: updater(curPair[key]),
        };
        const next = { ...prev, [gameId]: nextPair };
        panelsRef.current = next;
        writeStoredPanels(userIdRef.current, next);
        return next;
      });
    },
    []
  );

  const settleSingleGame = useCallback(
    (
      gameId: string,
      gameTitle: string,
      walletFn: (delta: number, label: string) => boolean
    ): string | null => {
      if (!walletReady) return null;
      const pair = panelsRef.current[gameId];
      if (!pair) return null;

      const snap = getCrashRoundSnapshot(gameId);
      let changed = false;
      let toastMsg: string | null = null;

      const processPanel = (p: CrashPanelState): CrashPanelState => {
        // 1. Promote queued next-round bet once the round advances
        if (p.queuedForNextRound && p.queuedFromRoundKey && snap.roundKey !== p.queuedFromRoundKey) {
          const expectedNextKey = nextRoundKeyFor(p.queuedFromRoundKey);
          // If the queued round has already come AND gone while offline/refreshing, check auto-cashout on that round
          if (expectedNextKey && snap.roundKey !== expectedNextKey) {
            const verify = getRoundCrashPointStatus(expectedNextKey);
            if (verify.status === 'pending') {
              return p;
            }
            if (p.autoCashOut && verify.crashPoint !== null && verify.crashPoint >= p.autoTarget) {
              const safeMult = Math.max(1.01, Number(p.autoTarget.toFixed(2)));
              const payout = Math.round(p.stake * safeMult);
              const ok = walletFn(payout, `${gameTitle} Cashout (${safeMult.toFixed(2)}x)`);
              if (ok) {
                changed = true;
                toastMsg = `${gameTitle}: Cashed out KSh ${payout.toLocaleString()} at ${safeMult.toFixed(2)}x`;
                return {
                  ...p,
                  placedRoundKey: null,
                  queuedFromRoundKey: null,
                  queuedForNextRound: false,
                  cashedOutAt: safeMult,
                  lastWinAmount: payout,
                };
              }
            }
            changed = true;
            return {
              ...p,
              placedRoundKey: null,
              queuedFromRoundKey: null,
              queuedForNextRound: false,
            };
          }

          changed = true;
          return {
            ...p,
            placedRoundKey: snap.roundKey,
            queuedFromRoundKey: null,
            queuedForNextRound: false,
            cashedOutAt: null,
            lastWinAmount: null,
          };
        }

        if (!p.placedRoundKey) return p;

        // 2. Check Auto Cash Out while active in same round
        if (p.placedRoundKey === snap.roundKey && p.cashedOutAt === null && p.autoCashOut) {
          const hitWhileFlying =
            snap.source === 'server' &&
            snap.phase === 'flying' &&
            snap.multiplier >= p.autoTarget;
          const hitBeforeCrash =
            snap.phase === 'crashed' &&
            snap.crashPoint !== null &&
            snap.crashPoint >= p.autoTarget;
          if (hitWhileFlying || hitBeforeCrash) {
            const safeMult = Math.max(1.01, Number(p.autoTarget.toFixed(2)));
            const payout = Math.round(p.stake * safeMult);
            const ok = walletFn(payout, `${gameTitle} Cashout (${safeMult.toFixed(2)}x)`);
            if (ok) {
              changed = true;
              playCrashCashout(gameId, safeMult >= 4);
              toastMsg = `${gameTitle}: Cashed out KSh ${payout.toLocaleString()} at ${safeMult.toFixed(2)}x`;
              return {
                ...p,
                cashedOutAt: safeMult,
                lastWinAmount: payout,
                placedRoundKey: snap.phase === 'crashed' ? null : p.placedRoundKey,
              };
            }
          }
        }

        // 3. If user refreshed after round ended while away, honor missed auto-cashout via server verification
        if (p.placedRoundKey !== snap.roundKey) {
          if (p.cashedOutAt === null && p.autoCashOut) {
            const verify = getRoundCrashPointStatus(p.placedRoundKey);
            if (verify.status === 'pending') {
              return p;
            }
            if (verify.crashPoint !== null && verify.crashPoint >= p.autoTarget) {
              const safeMult = Math.max(1.01, Number(p.autoTarget.toFixed(2)));
              const payout = Math.round(p.stake * safeMult);
              const ok = walletFn(payout, `${gameTitle} Cashout (${safeMult.toFixed(2)}x)`);
              if (ok) {
                changed = true;
                toastMsg = `${gameTitle}: Cashed out KSh ${payout.toLocaleString()} at ${safeMult.toFixed(2)}x`;
                return {
                  ...p,
                  cashedOutAt: safeMult,
                  lastWinAmount: payout,
                  placedRoundKey: null,
                };
              }
            }
          }
          changed = true;
          return {
            ...p,
            placedRoundKey: null,
          };
        }

        // 4. Clear active bet after current round crashes
        if (p.placedRoundKey === snap.roundKey && snap.phase === 'crashed') {
          changed = true;
          return {
            ...p,
            placedRoundKey: null,
          };
        }

        return p;
      };

      const next1 = processPanel(pair.panel1);
      const next2 = processPanel(pair.panel2);

      if (changed) {
        setPanelsByGame((prev) => {
          const updated = {
            ...prev,
            [gameId]: { panel1: next1, panel2: next2 },
          };
          panelsRef.current = updated;
          writeStoredPanels(userIdRef.current, updated);
          return updated;
        });
      }

      return toastMsg;
    },
    [walletReady]
  );

  // Global background heartbeat so bets placed on any crash game auto-cashout & settle even while viewing another game
  useEffect(() => {
    if (!walletReady) return;
    let tickCounter = 0;
    const id = window.setInterval(() => {
      tickCounter += 1;
      const entries = Object.keys(panelsRef.current);
      if (entries.length === 0) return;
      for (const gid of entries) {
        const pair = panelsRef.current[gid];
        const hasOpen =
          pair &&
          ((pair.panel1.placedRoundKey && pair.panel1.cashedOutAt === null) ||
            pair.panel1.queuedForNextRound ||
            (pair.panel2.placedRoundKey && pair.panel2.cashedOutAt === null) ||
            pair.panel2.queuedForNextRound);
        if (hasOpen && tickCounter % 8 === 0) {
          void pollServerCrashState(gid);
        }
        const g = CASINO_GAMES.find((item) => item.id === gid);
        settleSingleGame(gid, g?.title || gid, walletDeltaRef.current);
      }
    }, 180);
    return () => window.clearInterval(id);
  }, [settleSingleGame, walletReady]);

  const placeOrCashout = useCallback(
    (
      gameId: string,
      gameTitle: string,
      minBet: number,
      which: 1 | 2,
      balance: number,
      isLoggedIn: boolean,
      walletFn: (delta: number, label: string) => boolean
    ): string | null => {
      const snap = getCrashRoundSnapshot(gameId);
      const pair = panelsRef.current[gameId] || defaultPair(minBet);
      const p = which === 1 ? pair.panel1 : pair.panel2;
      const isActiveThisRound = p.placedRoundKey === snap.roundKey;

      // 1. Active in flight & not cashed out -> Cash Out immediately at live global multiplier
      if (snap.phase === 'flying' && isActiveThisRound && p.cashedOutAt === null) {
        const safeMult = Math.max(1.01, Number(snap.multiplier.toFixed(2)));
        const payout = Math.round(p.stake * safeMult);
        // Synchronous guard before wallet delta
        updatePanel(gameId, minBet, which, (prev) => ({
          ...prev,
          cashedOutAt: safeMult,
          lastWinAmount: payout,
        }));
        const ok = walletFn(payout, `${gameTitle} Cashout (${safeMult.toFixed(2)}x)`);
        if (!ok) {
          updatePanel(gameId, minBet, which, (prev) => ({
            ...prev,
            cashedOutAt: null,
            lastWinAmount: null,
          }));
          return 'Sign in to collect real cashout winnings.';
        }
        playCrashCashout(gameId, safeMult >= 4);
        return `Cashed out KSh ${payout.toLocaleString()} at ${safeMult.toFixed(2)}x`;
      }

      // 2. While waiting before takeoff -> place or cancel current-round bet
      if (snap.phase === 'waiting') {
        if (isActiveThisRound) {
          walletFn(p.stake, `${gameTitle} Bet Cancelled`);
          updatePanel(gameId, minBet, which, (prev) => ({
            ...prev,
            placedRoundKey: null,
            lastWinAmount: null,
          }));
          return null;
        }
        if (snap.paused) {
          return `${gameTitle} is temporarily paused by Admin.`;
        }
        if (p.stake < minBet) {
          return `Minimum ${gameTitle} stake is KSh ${minBet}.`;
        }
        if (!isLoggedIn) {
          walletFn(-p.stake, `${gameTitle} Bet (Panel ${which})`);
          return 'Sign in and deposit via M-Pesa to play with real money.';
        }
        if (balance < p.stake || balance <= 0) {
          return `Balance: KSh ${balance <= 0 ? '0' : balance.toLocaleString('en-KE')} · Insufficient wallet balance. Deposit via M-Pesa to play.`;
        }
        const ok = walletFn(-p.stake, `${gameTitle} Bet (Panel ${which})`);
        if (ok) {
          casinoAudio.chip();
          updatePanel(gameId, minBet, which, (prev) => ({
            ...prev,
            placedRoundKey: snap.roundKey,
            cashedOutAt: null,
            lastWinAmount: null,
            queuedForNextRound: false,
            queuedFromRoundKey: null,
          }));
        }
        return null;
      }

      // 3. While flying (with no open ticket) or crashed -> queue/cancel for next round
      if (p.queuedForNextRound) {
        walletFn(p.stake, `${gameTitle} Next-Round Bet Cancelled`);
        updatePanel(gameId, minBet, which, (prev) => ({
          ...prev,
          queuedForNextRound: false,
          queuedFromRoundKey: null,
        }));
        return null;
      }
      if (snap.paused) {
        return `${gameTitle} is temporarily paused by Admin.`;
      }
      if (p.stake < minBet) {
        return `Minimum ${gameTitle} stake is KSh ${minBet}.`;
      }
      if (!isLoggedIn) {
        walletFn(-p.stake, `${gameTitle} Next Round (Panel ${which})`);
        return 'Sign in and deposit via M-Pesa to play with real money.';
      }
      if (balance < p.stake || balance <= 0) {
        return `Balance: KSh ${balance <= 0 ? '0' : balance.toLocaleString('en-KE')} · Insufficient wallet balance. Deposit via M-Pesa to play.`;
      }
      const ok = walletFn(-p.stake, `${gameTitle} Next Round (Panel ${which})`);
      if (ok) {
        casinoAudio.chip();
        updatePanel(gameId, minBet, which, (prev) => ({
          ...prev,
          queuedForNextRound: true,
          queuedFromRoundKey: snap.roundKey,
        }));
        return `Bet KSh ${p.stake.toLocaleString()} queued for next round.`;
      }
      return null;
    },
    [updatePanel]
  );

  const getGameInPlayStake = useCallback(
    (gameId: string): number => {
      const pair = panelsByGame[gameId];
      if (!pair) return 0;
      let sum = 0;
      for (const p of [pair.panel1, pair.panel2]) {
        const isLiveBet = Boolean(p.placedRoundKey && p.cashedOutAt === null);
        if (isLiveBet || p.queuedForNextRound) {
          sum += p.stake;
        }
      }
      return sum;
    },
    [panelsByGame]
  );

  const totalInPlayStake = useMemo(() => {
    let total = 0;
    for (const pair of Object.values(panelsByGame)) {
      for (const p of [pair.panel1, pair.panel2]) {
        const isLiveBet = Boolean(p.placedRoundKey && p.cashedOutAt === null);
        if (isLiveBet || p.queuedForNextRound) {
          total += p.stake;
        }
      }
    }
    return total;
  }, [panelsByGame]);

  return (
    <CrashBetContext.Provider
      value={{
        panelsByGame,
        totalInPlayStake,
        getGameInPlayStake,
        getPanels,
        updatePanel,
        placeOrCashout,
        tickAutoSettlement: settleSingleGame,
      }}
    >
      {children}
    </CrashBetContext.Provider>
  );
};

export function useCrashBets(): CrashBetContextValue | null {
  return useContext(CrashBetContext);
}
