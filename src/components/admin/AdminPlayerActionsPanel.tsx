import React, { useState } from 'react';
import { Banknote, Building2, CheckCircle2, Coins, Send, Wallet, X } from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db, isDegradableFirestoreError } from '../../firebase';
import { MonitoredPlayerRecord } from '../../types/sportsbook';
import { COUNTRY_OPTIONS } from '../../utils/phone';
import { safeParseJson } from '../../utils/safeFetch';

export interface ServerAdminPayoutRow {
  id: string;
  uid: string;
  playerName: string;
  amount: number;
  currency: string;
  countryCode: string;
  channel: 'bank' | 'mobile_money' | 'paybill' | 'till' | 'manual_bank';
  provider: string;
  recipientName: string;
  accountNumber: string;
  bankCode?: string;
  bankName?: string;
  status: 'pending' | 'completed' | 'failed';
  reference: string;
  receiptNumber?: string;
  note: string;
  adminEmail: string;
  deductedFromRealBalance: boolean;
  createdAtIso: string;
}

interface AdminCreditModalProps {
  player: MonitoredPlayerRecord;
  onClose: () => void;
  onDone: (msg: { ok: boolean; text: string }) => void;
}

export const AdminCreditModal: React.FC<AdminCreditModalProps> = ({ player, onClose, onDone }) => {
  const [kind, setKind] = useState<'real' | 'fake'>('real');
  const [action, setAction] = useState<'add' | 'deduct'>('add');
  const [amount, setAmount] = useState('500');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const realBal = player.realBalance ?? player.balance ?? 0;
  const fakeBal = player.fakeBalance ?? 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      onDone({ ok: false, text: 'Enter a valid amount greater than 0.' });
      return;
    }
    setBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        onDone({ ok: false, text: 'Admin session expired. Sign in again.' });
        return;
      }
      const res = await fetch(`/api/admin/players/${encodeURIComponent(player.uid)}/credit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          kind,
          action,
          amount: numeric,
          note: note.trim(),
        }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        message?: string;
        error?: string;
        wallet?: { balance: number; realBalance: number; fakeBalance: number };
      }>(res);
      if (!res.ok || !json?.ok) {
        onDone({ ok: false, text: json?.error || 'Could not update client wallet.' });
        return;
      }

      // Best-effort Firestore mirror (legacy rules may reject client writes; server store is authoritative)
      if (json.wallet) {
        try {
          await updateDoc(doc(db, 'users', player.uid), {
            balance: json.wallet.balance,
            realBalance: json.wallet.realBalance,
            fakeBalance: json.wallet.fakeBalance,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          if (!isDegradableFirestoreError(err)) {
            // Non-blocking best-effort mirror
          }
        }
      }

      onDone({ ok: true, text: json.message || 'Client wallet updated.' });
      onClose();
    } catch {
      onDone({ ok: false, text: 'Network error while updating client wallet.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#121A27] text-white p-5 flex flex-col gap-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Wallet className="w-4 h-4 text-amber-400" />
              Credit / Debit Client Wallet
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {player.displayName || 'SwariBet Player'} · {player.phoneNumber || player.uid.slice(0, 12)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs font-mono">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5">
            <div className="text-[10px] text-emerald-400 uppercase font-bold">Real Cash</div>
            <div className="text-sm font-black text-emerald-300 mt-0.5">
              KES {realBal.toLocaleString('en-KE')}
            </div>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5">
            <div className="text-[10px] text-amber-400 uppercase font-bold">Fake / Promo Chips</div>
            <div className="text-sm font-black text-amber-300 mt-0.5">
              KES {fakeBal.toLocaleString('en-KE')}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setKind('real')}
            className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              kind === 'real'
                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            <Banknote className="w-4 h-4" />
            Real Money
          </button>
          <button
            type="button"
            onClick={() => setKind('fake')}
            className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              kind === 'fake'
                ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            <Coins className="w-4 h-4" />
            Fake / Promo
          </button>
        </div>
        <p className="text-[11px] text-slate-400 -mt-2">
          {kind === 'real'
            ? 'Real Money is withdrawable to banks & mobile money and counts toward client Real Balance.'
            : 'Fake / Promo Chips can be used for betting & casino games but CANNOT be withdrawn to real banks.'}
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setAction('add')}
            className={`px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
              action === 'add'
                ? 'border-emerald-500/60 bg-emerald-500 text-slate-950'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            + Add Funds
          </button>
          <button
            type="button"
            onClick={() => setAction('deduct')}
            className={`px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
              action === 'deduct'
                ? 'border-rose-500/60 bg-rose-500 text-white'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            − Deduct Funds
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-bold text-slate-300">Amount (KES)</label>
          <input
            type="number"
            min={1}
            max={10000000}
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            className="px-3 py-2.5 rounded-xl border border-slate-700 bg-slate-900 font-mono text-sm text-white"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-bold text-slate-300">Note (Optional)</label>
          <input
            type="text"
            maxLength={120}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={kind === 'real' ? 'e.g. Manual bank deposit verified' : 'e.g. Welcome promo chips'}
            className="px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 text-xs text-white"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50 ${
              kind === 'fake'
                ? 'bg-amber-500 text-slate-950'
                : action === 'deduct'
                ? 'bg-rose-600 text-white'
                : 'bg-emerald-500 text-slate-950'
            }`}
          >
            {busy
              ? 'Processing...'
              : `${action === 'add' ? 'Deposit' : 'Deduct'} ${kind === 'real' ? 'Real Cash' : 'Fake Chips'}`}
          </button>
        </div>
      </form>
    </div>
  );
};

