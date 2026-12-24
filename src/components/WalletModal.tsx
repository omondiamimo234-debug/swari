import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  CreditCard,
  Download,
  Gamepad2,
  Globe,
  Link2,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  Upload,
  Wallet,
  X,
  Zap,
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
import stadiumBannerImg from '../assets/images/stadium_banner_turf_1797940759122.jpg';
import { auth, db, isDegradableFirestoreError } from '../firebase';
import {
  AdminDepositAccount,
  ManualDepositRequest,
  PaymentProviderId,
  PublicGatewayOption,
  SasaPayChannelId,
  SasaPayPublicConfig,
  WalletTransaction,
  WelcomeBonusStatus,
} from '../types/sportsbook';
import {
  COUNTRY_OPTIONS,
  KenyanMobileNetwork,
  SASAPAY_NETWORK_CODES,
  getCountryOption,
  inferCountryFromPhone,
  isValidPhoneNumber,
  normalizePhoneForStorage,
  parseAndValidatePhone,
  saveLocalCountry,
  saveLocalPhone,
} from '../utils/phone';
import { safeParseJson } from '../utils/safeFetch';
import { withAssetVersion } from '../utils/assetVersion';

export interface WalletActionResult {
  ok: boolean;
  status?: 'pending' | 'pending_review' | 'completed';
  message?: string;
  error?: string;
  bonusAwarded?: number;
  authorizationUrl?: string;
}

interface WalletModalProps {
  isOpen: boolean;
  initialTab?: 'deposit' | 'withdraw' | 'history';
  onClose: () => void;
  siteName?: string;
  logoUrl?: string;
  appLogoUrl?: string;
  brandVersion?: string;
  balance: number;
  realBalance?: number;
  fakeBalance?: number;
  phoneNumber: string;
  countryCode?: string;
  userEmail?: string;
  isLoggedIn: boolean;
  welcomeBonusAvailable?: boolean;
  welcomeBonusStatus?: WelcomeBonusStatus;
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
      channel?: SasaPayChannelId;
      networkCode?: string;
      checkoutMode?: 'collection' | 'payment_link';
      signal?: AbortSignal;
    }
  ) => Promise<WalletActionResult>;
  onVerifyMpesaCode?: (
    code: string,
    amount?: number,
    phone?: string
  ) => Promise<WalletActionResult>;
  onWithdraw: (
    amount: number,
    phone: string,
    provider?: PaymentProviderId,
    opts?: {
      countryCode?: string;
      currency?: string;
      network?: string;
      channel?: SasaPayChannelId;
      networkCode?: string;
    }
  ) => Promise<WalletActionResult>;
  onChangeCountry?: (code: string) => void;
  onManualDepositSubmitted?: () => void;
  onOpenCasino?: () => void;
  onLogin: (phone: string) => void;
  onLogout: () => void;
  onOpenSupport?: () => void;
}

const MIN_DEPOSIT_KES = 50;
const MIN_WITHDRAW_KES = 150;
const QUICK_DEPOSIT_PRESETS = [100, 500, 1000, 2000, 5000];
const QUICK_WITHDRAW_PRESETS = [150, 500, 1000, 5000];

