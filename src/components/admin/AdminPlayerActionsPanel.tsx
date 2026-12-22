import React, { useState } from 'react';
import {
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  Coins,
  Copy,
  KeyRound,
  Send,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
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
    if (note.trim().length < 4) {
      onDone({
        ok: false,
        text: 'Enter a clear reason (at least 4 characters) for every manual wallet adjustment.',
      });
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

      // Best-effort Firestore mirror to both users & playerSummaries (server Admin SDK also mirrors)
      if (json.wallet) {
        await Promise.allSettled([
          updateDoc(doc(db, 'users', player.uid), {
            balance: json.wallet.balance,
            realBalance: json.wallet.realBalance,
            fakeBalance: json.wallet.fakeBalance,
            updatedAt: serverTimestamp(),
          }).catch((err) => {
            if (!isDegradableFirestoreError(err)) {
              // Non-blocking best-effort mirror
            }
          }),
          setDoc(
            doc(db, 'playerSummaries', player.uid),
            {
              uid: player.uid,
              balance: json.wallet.balance,
              realBalance: json.wallet.realBalance,
              fakeBalance: json.wallet.fakeBalance,
              updatedAtIso: new Date().toISOString(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {}),
        ]);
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
    <div className="fixed inset-0 z-50 bg-[#071426]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-[#30445F] bg-[#101F33] text-white p-5 flex flex-col gap-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#A3F500]" />
              Credit / Debit Client Wallet
            </h3>
            <p className="text-xs text-[#AAB6C8] mt-0.5">
              {player.displayName || 'SwariBet Player'} · {player.phoneNumber || player.uid.slice(0, 12)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#AAB6C8] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs font-mono">
          <div className="rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/10 p-2.5">
            <div className="text-[10px] text-[#22C55E] uppercase font-bold">Real Cash</div>
            <div className="text-sm font-black text-[#22C55E] mt-0.5 tabular-nums">
              KES {realBal.toLocaleString('en-KE')}
            </div>
          </div>
          <div className="rounded-xl border border-[#FFB020]/35 bg-[#FFB020]/10 p-2.5">
            <div className="text-[10px] text-[#FFB020] uppercase font-bold">Fake / Promo Chips</div>
            <div className="text-sm font-black text-[#FFB020] mt-0.5 tabular-nums">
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
                ? 'border-[#22C55E] bg-[#22C55E]/20 text-[#22C55E]'
                : 'border-[#30445F] bg-[#14243A] text-[#AAB6C8]'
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
                ? 'border-[#FFB020] bg-[#FFB020]/20 text-[#FFB020]'
                : 'border-[#30445F] bg-[#14243A] text-[#AAB6C8]'
            }`}
          >
            <Coins className="w-4 h-4" />
            Fake / Promo
          </button>
        </div>
        <p className="text-[11px] text-[#AAB6C8] -mt-2">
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
                ? 'border-[#A3F500] bg-[#A3F500] text-[#071426] font-extrabold'
                : 'border-[#30445F] bg-[#14243A] text-[#AAB6C8]'
            }`}
          >
            + Add Funds
          </button>
          <button
            type="button"
            onClick={() => setAction('deduct')}
            className={`px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
              action === 'deduct'
                ? 'border-[#EF4444] bg-[#EF4444] text-white'
                : 'border-[#30445F] bg-[#14243A] text-[#AAB6C8]'
            }`}
          >
            − Deduct Funds
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-bold text-[#AAB6C8]">Amount (KES)</label>
          <input
            type="number"
            min={1}
            max={10000000}
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            className="px-3 py-2.5 rounded-xl border border-[#30445F] bg-[#071426] font-mono text-sm text-white focus:outline-none focus:border-[#A3F500]"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-bold text-[#AAB6C8]">Mandatory Audit Reason</label>
          <input
            type="text"
            required
            minLength={4}
            maxLength={120}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={kind === 'real' ? 'e.g. Verified bank deposit REF-1234' : 'e.g. Welcome promo chips'}
            className="px-3 py-2 rounded-xl border border-[#30445F] bg-[#071426] text-xs text-white focus:outline-none focus:border-[#A3F500]"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#30445F] text-xs font-semibold text-[#AAB6C8] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50 ${
              kind === 'fake'
                ? 'bg-[#FFB020] hover:bg-[#F59E0B] text-[#071426]'
                : action === 'deduct'
                ? 'bg-[#EF4444] hover:bg-[#DC2626] text-white'
                : 'bg-[#A3F500] hover:bg-[#93DF00] text-[#071426]'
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
        await Promise.allSettled([
          updateDoc(doc(db, 'users', player.uid), {
            balance: json.wallet.balance,
            realBalance: json.wallet.realBalance,
            fakeBalance: json.wallet.fakeBalance,
            updatedAt: serverTimestamp(),
          }).catch(() => {}),
          setDoc(
            doc(db, 'playerSummaries', player.uid),
            {
              uid: player.uid,
              balance: json.wallet.balance,
              realBalance: json.wallet.realBalance,
              fakeBalance: json.wallet.fakeBalance,
              updatedAtIso: new Date().toISOString(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {}),
        ]);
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
    <div className="fixed inset-0 z-50 bg-[#071426]/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl border border-[#30445F] bg-[#101F33] text-white p-5 flex flex-col gap-3.5 shadow-2xl my-auto"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#00B8FF]" />
              Send Real Money to Client Bank / Mobile Money
            </h3>
            <p className="text-xs text-[#AAB6C8] mt-0.5">
              {player.displayName || 'SwariBet Player'} · Real: <span className="text-[#22C55E] font-mono font-bold tabular-nums">KES {realBal.toLocaleString()}</span> · Fake: <span className="text-[#FFB020] font-mono tabular-nums">{fakeBal.toLocaleString()}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#AAB6C8] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
            Payout Gateway
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-[#30445F] bg-[#071426] text-xs text-white focus:outline-none focus:border-[#A3F500]"
            >
              <option value="auto">Auto (Primary Active Gateway)</option>
              <option value="paystack">Paystack (Bank &amp; MoMo)</option>
              <option value="sasapay">SasaPay (KE M-Pesa B2C)</option>
              <option value="manual_bank">Record Manual Bank Transfer</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
            Destination Channel
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as typeof channel)}
              className="px-2.5 py-2 rounded-lg border border-[#30445F] bg-[#071426] text-xs text-white focus:outline-none focus:border-[#A3F500]"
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
          <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
            Country
            <select
              value={countryCode}
              onChange={(e) => {
                const c = e.target.value;
                setCountryCode(c);
                const found = COUNTRY_OPTIONS.find((x) => x.code === c);
                if (found) setCurrency(found.currency);
              }}
              className="px-2.5 py-2 rounded-lg border border-[#30445F] bg-[#071426] text-xs text-white focus:outline-none focus:border-[#A3F500]"
            >
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.currency})
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
            Currency
            <input
              type="text"
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              className="px-2.5 py-2 rounded-lg border border-[#30445F] bg-[#071426] font-mono text-xs text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
            Recipient Full Name
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              required
              className="px-2.5 py-2 rounded-lg border border-[#30445F] bg-[#071426] text-xs text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
            {channel === 'bank' ? 'Bank Account Number' : channel === 'till' ? 'Till Number' : 'Phone / Account Number'}
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              required
              className="px-2.5 py-2 rounded-lg border border-[#30445F] bg-[#071426] font-mono text-xs text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
            {channel === 'mobile_money' ? 'Network (mpesa/mtn/airtel)' : 'Bank Name'}
            {channel === 'mobile_money' ? (
              <input
                type="text"
                value={network}
                onChange={(e) => setNetwork(e.target.value)}
                placeholder="mpesa"
                className="px-2.5 py-2 rounded-lg border border-[#30445F] bg-[#071426] text-xs text-white focus:outline-none focus:border-[#A3F500]"
              />
            ) : (
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g. Equity, KCB, GTBank"
                className="px-2.5 py-2 rounded-lg border border-[#30445F] bg-[#071426] text-xs text-white focus:outline-none focus:border-[#A3F500]"
              />
            )}
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
            {channel === 'manual_bank' ? 'Bank Reference / Receipt #' : 'Bank Code / Paybill #'}
            <input
              type="text"
              value={bankCode}
              onChange={(e) => setBankCode(e.target.value)}
              placeholder={channel === 'manual_bank' ? 'REF-123456' : 'e.g. 058 or Paybill'}
              className="px-2.5 py-2 rounded-lg border border-[#30445F] bg-[#071426] font-mono text-xs text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
            Payout Amount ({currency})
            <input
              type="number"
              min={10}
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              className="px-2.5 py-2 rounded-lg border border-[#30445F] bg-[#071426] font-mono text-sm text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
            Reason / Narration
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-[#30445F] bg-[#071426] text-xs text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-xs text-[#AAB6C8] cursor-pointer">
          <input
            type="checkbox"
            checked={deductFromRealBalance}
            onChange={(e) => setDeductFromRealBalance(e.target.checked)}
            className="accent-[#00B8FF]"
          />
          <span>Deduct from client Real Balance (fake/promo chips are never paid to real banks)</span>
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#30445F] text-xs font-semibold text-[#AAB6C8] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00B8FF] hover:bg-[#009EE0] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer transition-colors"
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
    <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4 text-[#00B8FF]" />
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
          Admin Real-Bank &amp; Mobile Money Payout History ({payouts.length})
        </h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-[#30445F] text-[10px] uppercase text-slate-500 dark:text-[#64748B]">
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
                className="border-b border-slate-100 dark:border-[#30445F]/60 font-mono text-[11px]"
              >
                <td className="py-2 pr-3 font-sans">
                  <div className="font-bold text-slate-900 dark:text-white">{p.recipientName}</div>
                  <div className="text-[10px] text-slate-500 dark:text-[#64748B]">{p.playerName}</div>
                </td>
                <td className="py-2 pr-3 text-slate-700 dark:text-[#AAB6C8]">
                  <div className="uppercase text-[10px] font-bold">{p.channel}</div>
                  <div>
                    {p.bankName ? `${p.bankName} · ` : ''}
                    {p.accountNumber}
                  </div>
                </td>
                <td className="py-2 pr-3 uppercase text-[10px] text-[#64748B]">{p.provider}</td>
                <td className="py-2 pr-3 text-right font-bold text-[#22C55E] tabular-nums">
                  {p.currency} {(Number(p.amount) || 0).toLocaleString()}
                </td>
                <td className="py-2 pr-3">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      p.status === 'completed'
                        ? 'bg-[#22C55E]/20 text-[#22C55E]'
                        : p.status === 'failed'
                        ? 'bg-[#EF4444]/20 text-[#EF4444]'
                        : 'bg-[#FFB020]/20 text-[#FFB020]'
                    }`}
                  >
                    {p.status}
                  </span>
                </td>
                <td className="py-2 text-[10px] text-[#64748B]">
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

interface AdminWithdrawModalProps {
  player: MonitoredPlayerRecord;
  onClose: () => void;
  onDone: (msg: { ok: boolean; text: string }) => void;
}

export const AdminWithdrawModal: React.FC<AdminWithdrawModalProps> = ({ player, onClose, onDone }) => {
  const realBal = player.realBalance ?? player.balance ?? 0;
  const fakeBal = player.fakeBalance ?? 0;
  const [kind, setKind] = useState<'real' | 'fake'>('real');
  const [amount, setAmount] = useState(realBal > 0 ? String(Math.min(realBal, 500)) : '0');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      onDone({ ok: false, text: 'Enter a withdrawal amount greater than 0.' });
      return;
    }
    if (reason.trim().length < 4) {
      onDone({ ok: false, text: 'Enter a clear reason (at least 4 characters) for withdrawal.' });
      return;
    }
    setBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        onDone({ ok: false, text: 'Admin session expired.' });
        return;
      }
      const res = await fetch(`/api/admin/players/${encodeURIComponent(player.uid)}/withdraw`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ kind, amount: numeric, reason: reason.trim() }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        message?: string;
        error?: string;
        wallet?: { balance: number; realBalance: number; fakeBalance: number };
      }>(res);
      if (!res.ok || !json?.ok) {
        onDone({ ok: false, text: json?.error || 'Could not withdraw balance.' });
        return;
      }
      if (json.wallet) {
        await Promise.allSettled([
          updateDoc(doc(db, 'users', player.uid), {
            balance: json.wallet.balance,
            realBalance: json.wallet.realBalance,
            fakeBalance: json.wallet.fakeBalance,
            updatedAt: serverTimestamp(),
          }).catch(() => {}),
          setDoc(
            doc(db, 'playerSummaries', player.uid),
            {
              uid: player.uid,
              balance: json.wallet.balance,
              realBalance: json.wallet.realBalance,
              fakeBalance: json.wallet.fakeBalance,
              updatedAtIso: new Date().toISOString(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {}),
        ]);
      }
      onDone({ ok: true, text: json.message || 'Balance withdrawn and logged.' });
      onClose();
    } catch {
      onDone({ ok: false, text: 'Network error while withdrawing balance.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071426]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-[#30445F] bg-[#101F33] text-white p-5 flex flex-col gap-3.5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <ArrowUpRight className="w-4 h-4 text-[#FFB020]" />
              Withdraw User Balance
            </h3>
            <p className="text-xs text-[#AAB6C8] mt-0.5">
              {player.displayName || 'SwariBet Player'} · Real: KSh {realBal.toLocaleString('en-KE')} · Fake: KSh{' '}
              {fakeBal.toLocaleString('en-KE')}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-[#AAB6C8] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setKind('real')}
            className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
              kind === 'real'
                ? 'border-[#FFB020] bg-[#FFB020]/20 text-[#FFB020]'
                : 'border-[#30445F] bg-[#14243A] text-[#AAB6C8]'
            }`}
          >
            Real Cash
          </button>
          <button
            type="button"
            onClick={() => setKind('fake')}
            className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
              kind === 'fake'
                ? 'border-[#FFB020] bg-[#FFB020]/20 text-[#FFB020]'
                : 'border-[#30445F] bg-[#14243A] text-[#AAB6C8]'
            }`}
          >
            Fake / Promo
          </button>
        </div>

        <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
          <span className="flex items-center justify-between gap-2">
            <span>Amount to Withdraw (KSh)</span>
            {(kind === 'real' ? realBal : fakeBal) > 0 && (
              <button
                type="button"
                onClick={() => setAmount(String(kind === 'real' ? realBal : fakeBal))}
                className="text-[10px] font-bold text-[#00B8FF] hover:text-[#A3F500] underline cursor-pointer"
              >
                Withdraw All (KSh {(kind === 'real' ? realBal : fakeBal).toLocaleString('en-KE')})
              </button>
            )}
          </span>
          <input
            type="number"
            min={0.01}
            step="any"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#30445F] bg-[#071426] font-mono text-sm text-white focus:outline-none focus:border-[#A3F500]"
          />
        </label>

        <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
          Mandatory Audit Reason
          <input
            type="text"
            required
            minLength={4}
            maxLength={160}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Manual payout settled outside gateway / account closure"
            className="px-3 py-2 rounded-xl border border-[#30445F] bg-[#071426] text-xs text-white focus:outline-none focus:border-[#A3F500]"
          />
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#30445F] text-xs font-semibold text-[#AAB6C8] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || reason.trim().length < 4}
            className="px-4 py-2 rounded-xl bg-[#FFB020] hover:bg-[#F59E0B] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
          >
            {busy ? 'Withdrawing...' : 'Confirm Withdrawal'}
          </button>
        </div>
      </form>
    </div>
  );
};

interface AdminResetPasswordModalProps {
  player: MonitoredPlayerRecord;
  onClose: () => void;
  onDone: (msg: { ok: boolean; text: string }) => void;
}

export const AdminResetPasswordModal: React.FC<AdminResetPasswordModalProps> = ({
  player,
  onClose,
  onDone,
}) => {
  const [busy, setBusy] = useState(false);
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const generateLink = async () => {
    setBusy(true);
    setLocalError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setLocalError('Admin session expired. Sign in again.');
        return;
      }
      const res = await fetch(
        `/api/admin/players/${encodeURIComponent(player.uid)}/reset-password-link`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email: player.email || '' }),
        }
      );
      const json = await safeParseJson<{
        ok?: boolean;
        resetLink?: string;
        message?: string;
        error?: string;
      }>(res);
      if (!res.ok || !json?.ok || !json.resetLink) {
        setLocalError(json?.error || 'Could not generate password reset link.');
        return;
      }
      setResetLink(json.resetLink);
      onDone({ ok: true, text: json.message || 'Password reset link generated.' });
    } catch {
      setLocalError('Network error generating password reset link.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071426]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#30445F] bg-[#101F33] text-white p-5 flex flex-col gap-3.5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#00B8FF]" />
              Account Password Reset
            </h3>
            <p className="text-xs text-[#AAB6C8] mt-0.5">
              {player.displayName || 'SwariBet Player'} · {player.email || player.phoneNumber || player.uid.slice(0, 12)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-[#AAB6C8] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl border border-[#00B8FF]/30 bg-[#00B8FF]/10 p-3 text-xs text-white leading-relaxed">
          For security, user passwords are encrypted one-way and can never be viewed or read by admins. Instead, you can generate a secure one-time password reset link to share with the user.
        </div>

        {localError && (
          <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#EF4444]">
            {localError}
          </div>
        )}

        {resetLink && (
          <div className="rounded-xl border border-[#22C55E]/35 bg-[#071426] p-3 flex flex-col gap-2">
            <div className="text-[10px] font-bold uppercase text-[#22C55E]">One-Time Reset Link</div>
            <div className="text-[11px] font-mono text-[#AAB6C8] break-all max-h-24 overflow-y-auto">
              {resetLink}
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(resetLink).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                });
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#A3F500] hover:bg-[#93DF00] text-[#071426] text-xs font-extrabold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copied!' : 'Copy Reset Link'}
            </button>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#30445F] text-xs font-semibold text-[#AAB6C8] hover:text-white cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => void generateLink()}
            disabled={busy}
            className="px-4 py-2 rounded-xl bg-[#00B8FF] hover:bg-[#009EE0] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer transition-colors"
          >
            {busy ? 'Generating...' : resetLink ? 'Regenerate Link' : 'Generate Reset Link'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface AdminDeleteUserModalProps {
  player: MonitoredPlayerRecord;
  onClose: () => void;
  onDone: (msg: { ok: boolean; text: string }) => void;
}

export const AdminDeleteUserModal: React.FC<AdminDeleteUserModalProps> = ({
  player,
  onClose,
  onDone,
}) => {
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmText.trim().toUpperCase() !== 'DELETE') return;
    setBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        onDone({ ok: false, text: 'Admin session expired.' });
        return;
      }
      const res = await fetch(`/api/admin/players/${encodeURIComponent(player.uid)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await safeParseJson<{ ok?: boolean; message?: string; error?: string }>(res);
      if (!res.ok || !json?.ok) {
        onDone({ ok: false, text: json?.error || 'Could not delete user account.' });
        return;
      }
      onDone({ ok: true, text: json.message || 'User account deleted.' });
      onClose();
    } catch {
      onDone({ ok: false, text: 'Network error deleting user account.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071426]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleDelete}
        className="w-full max-w-md rounded-2xl border border-[#EF4444]/40 bg-[#101F33] text-white p-5 flex flex-col gap-3.5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-[#EF4444] flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              Delete User Account
            </h3>
            <p className="text-xs text-[#AAB6C8] mt-0.5">
              {player.displayName || 'SwariBet Player'} · {player.phoneNumber || player.email || player.uid}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-[#AAB6C8] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 p-3 text-xs text-white leading-relaxed">
          This permanently removes the user login, active session locks, and phone reservation. Financial ledger entries are preserved permanently for audit records.
        </div>

        <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
          Type <span className="font-mono text-[#EF4444]">DELETE</span> to confirm
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE"
            className="px-3 py-2 rounded-xl border border-[#30445F] bg-[#071426] font-mono text-xs text-white focus:outline-none focus:border-[#EF4444]"
          />
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#30445F] text-xs font-semibold text-[#AAB6C8] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || confirmText.trim().toUpperCase() !== 'DELETE'}
            className="px-4 py-2 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
          >
            {busy ? 'Deleting...' : 'Delete User'}
          </button>
        </div>
      </form>
    </div>
  );
};
