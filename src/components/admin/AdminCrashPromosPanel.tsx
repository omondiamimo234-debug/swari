import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CloudRain, Gift, RefreshCw, Search, Send, Users } from 'lucide-react';
import { auth } from '../../firebase';
import { safeParseJson } from '../../utils/safeFetch';

interface AdminPlayerOption {
  uid: string;
  displayName?: string;
  email?: string;
  phone?: string;
  balance?: number;
}

interface AdminRainSummary {
  id: string;
  amount: number;
  totalSlots: number;
  claimedCount: number;
  remainingSlots: number;
  message: string;
  gameId: string | null;
  active: boolean;
  createdAtMs: number;
  expiresAtMs: number;
}

interface AdminFreeBetUserSummary {
  uid: string;
  displayName: string;
  unusedCount: number;
  unusedValue: number;
  totalGranted: number;
}

interface AdminCrashPromosPanelProps {
  onStatus: (msg: { ok: boolean; text: string } | null) => void;
}

export const AdminCrashPromosPanel: React.FC<AdminCrashPromosPanelProps> = ({ onStatus }) => {
  const [players, setPlayers] = useState<AdminPlayerOption[]>([]);
  const [rains, setRains] = useState<AdminRainSummary[]>([]);
  const [freeBetUsers, setFreeBetUsers] = useState<AdminFreeBetUserSummary[]>([]);
  const [loading, setLoading] = useState(false);

  // Grant Free Bets state
  const [playerSearch, setPlayerSearch] = useState('');
  const [selectedUid, setSelectedUid] = useState('');
  const [grantCount, setGrantCount] = useState(3);
  const [grantAmount, setGrantAmount] = useState(50);
  const [grantNote, setGrantNote] = useState('');
  const [granting, setGranting] = useState(false);

  // Rain Drop state
  const [rainAmount, setRainAmount] = useState(50);
  const [rainSlots, setRainSlots] = useState(20);
  const [rainSeconds, setRainSeconds] = useState(4);
  const [rainMessage, setRainMessage] = useState('Free Bet Rain! Claim yours within 4 seconds!');
  const [launchingRain, setLaunchingRain] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const headers = { Authorization: `Bearer ${token}` };
      const [promosRes, playersRes] = await Promise.all([
        fetch('/api/admin/crash/promos', { headers, cache: 'no-store' }),
        fetch('/api/admin/players', { headers, cache: 'no-store' }),
      ]);
      const promosJson = await safeParseJson<{
        ok?: boolean;
        rains?: AdminRainSummary[];
        freeBetUsers?: AdminFreeBetUserSummary[];
      }>(promosRes);
      if (promosRes.ok && promosJson?.ok) {
        setRains(promosJson.rains || []);
        setFreeBetUsers(promosJson.freeBetUsers || []);
      }
      const playersJson = await safeParseJson<{
        ok?: boolean;
        players?: AdminPlayerOption[];
      }>(playersRes);
      if (playersRes.ok && playersJson?.ok && Array.isArray(playersJson.players)) {
        setPlayers(playersJson.players);
      }
    } catch {
      // silent refresh
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const hasActiveRain = rains.some((r) => r.active && r.expiresAtMs > Date.now());
  useEffect(() => {
    if (!hasActiveRain) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 300);
    return () => window.clearInterval(id);
  }, [hasActiveRain]);

  const filteredPlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    if (!q) return players.slice(0, 40);
    return players
      .filter((p) => {
        const hay = `${p.displayName || ''} ${p.email || ''} ${p.phone || ''} ${p.uid}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 40);
  }, [players, playerSearch]);

  const handleGrantFreeBets = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = selectedUid.trim();
    if (!uid) {
      onStatus({ ok: false, text: 'Select a player or enter a player UID first.' });
      return;
    }
    setGranting(true);
    onStatus(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/crash/free-bets/grant', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          uid,
          count: Math.floor(Number(grantCount)),
          amount: Number(grantAmount),
          note: grantNote.trim(),
        }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        granted?: number;
        amount?: number;
        error?: string;
      }>(res);
      if (res.ok && json?.ok) {
        onStatus({
          ok: true,
          text: `Granted ${json.granted} free bet(s) of KES ${Number(json.amount).toLocaleString()} each.`,
        });
        setGrantNote('');
        void loadData(true);
      } else {
        onStatus({ ok: false, text: json?.error || 'Could not grant free bets.' });
      }
    } finally {
      setGranting(false);
    }
  };

  const handleLaunchRain = async (e: React.FormEvent) => {
    e.preventDefault();
    setLaunchingRain(true);
    onStatus(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/crash/rain', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Number(rainAmount),
          slots: Math.floor(Number(rainSlots)),
          expiresSeconds: Math.max(4, Math.floor(Number(rainSeconds) || 4)),
          message: rainMessage.trim(),
        }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        rain?: AdminRainSummary;
        error?: string;
      }>(res);
      if (res.ok && json?.ok && json.rain) {
        onStatus({
          ok: true,
          text: `Free Bet Rain launched: ${json.rain.totalSlots} × KES ${json.rain.amount.toLocaleString()} now live in Crash chat!`,
        });
        void loadData(true);
      } else {
        onStatus({ ok: false, text: json?.error || 'Could not launch Free Bet Rain.' });
      }
    } finally {
      setLaunchingRain(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#A3F500]/15 border border-[#A3F500]/30 flex items-center justify-center text-[#A3F500] shrink-0">
            <Gift className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Crash Free Bets &amp; Free Bet Rain
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#AAB6C8]">
              Send Crash free bets directly to any player or drop a claimable Rain in live chat for all players.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadData(false)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] hover:border-[#00B8FF] text-xs font-semibold text-slate-700 dark:text-white cursor-pointer transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Give Player Free Bets */}
        <form
          onSubmit={handleGrantFreeBets}
          className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-4 flex flex-col gap-3"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <Gift className="w-4 h-4 text-[#FFB020]" />
            <span>Give Player Free Bets</span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={playerSearch}
              onChange={(e) => setPlayerSearch(e.target.value)}
              placeholder="Search player name, email, phone, or UID..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
          </div>

          <select
            value={selectedUid}
            onChange={(e) => setSelectedUid(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
          >
            <option value="">-- Select player ({filteredPlayers.length}) --</option>
            {filteredPlayers.map((p) => (
              <option key={p.uid} value={p.uid}>
                {(p.displayName || p.email || p.phone || p.uid).slice(0, 32)}
                {p.email && p.displayName ? ` (${p.email})` : ''} · {p.uid.slice(0, 8)}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={selectedUid}
            onChange={(e) => setSelectedUid(e.target.value)}
            placeholder="Or paste exact player UID"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-[11px] text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
          />

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-600 dark:text-[#AAB6C8]">
              Free Bet Count (1–50)
              <input
                type="number"
                min={1}
                max={50}
                value={grantCount}
                onChange={(e) => setGrantCount(Number(e.target.value))}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-600 dark:text-[#AAB6C8]">
              KES Each (10–50,000)
              <input
                type="number"
                min={10}
                max={50000}
                step={10}
                value={grantAmount}
                onChange={(e) => setGrantAmount(Number(e.target.value))}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </label>
          </div>

          <input
            type="text"
            maxLength={120}
            value={grantNote}
            onChange={(e) => setGrantNote(e.target.value)}
            placeholder="Optional note (e.g. VIP loyalty bonus)"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
          />

          <button
            type="submit"
            disabled={granting}
            className="w-full py-2.5 rounded-xl bg-[#FFB020] hover:bg-[#ffbe47] disabled:opacity-50 text-[#071426] text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {granting
                ? 'Granting...'
                : `Give ${Math.max(1, grantCount)} × KES ${Math.max(0, grantAmount).toLocaleString()} Free Bets`}
            </span>
          </button>
        </form>

        {/* Send Free Bet Rain */}
        <form
          onSubmit={handleLaunchRain}
          className="rounded-xl border border-[#A3F500]/30 bg-slate-50 dark:bg-[#14243A] p-4 flex flex-col gap-3"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <CloudRain className="w-4 h-4 text-[#A3F500]" />
            <span>Launch Free Bet Rain (All Clients)</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-600 dark:text-[#AAB6C8]">
              KES / Claim
              <input
                type="number"
                min={10}
                max={5000}
                step={10}
                value={rainAmount}
                onChange={(e) => setRainAmount(Number(e.target.value))}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-600 dark:text-[#AAB6C8]">
              Claims (1–500)
              <input
                type="number"
                min={1}
                max={500}
                value={rainSlots}
                onChange={(e) => setRainSlots(Number(e.target.value))}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-600 dark:text-[#AAB6C8]">
              Expires (sec)
              <input
                type="number"
                min={4}
                max={300}
                value={rainSeconds}
                onChange={(e) => setRainSeconds(Number(e.target.value))}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { amount: 20, slots: 25 },
              { amount: 50, slots: 20 },
              { amount: 100, slots: 10 },
              { amount: 200, slots: 15 },
            ].map((preset) => (
              <button
                key={`${preset.amount}-${preset.slots}`}
                type="button"
                onClick={() => {
                  setRainAmount(preset.amount);
                  setRainSlots(preset.slots);
                }}
                className="px-2 py-1 rounded-md border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[10px] font-mono font-bold text-slate-600 dark:text-[#AAB6C8] hover:border-[#A3F500] hover:text-[#A3F500] cursor-pointer transition-colors"
              >
                {preset.slots} × KES {preset.amount}
              </button>
            ))}
          </div>

          <input
            type="text"
            maxLength={140}
            value={rainMessage}
            onChange={(e) => setRainMessage(e.target.value)}
            placeholder="Rain message shown in Crash chat"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
          />

          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#AAB6C8]">
            Total pool: KES {(Math.max(0, rainAmount) * Math.max(0, rainSlots)).toLocaleString()} (1 claim per player)
          </div>

          <button
            type="submit"
            disabled={launchingRain}
            className="w-full py-2.5 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-50 text-[#071426] text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <CloudRain className="w-3.5 h-3.5" />
            <span>{launchingRain ? 'Dropping Rain...' : 'Drop Free Bet Rain Now'}</span>
          </button>
        </form>
      </div>

      {/* Active Rain Drops & Player Balances */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3.5">
          <div className="font-bold text-slate-700 dark:text-white mb-2 flex items-center gap-1.5">
            <CloudRain className="w-3.5 h-3.5 text-[#A3F500]" />
            <span>Recent Rain Drops</span>
          </div>
          {rains.length === 0 ? (
            <div className="text-[#64748B] text-[11px]">No rain drops launched yet.</div>
          ) : (
            <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
              {rains.slice(0, 6).map((r) => {
                const liveActive = r.active && nowMs < r.expiresAtMs && r.remainingSlots > 0;
                const secsLeft = Math.max(0, Math.ceil((r.expiresAtMs - nowMs) / 1000));
                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-[#071426] border border-slate-200 dark:border-[#30445F] px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        KES {(Number(r.amount) || 0).toLocaleString()} × {r.totalSlots}
                      </div>
                      <div className="text-[10px] text-[#AAB6C8] truncate">{r.message}</div>
                    </div>
                    <span
                      className={`shrink-0 font-mono tabular-nums text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        liveActive
                          ? 'bg-[#22C55E]/15 text-[#22C55E]'
                          : 'bg-[#64748B]/15 text-[#AAB6C8]'
                      }`}
                    >
                      {r.claimedCount}/{r.totalSlots} · {liveActive ? `${secsLeft}s` : 'Expired'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3.5">
          <div className="font-bold text-slate-700 dark:text-white mb-2 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#FFB020]" />
            <span>Players with Free Bets</span>
          </div>
          {freeBetUsers.length === 0 ? (
            <div className="text-[#64748B] text-[11px]">No free bets granted yet.</div>
          ) : (
            <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
              {freeBetUsers.slice(0, 8).map((u) => (
                <div
                  key={u.uid}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-[#071426] border border-slate-200 dark:border-[#30445F] px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {u.displayName}
                    </div>
                    <div className="text-[10px] font-mono text-[#64748B] truncate">{u.uid}</div>
                  </div>
                  <span className="shrink-0 font-mono tabular-nums text-[10px] font-bold text-[#FFB020]">
                    {u.unusedCount} left (KES {(Number(u.unusedValue) || 0).toLocaleString()})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
