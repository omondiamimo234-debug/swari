import { WalletLedgerEntry, WalletTransaction } from '../types/sportsbook';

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
const GAME_STATE_KEY_PREFIX = 'swaribet_game_state_v1_';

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
