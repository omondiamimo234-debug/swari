import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  RefreshCw,
  Search,
  ShieldCheck,
  Webhook,
  XCircle,
} from 'lucide-react';
import { auth } from '../../firebase';

interface AdminPaymentRecord {
  reference: string;
  providerRef?: string;
  receiptNumber?: string;
  uid: string;
  provider: string;
  type: 'deposit' | 'withdraw';
  flow: string;
  amount: number;
  currency?: string;
  phone: string;
  merchantCode?: string;
  status: 'pending' | 'completed' | 'failed';
  resultDesc: string;
  updatedAt: number;
  appliedToFirestore?: boolean;
}

interface CallbackLogEntry {
  id: string;
  provider: string;
  reference: string;
  sourceIp: string;
  hmacValid: boolean;
  outcome: string;
  statusCode: number;
  amount?: number;
  note: string;
  timestamp: string;
}

interface PaymentsSummary {
  total: number;
  pending: number;
  completed: number;
  failed: number;
  completedVolume: number;
}

export const AdminDepositsPanel: React.FC = () => {
  const [records, setRecords] = useState<AdminPaymentRecord[]>([]);
  const [summary, setSummary] = useState<PaymentsSummary>({
    total: 0,
    pending: 0,
    completed: 0,
    failed: 0,
    completedVolume: 0,
  });
  const [callbacks, setCallbacks] = useState<CallbackLogEntry[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed' | 'failed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);
  const [showCallbacks, setShowCallbacks] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const loadPayments = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const [payRes, cbRes] = await Promise.all([
        fetch(`/api/admin/payments?${params.toString()}`, {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/admin/payments/callbacks', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      const payJson = await payRes.json().catch(() => null);
      if (payRes.ok && payJson?.ok) {
        setRecords(Array.isArray(payJson.payments) ? payJson.payments : []);
        if (payJson.summary) setSummary(payJson.summary as PaymentsSummary);
      }
      const cbJson = await cbRes.json().catch(() => null);
      if (cbRes.ok && cbJson?.ok && Array.isArray(cbJson.logs)) {
        setCallbacks(cbJson.logs as CallbackLogEntry[]);
      }
    } catch {
      setNotice({ ok: false, text: 'Could not load payment records from server.' });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadPayments();
    }, 150);
    return () => window.clearTimeout(t);
  }, [loadPayments]);

  const handleVerify = async (rec: AdminPaymentRecord) => {
    if (!auth.currentUser) return;
    setVerifyingRef(rec.reference);
    setNotice(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(`/api/admin/payments/${encodeURIComponent(rec.reference)}/verify`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setNotice({ ok: false, text: json?.error || `Verification failed for ${rec.reference}.` });
      } else {
        setNotice({
          ok: json.status === 'completed',
          text: `${rec.reference}: ${json.status?.toUpperCase()} — ${json.resultDesc || 'Checked with provider.'}`,
        });
        await loadPayments();
      }
    } catch {
      setNotice({ ok: false, text: 'Network error while verifying transaction with provider.' });
    } finally {
      setVerifyingRef(null);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-5 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Deposits &amp; SasaPay Verification</span>
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Search deposits by reference, receipt, phone, or customer UID. Verify pending payments directly with SasaPay and inspect incoming IPN/callback logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadPayments()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Ledger</span>
        </button>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
          <div className="text-[10px] font-semibold uppercase text-slate-500">Pending</div>
          <div className="text-lg font-mono font-extrabold text-amber-500 mt-0.5">
            {summary.pending}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
          <div className="text-[10px] font-semibold uppercase text-slate-500">Completed</div>
          <div className="text-lg font-mono font-extrabold text-emerald-500 mt-0.5">
            {summary.completed}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
          <div className="text-[10px] font-semibold uppercase text-slate-500">Failed</div>
          <div className="text-lg font-mono font-extrabold text-rose-500 mt-0.5">
            {summary.failed}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
          <div className="text-[10px] font-semibold uppercase text-slate-500">Confirmed Volume</div>
          <div className="text-base font-mono font-extrabold text-slate-900 dark:text-white mt-0.5 truncate">
            KES {summary.completedVolume.toLocaleString('en-KE')}
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['all', 'pending', 'completed', 'failed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold capitalize cursor-pointer border transition-colors ${
                statusFilter === st
                  ? 'bg-amber-500 text-slate-950 border-amber-500'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ref, receipt, phone, UID..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>

      {notice && (
        <div
          className={`px-3 py-2 rounded-lg text-xs font-medium border ${
            notice.ok
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Payment Ledger List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
        {records.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No payment transactions found matching your filter.
          </div>
        ) : (
          records.map((rec) => {
            const isVerifying = verifyingRef === rec.reference;
            return (
              <div
                key={rec.reference}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-900/50"
              >
                <div className="min-w-0 flex flex-col gap-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        rec.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : rec.status === 'pending'
                          ? 'bg-amber-500/15 text-amber-500'
                          : 'bg-rose-500/15 text-rose-500'
                      }`}
                    >
                      {rec.status === 'completed' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : rec.status === 'pending' ? (
                        <Clock className="w-3 h-3" />
                      ) : (
                        <XCircle className="w-3 h-3" />
                      )}
                      {rec.status}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">
                      {rec.provider} · {rec.type}
                    </span>
                    <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                      {rec.currency || 'KES'} {Number(rec.amount || 0).toLocaleString('en-KE')}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 break-all">
                    Ref: {rec.reference}
                    {rec.receiptNumber ? ` · Receipt: ${rec.receiptNumber}` : ''}
                    {rec.phone ? ` · ${rec.phone}` : ''}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {rec.resultDesc || 'Awaiting update'} ·{' '}
                    {rec.updatedAt ? new Date(rec.updatedAt).toLocaleString() : ''} · UID:{' '}
                    <span className="font-mono">{rec.uid.slice(0, 10)}…</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {rec.type === 'deposit' && rec.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => void handleVerify(rec)}
                      disabled={isVerifying}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3 h-3 ${isVerifying ? 'animate-spin' : ''}`} />
                      <span>
                        {isVerifying ? 'Checking...' : `Verify w/ ${rec.provider.toUpperCase()}`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Callback & IPN Audit Logs */}
      <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
        <button
          type="button"
          onClick={() => setShowCallbacks((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Webhook className="w-4 h-4 text-sky-500" />
            <span>Callback &amp; IPN Audit Logs ({callbacks.length})</span>
          </span>
          {showCallbacks ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showCallbacks && (
          <div className="mt-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 divide-y divide-slate-200/70 dark:divide-slate-800 max-h-64 overflow-y-auto">
            {callbacks.length === 0 ? (
              <div className="py-5 text-center text-[11px] text-slate-500">
                No payment callback notifications received yet.
              </div>
            ) : (
              callbacks.map((log) => (
                <div key={log.id} className="px-3 py-2 text-[11px] flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="font-bold uppercase text-sky-500">{log.provider}</span>
                      <span className="font-mono text-slate-700 dark:text-slate-200">
                        {log.reference || 'unknown-ref'}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                          log.outcome === 'completed'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : log.outcome === 'duplicate'
                            ? 'bg-slate-500/15 text-slate-400'
                            : log.outcome === 'rejected' || log.outcome === 'failed'
                            ? 'bg-rose-500/15 text-rose-500'
                            : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {log.outcome} ({log.statusCode})
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                    IP: {log.sourceIp || 'n/a'} · HMAC: {log.hmacValid ? 'valid' : 'unverified'}
                    {log.amount !== undefined ? ` · Amt: ${log.amount}` : ''} · {log.note}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
