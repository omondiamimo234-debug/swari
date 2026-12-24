import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CASINO_GAMES } from '../data/sportsbookData';
import { CasinoWalletMode } from '../types/sportsbook';
import { casinoAudio } from '../utils/casinoAudio';
import { playCrashCashout } from '../utils/crashAudio';
import {
  publishCrashLiveBet,
  publishCrashLiveBetCancel,
  publishCrashLiveCashout,
  sendDemoWalletDelta,
  subscribePublicCasinoConfig,
} from '../utils/casinoControlClient';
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
  autoPlay?: boolean;
  autoPlayRoundsTotal?: number | null; // null = continuous (∞)
  autoPlayRoundsRemaining?: number | null;
  autoPlayWalletMode?: CasinoWalletMode;
  lastAutoPlacedRoundKey?: string | null;
  walletMode?: CasinoWalletMode;
  freeBetVoucherId?: string | null;
  freeBetAmount?: number | null;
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
      autoPlay: false,
      autoPlayRoundsTotal: 10,
      autoPlayRoundsRemaining: null,
      lastAutoPlacedRoundKey: null,
    },
    panel2: {
      stake: Math.max(minBet, 200),
      placedRoundKey: null,
      queuedFromRoundKey: null,
      queuedForNextRound: false,
      cashedOutAt: null,
      lastWinAmount: null,
      autoCashOut: false,
      autoTarget: 2.0,
      autoPlay: false,
      autoPlayRoundsTotal: 10,
      autoPlayRoundsRemaining: null,
      lastAutoPlacedRoundKey: null,
    },
  };
}

const CRASH_STORAGE_PREFIX = 'swaribet_crash_panels_v2_';

function sanitizeLoadedPanel(p: Partial<CrashPanelState> | undefined, minStake: number): CrashPanelState {
  return {
    stake: Math.max(minStake, Number(p?.stake) || minStake),
    placedRoundKey: typeof p?.placedRoundKey === 'string' ? p.placedRoundKey : null,
    queuedFromRoundKey: typeof p?.queuedFromRoundKey === 'string' ? p.queuedFromRoundKey : null,
    queuedForNextRound: Boolean(p?.queuedForNextRound),
    cashedOutAt: typeof p?.cashedOutAt === 'number' ? p.cashedOutAt : null,
    lastWinAmount: typeof p?.lastWinAmount === 'number' ? p.lastWinAmount : null,
    autoCashOut: Boolean(p?.autoCashOut),
    autoTarget: Math.max(1.01, Math.min(30000, Number(p?.autoTarget) || 2.0)),
    // Always disable Auto Play across fresh browser reload for safety
    autoPlay: false,
    autoPlayRoundsTotal:
      p?.autoPlayRoundsTotal === null || (typeof p?.autoPlayRoundsTotal === 'number' && p.autoPlayRoundsTotal > 0)
        ? p.autoPlayRoundsTotal
        : 10,
    autoPlayRoundsRemaining: null,
    lastAutoPlacedRoundKey: null,
    walletMode: p?.walletMode === 'demo' ? 'demo' : p?.walletMode === 'real' ? 'real' : undefined,
    freeBetVoucherId: typeof p?.freeBetVoucherId === 'string' ? p.freeBetVoucherId : null,
    freeBetAmount: typeof p?.freeBetAmount === 'number' ? p.freeBetAmount : null,
  };
}

