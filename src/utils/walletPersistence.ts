import { PlacedBet, WalletLedgerEntry, WalletTransaction } from '../types/sportsbook';

export interface PendingWalletOp {
  id: string;
  delta: number;
  label: string;
  before: number;
  after: number;
  timestamp: string;
  createdAtMs: number;
  kind?: 'real' | 'fake' | 'wager';
  txType?: 'deposit' | 'withdraw' | 'bet' | 'win';
  providerMode?: WalletTransaction['providerMode'];
  paymentRef?: string;
}

export interface PersistedUserWallet {
  balance: number;
  fakeBalance?: number;
  updatedAtMs: number;
  transactions: WalletTransaction[];
  ledger: WalletLedgerEntry[];
  pendingOps: PendingWalletOp[];
}

const WALLET_KEY_PREFIX = 'swaribet_wallet_v2_';
const BETS_KEY_PREFIX = 'swaribet_bets_v1_';
const GAME_STATE_KEY_PREFIX = 'swaribet_game_state_v1_';

export function sanitizePlacedBet(raw: unknown, fallbackId?: string): PlacedBet | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = String(obj.id || fallbackId || '').trim();
  if (!id) return null;

  const rawType = obj.type;
  const type: PlacedBet['type'] =
    rawType === 'multi' || rawType === 'jackpot' || rawType === 'single' ? rawType : 'single';

  const rawStatus = obj.status;
  const status: PlacedBet['status'] =
    rawStatus === 'won' ||
    rawStatus === 'lost' ||
    rawStatus === 'cashed_out' ||
    rawStatus === 'open'
      ? rawStatus
      : 'open';

  const selections = Array.isArray(obj.selections)
    ? obj.selections
        .slice(0, 25)
        .filter((s) => s && typeof s === 'object')
        .map((s) => {
          const item = s as Record<string, unknown>;
          const oddsNum = Number(item.odds);
          return {
            matchLabel: String(item.matchLabel || 'Match').slice(0, 140),
            marketLabel: String(item.marketLabel || '1X2').slice(0, 40),
            pickLabel: String(item.pickLabel || 'Selection').slice(0, 100),
            odds:
              Number.isFinite(oddsNum) && oddsNum >= 1
                ? Number(Math.min(10000, oddsNum).toFixed(2))
                : 1.0,
          };
        })
    : [];

  const stakeNum = Number(obj.stake);
  const totalOddsNum = Number(obj.totalOdds);
  const bonusNum = Number(obj.bonusAmount);
  const potWinNum = Number(obj.potentialWin);
  const cashoutNum = obj.cashoutValue !== undefined ? Number(obj.cashoutValue) : undefined;

  return {
    id,
    ticketCode: String(obj.ticketCode || id.slice(0, 12).toUpperCase()).slice(0, 24),
    placedAt: String(obj.placedAt || '').slice(0, 40) || 'Just now',
    type,
    selections,
    stake: Number.isFinite(stakeNum) && stakeNum >= 0 ? Number(stakeNum.toFixed(2)) : 0,
    totalOdds:
      Number.isFinite(totalOddsNum) && totalOddsNum >= 1
        ? Number(Math.min(100000, totalOddsNum).toFixed(2))
        : 1,
    bonusAmount: Number.isFinite(bonusNum) && bonusNum >= 0 ? Math.round(bonusNum) : 0,
    potentialWin: Number.isFinite(potWinNum) && potWinNum >= 0 ? Math.round(potWinNum) : 0,
    status,
    ...(cashoutNum !== undefined && Number.isFinite(cashoutNum) && cashoutNum >= 0
      ? { cashoutValue: Math.round(cashoutNum) }
      : {}),
  };
}

export function readPersistedUserBets(uid: string): PlacedBet[] {
  if (!uid || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${BETS_KEY_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const bets: PlacedBet[] = [];
    const seen = new Set<string>();
    for (const item of parsed.slice(0, 50)) {
      const clean = sanitizePlacedBet(item);
      if (!clean || seen.has(clean.id)) continue;
      seen.add(clean.id);
      bets.push(clean);
    }
    return bets;
  } catch {
    return [];
  }
}

export function writePersistedUserBets(uid: string, bets: PlacedBet[]): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    const bounded = bets.slice(0, 50);
    window.localStorage.setItem(`${BETS_KEY_PREFIX}${uid}`, JSON.stringify(bounded));
  } catch {
    // Ignore storage quota errors
  }
}

export function readPersistedUserWallet(uid: string): PersistedUserWallet | null {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${WALLET_KEY_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedUserWallet>;
    const balance = Number(parsed.balance);
    if (!Number.isFinite(balance) || balance < 0) return null;
    const safeBalance = Number(Math.min(50_000_000, balance).toFixed(2));
    const safeFake = Number.isFinite(Number(parsed.fakeBalance))
      ? Number(Math.max(0, Math.min(safeBalance, Number(parsed.fakeBalance))).toFixed(2))
      : 0;
    return {
      balance: safeBalance,
      fakeBalance: safeFake,
      updatedAtMs: Number(parsed.updatedAtMs) || Date.now(),
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions.slice(0, 60) : [],
      ledger: Array.isArray(parsed.ledger) ? parsed.ledger.slice(0, 30) : [],
      pendingOps: Array.isArray(parsed.pendingOps) ? parsed.pendingOps.slice(0, 40) : [],
    };
  } catch {
    return null;
  }
}

export function writePersistedUserWallet(uid: string, wallet: PersistedUserWallet): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    const safeBalance = Number(Math.max(0, Math.min(50_000_000, wallet.balance)).toFixed(2));
    const safeFake = Number.isFinite(Number(wallet.fakeBalance))
      ? Number(Math.max(0, Math.min(safeBalance, Number(wallet.fakeBalance))).toFixed(2))
      : 0;
    const bounded: PersistedUserWallet = {
      balance: safeBalance,
      fakeBalance: safeFake,
      updatedAtMs: wallet.updatedAtMs || Date.now(),
      transactions: wallet.transactions.slice(0, 60),
      ledger: wallet.ledger.slice(0, 30),
      pendingOps: wallet.pendingOps.slice(0, 40),
    };
    window.localStorage.setItem(`${WALLET_KEY_PREFIX}${uid}`, JSON.stringify(bounded));
  } catch {
    // Ignore storage quota errors
  }
}

export function readActiveGameState<T>(userId: string | null | undefined, gameId: string): T | null {
  if (!gameId || typeof window === 'undefined') return null;
  const scope = userId || 'guest';
  try {
    const raw = window.localStorage.getItem(`${GAME_STATE_KEY_PREFIX}${scope}_${gameId}`);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeActiveGameState<T>(
  userId: string | null | undefined,
  gameId: string,
  state: T | null
): void {
  if (!gameId || typeof window === 'undefined') return;
  const scope = userId || 'guest';
  const key = `${GAME_STATE_KEY_PREFIX}${scope}_${gameId}`;
  try {
    if (state === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(state));
    }
  } catch {
    // Ignore storage errors
  }
}
