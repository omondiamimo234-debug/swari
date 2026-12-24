import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Flame,
  Gamepad2,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { auth } from '../../firebase';
import { CasinoHouseMode } from '../../types/sportsbook';
import { safeParseJson } from '../../utils/safeFetch';
import { AdminCrashPromosPanel } from './AdminCrashPromosPanel';

interface CrashPredictionItem {
  roundKey: string;
  roundIndex: number;
  crashPoint: number;
  overridden: boolean;
  startsInSec: number;
}

interface AdminCrashGameSnapshot {
  gameId: string;
  title: string;
  provider: string;
  phase: 'waiting' | 'flying' | 'crashed';
  countdown: number;
  liveMultiplier: number;
  currentCrashPoint: number;
  currentRoundKey: string;
  currentOverridden: boolean;
  nextPredictions: CrashPredictionItem[];
  rule: {
    mode: CasinoHouseMode;
    winRatePct: number;
    maxMultiplierCap: number;
    paused: boolean;
    forcedQueue: Array<{ id: string; label: string; createdAtIso: string }>;
  };
}

interface AdminOtherGameSnapshot {
  gameId: string;
  title: string;
  category: string;
  engine: string;
  provider: string;
  rule: {
    mode: CasinoHouseMode;
    winRatePct: number;
    maxMultiplierCap: number;
    paused: boolean;
    forcedQueue: Array<{ id: string; label: string; createdAtIso: string }>;
  };
  forcedCount: number;
  nextPrediction: {
    predictionId: string;
    gameId: string;
    engine: string;
    source: 'forced' | 'rng';
    summary: string;
    winProbabilityPct: number;
    payload: Record<string, unknown>;
    generatedAtIso: string;
  };
}

interface AdminCasinoSnapshot {
  globalMode: CasinoHouseMode;
  globalWinRatePct: number;
  maxMultiplierCap: number;
  pausedGames: string[];
  crashGames: AdminCrashGameSnapshot[];
  otherGames: AdminOtherGameSnapshot[];
  recentOutcomes: Array<{
    id: string;
    gameId: string;
    gameTitle: string;
    engine: string;
    summary: string;
    source: 'forced' | 'rng';
    createdAtIso: string;
  }>;
  updatedAtIso: string;
}

interface AdminCasinoControlPanelProps {
  onStatus: (msg: { ok: boolean; text: string } | null) => void;
}

const MODE_LABELS: Record<CasinoHouseMode, { label: string; desc: string; className: string }> = {
  house_favor: {
    label: 'House Favor',
    desc: 'Lower player win rate',
    className: 'border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]',
  },
  balanced: {
    label: 'Balanced',
    desc: 'Standard fair odds',
    className: 'border-[#FFB020]/40 bg-[#FFB020]/15 text-[#FFB020]',
  },
  player_boost: {
    label: 'Player Boost',
    desc: 'Higher player win rate',
    className: 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]',
  },
};

function notifyLocalClients(snapshot?: AdminCasinoSnapshot) {
  if (!snapshot) return;
  try {
    window.dispatchEvent(
      new CustomEvent('swaribet:casino-control-updated', {
        detail: {
          globalMode: snapshot.globalMode,
          globalWinRatePct: snapshot.globalWinRatePct,
          maxMultiplierCap: snapshot.maxMultiplierCap,
          pausedGames: snapshot.pausedGames,
          updatedAtIso: snapshot.updatedAtIso,
        },
      })
    );
  } catch {
    // ignore
  }
}