function readStoredPanels(userId: string | null): Record<string, GamePanelsPair> {
  if (!userId || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${CRASH_STORAGE_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, GamePanelsPair>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, GamePanelsPair> = {};
    for (const [gid, pair] of Object.entries(parsed)) {
      if (pair && typeof pair === 'object') {
        out[gid] = {
          panel1: sanitizeLoadedPanel(pair.panel1, 100),
          panel2: sanitizeLoadedPanel(pair.panel2, 200),
        };
      }
    }
    return out;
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

export interface AutoPlayTickContext {
  minBet: number;
  realBalance: number;
  demoBalance: number;
  isLoggedIn: boolean;
  walletMode: CasinoWalletMode;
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
    onWalletDelta: (delta: number, label: string) => boolean,
    intent?: 'cashout' | 'place' | 'cancel',
    walletMode?: CasinoWalletMode
  ) => string | null;
  placeFreeBet: (
    gameId: string,
    gameTitle: string,
    minBet: number,
    which: 1 | 2,
    voucherId: string,
    amount: number
  ) => string | null;
  tickAutoSettlement: (
    gameId: string,
    gameTitle: string,
    onWalletDelta: (delta: number, label: string) => boolean,
    onDemoWalletDelta?: (delta: number, label: string, multiplier?: number) => boolean,
    autoPlayCtx?: AutoPlayTickContext
  ) => string | null;
}

const CrashBetContext = createContext<CrashBetContextValue | null>(null);

export const CrashBetProvider: React.FC<{
  children: React.ReactNode;
  userId?: string | null;
  walletReady?: boolean;
  onWalletDelta: (delta: number, label: string) => boolean;
  onLossSettled?: (stake: number, betId: string, reason: string) => void;
}> = ({ children, userId = null, walletReady = true, onWalletDelta, onLossSettled }) => {
  const [panelsByGame, setPanelsByGame] = useState<Record<string, GamePanelsPair>>(() =>
    readStoredPanels(userId)
  );
  const panelsRef = useRef(panelsByGame);
  panelsRef.current = panelsByGame;

  const userIdRef = useRef<string | null>(userId);
  userIdRef.current = userId;

  const walletDeltaRef = useRef(onWalletDelta);
  walletDeltaRef.current = onWalletDelta;

  const lossSettledRef = useRef(onLossSettled);
  lossSettledRef.current = onLossSettled;

  const lastPlaceTapRef = useRef<Map<string, number>>(new Map());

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

  useEffect(() => {
    const loaded = readStoredPanels(userId);
    panelsRef.current = loaded;
    setPanelsByGame(loaded);
  }, [userId]);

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
      walletFn: (delta: number, label: string) => boolean,
      demoWalletFn?: (delta: number, label: string, multiplier?: number) => boolean,
      autoPlayCtx?: AutoPlayTickContext
    ): string | null => {
      if (!walletReady) return null;
      const pair = panelsRef.current[gameId];
      if (!pair) return null;

      const snap = getCrashRoundSnapshot(gameId);
      let changed = false;
      let toastMsg: string | null = null;

      const applyPanelWallet = (
        p: CrashPanelState,
        delta: number,
        label: string,
        mult?: number,
        explicitMode?: CasinoWalletMode
      ): boolean => {
        const mode = explicitMode || p.walletMode || 'real';
        if (mode === 'demo') {
          if (demoWalletFn) return demoWalletFn(delta, label, mult);
          void sendDemoWalletDelta({
            delta,
            gameId,
            gameTitle,
            engine: 'crash',
            label,
            multiplier: mult,
          });
          return true;
        }
        return walletFn(delta, label);
      };

      const formatPayoutToast = (p: CrashPanelState, payout: number, mult: number) =>
        p.walletMode === 'demo'
          ? `${gameTitle} (Demo): Cashed out ${payout.toLocaleString()} DEMO at ${mult.toFixed(2)}x`
          : `${gameTitle}: Cashed out KSh ${payout.toLocaleString()} at ${mult.toFixed(2)}x`;

      const processPanel = (p: CrashPanelState, panelNum: 1 | 2): CrashPanelState => {
        // 1. Promote queued next-round bet once the round advances
        if (p.queuedForNextRound && p.queuedFromRoundKey && snap.roundKey !== p.queuedFromRoundKey) {
          const expectedNextKey = nextRoundKeyFor(p.queuedFromRoundKey);
          if (expectedNextKey && snap.roundKey !== expectedNextKey) {
            const verify = getRoundCrashPointStatus(expectedNextKey);
            if (verify.status === 'pending') {
              return p;
            }
            if (p.autoCashOut && verify.crashPoint !== null && verify.crashPoint >= p.autoTarget) {
              const safeMult = Math.max(1.01, Number(p.autoTarget.toFixed(2)));
              const payout = Math.round(p.stake * safeMult);
              const ok = applyPanelWallet(
                p,
                payout,
                `${gameTitle} Cashout (${safeMult.toFixed(2)}x)`,
                safeMult
              );
              if (ok) {
                changed = true;
                toastMsg = formatPayoutToast(p, payout, safeMult);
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
            if (p.walletMode !== 'demo' && !p.freeBetVoucherId && p.stake > 0) {
              lossSettledRef.current?.(
                p.stake,
                `crash_loss_${expectedNextKey}_p${panelNum}`,
                `${gameTitle} Round ${expectedNextKey} crashed — stake lost`
              );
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
          if (p.walletMode !== 'demo') {
            void publishCrashLiveBet({
              gameId,
              roundKey: snap.roundKey,
              panel: panelNum,
              stake: p.stake,
              isFreeBet: Boolean(p.freeBetVoucherId),
            });
          }
          return {
            ...p,
            placedRoundKey: snap.roundKey,
            queuedFromRoundKey: null,
            queuedForNextRound: false,
            cashedOutAt: null,
            lastWinAmount: null,
          };
        }

        // 2. Check Auto Cash Out while active in same round
        if (p.placedRoundKey && p.placedRoundKey === snap.roundKey && p.cashedOutAt === null && p.autoCashOut) {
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
            const ok = applyPanelWallet(
              p,
              payout,
              `${gameTitle} Cashout (${safeMult.toFixed(2)}x)`,
              safeMult
            );
            if (ok) {
              changed = true;
              playCrashCashout(gameId, safeMult >= 4);
              if (p.walletMode !== 'demo') {
                void publishCrashLiveCashout({
                  gameId,
                  roundKey: snap.roundKey,
                  panel: panelNum,
                  mult: safeMult,
                  stake: p.stake,
                  winAmount: payout,
                });
              }
              toastMsg = formatPayoutToast(p, payout, safeMult);
              const finishAfterFinalAuto =
                snap.phase === 'crashed' && p.autoPlay && p.autoPlayRoundsRemaining === 0;
              return {
                ...p,
                cashedOutAt: safeMult,
                lastWinAmount: payout,
                placedRoundKey: snap.phase === 'crashed' ? null : p.placedRoundKey,
                ...(finishAfterFinalAuto
                  ? { autoPlay: false, autoPlayRoundsRemaining: null }
                  : {}),
              };
            }
          }
        }

        // 3. If user refreshed/switched after round ended while away, honor missed auto-cashout
        if (p.placedRoundKey && p.placedRoundKey !== snap.roundKey) {
          if (p.cashedOutAt === null && p.autoCashOut) {
            const verify = getRoundCrashPointStatus(p.placedRoundKey);
            if (verify.status === 'pending') {
              return p;
            }
            if (verify.crashPoint !== null && verify.crashPoint >= p.autoTarget) {
              const safeMult = Math.max(1.01, Number(p.autoTarget.toFixed(2)));
              const payout = Math.round(p.stake * safeMult);
              const ok = applyPanelWallet(
                p,
                payout,
                `${gameTitle} Cashout (${safeMult.toFixed(2)}x)`,
                safeMult
              );
              if (ok) {
                changed = true;
                toastMsg = formatPayoutToast(p, payout, safeMult);
                p = {
                  ...p,
                  cashedOutAt: safeMult,
                  lastWinAmount: payout,
                  placedRoundKey: null,
                };
              }
            }
          }
          if (p.placedRoundKey !== null) {
            if (p.walletMode !== 'demo' && p.cashedOutAt === null && !p.freeBetVoucherId && p.stake > 0) {
              lossSettledRef.current?.(
                p.stake,
                `crash_loss_${p.placedRoundKey}_p${panelNum}`,
                `${gameTitle} Round ${p.placedRoundKey} crashed — stake lost`
              );
            }
            changed = true;
            p = {
              ...p,
              placedRoundKey: null,
            };
          }
        }

        // 4. Clear active bet after current round crashes
        if (p.placedRoundKey === snap.roundKey && snap.phase === 'crashed') {
          if (p.walletMode !== 'demo' && p.cashedOutAt === null && !p.freeBetVoucherId && p.stake > 0) {
            lossSettledRef.current?.(
              p.stake,
              `crash_loss_${snap.roundKey}_p${panelNum}`,
              `${gameTitle} crashed at ${(snap.crashPoint ?? snap.multiplier).toFixed(2)}x — stake lost`
            );
          }
          changed = true;
          const finishAfterFinalAuto = p.autoPlay && p.autoPlayRoundsRemaining === 0;
          if (finishAfterFinalAuto) {
            toastMsg = `Auto Play finished on Deck ${panelNum}.`;
          }
          return {
            ...p,
            placedRoundKey: null,
            freeBetVoucherId: null,
            freeBetAmount: null,
            ...(finishAfterFinalAuto
              ? { autoPlay: false, autoPlayRoundsRemaining: null }
              : {}),
          };
        }

        // 5. Auto Play: automatically place bet when a new waiting phase begins
        if (
          autoPlayCtx &&
          p.autoPlay &&
          !p.placedRoundKey &&
          !p.queuedForNextRound &&
          snap.source === 'server' &&
          snap.phase === 'waiting' &&
          snap.waitProgress < 0.92 &&
          !snap.roundKey.includes(':syncing:') &&
          p.lastAutoPlacedRoundKey !== snap.roundKey
        ) {
          if (p.autoPlayRoundsRemaining !== null && p.autoPlayRoundsRemaining !== undefined && p.autoPlayRoundsRemaining <= 0) {
            changed = true;
            toastMsg = `Auto Play finished on Deck ${panelNum}.`;
            return {
              ...p,
              autoPlay: false,
              autoPlayRoundsRemaining: null,
            };
          }

          const mode: CasinoWalletMode = p.autoPlayWalletMode || autoPlayCtx.walletMode;
          const availBal = mode === 'demo' ? autoPlayCtx.demoBalance : autoPlayCtx.realBalance;
          const minReq = Math.max(10, autoPlayCtx.minBet);

          if (mode === 'real' && !autoPlayCtx.isLoggedIn) {
            changed = true;
            toastMsg = 'Auto Play stopped: Sign in to play Real Money mode.';
            return { ...p, autoPlay: false, autoPlayRoundsRemaining: null };
          }
          if (p.stake < minReq || availBal < p.stake || availBal <= 0) {
            changed = true;
            toastMsg =
              mode === 'demo'
                ? `Auto Play stopped on Deck ${panelNum}: Insufficient Demo chips.`
                : `Auto Play stopped on Deck ${panelNum}: Insufficient KSh balance.`;
            return { ...p, autoPlay: false, autoPlayRoundsRemaining: null };
          }

          const ok = applyPanelWallet(
            p,
            -p.stake,
            `${gameTitle} Auto Bet (Panel ${panelNum})`,
            undefined,
            mode
          );
          if (!ok) {
            changed = true;
            toastMsg = `Auto Play stopped on Deck ${panelNum}: Insufficient balance.`;
            return { ...p, autoPlay: false, autoPlayRoundsRemaining: null };
          }

          casinoAudio.chip();
          if (mode === 'real') {
            void publishCrashLiveBet({
              gameId,
              roundKey: snap.roundKey,
              panel: panelNum,
              stake: p.stake,
              isFreeBet: false,
            });
          }

          const nextRemaining =
            typeof p.autoPlayRoundsRemaining === 'number'
              ? Math.max(0, p.autoPlayRoundsRemaining - 1)
              : null;

          changed = true;
          return {
            ...p,
            placedRoundKey: snap.roundKey,
            queuedForNextRound: false,
            queuedFromRoundKey: null,
            cashedOutAt: null,
            lastWinAmount: null,
            walletMode: mode,
            lastAutoPlacedRoundKey: snap.roundKey,
            autoPlayRoundsRemaining: nextRemaining,
          };
        }

        return p;
      };

      const next1 = processPanel(pair.panel1, 1);
      const next2 = processPanel(pair.panel2, 2);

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

  // Global background heartbeat so active flights settle & auto-cashout even if player switches tabs/views
  useEffect(() => {
    if (!walletReady) return;
    let tickCounter = 0;
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const entries = Object.keys(panelsRef.current);
      if (entries.length === 0) return;
      let anyOpen = false;
      for (const gid of entries) {
        const pair = panelsRef.current[gid];
        if (
          pair &&
          ((pair.panel1.placedRoundKey && pair.panel1.cashedOutAt === null) ||
            pair.panel1.queuedForNextRound ||
            (pair.panel2.placedRoundKey && pair.panel2.cashedOutAt === null) ||
            pair.panel2.queuedForNextRound)
        ) {
          anyOpen = true;
          break;
        }
      }
      if (!anyOpen) return;
      tickCounter += 1;
      for (const gid of entries) {
        const pair = panelsRef.current[gid];
        const hasOpen =
          pair &&
          ((pair.panel1.placedRoundKey && pair.panel1.cashedOutAt === null) ||
            pair.panel1.queuedForNextRound ||
            (pair.panel2.placedRoundKey && pair.panel2.cashedOutAt === null) ||
            pair.panel2.queuedForNextRound);
        if (!hasOpen) continue;
        if (tickCounter % 6 === 0) {
          void pollServerCrashState(gid);
        }
        const g = CASINO_GAMES.find((item) => item.id === gid);
        settleSingleGame(gid, g?.title || gid, walletDeltaRef.current);
      }
    }, 260);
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
      walletFn: (delta: number, label: string) => boolean,
      intent?: 'cashout' | 'place' | 'cancel',
      walletMode: CasinoWalletMode = 'real'
    ): string | null => {
      const effectiveMode: CasinoWalletMode = walletMode === 'demo' ? 'demo' : 'real';
      const snap = getCrashRoundSnapshot(gameId);
      const pair = panelsRef.current[gameId] || defaultPair(minBet);
      const p = which === 1 ? pair.panel1 : pair.panel2;
      const isActiveThisRound = p.placedRoundKey === snap.roundKey;
      const panelKey = `${gameId}:${which}`;
      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const unitLabel = (p.walletMode || effectiveMode) === 'demo' ? 'DEMO' : 'KSh';

      // 1. Active in flight & not cashed out -> Cash Out immediately
      if (snap.phase === 'flying' && isActiveThisRound && p.cashedOutAt === null) {
        if (intent === 'place' || intent === 'cancel') return null;
        const safeMult = Math.max(1.01, Number(snap.multiplier.toFixed(2)));
        const payout = Math.round(p.stake * safeMult);
        updatePanel(gameId, minBet, which, (prev) => ({
          ...prev,
          cashedOutAt: safeMult,
          lastWinAmount: payout,
          freeBetVoucherId: null,
          freeBetAmount: null,
        }));
        const ok = walletFn(payout, `${gameTitle} Cashout (${safeMult.toFixed(2)}x)`);
        if (!ok) {
          updatePanel(gameId, minBet, which, (prev) => ({
            ...prev,
            cashedOutAt: null,
            lastWinAmount: null,
          }));
          return (p.walletMode || effectiveMode) === 'demo'
            ? 'Could not credit demo cashout chips.'
            : 'Sign in to collect real cashout winnings.';
        }
        playCrashCashout(gameId, safeMult >= 4);
        if ((p.walletMode || effectiveMode) !== 'demo') {
          void publishCrashLiveCashout({
            gameId,
            roundKey: snap.roundKey,
            panel: which,
            mult: safeMult,
            stake: p.stake,
            winAmount: payout,
          });
        }
        return (p.walletMode || effectiveMode) === 'demo'
          ? `Demo: Cashed out ${payout.toLocaleString()} DEMO at ${safeMult.toFixed(2)}x`
          : `Cashed out KSh ${payout.toLocaleString()} at ${safeMult.toFixed(2)}x`;
      }

      if (intent === 'cashout') {
        if (p.cashedOutAt !== null) return null;
        return 'Round ended before cashout completed. No new bet was placed.';
      }

      const prevTap = lastPlaceTapRef.current.get(panelKey) || 0;
      if (nowPerf - prevTap < 350) {
        return null;
      }
      lastPlaceTapRef.current.set(panelKey, nowPerf);

      // 2. While waiting before takeoff -> place or cancel current-round bet
      if (snap.phase === 'waiting') {
        if (isActiveThisRound) {
          if (intent === 'place') return null;
          if (!p.freeBetVoucherId) {
            walletFn(p.stake, `${gameTitle} Bet Cancelled`);
          }
          if (p.walletMode !== 'demo') {
            void publishCrashLiveBetCancel({
              gameId,
              roundKey: snap.roundKey,
              panel: which,
            });
          }
          updatePanel(gameId, minBet, which, (prev) => ({
            ...prev,
            placedRoundKey: null,
            lastWinAmount: null,
            freeBetVoucherId: null,
            freeBetAmount: null,
            autoPlay: false,
            autoPlayRoundsRemaining: null,
          }));
          return null;
        }
        if (intent === 'cancel') return null;
        if (p.stake < minBet) {
          return `Minimum ${gameTitle} stake is ${minBet} ${unitLabel}.`;
        }
        if (effectiveMode === 'real' && !isLoggedIn) {
          walletFn(-p.stake, `${gameTitle} Bet (Panel ${which})`);
          return 'Sign in and deposit via M-Pesa to play with real money.';
        }
        if (balance < p.stake || balance <= 0) {
          return effectiveMode === 'demo'
            ? `Demo Balance: ${balance <= 0 ? '0' : balance.toLocaleString('en-KE')} DEMO · Insufficient Demo chips. Tap Refill Demo to top up.`
            : `Balance: KSh ${balance <= 0 ? '0' : balance.toLocaleString('en-KE')} · Insufficient wallet balance. Deposit via M-Pesa to play.`;
        }
        const ok = walletFn(-p.stake, `${gameTitle} Bet (Panel ${which})`);
        if (ok) {
          casinoAudio.chip();
          if (effectiveMode === 'real') {
            void publishCrashLiveBet({
              gameId,
              roundKey: snap.roundKey,
              panel: which,
              stake: p.stake,
              isFreeBet: Boolean(p.freeBetVoucherId),
            });
          }
          updatePanel(gameId, minBet, which, (prev) => ({
            ...prev,
            placedRoundKey: snap.roundKey,
            cashedOutAt: null,
            lastWinAmount: null,
            queuedForNextRound: false,
            queuedFromRoundKey: null,
            walletMode: effectiveMode,
          }));
        }
        return null;
      }

      // 3. While flying (with no open ticket) or crashed -> queue/cancel for next round
      if (p.queuedForNextRound) {
        if (intent === 'place') return null;
        if (!p.freeBetVoucherId) {
          walletFn(p.stake, `${gameTitle} Next-Round Bet Cancelled`);
        }
        updatePanel(gameId, minBet, which, (prev) => ({
          ...prev,
          queuedForNextRound: false,
          queuedFromRoundKey: null,
          freeBetVoucherId: null,
          freeBetAmount: null,
          autoPlay: false,
          autoPlayRoundsRemaining: null,
        }));
        return null;
      }
      if (intent === 'cancel') {
        return 'Flight already started — active bet could not be cancelled.';
      }
      if (p.stake < minBet) {
        return `Minimum ${gameTitle} stake is ${minBet} ${unitLabel}.`;
      }
      if (effectiveMode === 'real' && !isLoggedIn) {
        walletFn(-p.stake, `${gameTitle} Next Round (Panel ${which})`);
        return 'Sign in and deposit via M-Pesa to play with real money.';
      }
      if (balance < p.stake || balance <= 0) {
        return effectiveMode === 'demo'
          ? `Demo Balance: ${balance <= 0 ? '0' : balance.toLocaleString('en-KE')} DEMO · Insufficient Demo chips. Tap Refill Demo to top up.`
          : `Balance: KSh ${balance <= 0 ? '0' : balance.toLocaleString('en-KE')} · Insufficient wallet balance. Deposit via M-Pesa to play.`;
      }
      const ok = walletFn(-p.stake, `${gameTitle} Next Round (Panel ${which})`);
      if (ok) {
        casinoAudio.chip();
        updatePanel(gameId, minBet, which, (prev) => ({
          ...prev,
          queuedForNextRound: true,
          queuedFromRoundKey: snap.roundKey,
          walletMode: effectiveMode,
        }));
        return effectiveMode === 'demo'
          ? `Demo bet ${p.stake.toLocaleString()} DEMO queued for next round.`
          : `Bet KSh ${p.stake.toLocaleString()} queued for next round.`;
      }
      return null;
    },
    [updatePanel]
  );

  const placeFreeBet = useCallback(
    (
      gameId: string,
      gameTitle: string,
      minBet: number,
      which: 1 | 2,
      voucherId: string,
      amount: number
    ): string | null => {
      const snap = getCrashRoundSnapshot(gameId);
      const safeAmt = Math.max(minBet, Number(amount) || minBet);
      casinoAudio.chip();
      if (snap.phase === 'waiting') {
        void publishCrashLiveBet({
          gameId,
          roundKey: snap.roundKey,
          panel: which,
          stake: safeAmt,
          isFreeBet: true,
        });
        updatePanel(gameId, minBet, which, (prev) => ({
          ...prev,
          stake: safeAmt,
          placedRoundKey: snap.roundKey,
          cashedOutAt: null,
          lastWinAmount: null,
          queuedForNextRound: false,
          queuedFromRoundKey: null,
          freeBetVoucherId: voucherId,
          freeBetAmount: safeAmt,
        }));
        return `Free Bet KES ${safeAmt.toLocaleString()} placed on ${gameTitle}!`;
      }
      updatePanel(gameId, minBet, which, (prev) => ({
        ...prev,
        stake: safeAmt,
        queuedForNextRound: true,
        queuedFromRoundKey: snap.roundKey,
        cashedOutAt: null,
        lastWinAmount: null,
        freeBetVoucherId: voucherId,
        freeBetAmount: safeAmt,
      }));
      return `Free Bet KES ${safeAmt.toLocaleString()} queued for next round!`;
    },
    [updatePanel]
  );

  const getGameInPlayStake = useCallback(
    (gameId: string): number => {
      const pair = panelsByGame[gameId];
      if (!pair) return 0;
      let sum = 0;
      for (const p of [pair.panel1, pair.panel2]) {
        if (p.freeBetVoucherId) continue;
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
        if (p.freeBetVoucherId) continue;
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
        placeFreeBet,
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
