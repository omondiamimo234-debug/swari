import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isDegradableFirestoreError,
  OperationType,
} from '../firebase';
import {
  BetEvaluationResult,
  BetLegMetadata,
  PlacedBet,
} from '../types/sportsbook';

const BET_META_STORAGE_KEY = 'swaribet_bet_meta_v1';

export interface LocalTicketMeta {
  betId: string;
  ticketCode: string;
  type: 'single' | 'multi' | 'jackpot';
  jackpotPoolId?: string;
  jackpotFinishTimeMs?: number;
  jackpotFinishLabel?: string;
  legs: BetLegMetadata[];
}

export function formatNairobiKickoff(ms: number): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Nairobi',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(ms));
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
    return `${get('day')}/${get('month')}, ${get('hour')}:${get('minute')}`;
  } catch {
    return 'Upcoming';
  }
}

export function defaultSportDurationMs(sport = 'football'): number {
  switch (sport) {
    case 'football':
      return 115 * 60_000;
    case 'basketball':
      return 140 * 60_000;
    case 'tennis':
      return 120 * 60_000;
    case 'cricket':
      return 210 * 60_000;
    case 'virtuals':
      return 3 * 60_000;
    default:
      return 115 * 60_000;
  }
}

function readAllLocalMeta(): Record<string, LocalTicketMeta> {
  try {
    const raw = localStorage.getItem(BET_META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalTicketMeta>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalMetaCache(entries: Record<string, LocalTicketMeta>): void {
  try {
    const keys = Object.keys(entries);
    if (keys.length > 250) {
      for (const k of keys.slice(0, keys.length - 250)) {
        delete entries[k];
      }
    }
    localStorage.setItem(BET_META_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore localStorage quota errors
  }
}

export function getLocalTicketMeta(betId: string): LocalTicketMeta | undefined {
  const all = readAllLocalMeta();
  return all[betId];
}

export async function syncTicketMetaFromFirestore(uid: string): Promise<Record<string, LocalTicketMeta>> {
  const all = readAllLocalMeta();
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'betMeta'), limit(100)));
    for (const d of snap.docs) {
      const data = d.data() as Partial<LocalTicketMeta>;
      if (data.betId && Array.isArray(data.legs)) {
        all[data.betId] = {
          betId: data.betId,
          ticketCode: data.ticketCode || '',
          type: data.type || 'single',
          ...(data.jackpotPoolId ? { jackpotPoolId: data.jackpotPoolId } : {}),
          ...(typeof data.jackpotFinishTimeMs === 'number'
            ? { jackpotFinishTimeMs: data.jackpotFinishTimeMs }
            : {}),
          ...(data.jackpotFinishLabel ? { jackpotFinishLabel: data.jackpotFinishLabel } : {}),
          legs: data.legs,
        };
      }
    }
    saveLocalMetaCache(all);
  } catch (err) {
    if (!isDegradableFirestoreError(err)) {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}/betMeta`);
    }
  }
  return all;
}

export async function persistTicketMetadata(meta: LocalTicketMeta): Promise<void> {
  const all = readAllLocalMeta();
  all[meta.betId] = meta;
  saveLocalMetaCache(all);

  const user = auth.currentUser;
  if (!user) return;
  const path = `users/${user.uid}/betMeta/${meta.betId}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'betMeta', meta.betId), {
      betId: meta.betId,
      userId: user.uid,
      ticketCode: meta.ticketCode,
      type: meta.type,
      ...(meta.jackpotPoolId ? { jackpotPoolId: meta.jackpotPoolId } : {}),
      ...(typeof meta.jackpotFinishTimeMs === 'number'
        ? { jackpotFinishTimeMs: meta.jackpotFinishTimeMs }
        : {}),
      ...(meta.jackpotFinishLabel ? { jackpotFinishLabel: meta.jackpotFinishLabel } : {}),
      legs: meta.legs.slice(0, 25),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    if (isDegradableFirestoreError(err)) {
      try {
        const token = await user.getIdToken();
        await fetch('/api/bets/metadata', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(meta),
        });
      } catch {
        // Local cache remains intact
      }
      return;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function evaluateOpenBets(
  bets: PlacedBet[]
): Promise<Record<string, BetEvaluationResult>> {
  const user = auth.currentUser;
  if (!user || bets.length === 0) return {};

  let localMeta = readAllLocalMeta();
  const missingMeta = bets.some((b) => !localMeta[b.id]);
  if (missingMeta) {
    try {
      localMeta = await syncTicketMetaFromFirestore(user.uid);
    } catch {
      // Fallback to whatever metadata is cached locally
    }
  }

  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/bets/evaluate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        bets: bets.map((b) => ({
          id: b.id,
          ticketCode: b.ticketCode,
          type: b.type,
          selections: b.selections,
          meta: localMeta[b.id] || undefined,
        })),
      }),
    });
    if (!res.ok) return {};
    const { safeParseJson } = await import('./safeFetch');
    const json = await safeParseJson<{
      ok?: boolean;
      evaluations?: BetEvaluationResult[];
    }>(res);
    if (!json?.ok || !Array.isArray(json.evaluations)) return {};
    const map: Record<string, BetEvaluationResult> = {};
    for (const ev of json.evaluations) {
      if (ev?.betId) map[ev.betId] = ev;
    }
    return map;
  } catch {
    return {};
  }
}
