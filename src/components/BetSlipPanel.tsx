import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Lock,
  Receipt,
  RefreshCw,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isDegradableFirestoreError,
  OperationType,
} from '../firebase';
import {
  BetEvaluationResult,
  BetSelection,
  MatchItem,
  PlacedBet,
} from '../types/sportsbook';
import { getLocalTicketMeta } from '../utils/betMetadata';
import { getMatchBetLock } from '../utils/matchRules';
import { safeParseJson } from '../utils/safeFetch';

interface BetSlipPanelProps {
  selections: BetSelection[];
  placedBets: PlacedBet[];
  evaluations?: Record<string, BetEvaluationResult>;
  evaluatingBets?: boolean;
  balance: number;
  isLoggedIn?: boolean;
  matches?: MatchItem[];
  onRemoveSelection: (id: string) => void;
  onClearSlip: () => void;
  onLoadSharedSlip?: (selections: BetSelection[], stake?: number) => void;
  onPlaceBet: (stake: number, bonusAmount: number, potentialWin: number) => string | null;
  onCashOutBet: (betId: string) => void;
  onRefreshResults?: () => void;
  activeTab: 'slip' | 'bets';
  onTabChange: (tab: 'slip' | 'bets') => void;
}

function getMultiBonusPct(legCount: number): number {
  if (legCount < 3) return 0;
  if (legCount === 3) return 0.05;
  if (legCount === 4) return 0.1;
  if (legCount === 5) return 0.15;
  if (legCount <= 7) return 0.25;
  return 0.35;
}

