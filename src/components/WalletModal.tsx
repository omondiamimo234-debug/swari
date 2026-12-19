import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Loader2,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, isDegradableFirestoreError } from '../firebase';
import {
  AdminDepositAccount,
  ManualDepositRequest,
  PaymentProviderId,
  PublicGatewayOption,
  WalletTransaction,
} from '../types/sportsbook';
import {
  COUNTRY_OPTIONS,
  getCountryOption,
  inferCountryFromPhone,
  isValidPhoneNumber,
  normalizePhoneForStorage,
  saveLocalCountry,
  saveLocalPhone,
} from '../utils/phone';
import { safeParseJson } from '../utils/safeFetch';

export interface WalletActionResult {
  ok: boolean;
  status?: 'pending' | 'completed';
  message?: string;
  error?: string;
  bonusAwarded?: number;
  authorizationUrl?: string;
}

interface WalletModalProps {
  isOpen: boolean;
  initialTab?: 'deposit' | 'withdraw' | 'history';
  onClose: () => void;
  balance: number;
  realBalance?: number;
  fakeBalance?: number;
  phoneNumber: string;
  countryCode?: string;
  userEmail?: string;
  isLoggedIn: boolean;
  welcomeBonusAvailable?: boolean;
  paymentConfigured?: boolean;
  withdrawConfigured?: boolean;
  activeGateways?: PublicGatewayOption[];
  depositAccounts?: AdminDepositAccount[];
  transactions: WalletTransaction[];
  onDeposit: (
    amount: number,
    phone: string,
    provider?: PaymentProviderId,
    opts?: {
      countryCode?: string;
      currency?: string;
      network?: string;
      checkoutMode?: 'collection' | 'payment_link';
    }
  ) => Promise<WalletActionResult>;
  onWithdraw: (
    amount: number,
    phone: string,
    provider?: PaymentProviderId,
    opts?: { countryCode?: string; currency?: string; network?: string }
  ) => Promise<WalletActionResult>;
  onChangeCountry?: (code: string) => void;
  onManualDepositSubmitted?: () => void;
  onLogin: (phone: string) => void;
  onLogout: () => void;
  onOpenSupport?: () => void;
}

const MIN_DEPOSIT_KES = 50;
const MIN_WITHDRAW_KES = 150;
const QUICK_DEPOSIT_PRESETS = [50, 100, 200, 500, 1000, 5000];
const QUICK_WITHDRAW_PRESETS = [150, 500, 1000, 5000];