export const AdminCasinoControlPanel: React.FC<AdminCasinoControlPanelProps> = ({ onStatus }) => {
  const [snapshot, setSnapshot] = useState<AdminCasinoSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [livePoll, setLivePoll] = useState(true);

  const [globalMode, setGlobalMode] = useState<CasinoHouseMode>('balanced');
  const [globalWinRate, setGlobalWinRate] = useState(42);
  const [globalMaxCap, setGlobalMaxCap] = useState(50);
  const hydratedGlobalsRef = useRef(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [engineFilter, setEngineFilter] = useState('all');

  // Crash game custom next-multiplier inputs
  const [crashInputs, setCrashInputs] = useState<Record<string, string>>({});

  // Non-crash custom force outcome inputs per gameId
  const [rouletteNums, setRouletteNums] = useState<Record<string, string>>({});
  const [slotMults, setSlotMults] = useState<Record<string, string>>({});
  const [minesSafe, setMinesSafe] = useState<Record<string, string>>({});
  const [plinkoBuckets, setPlinkoBuckets] = useState<Record<string, string>>({});
  const [wheelSegs, setWheelSegs] = useState<Record<string, string>>({});
  const [limboMults, setLimboMults] = useState<Record<string, string>>({});
  const [virtualGoals, setVirtualGoals] = useState<Record<string, { h: string; a: string; box: string }>>({});
  const [gameCapInputs, setGameCapInputs] = useState<Record<string, string>>({});
  const [gameWinInputs, setGameWinInputs] = useState<Record<string, string>>({});

  const fetchSnapshot = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        if (!silent) setLoading(false);
        return;
      }
      const res = await fetch('/api/admin/casino-control', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await safeParseJson<{ ok?: boolean; snapshot?: AdminCasinoSnapshot; error?: string }>(res);
      if (res.ok && json?.ok && json.snapshot) {
        setSnapshot(json.snapshot);
        if (!hydratedGlobalsRef.current) {
          setGlobalMode(json.snapshot.globalMode);
          setGlobalWinRate(json.snapshot.globalWinRatePct);
          setGlobalMaxCap(json.snapshot.maxMultiplierCap);
          hydratedGlobalsRef.current = true;
        }
      } else if (!silent && json?.error) {
        onStatus({ ok: false, text: json.error });
      }
    } catch {
      if (!silent) onStatus({ ok: false, text: 'Could not load live casino control panel.' });
    } finally {
      if (!silent) setLoading(false);
    }
  }, [onStatus]);

  useEffect(() => {
    void fetchSnapshot(false);
  }, [fetchSnapshot]);

  useEffect(() => {
    if (!livePoll) return;
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void fetchSnapshot(true);
    }, 4000);
    return () => window.clearInterval(id);
  }, [livePoll, fetchSnapshot]);

  const handleSaveGlobal = async () => {
    setSavingGlobal(true);
    onStatus(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/casino-control', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          globalMode,
          globalWinRatePct: Number(globalWinRate),
          maxMultiplierCap: Number(globalMaxCap),
        }),
      });
      const json = await safeParseJson<{ ok?: boolean; snapshot?: AdminCasinoSnapshot; error?: string }>(res);
      if (res.ok && json?.ok && json.snapshot) {
        setSnapshot(json.snapshot);
        notifyLocalClients(json.snapshot);
        onStatus({
          ok: true,
          text: `Saved global casino control: ${MODE_LABELS[globalMode].label}, ${globalWinRate}% win rate, ${globalMaxCap}x max cap.`,
        });
      } else {
        onStatus({ ok: false, text: json?.error || 'Could not save global casino controls.' });
      }
    } finally {
      setSavingGlobal(false);
    }
  };

  const patchGame = async (
    gameId: string,
    patch: { mode?: CasinoHouseMode; winRatePct?: number; maxMultiplierCap?: number; paused?: boolean },
    successMsg: string
  ) => {
    setBusyKey(`patch:${gameId}`);
    onStatus(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/casino-control', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ gamePatch: { gameId, ...patch } }),
      });
      const json = await safeParseJson<{ ok?: boolean; snapshot?: AdminCasinoSnapshot; error?: string }>(res);
      if (res.ok && json?.ok && json.snapshot) {
        setSnapshot(json.snapshot);
        notifyLocalClients(json.snapshot);
        onStatus({ ok: true, text: successMsg });
      } else {
        onStatus({ ok: false, text: json?.error || 'Could not update game setting.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const sendPrediction = async (
    gameId: string,
    body: { clear?: boolean; payload?: Record<string, unknown>; label?: string },
    successMsg: string
  ) => {
    setBusyKey(`pred:${gameId}`);
    onStatus(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/casino-control/predict', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameId, ...body }),
      });
      const json = await safeParseJson<{ ok?: boolean; snapshot?: AdminCasinoSnapshot; error?: string }>(res);
      if (res.ok && json?.ok && json.snapshot) {
        setSnapshot(json.snapshot);
        onStatus({ ok: true, text: successMsg });
      } else {
        onStatus({ ok: false, text: json?.error || 'Could not apply prediction override.' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const engineOptions = useMemo(() => {
    const set = new Set<string>();
    for (const g of snapshot?.otherGames || []) set.add(g.engine);
    return ['all', ...Array.from(set).sort()];
  }, [snapshot?.otherGames]);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (snapshot?.otherGames || []).filter((g) => {
      if (engineFilter !== 'all' && g.engine !== engineFilter) return false;
      if (!q) return true;
      return `${g.title} ${g.gameId} ${g.provider} ${g.engine} ${g.category}`.toLowerCase().includes(q);
    });
  }, [snapshot?.otherGames, searchQuery, engineFilter]);

  if (loading && !snapshot) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-10 text-center text-xs text-slate-400 dark:text-[#AAB6C8]">
        Loading live casino controls &amp; next predictions...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Global Control Bar */}
      <AdminCrashPromosPanel onStatus={onStatus} />

      <div className="rounded-2xl border border-[#FFB020]/35 bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFB020]/15 border border-[#FFB020]/35 flex items-center justify-center text-[#FFB020] shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Global Casino Control &amp; Live Prediction Engine
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#AAB6C8]">
                Global 95% RTP heavy-tail engine (5% sustainable house edge) reaching up to 30,000× across all crash games. Admin settings apply globally.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              disabled={savingGlobal}
              onClick={() => {
                void (async () => {
                  setSavingGlobal(true);
                  onStatus(null);
                  try {
                    const token = await auth.currentUser?.getIdToken();
                    if (!token) return;
                    const res = await fetch('/api/admin/casino-control', {
                      method: 'PUT',
                      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                      body: JSON.stringify({ pausedGames: [] }),
                    });
                    const json = await safeParseJson<{ ok?: boolean; snapshot?: AdminCasinoSnapshot; error?: string }>(res);
                    if (res.ok && json?.ok && json.snapshot) {
                      setSnapshot(json.snapshot);
                      onStatus({ ok: true, text: 'All casino & crash games enabled LIVE (0 disabled).' });
                    } else {
                      onStatus({ ok: false, text: json?.error || 'Could not enable all games.' });
                    }
                  } finally {
                    setSavingGlobal(false);
                  }
                })();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#A3F500]/50 bg-[#A3F500]/15 hover:bg-[#A3F500]/25 text-xs font-extrabold text-[#A3F500] cursor-pointer transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Enable All Live</span>
            </button>
            <button
              type="button"
              onClick={() => setLivePoll((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                livePoll
                  ? 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]'
                  : 'border-slate-300 dark:border-[#30445F] text-slate-500 dark:text-[#64748B]'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{livePoll ? 'Live 4s' : 'Paused Sync'}</span>
            </button>
            <button
              type="button"
              onClick={() => void fetchSnapshot(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] hover:border-[#00B8FF] text-xs font-semibold text-slate-700 dark:text-white cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2 border-t border-slate-200 dark:border-[#30445F]">
          <div className="md:col-span-5 flex flex-col gap-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-[#AAB6C8]">
              House Mode
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['house_favor', 'balanced', 'player_boost'] as CasinoHouseMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setGlobalMode(m);
                    setGlobalWinRate(m === 'house_favor' ? 28 : m === 'player_boost' ? 68 : 42);
                  }}
                  className={`px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    globalMode === m
                      ? MODE_LABELS[m].className
                      : 'border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-slate-600 dark:text-[#AAB6C8]'
                  }`}
                >
                  <div className="text-[11px] font-bold">{MODE_LABELS[m].label}</div>
                  <div className="text-[10px] opacity-80">{MODE_LABELS[m].desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-3 flex flex-col gap-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-[#AAB6C8]">
              Global Win Rate: <span className="font-mono tabular-nums text-[#A3F500]">{globalWinRate}%</span>
            </label>
            <input
              type="range"
              min={5}
              max={95}
              value={globalWinRate}
              onChange={(e) => setGlobalWinRate(Number(e.target.value))}
              className="w-full accent-[#A3F500] mt-2"
            />
            <div className="flex justify-between text-[10px] font-mono text-[#64748B]">
              <span>5% (Tight)</span>
              <span>95% (Loose)</span>
            </div>
          </div>

          <div className="md:col-span-2 flex flex-col gap-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-[#AAB6C8]">
              Max Cap (up to 30,000×)
            </label>
            <input
              type="number"
              min={1.05}
              max={30000}
              step={1}
              value={globalMaxCap}
              onChange={(e) => setGlobalMaxCap(Number(e.target.value))}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
            <div className="flex flex-wrap gap-1">
              {[50, 300, 1000, 30000].map((cap) => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => setGlobalMaxCap(cap)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer border ${
                    globalMaxCap === cap
                      ? 'border-[#A3F500] bg-[#A3F500]/20 text-[#A3F500]'
                      : 'border-slate-200 dark:border-[#30445F] text-[#64748B] hover:text-white'
                  }`}
                >
                  {cap >= 1000 ? `${cap / 1000}k×` : `${cap}×`}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-2 flex items-end">
            <button
              type="button"
              disabled={savingGlobal}
              onClick={() => void handleSaveGlobal()}
              className="w-full px-4 py-2.5 rounded-xl bg-[#A3F500] hover:bg-[#93DF00] disabled:opacity-60 text-[#071426] text-xs font-extrabold cursor-pointer min-h-[40px] transition-colors"
            >
              {savingGlobal ? 'Saving...' : 'Apply Global'}
            </button>
          </div>
        </div>
      </div>

      {/* Live Crash Games Section */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-[#EF4444]" />
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              Live Crash Games &amp; Upcoming Crash Predictions ({snapshot?.crashGames.length || 0})
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-[#EF4444] flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" />
            Admin-Only Forecast
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {(snapshot?.crashGames || []).map((cg) => {
            const inputVal = crashInputs[cg.gameId] ?? '2.50';
            const isPaused = cg.rule.paused;
            return (
              <div
                key={cg.gameId}
                className={`rounded-xl border p-4 flex flex-col gap-3 ${
                  isPaused
                    ? 'border-[#FFB020]/45 bg-[#FFB020]/5'
                    : 'border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {cg.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono tabular-nums ${
                          cg.phase === 'flying'
                            ? 'bg-[#22C55E]/20 text-[#22C55E]'
                            : cg.phase === 'crashed'
                            ? 'bg-[#EF4444]/20 text-[#EF4444]'
                            : 'bg-[#00B8FF]/20 text-[#00B8FF]'
                        }`}
                      >
                        {cg.phase === 'flying'
                          ? `FLYING ${cg.liveMultiplier.toFixed(2)}x`
                          : cg.phase === 'waiting'
                          ? `NEXT IN ${cg.countdown}s`
                          : 'CRASHED'}
                      </span>
                      {isPaused && (
                        <span className="px-2 py-0.5 rounded bg-[#FFB020]/20 text-[#FFB020] text-[10px] font-bold uppercase">
                          Paused
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8] mt-0.5">
                      {cg.provider} · Cap {cg.rule.maxMultiplierCap}x · Mode {MODE_LABELS[cg.rule.mode].label} ({cg.rule.winRatePct}%)
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busyKey === `patch:${cg.gameId}`}
                    onClick={() =>
                      void patchGame(
                        cg.gameId,
                        { paused: !isPaused },
                        `${cg.title} ${!isPaused ? 'paused' : 'resumed'} for all players.`
                      )
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      isPaused
                        ? 'bg-[#A3F500] text-[#071426]'
                        : 'bg-slate-200 dark:bg-[#071426] border border-transparent dark:border-[#30445F] text-slate-700 dark:text-[#AAB6C8] hover:bg-[#FFB020] hover:text-[#071426]'
                    }`}
                  >
                    {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                    <span>{isPaused ? 'Resume' : 'Pause'}</span>
                  </button>
                </div>

                {/* Current Round Secret Crash Point */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-2">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-[#EF4444]">
                      Current Round Secret Crash Point
                    </div>
                    <div className="font-mono text-lg font-black text-[#EF4444] tabular-nums">
                      {cg.currentCrashPoint.toFixed(2)}x
                      {cg.currentOverridden && (
                        <span className="ml-2 text-[10px] font-bold uppercase text-[#FFB020]">
                          (Forced)
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busyKey === `pred:${cg.gameId}` || cg.phase === 'crashed'}
                    onClick={() =>
                      void sendPrediction(
                        cg.gameId,
                        { payload: { action: 'crash_now' }, label: 'Instant Crash' },
                        `Triggered instant crash on ${cg.title}!`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Crash Now!</span>
                  </button>
                </div>

                {/* Next 5 Predictions */}
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-[#64748B] mb-1.5">
                    Next {cg.nextPredictions.length} Upcoming Rounds
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {cg.nextPredictions.slice(0, 5).map((np, i) => (
                      <div
                        key={np.roundKey}
                        className={`rounded-lg border p-2 text-center font-mono ${
                          np.overridden
                            ? 'border-[#FFB020]/50 bg-[#FFB020]/15'
                            : 'border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426]'
                        }`}
                      >
                        <div className="text-[9px] text-[#64748B]">
                          {i === 0 ? 'NEXT' : `+${i + 1}`}
                        </div>
                        <div
                          className={`text-xs font-black tabular-nums ${
                            np.crashPoint >= 5
                              ? 'text-[#FFB020]'
                              : np.crashPoint >= 2
                              ? 'text-[#22C55E]'
                              : 'text-[#EF4444]'
                          }`}
                        >
                          {np.crashPoint.toFixed(2)}x
                        </div>
                        {np.overridden && (
                          <div className="text-[8px] font-bold uppercase text-[#FFB020]">Forced</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Force Next Multiplier */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={1.01}
                    max={1000}
                    step={0.05}
                    value={inputVal}
                    onChange={(e) =>
                      setCrashInputs((prev) => ({ ...prev, [cg.gameId]: e.target.value }))
                    }
                    placeholder="e.g. 1.20 or 12.50"
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                  />
                  <button
                    type="button"
                    disabled={busyKey === `pred:${cg.gameId}`}
                    onClick={() => {
                      const val = Number(inputVal);
                      if (!Number.isFinite(val) || val < 1.01) {
                        onStatus({ ok: false, text: 'Enter a valid multiplier >= 1.01.' });
                        return;
                      }
                      void sendPrediction(
                        cg.gameId,
                        { payload: { target: 'next', crashPoint: val }, label: `Force ${val.toFixed(2)}x` },
                        `Locked ${cg.title} NEXT round to crash at ${val.toFixed(2)}x.`
                      );
                    }}
                    className="px-3 py-2 rounded-lg bg-[#FFB020] hover:bg-[#F59E0B] text-[#071426] text-xs font-extrabold whitespace-nowrap cursor-pointer"
                  >
                    Force Next Round
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const presets = [1.05, 1.5, 2.2, 10];
                      const current = Number(inputVal);
                      const next = presets.find((x) => x > current + 0.01) ?? presets[0];
                      setCrashInputs((prev) => ({ ...prev, [cg.gameId]: String(next) }));
                    }}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-[#30445F] text-[10px] font-mono text-slate-500 dark:text-[#AAB6C8] hover:border-[#00B8FF] cursor-pointer"
                    title="Cycle preset multiplier"
                  >
                    Preset
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* All Other Casino Games */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-[#A3F500]" />
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              All Casino Games Control &amp; Next Prediction ({filteredGames.length})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search games..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white w-44 sm:w-56 focus:outline-none focus:border-[#A3F500]"
              />
            </div>
            <select
              value={engineFilter}
              onChange={(e) => setEngineFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-800 dark:text-white focus:outline-none focus:border-[#A3F500]"
            >
              {engineOptions.map((eng) => (
                <option key={eng} value={eng}>
                  {eng === 'all' ? 'All Engines' : eng.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredGames.map((g) => {
            const isPaused = g.rule.paused;
            const isLimbo = g.gameId.toLowerCase().includes('limbo');
            const isBox = g.gameId.toLowerCase().includes('box') || g.gameId.toLowerCase().includes('pick');
            const winInput = gameWinInputs[g.gameId] ?? String(g.rule.winRatePct);
            const capInput = gameCapInputs[g.gameId] ?? String(g.rule.maxMultiplierCap);

            return (
              <div
                key={g.gameId}
                className={`rounded-xl border p-3.5 flex flex-col gap-2.5 ${
                  isPaused
                    ? 'border-[#FFB020]/45 bg-[#FFB020]/5'
                    : 'border-slate-200 dark:border-[#30445F] bg-slate-50/60 dark:bg-[#14243A]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {g.title}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 dark:text-[#64748B] uppercase">
                      {g.engine} · {g.provider}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === `patch:${g.gameId}`}
                    onClick={() =>
                      void patchGame(
                        g.gameId,
                        { paused: !isPaused },
                        `${g.title} ${!isPaused ? 'disabled' : 'enabled'} (saved to Neon).`
                      )
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-bold shrink-0 cursor-pointer ${
                      isPaused
                        ? 'bg-[#A3F500] text-[#071426]'
                        : 'bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/25'
                    }`}
                  >
                    {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                    {isPaused ? 'Enable' : 'Disable'}
                  </button>
                </div>

                {/* Live Next Prediction */}
                <div className="rounded-lg border border-[#00B8FF]/30 bg-[#00B8FF]/10 px-2.5 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase text-[#00B8FF]">
                      <Sparkles className="w-3 h-3" />
                      <span>Next Prediction ({g.nextPrediction.source === 'forced' ? 'FORCED' : 'RNG'})</span>
                      {g.forcedCount > 0 && (
                        <span className="text-[#FFB020]">· {g.forcedCount} queued</span>
                      )}
                    </div>
                    <div className="text-xs font-mono font-bold text-slate-900 dark:text-white truncate mt-0.5">
                      {g.nextPrediction.summary}
                    </div>
                  </div>
                  {g.forcedCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        void sendPrediction(
                          g.gameId,
                          { clear: true },
                          `Cleared forced queue for ${g.title}.`
                        )
                      }
                      className="p-1.5 rounded bg-[#EF4444]/20 text-[#EF4444] hover:bg-[#EF4444]/30 cursor-pointer shrink-0"
                      title="Clear forced queue"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Per-Game Rule Override */}
                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    value={g.rule.mode}
                    onChange={(e) =>
                      void patchGame(
                        g.gameId,
                        { mode: e.target.value as CasinoHouseMode },
                        `Updated ${g.title} mode.`
                      )
                    }
                    className="px-1.5 py-1.5 rounded border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[10px] font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#A3F500]"
                  >
                    <option value="house_favor">House</option>
                    <option value="balanced">Balanced</option>
                    <option value="player_boost">Boost</option>
                  </select>
                  <input
                    type="number"
                    min={5}
                    max={95}
                    value={winInput}
                    onChange={(e) =>
                      setGameWinInputs((prev) => ({ ...prev, [g.gameId]: e.target.value }))
                    }
                    onBlur={() => {
                      const val = Number(winInput);
                      if (Number.isFinite(val) && val !== g.rule.winRatePct) {
                        void patchGame(
                          g.gameId,
                          { winRatePct: val },
                          `Set ${g.title} win rate to ${val}%.`
                        );
                      }
                    }}
                    className="px-1.5 py-1.5 rounded border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[10px] font-mono text-slate-800 dark:text-white focus:outline-none focus:border-[#A3F500]"
                    title="Win Rate %"
                  />
                  <input
                    type="number"
                    min={1.05}
                    max={30000}
                    step={1}
                    value={capInput}
                    onChange={(e) =>
                      setGameCapInputs((prev) => ({ ...prev, [g.gameId]: e.target.value }))
                    }
                    onBlur={() => {
                      const val = Number(capInput);
                      if (Number.isFinite(val) && val !== g.rule.maxMultiplierCap) {
                        void patchGame(
                          g.gameId,
                          { maxMultiplierCap: val },
                          `Set ${g.title} max cap to ${val}x.`
                        );
                      }
                    }}
                    className="px-1.5 py-1.5 rounded border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[10px] font-mono text-slate-800 dark:text-white focus:outline-none focus:border-[#A3F500]"
                    title="Max Multiplier Cap"
                  />
                </div>

                {/* Engine-Specific Force Next Outcome */}
                <div className="pt-1 border-t border-slate-200/60 dark:border-[#30445F] flex flex-wrap items-center gap-1.5">
                  {g.engine === 'roulette' && (
                    <>
                      <input
                        type="number"
                        min={0}
                        max={36}
                        value={rouletteNums[g.gameId] ?? '17'}
                        onChange={(e) =>
                          setRouletteNums((p) => ({ ...p, [g.gameId]: e.target.value }))
                        }
                        className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-[11px] text-slate-900 dark:text-white"
                        placeholder="0-36"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const num = Math.max(0, Math.min(36, Math.round(Number(rouletteNums[g.gameId] ?? 17))));
                          void sendPrediction(
                            g.gameId,
                            { payload: { number: num }, label: `Roulette #${num}` },
                            `Forced next ${g.title} spin to #${num}.`
                          );
                        }}
                        className="px-2.5 py-1 rounded bg-[#FFB020] text-[#071426] text-[10px] font-extrabold cursor-pointer"
                      >
                        Force Number
                      </button>
                    </>
                  )}

                  {g.engine === 'slot' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void sendPrediction(
                            g.gameId,
                            { payload: { outcome: 'loss', targetMultiplier: 0 }, label: 'Force Loss (0x)' },
                            `Forced next ${g.title} spin to Loss.`
                          )
                        }
                        className="px-2 py-1 rounded bg-[#EF4444]/20 text-[#EF4444] text-[10px] font-bold cursor-pointer"
                      >
                        Loss
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const mult = Math.max(1.2, Number(slotMults[g.gameId] || 3));
                          void sendPrediction(
                            g.gameId,
                            { payload: { outcome: 'win', targetMultiplier: mult }, label: `Force Win ${mult}x` },
                            `Forced next ${g.title} spin to ${mult}x Win.`
                          );
                        }}
                        className="px-2 py-1 rounded bg-[#22C55E]/20 text-[#22C55E] text-[10px] font-bold cursor-pointer"
                      >
                        Win
                      </button>
                      <input
                        type="number"
                        min={1.2}
                        max={250}
                        step={0.5}
                        value={slotMults[g.gameId] ?? '5'}
                        onChange={(e) => setSlotMults((p) => ({ ...p, [g.gameId]: e.target.value }))}
                        className="w-14 px-1.5 py-1 rounded border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-[10px] text-slate-900 dark:text-white"
                        title="Target multiplier"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const mult = Math.max(5, Number(slotMults[g.gameId] || 15));
                          void sendPrediction(
                            g.gameId,
                            { payload: { outcome: 'big_win', targetMultiplier: mult }, label: `Big Win ${mult}x` },
                            `Forced next ${g.title} spin to ${mult}x Big Win.`
                          );
                        }}
                        className="px-2 py-1 rounded bg-[#FFB020] text-[#071426] text-[10px] font-bold cursor-pointer"
                      >
                        Big
                      </button>
                    </>
                  )}

                  {g.engine === 'mines' && (
                    <>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={minesSafe[g.gameId] ?? '2'}
                        onChange={(e) => setMinesSafe((p) => ({ ...p, [g.gameId]: e.target.value }))}
                        className="w-14 px-2 py-1 rounded border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-[11px] text-slate-900 dark:text-white"
                        title="Safe clicks before hitting a mine"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const safe = Math.max(0, Math.min(20, Math.round(Number(minesSafe[g.gameId] ?? 2))));
                          void sendPrediction(
                            g.gameId,
                            { payload: { safeClicksAllowed: safe }, label: `${safe} safe clicks` },
                            `Locked ${g.title} next round to ${safe} safe clicks.`
                          );
                        }}
                        className="px-2.5 py-1 rounded bg-[#FFB020] text-[#071426] text-[10px] font-extrabold cursor-pointer"
                      >
                        Force Safe Clicks
                      </button>
                    </>
                  )}

                  {g.engine === 'plinko' && (
                    <>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={plinkoBuckets[g.gameId] ?? '5'}
                        onChange={(e) =>
                          setPlinkoBuckets((p) => ({ ...p, [g.gameId]: e.target.value }))
                        }
                        className="w-14 px-2 py-1 rounded border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-[11px] text-slate-900 dark:text-white"
                        title="Bucket index 0-10"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const b = Math.max(0, Math.min(10, Math.round(Number(plinkoBuckets[g.gameId] ?? 5))));
                          void sendPrediction(
                            g.gameId,
                            { payload: { bucketIndex: b }, label: `Bucket #${b}` },
                            `Forced next ${g.title} drop to bucket #${b}.`
                          );
                        }}
                        className="px-2.5 py-1 rounded bg-[#FFB020] text-[#071426] text-[10px] font-extrabold cursor-pointer"
                      >
                        Force Bucket (0–10)
                      </button>
                    </>
                  )}

                  {g.engine === 'wheel' && (
                    <>
                      <input
                        type="number"
                        min={0}
                        max={23}
                        value={wheelSegs[g.gameId] ?? '0'}
                        onChange={(e) => setWheelSegs((p) => ({ ...p, [g.gameId]: e.target.value }))}
                        className="w-14 px-2 py-1 rounded border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-[11px] text-slate-900 dark:text-white"
                        title="Segment 0-23"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const s = Math.max(0, Math.min(23, Math.round(Number(wheelSegs[g.gameId] ?? 0))));
                          void sendPrediction(
                            g.gameId,
                            { payload: { segmentIndex: s }, label: `Segment #${s}` },
                            `Forced next ${g.title} spin to segment #${s}.`
                          );
                        }}
                        className="px-2.5 py-1 rounded bg-[#FFB020] text-[#071426] text-[10px] font-extrabold cursor-pointer"
                      >
                        Force Segment (0–23)
                      </button>
                    </>
                  )}

                  {(g.engine === 'limbo' || (g.engine === 'dice' && isLimbo)) && (
                    <>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        step={0.1}
                        value={limboMults[g.gameId] ?? '1.20'}
                        onChange={(e) => setLimboMults((p) => ({ ...p, [g.gameId]: e.target.value }))}
                        className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-[11px] text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const m = Math.max(1.0, Number(limboMults[g.gameId] ?? 1.2));
                          void sendPrediction(
                            g.gameId,
                            {
                              payload: { limboCrash: m, outcome: m >= 2 ? 'win' : 'loss' },
                              label: `Limbo ${m.toFixed(2)}x`,
                            },
                            `Forced next ${g.title} crash to ${m.toFixed(2)}x.`
                          );
                        }}
                        className="px-2.5 py-1 rounded bg-[#FFB020] text-[#071426] text-[10px] font-extrabold cursor-pointer"
                      >
                        Force Multiplier
                      </button>
                    </>
                  )}

                  {g.engine === 'dice' && !isLimbo && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void sendPrediction(
                            g.gameId,
                            { payload: { outcome: 'win' }, label: 'Force Dice Win' },
                            `Forced next ${g.title} roll to Player Win.`
                          )
                        }
                        className="px-2.5 py-1 rounded bg-[#22C55E]/20 text-[#22C55E] text-[10px] font-bold cursor-pointer"
                      >
                        Force Win
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void sendPrediction(
                            g.gameId,
                            { payload: { outcome: 'loss' }, label: 'Force Dice Loss' },
                            `Forced next ${g.title} roll to House Win.`
                          )
                        }
                        className="px-2.5 py-1 rounded bg-[#EF4444]/20 text-[#EF4444] text-[10px] font-bold cursor-pointer"
                      >
                        Force Loss
                      </button>
                    </>
                  )}

                  {(g.engine === 'blackjack' || g.engine === 'baccarat') && (
                    <>
                      {(['player', 'dealer', 'tie'] as const).map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() =>
                            void sendPrediction(
                              g.gameId,
                              { payload: { winner: w }, label: `Winner: ${w.toUpperCase()}` },
                              `Forced next ${g.title} winner to ${w.toUpperCase()}.`
                            )
                          }
                          className={`px-2 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                            w === 'player'
                              ? 'bg-[#22C55E]/20 text-[#22C55E]'
                              : w === 'dealer'
                              ? 'bg-[#EF4444]/20 text-[#EF4444]'
                              : 'bg-[#00B8FF]/20 text-[#00B8FF]'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </>
                  )}

                  {g.engine === 'virtual' && isBox && (
                    <>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        step={0.5}
                        value={virtualGoals[g.gameId]?.box ?? '2'}
                        onChange={(e) =>
                          setVirtualGoals((p) => ({
                            ...p,
                            [g.gameId]: { h: p[g.gameId]?.h ?? '1', a: p[g.gameId]?.a ?? '0', box: e.target.value },
                          }))
                        }
                        className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-[11px] text-slate-900 dark:text-white"
                        placeholder="mult"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const boxMult = Math.max(0, Number(virtualGoals[g.gameId]?.box ?? 2));
                          void sendPrediction(
                            g.gameId,
                            { payload: { boxMult }, label: `Box ${boxMult}x` },
                            `Forced next ${g.title} box to ${boxMult}x.`
                          );
                        }}
                        className="px-2.5 py-1 rounded bg-[#FFB020] text-[#071426] text-[10px] font-extrabold cursor-pointer"
                      >
                        Force Box Mult
                      </button>
                    </>
                  )}

                  {g.engine === 'virtual' && !isBox && (
                    <>
                      <input
                        type="number"
                        min={0}
                        max={9}
                        value={virtualGoals[g.gameId]?.h ?? '2'}
                        onChange={(e) =>
                          setVirtualGoals((p) => ({
                            ...p,
                            [g.gameId]: { h: e.target.value, a: p[g.gameId]?.a ?? '1', box: p[g.gameId]?.box ?? '2' },
                          }))
                        }
                        className="w-12 px-1.5 py-1 rounded border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-[11px] text-slate-900 dark:text-white"
                        title="Home goals"
                      />
                      <span className="text-[10px] font-mono text-[#64748B]">–</span>
                      <input
                        type="number"
                        min={0}
                        max={9}
                        value={virtualGoals[g.gameId]?.a ?? '1'}
                        onChange={(e) =>
                          setVirtualGoals((p) => ({
                            ...p,
                            [g.gameId]: { h: p[g.gameId]?.h ?? '2', a: e.target.value, box: p[g.gameId]?.box ?? '2' },
                          }))
                        }
                        className="w-12 px-1.5 py-1 rounded border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-[11px] text-slate-900 dark:text-white"
                        title="Away goals"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const h = Math.max(0, Math.min(9, Math.round(Number(virtualGoals[g.gameId]?.h ?? 2))));
                          const a = Math.max(0, Math.min(9, Math.round(Number(virtualGoals[g.gameId]?.a ?? 1))));
                          const winner = h > a ? 'home' : a > h ? 'away' : 'draw';
                          void sendPrediction(
                            g.gameId,
                            { payload: { homeGoals: h, awayGoals: a, winner }, label: `Score ${h}-${a}` },
                            `Forced next ${g.title} score to ${h}-${a}.`
                          );
                        }}
                        className="px-2 py-1 rounded bg-[#FFB020] text-[#071426] text-[10px] font-extrabold cursor-pointer"
                      >
                        Set Score
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Recent Outcomes Feed */}
      {(snapshot?.recentOutcomes?.length || 0) > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#FFB020]" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Recent Server-Issued Casino Outcomes
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto">
            {snapshot!.recentOutcomes.slice(0, 18).map((o) => (
              <div
                key={o.id}
                className="rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50/60 dark:bg-[#14243A] px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 dark:text-white truncate">
                    {o.gameTitle}
                  </div>
                  <div className="font-mono text-[10px] text-[#AAB6C8] truncate">{o.summary}</div>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                    o.source === 'forced'
                      ? 'bg-[#FFB020]/20 text-[#FFB020]'
                      : 'bg-slate-500/20 text-[#AAB6C8]'
                  }`}
                >
                  {o.source}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