function extractShareCode(raw: string): string {
  const trimmed = raw.trim();
  const slipParamMatch = trimmed.match(/[?&]slip=([A-Za-z0-9]+)/i);
  if (slipParamMatch) return slipParamMatch[1].toUpperCase();
  return trimmed.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function generateSlipCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'SW';
  for (let i = 0; i < 4; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export const BetSlipPanel: React.FC<BetSlipPanelProps> = ({
  selections,
  placedBets,
  evaluations = {},
  evaluatingBets = false,
  balance,
  isLoggedIn = true,
  matches = [],
  onRemoveSelection,
  onClearSlip,
  onLoadSharedSlip,
  onPlaceBet,
  onCashOutBet,
  onRefreshResults,
  activeTab,
  onTabChange,
}) => {
  const [stake, setStake] = useState<number>(100);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [shareCodeInput, setShareCodeInput] = useState('');
  const [loadingCode, setLoadingCode] = useState(false);
  const [sharingSlip, setSharingSlip] = useState(false);
  const [sharedCode, setSharedCode] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedBetId, setExpandedBetId] = useState<string | null>(null);
  const [betsSubTab, setBetsSubTab] = useState<'placed' | 'complete' | 'lost'>('placed');

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => setCopiedId(null), 2500);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  const lockedLegReasons = useMemo(() => {
    const map: Record<string, string> = {};
    for (const sel of selections) {
      const m = matches.find((item) => item.id === sel.matchId);
      if (m) {
        const lock = getMatchBetLock(m);
        if (lock.locked) {
          map[sel.id] = lock.reason || 'Match locked';
        }
      }
    }
    return map;
  }, [selections, matches]);

  const hasLockedLeg = Object.keys(lockedLegReasons).length > 0;

  const totalOdds =
    selections.length > 0
      ? Number(selections.reduce((acc, s) => acc * s.odds, 1).toFixed(2))
      : 0;
  const bonusPct = getMultiBonusPct(selections.length);
  const baseWin = stake * totalOdds;
  const bonusAmount = Math.round(baseWin * bonusPct);
  const potentialWin = Math.round(baseWin + bonusAmount);

  const handleSubmit = () => {
    if (selections.length === 0) return;
    if (hasLockedLeg) {
      setMessage({
        type: 'err',
        text: 'Remove finished matches before placing your bet.',
      });
      return;
    }
    if (stake < 10) {
      setMessage({ type: 'err', text: 'Minimum stake is KSh 10.' });
      return;
    }
    if (isLoggedIn && balance < stake) {
      const shownBal = balance <= 0 ? '0' : balance.toLocaleString('en-KE');
      setMessage({
        type: 'err',
        text: `Balance: KSh ${shownBal} · Insufficient balance. Top up via M-Pesa.`,
      });
      return;
    }
    const err = onPlaceBet(stake, bonusAmount, potentialWin);
    if (err) {
      setMessage({ type: 'err', text: err });
    } else {
      setSharedCode(null);
      setBetsSubTab('placed');
      setMessage({ type: 'ok', text: 'Bet placed! Follow up results under My Bets.' });
    }
  };

  const handleShareSelections = async (
    legsToShare: BetSelection[],
    stakeToShare: number,
    badgeKey = 'slip'
  ) => {
    if (legsToShare.length === 0) return;
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setMessage({ type: 'err', text: 'Sign in to create and share a Firebase bet slip code.' });
      return;
    }
    setSharingSlip(true);
    try {
      const boundedStake = Math.max(10, Math.round(Number(stakeToShare) || 100));
      const sanitizedLegs = legsToShare.slice(0, 25).map((s) => ({
        id: String(s.id || '').slice(0, 140),
        matchId: String(s.matchId || '').slice(0, 100),
        matchLabel: String(s.matchLabel || 'Match').slice(0, 140),
        league: String(s.league || 'Sportsbook').slice(0, 80),
        ...(s.sport ? { sport: String(s.sport).slice(0, 24) } : {}),
        marketLabel: String(s.marketLabel || '1X2').slice(0, 40),
        pickLabel: String(s.pickLabel || 'Selection').slice(0, 100),
        odds: Math.max(1.01, Math.min(10000, Number(s.odds) || 1.5)),
        isLive: Boolean(s.isLive),
        ...(typeof s.startTimeMs === 'number' ? { startTimeMs: s.startTimeMs } : {}),
        ...(typeof s.endTimeMs === 'number' ? { endTimeMs: s.endTimeMs } : {}),
        ...(s.startTimeLabel ? { startTimeLabel: s.startTimeLabel.slice(0, 40) } : {}),
        ...(s.endTimeLabel ? { endTimeLabel: s.endTimeLabel.slice(0, 40) } : {}),
      }));

      let createdCode = '';
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const candidate = generateSlipCode();
        const existingSnap = await getDoc(doc(db, 'sharedSlips', candidate));
        if (!existingSnap.exists()) {
          createdCode = candidate;
          break;
        }
      }
      if (!createdCode) {
        createdCode = generateSlipCode();
      }

      await setDoc(doc(db, 'sharedSlips', createdCode), {
        code: createdCode,
        createdBy: currentUser.uid,
        stake: boundedStake,
        selections: sanitizedLegs,
        createdAt: serverTimestamp(),
      });

      const shareUrl = `${window.location.origin}/?slip=${createdCode}`;
      if (badgeKey === 'slip') {
        setSharedCode(createdCode);
      }
      setCopiedId(badgeKey);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl).catch(() => {});
      }
      setMessage({
        type: 'ok',
        text: `Bet code ${createdCode} copied! Share link or code with friends.`,
      });
    } catch (err) {
      if (isDegradableFirestoreError(err)) {
        try {
          const boundedStake = Math.max(10, Math.round(Number(stakeToShare) || 100));
          const res = await fetch('/api/betslip/share', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ stake: boundedStake, selections: legsToShare.slice(0, 25) }),
          });
          const json = await safeParseJson<{ ok?: boolean; code?: string; error?: string }>(res);
          if (res.ok && json?.ok && json.code) {
            const shareUrl = `${window.location.origin}/?slip=${json.code}`;
            if (badgeKey === 'slip') setSharedCode(json.code);
            setCopiedId(badgeKey);
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(shareUrl).catch(() => {});
            }
            setMessage({
              type: 'ok',
              text: `Bet code ${json.code} copied! Share link or code with friends.`,
            });
            return;
          }
        } catch {
          // Fall through to error message
        }
        setMessage({ type: 'err', text: 'Could not create share code.' });
        return;
      }
      try {
        handleFirestoreError(err, OperationType.CREATE, 'sharedSlips');
      } catch {
        setMessage({ type: 'err', text: 'Could not create share code.' });
      }
    } finally {
      setSharingSlip(false);
    }
  };

  const handleLoadCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = extractShareCode(shareCodeInput);
    if (!code || !/^SW[A-Z0-9]{4,8}$/.test(code)) {
      setMessage({ type: 'err', text: 'Enter a valid bet slip code (e.g. SW4K9P).' });
      return;
    }
    setLoadingCode(true);
    try {
      const snap = await getDoc(doc(db, 'sharedSlips', code));
      if (!snap.exists()) {
        setMessage({ type: 'err', text: 'Share code not found or expired.' });
        return;
      }
      const data = snap.data() as {
        selections?: BetSelection[];
        stake?: number;
      };
      const loadedSelections = Array.isArray(data.selections) ? data.selections : [];
      const loadedStake = data.stake;
      if (loadedSelections.length === 0) {
        setMessage({ type: 'err', text: 'Share code contains no selections.' });
        return;
      }
      onLoadSharedSlip?.(loadedSelections, loadedStake);
      if (typeof loadedStake === 'number' && loadedStake >= 10) {
        setStake(loadedStake);
      }
      setShareCodeInput('');
      setMessage({
        type: 'ok',
        text: `Loaded ${loadedSelections.length} game(s) from code ${code}.`,
      });
    } catch (err) {
      if (isDegradableFirestoreError(err)) {
        try {
          const res = await fetch(`/api/betslip/share/${encodeURIComponent(code)}`);
          const json = await safeParseJson<{
            ok?: boolean;
            selections?: BetSelection[];
            stake?: number;
          }>(res);
          if (res.ok && json?.ok && Array.isArray(json.selections) && json.selections.length > 0) {
            onLoadSharedSlip?.(json.selections, json.stake);
            if (typeof json.stake === 'number' && json.stake >= 10) setStake(json.stake);
            setShareCodeInput('');
            setMessage({
              type: 'ok',
              text: `Loaded ${json.selections.length} game(s) from code ${code}.`,
            });
            return;
          }
          setMessage({ type: 'err', text: 'Share code not found or expired.' });
        } catch {
          setMessage({ type: 'err', text: 'Could not load shared bet slip.' });
        }
        return;
      }
      try {
        handleFirestoreError(err, OperationType.GET, `sharedSlips/${code}`);
      } catch {
        setMessage({ type: 'err', text: 'Could not load shared bet slip.' });
      }
    } finally {
      setLoadingCode(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] flex flex-col overflow-hidden">
      {/* Tabs */}
      <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => onTabChange('slip')}
          className={`py-3 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'slip'
              ? 'bg-slate-50 dark:bg-slate-900/70 text-slate-950 dark:text-white border-b-2 border-emerald-600'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Bet Slip ({selections.length})
        </button>
        <button
          type="button"
          onClick={() => onTabChange('bets')}
          className={`py-3 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'bets'
              ? 'bg-slate-50 dark:bg-slate-900/70 text-slate-950 dark:text-white border-b-2 border-emerald-600'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          My Bets ({placedBets.length})
        </button>
      </div>

      {activeTab === 'slip' ? (
        <div className="p-4 flex flex-col gap-3.5">
          {message && (
            <div
              className={`px-3 py-2 rounded-lg text-xs font-medium ${
                message.type === 'ok'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
              }`}
            >
              {message.text}
            </div>
          )}

          {/* Load Shared Bet Code */}
          <form onSubmit={handleLoadCode} className="flex items-center gap-1.5">
            <input
              type="text"
              value={shareCodeInput}
              onChange={(e) => setShareCodeInput(e.target.value)}
              placeholder="Paste slip code (e.g. SW4K9P)"
              aria-label="Load shared bet slip code"
              className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono uppercase placeholder:normal-case text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 min-h-[40px]"
            />
            <button
              type="submit"
              disabled={loadingCode}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60 min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{loadingCode ? '...' : 'Load'}</span>
            </button>
          </form>

          {selections.length === 0 ? (
            <div className="py-8 text-center flex flex-col items-center gap-2">
              <Receipt className="w-7 h-7 text-slate-400" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Your bet slip is empty
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-[220px]">
                Click match odds or paste a friend&apos;s bet code above to load their picks.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {selections.length === 1 ? 'Single Bet' : `Multi-Bet (${selections.length} Legs)`}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={sharingSlip}
                    onClick={() => void handleShareSelections(selections, stake, 'slip')}
                    className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-semibold cursor-pointer"
                  >
                    {copiedId === 'slip' ? <Check className="w-3 h-3" /> : <Share2 className="w-3 h-3" />}
                    <span>{copiedId === 'slip' ? 'Copied' : 'Share'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClearSlip}
                    className="inline-flex items-center gap-1 text-rose-500 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>

              {sharedCode && (
                <div className="px-3 py-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700 dark:text-slate-200">
                    Code: <strong className="font-mono text-emerald-600 dark:text-emerald-400">{sharedCode}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleShareSelections(selections, stake, 'slip')}
                    className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copy Link
                  </button>
                </div>
              )}

              <div className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto pr-1">
                {selections.map((sel) => {
                  const lockMsg = lockedLegReasons[sel.id];
                  const matchRef = matches.find((m) => m.id === sel.matchId);
                  const startLbl = sel.startTimeLabel || matchRef?.startTimeLabel || matchRef?.kickoff;
                  const endLbl = sel.endTimeLabel || matchRef?.endTimeLabel;
                  return (
                    <div key={sel.id} className="py-2.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {sel.pickLabel}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {sel.matchLabel}
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500">
                          {sel.marketLabel}
                          {startLbl ? ` · Starts ${startLbl}` : ''}
                          {endLbl ? ` · Ends ${endLbl}` : ''}
                        </div>
                        {lockMsg && (
                          <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-500 mt-0.5">
                            <Lock className="w-3 h-3" />
                            <span>{lockMsg}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {sel.odds.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveSelection(sel.id)}
                          aria-label={`Remove ${sel.pickLabel}`}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {selections.length > 1 && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Accumulator rule: All {selections.length} legs must win · 1 failed leg settles ticket as lost.
                </div>
              )}

              {/* Stake Input */}
              <div className="flex flex-col gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="slip-stake" className="text-slate-500 dark:text-slate-400">
                    Stake (KSh)
                  </label>
                  {isLoggedIn && (
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      Bal: KSh {balance.toLocaleString()}
                    </span>
                  )}
                </div>
                <input
                  id="slip-stake"
                  type="number"
                  min={10}
                  step={10}
                  value={stake}
                  onChange={(e) => setStake(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 min-h-[42px]"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {[20, 50, 100, 500].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setStake(amt)}
                      className="py-2 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200 cursor-pointer min-h-[38px]"
                    >
                      {amt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Payout Summary */}
              <div className="flex flex-col gap-1.5 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Total Odds</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {totalOdds.toFixed(2)}
                  </span>
                </div>
                {bonusPct > 0 && (
                  <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
                    <span>Multi-Bet Boost ({Math.round(bonusPct * 100)}%)</span>
                    <span className="font-mono font-semibold tabular-nums">
                      +KSh {bonusAmount.toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-sm font-bold pt-1">
                  <span className="text-slate-700 dark:text-slate-200">Potential Win</span>
                  <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    KSh {potentialWin.toLocaleString()}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={hasLockedLeg}
                onClick={handleSubmit}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-400 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer min-h-[44px]"
              >
                {hasLockedLeg
                  ? 'Locked Match in Slip'
                  : `Place Bet · KSh ${stake.toLocaleString()}`}
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="p-4 flex flex-col gap-3 max-h-[540px] overflow-y-auto">
          {placedBets.length > 0 && onRefreshResults && (
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-100 dark:border-slate-800">
              <span>Live Bet Follow-Up</span>
              <button
                type="button"
                disabled={evaluatingBets}
                onClick={onRefreshResults}
                className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${evaluatingBets ? 'animate-spin' : ''}`} />
                <span>{evaluatingBets ? 'Checking...' : 'Refresh Results'}</span>
              </button>
            </div>
          )}

          {placedBets.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No bets placed yet. Your sports &amp; jackpot tickets will appear here.
            </div>
          ) : (() => {
            const placedList = placedBets.filter((b) => b.status === 'open');
            const completeList = placedBets.filter(
              (b) => b.status === 'won' || b.status === 'cashed_out'
            );
            const lostList = placedBets.filter((b) => b.status === 'lost');
            const visibleBets =
              betsSubTab === 'placed'
                ? placedList
                : betsSubTab === 'complete'
                ? completeList
                : lostList;

            return (
              <>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  {(
                    [
                      { id: 'placed' as const, label: `Placed (${placedList.length})` },
                      { id: 'complete' as const, label: `Complete (${completeList.length})` },
                      { id: 'lost' as const, label: `Lost (${lostList.length})` },
                    ]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setBetsSubTab(t.id)}
                      className={`py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        betsSubTab === t.id
                          ? t.id === 'lost'
                            ? 'bg-rose-600 text-white shadow-sm'
                            : 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {visibleBets.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {betsSubTab === 'placed'
                      ? 'No active placed bets right now.'
                      : betsSubTab === 'complete'
                      ? 'No completed winning tickets yet.'
                      : 'No lost tickets.'}
                  </div>
                ) : (
                  visibleBets.map((bet) => {
              const ev = evaluations[bet.id];
              const localMeta = getLocalTicketMeta(bet.id);
              const isExpanded = expandedBetId === bet.id;
              const wonLegs = ev?.wonCount ?? 0;
              const lostLegs = ev?.lostCount ?? 0;
              const totalLegs = ev?.totalCount ?? bet.selections.length;
              const canCashOut =
                bet.status === 'open' &&
                bet.type !== 'jackpot' &&
                lostLegs === 0 &&
                (!ev || ev.legs.every((l) => l.legStatus === 'upcoming'));

              const ticketLegs: BetSelection[] = bet.selections.map((s, idx) => ({
                id: `${bet.id}-leg-${idx}`,
                matchId: localMeta?.legs[idx]?.matchId || `${bet.id}-m-${idx}`,
                matchLabel: s.matchLabel,
                league: localMeta?.legs[idx]?.league || 'SwariBet Ticket',
                marketLabel: s.marketLabel,
                pickLabel: s.pickLabel,
                odds: s.odds,
                isLive: false,
                startTimeMs: localMeta?.legs[idx]?.startTimeMs,
                endTimeMs: localMeta?.legs[idx]?.endTimeMs,
                startTimeLabel: localMeta?.legs[idx]?.startTimeLabel,
                endTimeLabel: localMeta?.legs[idx]?.endTimeLabel,
              }));

              return (
                <div
                  key={bet.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => setExpandedBetId(isExpanded ? null : bet.id)}
                      className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-700 dark:text-slate-200 hover:text-emerald-500 cursor-pointer"
                    >
                      <span>{bet.ticketCode}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                    <div className="flex items-center gap-2">
                      {bet.type !== 'jackpot' && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleShareSelections(ticketLegs, bet.stake, bet.id)
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          {copiedId === bet.id ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Share2 className="w-3 h-3" />
                          )}
                          <span>{copiedId === bet.id ? 'Copied' : 'Share'}</span>
                        </button>
                      )}
                      <span
                        className={`font-semibold tabular-nums ${
                          bet.status === 'won'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : bet.status === 'lost'
                            ? 'text-rose-500'
                            : bet.status === 'cashed_out'
                            ? 'text-amber-500'
                            : 'text-sky-500'
                        }`}
                      >
                        {bet.status === 'open'
                          ? `Open (${wonLegs}/${totalLegs})`
                          : bet.status === 'won'
                          ? 'Won'
                          : bet.status === 'cashed_out'
                          ? 'Cashed Out'
                          : 'Lost'}
                      </span>
                    </div>
                  </div>

                  {/* Won / Lost / Total mini-bar */}
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Placed {bet.placedAt}</span>
                    <span className="font-mono tabular-nums">
                      W:{wonLegs} · L:{lostLegs} · T:{totalLegs}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    {(isExpanded ? bet.selections : bet.selections.slice(0, 2)).map((s, idx) => {
                      const evLeg = ev?.legs[idx];
                      const metaLeg = localMeta?.legs[idx];
                      const startLabel = evLeg?.startTimeLabel || metaLeg?.startTimeLabel;
                      const endLabel = evLeg?.endTimeLabel || metaLeg?.endTimeLabel;
                      const legStatus = evLeg?.legStatus || (bet.status === 'won' ? 'won' : 'upcoming');
                      const hasScore =
                        evLeg?.homeScore !== undefined && evLeg?.awayScore !== undefined;

                      return (
                        <div
                          key={idx}
                          className="rounded-md bg-white/70 dark:bg-slate-950/50 border border-slate-200/60 dark:border-slate-800/80 px-2.5 py-2 flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {s.matchLabel}
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase shrink-0 ${
                                legStatus === 'won'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : legStatus === 'lost'
                                  ? 'text-rose-500'
                                  : legStatus === 'live'
                                  ? 'text-amber-500'
                                  : 'text-slate-400'
                              }`}
                            >
                              {legStatus === 'live'
                                ? `Live ${evLeg?.liveMinute || ''}`
                                : legStatus === 'awaiting_result'
                                ? 'Awaiting Result'
                                : legStatus}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-slate-600 dark:text-slate-300 truncate">
                              {s.marketLabel} · <strong>{s.pickLabel}</strong>
                            </span>
                            <span className="font-mono font-bold tabular-nums shrink-0">
                              {hasScore ? `${evLeg?.homeScore}-${evLeg?.awayScore} · ` : ''}
                              {s.odds.toFixed(2)}
                            </span>
                          </div>
                          {(startLabel || endLabel) && (
                            <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400 tabular-nums">
                              <Clock className="w-2.5 h-2.5 shrink-0" />
                              <span>
                                {startLabel ? `Start ${startLabel}` : ''}
                                {startLabel && endLabel ? ' · ' : ''}
                                {endLabel ? `End ${endLabel}` : ''}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {!isExpanded && bet.selections.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setExpandedBetId(bet.id)}
                        className="text-left text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                      >
                        Follow up all {bet.selections.length} selections
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-200/70 dark:border-slate-800">
                    <span className="text-slate-500 font-mono tabular-nums">
                      Stake: KSh {bet.stake.toLocaleString()}
                    </span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        bet.status === 'lost'
                          ? 'text-slate-400 dark:text-slate-500'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {bet.status === 'lost'
                        ? 'Payout: KSh 0'
                        : bet.status === 'won'
                        ? `Won: KSh ${bet.potentialWin.toLocaleString()}`
                        : bet.status === 'cashed_out'
                        ? `Cashed: KSh ${(bet.cashoutValue ?? Math.round(bet.stake * 0.92)).toLocaleString()}`
                        : `Win: KSh ${bet.potentialWin.toLocaleString()}`}
                    </span>
                  </div>

                  {bet.status === 'open' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setExpandedBetId(isExpanded ? null : bet.id)}
                        className="flex-1 py-2 rounded-md bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer min-h-[36px]"
                      >
                        {isExpanded ? 'Hide Details' : 'Follow Up'}
                      </button>
                      {canCashOut && (
                        <button
                          type="button"
                          onClick={() => onCashOutBet(bet.id)}
                          className="flex-1 py-2 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 text-[11px] font-semibold font-mono tabular-nums cursor-pointer min-h-[36px]"
                        >
                          Cash Out KSh {Math.round(bet.stake * 0.92).toLocaleString()}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
                )}
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
};
