import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  Gift,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { auth } from '../firebase';
import { PlacedBet, UploadedMediaRecord, WalletTransaction } from '../types/sportsbook';
import {
  COUNTRY_OPTIONS,
  getCountryOption,
  inferCountryFromPhone,
  isValidPhoneNumber,
  normalizePhoneForStorage,
  saveLocalCountry,
  saveLocalPhone,
} from '../utils/phone';
import { MediaUploaderCard, UPLOADCARE_CDN_BASE, UploadcareDraftEntry } from './MediaUploaderCard';
import { WalletActionResult } from './WalletModal';
import { withAssetVersion } from '../utils/assetVersion';
import { PushNotificationCard } from './PushNotificationCard';

interface ProfileViewProps {
  siteName?: string;
  logoUrl?: string;
  appLogoUrl?: string;
  brandVersion?: string;
  balance: number;
  phoneNumber: string;
  countryCode?: string;
  userEmail?: string;
  displayName?: string;
  dailyLimit: number;
  isLoggedIn: boolean;
  hasPasswordProvider?: boolean;
  darkMode: boolean;
  paymentConfigured?: boolean;
  withdrawConfigured?: boolean;
  referralCode?: string;
  referralCount?: number;
  referralEarnings?: number;
  placedBets: PlacedBet[];
  transactions: WalletTransaction[];
  uploadedMedia?: UploadedMediaRecord[];
  avatarUuid?: string | null;
  uploadsLoading?: boolean;
  onSaveUploads?: (entries: UploadcareDraftEntry[]) => Promise<{ ok: boolean; error?: string }>;
  onSetAvatar?: (uuid: string | null) => Promise<{ ok: boolean; error?: string }>;
  onDeleteUpload?: (uuid: string) => Promise<{ ok: boolean; error?: string }>;
  onToggleTheme: () => void;
  onOpenWallet: (initialTab?: 'deposit' | 'withdraw') => void;
  onDeposit?: (
    amount: number,
    phone: string,
    provider?: undefined,
    opts?: { countryCode?: string; currency?: string }
  ) => Promise<WalletActionResult>;
  onWithdraw?: (
    amount: number,
    phone: string,
    provider?: undefined,
    opts?: { countryCode?: string; currency?: string }
  ) => Promise<WalletActionResult>;
  onUpdateProfile: (
    phone: string,
    dailyLimit: number,
    countryCode?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onChangePassword?: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onRefreshWallet?: () => Promise<void>;
  onLogin: () => void;
  onLogout: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  siteName = 'SwariBet',
  logoUrl = '',
  appLogoUrl = '',
  brandVersion = '',
  balance,
  phoneNumber,
  countryCode = 'KE',
  userEmail,
  displayName,
  dailyLimit: initialLimit,
  isLoggedIn,
  hasPasswordProvider = false,
  darkMode,
  paymentConfigured = false,
  withdrawConfigured = false,
  referralCode,
  referralCount = 0,
  referralEarnings = 0,
  placedBets,
  transactions,
  uploadedMedia = [],
  avatarUuid = null,
  uploadsLoading = false,
  onSaveUploads,
  onSetAvatar,
  onDeleteUpload,
  onToggleTheme,
  onOpenWallet,
  onDeposit,
  onWithdraw,
  onUpdateProfile,
  onChangePassword,
  onRefreshWallet,
  onLogin,
  onLogout,
}) => {
  const [phoneDraft, setPhoneDraft] = useState(phoneNumber);
  const [countryDraft, setCountryDraft] = useState(countryCode || 'KE');
  const [savedMsg, setSavedMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [brandLogoFailed, setBrandLogoFailed] = useState(false);
  const rawBrandLogo = (logoUrl || appLogoUrl || '').trim();
  const brandLogoUrl = withAssetVersion(rawBrandLogo, brandVersion);

  useEffect(() => {
    setBrandLogoFailed(false);
  }, [brandLogoUrl]);
  const [quickDepositAmt, setQuickDepositAmt] = useState<number>(50);
  const [quickWithdrawAmt, setQuickWithdrawAmt] = useState<number>(150);
  const [depositNotice, setDepositNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [withdrawNotice, setWithdrawNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [depositing, setDepositing] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [refreshingWallet, setRefreshingWallet] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwdMsg, setPwdMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [updatingPwd, setUpdatingPwd] = useState(false);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const selectedCountry = getCountryOption(countryDraft);

  useEffect(() => {
    if (!copiedType) return;
    const t = window.setTimeout(() => setCopiedType(null), 2400);
    return () => window.clearTimeout(t);
  }, [copiedType]);

  const handleCopyReferral = async (kind: 'code' | 'link') => {
    if (!referralCode) return;
    const text =
      kind === 'code' ? referralCode : `${window.location.origin}/?ref=${referralCode}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedType(kind);
  };

  useEffect(() => {
    if (phoneNumber) {
      setPhoneDraft(phoneNumber);
    }
  }, [phoneNumber]);

  useEffect(() => {
    if (countryCode) {
      setCountryDraft(countryCode);
    } else if (phoneNumber) {
      setCountryDraft(inferCountryFromPhone(phoneNumber).code);
    }
  }, [countryCode, phoneNumber]);

  // Auto-save valid international or local phone numbers so Casino & Wallet detect them automatically
  useEffect(() => {
    if (!isLoggedIn) return;
    const normalized = normalizePhoneForStorage(phoneDraft, countryDraft);
    const currentNormalized = normalizePhoneForStorage(phoneNumber, countryDraft);
    if (!normalized || !isValidPhoneNumber(normalized, countryDraft) || normalized === currentNormalized) {
      return;
    }
    saveLocalPhone(auth.currentUser?.uid, normalized, countryDraft);
    saveLocalCountry(auth.currentUser?.uid, countryDraft);
    const timer = window.setTimeout(() => {
      void onUpdateProfile(normalized, initialLimit, countryDraft).then((res) => {
        if (res.ok) {
          setSavedMsg({ type: 'ok', text: `Payout number ${normalized} auto-saved for Casino & wallet.` });
        }
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [phoneDraft, phoneNumber, countryDraft, initialLimit, isLoggedIn, onUpdateProfile]);

  const totalStaked = placedBets.reduce((acc, b) => acc + b.stake, 0);
  const wonCount = placedBets.filter((b) => b.status === 'won').length;
  const openCount = placedBets.filter((b) => b.status === 'open').length;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    if (!isLoggedIn) {
      onLogin();
      return;
    }
    const cleanPhone = normalizePhoneForStorage(phoneDraft, countryDraft);
    if (cleanPhone && !isValidPhoneNumber(cleanPhone, countryDraft)) {
      setSavedMsg({
        type: 'err',
        text: `Enter a valid phone number (${selectedCountry.phonePlaceholder}).`,
      });
      return;
    }
    setSaving(true);
    try {
      const res = await onUpdateProfile(cleanPhone, initialLimit, countryDraft);
      if (res.ok) {
        setSavedMsg({ type: 'ok', text: `Country (${selectedCountry.name}) & wallet preferences saved.` });
      } else {
        setSavedMsg({ type: 'err', text: res.error || 'Could not update profile.' });
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (!isLoggedIn || !onChangePassword) {
      onLogin();
      return;
    }
    if (!currentPassword) {
      setPwdMsg({ type: 'err', text: 'Enter your current password.' });
      return;
    }
    if (newPassword.length < 6) {
      setPwdMsg({ type: 'err', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwdMsg({ type: 'err', text: 'New passwords do not match.' });
      return;
    }
    setUpdatingPwd(true);
    try {
      const res = await onChangePassword(currentPassword, newPassword);
      if (res.ok) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        setPwdMsg({ type: 'ok', text: 'Password updated successfully.' });
      } else {
        setPwdMsg({ type: 'err', text: res.error || 'Could not update password.' });
      }
    } finally {
      setUpdatingPwd(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Profile Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {avatarUuid ? (
            <img
              src={`${UPLOADCARE_CDN_BASE}/${avatarUuid}/-/preview/1000x1000/`}
              alt={displayName || 'Player avatar'}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover border border-emerald-500/40 shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-6 h-6" />
            </div>
          )}
          <div>
            {brandLogoUrl && (
              <div className="mb-1 flex items-center gap-2">
                {!brandLogoFailed ? (
                  <img
                    key={brandLogoUrl}
                    src={brandLogoUrl}
                    alt={siteName}
                    onError={() => setBrandLogoFailed(true)}
                    className="h-5 w-auto max-w-[110px] object-contain"
                  />
                ) : (
                  <span className="text-[10px] font-medium text-rose-500">
                    Active logo failed to load
                  </span>
                )}
              </div>
            )}
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isLoggedIn
                ? `${displayName || 'Verified Account'}${userEmail ? ` · ${userEmail}` : ''}`
                : 'Guest Session — Sign in to save wallet & tickets'}
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white font-mono">
              {phoneNumber || 'No M-Pesa number linked'}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => (isLoggedIn ? onOpenWallet('deposit') : onLogin())}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
          >
            {isLoggedIn ? 'Deposit / Withdraw' : 'Sign in to Deposit'}
          </button>
          {isLoggedIn && (
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
            >
              Sign Out
            </button>
          )}
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Available Balance</div>
          <div className="font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            {isLoggedIn
              ? `KSh ${balance.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`
              : 'Sign in'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Open Tickets</div>
          <div className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
            {openCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Won Tickets</div>
          <div className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
            {wonCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Staked</div>
          <div className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
            KSh {totalStaked.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Quick M-Pesa Deposit & Withdraw Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Deposit Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-5 flex flex-col gap-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Deposit</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Send money into your SwariBet account
            </p>
          </div>

          {depositNotice && (
            <div
              className={`px-3 py-2 rounded-lg text-xs font-medium ${
                depositNotice.type === 'err'
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {depositNotice.text}
            </div>
          )}

          <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 min-h-[46px] px-2">
            <button
              type="button"
              aria-label="Decrease deposit amount"
              onClick={() => setQuickDepositAmt((v) => Math.max(50, v - 10))}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              type="number"
              min={50}
              max={250000}
              value={quickDepositAmt}
              onChange={(e) => setQuickDepositAmt(Math.max(0, Number(e.target.value) || 0))}
              placeholder="Enter amount to deposit"
              aria-label="Deposit amount"
              className="flex-1 min-w-0 bg-transparent text-center font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none"
            />
            <button
              type="button"
              aria-label="Increase deposit amount"
              onClick={() => setQuickDepositAmt((v) => Math.min(250000, v + 10))}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Minimum KES 50 · Instant M-Pesa STK prompt
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[50, 100, 200, 500].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setQuickDepositAmt(v)}
                className={`min-h-[40px] rounded-lg font-mono text-xs font-semibold tabular-nums cursor-pointer border transition-colors ${
                  quickDepositAmt === v
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                +{v}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={depositing}
            onClick={() => {
              setDepositNotice(null);
              if (!isLoggedIn) {
                onLogin();
                return;
              }
              if (!paymentConfigured || !onDeposit) {
                onOpenWallet('deposit');
                return;
              }
              const targetPhone = normalizePhoneForStorage(phoneDraft || phoneNumber, countryDraft);
              if (!isValidPhoneNumber(targetPhone, countryDraft)) {
                onOpenWallet('deposit');
                return;
              }
              if (quickDepositAmt < 50 || quickDepositAmt > 250000) {
                setDepositNotice({ type: 'err', text: `Minimum deposit is 50 ${selectedCountry.currency}.` });
                return;
              }
              setDepositing(true);
              void onDeposit(quickDepositAmt, targetPhone, undefined, {
                countryCode: countryDraft,
                currency: selectedCountry.currency,
              })
                .then((res) => {
                  if (res.ok) {
                    setDepositNotice({
                      type: 'ok',
                      text: res.message || `${quickDepositAmt.toLocaleString()} credited.`,
                    });
                  } else {
                    setDepositNotice({
                      type: 'err',
                      text: res.error || 'Could not complete deposit. Open Wallet for country deposit accounts.',
                    });
                  }
                })
                .finally(() => setDepositing(false));
            }}
            className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer flex items-center justify-center gap-2"
          >
            {depositing && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {depositing
                ? 'Sending Payment Prompt...'
                : paymentConfigured
                ? `Quick Deposit ${selectedCountry.currency} ${quickDepositAmt.toLocaleString()}`
                : 'Open Country Deposit Accounts & Gateways'}
            </span>
          </button>
        </div>

        {/* Withdrawals Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-5 flex flex-col gap-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Withdrawals</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Withdraw money from your SwariBet wallet
            </p>
          </div>

          {withdrawNotice && (
            <div
              className={`px-3 py-2 rounded-lg text-xs font-medium ${
                withdrawNotice.type === 'err'
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {withdrawNotice.text}
            </div>
          )}

          <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 min-h-[46px] px-2">
            <button
              type="button"
              aria-label="Decrease withdraw amount"
              onClick={() => setQuickWithdrawAmt((v) => Math.max(150, v - 50))}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              type="number"
              min={150}
              max={250000}
              value={quickWithdrawAmt}
              onChange={(e) => setQuickWithdrawAmt(Math.max(0, Number(e.target.value) || 0))}
              placeholder="Enter amount to withdraw"
              aria-label="Withdraw amount"
              className="flex-1 min-w-0 bg-transparent text-center font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none"
            />
            <button
              type="button"
              aria-label="Increase withdraw amount"
              onClick={() => setQuickWithdrawAmt((v) => Math.min(250000, v + 50))}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Minimum KES 150 · Maximum KES 250,000
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[150, 500, 1000, 5000].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setQuickWithdrawAmt(v)}
                className={`min-h-[40px] rounded-lg font-mono text-xs font-semibold tabular-nums cursor-pointer border transition-colors ${
                  quickWithdrawAmt === v
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                +{v.toLocaleString()}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={withdrawing}
            onClick={() => {
              setWithdrawNotice(null);
              if (!isLoggedIn) {
                onLogin();
                return;
              }
              if (!withdrawConfigured) {
                setWithdrawNotice({
                  type: 'err',
                  text: 'Withdrawals are disabled because no Payment API is enabled yet.',
                });
                return;
              }
              if (!onWithdraw) {
                onOpenWallet('withdraw');
                return;
              }
              const targetPhone = normalizePhoneForStorage(phoneDraft || phoneNumber, countryDraft);
              if (!isValidPhoneNumber(targetPhone, countryDraft)) {
                onOpenWallet('withdraw');
                return;
              }
              if (quickWithdrawAmt < 150 || quickWithdrawAmt > 250000) {
                setWithdrawNotice({ type: 'err', text: `Minimum withdrawal is 150.` });
                return;
              }
              if (quickWithdrawAmt > balance) {
                setWithdrawNotice({ type: 'err', text: 'Withdrawal exceeds available balance.' });
                return;
              }
              setWithdrawing(true);
              void onWithdraw(quickWithdrawAmt, targetPhone, undefined, {
                countryCode: countryDraft,
                currency: selectedCountry.currency,
              })
                .then((res) => {
                  if (res.ok) {
                    setWithdrawNotice({
                      type: 'ok',
                      text:
                        res.message ||
                        `Sent ${selectedCountry.currency} ${quickWithdrawAmt.toLocaleString()} to ${targetPhone}.`,
                    });
                  } else {
                    setWithdrawNotice({
                      type: 'err',
                      text: res.error || 'Could not complete payout.',
                    });
                  }
                })
                .finally(() => setWithdrawing(false));
            }}
            className="w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 disabled:bg-slate-200 dark:disabled:bg-slate-800/70 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer flex items-center justify-center gap-2"
          >
            {withdrawing && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {withdrawing
                ? 'Processing Payout...'
                : `Withdraw ${selectedCountry.currency} ${quickWithdrawAmt.toLocaleString()}`}
            </span>
          </button>
        </div>
      </div>

      {/* Refer & Earn Card */}
      {isLoggedIn && (
        <div className="rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-white to-white dark:from-emerald-950/35 dark:via-[#121A27] dark:to-[#121A27] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Refer Friends &amp; Earn Instant Cash
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed max-w-xl">
                Invite friends with your code or link. You and your friend each receive{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">KSh 10</strong> immediately on signup!
              </p>
              <div className="flex items-center gap-4 mt-2.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Invited:{' '}
                  <strong className="font-mono text-slate-900 dark:text-white tabular-nums">
                    {referralCount}
                  </strong>
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Earned:{' '}
                  <strong className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                    KSh {referralEarnings.toLocaleString()}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-bold text-slate-900 dark:text-white tracking-wider">
              {referralCode || 'Generating...'}
            </div>
            <button
              type="button"
              disabled={!referralCode}
              onClick={() => void handleCopyReferral('code')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer disabled:opacity-50"
            >
              {copiedType === 'code' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedType === 'code' ? 'Code Copied' : 'Copy Code'}</span>
            </button>
            <button
              type="button"
              disabled={!referralCode}
              onClick={() => void handleCopyReferral('link')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {copiedType === 'link' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedType === 'link' ? 'Link Copied' : 'Copy Invite Link'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Profile Photo & Media Uploads (Uploadcare) */}
      <MediaUploaderCard
        isLoggedIn={isLoggedIn}
        darkMode={darkMode}
        files={uploadedMedia}
        avatarUuid={avatarUuid}
        loading={uploadsLoading}
        onSaveUploads={
          onSaveUploads || (async () => ({ ok: false, error: 'Upload handler unavailable.' }))
        }
        onSetAvatar={
          onSetAvatar || (async () => ({ ok: false, error: 'Avatar handler unavailable.' }))
        }
        onDeleteUpload={
          onDeleteUpload || (async () => ({ ok: false, error: 'Delete handler unavailable.' }))
        }
        onLogin={onLogin}
      />

      {/* Account Settings & Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-5 flex flex-col gap-4"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Account &amp; Responsible Gaming</span>
          </div>

          {savedMsg && (
            <div
              className={`px-3 py-2 rounded-lg text-xs font-medium ${
                savedMsg.type === 'err'
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {savedMsg.text}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Country / Currency
            </label>
            <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
              <Globe className="w-4 h-4 text-emerald-500 mr-2 shrink-0" />
              <select
                value={countryDraft}
                onChange={(e) => setCountryDraft(e.target.value)}
                className="w-full bg-transparent text-xs font-medium text-slate-900 dark:text-white focus:outline-none cursor-pointer"
              >
                {COUNTRY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code} className="bg-white dark:bg-slate-900">
                    {c.flag} {c.name} ({c.dialCode}) · {c.currency}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Registered Mobile Money / Payout Phone
            </label>
            <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
              <Smartphone className="w-4 h-4 text-emerald-500 mr-2 shrink-0" />
              <input
                type="tel"
                value={phoneDraft}
                onChange={(e) => setPhoneDraft(e.target.value)}
                placeholder={selectedCountry.phonePlaceholder}
                className="w-full bg-transparent text-sm font-mono text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
            No stake limit active — place sports, jackpot, or casino bets at any stake amount.
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs text-slate-600 dark:text-slate-300">Appearance Mode</span>
            <button
              type="button"
              onClick={onToggleTheme}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              {darkMode ? 'Dark Mode' : 'Light Mode'}
            </button>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              M-Pesa &amp; Wallet Statement
            </h2>
            {isLoggedIn && onRefreshWallet && (
              <button
                type="button"
                disabled={refreshingWallet}
                onClick={async () => {
                  setRefreshingWallet(true);
                  try {
                    await onRefreshWallet();
                  } finally {
                    setRefreshingWallet(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${refreshingWallet ? 'animate-spin' : ''}`} />
                <span>{refreshingWallet ? 'Checking...' : 'Check Status'}</span>
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
            {transactions.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No wallet transactions yet. Make an M-Pesa deposit to get started.
              </div>
            ) : (
              transactions.map((tx) => {
                const status = String(tx.status || 'completed').toLowerCase();
                const isCredit = tx.type === 'deposit' || tx.type === 'win';
                const isPending = status === 'pending';
                const isFailed = status === 'failed' || status === 'cancelled' || status === 'rejected';
                const methodLabel =
                  tx.providerMode && tx.providerMode !== 'wallet'
                    ? tx.providerMode.replace(/-live|-sandbox/gi, '').toUpperCase()
                    : tx.type === 'deposit'
                    ? 'M-PESA'
                    : 'Wallet';
                return (
                  <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isCredit ? (
                        <ArrowDownLeft
                          className={`w-4 h-4 shrink-0 ${
                            isFailed
                              ? 'text-rose-500'
                              : isPending
                              ? 'text-amber-500'
                              : 'text-emerald-500'
                          }`}
                        />
                      ) : (
                        <ArrowUpRight className="w-4 h-4 text-rose-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {tx.reference}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                              isFailed
                                ? 'bg-rose-500/15 text-rose-500'
                                : isPending
                                ? 'bg-amber-500/15 text-amber-500'
                                : 'bg-emerald-500/15 text-emerald-500'
                            }`}
                          >
                            {status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {methodLabel} · {tx.timestamp}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        isFailed
                          ? 'text-rose-500 line-through'
                          : isPending
                          ? 'text-amber-500'
                          : isCredit
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {isFailed || isPending ? '' : isCredit ? '+' : '-'}KSh{' '}
                      {tx.amount.toLocaleString()}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Push Notifications (Firebase Cloud Messaging) */}
      <PushNotificationCard isLoggedIn={isLoggedIn} onRequireLogin={onLogin} />

      {/* Password & Security */}
      {isLoggedIn && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white mb-3">
            <KeyRound className="w-4 h-4 text-emerald-500" />
            <span>Password &amp; Security</span>
          </div>

          {hasPasswordProvider && onChangePassword ? (
            <form onSubmit={handlePasswordSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              {pwdMsg && (
                <div
                  className={`md:col-span-3 px-3 py-2 rounded-lg text-xs font-medium ${
                    pwdMsg.type === 'err'
                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {pwdMsg.text}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Current Password
                </label>
                <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                  <Lock className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="w-full bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  New Password
                </label>
                <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                  <Lock className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="password"
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Confirm New Password
                  </label>
                  <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                    <Lock className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                    <input
                      type="password"
                      minLength={6}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Confirm password"
                      className="w-full bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={updatingPwd}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap self-end"
                >
                  {updatingPwd ? 'Updating...' : 'Reset Password'}
                </button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your account is secured via Google Sign-In. Manage your password in your Google Account settings.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