export const WalletModal: React.FC<WalletModalProps> = ({
  isOpen,
  initialTab = 'deposit',
  onClose,
  balance,
  realBalance: realBalanceProp,
  fakeBalance: fakeBalanceProp,
  phoneNumber,
  countryCode = 'KE',
  userEmail,
  isLoggedIn,
  welcomeBonusAvailable = false,
  paymentConfigured = false,
  withdrawConfigured = false,
  activeGateways = [],
  depositAccounts = [],
  transactions,
  onDeposit,
  onWithdraw,
  onChangeCountry,
  onManualDepositSubmitted,
  onLogin,
  onLogout,
  onOpenSupport,
}) => {
  const depositGateways = activeGateways.filter((g) => g.depositConfigured);
  const withdrawGateways = activeGateways.filter((g) => g.withdrawConfigured);

  const [tab, setTab] = useState<'deposit' | 'withdraw' | 'history'>(initialTab);
  const [depositStep, setDepositStep] = useState<1 | 2>(1);
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>(countryCode || 'KE');
  const [selectedDepositGateway, setSelectedDepositGateway] = useState<PaymentProviderId | undefined>(
    depositGateways[0]?.id
  );
  const [selectedWithdrawGateway, setSelectedWithdrawGateway] = useState<
    PaymentProviderId | undefined
  >(withdrawGateways[0]?.id);
  const [depositChannel, setDepositChannel] = useState<'gateway' | 'account'>(
    depositGateways.length > 0 ? 'gateway' : 'account'
  );
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [senderInput, setSenderInput] = useState<string>('');
  const [referenceInput, setReferenceInput] = useState<string>('');
  const [copiedAccId, setCopiedAccId] = useState<string | null>(null);
  const [myManualRequests, setMyManualRequests] = useState<ManualDepositRequest[]>([]);

  const [amountInput, setAmountInput] = useState<string>('');
  const [withdrawAmount, setWithdrawAmount] = useState<number>(150);
  const [phoneInput, setPhoneInput] = useState<string>(phoneNumber);
  const [notice, setNotice] = useState<{
    type: 'ok' | 'err' | 'pending';
    text: string;
    authorizationUrl?: string;
  } | null>(null);
  const [processing, setProcessing] = useState(false);

  const selectedCountry = useMemo(
    () => getCountryOption(selectedCountryCode),
    [selectedCountryCode]
  );

  const matchingAccounts = useMemo(() => {
    const active = depositAccounts.filter((a) => a.active);
    const local = active.filter(
      (a) => a.countryCode === selectedCountry.code || a.countryCode === 'GLOBAL'
    );
    return local.length > 0 ? local : active;
  }, [depositAccounts, selectedCountry.code]);

  const selectedManualAccount = useMemo(
    () =>
      matchingAccounts.find((a) => a.id === selectedAccountId) || matchingAccounts[0] || null,
    [matchingAccounts, selectedAccountId]
  );

  const effectiveMinDeposit =
    depositChannel === 'account' && selectedManualAccount
      ? selectedManualAccount.minAmount
      : MIN_DEPOSIT_KES;
  const effectiveMaxDeposit =
    depositChannel === 'account' && selectedManualAccount
      ? selectedManualAccount.maxAmount
      : 250000;

  const refreshMyManualRequests = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/deposits/manual/my', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await safeParseJson<{ ok?: boolean; requests?: ManualDepositRequest[] }>(res);
        if (json?.ok && Array.isArray(json.requests)) {
          setMyManualRequests(json.requests);
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    if (
      depositGateways.length > 0 &&
      (!selectedDepositGateway || !depositGateways.some((g) => g.id === selectedDepositGateway))
    ) {
      setSelectedDepositGateway(depositGateways[0].id);
    }
    if (
      withdrawGateways.length > 0 &&
      (!selectedWithdrawGateway || !withdrawGateways.some((g) => g.id === selectedWithdrawGateway))
    ) {
      setSelectedWithdrawGateway(withdrawGateways[0].id);
    }
  }, [activeGateways, depositGateways, withdrawGateways, selectedDepositGateway, selectedWithdrawGateway]);

  useEffect(() => {
    if (matchingAccounts.length > 0 && (!selectedAccountId || !matchingAccounts.some((a) => a.id === selectedAccountId))) {
      setSelectedAccountId(matchingAccounts[0].id);
    }
  }, [matchingAccounts, selectedAccountId]);

  useEffect(() => {
    if (depositGateways.length === 0 && matchingAccounts.length > 0) {
      setDepositChannel('account');
    }
  }, [depositGateways.length, matchingAccounts.length]);

  useEffect(() => {
    if (countryCode) {
      setSelectedCountryCode(countryCode);
    }
  }, [countryCode]);

  useEffect(() => {
    if (phoneNumber) {
      setPhoneInput(phoneNumber);
      setSenderInput((prev) => prev || phoneNumber);
      if (!countryCode || countryCode === 'KE') {
        const inferred = inferCountryFromPhone(phoneNumber);
        if (inferred.code !== 'GLOBAL') {
          setSelectedCountryCode(inferred.code);
        }
      }
    }
  }, [phoneNumber, countryCode]);

  useEffect(() => {
    if (isValidPhoneNumber(phoneInput, selectedCountryCode)) {
      saveLocalPhone(auth.currentUser?.uid, phoneInput, selectedCountryCode);
    }
  }, [phoneInput, selectedCountryCode]);

  useEffect(() => {
    if (!isOpen) return;
    setNotice(null);
    setDepositStep(1);
    setTab(initialTab);
    const user = auth.currentUser;
    if (!isLoggedIn || !user) return;
    void refreshMyManualRequests();
    const unsub = onSnapshot(
      query(collection(db, 'manualDeposits'), where('userId', '==', user.uid), limit(30)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ManualDepositRequest)
          .sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));
        setMyManualRequests((prev) => {
          const map = new Map<string, ManualDepositRequest>();
          for (const p of prev) map.set(p.id, p);
          for (const r of list) {
            if (r && r.id) map.set(r.id, r);
          }
          return Array.from(map.values()).sort((a, b) =>
            (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '')
          );
        });
      },
      (err) => {
        if (!isDegradableFirestoreError(err)) {
          // Non-fatal fallback to REST endpoint
        }
      }
    );
    return () => unsub();
  }, [isOpen, initialTab, isLoggedIn, refreshMyManualRequests]);

  if (!isOpen) return null;

  const cleanPhone = (raw: string) => normalizePhoneForStorage(raw, selectedCountryCode);
  const numericAmount = Math.max(0, Math.floor(Number(amountInput) || 0));
  const hasAnyDepositOption = paymentConfigured || matchingAccounts.length > 0;
  const activeBarCount =
    tab === 'deposit'
      ? depositStep === 1
        ? numericAmount >= MIN_DEPOSIT_KES
          ? 2
          : 1
        : processing
        ? 4
        : 3
      : 1;

  const safeFakeBalance = Number(
    Math.max(0, Math.min(balance, fakeBalanceProp ?? 0)).toFixed(2)
  );
  const safeRealBalance = Number(
    Math.max(0, Math.min(balance, realBalanceProp ?? (balance - safeFakeBalance))).toFixed(2)
  );

  const formattedBalance = balance.toLocaleString('en-KE', {
    minimumFractionDigits: balance % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

  const handleSelectCountry = (nextCode: string) => {
    const opt = getCountryOption(nextCode);
    setSelectedCountryCode(opt.code);
    saveLocalCountry(auth.currentUser?.uid, opt.code);
    onChangeCountry?.(opt.code);
  };

  const handleCopyAccountNumber = async (acc: AdminDepositAccount) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(acc.accountNumber).catch(() => {});
    }
    setCopiedAccId(acc.id);
    window.setTimeout(() => setCopiedAccId(null), 2000);
  };

  const handleContinueDeposit = () => {
    setNotice(null);
    if (!hasAnyDepositOption) {
      setNotice({
        type: 'err',
        text: 'No Payment API or Deposit Account is configured yet.',
      });
      return;
    }
    const minNeeded = depositGateways.length > 0 ? Math.min(MIN_DEPOSIT_KES, effectiveMinDeposit) : effectiveMinDeposit;
    if (numericAmount < minNeeded || numericAmount > Math.max(250000, effectiveMaxDeposit)) {
      setNotice({
        type: 'err',
        text: `Minimum deposit is ${selectedCountry.currency} ${minNeeded.toLocaleString()} (max ${Math.max(250000, effectiveMaxDeposit).toLocaleString()}).`,
      });
      return;
    }
    if (!isLoggedIn) {
      onLogin(cleanPhone(phoneInput));
      return;
    }
    setDepositStep(2);
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (!isLoggedIn) {
      onLogin(cleanPhone(phoneInput));
      return;
    }

    if (depositChannel === 'account') {
      if (!selectedManualAccount) {
        setNotice({ type: 'err', text: 'Select a deposit account first.' });
        return;
      }
      if (
        numericAmount < selectedManualAccount.minAmount ||
        numericAmount > selectedManualAccount.maxAmount
      ) {
        setNotice({
          type: 'err',
          text: `Amount must be between ${selectedManualAccount.currency} ${selectedManualAccount.minAmount.toLocaleString()} and ${selectedManualAccount.maxAmount.toLocaleString()}.`,
        });
        return;
      }
      if (!referenceInput.trim() || referenceInput.trim().length < 3) {
        setNotice({
          type: 'err',
          text: 'Enter the payment confirmation/reference code you received after sending funds.',
        });
        return;
      }
      setProcessing(true);
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) {
          setNotice({ type: 'err', text: 'Sign in first to submit a deposit code.' });
          return;
        }
        const res = await fetch('/api/deposits/manual', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            accountId: selectedManualAccount.id,
            amount: numericAmount,
            referenceCode: referenceInput.trim(),
            senderPhoneOrName: senderInput.trim() || cleanPhone(phoneInput),
            phone: cleanPhone(phoneInput),
          }),
        });
        const json = await safeParseJson<{
          ok?: boolean;
          message?: string;
          error?: string;
          request?: ManualDepositRequest;
        }>(res);
        if (!res.ok || !json?.ok) {
          setNotice({ type: 'err', text: json?.error || 'Could not submit deposit reference.' });
          return;
        }
        if (json.request) {
          const r = json.request;
          setDoc(doc(db, 'manualDeposits', r.id), {
            id: r.id,
            userId: r.userId,
            ...(r.userEmail ? { userEmail: r.userEmail } : {}),
            userPhone: r.userPhone || '',
            accountId: r.accountId,
            accountLabel: r.accountLabel,
            countryCode: r.countryCode,
            currency: r.currency,
            amount: r.amount,
            referenceCode: r.referenceCode,
            senderPhoneOrName: r.senderPhoneOrName,
            status: 'pending',
            creditedToWallet: false,
            createdAtIso: r.createdAtIso,
            updatedAtIso: r.updatedAtIso,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        setReferenceInput('');
        setNotice({
          type: 'ok',
          text:
            json.message ||
            `Deposit code submitted to ${selectedManualAccount.providerLabel}. Funds will be credited right away after verification.`,
        });
        await refreshMyManualRequests();
        onManualDepositSubmitted?.();
      } finally {
        setProcessing(false);
      }
      return;
    }

    if (!paymentConfigured) {
      setNotice({
        type: 'err',
        text: 'Instant payment gateways are not active yet. Use an Admin Deposit Account tab below.',
      });
      return;
    }

    const normalized = cleanPhone(phoneInput);
    if (!isValidPhoneNumber(normalized, selectedCountryCode)) {
      setNotice({
        type: 'err',
        text: `Enter a valid phone number (${selectedCountry.phonePlaceholder}).`,
      });
      return;
    }
    if (numericAmount < MIN_DEPOSIT_KES || numericAmount > 250000) {
      setNotice({
        type: 'err',
        text: `Minimum deposit is ${MIN_DEPOSIT_KES} (max 250,000).`,
      });
      return;
    }

    setProcessing(true);
    try {
      const res = await onDeposit(numericAmount, normalized, selectedDepositGateway, {
        countryCode: selectedCountry.code,
        currency: selectedCountry.currency,
        network: selectedCountry.defaultNetwork,
      });
      if (!res.ok) {
        setNotice({ type: 'err', text: res.error || 'Could not process deposit.' });
        return;
      }
      const isPending = res.status === 'pending' || Boolean(res.authorizationUrl);
      setNotice({
        type: isPending ? 'pending' : 'ok',
        text:
          res.message ||
          (isPending
            ? 'Awaiting payment confirmation. Your balance will update automatically once payment succeeds.'
            : res.bonusAwarded && res.bonusAwarded > 0
            ? `Payment confirmed · ${numericAmount.toLocaleString()} + ${res.bonusAwarded.toLocaleString()} Welcome Bonus credited!`
            : `Payment confirmed · ${numericAmount.toLocaleString()} credited.`),
        ...(res.authorizationUrl ? { authorizationUrl: res.authorizationUrl } : {}),
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (!withdrawConfigured) {
      setNotice({
        type: 'err',
        text: 'Withdrawals are disabled until an instant Payment API is enabled in Admin Studio.',
      });
      return;
    }

    const normalized = cleanPhone(phoneInput);
    if (!isLoggedIn) {
      onLogin(normalized);
      return;
    }
    if (!isValidPhoneNumber(normalized, selectedCountryCode)) {
      setNotice({
        type: 'err',
        text: `Enter a valid recipient number (${selectedCountry.phonePlaceholder}).`,
      });
      return;
    }
    if (withdrawAmount < MIN_WITHDRAW_KES || withdrawAmount > 250000) {
      setNotice({
        type: 'err',
        text: `Minimum withdrawal is ${MIN_WITHDRAW_KES} (max 250,000).`,
      });
      return;
    }
    if (withdrawAmount > safeRealBalance) {
      setNotice({
        type: 'err',
        text:
          safeFakeBalance > 0
            ? `Only KES ${safeRealBalance.toLocaleString()} real cash is withdrawable (KES ${safeFakeBalance.toLocaleString()} is promo/bonus chips for betting).`
            : 'Withdrawal exceeds available balance.',
      });
      return;
    }

    setProcessing(true);
    try {
      const res = await onWithdraw(withdrawAmount, normalized, selectedWithdrawGateway, {
        countryCode: selectedCountry.code,
        currency: selectedCountry.currency,
        network: selectedCountry.defaultNetwork,
      });
      if (!res.ok) {
        setNotice({ type: 'err', text: res.error || 'Could not complete payout.' });
        return;
      }
      setNotice({
        type: 'ok',
        text:
          res.message ||
          `Sent ${withdrawAmount.toLocaleString()} to ${normalized} (${selectedCountry.name}).`,
      });
    } finally {
      setProcessing(false);
    }
  };

  const headerTag =
    selectedCountry.code === 'KE'
      ? 'M-PESA / GLOBAL'
      : `${selectedCountry.flag} ${selectedCountry.currency}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Wallet"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <div className="relative w-full max-w-[440px] rounded-3xl border border-white/10 bg-[#10131A] text-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Subtle warm ambient glow behind top bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-orange-500/12 via-orange-500/4 to-transparent"
        />

        {/* Header */}
        <div className="relative px-5 pt-5 pb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center shadow-lg shadow-orange-600/25 shrink-0">
              <Wallet className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-black tracking-tight text-white leading-tight">
                {tab === 'deposit' ? 'Deposit' : tab === 'withdraw' ? 'Withdraw' : 'Wallet History'}
              </h2>
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <span className="px-1.5 py-0.5 rounded bg-emerald-900/70 text-emerald-400 text-[10px] font-extrabold uppercase tracking-wider">
                  {headerTag}
                </span>
                <span className="text-xs text-slate-400">
                  {tab === 'deposit'
                    ? 'All countries & instant channels'
                    : tab === 'withdraw'
                    ? 'Instant multi-country payout'
                    : 'Recent transactions'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet"
            className="w-9 h-9 rounded-full bg-[#1C212C] hover:bg-[#252C3B] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative px-5 pb-6 overflow-y-auto flex flex-col gap-4">
          {/* Country Switcher */}
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0B0E14] border border-white/[0.07] px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 shrink-0">
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>Country</span>
            </div>
            <select
              value={selectedCountryCode}
              onChange={(e) => handleSelectCountry(e.target.value)}
              aria-label="Select country"
              className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer text-right max-w-[230px]"
            >
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code} className="bg-[#10131A] text-white">
                  {c.flag} {c.name} ({c.currency})
                </option>
              ))}
            </select>
          </div>

          {/* Deposit / Withdraw / History Switcher */}
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#0B0E14] p-1 border border-white/[0.07]">
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setTab('deposit');
              }}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                tab === 'deposit'
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Deposit
            </button>
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setTab('withdraw');
              }}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                tab === 'withdraw'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Withdraw
            </button>
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setTab('history');
              }}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                tab === 'history'
                  ? 'bg-[#1D2432] text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              History
            </button>
          </div>

          {/* Balance Card */}
          <div className="rounded-2xl bg-[#161A23] border border-white/[0.07] px-4 py-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                  TOTAL BALANCE
                </div>
                {isLoggedIn ? (
                  <div className="mt-0.5 flex items-baseline gap-1.5">
                    <span className="text-xs font-bold text-slate-400">KES</span>
                    <span className="text-xl font-black font-mono tabular-nums text-white">
                      {formattedBalance}
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onLogin(cleanPhone(phoneInput))}
                    className="mt-0.5 text-sm font-bold text-orange-400 hover:underline cursor-pointer text-left"
                  >
                    Sign in to top up wallet
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                {[1, 2, 3, 4].map((stepIdx) => (
                  <span
                    key={stepIdx}
                    className={`h-1.5 rounded-full transition-all ${
                      stepIdx <= activeBarCount ? 'w-5 bg-orange-500' : 'w-3.5 bg-[#2A303D]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {isLoggedIn && safeFakeBalance > 0 && (
              <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between gap-2 text-[11px]">
                <span className="text-emerald-400 font-bold">
                  Withdrawable Cash: <span className="font-mono">KES {safeRealBalance.toLocaleString()}</span>
                </span>
                <span className="text-amber-300 font-bold">
                  Promo/Bonus Chips: <span className="font-mono">KES {safeFakeBalance.toLocaleString()}</span>
                </span>
              </div>
            )}
          </div>

          {welcomeBonusAvailable && tab === 'deposit' && depositStep === 2 && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong>100% Welcome Bonus</strong> up to 10,000 applies on your first deposit.
              </span>
            </div>
          )}

          {notice && (
            <div
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                notice.type === 'err'
                  ? 'bg-rose-500/10 border-rose-500/35 text-rose-300'
                  : notice.type === 'pending'
                  ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                  : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
              }`}
            >
              <div className="flex items-start gap-2">
                {notice.type === 'pending' && (
                  <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                )}
                {notice.type === 'ok' && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                )}
                <span>{notice.text}</span>
              </div>
              {notice.authorizationUrl && (
                <a
                  href={notice.authorizationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0E14] text-xs font-bold"
                >
                  Complete Checkout Payment
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {tab === 'deposit' && depositStep === 1 && (
            <div className="flex flex-col gap-3.5">
              <div>
                <label
                  htmlFor="wallet-deposit-amount"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2"
                >
                  HOW MUCH? ({selectedCountry.currency})
                </label>
                <div className="flex items-center gap-2.5 rounded-2xl border border-white/[0.09] bg-[#0B0E14] px-4 py-3 focus-within:border-orange-500 transition-colors">
                  <span className="text-sm font-bold text-slate-400">
                    {selectedCountry.currency}
                  </span>
                  <input
                    id="wallet-deposit-amount"
                    type="number"
                    min={MIN_DEPOSIT_KES}
                    max={Math.max(250000, effectiveMaxDeposit)}
                    inputMode="numeric"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0"
                    className="w-full bg-transparent text-2xl font-black font-mono tabular-nums text-white placeholder:text-slate-600 focus:outline-none"
                  />
                </div>
                <p className="text-xs text-slate-400 mt-1.5">
                  Minimum instant deposit {MIN_DEPOSIT_KES}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {QUICK_DEPOSIT_PRESETS.map((preset) => {
                  const active = numericAmount === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmountInput(String(preset))}
                      className={`min-h-[46px] rounded-xl font-mono text-sm font-extrabold tabular-nums border transition-colors cursor-pointer ${
                        active
                          ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                          : 'bg-[#151922] border-white/[0.07] hover:border-white/20 text-white'
                      }`}
                    >
                      {preset.toLocaleString()}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleContinueDeposit}
                className={`w-full min-h-[48px] rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  numericAmount >= MIN_DEPOSIT_KES
                    ? 'bg-orange-500 hover:bg-orange-400 text-white'
                    : 'bg-[#3B424D] hover:bg-[#464F5C] text-slate-200'
                }`}
              >
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {myManualRequests.length > 0 && (
                <div className="rounded-xl border border-white/[0.08] bg-[#141822] p-3 flex flex-col gap-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Recent Deposit Requests
                  </div>
                  {myManualRequests.slice(0, 3).map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between text-[11px] text-slate-300"
                    >
                      <span className="truncate">
                        {req.currency} {req.amount.toLocaleString()} ·{' '}
                        <span className="font-mono text-slate-400">{req.referenceCode}</span>
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-bold uppercase text-[9px] shrink-0 ${
                          req.status === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : req.status === 'rejected'
                            ? 'bg-rose-500/20 text-rose-400'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-1 flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenSupport) {
                      onOpenSupport();
                    } else {
                      setTab('history');
                    }
                  }}
                  className="text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  Paid but balance not updated?
                </button>
                <div className="flex items-center gap-3 text-[11px] text-slate-500">
                  <button
                    type="button"
                    onClick={() => {
                      setNotice(null);
                      setTab('withdraw');
                    }}
                    className="hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    Withdraw
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setNotice(null);
                      setTab('history');
                    }}
                    className="hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    Transactions
                  </button>
                  {isLoggedIn && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={onLogout}
                        className="text-rose-400/80 hover:text-rose-300 transition-colors cursor-pointer"
                      >
                        Sign out
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'deposit' && depositStep === 2 && (
            <form onSubmit={handleDepositSubmit} className="flex flex-col gap-4">
              <div className="rounded-2xl bg-[#151922] border border-white/[0.07] p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Deposit Amount
                  </div>
                  <div className="font-mono text-lg font-black text-orange-400 tabular-nums">
                    {selectedCountry.currency} {numericAmount.toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNotice(null);
                    setDepositStep(1);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Edit
                </button>
              </div>

              {depositGateways.length > 0 && matchingAccounts.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#0B0E14] p-1 border border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => setDepositChannel('gateway')}
                    className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                      depositChannel === 'gateway'
                        ? 'bg-orange-500 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Instant Prompt
                  </button>
                  <button
                    type="button"
                    onClick={() => setDepositChannel('account')}
                    className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                      depositChannel === 'account'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Deposit Accounts ({matchingAccounts.length})
                  </button>
                </div>
              )}

              {depositChannel === 'gateway' && depositGateways.length > 0 ? (
                <>
                  {depositGateways.length > 1 && (
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2">
                        Select Payment Gateway
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {depositGateways.map((gw) => {
                          const active = selectedDepositGateway === gw.id;
                          return (
                            <button
                              key={gw.id}
                              type="button"
                              onClick={() => setSelectedDepositGateway(gw.id)}
                              className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                                active
                                  ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                                  : 'bg-[#151922] border-white/[0.08] text-slate-300 hover:border-white/25'
                              }`}
                            >
                              {gw.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2">
                      {selectedCountry.flag} {selectedCountry.name} Mobile / Payment Number
                    </label>
                    <div className="flex items-center rounded-2xl border border-white/[0.09] bg-[#0B0E14] px-3.5 min-h-[48px] focus-within:border-orange-500">
                      <Smartphone className="w-4 h-4 text-emerald-400 mr-2.5 shrink-0" />
                      <input
                        type="tel"
                        required
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder={selectedCountry.phonePlaceholder}
                        className="w-full bg-transparent text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none"
                      />
                    </div>
                    {userEmail && !phoneNumber && (
                      <p className="text-[11px] text-slate-400 mt-1.5">
                        Account: {userEmail} · Enter your phone number for payment confirmation.
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={processing}
                    className="w-full min-h-[48px] rounded-2xl bg-orange-500 hover:bg-orange-400 disabled:opacity-60 text-white text-sm font-extrabold cursor-pointer flex items-center justify-center gap-2"
                  >
                    {processing && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {processing
                        ? 'Waiting for M-Pesa confirmation...'
                        : `Deposit ${selectedCountry.currency} ${numericAmount.toLocaleString()}`}
                    </span>
                  </button>
                  {processing && (
                    <p className="text-[11px] text-amber-300/90 text-center">
                      Enter your M-Pesa PIN on your phone. Your balance updates only after real payment confirmation.
                    </p>
                  )}
                </>
              ) : (
                /* Admin-Created Country Deposit Accounts */
                <div className="flex flex-col gap-3">
                  {matchingAccounts.length > 1 && (
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                      {matchingAccounts.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setSelectedAccountId(acc.id)}
                          className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold shrink-0 cursor-pointer ${
                            selectedManualAccount?.id === acc.id
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : 'bg-[#151922] border-white/[0.08] text-slate-300'
                          }`}
                        >
                          {acc.providerLabel} ({acc.currency})
                        </button>
                      ))}
                    </div>
                  )}

                  {selectedManualAccount ? (
                    <>
                      <div className="rounded-2xl border border-emerald-500/30 bg-[#131B26] p-3.5 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-400">
                            <Building2 className="w-3.5 h-3.5" />
                            {selectedManualAccount.providerLabel}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold uppercase text-slate-300">
                            {selectedManualAccount.countryCode} · {selectedManualAccount.currency}
                          </span>
                        </div>
                        <div className="text-xs text-slate-300 flex items-center justify-between">
                          <span className="text-slate-400">Account Name:</span>
                          <span className="font-bold text-white">
                            {selectedManualAccount.accountName}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0B0E14] px-3 py-2 border border-white/[0.07]">
                          <div>
                            <div className="text-[10px] text-slate-400 uppercase">
                              {selectedManualAccount.bankOrNetwork || selectedManualAccount.methodType}
                            </div>
                            <div className="font-mono text-sm font-black text-amber-400">
                              {selectedManualAccount.accountNumber}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopyAccountNumber(selectedManualAccount)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold text-white cursor-pointer"
                          >
                            {copiedAccId === selectedManualAccount.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                        {selectedManualAccount.instructions && (
                          <p className="text-[11px] text-slate-300 leading-relaxed">
                            {selectedManualAccount.instructions}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                          Sender Name or Phone Number
                        </label>
                        <input
                          type="text"
                          required
                          value={senderInput}
                          onChange={(e) => setSenderInput(e.target.value)}
                          placeholder={selectedCountry.phonePlaceholder}
                          className="w-full rounded-xl border border-white/[0.09] bg-[#0B0E14] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                          Payment Reference / Confirmation Code
                        </label>
                        <input
                          type="text"
                          required
                          value={referenceInput}
                          onChange={(e) => setReferenceInput(e.target.value)}
                          placeholder="e.g. TXN839201K / M-Pesa / Bank Receipt"
                          className="w-full rounded-xl border border-white/[0.09] bg-[#0B0E14] px-3.5 py-2.5 text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={processing}
                        className="w-full min-h-[48px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-extrabold cursor-pointer flex items-center justify-center gap-2"
                      >
                        {processing && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>
                          {processing
                            ? 'Submitting Confirmation...'
                            : `Submit Deposit Confirmation · ${selectedManualAccount.currency} ${numericAmount.toLocaleString()}`}
                        </span>
                      </button>
                    </>
                  ) : (
                    <div className="py-6 text-center text-xs text-slate-400">
                      No deposit accounts active for {selectedCountry.name} yet. Contact 24/7 Support or switch country.
                    </div>
                  )}
                </div>
              )}
            </form>
          )}

          {tab === 'withdraw' && (
            <form onSubmit={handleWithdraw} className="flex flex-col gap-3.5">
              {withdrawGateways.length > 1 && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
                    Payout Gateway
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {withdrawGateways.map((gw) => {
                      const active = selectedWithdrawGateway === gw.id;
                      return (
                        <button
                          key={gw.id}
                          type="button"
                          onClick={() => setSelectedWithdrawGateway(gw.id)}
                          className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                              : 'bg-[#151922] border-white/[0.08] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {gw.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    {selectedCountry.flag} {selectedCountry.name} Recipient Number
                  </label>
                </div>
                <div className="flex items-center rounded-2xl border border-white/[0.09] bg-[#0B0E14] px-3.5 min-h-[46px] focus-within:border-orange-500">
                  <Smartphone className="w-4 h-4 text-emerald-400 mr-2.5 shrink-0" />
                  <input
                    type="tel"
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder={selectedCountry.phonePlaceholder}
                    className="w-full bg-transparent text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    Withdraw Amount
                  </label>
                  <span className="text-[11px] font-mono text-slate-400">
                    Withdrawable: {selectedCountry.currency} {safeRealBalance.toLocaleString()} · Min {MIN_WITHDRAW_KES}
                  </span>
                </div>
                <div className="flex items-center gap-2 rounded-2xl border border-white/[0.09] bg-[#0B0E14] px-4 py-2.5 focus-within:border-orange-500">
                  <span className="text-sm font-bold text-slate-400">
                    {selectedCountry.currency}
                  </span>
                  <input
                    type="number"
                    min={MIN_WITHDRAW_KES}
                    max={250000}
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full bg-transparent text-xl font-black font-mono tabular-nums text-white focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-4 gap-2 mt-2">
                  {QUICK_WITHDRAW_PRESETS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setWithdrawAmount(v)}
                      className={`min-h-[40px] rounded-xl font-mono text-xs font-bold tabular-nums border cursor-pointer ${
                        withdrawAmount === v
                          ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                          : 'bg-[#151922] border-white/[0.07] text-slate-200 hover:border-white/20'
                      }`}
                    >
                      {v.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={processing || withdrawAmount > safeRealBalance || withdrawAmount < MIN_WITHDRAW_KES}
                className="w-full min-h-[48px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-[#272D38] disabled:text-slate-500 disabled:cursor-not-allowed text-white text-sm font-bold cursor-pointer flex items-center justify-center gap-2"
              >
                {processing && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {processing
                    ? 'Sending Payout...'
                    : withdrawAmount > safeRealBalance
                    ? `Insufficient Real Balance (${selectedCountry.currency} ${safeRealBalance.toLocaleString()})`
                    : `Withdraw ${selectedCountry.currency} ${withdrawAmount.toLocaleString()}`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setNotice(null);
                  setTab('deposit');
                }}
                className="text-xs font-medium text-slate-400 hover:text-white inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Deposit
              </button>
            </form>
          )}

          {tab === 'history' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col divide-y divide-white/[0.07] max-h-64 overflow-y-auto">
                {transactions.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No recent wallet transactions yet.
                  </div>
                ) : (
                  transactions.map((tx) => {
                    const st = tx.status || 'completed';
                    const isCredit = tx.type === 'deposit' || tx.type === 'win';
                    const stLabel =
                      st === 'completed'
                        ? 'Successful'
                        : st === 'pending'
                        ? 'Pending'
                        : 'Failed';
                    const stClass =
                      st === 'completed'
                        ? 'text-emerald-400'
                        : st === 'pending'
                        ? 'text-amber-300'
                        : 'text-rose-400';
                    return (
                      <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {st === 'pending' ? (
                            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                          ) : isCredit && st === 'completed' ? (
                            <ArrowDownLeft className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4 text-rose-400 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-200 truncate">{tx.reference}</div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                              <span>{tx.timestamp}</span>
                              {tx.currency ? <span>· {tx.currency}</span> : null}
                              <span>·</span>
                              <span className={`font-bold ${stClass}`}>{stLabel}</span>
                            </div>
                          </div>
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            st === 'failed'
                              ? 'text-slate-500 line-through'
                              : st === 'pending'
                              ? 'text-amber-300'
                              : isCredit
                              ? 'text-emerald-400'
                              : 'text-slate-300'
                          }`}
                        >
                          {isCredit ? '+' : '-'}
                          {tx.currency || 'KES'} {tx.amount.toLocaleString()}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setNotice(null);
                  setTab('deposit');
                }}
                className="text-xs font-medium text-slate-400 hover:text-white inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Deposit
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