export const WalletModal: React.FC<WalletModalProps> = ({
  isOpen,
  initialTab = 'deposit',
  onClose,
  siteName = 'SwariBet',
  logoUrl = '',
  appLogoUrl = '',
  brandVersion = '',
  balance,
  realBalance: realBalanceProp,
  fakeBalance: fakeBalanceProp,
  phoneNumber,
  countryCode = 'KE',
  userEmail,
  isLoggedIn,
  welcomeBonusAvailable = false,
  welcomeBonusStatus,
  paymentConfigured = false,
  withdrawConfigured = false,
  activeGateways = [],
  depositAccounts = [],
  transactions,
  onDeposit,
  onVerifyMpesaCode,
  onWithdraw,
  onChangeCountry,
  onManualDepositSubmitted,
  onOpenCasino,
  onLogin,
  onLogout,
  onOpenSupport,
}) => {
  const depositGateways = activeGateways.filter((g) => g.depositConfigured);
  const withdrawGateways = activeGateways.filter((g) => g.withdrawConfigured);

  const [tab, setTab] = useState<'deposit' | 'withdraw' | 'history'>(initialTab);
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
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);

  const rawBrandLogo = (logoUrl || appLogoUrl || '').trim();
  const activeLogo = withAssetVersion(rawBrandLogo, brandVersion);

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [activeLogo]);

  const sanitizeWholeAmount = (raw: string): string => {
    const digitsOnly = String(raw || '').replace(/\D/g, '');
    if (!digitsOnly) return '';
    return digitsOnly.replace(/^0+(?=\d)/, '');
  };

  const [amountInput, setAmountInput] = useState<string>('1000');
  const [withdrawAmountInput, setWithdrawAmountInput] = useState<string>('500');
  const withdrawAmount = Math.max(0, Number(withdrawAmountInput) || 0);
  const [phoneInput, setPhoneInput] = useState<string>(phoneNumber);
  const [selectedDepositMethod, setSelectedDepositMethod] = useState<SasaPayChannelId>('mpesa');
  const [selectedWithdrawMethod, setSelectedWithdrawMethod] = useState<SasaPayChannelId>('mpesa');
  const [keNetworkOverride, setKeNetworkOverride] = useState<KenyanMobileNetwork | undefined>(
    undefined
  );
  const [sasaConfig, setSasaConfig] = useState<SasaPayPublicConfig | null>(null);
  const [depositNotice, setDepositNotice] = useState<{
    type: 'ok' | 'err' | 'pending';
    text: string;
    authorizationUrl?: string;
  } | null>(null);
  const [withdrawNotice, setWithdrawNotice] = useState<{
    type: 'ok' | 'err' | 'pending';
    text: string;
  } | null>(null);
  const [depositProcessing, setDepositProcessing] = useState(false);
  const [withdrawProcessing, setWithdrawProcessing] = useState(false);
  const autoReturnTimerRef = useRef<number | null>(null);
  const depositAbortRef = useRef<AbortController | null>(null);
  const verifyCodeInputRef = useRef<HTMLInputElement | null>(null);
  const [verifyCodeOpen, setVerifyCodeOpen] = useState(false);
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifyAmountInput, setVerifyAmountInput] = useState('');
  const [verifyCodeBusy, setVerifyCodeBusy] = useState(false);
  const [verifyCodeNotice, setVerifyCodeNotice] = useState<{
    type: 'ok' | 'err' | 'pending';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (autoReturnTimerRef.current !== null) {
        window.clearTimeout(autoReturnTimerRef.current);
        autoReturnTimerRef.current = null;
      }
      if (depositAbortRef.current) {
        depositAbortRef.current.abort();
        depositAbortRef.current = null;
      }
    }
    return () => {
      if (autoReturnTimerRef.current !== null) {
        window.clearTimeout(autoReturnTimerRef.current);
        autoReturnTimerRef.current = null;
      }
    };
  }, [isOpen]);

  const selectedCountry = useMemo(
    () => getCountryOption(selectedCountryCode),
    [selectedCountryCode]
  );

  // Fetch non-secret SasaPay public config (enabled channels, limits, fees)
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/mpesa/config-status', { cache: 'no-store' })
      .then((r) => safeParseJson<{ ok?: boolean; sasapayConfig?: SasaPayPublicConfig }>(r))
      .then((json) => {
        if (active && json?.ok && json.sasapayConfig) {
          setSasaConfig(json.sasapayConfig);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  const effectiveLimits = sasaConfig?.limits || {
    minDeposit: MIN_DEPOSIT_KES,
    maxDeposit: 250000,
    minWithdraw: MIN_WITHDRAW_KES,
    maxWithdraw: 150000,
    depositFeeFlat: 0,
    depositFeePct: 10,
    withdrawFeeFlat: 0,
    withdrawFeePct: 10,
    requireManualApprovalAbove: 50000,
    indicativeUsdToKesRate: 129,
  };

  const enabledDepositChannels = useMemo<
    Array<{ id: SasaPayChannelId; label: string; hint?: string; hosted?: boolean }>
  >(() => {
    const ch = sasaConfig?.channels;
    const list: Array<{ id: SasaPayChannelId; label: string; hint?: string; hosted?: boolean }> =
      [];
    if (!ch || ch.mpesaDeposit) list.push({ id: 'mpesa', label: 'M-PESA' });
    if (!ch || ch.airtelDeposit) list.push({ id: 'airtel', label: 'Airtel Money' });
    if (ch?.tkashDeposit) list.push({ id: 'tkash', label: 'T-Kash' });
    if (!ch || ch.sasapayWalletDeposit) list.push({ id: 'sasapay_wallet', label: 'SasaPay' });
    if (ch?.cardDeposit) list.push({ id: 'card', label: 'Visa / Card', hint: 'Hosted', hosted: true });
    if (ch?.intlCardDeposit)
      list.push({ id: 'intl_card', label: 'Intl Card', hint: 'FX Hosted', hosted: true });
    if (ch?.paymentLinkDeposit)
      list.push({ id: 'payment_link', label: 'Pay Link', hint: 'Hosted', hosted: true });
    return list;
  }, [sasaConfig]);

  const enabledWithdrawChannels = useMemo<
    Array<{ id: SasaPayChannelId; label: string; hint?: string }>
  >(() => {
    const ch = sasaConfig?.channels;
    const list: Array<{ id: SasaPayChannelId; label: string; hint?: string }> = [];
    if (!ch || ch.mpesaWithdraw) list.push({ id: 'mpesa', label: 'M-PESA' });
    if (!ch || ch.airtelWithdraw) list.push({ id: 'airtel', label: 'Airtel Money' });
    if (ch?.tkashWithdraw) list.push({ id: 'tkash', label: 'T-Kash' });
    if (!ch || ch.sasapayWalletWithdraw) list.push({ id: 'sasapay_wallet', label: 'SasaPay' });
    return list;
  }, [sasaConfig]);

  useEffect(() => {
    if (
      enabledDepositChannels.length > 0 &&
      !enabledDepositChannels.some((c) => c.id === selectedDepositMethod)
    ) {
      setSelectedDepositMethod(enabledDepositChannels[0].id);
    }
  }, [enabledDepositChannels, selectedDepositMethod]);

  useEffect(() => {
    if (
      enabledWithdrawChannels.length > 0 &&
      !enabledWithdrawChannels.some((c) => c.id === selectedWithdrawMethod)
    ) {
      setSelectedWithdrawMethod(enabledWithdrawChannels[0].id);
    }
  }, [enabledWithdrawChannels, selectedWithdrawMethod]);

  const parsedPhone = useMemo(
    () => parseAndValidatePhone(phoneInput, selectedCountryCode, keNetworkOverride),
    [phoneInput, selectedCountryCode, keNetworkOverride]
  );

  const activeKeNetwork: KenyanMobileNetwork | undefined = useMemo(() => {
    if (keNetworkOverride) return keNetworkOverride;
    if (parsedPhone.valid && parsedPhone.isKenyan && parsedPhone.detectedNetwork) {
      return parsedPhone.detectedNetwork;
    }
    return undefined;
  }, [keNetworkOverride, parsedPhone]);

  const estimatedTotalDebit = Math.max(0, withdrawAmount);
  const activeDepositChannelObj = enabledDepositChannels.find((c) => c.id === selectedDepositMethod);
  const hasAstroPayDeposit = depositGateways.some((g) => g.id === 'astropay');
  const hasAstroPayWithdraw = withdrawGateways.some((g) => g.id === 'astropay');
  const isAstroPayDeposit = selectedDepositGateway === 'astropay' && hasAstroPayDeposit;
  const isAstroPayWithdraw = selectedWithdrawGateway === 'astropay' && hasAstroPayWithdraw;
  const isHostedDepositSelected = isAstroPayDeposit || Boolean(activeDepositChannelObj?.hosted);

  useEffect(() => {
    if (
      depositGateways.length > 0 &&
      (!selectedDepositGateway || !depositGateways.some((g) => g.id === selectedDepositGateway))
    ) {
      setSelectedDepositGateway(depositGateways[0].id);
    }
  }, [depositGateways, selectedDepositGateway]);

  useEffect(() => {
    if (
      withdrawGateways.length > 0 &&
      (!selectedWithdrawGateway || !withdrawGateways.some((g) => g.id === selectedWithdrawGateway))
    ) {
      setSelectedWithdrawGateway(withdrawGateways[0].id);
    }
  }, [withdrawGateways, selectedWithdrawGateway]);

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
      matchingAccounts.length > 0 &&
      (!selectedAccountId || !matchingAccounts.some((a) => a.id === selectedAccountId))
    ) {
      setSelectedAccountId(matchingAccounts[0].id);
    }
  }, [matchingAccounts, selectedAccountId]);

  useEffect(() => {
    if (depositGateways.length === 0 && matchingAccounts.length > 0) {
      setDepositChannel('account');
    } else if (depositGateways.length > 0 && matchingAccounts.length === 0) {
      setDepositChannel('gateway');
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
    setDepositNotice(null);
    setWithdrawNotice(null);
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
          // Non-fatal fallback
        }
      }
    );
    return () => unsub();
  }, [isOpen, initialTab, isLoggedIn, refreshMyManualRequests]);

  const numericAmount = Math.max(0, Math.floor(Number(amountInput) || 0));

  if (!isOpen) return null;

  const cleanPhone = (raw: string) => normalizePhoneForStorage(raw, selectedCountryCode);

  const safeFakeBalance = Number(Math.max(0, Math.min(balance, fakeBalanceProp ?? 0)).toFixed(2));
  const safeRealBalance = Number(
    Math.max(0, Math.min(balance, realBalanceProp ?? balance - safeFakeBalance)).toFixed(2)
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

  const renderChannelIcon = (id: SasaPayChannelId, active: boolean, accent: 'lime' | 'blue' = 'lime') => {
    const activeCls = accent === 'blue' ? 'text-[#00B8FF]' : 'text-[#A3F500]';
    const cls = `w-4 h-4 ${active ? activeCls : 'text-[#AAB6C8]'}`;
    if (id === 'card' || id === 'intl_card') return <CreditCard className={cls} />;
    if (id === 'payment_link') return <Link2 className={cls} />;
    if (id === 'sasapay_wallet') return <Wallet className={cls} />;
    return <Smartphone className={cls} />;
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDepositNotice(null);

    if (!isLoggedIn) {
      onLogin(cleanPhone(phoneInput));
      return;
    }

    if (depositChannel === 'account') {
      if (!selectedManualAccount) {
        setDepositNotice({ type: 'err', text: 'Select a deposit account first.' });
        return;
      }
      if (
        numericAmount < selectedManualAccount.minAmount ||
        numericAmount > selectedManualAccount.maxAmount
      ) {
        setDepositNotice({
          type: 'err',
          text: `Amount must be between ${selectedManualAccount.currency} ${selectedManualAccount.minAmount.toLocaleString()} and ${selectedManualAccount.maxAmount.toLocaleString()}.`,
        });
        return;
      }
      if (!referenceInput.trim() || referenceInput.trim().length < 3) {
        setDepositNotice({
          type: 'err',
          text: 'Enter the payment confirmation/reference code you received after sending funds.',
        });
        return;
      }
      setDepositProcessing(true);
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) {
          setDepositNotice({ type: 'err', text: 'Sign in first to submit a deposit code.' });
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
          setDepositNotice({
            type: 'err',
            text: json?.error || 'Could not submit deposit reference.',
          });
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
        setDepositNotice({
          type: 'ok',
          text:
            json.message ||
            `Deposit code submitted to ${selectedManualAccount.providerLabel}. Funds will be credited right away after verification.`,
        });
        await refreshMyManualRequests();
        onManualDepositSubmitted?.();
      } finally {
        setDepositProcessing(false);
      }
      return;
    }

    if (!paymentConfigured) {
      setDepositNotice({
        type: 'err',
        text:
          matchingAccounts.length > 0
            ? 'Instant payment gateways are not active. Select Account / Till above.'
            : 'No Payment API or Deposit Account is configured yet.',
      });
      return;
    }

    if (numericAmount < effectiveLimits.minDeposit || numericAmount > effectiveLimits.maxDeposit) {
      setDepositNotice({
        type: 'err',
        text: `Deposit must be between ${selectedCountry.currency} ${effectiveLimits.minDeposit.toLocaleString()} and ${effectiveLimits.maxDeposit.toLocaleString()}.`,
      });
      return;
    }

    if (!isHostedDepositSelected) {
      if (!parsedPhone.valid) {
        setDepositNotice({
          type: 'err',
          text: parsedPhone.error || `Enter a valid phone number (${selectedCountry.phonePlaceholder}).`,
        });
        return;
      }
      if (!parsedPhone.isKenyan) {
        setDepositNotice({
          type: 'err',
          text: `SasaPay mobile-money deposits support Kenyan numbers (+254). Foreign mobile-money networks (${selectedCountry.name}) are not assumed supported.`,
        });
        return;
      }
    }

    const phoneToSend = isHostedDepositSelected
      ? parsedPhone.valid
        ? parsedPhone.normalizedSasaPay
        : ''
      : parsedPhone.normalizedSasaPay;
    const netCode =
      selectedDepositMethod === 'airtel'
        ? SASAPAY_NETWORK_CODES.airtel
        : selectedDepositMethod === 'tkash'
        ? SASAPAY_NETWORK_CODES.tkash
        : selectedDepositMethod === 'sasapay_wallet'
        ? SASAPAY_NETWORK_CODES.sasapay
        : selectedDepositMethod === 'mpesa'
        ? SASAPAY_NETWORK_CODES.mpesa
        : undefined;

    const depositProvider: PaymentProviderId = isAstroPayDeposit ? 'astropay' : 'sasapay';
    if (depositAbortRef.current) {
      depositAbortRef.current.abort();
    }
    const controller = new AbortController();
    depositAbortRef.current = controller;
    setDepositProcessing(true);
    try {
      const res = await onDeposit(numericAmount, phoneToSend, depositProvider, {
        countryCode: selectedCountry.code,
        currency: selectedCountry.currency,
        network: isAstroPayDeposit ? 'astropay' : selectedDepositMethod,
        channel: selectedDepositMethod,
        ...(netCode && !isAstroPayDeposit ? { networkCode: netCode } : {}),
        ...(isHostedDepositSelected ? { checkoutMode: 'payment_link' } : {}),
        signal: controller.signal,
      });
      if (!res.ok) {
        setDepositNotice({
          type: res.status === 'pending' ? 'pending' : 'err',
          text: res.error || 'Could not process deposit.',
        });
        if (res.status === 'pending' && !isAstroPayDeposit) {
          setVerifyCodeOpen(true);
          if (!verifyAmountInput) setVerifyAmountInput(amountInput);
        }
        return;
      }
      const isPending = res.status === 'pending' || Boolean(res.authorizationUrl);
      const baseSuccessText =
        res.message ||
        (res.bonusAwarded && res.bonusAwarded > 0
          ? `Payment successful! ${numericAmount.toLocaleString()} + ${res.bonusAwarded.toLocaleString()} Welcome Bonus credited.`
          : `Payment successful! ${numericAmount.toLocaleString()} credited.`);
      setDepositNotice({
        type: isPending ? 'pending' : 'ok',
        text: isPending
          ? res.message ||
            (isAstroPayDeposit
              ? 'Complete your AstroPay checkout below. Your balance updates once confirmed.'
              : 'Awaiting SasaPay confirmation. Your balance updates only after server verification.')
          : `${baseSuccessText} Returning to dashboard...`,
        ...(res.authorizationUrl ? { authorizationUrl: res.authorizationUrl } : {}),
      });
      if (!isPending) {
        if (autoReturnTimerRef.current !== null) {
          window.clearTimeout(autoReturnTimerRef.current);
        }
        autoReturnTimerRef.current = window.setTimeout(() => {
          autoReturnTimerRef.current = null;
          onClose();
        }, 2200);
      }
    } finally {
      if (depositAbortRef.current === controller) {
        depositAbortRef.current = null;
      }
      setDepositProcessing(false);
    }
  };

  const handleStopWaitingAndEnterCode = () => {
    if (depositAbortRef.current) {
      depositAbortRef.current.abort();
      depositAbortRef.current = null;
    }
    setDepositProcessing(false);
    setVerifyCodeOpen(true);
    setVerifyAmountInput((cur) => cur || amountInput);
    setVerifyCodeNotice(null);
    setDepositNotice({
      type: 'pending',
      text: 'Stopped waiting for prompt. If M-Pesa deducted money, enter your confirmation code below to verify and credit your wallet.',
    });
    window.setTimeout(() => verifyCodeInputRef.current?.focus(), 60);
  };

  const handleVerifyMpesaCodeClick = async () => {
    if (!isLoggedIn) {
      onLogin(phoneInput);
      return;
    }
    if (!onVerifyMpesaCode) return;
    const cleanCode = verifyCodeInput.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{6,48}$/.test(cleanCode)) {
      setVerifyCodeNotice({
        type: 'err',
        text: 'Enter your M-Pesa confirmation code (6–48 letters/numbers, e.g. SLK84ABCD2).',
      });
      return;
    }
    const parsedAmt = Number(verifyAmountInput || amountInput || 0);
    setVerifyCodeBusy(true);
    setVerifyCodeNotice(null);
    try {
      const res = await onVerifyMpesaCode(
        cleanCode,
        Number.isFinite(parsedAmt) && parsedAmt >= 1 ? parsedAmt : undefined,
        phoneInput.trim() || undefined
      );
      if (!res.ok) {
        setVerifyCodeNotice({
          type: 'err',
          text: res.error || 'Could not verify that code yet. Please include the amount paid.',
        });
        return;
      }
      if (res.status === 'pending_review' || res.status === 'pending') {
        setVerifyCodeNotice({
          type: 'pending',
          text:
            res.message ||
            `Code ${cleanCode} logged for verification. Your balance will update once confirmed.`,
        });
        return;
      }
      setVerifyCodeInput('');
      setVerifyCodeNotice({
        type: 'ok',
        text: res.message || `Verified! ${cleanCode} credited to your wallet.`,
      });
      setDepositNotice({
        type: 'ok',
        text: res.message || `Verified! ${cleanCode} credited to your wallet.`,
      });
    } catch (err) {
      setVerifyCodeNotice({
        type: 'err',
        text: err instanceof Error && err.message ? err.message : 'Verification failed. Try again.',
      });
    } finally {
      setVerifyCodeBusy(false);
    }
  };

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

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawNotice(null);

    if (!withdrawConfigured) {
      setWithdrawNotice({
        type: 'err',
        text: 'Withdrawals are disabled until an instant Payment API is enabled in Admin Studio.',
      });
      return;
    }

    if (!isLoggedIn) {
      onLogin(parsedPhone.valid ? parsedPhone.normalizedSasaPay : cleanPhone(phoneInput));
      return;
    }
    if (casinoWagerLocked) {
      setWithdrawNotice({
        type: 'err',
        text: `1st-Time Bonus active: Play KES ${remainingCasinoWager.toLocaleString()} more in Casino games (KES ${casinoWagerProgress.toLocaleString()} / KES ${casinoWagerRequired.toLocaleString()} wagered) to unlock withdrawals.`,
      });
      return;
    }
    if (!isAstroPayWithdraw) {
      if (!parsedPhone.valid) {
        setWithdrawNotice({
          type: 'err',
          text:
            parsedPhone.error ||
            `Enter a valid recipient number (${selectedCountry.phonePlaceholder}).`,
        });
        return;
      }
      if (!parsedPhone.isKenyan) {
        setWithdrawNotice({
          type: 'err',
          text: `SasaPay withdrawals are only available for Kenyan numbers (+254). International withdrawals (${selectedCountry.name}) are not enabled.`,
        });
        return;
      }
    }
    if (
      withdrawAmount < effectiveLimits.minWithdraw ||
      withdrawAmount > effectiveLimits.maxWithdraw
    ) {
      setWithdrawNotice({
        type: 'err',
        text: `Withdrawal must be between ${isAstroPayWithdraw ? selectedCountry.currency : 'KES'} ${effectiveLimits.minWithdraw.toLocaleString()} and ${effectiveLimits.maxWithdraw.toLocaleString()}.`,
      });
      return;
    }
    if (estimatedTotalDebit > safeRealBalance) {
      setWithdrawNotice({
        type: 'err',
        text:
          safeFakeBalance > 0
            ? `Need KES ${estimatedTotalDebit.toLocaleString()} real balance. Only KES ${safeRealBalance.toLocaleString()} real cash is withdrawable.`
            : `Insufficient balance. Need KES ${estimatedTotalDebit.toLocaleString()} available to withdraw.`,
      });
      return;
    }

    const netCode =
      selectedWithdrawMethod === 'airtel'
        ? SASAPAY_NETWORK_CODES.airtel
        : selectedWithdrawMethod === 'tkash'
        ? SASAPAY_NETWORK_CODES.tkash
        : selectedWithdrawMethod === 'sasapay_wallet'
        ? SASAPAY_NETWORK_CODES.sasapay
        : SASAPAY_NETWORK_CODES.mpesa;

    const withdrawProvider: PaymentProviderId = isAstroPayWithdraw ? 'astropay' : 'sasapay';
    setWithdrawProcessing(true);
    try {
      const res = await onWithdraw(
        withdrawAmount,
        parsedPhone.valid ? parsedPhone.normalizedSasaPay : phoneInput.trim(),
        withdrawProvider,
        {
          countryCode: selectedCountry.code,
          currency: isAstroPayWithdraw ? selectedCountry.currency : 'KES',
          network: isAstroPayWithdraw ? 'astropay' : selectedWithdrawMethod,
          channel: selectedWithdrawMethod,
          ...(isAstroPayWithdraw ? {} : { networkCode: netCode }),
        }
      );
      if (!res.ok) {
        setWithdrawNotice({ type: 'err', text: res.error || 'Could not complete payout.' });
        return;
      }
      setWithdrawNotice({
        type: res.status === 'pending' || res.status === 'pending_review' ? 'pending' : 'ok',
        text:
          res.message ||
          (isAstroPayWithdraw
            ? `AstroPay payout of ${selectedCountry.currency} ${withdrawAmount.toLocaleString()} submitted.`
            : `Sent KES ${withdrawAmount.toLocaleString()} to ${parsedPhone.normalizedSasaPay} (${netCode}).`),
      });
    } finally {
      setWithdrawProcessing(false);
    }
  };

  const renderDepositPanel = () => (
    <form
      onSubmit={handleDepositSubmit}
      className="rounded-2xl border border-[#30445F] bg-[#101F33] overflow-hidden flex flex-col justify-between shadow-lg"
    >
      <div>
        {/* Stadium Hero Banner Header */}
        <div className="relative px-4 py-3.5 border-b border-[#30445F] bg-[#071426] overflow-hidden">
          <img
            src={stadiumBannerImg}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-30 select-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#071426]/95 via-[#071426]/85 to-[#14243A]/75"
          />
          <div className="relative flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#A3F500]/15 border border-[#A3F500]/40 flex items-center justify-center shrink-0">
                <Download className="w-5 h-5 text-[#A3F500]" />
              </div>
              <div>
                <h3 className="text-base font-black text-white leading-tight">Deposit</h3>
                <p className="text-[11px] text-[#AAB6C8]">Add funds to your wallet</p>
              </div>
            </div>
            <span className="text-[11px] font-mono font-bold uppercase text-[#A3F500] px-2 py-0.5 rounded-lg bg-[#A3F500]/10 border border-[#A3F500]/30">
              {selectedCountry.flag} {selectedCountry.currency}
            </span>
          </div>
        </div>

        <div className="p-4 flex flex-col gap-3.5">
          {welcomeBonusAvailable && (
            <div className="px-3 py-2 rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/35 text-[11px] text-[#22C55E] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
              <span>
                <strong>100% Real First-Time Bonus</strong> up to KES 10,000 on your first deposit (wager KES 10,000 in Casino games to unlock withdrawals).
              </span>
            </div>
          )}

          {depositNotice && (
            <div
              className={`px-3 py-2.5 rounded-xl border text-xs font-medium ${
                depositNotice.type === 'err'
                  ? 'bg-[#EF4444]/10 border-[#EF4444]/40 text-[#EF4444]'
                  : depositNotice.type === 'pending'
                  ? 'bg-[#FFB020]/10 border-[#FFB020]/40 text-[#FFB020]'
                  : 'bg-[#22C55E]/10 border-[#22C55E]/40 text-[#22C55E]'
              }`}
            >
              <div className="flex items-start gap-2">
                {depositNotice.type === 'pending' && (
                  <Clock className="w-4 h-4 text-[#FFB020] shrink-0 mt-0.5" />
                )}
                {depositNotice.type === 'ok' && (
                  <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" />
                )}
                <span>{depositNotice.text}</span>
              </div>
              {depositNotice.authorizationUrl && (
                <a
                  href={depositNotice.authorizationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg sb-btn-amber text-xs"
                >
                  Complete Checkout Payment
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {/* Select Payment Method Tile Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-white">Select Payment Method</span>
              {depositGateways.length > 0 && (
                <span className="text-[10px] font-semibold text-[#A3F500]">
                  Instant Channels
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {depositGateways.length > 0 &&
                enabledDepositChannels.map((ch) => {
                  const active =
                    depositChannel === 'gateway' &&
                    !isAstroPayDeposit &&
                    selectedDepositMethod === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setDepositChannel('gateway');
                        const sasaGw = depositGateways.find((g) => g.id !== 'astropay');
                        if (sasaGw) setSelectedDepositGateway(sasaGw.id);
                        setSelectedDepositMethod(ch.id);
                        if (ch.id === 'mpesa' || ch.id === 'airtel') setKeNetworkOverride(ch.id);
                        setDepositNotice(null);
                      }}
                      className={`relative min-h-[60px] p-2 rounded-xl border flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer ${
                        active
                          ? 'border-[#A3F500] bg-[#A3F500]/12 text-white shadow-[0_0_16px_-4px_rgba(163,245,0,0.35)]'
                          : 'border-[#30445F] bg-[#071426] text-[#AAB6C8] hover:border-[#A3F500]/50 hover:text-white'
                      }`}
                    >
                      {active && (
                        <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#A3F500] text-[#071426] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                      {renderChannelIcon(ch.id, active, 'lime')}
                      <span className="text-[11px] font-bold leading-tight">{ch.label}</span>
                      {ch.hint && <span className="text-[9px] text-[#64748B]">{ch.hint}</span>}
                    </button>
                  );
                })}

              {hasAstroPayDeposit && (
                <button
                  type="button"
                  onClick={() => {
                    setDepositChannel('gateway');
                    setSelectedDepositGateway('astropay');
                    setDepositNotice(null);
                  }}
                  className={`relative min-h-[60px] p-2 rounded-xl border flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer ${
                    depositChannel === 'gateway' && isAstroPayDeposit
                      ? 'border-[#FFB020] bg-[#FFB020]/15 text-white'
                      : 'border-[#30445F] bg-[#071426] text-[#AAB6C8] hover:border-[#FFB020]/50 hover:text-white'
                  }`}
                >
                  {depositChannel === 'gateway' && isAstroPayDeposit && (
                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#FFB020] text-[#071426] flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                  <Globe
                    className={`w-4 h-4 ${
                      depositChannel === 'gateway' && isAstroPayDeposit
                        ? 'text-[#FFB020]'
                        : 'text-[#AAB6C8]'
                    }`}
                  />
                  <span className="text-[11px] font-bold leading-tight">AstroPay</span>
                  <span className="text-[9px] text-[#64748B]">Global</span>
                </button>
              )}

              {matchingAccounts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDepositChannel('account');
                    setDepositNotice(null);
                  }}
                  className={`relative min-h-[60px] p-2 rounded-xl border flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer ${
                    depositChannel === 'account'
                      ? 'border-[#A3F500] bg-[#A3F500]/12 text-white'
                      : 'border-[#30445F] bg-[#071426] text-[#AAB6C8] hover:border-[#A3F500]/50 hover:text-white'
                  }`}
                >
                  {depositChannel === 'account' && (
                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#A3F500] text-[#071426] flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                  <Building2
                    className={`w-4 h-4 ${
                      depositChannel === 'account' ? 'text-[#A3F500]' : 'text-[#AAB6C8]'
                    }`}
                  />
                  <span className="text-[11px] font-bold leading-tight">Paybill / Bank</span>
                  <span className="text-[9px] text-[#64748B]">
                    {matchingAccounts.length} active
                  </span>
                </button>
              )}
            </div>
          </div>

          {isAstroPayDeposit && depositChannel === 'gateway' && (
            <div className="rounded-xl bg-[#FFB020]/10 border border-[#FFB020]/30 px-3 py-2 text-[11px] text-[#FFB020] leading-relaxed">
              <strong>AstroPay Global Checkout:</strong> Pay securely with your AstroPay Wallet,
              card, or local methods. Descriptor appears as <strong>SWARI SHOP</strong>.
            </div>
          )}

          {/* Amount Input + Preset Chips */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="wallet-deposit-amount"
                className="text-xs font-bold text-white"
              >
                Amount ({selectedCountry.currency})
              </label>
              <span className="text-[11px] text-[#AAB6C8] font-mono">
                Min {selectedCountry.currency}{' '}
                {depositChannel === 'account' && selectedManualAccount
                  ? selectedManualAccount.minAmount.toLocaleString()
                  : effectiveLimits.minDeposit.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-[#30445F] bg-[#071426] px-3.5 min-h-[46px] focus-within:border-[#A3F500] transition-colors">
              <span className="px-2 py-0.5 rounded bg-[#14243A] text-[11px] font-bold text-[#A3F500] font-mono shrink-0">
                {selectedCountry.currency}
              </span>
              <input
                id="wallet-deposit-amount"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                value={amountInput}
                onChange={(e) => setAmountInput(sanitizeWholeAmount(e.target.value))}
                placeholder="Enter amount (e.g. 100)"
                className="w-full bg-transparent text-base font-extrabold font-mono tabular-nums text-white placeholder:text-[#64748B] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-5 gap-1.5 mt-2">
              {QUICK_DEPOSIT_PRESETS.map((preset) => {
                const active = numericAmount === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountInput(String(preset))}
                    className={`min-h-[36px] rounded-lg font-mono text-xs font-extrabold tabular-nums border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                        : 'bg-[#071426] border-[#30445F] text-[#AAB6C8] hover:border-[#A3F500]/50 hover:text-white'
                    }`}
                  >
                    {preset.toLocaleString()}
                  </button>
                );
              })}
            </div>
          </div>

          {depositChannel === 'gateway' && depositGateways.length > 0 ? (
            <>
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">
                  {selectedCountry.flag} Mobile Number
                  {isHostedDepositSelected ? ' (Optional)' : ''}
                </label>
                <div
                  className={`flex items-center rounded-xl border bg-[#071426] px-3.5 min-h-[44px] transition-colors ${
                    phoneInput && !parsedPhone.valid && !isHostedDepositSelected
                      ? 'border-[#EF4444]/80'
                      : parsedPhone.valid && parsedPhone.isKenyan
                      ? 'border-[#22C55E]/70'
                      : 'border-[#30445F] focus-within:border-[#A3F500]'
                  }`}
                >
                  <Smartphone className="w-4 h-4 text-[#A3F500] mr-2.5 shrink-0" />
                  <input
                    type="tel"
                    required={!isHostedDepositSelected}
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      setDepositNotice(null);
                    }}
                    placeholder={selectedCountry.phonePlaceholder}
                    className="w-full bg-transparent text-sm font-mono text-white placeholder:text-[#64748B] focus:outline-none"
                  />
                </div>
                {phoneInput && parsedPhone.valid && parsedPhone.isKenyan && (
                  <div className="mt-1.5 rounded-lg bg-[#22C55E]/10 border border-[#22C55E]/30 px-2.5 py-1 text-[11px] text-[#22C55E] flex items-center justify-between gap-2">
                    <span className="font-mono">{parsedPhone.normalizedSasaPay}</span>
                    <span className="font-mono text-[10px]">
                      {selectedDepositMethod === 'airtel' || activeKeNetwork === 'airtel'
                        ? 'Airtel Money'
                        : selectedDepositMethod === 'tkash'
                        ? 'T-Kash'
                        : selectedDepositMethod === 'sasapay_wallet'
                        ? 'SasaPay Wallet'
                        : 'M-PESA'}
                    </span>
                  </div>
                )}
                {phoneInput && !parsedPhone.valid && !isHostedDepositSelected && (
                  <p className="text-[11px] text-[#EF4444] mt-1">{parsedPhone.error}</p>
                )}
                {phoneInput && parsedPhone.valid && !parsedPhone.isKenyan && !isHostedDepositSelected && (
                  <p className="text-[11px] text-[#FFB020] mt-1">
                    Switch to Kenya (+254) for M-PESA/Airtel or select Hosted Card Checkout.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  depositProcessing ||
                  (isLoggedIn && !isHostedDepositSelected && (!parsedPhone.valid || !parsedPhone.isKenyan))
                }
                className="w-full min-h-[46px] rounded-xl sb-btn-lime disabled:opacity-50 disabled:cursor-not-allowed text-sm cursor-pointer flex items-center justify-center gap-2"
              >
                {depositProcessing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CreditCard className="w-4 h-4" />
                )}
                <span>
                  {depositProcessing
                    ? isAstroPayDeposit
                      ? 'Starting AstroPay...'
                      : 'Waiting for SasaPay...'
                    : !isLoggedIn
                    ? 'Sign In to Deposit'
                    : isAstroPayDeposit
                    ? `Proceed to Pay · ${selectedCountry.currency} ${numericAmount.toLocaleString()}`
                    : `Proceed to Pay · KES ${numericAmount.toLocaleString()}`}
                </span>
                {!depositProcessing && <ArrowRight className="w-4 h-4" />}
              </button>

              {depositProcessing && (
                <button
                  type="button"
                  onClick={handleStopWaitingAndEnterCode}
                  className="w-full min-h-[38px] rounded-xl border border-[#FFB020]/50 bg-[#FFB020]/10 hover:bg-[#FFB020]/20 text-[12px] font-bold text-[#FFB020] transition-colors cursor-pointer"
                >
                  Stop Waiting &amp; Enter M-Pesa Code
                </button>
              )}
            </>
          ) : (
            /* Manual Paybill / Bank Account Flow */
            <div className="flex flex-col gap-3">
              {matchingAccounts.length > 1 && (
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {matchingAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setSelectedAccountId(acc.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                        selectedManualAccount?.id === acc.id
                          ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                          : 'bg-[#071426] border-[#30445F] text-[#AAB6C8]'
                      }`}
                    >
                      {acc.providerLabel} ({acc.currency})
                    </button>
                  ))}
                </div>
              )}

              {selectedManualAccount ? (
                <>
                  <div className="rounded-xl border border-[#A3F500]/30 bg-[#071426] p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#A3F500]">
                        {selectedManualAccount.providerLabel}
                      </span>
                      <span className="text-[10px] font-semibold text-[#AAB6C8]">
                        {selectedManualAccount.accountName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-[#14243A] px-2.5 py-2 border border-[#30445F]">
                      <span className="font-mono text-sm font-black text-[#FFB020]">
                        {selectedManualAccount.accountNumber}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyAccountNumber(selectedManualAccount)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#172A42] hover:bg-[#30445F] text-[11px] font-bold text-white cursor-pointer"
                      >
                        {copiedAccId === selectedManualAccount.id ? (
                          <>
                            <Check className="w-3 h-3 text-[#22C55E]" />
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
                      <p className="text-[11px] text-[#AAB6C8] leading-relaxed">
                        {selectedManualAccount.instructions}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={senderInput}
                      onChange={(e) => setSenderInput(e.target.value)}
                      placeholder={`Sender (${selectedCountry.phonePlaceholder})`}
                      className="sb-input w-full rounded-xl px-3 py-2.5 text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={referenceInput}
                      onChange={(e) => setReferenceInput(e.target.value)}
                      placeholder="Receipt / Reference Code"
                      className="sb-input w-full rounded-xl px-3 py-2.5 text-xs font-mono"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={depositProcessing}
                    className="w-full min-h-[46px] rounded-xl sb-btn-lime disabled:opacity-60 text-sm cursor-pointer flex items-center justify-center gap-2"
                  >
                    {depositProcessing && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {depositProcessing
                        ? 'Submitting...'
                        : `Submit Reference · ${selectedManualAccount.currency} ${numericAmount.toLocaleString()}`}
                    </span>
                  </button>
                </>
              ) : (
                <div className="py-4 text-center text-xs text-[#AAB6C8]">
                  No deposit accounts active for {selectedCountry.name}. Switch country or contact support.
                </div>
              )}
            </div>
          )}

          {myManualRequests.length > 0 && (
            <div className="rounded-xl border border-[#30445F] bg-[#071426] p-2.5 flex flex-col gap-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#AAB6C8]">
                Recent Manual Requests
              </div>
              {myManualRequests.slice(0, 2).map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between text-[11px] text-[#AAB6C8]"
                >
                  <span className="truncate font-mono">
                    {req.currency} {(Number(req.amount) || 0).toLocaleString()} · {req.referenceCode}
                  </span>
                  <span
                    className={`font-bold uppercase text-[10px] ${
                      req.status === 'approved'
                        ? 'text-[#22C55E]'
                        : req.status === 'rejected'
                        ? 'text-[#EF4444]'
                        : 'text-[#FFB020]'
                    }`}
                  >
                    {req.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          {isLoggedIn && onVerifyMpesaCode && (
            <div className="rounded-xl border border-[#30445F] bg-[#071426] p-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setVerifyCodeOpen((v) => {
                    const next = !v;
                    if (next) {
                      setVerifyAmountInput((cur) => cur || amountInput);
                      window.setTimeout(() => verifyCodeInputRef.current?.focus(), 60);
                    }
                    return next;
                  });
                }}
                className="flex items-center justify-between gap-2 text-left w-full cursor-pointer"
              >
                <span className="flex items-center gap-2 text-xs font-bold text-[#A3F500]">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Already paid? Verify M-Pesa Code
                </span>
                <span className="text-[10px] font-semibold text-[#AAB6C8]">
                  {verifyCodeOpen ? 'Hide' : 'Recover funds'}
                </span>
              </button>

              {verifyCodeOpen && (
                <div className="flex flex-col gap-2 pt-1 border-t border-[#30445F]/70">
                  <p className="text-[11px] text-[#AAB6C8] leading-snug">
                    If M-Pesa deducted money but your wallet did not update, paste the confirmation code from your SMS (e.g. <span className="font-mono text-white">SLK84ABCD2</span>).
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      ref={verifyCodeInputRef}
                      type="text"
                      value={verifyCodeInput}
                      onChange={(e) => {
                        setVerifyCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''));
                        setVerifyCodeNotice(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleVerifyMpesaCodeClick();
                        }
                      }}
                      placeholder="M-Pesa Code"
                      maxLength={48}
                      className="sm:col-span-2 sb-input w-full rounded-xl px-3 py-2 text-xs font-mono uppercase tracking-wide"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={verifyAmountInput}
                      onChange={(e) => setVerifyAmountInput(sanitizeWholeAmount(e.target.value))}
                      placeholder={`Amount (${selectedCountry.currency})`}
                      className="sb-input w-full rounded-xl px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={verifyCodeBusy || !verifyCodeInput.trim()}
                    onClick={() => void handleVerifyMpesaCodeClick()}
                    className="w-full min-h-[40px] rounded-xl bg-[#A3F500] hover:bg-[#b5ff1f] text-[#071426] font-extrabold text-xs disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    {verifyCodeBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    )}
                    <span>{verifyCodeBusy ? 'Verifying with SasaPay...' : 'Verify & Credit Wallet'}</span>
                  </button>
                  {verifyCodeNotice && (
                    <div
                      className={`rounded-lg px-2.5 py-2 text-[11px] font-semibold border ${
                        verifyCodeNotice.type === 'ok'
                          ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#86EFAC]'
                          : verifyCodeNotice.type === 'pending'
                          ? 'bg-[#FFB020]/15 border-[#FFB020]/40 text-[#FDE68A]'
                          : 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#FCA5A5]'
                      }`}
                    >
                      {verifyCodeNotice.text}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Deposit Card Security Footer */}
      <div className="mx-4 mb-4 px-3.5 py-2.5 rounded-xl border border-[#30445F] bg-[#071426] flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-[#22C55E]/15 text-[#22C55E] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="font-bold text-white leading-tight">Your transaction is secure</div>
            <div className="text-[10px] text-[#AAB6C8] truncate">
              SSL Encrypted · Instant Server Verification
            </div>
          </div>
        </div>
        <Lock className="w-4 h-4 text-[#A3F500] shrink-0" />
      </div>
    </form>
  );

  const renderWithdrawPanel = () => (
    <form
      onSubmit={handleWithdraw}
      className="rounded-2xl border border-[#30445F] bg-[#101F33] overflow-hidden flex flex-col justify-between shadow-lg"
    >
      <div>
        {/* Stadium Hero Banner Header */}
        <div className="relative px-4 py-3.5 border-b border-[#30445F] bg-[#071426] overflow-hidden">
          <img
            src={stadiumBannerImg}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-30 select-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#071426]/95 via-[#071426]/85 to-[#14243A]/75"
          />
          <div className="relative flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#00B8FF]/15 border border-[#00B8FF]/40 flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5 text-[#00B8FF]" />
              </div>
              <div>
                <h3 className="text-base font-black text-white leading-tight">Withdraw</h3>
                <p className="text-[11px] text-[#AAB6C8]">Cash out your winnings</p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="text-[11px] font-mono font-bold text-[#22C55E] px-2 py-0.5 rounded-lg bg-[#22C55E]/10 border border-[#22C55E]/30">
                Real: KES {safeRealBalance.toLocaleString()}
              </span>
              <span className="text-[10px] text-[#AAB6C8]">
                Demo chips cannot be withdrawn
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 flex flex-col gap-3.5">
          {casinoWagerLocked && (
            <div className="rounded-xl border border-[#FFB020]/45 bg-[#FFB020]/10 p-3 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-[#FFB020]">
                    Casino Wager Required to Withdraw
                  </div>
                  <p className="text-[11px] text-white/90 mt-0.5 leading-snug">
                    1st-Time Bonus (KES {(welcomeBonusStatus?.amount || 0).toLocaleString()}) credited to real cash. Play KES{' '}
                    <strong className="font-mono text-[#A3F500]">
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
              <div className="flex items-center justify-between text-[10px] font-mono text-[#AAB6C8]">
                <span>
                  Wagered: KES {casinoWagerProgress.toLocaleString()} / KES{' '}
                  {casinoWagerRequired.toLocaleString()}
                </span>
                <span className="text-[#FFB020] font-bold">{casinoWagerPct}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#071426] overflow-hidden border border-[#30445F]">
                <div
                  className="h-full rounded-full bg-[#A3F500] transition-all duration-300"
                  style={{ width: `${casinoWagerPct}%` }}
                />
              </div>
            </div>
          )}

          {withdrawNotice && (
            <div
              className={`px-3 py-2.5 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                withdrawNotice.type === 'err'
                  ? 'bg-[#EF4444]/10 border-[#EF4444]/40 text-[#EF4444]'
                  : withdrawNotice.type === 'pending'
                  ? 'bg-[#FFB020]/10 border-[#FFB020]/40 text-[#FFB020]'
                  : 'bg-[#22C55E]/10 border-[#22C55E]/40 text-[#22C55E]'
              }`}
            >
              {withdrawNotice.type === 'pending' && (
                <Clock className="w-4 h-4 text-[#FFB020] shrink-0 mt-0.5" />
              )}
              {withdrawNotice.type === 'ok' && (
                <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" />
              )}
              <span>{withdrawNotice.text}</span>
            </div>
          )}

          {/* Select Withdrawal Method Tile Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-white">Select Withdrawal Method</span>
              <span className="text-[10px] font-semibold text-[#00B8FF]">Instant Payout</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {enabledWithdrawChannels.map((ch) => {
                const active = !isAstroPayWithdraw && selectedWithdrawMethod === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      const sasaGw = withdrawGateways.find((g) => g.id !== 'astropay');
                      if (sasaGw) setSelectedWithdrawGateway(sasaGw.id);
                      setSelectedWithdrawMethod(ch.id);
                      if (ch.id === 'mpesa' || ch.id === 'airtel') setKeNetworkOverride(ch.id);
                      setWithdrawNotice(null);
                    }}
                    className={`relative min-h-[60px] p-2 rounded-xl border flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer ${
                      active
                        ? 'border-[#00B8FF] bg-[#00B8FF]/12 text-white shadow-[0_0_16px_-4px_rgba(0,184,255,0.35)]'
                        : 'border-[#30445F] bg-[#071426] text-[#AAB6C8] hover:border-[#00B8FF]/50 hover:text-white'
                    }`}
                  >
                    {active && (
                      <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#00B8FF] text-[#071426] flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                    {renderChannelIcon(ch.id, active, 'blue')}
                    <span className="text-[11px] font-bold leading-tight">{ch.label}</span>
                  </button>
                );
              })}

              {hasAstroPayWithdraw && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWithdrawGateway('astropay');
                    setWithdrawNotice(null);
                  }}
                  className={`relative min-h-[60px] p-2 rounded-xl border flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer ${
                    isAstroPayWithdraw
                      ? 'border-[#FFB020] bg-[#FFB020]/15 text-white'
                      : 'border-[#30445F] bg-[#071426] text-[#AAB6C8] hover:border-[#FFB020]/50 hover:text-white'
                  }`}
                >
                  {isAstroPayWithdraw && (
                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#FFB020] text-[#071426] flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                  <Globe
                    className={`w-4 h-4 ${isAstroPayWithdraw ? 'text-[#FFB020]' : 'text-[#AAB6C8]'}`}
                  />
                  <span className="text-[11px] font-bold leading-tight">AstroPay</span>
                </button>
              )}
            </div>
          </div>

          {/* Recipient Number */}
          <div>
            <label className="block text-xs font-bold text-white mb-1.5">
              {selectedCountry.flag} Recipient Number
            </label>
            <div
              className={`flex items-center rounded-xl border bg-[#071426] px-3.5 min-h-[44px] transition-colors ${
                phoneInput && !parsedPhone.valid
                  ? 'border-[#EF4444]/80'
                  : parsedPhone.valid && parsedPhone.isKenyan
                  ? 'border-[#22C55E]/70'
                  : 'border-[#30445F] focus-within:border-[#00B8FF]'
              }`}
            >
              <Smartphone className="w-4 h-4 text-[#00B8FF] mr-2.5 shrink-0" />
              <input
                type="tel"
                required
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  setWithdrawNotice(null);
                }}
                placeholder={selectedCountry.phonePlaceholder}
                className="w-full bg-transparent text-sm font-mono text-white placeholder:text-[#64748B] focus:outline-none"
              />
            </div>
            {phoneInput && parsedPhone.valid && parsedPhone.isKenyan && (
              <div className="mt-1.5 rounded-lg bg-[#22C55E]/10 border border-[#22C55E]/30 px-2.5 py-1 text-[11px] text-[#22C55E] flex items-center justify-between gap-2">
                <span className="font-mono">{parsedPhone.normalizedSasaPay}</span>
                <span className="font-mono text-[10px]">
                  {selectedWithdrawMethod === 'airtel'
                    ? 'Airtel Money'
                    : selectedWithdrawMethod === 'tkash'
                    ? 'T-Kash'
                    : selectedWithdrawMethod === 'sasapay_wallet'
                    ? 'SasaPay Wallet'
                    : 'M-PESA'}
                </span>
              </div>
            )}
            {phoneInput && !parsedPhone.valid && (
              <p className="text-[11px] text-[#EF4444] mt-1">{parsedPhone.error}</p>
            )}
            {phoneInput && parsedPhone.valid && !parsedPhone.isKenyan && !isAstroPayWithdraw && (
              <p className="text-[11px] text-[#FFB020] mt-1">
                Only Kenyan (+254) SasaPay withdrawals are currently supported.
              </p>
            )}
          </div>

          {/* Withdraw Amount */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="wallet-withdraw-amount"
                className="text-xs font-bold text-white"
              >
                Amount ({isAstroPayWithdraw ? selectedCountry.currency : 'KES'})
              </label>
              <span className="text-[11px] text-[#AAB6C8] font-mono">
                Max KES {Math.min(effectiveLimits.maxWithdraw, safeRealBalance).toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-[#30445F] bg-[#071426] px-3.5 min-h-[46px] focus-within:border-[#00B8FF]">
              <span className="px-2 py-0.5 rounded bg-[#14243A] text-[11px] font-bold text-[#00B8FF] font-mono shrink-0">
                {isAstroPayWithdraw ? selectedCountry.currency : 'KES'}
              </span>
              <input
                id="wallet-withdraw-amount"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                value={withdrawAmountInput}
                onChange={(e) => setWithdrawAmountInput(sanitizeWholeAmount(e.target.value))}
                placeholder="Enter amount (e.g. 500)"
                className="w-full bg-transparent text-base font-extrabold font-mono tabular-nums text-white placeholder:text-[#64748B] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-4 gap-1.5 mt-2">
              {QUICK_WITHDRAW_PRESETS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setWithdrawAmountInput(String(v))}
                  className={`min-h-[36px] rounded-lg font-mono text-xs font-extrabold tabular-nums border cursor-pointer transition-colors ${
                    withdrawAmount === v
                      ? 'bg-[#00B8FF] border-[#00B8FF] text-[#071426]'
                      : 'bg-[#071426] border-[#30445F] text-[#AAB6C8] hover:border-[#00B8FF]/50 hover:text-white'
                  }`}
                >
                  {v.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          {/* Info Box */}
          <div className="rounded-xl border border-[#30445F] bg-[#071426] px-3 py-2.5 text-[11px] text-[#AAB6C8] flex flex-col gap-0.5">
            <div className="flex items-center justify-between">
              <span>Minimum withdrawal:</span>
              <span className="font-mono font-bold text-white">
                KES {effectiveLimits.minWithdraw.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Processing time:</span>
              <span className="font-semibold text-[#22C55E]">Instant · Under 5 Mins</span>
            </div>
            {withdrawAmount >= effectiveLimits.requireManualApprovalAbove && (
              <div className="text-[10px] text-[#FFB020] pt-0.5">
                Payouts of KES {effectiveLimits.requireManualApprovalAbove.toLocaleString()}+ go
                through admin verification first.
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={
              withdrawProcessing ||
              !isLoggedIn ||
              !withdrawConfigured ||
              casinoWagerLocked ||
              (!isAstroPayWithdraw && (!parsedPhone.valid || !parsedPhone.isKenyan)) ||
              estimatedTotalDebit > safeRealBalance ||
              withdrawAmount < effectiveLimits.minWithdraw
            }
            className="w-full min-h-[46px] rounded-xl sb-btn-blue disabled:bg-[#172A42] disabled:text-[#64748B] disabled:shadow-none disabled:cursor-not-allowed text-sm cursor-pointer flex items-center justify-center gap-2"
          >
            {withdrawProcessing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : casinoWagerLocked ? (
              <Lock className="w-4 h-4" />
            ) : (
              <ArrowUpRight className="w-4 h-4" />
            )}
            <span>
              {withdrawProcessing
                ? isAstroPayWithdraw
                  ? 'Submitting AstroPay Payout...'
                  : 'Submitting SasaPay Payout...'
                : !isLoggedIn
                ? 'Sign In to Withdraw'
                : !withdrawConfigured
                ? 'Withdrawals Not Active Yet'
                : casinoWagerLocked
                ? `Wager KES ${remainingCasinoWager.toLocaleString()} More in Casino`
                : estimatedTotalDebit > safeRealBalance
                ? `Insufficient Real Balance (KES ${safeRealBalance.toLocaleString()})`
                : `Request Withdrawal · ${isAstroPayWithdraw ? selectedCountry.currency : 'KES'} ${withdrawAmount.toLocaleString()}`}
            </span>
          </button>
        </div>
      </div>

      {/* Withdraw Card Security Footer */}
      <div className="mx-4 mb-4 px-3.5 py-2.5 rounded-xl border border-[#30445F] bg-[#071426] flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-[#00B8FF]/15 text-[#00B8FF] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="font-bold text-white leading-tight">Safe &amp; Secure</div>
            <div className="text-[10px] text-[#AAB6C8] truncate">Your funds are protected</div>
          </div>
        </div>
        <Lock className="w-4 h-4 text-[#00B8FF] shrink-0" />
      </div>
    </form>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Wallet"
      className="fixed inset-0 z-50 bg-[#071426]/85 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
    >
      <div className="relative w-full max-w-[480px] rounded-2xl sb-card-3d text-white overflow-hidden flex flex-col max-h-[92vh]">
        {/* Top Brand & Balance Header */}
        <div className="relative px-4 py-3 border-b border-[#30445F] bg-[#14243A] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeLogo && !logoLoadFailed ? (
              <img
                src={activeLogo}
                alt={siteName}
                decoding="sync"
                referrerPolicy="no-referrer"
                onError={() => setLogoLoadFailed(true)}
                className="h-7 w-auto max-w-[100px] object-contain shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-[#A3F500]/15 border border-[#A3F500]/40 flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4 text-[#A3F500]" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display font-black text-base text-white truncate">
                  {siteName === 'SwariBet' ? (
                    <>
                      Swari<span className="text-[#A3F500]">Bet</span>
                    </>
                  ) : (
                    siteName
                  )}
                </span>
                <span className="text-[11px] font-bold text-[#AAB6C8]">Cashier</span>
              </div>
              {userEmail && (
                <div className="text-[10px] text-[#AAB6C8] truncate max-w-[160px]">{userEmail}</div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {isLoggedIn ? (
              <div className="rounded-xl border border-[#30445F] bg-[#071426] px-2.5 py-1 flex items-center gap-2">
                <Wallet className="w-3.5 h-3.5 text-[#A3F500] shrink-0" />
                <div>
                  <div className="text-[9px] font-bold uppercase tracking-wider text-[#AAB6C8] leading-none">
                    Balance
                  </div>
                  <div className="text-xs font-black font-mono tabular-nums text-white leading-tight">
                    KES {formattedBalance}
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onLogin(cleanPhone(phoneInput))}
                className="px-3 py-1.5 rounded-xl sb-btn-lime text-xs cursor-pointer"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close wallet"
              className="w-8 h-8 rounded-full bg-[#172A42] hover:bg-[#30445F] border border-[#30445F] flex items-center justify-center text-[#AAB6C8] hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Unified Sub-Toolbar: Deposit | Withdraw | History + Country Switcher */}
        <div className="px-4 py-2.5 border-b border-[#30445F] bg-[#101F33] flex flex-wrap items-center justify-between gap-2">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#071426] p-1 border border-[#30445F] w-full">
            <button
              type="button"
              onClick={() => setTab('deposit')}
              className={`min-h-[34px] px-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                tab === 'deposit'
                  ? 'bg-[#A3F500] text-[#071426]'
                  : 'text-[#AAB6C8] hover:text-white'
              }`}
            >
              Deposit
            </button>
            <button
              type="button"
              onClick={() => setTab('withdraw')}
              className={`min-h-[34px] px-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                tab === 'withdraw'
                  ? 'bg-[#00B8FF] text-[#071426]'
                  : 'text-[#AAB6C8] hover:text-white'
              }`}
            >
              Withdraw
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`min-h-[34px] px-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                tab === 'history'
                  ? 'bg-[#172A42] text-white border border-[#30445F]'
                  : 'text-[#AAB6C8] hover:text-white'
              }`}
            >
              History ({transactions.length})
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 w-full">
            {isLoggedIn && safeFakeBalance > 0 ? (
              <div className="flex items-center gap-2 text-[10px] px-2.5 py-1 rounded-lg bg-[#071426] border border-[#30445F]">
                <span className="text-[#22C55E] font-mono font-bold">
                  Real: {safeRealBalance.toLocaleString()}
                </span>
                <span className="text-[#30445F]">|</span>
                <span className="text-[#FFB020] font-mono font-bold">
                  Bonus: {safeFakeBalance.toLocaleString()}
                </span>
              </div>
            ) : (
              <span className="text-[10px] text-[#AAB6C8] font-medium">
                {selectedCountry.flag} {selectedCountry.name}
              </span>
            )}

            <div className="flex items-center gap-1.5 rounded-xl bg-[#071426] border border-[#30445F] px-2.5 py-1 ml-auto">
              <Globe className="w-3.5 h-3.5 text-[#A3F500] shrink-0" />
              <select
                value={selectedCountryCode}
                onChange={(e) => handleSelectCountry(e.target.value)}
                aria-label="Select country"
                className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer max-w-[160px]"
              >
                {COUNTRY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code} className="bg-[#071426] text-white">
                    {c.flag} {c.name} ({c.currency})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Main Scrollable Content */}
        <div className="p-3.5 sm:p-4 overflow-y-auto flex-1 bg-[#071426]">
          {tab === 'history' ? (
            <div className="rounded-2xl border border-[#30445F] bg-[#101F33] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-white">Recent Wallet Transactions</h3>
                <button
                  type="button"
                  onClick={() => setTab('deposit')}
                  className="text-xs font-bold text-[#A3F500] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Cashier
                </button>
              </div>
              <div className="flex flex-col divide-y divide-[#30445F]/70 max-h-[52vh] overflow-y-auto">
                {transactions.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#AAB6C8]">
                    No recent wallet transactions yet. Make a deposit to get started.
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
                        ? 'text-[#22C55E]'
                        : st === 'pending'
                        ? 'text-[#FFB020]'
                        : 'text-[#EF4444]';
                    return (
                      <div
                        key={tx.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {st === 'pending' ? (
                            <Clock className="w-4 h-4 text-[#FFB020] shrink-0" />
                          ) : isCredit && st === 'completed' ? (
                            <ArrowDownLeft className="w-4 h-4 text-[#22C55E] shrink-0" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4 text-[#EF4444] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">
                              {tx.reference}
                            </div>
                            <div className="text-[11px] text-[#AAB6C8] flex items-center gap-1.5 flex-wrap">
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
                              ? 'text-[#64748B] line-through'
                              : st === 'pending'
                              ? 'text-[#FFB020]'
                              : isCredit
                              ? 'text-[#22C55E]'
                              : 'text-[#AAB6C8]'
                          }`}
                        >
                          {isCredit ? '+' : '-'}
                          {tx.currency || 'KES'} {(Number(tx.amount) || 0).toLocaleString()}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : tab === 'withdraw' ? (
            renderWithdrawPanel()
          ) : (
            renderDepositPanel()
          )}
        </div>

        {/* Bottom Sportsbook Trust Bar */}
        <div className="px-4 py-2.5 border-t border-[#30445F] bg-[#14243A] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#AAB6C8]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1 text-white font-semibold">
              <Zap className="w-3.5 h-3.5 text-[#A3F500]" />
              Play · Win · Withdraw
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#22C55E]" />
              SasaPay &amp; Amivon
            </span>
          </div>

          <div className="flex items-center gap-3 ml-auto">
            {onOpenSupport && (
              <button
                type="button"
                onClick={onOpenSupport}
                className="text-[#00B8FF] hover:underline font-semibold cursor-pointer"
              >
                Need help?
              </button>
            )}
            {isLoggedIn && (
              <button
                type="button"
                onClick={onLogout}
                className="text-[#EF4444] hover:underline font-semibold cursor-pointer"
              >
                Sign out
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
