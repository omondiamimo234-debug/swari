import React, { useEffect, useState } from 'react';
import { Check, Clock, Share2, Shuffle, Trash2, Trophy } from 'lucide-react';
import { JACKPOT_POOLS } from '../data/sportsbookData';
import { SLIDESHOW_AI_ART } from '../data/featuredSlides';
import { JackpotPool } from '../types/sportsbook';
import { safeParseJson } from '../utils/safeFetch';

export interface JackpotTicketSubmission {
  pool: JackpotPool;
  picks: Record<string, '1' | 'X' | '2'>;
}

interface JackpotsViewProps {
  balance: number;
  megaJackpotBgUrl?: string;
  megaJackpotBgType?: 'image' | 'video';
  dailyJackpotBgUrl?: string;
  dailyJackpotBgType?: 'image' | 'video';
  refreshKey?: string;
  onSubmitJackpot: (submission: JackpotTicketSubmission) => boolean;
}

function formatCompactJackpotPrize(amount: number): string {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(n % 1_000_000_000 === 0 ? 0 : 1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(Math.round(n));
}

function formatRemaining(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, targetMs - nowMs);
  if (diff <= 0) return 'Closed';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return days > 0
    ? `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`
    : `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}

export const JackpotsView: React.FC<JackpotsViewProps> = ({
  balance,
  megaJackpotBgUrl = '',
  megaJackpotBgType = 'image',
  dailyJackpotBgUrl = '',
  dailyJackpotBgType = 'image',
  refreshKey = '',
  onSubmitJackpot,
}) => {
  const [pools, setPools] = useState<JackpotPool[]>(JACKPOT_POOLS);
  const [activePoolId, setActivePoolId] = useState<string>(JACKPOT_POOLS[0].id);
  const [picks, setPicks] = useState<Record<string, '1' | 'X' | '2'>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedJackpot, setCopiedJackpot] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const handleShareJackpot = async () => {
    const shareUrl = `${window.location.origin}/jackpot`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${pool.title} · KES ${pool.prizeAmount.toLocaleString()} | SwariBet`,
          text: `${pool.fixtures.length} games · KES ${pool.stakePerTicket}`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    setCopiedJackpot(true);
    window.setTimeout(() => setCopiedJackpot(false), 2200);
  };

  useEffect(() => {
    let mounted = true;
    void fetch(`/api/jackpots?_t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? safeParseJson<{ ok?: boolean; pools?: JackpotPool[] }>(res) : null))
      .then((data) => {
        if (mounted && data?.ok && Array.isArray(data.pools) && data.pools.length > 0) {
          setPools(data.pools);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 4500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const pool = pools.find((p) => p.id === activePoolId) || pools[0];
  const pickedCount = pool.fixtures.filter((f) => Boolean(picks[f.id])).length;
  const isComplete = pickedCount === pool.fixtures.length;
  const isPoolClosed = typeof pool.closesAtMs === 'number' && nowMs >= pool.closesAtMs;

  const setPick = (fixtureId: string, val: '1' | 'X' | '2') => {
    setFeedback(null);
    setPicks((prev) => ({ ...prev, [fixtureId]: val }));
  };

  const handleAutoPick = () => {
    const next: Record<string, '1' | 'X' | '2'> = { ...picks };
    const choices: ('1' | 'X' | '2')[] = ['1', 'X', '2'];
    pool.fixtures.forEach((f) => {
      next[f.id] = choices[Math.floor(Math.random() * choices.length)];
    });
    setPicks(next);
    setFeedback(null);
  };

  const handleClear = () => {
    const next = { ...picks };
    pool.fixtures.forEach((f) => delete next[f.id]);
    setPicks(next);
    setFeedback(null);
  };

  const handleSubmit = () => {
    if (isPoolClosed) {
      setFeedback('This jackpot pool has already kicked off and is closed for new entries.');
      return;
    }
    if (!isComplete) {
      setFeedback(`Please predict all ${pool.fixtures.length} fixtures before submitting.`);
      return;
    }
    if (balance < pool.stakePerTicket) {
      const shownBal = balance <= 0 ? '0' : balance.toLocaleString('en-KE');
      setFeedback(`Balance: KSh ${shownBal} · Insufficient balance. You need KSh ${pool.stakePerTicket} to enter.`);
      return;
    }
    const poolPicks: Record<string, '1' | 'X' | '2'> = {};
    pool.fixtures.forEach((f) => {
      poolPicks[f.id] = picks[f.id];
    });
    const ok = onSubmitJackpot({ pool, picks: poolPicks });
    if (ok) {
      handleClear();
      setFeedback(
        `${pool.title} ticket placed! Results settle after final fixture ends (${pool.finishTimeLabel || pool.closesAt}).`
      );
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Banner */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-[#30445F] bg-[#071426] min-h-[210px] sm:min-h-[240px] flex items-end">
        {(() => {
          const isDaily = pool.id.includes('daily');
          const customBg = (isDaily ? dailyJackpotBgUrl : megaJackpotBgUrl).trim();
          const bgUrl = customBg || SLIDESHOW_AI_ART.jackpotVip;
          const bgType = customBg ? (isDaily ? dailyJackpotBgType : megaJackpotBgType) : 'image';
          const isVid = Boolean(
            bgUrl &&
              (bgType === 'video' ||
                bgUrl.includes('/adaptive_video') ||
                /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(bgUrl))
          );
          if (bgUrl && isVid) {
            return (
              <video
                key={bgUrl}
                src={bgUrl}
                autoPlay
                muted
                loop
                playsInline
                className="absolute inset-0 w-full h-full object-cover opacity-80"
              />
            );
          }
          if (bgUrl) {
            return (
              <img
                src={bgUrl}
                alt={pool.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-75"
              />
            );
          }
          return (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-[#14243A] via-[#101F33] to-[#071426]"
            />
          );
        })()}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#071426]/95 via-[#071426]/65 to-transparent"
        />
        <div className="relative z-10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between w-full gap-4">
          <div>
            <div className="text-xs font-bold text-[#FFB020] mb-1">SwariBet Jackpots</div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {pool.title}
            </h1>
            <p className="text-sm text-[#AAB6C8] mt-1">
              KSh {pool.prizeAmount.toLocaleString()} Prize Pool · {pool.bonusesNote}
            </p>
            {pool.finishTimeLabel && (
              <p className="text-xs font-mono text-[#A3F500] mt-1.5 tabular-nums">
                Final whistle &amp; settlement: {pool.finishTimeLabel}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => void handleShareJackpot()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#172A42]/90 border border-[#30445F] hover:bg-[#14243A] text-white text-xs font-semibold cursor-pointer min-h-[40px]"
            >
              {copiedJackpot ? <Check className="w-3.5 h-3.5 text-[#A3F500]" /> : <Share2 className="w-3.5 h-3.5 text-[#00B8FF]" />}
              <span>{copiedJackpot ? 'Copied' : 'Share'}</span>
            </button>
            {pools.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setActivePoolId(p.id);
                  setFeedback(null);
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
                  p.id === activePoolId
                    ? 'bg-[#A3F500] text-[#071426] font-extrabold shadow-sm shadow-[#A3F500]/25'
                    : 'bg-[#172A42]/90 border border-[#30445F] text-[#AAB6C8] hover:text-white'
                }`}
              >
                {p.id === 'jp-mega'
                  ? `Mega (KSh ${formatCompactJackpotPrize(p.prizeAmount)})`
                  : `Daily (KSh ${formatCompactJackpotPrize(p.prizeAmount)})`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="sb-card rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-[#AAB6C8]">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#FFB020]" />
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
              {pickedCount} / {pool.fixtures.length} Selected
            </span>
          </div>
          <span aria-hidden="true">·</span>
          <div className="flex items-center gap-1.5 font-mono tabular-nums text-[#00B8FF] font-semibold">
            <Clock className="w-3.5 h-3.5" />
            <span>
              {pool.closesAtMs
                ? `Closes in ${formatRemaining(pool.closesAtMs, nowMs)}`
                : `Closes ${pool.closesAt}`}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleAutoPick}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] hover:bg-slate-100 dark:hover:bg-[#172A42] text-xs font-medium text-slate-700 dark:text-white cursor-pointer min-h-[38px]"
          >
            <Shuffle className="w-3.5 h-3.5 text-[#00B8FF]" />
            Auto Pick
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] hover:bg-slate-100 dark:hover:bg-[#172A42] text-xs font-medium text-slate-700 dark:text-[#AAB6C8] cursor-pointer min-h-[38px]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
          <button
            type="button"
            disabled={isPoolClosed}
            onClick={handleSubmit}
            className="sb-btn-lime px-4 py-2 rounded-lg disabled:opacity-50 text-xs font-extrabold tabular-nums cursor-pointer min-h-[38px]"
          >
            Place Ticket (KSh {pool.stakePerTicket})
          </button>
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-3 rounded-xl border border-[#A3F500]/35 bg-[#A3F500]/10 text-xs font-medium text-slate-900 dark:text-[#A3F500]">
          {feedback}
        </div>
      )}

      {/* Fixtures List */}
      <div className="sb-card rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] divide-y divide-slate-100 dark:divide-[#30445F]/70 overflow-hidden">
        {pool.fixtures.map((f) => {
          const chosen = picks[f.id];
          return (
            <div
              key={f.id}
              className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3 px-4 py-3 hover:bg-slate-50/70 dark:hover:bg-[#172A42]/45"
            >
              <div className="sm:col-span-7 flex items-center gap-3 min-w-0">
                <span className="font-mono text-xs text-slate-400 dark:text-[#64748B] w-5 tabular-nums shrink-0">
                  {String(f.order).padStart(2, '0')}
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8] font-mono tabular-nums">
                    {f.league} · Starts {f.startTimeLabel || f.kickoff}
                    {f.endTimeLabel ? ` · Ends ${f.endTimeLabel}` : ''}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {f.homeTeam} vs {f.awayTeam}
                  </div>
                </div>
              </div>

              <div className="sm:col-span-5 grid grid-cols-3 gap-2">
                {(['1', 'X', '2'] as const).map((side) => {
                  const active = chosen === side;
                  return (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setPick(f.id, side)}
                      className={`min-h-[44px] rounded-lg border text-xs flex items-center justify-between px-3 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#A3F500] border-[#A3F500] text-[#071426] font-extrabold shadow-sm shadow-[#A3F500]/25'
                          : 'bg-slate-50 dark:bg-[#071426] border-slate-200 dark:border-[#30445F] text-slate-800 dark:text-white hover:border-[#A3F500]/60'
                      }`}
                    >
                      <span>{side}</span>
                      <span className="font-mono tabular-nums font-bold">
                        {f.odds[side].toFixed(2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
