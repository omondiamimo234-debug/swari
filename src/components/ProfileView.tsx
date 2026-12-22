import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Camera,
  Check,
  Copy,
  Download,
  Gamepad2,
  Gift,
  Globe,
  KeyRound,
  ListChecks,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Minus,
  Moon,
  Plus,
  Receipt,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Trophy,
  Upload,
  User as UserIcon,
  UserCheck,
  Wallet,
  Zap,
} from 'lucide-react';
import stadiumBannerImg from '../assets/images/stadium_banner_turf_1797940759122.jpg';
import { auth } from '../firebase';
import {
  PlacedBet,
  UploadedMediaRecord,
  WalletTransaction,
  WelcomeBonusStatus,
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
  welcomeBonusAvailable?: boolean;
  welcomeBonusStatus?: WelcomeBonusStatus;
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
  onOpenCasino?: () => void;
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

type ProfileSubTab = 'personal' | 'security' | 'wallet' | 'preferences';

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
  welcomeBonusAvailable = false,
  welcomeBonusStatus,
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
  onOpenCasino,
  onDeposit,
  onWithdraw,
  onUpdateProfile,
  onChangePassword,
  onRefreshWallet,
  onLogin,
  onLogout,
}) => {
  const [subTab, setSubTab] = useState<ProfileSubTab>('personal');
  const [editingPersonal, setEditingPersonal] = useState(false);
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
  const [depositNotice, setDepositNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [withdrawNotice, setWithdrawNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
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

  // Auto-save valid phone updates
  useEffect(() => {
    if (!isLoggedIn) return;
    const normalized = normalizePhoneForStorage(phoneDraft, countryDraft);
    const currentNormalized = normalizePhoneForStorage(phoneNumber, countryDraft);
    if (
      !normalized ||
      !isValidPhoneNumber(normalized, countryDraft) ||
      normalized === currentNormalized
    ) {
      return;
    }
    saveLocalPhone(auth.currentUser?.uid, normalized, countryDraft);
    saveLocalCountry(auth.currentUser?.uid, countryDraft);
    const timer = window.setTimeout(() => {
      void onUpdateProfile(normalized, initialLimit, countryDraft).then((res) => {
        if (res.ok) {
          setSavedMsg({
            type: 'ok',
            text: `Payout number ${normalized} auto-saved for Casino & wallet.`,
          });
        }
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [phoneDraft, phoneNumber, countryDraft, initialLimit, isLoggedIn, onUpdateProfile]);

  const totalStaked = placedBets.reduce((acc, b) => acc + b.stake, 0);
  const wonCount = placedBets.filter((b) => b.status === 'won').length;
  const openCount = placedBets.filter((b) => b.status === 'open').length;
  const totalWonReturns = placedBets
    .filter((b) => b.status === 'won')
    .reduce((acc, b) => acc + (Number(b.potentialWin) || 0), 0);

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
        setSavedMsg({
          type: 'ok',
          text: `Country (${selectedCountry.name}) & wallet preferences saved.`,
        });
        setEditingPersonal(false);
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

  const playerTitle = isLoggedIn
    ? displayName || phoneNumber || userEmail || 'Verified Player'
    : 'Guest Session';

  return (
    <div className="flex flex-col gap-5">
      {/* Stadium Hero Account Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-[#30445F] bg-[#071426] text-white shadow-lg">
        <img
          src={stadiumBannerImg}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35 select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#071426] via-[#071426]/90 to-[#14243A]/65"
        />

        <div className="relative p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
            {/* Circular Avatar + Camera Quick Jump */}
            <div className="relative shrink-0">
              {avatarUuid ? (
                <img
                  src={`${UPLOADCARE_CDN_BASE}/${avatarUuid}/-/preview/1000x1000/`}
                  alt={playerTitle}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border-2 border-[#A3F500] shadow-lg bg-[#101F33]"
                />
              ) : (
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[#101F33] border-2 border-[#A3F500]/80 text-[#A3F500] flex items-center justify-center shadow-lg">
                  <UserCheck className="w-9 h-9" />
                </div>
              )}
              <button
                type="button"
                onClick={() => setSubTab('preferences')}
                aria-label="Update profile photo"
                title="Update profile photo"
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#14243A] hover:bg-[#A3F500] hover:text-[#071426] border border-[#A3F500]/60 text-white flex items-center justify-center shadow transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="min-w-0 flex flex-col gap-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white truncate">
                  {playerTitle}
                </h1>
                {isLoggedIn && (
                  <ShieldCheck
                    aria-label="Verified account"
                    className="w-5 h-5 text-[#22C55E] shrink-0"
                  />
                )}
                {brandLogoUrl && !brandLogoFailed && (
                  <img
                    src={brandLogoUrl}
                    alt={siteName}
                    decoding="sync"
                    referrerPolicy="no-referrer"
                    onError={() => setBrandLogoFailed(true)}
                    className="h-5 w-auto max-w-[90px] object-contain opacity-90 ml-1"
                  />
                )}
              </div>

              {userEmail && (
                <div className="flex items-center gap-1.5 text-xs text-[#AAB6C8] truncate">
                  <Mail className="w-3.5 h-3.5 text-[#00B8FF] shrink-0" />
                  <span className="truncate">{userEmail}</span>
                </div>
              )}

              <div className="flex items-center gap-1.5 text-xs text-[#AAB6C8] font-mono">
                <Smartphone className="w-3.5 h-3.5 text-[#A3F500] shrink-0" />
                <span>{phoneNumber || 'No payout number linked'}</span>
              </div>

              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/40 text-[11px] font-bold text-[#22C55E]">
                  <Check className="w-3 h-3" />
                  {isLoggedIn ? 'Active Account' : 'Guest Session'}
                </span>
                <span className="text-[11px] font-mono font-bold text-[#FFB020]">
                  Balance:{' '}
                  {isLoggedIn
                    ? `KSh ${balance.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`
                    : 'Sign in'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => (isLoggedIn ? onOpenWallet('deposit') : onLogin())}
              className="min-h-[40px] px-4 rounded-xl sb-btn-lime text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isLoggedIn ? 'Deposit' : 'Sign In'}</span>
            </button>
            {isLoggedIn && (
              <button
                type="button"
                onClick={() => onOpenWallet('withdraw')}
                className="min-h-[40px] px-4 rounded-xl sb-btn-blue text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Withdraw</span>
              </button>
            )}
            {isLoggedIn && (
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-xs font-bold text-[#EF4444] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Sub-Navigation Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-1.5">
        {(
          [
            { id: 'personal', label: 'Personal Info', icon: UserIcon },
            { id: 'security', label: 'Security', icon: ShieldCheck },
            { id: 'wallet', label: 'Wallet & Limits', icon: Wallet },
            { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`min-h-[42px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#A3F500] text-[#071426] shadow-sm'
                  : 'text-slate-600 dark:text-[#AAB6C8] hover:bg-slate-100 dark:hover:bg-[#172A42] dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PERSONAL INFO & SUMMARY */}
      {subTab === 'personal' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Personal Information Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-[#30445F]">
                <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                  <UserCheck className="w-4 h-4 text-[#A3F500]" />
                  <span>Personal Information</span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingPersonal((v) => !v)}
                  className="px-3 py-1 rounded-lg border border-[#A3F500]/40 bg-[#A3F500]/10 hover:bg-[#A3F500]/20 text-[11px] font-bold text-emerald-700 dark:text-[#A3F500] cursor-pointer"
                >
                  {editingPersonal ? 'Done' : 'Edit'}
                </button>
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

              {editingPersonal ? (
                <form onSubmit={handleSaveProfile} className="flex flex-col gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                      Country / Currency
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] px-3 min-h-[42px]">
                      <Globe className="w-4 h-4 text-[#A3F500] mr-2 shrink-0" />
                      <select
                        value={countryDraft}
                        onChange={(e) => setCountryDraft(e.target.value)}
                        className="w-full bg-transparent text-xs font-medium text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                      >
                        {COUNTRY_OPTIONS.map((c) => (
                          <option key={c.code} value={c.code} className="bg-white dark:bg-[#071426]">
                            {c.flag} {c.name} ({c.dialCode}) · {c.currency}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                      Registered Mobile Money / Payout Phone
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] px-3 min-h-[42px]">
                      <Smartphone className="w-4 h-4 text-[#A3F500] mr-2 shrink-0" />
                      <input
                        type="tel"
                        value={phoneDraft}
                        onChange={(e) => setPhoneDraft(e.target.value)}
                        placeholder={selectedCountry.phonePlaceholder}
                        className="w-full bg-transparent text-sm font-mono text-slate-900 dark:text-white focus:outline-none"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full min-h-[42px] rounded-xl sb-btn-lime disabled:opacity-60 text-xs cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save Preferences'}
                  </button>
                </form>
              ) : (
                <div className="flex flex-col divide-y divide-slate-100 dark:divide-[#30445F]/70 text-xs">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-500 dark:text-[#AAB6C8]">Full Name</span>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {displayName || 'Not set'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSubTab('preferences')}
                        className="px-2 py-0.5 rounded border border-slate-200 dark:border-[#30445F] text-[10px] font-semibold text-slate-600 dark:text-[#AAB6C8] hover:border-[#A3F500] cursor-pointer shrink-0"
                      >
                        Photo
                      </button>
                    </div>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-500 dark:text-[#AAB6C8]">Phone Number</span>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white truncate">
                        {phoneNumber || 'Not linked'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingPersonal(true)}
                        className="px-2 py-0.5 rounded border border-slate-200 dark:border-[#30445F] text-[10px] font-semibold text-emerald-700 dark:text-[#A3F500] hover:border-[#A3F500] cursor-pointer shrink-0"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-500 dark:text-[#AAB6C8]">Email Address</span>
                    <span className="font-medium text-slate-900 dark:text-white truncate">
                      {userEmail || 'Phone login'}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-500 dark:text-[#AAB6C8]">Country</span>
                    <button
                      type="button"
                      onClick={() => setEditingPersonal(true)}
                      className="font-semibold text-slate-900 dark:text-white hover:text-[#A3F500] cursor-pointer"
                    >
                      {selectedCountry.flag} {selectedCountry.name} ({selectedCountry.currency})
                    </button>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-500 dark:text-[#AAB6C8]">Account Type</span>
                    <span className="font-bold text-emerald-700 dark:text-[#22C55E]">
                      {isLoggedIn ? 'Verified User' : 'Guest'}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-500 dark:text-[#AAB6C8]">Referral Code</span>
                    <span className="font-mono font-bold text-amber-600 dark:text-[#FFB020]">
                      {referralCode || '—'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Account Security Summary Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-[#30445F]">
                <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                  <ShieldCheck className="w-4 h-4 text-[#00B8FF]" />
                  <span>Account Security</span>
                </div>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-[#22C55E]">
                  Protected
                </span>
              </div>

              <div className="flex flex-col divide-y divide-slate-100 dark:divide-[#30445F]/70 text-xs">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-[#AAB6C8]">Password</span>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-slate-700 dark:text-[#AAB6C8]">
                      {hasPasswordProvider ? '••••••••' : 'Google Managed'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSubTab('security')}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#30445F] text-[11px] font-semibold text-emerald-700 dark:text-[#00B8FF] hover:border-[#00B8FF] cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-[#AAB6C8]">Push Alerts</span>
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-emerald-700 dark:text-[#22C55E] inline-flex items-center gap-1">
                      <Bell className="w-3.5 h-3.5" />
                      FCM Ready
                    </span>
                    <button
                      type="button"
                      onClick={() => setSubTab('security')}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#30445F] text-[11px] font-semibold text-slate-700 dark:text-white hover:border-[#00B8FF] cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-[#AAB6C8]">Google Sign-In</span>
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-slate-800 dark:text-white">
                      {!hasPasswordProvider && isLoggedIn ? 'Connected' : isLoggedIn ? 'Linked' : 'Off'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSubTab('security')}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#30445F] text-[11px] font-semibold text-slate-700 dark:text-white hover:border-[#00B8FF] cursor-pointer"
                    >
                      View
                    </button>
                  </div>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-[#AAB6C8]">Payout Verification</span>
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`font-semibold ${
                        phoneNumber ? 'text-emerald-700 dark:text-[#22C55E]' : 'text-[#FFB020]'
                      }`}
                    >
                      {phoneNumber ? 'Verified' : 'Add Phone'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingPersonal(true)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#30445F] text-[11px] font-semibold text-slate-700 dark:text-white hover:border-[#A3F500] cursor-pointer"
                    >
                      View
                    </button>
                  </div>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-[#AAB6C8]">Appearance Mode</span>
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#30445F] text-[11px] font-semibold text-slate-800 dark:text-white hover:border-[#A3F500] cursor-pointer"
                  >
                    {darkMode ? (
                      <Sun className="w-3.5 h-3.5 text-[#FFB020]" />
                    ) : (
                      <Moon className="w-3.5 h-3.5" />
                    )}
                    <span>{darkMode ? 'Dark' : 'Light'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom 2-Column Grid: Betting & Wallet Summary + Quick Actions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Betting & Wallet Summary */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                  <Wallet className="w-4 h-4 text-[#A3F500]" />
                  <span>Betting &amp; Wallet Summary</span>
                </div>
                <span className="text-[11px] font-mono text-[#AAB6C8]">
                  Open: {openCount} · Won: {wonCount}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center py-2">
                <div className="rounded-xl bg-slate-50 dark:bg-[#071426] border border-slate-200/70 dark:border-[#30445F] p-3">
                  <Wallet className="w-4 h-4 text-[#A3F500] mx-auto mb-1" />
                  <div className="font-mono text-sm sm:text-base font-black text-slate-900 dark:text-white tabular-nums truncate">
                    {isLoggedIn
                      ? `KSh ${balance.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`
                      : 'Sign in'}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-[#AAB6C8] mt-0.5">
                    Wallet Balance
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-[#071426] border border-slate-200/70 dark:border-[#30445F] p-3">
                  <Trophy className="w-4 h-4 text-[#FFB020] mx-auto mb-1" />
                  <div className="font-mono text-sm sm:text-base font-black text-slate-900 dark:text-white tabular-nums">
                    {placedBets.length}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-[#AAB6C8] mt-0.5">
                    Total Bets
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-[#071426] border border-slate-200/70 dark:border-[#30445F] p-3">
                  <Zap className="w-4 h-4 text-[#22C55E] mx-auto mb-1" />
                  <div className="font-mono text-sm sm:text-base font-black text-emerald-700 dark:text-[#22C55E] tabular-nums truncate">
                    KSh {(totalWonReturns > 0 ? totalWonReturns : totalStaked).toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-[#AAB6C8] mt-0.5">
                    {totalWonReturns > 0 ? 'Won Returns' : 'Total Staked'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => (isLoggedIn ? onOpenWallet('deposit') : onLogin())}
                className="w-full min-h-[44px] rounded-xl sb-btn-lime text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Wallet className="w-4 h-4" />
                <span>Manage Wallet</span>
              </button>
            </div>

            {/* Quick Actions */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                <Zap className="w-4 h-4 text-[#FFB020]" />
                <span>Quick Actions</span>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => (isLoggedIn ? onOpenWallet('deposit') : onLogin())}
                  className="w-full min-h-[44px] px-4 rounded-xl sb-btn-lime text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Make a Deposit</span>
                </button>
                <button
                  type="button"
                  onClick={() => (isLoggedIn ? onOpenWallet('withdraw') : onLogin())}
                  className="w-full min-h-[44px] px-4 rounded-xl sb-btn-blue text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Request a Withdrawal</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('wallet')}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-[#14243A] hover:bg-slate-200 dark:hover:bg-[#172A42] border border-slate-200 dark:border-[#30445F] text-slate-900 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Receipt className="w-4 h-4 text-[#A3F500]" />
                  <span>View Transactions &amp; Quick Cash</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SECURITY */}
      {subTab === 'security' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Password & Security */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5">
              <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white mb-3">
                <KeyRound className="w-4 h-4 text-[#00B8FF]" />
                <span>Password &amp; Security</span>
              </div>

              {isLoggedIn ? (
                hasPasswordProvider && onChangePassword ? (
                  <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-3.5">
                    {pwdMsg && (
                      <div
                        className={`px-3 py-2 rounded-lg text-xs font-medium ${
                          pwdMsg.type === 'err'
                            ? 'bg-[#EF4444]/10 text-[#EF4444]'
                            : 'bg-[#22C55E]/10 text-[#22C55E]'
                        }`}
                      >
                        {pwdMsg.text}
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1.5">
                        Current Password
                      </label>
                      <div className="flex items-center rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] px-3 min-h-[44px]">
                        <Lock className="w-4 h-4 text-[#AAB6C8] mr-2 shrink-0" />
                        <input
                          type="password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="Current password"
                          className="w-full bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1.5">
                          New Password
                        </label>
                        <div className="flex items-center rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] px-3 min-h-[44px]">
                          <Lock className="w-4 h-4 text-[#AAB6C8] mr-2 shrink-0" />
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
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1.5">
                          Confirm New Password
                        </label>
                        <div className="flex items-center rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] px-3 min-h-[44px]">
                          <Lock className="w-4 h-4 text-[#AAB6C8] mr-2 shrink-0" />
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
                    </div>
                    <button
                      type="submit"
                      disabled={updatingPwd}
                      className="min-h-[44px] px-5 rounded-xl sb-btn-blue disabled:opacity-60 text-xs cursor-pointer self-start"
                    >
                      {updatingPwd ? 'Updating...' : 'Update Password'}
                    </button>
                  </form>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-[#AAB6C8] leading-relaxed">
                    Your account is secured via Google Sign-In. Manage your password directly in
                    your Google Account settings.
                  </p>
                )
              ) : (
                <button
                  type="button"
                  onClick={onLogin}
                  className="px-4 py-2.5 rounded-xl sb-btn-lime text-xs cursor-pointer"
                >
                  Sign In to Manage Security
                </button>
              )}
            </div>

            {/* Payout Phone & Region Form */}
            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3.5"
            >
              <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                <Smartphone className="w-4 h-4 text-[#A3F500]" />
                <span>Payout Number &amp; Country</span>
              </div>

              {savedMsg && (
                <div
                  className={`px-3 py-2 rounded-lg text-xs font-medium ${
                    savedMsg.type === 'err'
                      ? 'bg-[#EF4444]/10 text-[#EF4444]'
                      : 'bg-[#22C55E]/10 text-[#22C55E]'
                  }`}
                >
                  {savedMsg.text}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Country / Currency
                </label>
                <div className="flex items-center rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] px-3 min-h-[42px]">
                  <Globe className="w-4 h-4 text-[#A3F500] mr-2 shrink-0" />
                  <select
                    value={countryDraft}
                    onChange={(e) => setCountryDraft(e.target.value)}
                    className="w-full bg-transparent text-xs font-medium text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code} className="bg-white dark:bg-[#071426]">
                        {c.flag} {c.name} ({c.dialCode}) · {c.currency}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Registered Mobile Money / Payout Phone
                </label>
                <div className="flex items-center rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] px-3 min-h-[42px]">
                  <Smartphone className="w-4 h-4 text-[#A3F500] mr-2 shrink-0" />
                  <input
                    type="tel"
                    value={phoneDraft}
                    onChange={(e) => setPhoneDraft(e.target.value)}
                    placeholder={selectedCountry.phonePlaceholder}
                    className="w-full bg-transparent text-sm font-mono text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[42px] rounded-xl sb-btn-lime disabled:opacity-60 text-xs cursor-pointer mt-auto"
              >
                {saving ? 'Saving...' : 'Save Verification Number'}
              </button>
            </form>
          </div>

          <PushNotificationCard isLoggedIn={isLoggedIn} onRequireLogin={onLogin} />
        </div>
      )}

      {/* TAB 3: WALLET, QUICK CASH & STATEMENT */}
      {subTab === 'wallet' && (
        <div className="flex flex-col gap-4">
          <div className="rounded-xl bg-white dark:bg-[#101F33] border border-slate-200 dark:border-[#30445F] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-[#AAB6C8]">
              <ListChecks className="w-4 h-4 text-[#A3F500] shrink-0" />
              <span>
                No stake limit active — place sports, jackpot, or casino bets at any stake amount.
              </span>
            </div>
            <button
              type="button"
              onClick={() => (isLoggedIn ? onOpenWallet('deposit') : onLogin())}
              className="font-bold text-emerald-700 dark:text-[#A3F500] hover:underline cursor-pointer"
            >
              Open Full Cashier Modal →
            </button>
          </div>

          {/* Quick Deposit & Quick Withdraw Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Quick Deposit Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3.5">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Quick Deposit
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#AAB6C8]">
                  Instant prompt into your {siteName} account
                </p>
              </div>

              {welcomeBonusAvailable && (
                <div className="px-3 py-2 rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/35 text-[11px] text-[#22C55E] font-medium">
                  <strong>100% Real 1st-Time Bonus</strong> up to KES 10,000 on your first deposit (wager KES 10,000 in Casino games to withdraw).
                </div>
              )}

              {depositNotice && (
                <div
                  className={`px-3 py-2 rounded-lg text-xs font-medium ${
                    depositNotice.type === 'err'
                      ? 'bg-[#EF4444]/10 text-[#EF4444]'
                      : 'bg-[#22C55E]/10 text-[#22C55E]'
                  }`}
                >
                  {depositNotice.text}
                </div>
              )}

              <div className="flex items-center rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] min-h-[46px] px-2">
                <button
                  type="button"
                  aria-label="Decrease deposit amount"
                  onClick={() => setQuickDepositAmt((v) => Math.max(50, v - 10))}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#AAB6C8] dark:hover:text-white cursor-pointer"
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
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#AAB6C8] dark:hover:text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {[50, 100, 200, 500].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setQuickDepositAmt(v)}
                    className={`min-h-[40px] rounded-xl font-mono text-xs font-extrabold tabular-nums cursor-pointer border transition-colors ${
                      quickDepositAmt === v
                        ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                        : 'bg-slate-100 dark:bg-[#071426] border-slate-200 dark:border-[#30445F] text-slate-700 dark:text-[#AAB6C8]'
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
                  const targetPhone = normalizePhoneForStorage(
                    phoneDraft || phoneNumber,
                    countryDraft
                  );
                  if (!isValidPhoneNumber(targetPhone, countryDraft)) {
                    onOpenWallet('deposit');
                    return;
                  }
                  if (quickDepositAmt < 50 || quickDepositAmt > 250000) {
                    setDepositNotice({
                      type: 'err',
                      text: `Minimum deposit is 50 ${selectedCountry.currency}.`,
                    });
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
                          text:
                            res.error ||
                            'Could not complete deposit. Open Wallet for country deposit accounts.',
                        });
                      }
                    })
                    .finally(() => setDepositing(false));
                }}
                className="w-full min-h-[44px] rounded-xl sb-btn-lime disabled:bg-slate-200 dark:disabled:bg-[#172A42] disabled:text-slate-400 dark:disabled:text-[#64748B] disabled:shadow-none disabled:cursor-not-allowed text-xs cursor-pointer flex items-center justify-center gap-2"
              >
                {depositing && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {depositing
                    ? 'Sending Payment Prompt...'
                    : paymentConfigured
                    ? `Quick Deposit ${selectedCountry.currency} ${quickDepositAmt.toLocaleString()}`
                    : 'Open Deposit Accounts & Gateways'}
                </span>
              </button>
            </div>

            {/* Quick Withdrawals Card */}
            {(() => {
              const casinoWagerLocked = Boolean(
                welcomeBonusStatus?.claimed && !welcomeBonusStatus.withdrawalUnlocked
              );
              const casinoWagerRequired = welcomeBonusStatus?.casinoWagerRequired || 10000;
              const casinoWagerProgress = Math.min(
                casinoWagerRequired,
                welcomeBonusStatus?.casinoWagerProgress || 0
              );
              const remainingCasinoWager = Math.max(
                0,
                welcomeBonusStatus?.remainingWager ?? casinoWagerRequired - casinoWagerProgress
              );
              const casinoWagerPct =
                casinoWagerRequired > 0
                  ? Math.min(100, Math.round((casinoWagerProgress / casinoWagerRequired) * 100))
                  : 100;

              return (
                <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3.5">
                  <div>
                    <h2 className="text-base font-black text-slate-900 dark:text-white">
                      Quick Withdrawals
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#AAB6C8]">
                      Withdraw money to your registered payout phone
                    </p>
                  </div>

                  {casinoWagerLocked && (
                    <div className="rounded-xl border border-[#FFB020]/45 bg-[#FFB020]/10 p-3 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-[#FFB020]">
                            Casino Wager Required (KES {casinoWagerRequired.toLocaleString()})
                          </div>
                          <p className="text-[11px] text-slate-700 dark:text-white/90 mt-0.5 leading-snug">
                            Play KES{' '}
                            <strong className="font-mono text-emerald-700 dark:text-[#A3F500]">
                              {remainingCasinoWager.toLocaleString()}
                            </strong>{' '}
                            more in Casino games to unlock withdrawals.
                          </p>
                        </div>
                        {onOpenCasino && (
                          <button
                            type="button"
                            onClick={onOpenCasino}
                            className="px-2.5 py-1.5 rounded-lg bg-[#A3F500] hover:bg-[#b5ff1f] text-[#071426] font-extrabold text-[11px] shrink-0 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Gamepad2 className="w-3.5 h-3.5" />
                            <span>Play Casino</span>
                          </button>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-[#AAB6C8]">
                        <span>
                          KES {casinoWagerProgress.toLocaleString()} / KES{' '}
                          {casinoWagerRequired.toLocaleString()}
                        </span>
                        <span className="text-[#FFB020] font-bold">{casinoWagerPct}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-[#071426] overflow-hidden border border-slate-300 dark:border-[#30445F]">
                        <div
                          className="h-full rounded-full bg-[#A3F500] transition-all duration-300"
                          style={{ width: `${casinoWagerPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {withdrawNotice && (
                    <div
                      className={`px-3 py-2 rounded-lg text-xs font-medium ${
                        withdrawNotice.type === 'err'
                          ? 'bg-[#EF4444]/10 text-[#EF4444]'
                          : 'bg-[#22C55E]/10 text-[#22C55E]'
                      }`}
                    >
                      {withdrawNotice.text}
                    </div>
                  )}

                  <div className="flex items-center rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] min-h-[46px] px-2">
                    <button
                      type="button"
                      aria-label="Decrease withdraw amount"
                      onClick={() => setQuickWithdrawAmt((v) => Math.max(150, v - 50))}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#AAB6C8] dark:hover:text-white cursor-pointer"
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
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#AAB6C8] dark:hover:text-white cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {[150, 500, 1000, 5000].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setQuickWithdrawAmt(v)}
                        className={`min-h-[40px] rounded-xl font-mono text-xs font-extrabold tabular-nums cursor-pointer border transition-colors ${
                          quickWithdrawAmt === v
                            ? 'bg-[#00B8FF] border-[#00B8FF] text-[#071426]'
                            : 'bg-slate-100 dark:bg-[#071426] border-slate-200 dark:border-[#30445F] text-slate-700 dark:text-[#AAB6C8]'
                        }`}
                      >
                        +{v.toLocaleString()}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={withdrawing || casinoWagerLocked}
                    onClick={() => {
                      setWithdrawNotice(null);
                      if (!isLoggedIn) {
                        onLogin();
                        return;
                      }
                      if (casinoWagerLocked) {
                        setWithdrawNotice({
                          type: 'err',
                          text: `Play KES ${remainingCasinoWager.toLocaleString()} more in Casino games to unlock withdrawals.`,
                        });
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
                      const targetPhone = normalizePhoneForStorage(
                        phoneDraft || phoneNumber,
                        countryDraft
                      );
                      if (!isValidPhoneNumber(targetPhone, countryDraft)) {
                        onOpenWallet('withdraw');
                        return;
                      }
                      if (quickWithdrawAmt < 150 || quickWithdrawAmt > 250000) {
                        setWithdrawNotice({ type: 'err', text: `Minimum withdrawal is 150.` });
                        return;
                      }
                      if (quickWithdrawAmt > balance) {
                        setWithdrawNotice({
                          type: 'err',
                          text: 'Withdrawal exceeds available balance.',
                        });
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
                    className="w-full min-h-[44px] rounded-xl sb-btn-blue disabled:bg-slate-200 dark:disabled:bg-[#172A42] disabled:text-slate-400 dark:disabled:text-[#64748B] disabled:shadow-none disabled:cursor-not-allowed text-xs cursor-pointer flex items-center justify-center gap-2"
                  >
                    {withdrawing && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {withdrawing
                        ? 'Processing Payout...'
                        : casinoWagerLocked
                        ? `Wager KES ${remainingCasinoWager.toLocaleString()} More in Casino`
                        : `Withdraw ${selectedCountry.currency} ${quickWithdrawAmt.toLocaleString()}`}
                    </span>
                  </button>
                </div>
              );
            })()}
          </div>

          {/* M-Pesa & Wallet Statement */}
          <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] hover:bg-slate-100 dark:hover:bg-[#172A42] text-[11px] font-semibold text-slate-700 dark:text-white cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3 h-3 ${refreshingWallet ? 'animate-spin' : ''}`} />
                  <span>{refreshingWallet ? 'Checking...' : 'Check Status'}</span>
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-100 dark:divide-[#30445F]/70 max-h-80 overflow-y-auto">
              {transactions.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                  No wallet transactions yet. Make an M-Pesa deposit to get started.
                </div>
              ) : (
                transactions.map((tx) => {
                  const status = String(tx.status || 'completed').toLowerCase();
                  const isCredit = tx.type === 'deposit' || tx.type === 'win';
                  const isPending = status === 'pending';
                  const isFailed =
                    status === 'failed' || status === 'cancelled' || status === 'rejected';
                  const methodLabel =
                    tx.providerMode && tx.providerMode !== 'wallet'
                      ? tx.providerMode.replace(/-live|-sandbox/gi, '').toUpperCase()
                      : tx.type === 'deposit'
                      ? 'M-PESA'
                      : 'Wallet';
                  return (
                    <div
                      key={tx.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isCredit ? (
                          <ArrowDownLeft
                            className={`w-4 h-4 shrink-0 ${
                              isFailed
                                ? 'text-[#EF4444]'
                                : isPending
                                ? 'text-[#FFB020]'
                                : 'text-[#22C55E]'
                            }`}
                          />
                        ) : (
                          <ArrowUpRight className="w-4 h-4 text-[#EF4444] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-slate-800 dark:text-white truncate">
                              {tx.reference}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                                isFailed
                                  ? 'sb-badge-error'
                                  : isPending
                                  ? 'sb-badge-pending'
                                  : 'sb-badge-success'
                              }`}
                            >
                              {status}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#AAB6C8]">
                            {methodLabel} · {tx.timestamp}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          isFailed
                            ? 'text-[#EF4444] line-through'
                            : isPending
                            ? 'text-[#FFB020]'
                            : isCredit
                            ? 'text-emerald-700 dark:text-[#22C55E]'
                            : 'text-slate-700 dark:text-[#AAB6C8]'
                        }`}
                      >
                        {isFailed || isPending ? '' : isCredit ? '+' : '-'}KSh{' '}
                        {(Number(tx.amount) || 0).toLocaleString()}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PREFERENCES, REFERRALS & PROFILE MEDIA */}
      {subTab === 'preferences' && (
        <div className="flex flex-col gap-4">
          {/* Refer & Earn Card */}
          {isLoggedIn && (
            <div className="rounded-2xl border border-[#A3F500]/30 bg-gradient-to-br from-[#A3F500]/10 via-white to-white dark:from-[#14243A] dark:via-[#101F33] dark:to-[#101F33] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#A3F500] text-[#071426] flex items-center justify-center shrink-0">
                  <Gift className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900 dark:text-white">
                    Refer Friends &amp; Earn Instant Cash
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-[#AAB6C8] mt-1 leading-relaxed max-w-xl">
                    Invite friends with your code or link. You and your friend each receive{' '}
                    <strong className="text-emerald-700 dark:text-[#A3F500]">KSh 10</strong>{' '}
                    immediately on signup!
                  </p>
                  <div className="flex items-center gap-4 mt-2.5 text-xs">
                    <span className="text-slate-500 dark:text-[#AAB6C8]">
                      Invited:{' '}
                      <strong className="font-mono text-slate-900 dark:text-white tabular-nums">
                        {referralCount}
                      </strong>
                    </span>
                    <span className="text-slate-500 dark:text-[#AAB6C8]">
                      Earned:{' '}
                      <strong className="font-mono text-emerald-700 dark:text-[#22C55E] tabular-nums">
                        KSh {referralEarnings.toLocaleString()}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-sm font-bold text-slate-900 dark:text-[#A3F500] tracking-wider">
                  {referralCode || 'Generating...'}
                </div>
                <button
                  type="button"
                  disabled={!referralCode}
                  onClick={() => void handleCopyReferral('code')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#14243A] hover:bg-slate-50 dark:hover:bg-[#172A42] text-xs font-semibold text-slate-800 dark:text-white cursor-pointer disabled:opacity-50"
                >
                  {copiedType === 'code' ? (
                    <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedType === 'code' ? 'Code Copied' : 'Copy Code'}</span>
                </button>
                <button
                  type="button"
                  disabled={!referralCode}
                  onClick={() => void handleCopyReferral('link')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg sb-btn-lime text-xs cursor-pointer disabled:opacity-50"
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

          {/* Theme Preference Bar */}
          <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-black text-slate-900 dark:text-white">
                Display Appearance
              </div>
              <div className="text-xs text-slate-500 dark:text-[#AAB6C8]">
                Switch between Midnight Lime dark theme or light daytime mode
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-bold text-slate-800 dark:text-white inline-flex items-center gap-2 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4 text-[#FFB020]" /> : <Moon className="w-4 h-4" />}
              <span>{darkMode ? 'Dark Mode' : 'Light Mode'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Bottom Promo Strip */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-[#30445F] bg-[#071426] text-white p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
        <img
          src={stadiumBannerImg}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-25 select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#071426]/95 via-[#071426]/85 to-[#14243A]/75"
        />
        <div className="relative flex items-center gap-3">
          <Trophy className="w-7 h-7 text-[#FFB020] shrink-0" />
          <div>
            <div className="text-sm sm:text-base font-black tracking-tight text-white">
              Play Smart. <span className="text-[#A3F500]">Win Big!</span>
            </div>
            <div className="text-xs text-[#AAB6C8]">
              With <strong>{siteName}</strong>, every game is a winning opportunity.
            </div>
          </div>
        </div>
        <div className="relative flex items-center gap-2">
          {brandLogoUrl && !brandLogoFailed && (
            <img
              src={brandLogoUrl}
              alt={siteName}
              decoding="sync"
              referrerPolicy="no-referrer"
              onError={() => setBrandLogoFailed(true)}
              className="h-6 w-auto max-w-[100px] object-contain"
            />
          )}
          <span className="font-display font-black text-sm text-[#A3F500] uppercase tracking-wider">
            Bet Smart, Win Big!
          </span>
        </div>
      </div>
    </div>
  );
};
