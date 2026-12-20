import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { auth, db, isDegradableFirestoreError } from '../../firebase';
import { safeParseJson } from '../../utils/safeFetch';

export type AdminBetStatus = 'open' | 'won' | 'lost' | 'cashed_out';

export interface AdminClientBetRow {
  betId: string;
  uid: string;
  playerName: string;
  playerEmail?: string;
  playerPhone: string;
  ticketCode: string;
  type: 'single' | 'multi' | 'jackpot';
  selections: Array<{
    matchLabel: string;
    marketLabel: string;
    pickLabel: string;
    odds: number;
  }>;
  stake: number;
  totalOdds: number;
  potentialWin: number;
  status: AdminBetStatus;
  placedAt: string;
  createdAtMs: number;
  manualOverride?: boolean;
  source?: 'firestore' | 'server_meta';
}

interface AdminClientBetsPanelProps {
  onStatus?: (msg: { ok: boolean; text: string }) => void;
  initialQuery?: string;
}

const STATUS_BADGE_MAP: Record<AdminBetStatus, string> = {
  open: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
  won: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
  lost: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
  cashed_out: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
};

export const AdminClientBetsPanel: React.FC<AdminClientBetsPanelProps> = ({
  onStatus,
  initialQuery = '',
}) => {
  const [bets, setBets] = useState<AdminClientBetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState<'all' | AdminBetStatus>('all');
  const [adjustWalletOnEdit, setAdjustWalletOnEdit] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [refundOnDelete, setRefundOnDelete] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (initialQuery) setSearch(initialQuery);
  }, [initialQuery]);

  const showMsg = (next: { ok: boolean; text: string }) => {
    setFeedback(next);
    onStatus?.(next);
  };

  const loadBets = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const merged = new Map<string, AdminClientBetRow>();
      const playerInfoMap = new Map<string, { name: string; email?: string; phone: string }>();

      // 1) Load server-side merged bets (Firestore Admin + betMetadataStore + overrides)
      const token = await auth.currentUser?.getIdToken();
      if (token) {
        const res = await fetch('/api/admin/bets', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const json = await safeParseJson<{ ok?: boolean; bets?: AdminClientBetRow[] }>(res);
        if (res.ok && json?.ok && Array.isArray(json.bets)) {
          for (const row of json.bets) {
            merged.set(`${row.uid}:${row.betId}`, row);
            playerInfoMap.set(row.uid, {
              name: row.playerName,
              email: row.playerEmail,
              phone: row.playerPhone,
            });
          }
        }
      }

      // 2) Also read directly from client Firestore SDK (works on Starter Tier too)
      try {
        const usersSnap = await getDocs(query(collection(db, 'users'), limit(150)));
        const userJobs = usersSnap.docs.map(async (uDoc) => {
          const ud = uDoc.data() as Record<string, unknown>;
          const uid = String(ud.uid || uDoc.id);
          const pInfo = playerInfoMap.get(uid) || {
            name: String(ud.displayName || 'SwariBet Player'),
            email: ud.email ? String(ud.email) : undefined,
            phone: String(ud.phoneNumber || ''),
          };
          playerInfoMap.set(uid, pInfo);
          const betsSnap = await getDocs(query(collection(db, 'users', uid, 'bets'), limit(60)));
          for (const bDoc of betsSnap.docs) {
            const bd = bDoc.data() as Record<string, unknown>;
            const betId = String(bd.id || bDoc.id);
            const key = `${uid}:${betId}`;
            const existing = merged.get(key);
            const createdAtVal = bd.createdAt as { toMillis?: () => number } | undefined;
            const createdAtMs =
              createdAtVal && typeof createdAtVal.toMillis === 'function'
                ? createdAtVal.toMillis()
                : existing?.createdAtMs || Date.now();
            const rawStatus = String(existing?.manualOverride ? existing.status : bd.status || 'open');
            const status: AdminBetStatus =
              rawStatus === 'won' || rawStatus === 'lost' || rawStatus === 'cashed_out'
                ? rawStatus
                : 'open';
            const rawType = String(bd.type || existing?.type || 'single');
            const type: AdminClientBetRow['type'] =
              rawType === 'multi' || rawType === 'jackpot' ? rawType : 'single';
            merged.set(key, {
              betId,
              uid,
              playerName: pInfo.name,
              playerEmail: pInfo.email,
              playerPhone: pInfo.phone,
              ticketCode: String(bd.ticketCode || existing?.ticketCode || betId.slice(-8)),
              type,
              selections: Array.isArray(bd.selections)
                ? (bd.selections as AdminClientBetRow['selections'])
                : existing?.selections || [],
              stake: Number(bd.stake) || existing?.stake || 0,
              totalOdds: Number(bd.totalOdds) || existing?.totalOdds || 1,
              potentialWin: Number(bd.potentialWin) || existing?.potentialWin || 0,
              status,
              placedAt: String(bd.placedAt || existing?.placedAt || ''),
              createdAtMs,
              manualOverride: existing?.manualOverride || false,
              source: 'firestore',
            });
          }
        });
        await Promise.allSettled(userJobs);
      } catch (err) {
        if (!isDegradableFirestoreError(err)) {
          // Keep server rows if client rules are not yet deployed
        }
      }

      const list = Array.from(merged.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
      setBets(list);
    } catch {
      showMsg({ ok: false, text: 'Could not load client bets. Please try refreshing.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBets();
  }, [loadBets]);

  const handleSetStatus = async (row: AdminClientBetRow, nextStatus: AdminBetStatus) => {
    if (row.status === nextStatus) return;
    const key = `${row.uid}:${row.betId}`;
    setBusyKey(key);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        showMsg({ ok: false, text: 'Admin session missing. Please sign in again.' });
        return;
      }

      // 1) Persist override + optional wallet adjustment on backend
      const res = await fetch(
        `/api/admin/bets/${encodeURIComponent(row.uid)}/${encodeURIComponent(row.betId)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: nextStatus,
            previousStatus: row.status,
            adjustWallet: adjustWalletOnEdit,
            potentialWin: row.potentialWin,
            ticketCode: row.ticketCode,
          }),
        }
      );
      const json = await safeParseJson<{ ok?: boolean; message?: string; error?: string }>(res);
      if (!res.ok || !json?.ok) {
        showMsg({ ok: false, text: json?.error || `Failed to update ticket ${row.ticketCode}.` });
        return;
      }

      // 2) Also update client Firestore directly (best-effort; ensures instant sync on player's My Bets)
      try {
        await updateDoc(doc(db, 'users', row.uid, 'bets', row.betId), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Backend override remains active and firestore.rules allows admin update once deployed
      }

      setBets((prev) =>
        prev.map((b) =>
          b.uid === row.uid && b.betId === row.betId
            ? { ...b, status: nextStatus, manualOverride: true }
            : b
        )
      );
      showMsg({
        ok: true,
        text: json.message || `Ticket ${row.ticketCode} set to ${nextStatus.toUpperCase()}.`,
      });
    } catch {
      showMsg({ ok: false, text: `Network error updating ticket ${row.ticketCode}.` });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteBet = async (row: AdminClientBetRow) => {
    const key = `${row.uid}:${row.betId}`;
    setBusyKey(key);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        showMsg({ ok: false, text: 'Admin session missing. Please sign in again.' });
        return;
      }

      const res = await fetch(
        `/api/admin/bets/${encodeURIComponent(row.uid)}/${encodeURIComponent(row.betId)}`,
        {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            refundStake: refundOnDelete,
            stake: row.stake,
            ticketCode: row.ticketCode,
          }),
        }
      );
      const json = await safeParseJson<{ ok?: boolean; message?: string; error?: string }>(res);
      if (!res.ok || !json?.ok) {
        showMsg({ ok: false, text: json?.error || `Failed to delete ticket ${row.ticketCode}.` });
        return;
      }

      // Best-effort direct Firestore cleanup
      try {
        await deleteDoc(doc(db, 'users', row.uid, 'bets', row.betId));
        await deleteDoc(doc(db, 'users', row.uid, 'betMeta', row.betId)).catch(() => {});
      } catch {
        // Backend override hides deleted ticket immediately
      }

      setBets((prev) => prev.filter((b) => !(b.uid === row.uid && b.betId === row.betId)));
      setConfirmDeleteKey(null);
      setRefundOnDelete(false);
      showMsg({ ok: true, text: json.message || `Ticket ${row.ticketCode} deleted.` });
    } catch {
      showMsg({ ok: false, text: `Network error deleting ticket ${row.ticketCode}.` });
    } finally {
      setBusyKey(null);
    }
  };

  const counts = useMemo(() => {
    const map = { all: bets.length, open: 0, won: 0, lost: 0, cashed_out: 0 };
    for (const b of bets) map[b.status] += 1;
    return map;
  }, [bets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bets.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      const matchesText = b.selections
        .map((s) => `${s.matchLabel} ${s.marketLabel} ${s.pickLabel}`)
        .join(' ');
      return `${b.ticketCode} ${b.playerName} ${b.playerEmail || ''} ${b.playerPhone} ${b.uid} ${matchesText}`
        .toLowerCase()
        .includes(q);
    });
  }, [bets, search, statusFilter]);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
            Client Bets &amp; Manual Settlement ({bets.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Games stay Open until their official full-time score is verified. You can edit any bet status or delete client tickets here.
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadBets()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Bets</span>
        </button>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket code, player name, phone, or match..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
          <input
            type="checkbox"
            checked={adjustWalletOnEdit}
            onChange={(e) => setAdjustWalletOnEdit(e.target.checked)}
            className="accent-emerald-500 w-3.5 h-3.5"
          />
          <span>Adjust wallet when marking Won / reversing</span>
        </label>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            ['all', `All (${counts.all})`],
            ['open', `Open (${counts.open})`],
            ['won', `Won (${counts.won})`],
            ['lost', `Lost (${counts.lost})`],
            ['cashed_out', `Cashed Out (${counts.cashed_out})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setStatusFilter(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
              statusFilter === id
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`px-3 py-2 rounded-xl border text-xs font-semibold ${
            feedback.ok
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading && bets.length === 0 ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
          Loading client bets...
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          No client bets match this filter yet.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((row) => {
            const key = `${row.uid}:${row.betId}`;
            const isBusy = busyKey === key;
            const isConfirmingDel = confirmDeleteKey === key;

            return (
              <div
                key={key}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 flex flex-col gap-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                        #{row.ticketCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${STATUS_BADGE_MAP[row.status]}`}
                      >
                        {row.status.replace('_', ' ')}
                      </span>
                      {row.manualOverride && (
                        <span className="text-[10px] font-semibold text-amber-500">
                          Admin Edited
                        </span>
                      )}
                      <span className="text-[11px] uppercase text-slate-400 font-semibold">
                        {row.type}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      <span className="font-semibold">{row.playerName}</span>
                      {row.playerPhone ? ` · ${row.playerPhone}` : ''}
                      {row.playerEmail ? ` · ${row.playerEmail}` : ''}
                      {row.placedAt ? ` · ${row.placedAt}` : ''}
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px] shrink-0">
                    <div className="text-slate-500 dark:text-slate-400">
                      Stake: <span className="font-bold text-slate-900 dark:text-white">KES {row.stake.toLocaleString()}</span>
                    </div>
                    <div className="text-emerald-600 dark:text-emerald-400">
                      Pot. Win: <span className="font-bold">KES {row.potentialWin.toLocaleString()}</span> ({row.totalOdds.toFixed(2)}x)
                    </div>
                  </div>
                </div>

                {row.selections.length > 0 && (
                  <div className="flex flex-col gap-1 border-t border-slate-200/70 dark:border-slate-800 pt-2">
                    {row.selections.slice(0, 4).map((sel, i) => (
                      <div key={i} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-700 dark:text-slate-200 truncate">
                          {sel.matchLabel}
                        </span>
                        <span className="font-mono text-sky-600 dark:text-sky-400 shrink-0">
                          {sel.marketLabel}: {sel.pickLabel} ({Number(sel.odds || 0).toFixed(2)})
                        </span>
                      </div>
                    ))}
                    {row.selections.length > 4 && (
                      <div className="text-[10px] text-slate-400">
                        + {row.selections.length - 4} more selection(s)
                      </div>
                    )}
                  </div>
                )}

                {/* Edit Status & Delete Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy || row.status === 'won'}
                      onClick={() => void handleSetStatus(row, 'won')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Won
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || row.status === 'lost'}
                      onClick={() => void handleSetStatus(row, 'lost')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Mark Lost
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || row.status === 'open'}
                      onClick={() => void handleSetStatus(row, 'open')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Set Open
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || row.status === 'cashed_out'}
                      onClick={() => void handleSetStatus(row, 'cashed_out')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 text-amber-600 dark:text-amber-300 text-[11px] font-bold cursor-pointer"
                    >
                      Cashed Out
                    </button>
                  </div>

                  {isConfirmingDel ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {row.stake > 0 && (
                        <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={refundOnDelete}
                            onChange={(e) => setRefundOnDelete(e.target.checked)}
                            className="accent-emerald-500"
                          />
                          <span>Refund KES {row.stake.toLocaleString()}</span>
                        </label>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteBet(row)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteKey(null);
                          setRefundOnDelete(false);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setConfirmDeleteKey(key);
                        setRefundOnDelete(row.status === 'open');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