interface AdminPayoutModalProps {
  player: MonitoredPlayerRecord;
  onClose: () => void;
  onDone: (msg: { ok: boolean; text: string }) => void;
}

export const AdminPayoutModal: React.FC<AdminPayoutModalProps> = ({ player, onClose, onDone }) => {
  const realBal = player.realBalance ?? player.balance ?? 0;
  const fakeBal = player.fakeBalance ?? 0;

  const [provider, setProvider] = useState('auto');
  const [channel, setChannel] = useState<'bank' | 'mobile_money' | 'paybill' | 'till' | 'manual_bank'>('bank');
  const [countryCode, setCountryCode] = useState('KE');
  const [currency, setCurrency] = useState('KES');
  const [recipientName, setRecipientName] = useState(player.displayName || '');
  const [accountNumber, setAccountNumber] = useState(player.phoneNumber || '');
  const [bankName, setBankName] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [network, setNetwork] = useState('mpesa');
  const [amount, setAmount] = useState(realBal >= 100 ? String(Math.floor(Math.min(realBal, 1000))) : '100');
  const [reason, setReason] = useState('SwariBet Real-Money Payout');
  const [deductFromRealBalance, setDeductFromRealBalance] = useState(true);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric < 10) {
      onDone({ ok: false, text: 'Enter an amount of at least 10.' });
      return;
    }
    if (!recipientName.trim() || !accountNumber.trim()) {
      onDone({ ok: false, text: 'Recipient name and Account / Mobile Money number are required.' });
      return;
    }
    setBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        onDone({ ok: false, text: 'Admin session expired.' });
        return;
      }
      const res = await fetch(`/api/admin/players/${encodeURIComponent(player.uid)}/payout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: numeric,
          currency,
          countryCode,
          channel,
          provider,
          recipientName: recipientName.trim(),
          accountNumber: accountNumber.trim(),
          bankName: bankName.trim() || undefined,
          bankCode: bankCode.trim() || undefined,
          network: network.trim() || undefined,
          reason: reason.trim() || 'SwariBet Payout',
          deductFromRealBalance,
        }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        message?: string;
        error?: string;
        wallet?: { balance: number; realBalance: number; fakeBalance: number };
      }>(res);
      if (!res.ok || !json?.ok) {
        onDone({ ok: false, text: json?.error || 'Could not send bank payout.' });
        return;
      }

      if (deductFromRealBalance && json.wallet) {
        try {
          await updateDoc(doc(db, 'users', player.uid), {
            balance: json.wallet.balance,
            realBalance: json.wallet.realBalance,
            fakeBalance: json.wallet.fakeBalance,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking best-effort mirror
        }
      }

      onDone({ ok: true, text: json.message || 'Payout submitted successfully.' });
      onClose();
    } catch {
      onDone({ ok: false, text: 'Network error while sending payout.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#121A27] text-white p-5 flex flex-col gap-3.5 shadow-2xl my-auto"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-400" />
              Send Real Money to Client Bank / Mobile Money
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {player.displayName || 'SwariBet Player'} · Real: <span className="text-emerald-400 font-mono font-bold">KES {realBal.toLocaleString()}</span> · Fake: <span className="text-amber-400 font-mono">{fakeBal.toLocaleString()}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-300">
            Payout Gateway
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs text-white"
            >
              <option value="auto">Auto (Primary Active Gateway)</option>
              <option value="paystack">Paystack (Bank &amp; MoMo)</option>
              <option value="sasapay">SasaPay (KE M-Pesa B2C)</option>
              <option value="manual_bank">Record Manual Bank Transfer</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-300">
            Destination Channel
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as typeof channel)}
              className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs text-white"
            >
              <option value="bank">Bank Account</option>
              <option value="mobile_money">Mobile Money (M-Pesa/MTN/Airtel)</option>
              <option value="paybill">Paybill</option>
              <option value="till">Buy Goods Till</option>
              <option value="manual_bank">Direct Manual Bank Receipt</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-300">
            Country
            <select
              value={countryCode}
              onChange={(e) => {
                const c = e.target.value;
                setCountryCode(c);
                const found = COUNTRY_OPTIONS.find((x) => x.code === c);
                if (found) setCurrency(found.currency);
              }}
              className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs text-white"
            >
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.currency})
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-300">
            Currency
            <input
              type="text"
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 font-mono text-xs text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-300">
            Recipient Full Name
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              required
              className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs text-white"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-300">
            {channel === 'bank' ? 'Bank Account Number' : channel === 'till' ? 'Till Number' : 'Phone / Account Number'}
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              required
              className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 font-mono text-xs text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-300">
            {channel === 'mobile_money' ? 'Network (mpesa/mtn/airtel)' : 'Bank Name'}
            {channel === 'mobile_money' ? (
              <input
                type="text"
                value={network}
                onChange={(e) => setNetwork(e.target.value)}
                placeholder="mpesa"
                className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs text-white"
              />
            ) : (
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g. Equity, KCB, GTBank"
                className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs text-white"
              />
            )}
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-300">
            {channel === 'manual_bank' ? 'Bank Reference / Receipt #' : 'Bank Code / Paybill #'}
            <input
              type="text"
              value={bankCode}
              onChange={(e) => setBankCode(e.target.value)}
              placeholder={channel === 'manual_bank' ? 'REF-123456' : 'e.g. 058 or Paybill'}
              className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 font-mono text-xs text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-300">
            Payout Amount ({currency})
            <input
              type="number"
              min={10}
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 font-mono text-sm text-white"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-300">
            Reason / Narration
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs text-white"
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={deductFromRealBalance}
            onChange={(e) => setDeductFromRealBalance(e.target.checked)}
            className="accent-sky-500"
          />
          <span>Deduct from client Real Balance (fake/promo chips are never paid to real banks)</span>
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            {busy ? 'Sending Payout...' : `Send ${currency} ${Number(amount || 0).toLocaleString()}`}
          </button>
        </div>
      </form>
    </div>
  );
};

interface AdminPayoutHistoryCardProps {
  payouts: ServerAdminPayoutRow[];
}

export const AdminPayoutHistoryCard: React.FC<AdminPayoutHistoryCardProps> = ({ payouts }) => {
  if (payouts.length === 0) return null;
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-5 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4 text-sky-400" />
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
          Admin Real-Bank &amp; Mobile Money Payout History ({payouts.length})
        </h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase text-slate-500">
              <th className="py-2 pr-3">Client / Recipient</th>
              <th className="py-2 pr-3">Destination</th>
              <th className="py-2 pr-3">Gateway</th>
              <th className="py-2 pr-3 text-right">Amount</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">Ref / Date</th>
            </tr>
          </thead>
          <tbody>
            {payouts.slice(0, 30).map((p) => (
              <tr
                key={p.id}
                className="border-b border-slate-100 dark:border-slate-800/60 font-mono text-[11px]"
              >
                <td className="py-2 pr-3 font-sans">
                  <div className="font-bold text-slate-900 dark:text-white">{p.recipientName}</div>
                  <div className="text-[10px] text-slate-500">{p.playerName}</div>
                </td>
                <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">
                  <div className="uppercase text-[10px] font-bold">{p.channel}</div>
                  <div>
                    {p.bankName ? `${p.bankName} · ` : ''}
                    {p.accountNumber}
                  </div>
                </td>
                <td className="py-2 pr-3 uppercase text-[10px] text-slate-400">{p.provider}</td>
                <td className="py-2 pr-3 text-right font-bold text-emerald-500 tabular-nums">
                  {p.currency} {p.amount.toLocaleString()}
                </td>
                <td className="py-2 pr-3">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      p.status === 'completed'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : p.status === 'failed'
                        ? 'bg-rose-500/20 text-rose-400'
                        : 'bg-amber-500/20 text-amber-400'
                    }`}
                  >
                    {p.status}
                  </span>
                </td>
                <td className="py-2 text-[10px] text-slate-400">
                  <div>{p.receiptNumber || p.reference}</div>
                  <div>{new Date(p.createdAtIso).toLocaleString()}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
