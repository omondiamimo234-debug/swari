import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileUploaderRegular } from '@uploadcare/react-uploader';
import '@uploadcare/react-uploader/core.css';
import { AdminSasaPayPanel } from './admin/AdminSasaPayPanel';
import { AdminAiAutomationPanel } from './admin/AdminAiAutomationPanel';
import { AdminClientBetsPanel } from './admin/AdminClientBetsPanel';
import type { NotificationMessageItem } from './NotificationsInboxModal';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Activity,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Database,
  Eye,
  EyeOff,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  Megaphone,
  MessageSquare,
  Play,
  Plug,
  Plus,
  Power,
  Receipt,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  getNotificationPermissionState,
  isNotificationSoundEnabled,
  playNotificationChime,
  requestAppNotificationPermission,
  setNotificationSoundEnabled,
  showLockscreenNotification,
} from '../utils/notifications';
import {
  auth,
  db,
  FIREBASE_PROJECTS,
  handleFirestoreError,
  isDegradableFirestoreError,
  OperationType,
} from '../firebase';
import { AdminBackendConnectionCard } from './admin/AdminBackendConnectionCard';
import { AdminDepositsPanel } from './admin/AdminDepositsPanel';
import { AdminFirebaseServerCard } from './admin/AdminFirebaseServerCard';
import { AdminPushDashboard } from './admin/AdminPushDashboard';
import { buildApiUrl, readApiResponse, subscribeApiBaseUrlChange } from '../utils/apiConfig';
import { callFirebaseConfigApi } from '../utils/firebaseConfigApi';
import {
  detectServerOutboundIpApi,
  isValidPublicIpLiteral,
  type OutboundIpDetectionResult,
} from '../utils/outboundIpApi';
import {
  AdminApiIntegrations,
  AdminDepositAccount,
  DepositAccountMethodType,
  FlashAdvertPoster,
  LogoHistoryEntry,
  ManualDepositRequest,
  MonitoredPlayerRecord,
  OpeningAnimationStyle,
  PaymentGatewayConfig,
  PaymentProviderId,
  PublicGatewayOption,
  SiteConfig,
  SportsApiIntegration,
  SupportMessageRecord,
  SupportThreadRecord,
  UploadedMediaRecord,
} from '../types/sportsbook';
import { CASINO_GAMES } from '../data/sportsbookData';
import { COUNTRY_OPTIONS, getCountryOption } from '../utils/phone';
import { safeParseJson } from '../utils/safeFetch';
import { withAssetVersion } from '../utils/assetVersion';
import { AdminCasinoControlPanel } from './admin/AdminCasinoControlPanel';
import { AdminFinanceLedgerPanel } from './admin/AdminFinanceLedgerPanel';
import {
  AdminCreditModal,
  AdminDeleteUserModal,
  AdminPayoutHistoryCard,
  AdminPayoutModal,
  AdminResetPasswordModal,
  AdminWithdrawModal,
  ServerAdminPayoutRow,
} from './admin/AdminPlayerActionsPanel';

const UPLOADCARE_PUBKEY = '0cb3023fcdd7f6ea1e92';
const UPLOADCARE_CDN = 'https://48uir294af.ucarecd.net';

interface AdminStudioViewProps {
  siteConfig: SiteConfig;
  uploadedMedia: UploadedMediaRecord[];
  onSaveBranding: (payload: {
    siteName: string;
    logoUrl: string;
    faviconUrl: string;
    appLogoUrl: string;
    logoHistory?: LogoHistoryEntry[];
    openingAnimation: OpeningAnimationStyle;
    openingAnimationUrl: string;
    megaJackpotBgUrl?: string;
    megaJackpotBgType?: 'image' | 'video';
    dailyJackpotBgUrl?: string;
    dailyJackpotBgType?: 'image' | 'video';
    casinoBgUrl?: string;
    casinoBgType?: 'image' | 'video';
    virtualsBgUrl?: string;
    virtualsBgType?: 'image' | 'video';
    casinoGameImages?: Record<string, string>;
    megaJackpotPrize?: number;
    megaJackpotStake?: number;
    dailyJackpotPrize?: number;
    dailyJackpotStake?: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  onBroadcastNotification?: (payload: {
    title: string;
    body: string;
    url: string;
    playSound: boolean;
    variant: 'default' | 'deposit' | 'alert';
  }) => Promise<{
    ok: boolean;
    deliveredClients?: number;
    pushSent?: number;
    emailSent?: number;
    emailConfigured?: boolean;
    error?: string;
  }>;
  onPreviewOpeningAnimation?: () => void;
  onAddSlide: (payload: {
    kicker: string;
    title: string;
    subtitle: string;
    imageUrl: string;
    mediaType?: 'image' | 'video';
    ctaLabel: string;
    target: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onToggleSlide: (id: string, active: boolean) => Promise<{ ok: boolean; error?: string }>;
  onDeleteSlide: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onAddAdvert: (payload: {
    badge: string;
    title: string;
    subtitle: string;
    imageUrl: string;
    mediaType?: 'image' | 'video';
    ctaLabel: string;
    target: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onToggleAdvert: (id: string, active: boolean) => Promise<{ ok: boolean; error?: string }>;
  onDeleteAdvert: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onAddFlashAdvert: (payload: {
    title: string;
    message: string;
    imageUrl: string;
    mediaType?: 'image' | 'video';
    ctaLabel: string;
    target: string;
    durationSeconds: number;
    repeatSeconds: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  onToggleFlashAdvert: (id: string, active: boolean) => Promise<{ ok: boolean; error?: string }>;
  onDeleteFlashAdvert: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onPreviewFlash: (flash: FlashAdvertPoster) => void;
  adminIntegrations: AdminApiIntegrations;
  integrationStatus?: {
    paymentConfigured: boolean;
    withdrawConfigured: boolean;
    webhookConfigured: boolean;
    sportsKeyConfigured: boolean;
    activeGateways?: PublicGatewayOption[];
  };
  onSaveIntegrations: (
    payload: AdminApiIntegrations
  ) => Promise<{ ok: boolean; error?: string; message?: string }>;
  onTestPaymentApi: (
    payload: PaymentGatewayConfig
  ) => Promise<{
    ok: boolean;
    message?: string;
    error?: string;
    detectedEnvironment?: 'sandbox' | 'production';
    detectedBaseUrl?: string;
    outboundIp?: string;
  }>;
  onTestSportsApi: (
    payload: SportsApiIntegration
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onSaveUploads: (
    entries: Array<{
      uuid: string;
      cdnUrl: string;
      name?: string;
      mimeType?: string;
      size?: number;
      isVideo?: boolean;
      isImage?: boolean;
    }>
  ) => Promise<{ ok: boolean; error?: string }>;
}

const TARGET_OPTIONS = [
  { value: 'sports', label: 'Sportsbook Home' },
  { value: 'live', label: 'Live Games' },
  { value: 'jackpots', label: 'Mega & Daily Jackpots' },
  { value: '/casino/play/spribe/aviator', label: 'Aviator Crash (Direct Game)' },
  { value: '/casino/play/smartsoft/jetx', label: 'JetX Supersonic (Direct Game)' },
  { value: '/casino/play/avionix/1', label: 'Avionix Interceptor (Direct Game)' },
  { value: '/casino/play/pragmatic/spaceman', label: 'Spaceman Orbital (Direct Game)' },
  { value: 'casino', label: 'Casino & Slots Lobby' },
  { value: 'virtual', label: '3D Virtual Football' },
  { value: 'support:chat', label: '24/7 Live Support Chat' },
  { value: 'support:help', label: 'Help Centre & M-Pesa FAQ' },
  { value: 'support:contact', label: 'Contact Support Desk' },
];

function isVideoMedia(url?: string, mediaType?: 'image' | 'video'): boolean {
  if (mediaType === 'video') return true;
  if (!url) return false;
  return url.includes('/adaptive_video') || /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(url);
}

export const AdminStudioView: React.FC<AdminStudioViewProps> = ({
  siteConfig,
  uploadedMedia,
  adminIntegrations,
  integrationStatus,
  onSaveBranding,
  onBroadcastNotification,
  onPreviewOpeningAnimation,
  onAddSlide,
  onToggleSlide,
  onDeleteSlide,
  onAddAdvert,
  onToggleAdvert,
  onDeleteAdvert,
  onAddFlashAdvert,
  onToggleFlashAdvert,
  onDeleteFlashAdvert,
  onPreviewFlash,
  onSaveIntegrations,
  onTestPaymentApi,
  onTestSportsApi,
  onSaveUploads,
}) => {
  const [tab, setTab] = useState<
    'slideshow' | 'adverts' | 'flash' | 'casino' | 'players' | 'bets' | 'support' | 'branding' | 'integrations' | 'notifications'
  >('slideshow');
  const [betsSearchSeed, setBetsSearchSeed] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // API Integrations state
  const [gatewayTab, setGatewayTab] = useState<PaymentProviderId>(
    adminIntegrations.payment.primaryProvider || 'sasapay'
  );
  const [paymentForm, setPaymentForm] = useState(adminIntegrations.payment);
  const [sportsForm, setSportsForm] = useState<SportsApiIntegration>(adminIntegrations.sports);
  const [showSecrets, setShowSecrets] = useState(false);
  const [testingPay, setTestingPay] = useState(false);
  const [testingSports, setTestingSports] = useState(false);
  const [togglingGateway, setTogglingGateway] = useState<PaymentProviderId | null>(null);
  const [outboundIp, setOutboundIp] = useState<string>('');
  const [outboundIpMeta, setOutboundIpMeta] = useState<OutboundIpDetectionResult | null>(null);
  const [outboundIpLoading, setOutboundIpLoading] = useState(false);
  const [outboundIpError, setOutboundIpError] = useState<string>(
    'Checking server outbound IP… Click Refresh to run a live check.'
  );
  const [outboundIpCopied, setOutboundIpCopied] = useState(false);
  const outboundIpAttemptedRef = useRef(false);

  // Branding state
  const [siteName, setSiteName] = useState(siteConfig.siteName || 'SwariBet');
  const [logoUrl, setLogoUrl] = useState(siteConfig.logoUrl || '');
  const [faviconUrl, setFaviconUrl] = useState(siteConfig.faviconUrl || '');
  const [appLogoUrl, setAppLogoUrl] = useState(siteConfig.appLogoUrl || '');
  const [logoHistory, setLogoHistory] = useState<LogoHistoryEntry[]>(siteConfig.logoHistory || []);
  const [confirmDeleteLogoId, setConfirmDeleteLogoId] = useState<string | null>(null);
  const [libraryUrlDraft, setLibraryUrlDraft] = useState('');
  const [libraryLabelDraft, setLibraryLabelDraft] = useState('');
  const [logoPreviewErrors, setLogoPreviewErrors] = useState<{
    header?: string;
    favicon?: string;
    app?: string;
  }>({});
  const [openingAnimation, setOpeningAnimation] = useState<OpeningAnimationStyle>(
    siteConfig.openingAnimation || 'kinetic'
  );
  const [openingAnimationUrl, setOpeningAnimationUrl] = useState(
    siteConfig.openingAnimationUrl || ''
  );
  const [megaJackpotBgUrl, setMegaJackpotBgUrl] = useState(siteConfig.megaJackpotBgUrl || '');
  const [megaJackpotBgType, setMegaJackpotBgType] = useState<'image' | 'video'>(
    siteConfig.megaJackpotBgType === 'video' ? 'video' : 'image'
  );
  const [dailyJackpotBgUrl, setDailyJackpotBgUrl] = useState(siteConfig.dailyJackpotBgUrl || '');
  const [dailyJackpotBgType, setDailyJackpotBgType] = useState<'image' | 'video'>(
    siteConfig.dailyJackpotBgType === 'video' ? 'video' : 'image'
  );
  const [casinoBgUrl, setCasinoBgUrl] = useState(siteConfig.casinoBgUrl || '');
  const [casinoBgType, setCasinoBgType] = useState<'image' | 'video'>(
    siteConfig.casinoBgType === 'video' ? 'video' : 'image'
  );
  const [virtualsBgUrl, setVirtualsBgUrl] = useState(siteConfig.virtualsBgUrl || '');
  const [virtualsBgType, setVirtualsBgType] = useState<'image' | 'video'>(
    siteConfig.virtualsBgType === 'video' ? 'video' : 'image'
  );
  const [casinoGameImages, setCasinoGameImages] = useState<Record<string, string>>(
    siteConfig.casinoGameImages || {}
  );
  const [megaJackpotPrize, setMegaJackpotPrize] = useState<string>(
    String(siteConfig.megaJackpotPrize || 50000000)
  );
  const [megaJackpotStake, setMegaJackpotStake] = useState<string>(
    String(siteConfig.megaJackpotStake || 99)
  );
  const [dailyJackpotPrize, setDailyJackpotPrize] = useState<string>(
    String(siteConfig.dailyJackpotPrize || 2500000)
  );
  const [dailyJackpotStake, setDailyJackpotStake] = useState<string>(
    String(siteConfig.dailyJackpotStake || 50)
  );
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifUrl, setNotifUrl] = useState('/jackpot');
  const [notifVariant, setNotifVariant] = useState<'alert' | 'deposit' | 'default'>('alert');
  const [notifPlaySound, setNotifPlaySound] = useState(true);
  const [aiNotifPrompt, setAiNotifPrompt] = useState('');
  const [aiNotifTone, setAiNotifTone] = useState<'exciting' | 'urgent' | 'friendly' | 'info'>('exciting');
  const [aiNotifBusy, setAiNotifBusy] = useState(false);
  const [sentNotifications, setSentNotifications] = useState<NotificationMessageItem[]>([]);
  const [deviceNotifPerm, setDeviceNotifPerm] = useState<string>(() =>
    getNotificationPermissionState()
  );

  const loadSentNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications/recent', { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (data?.ok && Array.isArray(data.notifications)) {
        setSentNotifications(data.notifications as NotificationMessageItem[]);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    if (tab === 'notifications') {
      void loadSentNotifications();
    }
  }, [tab, loadSentNotifications]);
  const [deviceSoundOn, setDeviceSoundOn] = useState<boolean>(() => isNotificationSoundEnabled());
  const [selectedCasinoGameId, setSelectedCasinoGameId] = useState<string>(
    CASINO_GAMES[0]?.id || 'aviator'
  );

  // Slideshow poster state
  const [slideKicker, setSlideKicker] = useState('Featured Promo');
  const [slideTitle, setSlideTitle] = useState('');
  const [slideSubtitle, setSlideSubtitle] = useState('');
  const [slideImageUrl, setSlideImageUrl] = useState('');
  const [slideMediaType, setSlideMediaType] = useState<'image' | 'video'>('image');
  const [slideCtaLabel, setSlideCtaLabel] = useState('Play Now');
  const [slideTarget, setSlideTarget] = useState('sports');

  // Advert poster state
  const [advBadge, setAdvBadge] = useState('Hot Promo');
  const [advTitle, setAdvTitle] = useState('');
  const [advSubtitle, setAdvSubtitle] = useState('');
  const [advImageUrl, setAdvImageUrl] = useState('');
  const [advMediaType, setAdvMediaType] = useState<'image' | 'video'>('image');
  const [advCtaLabel, setAdvCtaLabel] = useState('Claim Now');
  const [advTarget, setAdvTarget] = useState('casino');

  // Flash advert state
  const [flashTitle, setFlashTitle] = useState('');
  const [flashMessage, setFlashMessage] = useState('');
  const [flashImageUrl, setFlashImageUrl] = useState('');
  const [flashMediaType, setFlashMediaType] = useState<'image' | 'video'>('image');
  const [flashCtaLabel, setFlashCtaLabel] = useState('Play Now');
  const [flashTarget, setFlashTarget] = useState('jackpots');
  const [flashDuration, setFlashDuration] = useState(3);
  const [flashRepeat, setFlashRepeat] = useState(18000);

  // Players Monitor state
  const [players, setPlayers] = useState<MonitoredPlayerRecord[]>([]);
  const [playerStats, setPlayerStats] = useState({
    totalBalances: 0,
    totalRealBalances: 0,
    totalFakeBalances: 0,
    totalDeposited: 0,
    totalWithdrawn: 0,
    totalOpenBets: 0,
  });
  const [playersLoading, setPlayersLoading] = useState(false);
  const [playerQuery, setPlayerQuery] = useState('');
  const [playerSources, setPlayerSources] = useState<{
    firestoreUsers: number;
    firestoreSummaries: number;
    authUsers: number;
    localMonitor: number;
    credentialSource: string;
  } | null>(null);
  const [playerSyncWarning, setPlayerSyncWarning] = useState<string | null>(null);
  const [adminPayouts, setAdminPayouts] = useState<ServerAdminPayoutRow[]>([]);
  const [creditModalPlayer, setCreditModalPlayer] = useState<MonitoredPlayerRecord | null>(null);
  const [payoutModalPlayer, setPayoutModalPlayer] = useState<MonitoredPlayerRecord | null>(null);
  const [withdrawModalPlayer, setWithdrawModalPlayer] = useState<MonitoredPlayerRecord | null>(null);
  const [resetPasswordPlayer, setResetPasswordPlayer] = useState<MonitoredPlayerRecord | null>(null);
  const [deleteUserPlayer, setDeleteUserPlayer] = useState<MonitoredPlayerRecord | null>(null);
  const [financeRefreshTick, setFinanceRefreshTick] = useState(0);
  const [resettingZeroMode, setResettingZeroMode] = useState<'unfunded' | 'all' | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  // Support Inbox state
  const [threads, setThreads] = useState<SupportThreadRecord[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(false);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // All-Countries Deposit Accounts & Manual Deposit Requests state
  const [depositAccounts, setDepositAccounts] = useState<AdminDepositAccount[]>([]);
  const [manualDeposits, setManualDeposits] = useState<ManualDepositRequest[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);

  // Firebase Control state
  const [fbStatus, setFbStatus] = useState<{
    primary?: { projectId?: string; databaseId: string; status: string; message?: string };
  } | null>(null);
  const [fbDiag, setFbDiag] = useState<{
    checkedAtIso: string;
    readOnly: boolean;
    credentialSource: string;
    primary?: {
      role: string;
      appName?: string;
      projectId: string;
      databaseId: string;
      sdk: string;
      credentialSource: string;
      status: string;
      code?: string | number | null;
      details?: string;
      message?: string;
      docExists?: boolean;
      latencyMs: number;
    };
  } | null>(null);
  const [fbDiagLoading, setFbDiagLoading] = useState(false);
  const [fbLoading, setFbLoading] = useState(false);
  const [fbSyncMsg, setFbSyncMsg] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);
  const [accCountryCode, setAccCountryCode] = useState('KE');
  const [accCurrency, setAccCurrency] = useState('KES');
  const [accMethodType, setAccMethodType] = useState<DepositAccountMethodType>('mobile_money');
  const [accProviderLabel, setAccProviderLabel] = useState('');
  const [accAccountName, setAccAccountName] = useState('');
  const [accAccountNumber, setAccAccountNumber] = useState('');
  const [accBankOrNetwork, setAccBankOrNetwork] = useState('');
  const [accInstructions, setAccInstructions] = useState('');
  const [accMinAmount, setAccMinAmount] = useState('50');
  const [accMaxAmount, setAccMaxAmount] = useState('250000');

  // AI Auto-Detect Real API Settings state (inside Custom Gateway tab)
  const [aiQuery, setAiQuery] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<{
    label: string;
    baseUrl: string;
    authType: string;
    depositPath: string;
    withdrawPath: string;
    quotePath: string;
    webhookHint: string;
    docsUrl: string;
    notes: string;
    sources: Array<{ title: string; url: string }>;
  } | null>(null);

  useEffect(() => {
    setSiteName(siteConfig.siteName || 'SwariBet');
    setLogoUrl(siteConfig.logoUrl || '');
    setFaviconUrl(siteConfig.faviconUrl || '');
    setAppLogoUrl(siteConfig.appLogoUrl || '');
    setLogoHistory(Array.isArray(siteConfig.logoHistory) ? siteConfig.logoHistory : []);
    setOpeningAnimation(siteConfig.openingAnimation || 'kinetic');
    setOpeningAnimationUrl(siteConfig.openingAnimationUrl || '');
    setMegaJackpotBgUrl(siteConfig.megaJackpotBgUrl || '');
    setMegaJackpotBgType(siteConfig.megaJackpotBgType === 'video' ? 'video' : 'image');
    setDailyJackpotBgUrl(siteConfig.dailyJackpotBgUrl || '');
    setDailyJackpotBgType(siteConfig.dailyJackpotBgType === 'video' ? 'video' : 'image');
    setCasinoBgUrl(siteConfig.casinoBgUrl || '');
    setCasinoBgType(siteConfig.casinoBgType === 'video' ? 'video' : 'image');
    setVirtualsBgUrl(siteConfig.virtualsBgUrl || '');
    setVirtualsBgType(siteConfig.virtualsBgType === 'video' ? 'video' : 'image');
    setCasinoGameImages(siteConfig.casinoGameImages || {});
    setMegaJackpotPrize(String(siteConfig.megaJackpotPrize || 50000000));
    setMegaJackpotStake(String(siteConfig.megaJackpotStake || 99));
    setDailyJackpotPrize(String(siteConfig.dailyJackpotPrize || 2500000));
    setDailyJackpotStake(String(siteConfig.dailyJackpotStake || 50));
  }, [
    siteConfig.siteName,
    siteConfig.logoUrl,
    siteConfig.faviconUrl,
    siteConfig.appLogoUrl,
    siteConfig.logoHistory,
    siteConfig.openingAnimation,
    siteConfig.openingAnimationUrl,
    siteConfig.megaJackpotBgUrl,
    siteConfig.megaJackpotBgType,
    siteConfig.dailyJackpotBgUrl,
    siteConfig.dailyJackpotBgType,
    siteConfig.casinoBgUrl,
    siteConfig.casinoBgType,
    siteConfig.virtualsBgUrl,
    siteConfig.virtualsBgType,
    siteConfig.casinoGameImages,
    siteConfig.megaJackpotPrize,
    siteConfig.megaJackpotStake,
    siteConfig.dailyJackpotPrize,
    siteConfig.dailyJackpotStake,
  ]);

  useEffect(() => {
    setPaymentForm(adminIntegrations.payment);
    setSportsForm(adminIntegrations.sports);
  }, [adminIntegrations]);

  useEffect(() => {
    setLogoPreviewErrors((prev) => (prev.header ? { ...prev, header: undefined } : prev));
  }, [logoUrl]);

  useEffect(() => {
    setLogoPreviewErrors((prev) => (prev.favicon ? { ...prev, favicon: undefined } : prev));
  }, [faviconUrl]);

  useEffect(() => {
    setLogoPreviewErrors((prev) => (prev.app ? { ...prev, app: undefined } : prev));
  }, [appLogoUrl, logoUrl]);

  const fetchAdminPayouts = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const res = await fetch('/api/admin/payouts', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return;
    const json = await safeParseJson<{ ok?: boolean; payouts?: ServerAdminPayoutRow[] }>(res);
    if (json?.ok && Array.isArray(json.payouts)) {
      setAdminPayouts(json.payouts);
    }
  }, []);

  const fetchServerPlayers = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const res = await fetch('/api/admin/players', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return;
    const json = await safeParseJson<{
      ok?: boolean;
      players?: MonitoredPlayerRecord[];
      totalBalances?: number;
      totalRealBalances?: number;
      totalFakeBalances?: number;
      totalOpenBets?: number;
      sources?: {
        firestoreUsers: number;
        firestoreSummaries: number;
        authUsers: number;
        localMonitor: number;
        credentialSource: string;
      };
    }>(res);
    if (json?.sources) {
      setPlayerSources(json.sources);
      if (json.sources.credentialSource === 'none') {
        setPlayerSyncWarning(
          'Server Firebase Admin credentials are not loaded on this host. Add FIREBASE_SERVICE_ACCOUNT_JSON in Admin → Firebase Server Keys or server environment variables to sync all players.'
        );
      } else {
        setPlayerSyncWarning(null);
      }
    }
    if (json?.ok && Array.isArray(json.players)) {
      const list = json.players;
      setPlayers(list);
      setPlayerStats({
        totalBalances: Number(json.totalBalances) || 0,
        totalRealBalances:
          Number(json.totalRealBalances) ||
          list.reduce((sum, p) => sum + (p.realBalance ?? p.balance ?? 0), 0),
        totalFakeBalances:
          Number(json.totalFakeBalances) ||
          list.reduce((sum, p) => sum + (p.fakeBalance ?? 0), 0),
        totalDeposited: list.reduce((sum, p) => sum + (p.totalDeposited || 0), 0),
        totalWithdrawn: list.reduce((sum, p) => sum + (p.totalWithdrawn || 0), 0),
        totalOpenBets: Number(json.totalOpenBets) || 0,
      });
    }
  }, []);

  const fetchServerThreads = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const res = await fetch('/api/admin/support/threads', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const json = await safeParseJson<{
      ok?: boolean;
      threads?: SupportThreadRecord[];
    }>(res);
    if (json?.ok && Array.isArray(json.threads)) {
      setThreads(json.threads);
      setSelectedThreadId((prev) => prev || (json.threads?.[0]?.threadId ?? null));
    }
  }, []);

  const fetchPlayers = useCallback(async () => {
    setPlayersLoading(true);
    try {
      // Always refresh server-authoritative Real/Fake wallet ledger & payout history
      await Promise.allSettled([fetchServerPlayers(), fetchAdminPayouts()]);
      const [summaryRes, usersRes] = await Promise.allSettled([
        getDocs(query(collection(db, 'playerSummaries'), orderBy('updatedAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'users'), limit(200))),
      ]);
      const fsList: MonitoredPlayerRecord[] =
        summaryRes.status === 'fulfilled'
          ? summaryRes.value.docs.map((d) => {
              const raw = (d.data() || {}) as Record<string, unknown>;
              const bal = Math.max(0, Number(raw.balance) || 0);
              const fake = Math.max(0, Math.min(bal, Number(raw.fakeBalance) || 0));
              const real =
                raw.realBalance !== undefined && Number.isFinite(Number(raw.realBalance))
                  ? Math.max(0, Math.min(bal, Number(raw.realBalance)))
                  : Math.max(0, Number((bal - fake).toFixed(2)));
              return {
                ...(raw as Partial<MonitoredPlayerRecord>),
                uid: String(raw.uid || d.id),
                displayName: String(raw.displayName || 'SwariBet Player'),
                email: raw.email ? String(raw.email) : undefined,
                phoneNumber: String(raw.phoneNumber || ''),
                balance: bal,
                realBalance: real,
                fakeBalance: fake,
                openBetsCount: Math.max(0, Number(raw.openBetsCount) || 0),
                totalBetsCount: Math.max(0, Number(raw.totalBetsCount) || 0),
                totalStaked: Math.max(0, Number(raw.totalStaked) || 0),
                totalDeposited: Math.max(0, Number(raw.totalDeposited) || 0),
                totalWithdrawn: Math.max(0, Number(raw.totalWithdrawn) || 0),
                recentBets: Array.isArray(raw.recentBets)
                  ? (raw.recentBets as MonitoredPlayerRecord['recentBets'])
                  : [],
                updatedAtIso: typeof raw.updatedAtIso === 'string' ? raw.updatedAtIso : '',
              } as MonitoredPlayerRecord;
            })
          : [];
      const userList: MonitoredPlayerRecord[] =
        usersRes.status === 'fulfilled'
          ? usersRes.value.docs
              .map((d) => {
                const raw = d.data() as Record<string, unknown>;
                const role = String(raw.role || '').toLowerCase();
                const email = raw.email ? String(raw.email) : undefined;
                if (role === 'admin') return null;
                const bal = Math.max(0, Number(raw.balance) || 0);
                const fake = Math.max(0, Math.min(bal, Number(raw.fakeBalance) || 0));
                const real =
                  raw.realBalance !== undefined && Number.isFinite(Number(raw.realBalance))
                    ? Math.max(0, Math.min(bal, Number(raw.realBalance)))
                    : Math.max(0, Number((bal - fake).toFixed(2)));
                const updatedAtVal = raw.updatedAt as { toDate?: () => Date } | undefined;
                return {
                  uid: String(raw.uid || d.id),
                  displayName: String(raw.displayName || 'SwariBet Player'),
                  email,
                  phoneNumber: String(raw.phoneNumber || ''),
                  balance: bal,
                  realBalance: real,
                  fakeBalance: fake,
                  openBetsCount: 0,
                  totalBetsCount: 0,
                  totalStaked: 0,
                  totalDeposited: 0,
                  totalWithdrawn: 0,
                  recentBets: [],
                  updatedAtIso:
                    updatedAtVal && typeof updatedAtVal.toDate === 'function'
                      ? updatedAtVal.toDate().toISOString()
                      : '',
                } as MonitoredPlayerRecord;
              })
              .filter((u): u is MonitoredPlayerRecord => u !== null)
          : [];
      if (summaryRes.status === 'rejected' && !isDegradableFirestoreError(summaryRes.reason)) {
        handleFirestoreError(summaryRes.reason, OperationType.LIST, 'playerSummaries');
      }
      if (usersRes.status === 'rejected' && !isDegradableFirestoreError(usersRes.reason)) {
        handleFirestoreError(usersRes.reason, OperationType.LIST, 'users');
      }
      if (summaryRes.status === 'rejected' || usersRes.status === 'rejected') {
        setPlayerSyncWarning((prev) =>
          prev ||
          `Direct browser Firestore read was blocked by security rules for project "${FIREBASE_PROJECTS.authProjectId}". Make sure you are signed in as a verified admin and rules are deployed.`
        );
      }
      setPlayers((prev) => {
        const merged = new Map<string, MonitoredPlayerRecord>();
        for (const u of userList) {
          if (u.uid) merged.set(u.uid, u);
        }
        for (const p of fsList) {
          if (!p.uid) continue;
          const base = merged.get(p.uid);
          const pMs = Date.parse(p.updatedAtIso || '1970-01-01') || 0;
          const baseMs = Date.parse(base?.updatedAtIso || '1970-01-01') || 0;
          // CRITICAL: KSh 0.00 is a valid spent balance — NEVER resurrect an older non-zero balance over a newer 0!
          const useBaseBal = Boolean(base && baseMs > pMs);
          const chosenBal = Math.max(0, Number(useBaseBal ? base!.balance : p.balance) || 0);
          const chosenFake = Math.max(
            0,
            Math.min(chosenBal, Number(useBaseBal ? base?.fakeBalance : p.fakeBalance) || 0)
          );
          const chosenReal = Math.max(0, Number((chosenBal - chosenFake).toFixed(2)));
          merged.set(p.uid, {
            ...(base || {}),
            ...p,
            balance: chosenBal,
            realBalance: chosenReal,
            fakeBalance: chosenFake,
            openBetsCount: Number(p.openBetsCount ?? base?.openBetsCount) || 0,
            totalBetsCount: Number(p.totalBetsCount ?? base?.totalBetsCount) || 0,
            totalStaked: Number(p.totalStaked ?? base?.totalStaked) || 0,
            totalDeposited: Number(p.totalDeposited ?? base?.totalDeposited) || 0,
            totalWithdrawn: Number(p.totalWithdrawn ?? base?.totalWithdrawn) || 0,
            recentBets: Array.isArray(p.recentBets)
              ? p.recentBets
              : Array.isArray(base?.recentBets)
              ? base.recentBets
              : [],
            updatedAtIso: useBaseBal ? base!.updatedAtIso : (p.updatedAtIso || base?.updatedAtIso || ''),
            email: p.email || base?.email,
            phoneNumber: p.phoneNumber || base?.phoneNumber || '',
            displayName:
              p.displayName && p.displayName !== 'SwariBet Player'
                ? p.displayName
                : base?.displayName || p.displayName || 'SwariBet Player',
          });
        }
        for (const sp of prev) {
          const existing = merged.get(sp.uid);
          if (existing) {
            const spMs = Date.parse(sp.updatedAtIso || '1970-01-01') || 0;
            const exMs = Date.parse(existing.updatedAtIso || '1970-01-01') || 0;
            // Authoritative server wallet record (from fetchServerPlayers) wins whenever its timestamp is >= Firestore's
            const preferPrev = spMs >= exMs;
            const chosenBal = Math.max(0, Number(preferPrev ? sp.balance : existing.balance) || 0);
            const chosenFake = Math.max(
              0,
              Math.min(chosenBal, Number(preferPrev ? sp.fakeBalance : existing.fakeBalance) || 0)
            );
            const chosenReal = Math.max(0, Number((chosenBal - chosenFake).toFixed(2)));
            merged.set(sp.uid, {
              ...existing,
              balance: chosenBal,
              realBalance: chosenReal,
              fakeBalance: chosenFake,
              updatedAtIso: preferPrev ? sp.updatedAtIso : existing.updatedAtIso,
              openBetsCount: preferPrev ? (sp.openBetsCount || 0) : (existing.openBetsCount || 0),
              totalBetsCount: Math.max(existing.totalBetsCount || 0, sp.totalBetsCount || 0),
              totalStaked: Math.max(existing.totalStaked || 0, sp.totalStaked || 0),
              totalDeposited: Math.max(sp.totalDeposited || 0, existing.totalDeposited || 0),
              totalWithdrawn: Math.max(sp.totalWithdrawn || 0, existing.totalWithdrawn || 0),
              email: sp.email || existing.email,
              displayName:
                sp.displayName && sp.displayName !== 'SwariBet Player'
                  ? sp.displayName
                  : existing.displayName,
              phoneNumber: sp.phoneNumber || existing.phoneNumber,
            });
          } else {
            merged.set(sp.uid, sp);
          }
        }
        const combined = Array.from(merged.values()).sort((a, b) =>
          (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '')
        );
        setPlayerStats({
          totalBalances: combined.reduce((sum, p) => sum + (p.balance || 0), 0),
          totalRealBalances: combined.reduce((sum, p) => sum + (p.realBalance ?? p.balance ?? 0), 0),
          totalFakeBalances: combined.reduce((sum, p) => sum + (p.fakeBalance ?? 0), 0),
          totalDeposited: combined.reduce((sum, p) => sum + (p.totalDeposited || 0), 0),
          totalWithdrawn: combined.reduce((sum, p) => sum + (p.totalWithdrawn || 0), 0),
          totalOpenBets: combined.reduce((sum, p) => sum + (p.openBetsCount || 0), 0),
        });
        return combined;
      });
    } catch (error) {
      if (!isDegradableFirestoreError(error)) {
        handleFirestoreError(error, OperationType.LIST, 'playerSummaries');
      }
    } finally {
      setPlayersLoading(false);
    }
  }, [fetchServerPlayers, fetchAdminPayouts]);

  const handleResetWalletsZero = useCallback(
    async (mode: 'unfunded' | 'all') => {
      if (!auth.currentUser) return;
      setResettingZeroMode(mode);
      setConfirmResetAll(false);
      setStatusMsg(null);
      try {
        const token = await auth.currentUser.getIdToken();
        const res = await fetch('/api/admin/wallets/reset-zero', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            mode,
            reason:
              mode === 'all'
                ? 'Admin reset all player balances to KES 0.00 until deposit'
                : 'Admin zeroed all unfunded player accounts to KES 0.00',
          }),
        });
        const json = await safeParseJson<{
          ok?: boolean;
          message?: string;
          error?: string;
        }>(res);
        if (!res.ok || !json?.ok) {
          setStatusMsg({
            ok: false,
            text: json?.error || 'Could not reset player balances.',
          });
          return;
        }
        setStatusMsg({
          ok: true,
          text: json.message || 'Accounts reset to KES 0.00.',
        });
        setFinanceRefreshTick((n) => n + 1);
        await fetchPlayers();
      } catch {
        setStatusMsg({
          ok: false,
          text: 'Network error while resetting player balances.',
        });
      } finally {
        setResettingZeroMode(null);
      }
    },
    [fetchPlayers]
  );

  const fetchSupportThreads = useCallback(async () => {
    setThreadsLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'supportThreads'), orderBy('updatedAt', 'desc'), limit(50))
      );
      const list = snap.docs
        .map((d) => d.data() as SupportThreadRecord)
        .filter((t) => Array.isArray(t.messages) && t.messages.some((m) => m.channel === 'admin'));
      setThreads(list);
      if (list.length > 0 && !selectedThreadId) {
        setSelectedThreadId(list[0].threadId);
      }
    } catch (error) {
      if (isDegradableFirestoreError(error)) {
        await fetchServerThreads().catch(() => {});
      } else {
        handleFirestoreError(error, OperationType.LIST, 'supportThreads');
      }
    } finally {
      setThreadsLoading(false);
    }
  }, [selectedThreadId, fetchServerThreads]);

  useEffect(() => {
    if (tab !== 'players') return;
    setPlayersLoading(true);
    void Promise.allSettled([fetchServerPlayers(), fetchAdminPayouts()]).finally(() =>
      setPlayersLoading(false)
    );
    const unsub = onSnapshot(
      query(collection(db, 'playerSummaries'), orderBy('updatedAt', 'desc'), limit(100)),
      (snap) => {
        const fsList: MonitoredPlayerRecord[] = snap.docs.map((d) => {
          const raw = (d.data() || {}) as Record<string, unknown>;
          const bal = Math.max(0, Number(raw.balance) || 0);
          const fake = Math.max(0, Math.min(bal, Number(raw.fakeBalance) || 0));
          const real =
            raw.realBalance !== undefined && Number.isFinite(Number(raw.realBalance))
              ? Math.max(0, Math.min(bal, Number(raw.realBalance)))
              : Math.max(0, Number((bal - fake).toFixed(2)));
          return {
            ...(raw as Partial<MonitoredPlayerRecord>),
            uid: String(raw.uid || d.id),
            displayName: String(raw.displayName || 'SwariBet Player'),
            email: raw.email ? String(raw.email) : undefined,
            phoneNumber: String(raw.phoneNumber || ''),
            balance: bal,
            realBalance: real,
            fakeBalance: fake,
            openBetsCount: Math.max(0, Number(raw.openBetsCount) || 0),
            totalBetsCount: Math.max(0, Number(raw.totalBetsCount) || 0),
            totalStaked: Math.max(0, Number(raw.totalStaked) || 0),
            totalDeposited: Math.max(0, Number(raw.totalDeposited) || 0),
            totalWithdrawn: Math.max(0, Number(raw.totalWithdrawn) || 0),
            recentBets: Array.isArray(raw.recentBets)
              ? (raw.recentBets as MonitoredPlayerRecord['recentBets'])
              : [],
            updatedAtIso: typeof raw.updatedAtIso === 'string' ? raw.updatedAtIso : '',
          } as MonitoredPlayerRecord;
        });
        setPlayers((prev) => {
          const merged = new Map<string, MonitoredPlayerRecord>();
          for (const p of fsList) merged.set(p.uid, p);
          for (const sp of prev) {
            const existing = merged.get(sp.uid);
            if (existing) {
              const spMs = Date.parse(sp.updatedAtIso || '1970-01-01') || 0;
              const exMs = Date.parse(existing.updatedAtIso || '1970-01-01') || 0;
              const preferPrev = spMs >= exMs;
              const chosenBal = Math.max(0, Number(preferPrev ? sp.balance : existing.balance) || 0);
              const chosenFake = Math.max(
                0,
                Math.min(chosenBal, Number(preferPrev ? sp.fakeBalance : existing.fakeBalance) || 0)
              );
              const chosenReal = Math.max(0, Number((chosenBal - chosenFake).toFixed(2)));
              merged.set(sp.uid, {
                ...existing,
                balance: chosenBal,
                realBalance: chosenReal,
                fakeBalance: chosenFake,
                updatedAtIso: preferPrev ? sp.updatedAtIso : existing.updatedAtIso,
                openBetsCount: Number(preferPrev ? sp.openBetsCount : existing.openBetsCount) || 0,
                totalBetsCount: Math.max(existing.totalBetsCount || 0, sp.totalBetsCount || 0),
                totalStaked: Math.max(existing.totalStaked || 0, sp.totalStaked || 0),
                totalDeposited: Math.max(sp.totalDeposited || 0, existing.totalDeposited || 0),
                totalWithdrawn: Math.max(sp.totalWithdrawn || 0, existing.totalWithdrawn || 0),
                recentBets:
                  Array.isArray(existing.recentBets) && existing.recentBets.length > 0
                    ? existing.recentBets
                    : Array.isArray(sp.recentBets)
                    ? sp.recentBets
                    : [],
                email: sp.email || existing.email,
                displayName: sp.displayName && sp.displayName !== 'SwariBet Player' ? sp.displayName : existing.displayName,
                phoneNumber: sp.phoneNumber || existing.phoneNumber,
              });
            } else {
              merged.set(sp.uid, sp);
            }
          }
          const combined = Array.from(merged.values()).sort((a, b) =>
            (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '')
          );
          setPlayerStats({
            totalBalances: combined.reduce((sum, p) => sum + (p.balance || 0), 0),
            totalRealBalances: combined.reduce((sum, p) => sum + (p.realBalance ?? p.balance ?? 0), 0),
            totalFakeBalances: combined.reduce((sum, p) => sum + (p.fakeBalance ?? 0), 0),
            totalDeposited: combined.reduce((sum, p) => sum + (p.totalDeposited || 0), 0),
            totalWithdrawn: combined.reduce((sum, p) => sum + (p.totalWithdrawn || 0), 0),
            totalOpenBets: combined.reduce((sum, p) => sum + (p.openBetsCount || 0), 0),
          });
          return combined;
        });
        setPlayersLoading(false);
      },
      (error) => {
        if (isDegradableFirestoreError(error)) {
          void fetchServerPlayers().finally(() => setPlayersLoading(false));
          return;
        }
        setPlayersLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'playerSummaries');
      }
    );
    return () => unsub();
  }, [tab, fetchServerPlayers, fetchAdminPayouts]);

  useEffect(() => {
    if (tab !== 'support') return;
    setThreadsLoading(true);
    const unsub = onSnapshot(
      query(collection(db, 'supportThreads'), orderBy('updatedAt', 'desc'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as SupportThreadRecord)
          .filter((t) => Array.isArray(t.messages) && t.messages.some((m) => m.channel === 'admin'));
        setThreads(list);
        setSelectedThreadId((prev) => prev || (list[0]?.threadId ?? null));
        setThreadsLoading(false);
      },
      (error) => {
        if (isDegradableFirestoreError(error)) {
          void fetchServerThreads().finally(() => setThreadsLoading(false));
          return;
        }
        setThreadsLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'supportThreads');
      }
    );
    return () => unsub();
  }, [tab, fetchServerThreads]);

  const handleCopyPosterLink = async (posterId: string) => {
    const url = `${window.location.origin}/?poster=${encodeURIComponent(posterId)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url).catch(() => {});
    }
    setCopiedId(posterId);
    window.setTimeout(() => setCopiedId((prev) => (prev === posterId ? null : prev)), 2000);
  };

  const extractUploadAsset = (
    state: unknown,
    imageOnly = false
  ): { url: string; mediaType: 'image' | 'video' } | null => {
    const entries = (state as {
      successEntries?: Array<{
        uuid?: string;
        cdnUrl?: string;
        name?: string;
        mimeType?: string;
        size?: number;
        isImage?: boolean;
      }>;
    })?.successEntries;
    if (!Array.isArray(entries) || entries.length === 0) return null;

    const mapped = entries
      .filter((e) => typeof e?.uuid === 'string' && e.uuid.trim().length > 0)
      .map((e) => {
        const uuid = String(e.uuid).trim().toLowerCase();
        const mime = String(e.mimeType || '').toLowerCase();
        const name = String(e.name || '').toLowerCase();
        const detectedVideo =
          !imageOnly &&
          (mime.startsWith('video/') ||
            e.isImage === false ||
            /\.(mp4|webm|mov|m4v|avi)$/i.test(name));
        const rawDirectCdn =
          typeof e.cdnUrl === 'string' && e.cdnUrl.trim().length > 0 && !e.cdnUrl.includes('/adaptive_video')
            ? e.cdnUrl.trim()
            : `${UPLOADCARE_CDN}/${uuid}/`;
        const cdnUrl = detectedVideo
          ? rawDirectCdn
          : `${UPLOADCARE_CDN}/${uuid}/-/preview/1000x1000/`;
        return {
          uuid,
          cdnUrl,
          name: e.name,
          mimeType: e.mimeType,
          size: e.size,
          isVideo: detectedVideo,
          isImage: !detectedVideo,
        };
      });

    if (mapped.length === 0) return null;
    void onSaveUploads(mapped);
    return {
      url: mapped[0].cdnUrl,
      mediaType: mapped[0].isVideo ? 'video' : 'image',
    };
  };

  const persistBrandingNow = async (
    overrides: Partial<{
      siteName: string;
      logoUrl: string;
      faviconUrl: string;
      appLogoUrl: string;
      logoHistory: LogoHistoryEntry[];
      openingAnimation: OpeningAnimationStyle;
      openingAnimationUrl: string;
      megaJackpotBgUrl: string;
      megaJackpotBgType: 'image' | 'video';
      dailyJackpotBgUrl: string;
      dailyJackpotBgType: 'image' | 'video';
      casinoBgUrl: string;
      casinoBgType: 'image' | 'video';
      virtualsBgUrl: string;
      virtualsBgType: 'image' | 'video';
      casinoGameImages: Record<string, string>;
      megaJackpotPrize: number;
      megaJackpotStake: number;
      dailyJackpotPrize: number;
      dailyJackpotStake: number;
    }>,
    successText?: string
  ) => {
    setBusy(true);
    setStatusMsg(null);
    const nextLogoUrl = (overrides.logoUrl ?? logoUrl).trim();
    const nextFaviconUrl = (overrides.faviconUrl ?? faviconUrl).trim();
    const nextAppLogoUrl = (overrides.appLogoUrl ?? appLogoUrl).trim();
    const buildHistory = (): LogoHistoryEntry[] => {
      const base = overrides.logoHistory ?? logoHistory;
      const seenUrls = new Set<string>();
      const seenIds = new Set<string>();
      const out: LogoHistoryEntry[] = [];
      const hashUrl = (u: string) => {
        let h = 2166136261;
        for (let i = 0; i < u.length; i += 1) {
          h ^= u.charCodeAt(i);
          h = Math.imul(h, 16777619);
        }
        return (h >>> 0).toString(36);
      };
      const addItem = (urlRaw: string, idRaw?: string, labelRaw?: string, isoRaw?: string) => {
        const clean = String(urlRaw || '').trim();
        if (!clean || seenUrls.has(clean)) return;
        seenUrls.add(clean);
        const baseId = `logo_${hashUrl(clean)}`;
        const rawStr = typeof idRaw === 'string' ? idRaw.trim().slice(0, 64) : '';
        let id = !rawStr || rawStr === 'logo_w1000x1000' || seenIds.has(rawStr) ? baseId : rawStr;
        let suffix = 2;
        while (seenIds.has(id)) {
          id = `${baseId}_${suffix++}`;
        }
        seenIds.add(id);
        out.push({
          id,
          url: clean,
          ...(labelRaw ? { label: labelRaw } : {}),
          uploadedAtIso: isoRaw || new Date().toISOString(),
        });
      };
      for (const item of base) {
        addItem(item.url, item.id, item.label, item.uploadedAtIso);
      }
      addItem(nextLogoUrl, undefined, 'Header Logo');
      addItem(nextFaviconUrl, undefined, 'Browser Favicon');
      addItem(nextAppLogoUrl, undefined, 'App Icon');
      return out.slice(0, 40);
    };
    const nextLogoHistory = buildHistory();
    const nextMegaUrl = (overrides.megaJackpotBgUrl ?? megaJackpotBgUrl).trim();
    const nextDailyUrl = (overrides.dailyJackpotBgUrl ?? dailyJackpotBgUrl).trim();
    const nextCasinoUrl = (overrides.casinoBgUrl ?? casinoBgUrl).trim();
    const nextVirtualsUrl = (overrides.virtualsBgUrl ?? virtualsBgUrl).trim();
    const rawGamesMap = overrides.casinoGameImages ?? casinoGameImages;
    const nextCasinoGameImages: Record<string, string> = {};
    for (const [gid, urlVal] of Object.entries(rawGamesMap || {})) {
      const cleanUrl = String(urlVal || '').trim();
      if (gid && cleanUrl) nextCasinoGameImages[gid] = cleanUrl;
    }
    const nextMegaType = nextMegaUrl
      ? overrides.megaJackpotBgType ??
        (isVideoMedia(nextMegaUrl, megaJackpotBgType) ? 'video' : 'image')
      : 'image';
    const nextDailyType = nextDailyUrl
      ? overrides.dailyJackpotBgType ??
        (isVideoMedia(nextDailyUrl, dailyJackpotBgType) ? 'video' : 'image')
      : 'image';
    const nextCasinoType = nextCasinoUrl
      ? overrides.casinoBgType ??
        (isVideoMedia(nextCasinoUrl, casinoBgType) ? 'video' : 'image')
      : 'image';
    const nextVirtualsType = nextVirtualsUrl
      ? overrides.virtualsBgType ??
        (isVideoMedia(nextVirtualsUrl, virtualsBgType) ? 'video' : 'image')
      : 'image';

    setLogoHistory(nextLogoHistory);

    try {
      const res = await onSaveBranding({
        siteName: (overrides.siteName ?? siteName).trim() || 'SwariBet',
        logoUrl: nextLogoUrl,
        faviconUrl: nextFaviconUrl,
        appLogoUrl: nextAppLogoUrl,
        logoHistory: nextLogoHistory,
        openingAnimation: overrides.openingAnimation ?? openingAnimation,
        openingAnimationUrl: (overrides.openingAnimationUrl ?? openingAnimationUrl).trim(),
        megaJackpotBgUrl: nextMegaUrl,
        megaJackpotBgType: nextMegaType,
        dailyJackpotBgUrl: nextDailyUrl,
        dailyJackpotBgType: nextDailyType,
        casinoBgUrl: nextCasinoUrl,
        casinoBgType: nextCasinoType,
        virtualsBgUrl: nextVirtualsUrl,
        virtualsBgType: nextVirtualsType,
        casinoGameImages: nextCasinoGameImages,
        megaJackpotPrize: Math.max(100, Math.min(10_000_000_000, Math.round(Number(overrides.megaJackpotPrize ?? megaJackpotPrize) || 50_000_000))),
        megaJackpotStake: Math.max(1, Math.min(1_000_000, Number(Number(overrides.megaJackpotStake ?? megaJackpotStake).toFixed(2)) || 99)),
        dailyJackpotPrize: Math.max(100, Math.min(10_000_000_000, Math.round(Number(overrides.dailyJackpotPrize ?? dailyJackpotPrize) || 2_500_000))),
        dailyJackpotStake: Math.max(1, Math.min(1_000_000, Number(Number(overrides.dailyJackpotStake ?? dailyJackpotStake).toFixed(2)) || 50)),
      });
      setStatusMsg({
        ok: res.ok,
        text: res.ok
          ? successText || 'Branding, section backgrounds, and game covers saved permanently.'
          : res.error || 'Failed to save branding.',
      });
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error && err.message ? err.message : 'Failed to save branding.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBrandSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistBrandingNow({});
  };

  const handleAddSlideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const mType = isVideoMedia(slideImageUrl, slideMediaType) ? 'video' : 'image';
      const res = await onAddSlide({
        kicker: slideKicker.trim(),
        title: slideTitle.trim(),
        subtitle: slideSubtitle.trim(),
        imageUrl: slideImageUrl.trim(),
        mediaType: mType,
        ctaLabel: slideCtaLabel.trim() || 'Play Now',
        target: slideTarget,
      });
      if (res.ok) {
        setSlideTitle('');
        setSlideSubtitle('');
        setSlideImageUrl('');
        setSlideMediaType('image');
        setStatusMsg({ ok: true, text: 'Slideshow poster published to the homepage hero.' });
      } else {
        setStatusMsg({ ok: false, text: res.error || 'Failed to publish slideshow poster.' });
      }
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error && err.message ? err.message : 'Failed to publish slideshow poster.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddAdvertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const mType = isVideoMedia(advImageUrl, advMediaType) ? 'video' : 'image';
      const res = await onAddAdvert({
        badge: advBadge.trim(),
        title: advTitle.trim(),
        subtitle: advSubtitle.trim(),
        imageUrl: advImageUrl.trim(),
        mediaType: mType,
        ctaLabel: advCtaLabel.trim() || 'Play Now',
        target: advTarget,
      });
      if (res.ok) {
        setAdvTitle('');
        setAdvSubtitle('');
        setAdvImageUrl('');
        setAdvMediaType('image');
        setStatusMsg({ ok: true, text: 'Advert poster published to the sportsbook feed.' });
      } else {
        setStatusMsg({ ok: false, text: res.error || 'Failed to publish advert poster.' });
      }
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error && err.message ? err.message : 'Failed to publish advert poster.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddFlashSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const mType = isVideoMedia(flashImageUrl, flashMediaType) ? 'video' : 'image';
      const res = await onAddFlashAdvert({
        title: flashTitle.trim(),
        message: flashMessage.trim(),
        imageUrl: flashImageUrl.trim(),
        mediaType: flashImageUrl.trim() ? mType : undefined,
        ctaLabel: flashCtaLabel.trim() || 'Check Offer',
        target: flashTarget,
        durationSeconds: flashDuration,
        repeatSeconds: flashRepeat,
      });
      if (res.ok) {
        setFlashTitle('');
        setFlashMessage('');
        setFlashImageUrl('');
        setFlashMediaType('image');
        setStatusMsg({
          ok: true,
          text: `Flash advert activated (displays ${Math.max(3, Math.min(30, flashDuration))}s, repeats every ${Math.max(15, Math.min(86400, flashRepeat))}s).`,
        });
      } else {
        setStatusMsg({ ok: false, text: res.error || 'Failed to add flash advert.' });
      }
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error && err.message ? err.message : 'Failed to add flash advert.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleActivateAllFlash = async () => {
    const paused = siteConfig.flashAdverts.filter((f) => !f.active);
    if (paused.length === 0) return;
    setBusy(true);
    try {
      for (const f of paused) {
        await onToggleFlashAdvert(f.id, true);
      }
      setStatusMsg({ ok: true, text: `Activated ${paused.length} flash advert(s) live on screen.` });
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error && err.message ? err.message : 'Failed to activate flash adverts.',
      });
    } finally {
      setBusy(false);
    }
  };

  const sanitizePaymentMapForSave = (src = paymentForm) => {
    const cleanGateway = (id: PaymentProviderId): PaymentGatewayConfig => {
      const g = src.gateways[id] || adminIntegrations.payment.gateways[id];
      const paybillCode = String(g.paybillCode || '').trim();
      const tillCode = String(g.tillCode || '').trim();
      const defaultMerchantType: 'paybill' | 'till' =
        g.defaultMerchantType === 'till' ? 'till' : 'paybill';
      const resolvedMerchantCode =
        id === 'sasapay'
          ? (defaultMerchantType === 'till'
              ? tillCode || paybillCode
              : paybillCode || tillCode) || g.merchantCode.trim()
          : g.merchantCode.trim();
      return {
        ...g,
        provider: id,
        label: g.label.trim() || id.toUpperCase(),
        baseUrl: g.baseUrl.trim(),
        apiKey: g.apiKey.trim(),
        secretKey: g.secretKey.trim(),
        webhookSecret: g.webhookSecret.trim(),
        merchantCode: resolvedMerchantCode,
        ...(id === 'sasapay'
          ? {
              paybillCode,
              tillCode,
              defaultMerchantType,
            }
          : {}),
        callbackUrl: g.callbackUrl.trim(),
        ipnUrl: g.ipnUrl.trim(),
        shortcode: g.shortcode.trim(),
        passkey: g.passkey.trim(),
        initiatorName: g.initiatorName.trim(),
        securityCredential: g.securityCredential.trim(),
        depositPath:
          g.depositPath.trim() ||
          (g.provider === 'astropay' ? '/merchant/v1/deposit/init' : '/payments/request-payment/'),
        withdrawPath:
          g.withdrawPath.trim() ||
          (g.provider === 'astropay' ? '/merchant/v2/cashout/init' : '/payments/b2c/'),
        quotePath: g.quotePath.trim(),
      };
    };
    return {
      primaryProvider: src.primaryProvider,
      gateways: {
        sasapay: cleanGateway('sasapay'),
        astropay: cleanGateway('astropay'),
        paystack: cleanGateway('paystack'),
        daraja: cleanGateway('daraja'),
        custom: cleanGateway('custom'),
      },
    };
  };

  const buildSportsPayloadForSave = () => ({
    ...sportsForm,
    baseUrl: sportsForm.baseUrl.trim(),
    apiKey: sportsForm.apiKey.trim(),
    apiKeyHeader: sportsForm.apiKeyHeader.trim() || 'X-Api-Key',
    liveEndpoint: sportsForm.liveEndpoint.trim() || '/api/v1/{sport}/live',
    fixturesEndpoint:
      sportsForm.fixturesEndpoint.trim() || '/api/v1/fixtures?sport={sport}&date={date}&limit=500',
  });

  const handleSaveIntegrationsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await onSaveIntegrations({
        payment: sanitizePaymentMapForSave(),
        sports: buildSportsPayloadForSave(),
        updatedAtIso: new Date().toISOString(),
      });
      setStatusMsg({
        ok: res.ok,
        text: res.ok
          ? res.message || 'All payment gateways and sports API settings saved permanently.'
          : res.error || 'Failed to save API integrations.',
      });
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error && err.message ? err.message : 'Failed to save API integrations.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSingleGateway = async (providerId: PaymentProviderId) => {
    const current = paymentForm.gateways[providerId];
    const nextEnabled = !current.enabled;
    const nextPayment = {
      ...paymentForm,
      gateways: {
        ...paymentForm.gateways,
        [providerId]: {
          ...current,
          enabled: nextEnabled,
        },
      },
    };
    setPaymentForm(nextPayment);
    setTogglingGateway(providerId);
    setStatusMsg(null);
    try {
      const res = await onSaveIntegrations({
        payment: sanitizePaymentMapForSave(nextPayment),
        sports: buildSportsPayloadForSave(),
        updatedAtIso: new Date().toISOString(),
      });
      setStatusMsg({
        ok: res.ok,
        text: res.ok
          ? res.message || `${current.label} is now ${nextEnabled ? 'ACTIVE' : 'DEACTIVATED'}.`
          : res.error || `Could not update ${current.label} status.`,
      });
    } catch (err) {
      setStatusMsg({
        ok: false,
        text:
          err instanceof Error && err.message
            ? err.message
            : `Could not update ${current.label} status.`,
      });
    } finally {
      setTogglingGateway(null);
    }
  };

  const fetchOutboundIp = useCallback(async (forceRefresh = false) => {
    const token = await auth.currentUser?.getIdToken().catch(() => '');
    if (!token) {
      setOutboundIp('');
      setOutboundIpMeta(null);
      setOutboundIpError(
        'Administrator Google Sign-In session is required before querying the server outbound IP.'
      );
      return;
    }
    setOutboundIpLoading(true);
    setOutboundIpError('');
    try {
      const result = await detectServerOutboundIpApi(token, forceRefresh);
      setOutboundIpMeta(result);
      if (result.ok && isValidPublicIpLiteral(result.ip)) {
        setOutboundIp(result.ip);
        setOutboundIpError('');
      } else {
        setOutboundIp('');
        setOutboundIpError(
          result.errorText ||
            'Outbound server IP could not be verified from permitted HTTPS IP detection services.'
        );
      }
    } catch (err) {
      setOutboundIp('');
      setOutboundIpError(
        err instanceof Error && err.message
          ? `Network error detecting server outbound IP: ${err.message}`
          : 'Network error reaching the server outbound IP detection endpoint.'
      );
    } finally {
      setOutboundIpLoading(false);
    }
  }, []);

  useEffect(() => {
    if (
      tab === 'integrations' &&
      gatewayTab === 'sasapay' &&
      !outboundIpAttemptedRef.current
    ) {
      outboundIpAttemptedRef.current = true;
      void fetchOutboundIp(false);
    }
  }, [tab, gatewayTab, fetchOutboundIp]);

  const handleCopyOutboundIp = async () => {
    if (!outboundIp || !isValidPublicIpLiteral(outboundIp)) return;
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(outboundIp);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const el = document.createElement('textarea');
        el.value = outboundIp;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.left = '-9999px';
        document.body.appendChild(el);
        el.select();
        copied = document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setOutboundIpCopied(true);
      window.setTimeout(() => setOutboundIpCopied(false), 2000);
    }
  };

  const handleTestPaymentClick = async () => {
    setTestingPay(true);
    setStatusMsg(null);
    const activeGw = paymentForm.gateways[gatewayTab];
    const res = await onTestPaymentApi(activeGw);
    setTestingPay(false);
    if (res.outboundIp && isValidPublicIpLiteral(res.outboundIp)) {
      setOutboundIp(res.outboundIp);
      setOutboundIpError('');
    }
    if (res.ok && res.detectedEnvironment && res.detectedBaseUrl && gatewayTab === 'sasapay') {
      setPaymentForm((prev) => ({
        ...prev,
        gateways: {
          ...prev.gateways,
          [gatewayTab]: {
            ...prev.gateways[gatewayTab],
            environment: res.detectedEnvironment!,
            baseUrl: res.detectedBaseUrl!,
          },
        },
      }));
    }
    setStatusMsg({
      ok: res.ok,
      text: res.ok
        ? res.message || `${activeGw.label} API reachable.`
        : res.error || `${activeGw.label} API test failed.`,
    });
  };

  const fetchAdminDepositAccounts = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    setAccountsLoading(true);
    try {
      const res = await fetch('/api/admin/deposit-accounts', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await safeParseJson<{
          ok?: boolean;
          accounts?: AdminDepositAccount[];
          requests?: ManualDepositRequest[];
        }>(res);
        if (json?.ok) {
          if (Array.isArray(json.accounts)) setDepositAccounts(json.accounts);
          if (Array.isArray(json.requests)) setManualDeposits(json.requests);
        }
      }
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  const fetchFirebaseStatus = useCallback(async () => {
    if (!auth.currentUser) return;
    setFbLoading(true);
    setFbSyncMsg('');
    try {
      const sendGet = async (forceRefresh: boolean) => {
        const token = await auth.currentUser!.getIdToken(forceRefresh);
        return callFirebaseConfigApi<{
          ok?: boolean;
          error?: string;
          primary?: { projectId?: string; databaseId: string; status: string; message?: string };
        }>('status', { method: 'GET', token });
      };
      let resp = await sendGet(false);
      if (resp.status === 401) {
        resp = await sendGet(true);
      }
      const data = resp.data;
      if (resp.ok && data?.ok) {
        setFbStatus({ primary: data.primary });
      } else {
        setFbStatus({
          primary: {
            projectId: FIREBASE_PROJECTS.authProjectId,
            databaseId: FIREBASE_PROJECTS.authDatabaseId,
            status: 'client_active',
          },
        });
        setFbSyncMsg(
          data?.error || resp.errorText || `Could not check server DB status (HTTP ${resp.status}).`
        );
      }
    } catch {
      setFbStatus({
        primary: {
          projectId: FIREBASE_PROJECTS.authProjectId,
          databaseId: FIREBASE_PROJECTS.authDatabaseId,
          status: 'client_active',
        },
      });
    } finally {
      setFbLoading(false);
    }
  }, []);

  const handleRunReadOnlyDiagnosis = useCallback(async () => {
    if (!auth.currentUser) return;
    setFbDiagLoading(true);
    setFbSyncMsg('');
    try {
      const token = await auth.currentUser.getIdToken();
      const resp = await callFirebaseConfigApi<{
        ok?: boolean;
        error?: string;
        checkedAtIso?: string;
        readOnly?: boolean;
        credentialSource?: string;
        primary?: NonNullable<typeof fbDiag>['primary'];
      }>('diagnose', { method: 'GET', token });
      const data = resp.data;
      if (resp.ok && data?.ok && data.checkedAtIso) {
        setFbDiag({
          checkedAtIso: data.checkedAtIso,
          readOnly: Boolean(data.readOnly),
          credentialSource: String(data.credentialSource || 'none'),
          primary: data.primary,
        });
      } else {
        setFbSyncMsg(data?.error || resp.errorText || `Read-only diagnostic failed (HTTP ${resp.status}).`);
      }
    } catch {
      setFbSyncMsg('Could not reach PHP endpoint for read-only Firestore diagnosis.');
    } finally {
      setFbDiagLoading(false);
    }
  }, []);

  const handleSyncBothDatabases = useCallback(async () => {
    if (!auth.currentUser) return;
    setFbLoading(true);
    setFbSyncMsg('');
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(buildApiUrl('/api/admin/firebase/sync'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await safeParseJson<{
        ok?: boolean;
        error?: string;
        siteConfigMirrored?: number;
        integrationsMirrored?: number;
        primary?: { projectId?: string; databaseId: string; status: string; message?: string };
      }>(res);
      if (res.ok && data?.ok) {
        setFbStatus({ primary: data.primary });
        const mirrored = Math.max(
          Number(data.siteConfigMirrored || 0),
          Number(data.integrationsMirrored || 0)
        );
        if (mirrored > 0) {
          setFbSyncMsg('Synced site settings & integrations to Firebase.');
        } else {
          const pStatus = data.primary?.status || 'unknown';
          setFbSyncMsg(
            `Sync blocked (0 written) — Primary (${data.primary?.projectId || FIREBASE_PROJECTS.authProjectId}): ${pStatus}. Grant roles/datastore.user to the server account or run Read-Only Diagnosis for details.`
          );
        }
      } else {
        setFbSyncMsg(data?.error || `Sync failed (HTTP ${res.status}).`);
      }
    } catch {
      setFbSyncMsg('Could not reach server to sync database.');
    } finally {
      setFbLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab !== 'integrations') return;
    void fetchAdminDepositAccounts();
    void fetchFirebaseStatus();

    const unsubAccs = onSnapshot(
      query(collection(db, 'depositAccounts'), orderBy('updatedAt', 'desc'), limit(100)),
      (snap) => {
        const remote = snap.docs.map((d) => d.data() as AdminDepositAccount);
        setDepositAccounts((prev) => {
          const map = new Map<string, AdminDepositAccount>();
          for (const p of prev) map.set(p.id, p);
          for (const r of remote) {
            if (r && r.id) map.set(r.id, r);
          }
          return Array.from(map.values()).sort((a, b) =>
            (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '')
          );
        });
      },
      () => {}
    );

    const unsubManual = onSnapshot(
      query(collection(db, 'manualDeposits'), orderBy('updatedAt', 'desc'), limit(100)),
      (snap) => {
        const remote = snap.docs.map((d) => d.data() as ManualDepositRequest);
        setManualDeposits((prev) => {
          const map = new Map<string, ManualDepositRequest>();
          for (const p of prev) map.set(p.id, p);
          for (const r of remote) {
            if (r && r.id) map.set(r.id, r);
          }
          return Array.from(map.values()).sort((a, b) =>
            (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '')
          );
        });
      },
      () => {}
    );

    const unsubBackend = subscribeApiBaseUrlChange(() => {
      void fetchAdminDepositAccounts();
      void fetchFirebaseStatus();
      if (gatewayTab === 'sasapay') {
        void fetchOutboundIp(false);
      }
    });

    return () => {
      unsubAccs();
      unsubManual();
      unsubBackend();
    };
  }, [tab, gatewayTab, fetchAdminDepositAccounts, fetchFirebaseStatus, fetchOutboundIp]);

  const broadcastSyncEvent = (type: string) => {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      const bc = new BroadcastChannel('swaribet_sync_v1');
      bc.postMessage({ type });
      bc.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  };

  const handleCreateDepositAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    setSavingAccount(true);
    setStatusMsg(null);
    try {
      const country = getCountryOption(accCountryCode);
      const res = await fetch('/api/admin/deposit-accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          countryCode: country.code,
          countryName: country.name,
          currency: accCurrency.trim().toUpperCase() || country.currency,
          methodType: accMethodType,
          providerLabel: accProviderLabel.trim(),
          accountName: accAccountName.trim(),
          accountNumber: accAccountNumber.trim(),
          bankOrNetwork: accBankOrNetwork.trim() || accProviderLabel.trim(),
          instructions: accInstructions.trim(),
          minAmount: Number(accMinAmount) || 50,
          maxAmount: Number(accMaxAmount) || 250000,
          active: true,
        }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        error?: string;
        account?: AdminDepositAccount;
        accounts?: AdminDepositAccount[];
      }>(res);
      if (!res.ok || !json?.ok) {
        setStatusMsg({ ok: false, text: json?.error || 'Could not create deposit account.' });
        return;
      }
      if (json.account) {
        setDoc(doc(db, 'depositAccounts', json.account.id), {
          ...json.account,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        broadcastSyncEvent('depositAccounts');
      }
      if (Array.isArray(json.accounts)) setDepositAccounts(json.accounts);
      setAccProviderLabel('');
      setAccAccountName('');
      setAccAccountNumber('');
      setAccBankOrNetwork('');
      setAccInstructions('');
      setStatusMsg({
        ok: true,
        text: `Deposit account added for ${country.name} (${accCurrency.trim().toUpperCase() || country.currency}) and synced globally.`,
      });
    } finally {
      setSavingAccount(false);
    }
  };

  const handleToggleDepositAccount = async (acc: AdminDepositAccount) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const nextActive = !acc.active;
    const nowIso = new Date().toISOString();
    const res = await fetch(`/api/admin/deposit-accounts/${encodeURIComponent(acc.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ active: nextActive }),
    });
    const json = await safeParseJson<{
      ok?: boolean;
      account?: AdminDepositAccount;
      accounts?: AdminDepositAccount[];
    }>(res);
    const updatedAcc: AdminDepositAccount = json?.account || {
      ...acc,
      active: nextActive,
      updatedAtIso: nowIso,
    };
    updateDoc(doc(db, 'depositAccounts', acc.id), {
      active: updatedAcc.active,
      updatedAtIso: updatedAcc.updatedAtIso,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      setDoc(doc(db, 'depositAccounts', acc.id), {
        ...updatedAcc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    });
    broadcastSyncEvent('depositAccounts');
    if (res.ok && json?.ok && Array.isArray(json.accounts)) {
      setDepositAccounts(json.accounts);
    } else {
      setDepositAccounts((prev) => prev.map((a) => (a.id === acc.id ? updatedAcc : a)));
    }
  };

  const handleDeleteDepositAccount = async (id: string) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const [res] = await Promise.all([
      fetch(`/api/admin/deposit-accounts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }),
      deleteDoc(doc(db, 'depositAccounts', id)).catch(() => {}),
    ]);
    broadcastSyncEvent('depositAccounts');
    const json = await safeParseJson<{ ok?: boolean; accounts?: AdminDepositAccount[] }>(res);
    if (res.ok && json?.ok && Array.isArray(json.accounts)) {
      setDepositAccounts(json.accounts);
    } else {
      setDepositAccounts((prev) => prev.filter((a) => a.id !== id));
    }
  };

  const handleResolveManualDeposit = async (id: string, status: 'approved' | 'rejected') => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const nowIso = new Date().toISOString();
    let firestoreUpdated = false;
    try {
      await updateDoc(doc(db, 'manualDeposits', id), {
        status,
        adminNote: '',
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
      firestoreUpdated = true;
    } catch {
      firestoreUpdated = false;
    }
    const res = await fetch(`/api/admin/manual-deposits/${encodeURIComponent(id)}/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    const json = await safeParseJson<{
      ok?: boolean;
      error?: string;
      requests?: ManualDepositRequest[];
    }>(res);
    if (!firestoreUpdated && (!res.ok || !json?.ok)) {
      setStatusMsg({ ok: false, text: json?.error || 'Could not update manual deposit request.' });
      return;
    }
    broadcastSyncEvent('manualDeposits');
    if (Array.isArray(json?.requests)) {
      setManualDeposits(json.requests);
    } else {
      setManualDeposits((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status, updatedAtIso: nowIso } : r))
      );
    }
    setStatusMsg({
      ok: true,
      text:
        status === 'approved'
          ? 'Manual deposit approved! Funds credit automatically to the player wallet across all domains.'
          : 'Manual deposit marked as rejected.',
    });
  };

  const handleAiDetectGateway = async () => {
    const queryText = aiQuery.trim();
    if (!queryText) {
      setAiError('Enter a payment provider name or official API docs URL.');
      return;
    }
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    setAiBusy(true);
    setAiError(null);
    setAiResult(null);
    try {
      const res = await fetch('/api/admin/integrations/ai-detect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ query: queryText }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        error?: string;
        settings?: {
          label?: string;
          baseUrl?: string;
          authType?: string;
          depositPath?: string;
          withdrawPath?: string;
          quotePath?: string;
          webhookHint?: string;
          docsUrl?: string;
          notes?: string;
        };
        sources?: Array<{ title?: string; url?: string }>;
      }>(res);
      if (!res.ok || !json?.ok || !json.settings) {
        setAiError(json?.error || 'Could not detect real API settings for that provider.');
        return;
      }
      setAiResult({
        label: String(json.settings.label || queryText).trim(),
        baseUrl: String(json.settings.baseUrl || '').trim(),
        authType: String(json.settings.authType || 'Bearer API Key').trim(),
        depositPath: String(json.settings.depositPath || '/charges').trim(),
        withdrawPath: String(json.settings.withdrawPath || '/disbursements').trim(),
        quotePath: String(json.settings.quotePath || '').trim(),
        webhookHint: String(json.settings.webhookHint || '').trim(),
        docsUrl: String(json.settings.docsUrl || '').trim(),
        notes: String(json.settings.notes || '').trim(),
        sources: Array.isArray(json.sources)
          ? json.sources
              .filter((s): s is { title?: string; url: string } => Boolean(s?.url))
              .map((s) => ({ title: s.title || s.url, url: s.url }))
          : [],
      });
    } finally {
      setAiBusy(false);
    }
  };

  const handleTestSportsClick = async () => {
    setTestingSports(true);
    setStatusMsg(null);
    const res = await onTestSportsApi(sportsForm);
    setTestingSports(false);
    setStatusMsg({
      ok: res.ok,
      text: res.ok ? res.message || 'Sports API reachable.' : res.error || 'Sports API test failed.',
    });
  };

  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetThread = threads.find((t) => t.threadId === selectedThreadId) || threads[0];
    const trimmed = replyDraft.trim().slice(0, 1500);
    if (!targetThread || !trimmed) return;
    setSendingReply(true);
    setStatusMsg(null);
    try {
      const nowIso = new Date().toISOString();
      const replyMsg: SupportMessageRecord = {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        sender: 'admin',
        channel: 'admin',
        agentName: 'Support Desk',
        text: trimmed,
        createdAtIso: nowIso,
      };
      const updatedMessages = [...targetThread.messages, replyMsg].slice(-80);
      await updateDoc(doc(db, 'supportThreads', targetThread.threadId), {
        messages: updatedMessages,
        unreadForAdmin: false,
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
      setThreads((prev) =>
        prev.map((t) =>
          t.threadId === targetThread.threadId
            ? { ...t, messages: updatedMessages, unreadForAdmin: false, updatedAtIso: nowIso }
            : t
        )
      );
      setReplyDraft('');
    } catch (error) {
      if (isDegradableFirestoreError(error)) {
        try {
          const token = await auth.currentUser?.getIdToken();
          if (token) {
            const res = await fetch('/api/admin/support/reply', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ threadId: targetThread.threadId, text: trimmed }),
            });
            const json = await safeParseJson<{
              ok?: boolean;
              error?: string;
              thread?: SupportThreadRecord;
            }>(res);
            if (res.ok && json?.ok && json.thread) {
              setThreads((prev) =>
                prev.map((t) => (t.threadId === targetThread.threadId ? json.thread! : t))
              );
              setReplyDraft('');
              return;
            }
            setStatusMsg({ ok: false, text: json?.error || 'Could not send reply.' });
            return;
          }
        } catch {
          // Fall through
        }
      }
      setStatusMsg({
        ok: false,
        text: error instanceof Error ? error.message : 'Could not send reply.',
      });
      handleFirestoreError(error, OperationType.UPDATE, `supportThreads/${targetThread.threadId}`);
    } finally {
      setSendingReply(false);
    }
  };

  const unreadCount = threads.filter((t) => t.unreadForAdmin).length;
  const activeThread = threads.find((t) => t.threadId === selectedThreadId) || threads[0] || null;
  const filteredPlayers = players.filter((p) => {
    const q = playerQuery.trim().toLowerCase();
    if (!q) return true;
    return `${p.displayName} ${p.email || ''} ${p.phoneNumber} ${p.uid}`.toLowerCase().includes(q);
  });

  return (
    <div className="flex flex-col gap-5">
      {/* Header Card */}
      <div className="rounded-2xl border border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#A3F500]/15 border border-[#A3F500]/35 flex items-center justify-center text-[#A3F500] shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
              Admin Studio &amp; Operations
            </h1>
            <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-0.5">
              Signed in as <span className="font-semibold text-[#22C55E]">Administrator (Google Verified)</span> · Updates apply live across web &amp; mobile.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'slideshow', label: 'Slideshow Posters', icon: Sliders },
              { id: 'adverts', label: 'Advert Posters', icon: Megaphone },
              { id: 'flash', label: 'Flash Adverts', icon: Sparkles },
              { id: 'casino', label: 'Casino Control', icon: Gamepad2 },
              { id: 'integrations', label: 'API Integrations', icon: Plug },
              { id: 'players', label: 'Monitor Players', icon: Users },
              { id: 'bets', label: 'Client Bets', icon: Receipt },
              {
                id: 'support',
                label: unreadCount > 0 ? `Support Inbox (${unreadCount})` : 'Support Inbox',
                icon: MessageSquare,
              },
              { id: 'branding', label: 'Logo & Favicon', icon: ImageIcon },
              { id: 'notifications', label: 'Notifications & Push', icon: Bell },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setStatusMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[40px] transition-colors ${
                  active
                    ? 'bg-[#A3F500] text-[#071426] font-extrabold'
                    : 'bg-slate-100 dark:bg-[#172A42] border border-slate-200 dark:border-[#30445F] text-slate-700 dark:text-[#AAB6C8] hover:bg-slate-200 dark:hover:bg-[#1e3654] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {statusMsg && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            statusMsg.ok
              ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#15803D] dark:text-[#22C55E]'
              : 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#DC2626] dark:text-[#EF4444]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* TAB: CASINO CONTROL & LIVE PREDICTIONS */}
      {tab === 'casino' && <AdminCasinoControlPanel onStatus={setStatusMsg} />}

      {/* TAB: CLIENT BETS (EDIT WON/LOST/OPEN & DELETE) */}
      {tab === 'bets' && (
        <AdminClientBetsPanel onStatus={setStatusMsg} initialQuery={betsSearchSeed} />
      )}

      {/* TAB: MONITOR PLAYERS */}
      {tab === 'players' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Active Players</div>
              <div className="font-mono text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                {players.length}
              </div>
            </div>
            <div className="rounded-xl border border-[#22C55E]/35 bg-white dark:bg-[#101F33] p-3.5">
              <div className="text-[11px] text-[#22C55E] font-semibold">Total Real Cash</div>
              <div className="font-mono text-xl font-black text-[#22C55E] mt-1 tabular-nums">
                KES {(Number(playerStats.totalRealBalances) || 0).toLocaleString('en-KE')}
              </div>
            </div>
            <div className="rounded-xl border border-[#FFB020]/35 bg-white dark:bg-[#101F33] p-3.5">
              <div className="text-[11px] text-[#FFB020] font-semibold">Total Fake / Promo</div>
              <div className="font-mono text-xl font-black text-[#FFB020] mt-1 tabular-nums">
                KES {(Number(playerStats.totalFakeBalances) || 0).toLocaleString('en-KE')}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Combined Balances</div>
              <div className="font-mono text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                KES {(Number(playerStats.totalBalances) || 0).toLocaleString('en-KE')}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Real Deposited</div>
              <div className="font-mono text-xl font-black text-[#00B8FF] mt-1 tabular-nums">
                KES {(Number(playerStats.totalDeposited) || 0).toLocaleString('en-KE')}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Open Tickets</div>
              <div className="font-mono text-xl font-black text-[#EF4444] mt-1 tabular-nums">
                {playerStats.totalOpenBets}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <input
                type="search"
                value={playerQuery}
                onChange={(e) => setPlayerQuery(e.target.value)}
                placeholder="Search player name, email, phone, or UID..."
                className="w-full sm:w-80 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={playersLoading || resettingZeroMode !== null}
                  onClick={() => void handleResetWalletsZero('unfunded')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#FFB020]/40 bg-[#FFB020]/10 hover:bg-[#FFB020]/20 text-xs font-bold text-[#B45309] dark:text-[#FFB020] cursor-pointer disabled:opacity-50"
                >
                  <Power className={`w-3.5 h-3.5 ${resettingZeroMode === 'unfunded' ? 'animate-spin' : ''}`} />
                  <span>{resettingZeroMode === 'unfunded' ? 'Zeroing...' : 'Zero Unfunded (0.00)'}</span>
                </button>
                {confirmResetAll ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={resettingZeroMode !== null}
                      onClick={() => void handleResetWalletsZero('all')}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#EF4444] hover:bg-[#dc2626] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      <span>{resettingZeroMode === 'all' ? 'Zeroing All...' : 'Confirm Zero ALL (0.00)'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={resettingZeroMode !== null}
                      onClick={() => setConfirmResetAll(false)}
                      className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] text-xs font-semibold text-slate-600 dark:text-[#AAB6C8] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={playersLoading || resettingZeroMode !== null}
                    onClick={() => setConfirmResetAll(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-xs font-bold text-[#EF4444] cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Zero All Accounts (0.00)</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={playersLoading || resettingZeroMode !== null}
                  onClick={() => void fetchPlayers()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#172A42] hover:bg-slate-100 dark:hover:bg-[#1e3654] text-xs font-semibold text-slate-700 dark:text-white cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${playersLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh Players &amp; Payouts</span>
                </button>
              </div>
            </div>

            {(playerSources || playerSyncWarning) && (
              <div className="flex flex-col gap-2">
                {playerSources && (
                  <div className="text-[11px] font-mono text-slate-500 dark:text-[#AAB6C8]">
                    Synced sources — DB Users: {playerSources.firestoreUsers} · Summaries: {playerSources.firestoreSummaries} · Auth: {playerSources.authUsers} · Mode: {playerSources.credentialSource}
                  </div>
                )}
                {playerSyncWarning && (
                  <div className="rounded-lg border border-[#FFB020]/40 bg-[#FFB020]/10 px-3 py-2 text-xs text-[#B45309] dark:text-[#FFB020]">
                    {playerSyncWarning}
                  </div>
                )}
              </div>
            )}

            {filteredPlayers.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                {playersLoading
                  ? 'Loading player activity...'
                  : 'No synced player activity recorded yet. Players appear automatically once they sign in and place bets or deposits.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredPlayers.map((p) => {
                  const totalBal = Number(p.balance) || 0;
                  const realBal = Number(p.realBalance ?? p.balance) || 0;
                  const fakeBal = Number(p.fakeBalance) || 0;
                  const recentBets = Array.isArray(p.recentBets) ? p.recentBets : [];
                  return (
                    <div
                      key={p.uid}
                      className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {p.displayName || 'SwariBet Player'}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-[#AAB6C8] truncate">
                            {p.phoneNumber || 'Phone not linked'}
                            {p.email ? ` · ${p.email}` : ''}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-[#071426] border border-slate-300 dark:border-[#30445F] text-slate-900 dark:text-white font-mono text-xs font-bold tabular-nums shrink-0">
                          Total KES {totalBal.toLocaleString('en-KE')}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                        <div className="rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 p-2">
                          <div className="text-[10px] font-bold uppercase text-[#22C55E]">
                            Real Cash (Withdrawable)
                          </div>
                          <div className="text-sm font-black text-[#22C55E] tabular-nums mt-0.5">
                            KES {realBal.toLocaleString('en-KE')}
                          </div>
                        </div>
                        <div className="rounded-lg border border-[#FFB020]/30 bg-[#FFB020]/10 p-2">
                          <div className="text-[10px] font-bold uppercase text-[#FFB020]">
                            Fake / Promo Chips
                          </div>
                          <div className="text-sm font-black text-[#FFB020] tabular-nums mt-0.5">
                            KES {fakeBal.toLocaleString('en-KE')}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 text-[10px] font-mono">
                        <div className="rounded-lg bg-white dark:bg-[#071426] border border-slate-200 dark:border-[#30445F] p-2">
                          <div className="text-slate-400 dark:text-[#64748B]">Open/All</div>
                          <div className="font-bold text-slate-800 dark:text-white tabular-nums">
                            {Number(p.openBetsCount) || 0}/{Number(p.totalBetsCount) || 0}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white dark:bg-[#071426] border border-slate-200 dark:border-[#30445F] p-2">
                          <div className="text-slate-400 dark:text-[#64748B]">Staked</div>
                          <div className="font-bold text-slate-800 dark:text-white tabular-nums">
                            {(Number(p.totalStaked) || 0).toLocaleString()}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white dark:bg-[#071426] border border-slate-200 dark:border-[#30445F] p-2">
                          <div className="text-slate-400 dark:text-[#64748B]">Deposited</div>
                          <div className="font-bold text-[#22C55E] tabular-nums">
                            {(Number(p.totalDeposited) || 0).toLocaleString()}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white dark:bg-[#071426] border border-slate-200 dark:border-[#30445F] p-2">
                          <div className="text-slate-400 dark:text-[#64748B]">Withdrawn</div>
                          <div className="font-bold text-[#00B8FF] tabular-nums">
                            {(Number(p.totalWithdrawn) || 0).toLocaleString()}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setCreditModalPlayer(p)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#A3F500] hover:bg-[#b5ff1a] text-[#071426] text-xs font-extrabold cursor-pointer"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>Credit / Debit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPayoutModalPlayer(p)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#00B8FF] hover:bg-[#38c9ff] text-[#071426] text-xs font-extrabold cursor-pointer"
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          <span>Send to Bank</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setWithdrawModalPlayer(p)}
                          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-[#FFB020]/40 bg-[#FFB020]/10 hover:bg-[#FFB020]/20 text-[#FFB020] text-[11px] font-bold cursor-pointer"
                        >
                          <span>Withdraw</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setResetPasswordPlayer(p)}
                          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-[#00B8FF]/40 bg-[#00B8FF]/10 hover:bg-[#00B8FF]/20 text-[#00B8FF] text-[11px] font-bold cursor-pointer"
                        >
                          <span>Reset Pass</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteUserPlayer(p)}
                          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-[#EF4444] text-[11px] font-bold cursor-pointer"
                        >
                          <span>Delete</span>
                        </button>
                      </div>

                      {recentBets.length > 0 && (
                        <div className="flex flex-col gap-1 pt-1.5 border-t border-slate-200/70 dark:border-[#30445F]">
                          {recentBets.slice(0, 3).map((b, idx) => (
                            <button
                              key={`${p.uid}-b-${idx}`}
                              type="button"
                              onClick={() => {
                                setBetsSearchSeed(b.ticketCode);
                                setTab('bets');
                              }}
                              className="flex items-center justify-between text-[11px] font-mono hover:bg-slate-200/50 dark:hover:bg-[#172A42] rounded px-1 py-0.5 cursor-pointer text-left"
                              title="Edit or delete this bet in Client Bets"
                            >
                              <span className="text-slate-600 dark:text-[#AAB6C8] truncate">
                                {b.ticketCode} · {b.type}
                              </span>
                              <span
                                className={
                                  b.status === 'won'
                                    ? 'text-[#22C55E] font-bold'
                                    : b.status === 'lost'
                                    ? 'text-[#EF4444] font-bold'
                                    : 'text-[#FFB020] font-semibold'
                                }
                              >
                                KES {(Number(b.stake) || 0).toLocaleString()} ({b.status})
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <AdminFinanceLedgerPanel
            onStatus={(msg) => setStatusMsg(msg)}
            refreshSignal={financeRefreshTick}
          />

          <AdminPayoutHistoryCard payouts={adminPayouts} />

          {creditModalPlayer && (
            <AdminCreditModal
              player={creditModalPlayer}
              onClose={() => setCreditModalPlayer(null)}
              onDone={(msg) => {
                setStatusMsg(msg);
                setFinanceRefreshTick((n) => n + 1);
                void fetchPlayers();
              }}
            />
          )}

          {payoutModalPlayer && (
            <AdminPayoutModal
              player={payoutModalPlayer}
              onClose={() => setPayoutModalPlayer(null)}
              onDone={(msg) => {
                setStatusMsg(msg);
                setFinanceRefreshTick((n) => n + 1);
                void fetchPlayers();
              }}
            />
          )}

          {withdrawModalPlayer && (
            <AdminWithdrawModal
              player={withdrawModalPlayer}
              onClose={() => setWithdrawModalPlayer(null)}
              onDone={(msg) => {
                setStatusMsg(msg);
                setFinanceRefreshTick((n) => n + 1);
                void fetchPlayers();
              }}
            />
          )}

          {resetPasswordPlayer && (
            <AdminResetPasswordModal
              player={resetPasswordPlayer}
              onClose={() => setResetPasswordPlayer(null)}
              onDone={(msg) => setStatusMsg(msg)}
            />
          )}

          {deleteUserPlayer && (
            <AdminDeleteUserModal
              player={deleteUserPlayer}
              onClose={() => setDeleteUserPlayer(null)}
              onDone={(msg) => {
                setStatusMsg(msg);
                setFinanceRefreshTick((n) => n + 1);
                void fetchPlayers();
              }}
            />
          )}
        </div>
      )}

      {/* TAB: SUPPORT INBOX (ADMIN LIVE REPLIES) */}
      {tab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Support Conversations ({threads.length})
              </h2>
              <button
                type="button"
                onClick={() => void fetchSupportThreads()}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] text-slate-500 dark:text-[#AAB6C8] hover:text-[#A3F500] cursor-pointer"
                aria-label="Refresh threads"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${threadsLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {threads.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                No player support messages yet.
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-[420px] overflow-y-auto">
                {threads.map((t) => {
                  const active = activeThread?.threadId === t.threadId;
                  const adminMsgs = t.messages.filter((m) => m.channel === 'admin');
                  const last = adminMsgs[adminMsgs.length - 1];
                  return (
                    <button
                      key={t.threadId}
                      type="button"
                      onClick={() => setSelectedThreadId(t.threadId)}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#A3F500] bg-[#A3F500]/10'
                          : 'border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] hover:border-[#A3F500]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {t.displayName}
                        </span>
                        {t.unreadForAdmin && (
                          <span className="px-1.5 py-0.5 rounded bg-[#EF4444] text-white text-[9px] font-bold uppercase">
                            New
                          </span>
                        )}
                      </div>
                      {t.phoneNumber && (
                        <div className="text-[10px] font-mono text-slate-400 dark:text-[#AAB6C8]">{t.phoneNumber}</div>
                      )}
                      {last && (
                        <p className="text-[11px] text-slate-500 dark:text-[#64748B] truncate mt-1">
                          {last.text}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3 min-h-[420px]">
            {!activeThread ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                Select a conversation on the left to reply.
              </div>
            ) : (
              <>
                <div className="pb-3 border-b border-slate-200 dark:border-[#30445F] flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {activeThread.displayName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8] font-mono">
                      {activeThread.phoneNumber || activeThread.threadId}
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2.5 max-h-[300px] pr-1">
                  {activeThread.messages
                    .filter((m) => m.channel === 'admin')
                    .map((m) => (
                      <div
                        key={m.id}
                        className={`p-3 rounded-xl max-w-[82%] text-xs ${
                          m.sender === 'admin'
                            ? 'ml-auto bg-[#A3F500] text-[#071426] font-semibold'
                            : 'bg-slate-100 dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] text-slate-800 dark:text-white'
                        }`}
                      >
                        <div className="text-[10px] opacity-75 font-bold mb-0.5">
                          {m.sender === 'admin' ? 'Administrator' : activeThread.displayName}
                        </div>
                        <p>{m.text}</p>
                      </div>
                    ))}
                </div>

                <form onSubmit={handleSendAdminReply} className="flex items-center gap-2 pt-2">
                  <input
                    type="text"
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    placeholder="Write a live reply to this player..."
                    className="flex-1 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyDraft.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-60 text-[#071426] text-xs font-extrabold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sendingReply ? 'Sending...' : 'Reply'}</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB: BRANDING (LOGO, FAVICON, APP ICON & OPENING ANIMATION) */}
      {tab === 'branding' && (
        <form
          onSubmit={handleSaveBrandSubmit}
          className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Site Logo, Browser Favicon, App Logo &amp; Opening Animation
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-0.5">
                Upload your brand logo, favicon, home-screen app icon, and opening launch animation with Uploadcare or paste a URL.
              </p>
            </div>
            {onPreviewOpeningAnimation && (
              <button
                type="button"
                onClick={onPreviewOpeningAnimation}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#00B8FF]/40 bg-[#00B8FF]/10 hover:bg-[#00B8FF]/20 text-[#00B8FF] text-xs font-bold cursor-pointer shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Preview Opening Animation</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-white">Header Logo</span>
                <div className="flex items-center gap-2">
                  {logoUrl && (
                    <>
                      {!logoPreviewErrors.header ? (
                        <img
                          src={withAssetVersion(logoUrl, siteConfig.updatedAtIso)}
                          alt="Logo preview"
                          onError={() =>
                            setLogoPreviewErrors((prev) => ({
                              ...prev,
                              header: 'Header logo failed to load from the saved URL.',
                            }))
                          }
                          className="h-10 w-auto max-w-[120px] object-contain bg-transparent border-0"
                        />
                      ) : (
                        <span className="text-[10px] font-semibold text-[#EF4444]">Load failed</span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setLogoUrl('');
                          void persistBrandingNow({ logoUrl: '' }, 'Header logo cleared (saved in Logo Library).');
                        }}
                        title="Clear active Header Logo (keeps file in Logo Library)"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-slate-500 dark:text-[#AAB6C8] hover:bg-slate-500/10 cursor-pointer"
                      >
                        <span>Clear</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
              {logoPreviewErrors.header && (
                <p className="text-[11px] text-[#EF4444] font-medium">{logoPreviewErrors.header}</p>
              )}
              <FileUploaderRegular
                pubkey={UPLOADCARE_PUBKEY}
                sourceList="local, url, camera"
                multiple={false}
                imgOnly
                onCommonUploadSuccess={(state) => {
                  const asset = extractUploadAsset(state, true);
                  if (asset) {
                    const entry: LogoHistoryEntry = {
                      id: `logo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                      url: asset.url,
                      label: 'Header Upload',
                      uploadedAtIso: new Date().toISOString(),
                    };
                    const nextHistory = [entry, ...logoHistory.filter((x) => x.url.trim() !== asset.url.trim())].slice(0, 40);
                    setLogoHistory(nextHistory);
                    setLogoPreviewErrors((prev) => ({ ...prev, header: undefined }));
                    void persistBrandingNow(
                      { logoHistory: nextHistory },
                      'Image added to Library. Click "Header" on it below whenever you want to apply it.'
                    );
                  }
                }}
              />
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => {
                  setLogoUrl(e.target.value);
                  setLogoPreviewErrors((prev) => ({ ...prev, header: undefined }));
                }}
                placeholder="https://48uir294af.ucarecd.net/.../-/preview/1000x1000/"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-white">Browser Favicon Icon</span>
                <div className="flex items-center gap-2">
                  {faviconUrl && (
                    <>
                      {!logoPreviewErrors.favicon ? (
                        <img
                          src={withAssetVersion(faviconUrl, siteConfig.updatedAtIso)}
                          alt="Favicon preview"
                          onError={() =>
                            setLogoPreviewErrors((prev) => ({
                              ...prev,
                              favicon: 'Favicon failed to load from the saved URL.',
                            }))
                          }
                          className="h-7 w-7 rounded object-cover border border-slate-200 dark:border-[#30445F]"
                        />
                      ) : (
                        <span className="text-[10px] font-semibold text-[#EF4444]">Load failed</span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setFaviconUrl('');
                          void persistBrandingNow({ faviconUrl: '' }, 'Browser favicon cleared (saved in Logo Library).');
                        }}
                        title="Clear active Favicon (keeps file in Logo Library)"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-slate-500 dark:text-[#AAB6C8] hover:bg-slate-500/10 cursor-pointer"
                      >
                        <span>Clear</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
              {logoPreviewErrors.favicon && (
                <p className="text-[11px] text-[#EF4444] font-medium">{logoPreviewErrors.favicon}</p>
              )}
              <FileUploaderRegular
                pubkey={UPLOADCARE_PUBKEY}
                sourceList="local, url, camera"
                multiple={false}
                imgOnly
                onCommonUploadSuccess={(state) => {
                  const asset = extractUploadAsset(state, true);
                  if (asset) {
                    const entry: LogoHistoryEntry = {
                      id: `logo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                      url: asset.url,
                      label: 'Favicon Upload',
                      uploadedAtIso: new Date().toISOString(),
                    };
                    const nextHistory = [entry, ...logoHistory.filter((x) => x.url.trim() !== asset.url.trim())].slice(0, 40);
                    setLogoHistory(nextHistory);
                    setLogoPreviewErrors((prev) => ({ ...prev, favicon: undefined }));
                    void persistBrandingNow(
                      { logoHistory: nextHistory },
                      'Image added to Library. Click "Favicon" on it below whenever you want to apply it.'
                    );
                  }
                }}
              />
              <input
                type="url"
                value={faviconUrl}
                onChange={(e) => {
                  setFaviconUrl(e.target.value);
                  setLogoPreviewErrors((prev) => ({ ...prev, favicon: undefined }));
                }}
                placeholder="https://48uir294af.ucarecd.net/.../-/preview/1000x1000/"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-white">
                  App Logo (Home Screen &amp; Splash)
                </span>
                <div className="flex items-center gap-2">
                  {(appLogoUrl || logoUrl) && !logoPreviewErrors.app ? (
                    <img
                      src={withAssetVersion(appLogoUrl || logoUrl, siteConfig.updatedAtIso)}
                      alt="App logo preview"
                      onError={() =>
                        setLogoPreviewErrors((prev) => ({
                          ...prev,
                          app: 'App logo failed to load from the saved URL.',
                        }))
                      }
                      className="h-9 w-9 rounded-xl object-contain border border-slate-200 dark:border-[#30445F]"
                    />
                  ) : logoPreviewErrors.app ? (
                    <span className="text-[10px] font-semibold text-[#EF4444]">Load failed</span>
                  ) : null}
                  {appLogoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setAppLogoUrl('');
                        void persistBrandingNow({ appLogoUrl: '' }, 'App logo cleared (saved in Logo Library).');
                      }}
                      title="Clear active App Logo (keeps file in Logo Library)"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-slate-500 dark:text-[#AAB6C8] hover:bg-slate-500/10 cursor-pointer"
                    >
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>
              {logoPreviewErrors.app && (
                <p className="text-[11px] text-[#EF4444] font-medium">{logoPreviewErrors.app}</p>
              )}
              <FileUploaderRegular
                pubkey={UPLOADCARE_PUBKEY}
                sourceList="local, url, camera"
                multiple={false}
                imgOnly
                onCommonUploadSuccess={(state) => {
                  const asset = extractUploadAsset(state, true);
                  if (asset) {
                    const entry: LogoHistoryEntry = {
                      id: `logo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                      url: asset.url,
                      label: 'App Icon Upload',
                      uploadedAtIso: new Date().toISOString(),
                    };
                    const nextHistory = [entry, ...logoHistory.filter((x) => x.url.trim() !== asset.url.trim())].slice(0, 40);
                    setLogoHistory(nextHistory);
                    setLogoPreviewErrors((prev) => ({ ...prev, app: undefined }));
                    void persistBrandingNow(
                      { logoHistory: nextHistory },
                      'Image added to Library. Click "App" on it below whenever you want to apply it.'
                    );
                  }
                }}
              />
              <input
                type="url"
                value={appLogoUrl}
                onChange={(e) => {
                  setAppLogoUrl(e.target.value);
                  setLogoPreviewErrors((prev) => ({ ...prev, app: undefined }));
                }}
                placeholder="PWA & Opening Splash Icon URL"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </div>
          </div>

          {/* Persistent Uploaded Logo Library (never auto-deletes prior uploads) */}
          <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-4 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                  Uploaded Logo &amp; Image Library ({logoHistory.length})
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
                  Add images below without auto-selecting them. Choose manually which image goes to Header, Favicon, or App Icon, and delete images 1 by 1.
                </p>
              </div>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setFaviconUrl(logoUrl);
                    setAppLogoUrl(logoUrl);
                    void persistBrandingNow(
                      { logoUrl, faviconUrl: logoUrl, appLogoUrl: logoUrl },
                      'Header logo applied to Header, Favicon, and App Icon.'
                    );
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#A3F500]/40 bg-[#A3F500]/10 text-[11px] font-semibold text-[#15803D] dark:text-[#A3F500] hover:bg-[#A3F500]/20 cursor-pointer shrink-0"
                >
                  Apply Header Logo to All Slots
                </button>
              )}
            </div>

            {/* Add images manually without auto-activating any slot */}
            <div className="rounded-xl border border-dashed border-[#A3F500]/40 bg-white dark:bg-[#101F33] p-3 flex flex-col gap-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                <span className="text-[11px] font-bold text-slate-800 dark:text-white">
                  Add Images to Library (manual selection — won&apos;t change active logo automatically)
                </span>
                <FileUploaderRegular
                  pubkey={UPLOADCARE_PUBKEY}
                  sourceList="local, url, camera"
                  multiple
                  imgOnly
                  onCommonUploadSuccess={(state) => {
                    const entries = (state.successEntries || []).filter((e) => Boolean(e.cdnUrl || e.uuid));
                    if (entries.length === 0) return;
                    const existingUrls = new Set(logoHistory.map((x) => x.url.trim()));
                    const additions: LogoHistoryEntry[] = [];
                    entries.forEach((e, idx) => {
                      const rawUrl = e.cdnUrl
                        ? String(e.cdnUrl).trim()
                        : `https://48uir294af.ucarecd.net/${String(e.uuid).toLowerCase()}/-/preview/1000x1000/`;
                      if (!rawUrl || existingUrls.has(rawUrl)) return;
                      existingUrls.add(rawUrl);
                      additions.push({
                        id: `logo_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
                        url: rawUrl,
                        label: e.name ? String(e.name).slice(0, 48) : `Image ${logoHistory.length + additions.length + 1}`,
                        uploadedAtIso: new Date().toISOString(),
                      });
                    });
                    if (additions.length === 0) return;
                    const nextHistory = [...additions, ...logoHistory].slice(0, 40);
                    setLogoHistory(nextHistory);
                    void persistBrandingNow(
                      { logoHistory: nextHistory },
                      `Added ${additions.length} image${additions.length === 1 ? '' : 's'} to Library. Select Header, Favicon, or App on any card to use it.`
                    );
                  }}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="url"
                  value={libraryUrlDraft}
                  onChange={(e) => setLibraryUrlDraft(e.target.value)}
                  placeholder="Paste image URL to save to library..."
                  className="sm:col-span-6 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
                <input
                  type="text"
                  value={libraryLabelDraft}
                  onChange={(e) => setLibraryLabelDraft(e.target.value)}
                  placeholder="Label (optional)"
                  maxLength={48}
                  className="sm:col-span-3 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
                <button
                  type="button"
                  disabled={!libraryUrlDraft.trim()}
                  onClick={() => {
                    const cleanUrl = libraryUrlDraft.trim();
                    if (!cleanUrl) return;
                    const entry: LogoHistoryEntry = {
                      id: `logo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                      url: cleanUrl,
                      label: libraryLabelDraft.trim() || `Image ${logoHistory.length + 1}`,
                      uploadedAtIso: new Date().toISOString(),
                    };
                    const nextHistory = [entry, ...logoHistory.filter((x) => x.url.trim() !== cleanUrl)].slice(0, 40);
                    setLogoHistory(nextHistory);
                    setLibraryUrlDraft('');
                    setLibraryLabelDraft('');
                    void persistBrandingNow(
                      { logoHistory: nextHistory },
                      'Image URL saved to Library (not auto-applied).'
                    );
                  }}
                  className="sm:col-span-3 px-3 py-2 rounded-lg bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
                >
                  Add URL to Library
                </button>
              </div>
            </div>

            {logoHistory.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
                No images in your library yet. Upload or paste a URL above to add one.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {logoHistory.map((item, idx) => {
                  const isHeader = logoUrl.trim() === item.url.trim();
                  const isFav = faviconUrl.trim() === item.url.trim();
                  const isApp = appLogoUrl.trim() === item.url.trim();
                  const confirmingDelete = confirmDeleteLogoId === item.id;
                  return (
                    <div
                      key={`${item.id}_${idx}`}
                      className={`rounded-xl border p-3 bg-white dark:bg-[#101F33] flex flex-col gap-2.5 ${
                        isHeader || isFav || isApp
                          ? 'border-[#A3F500]/60'
                          : 'border-slate-200 dark:border-[#30445F]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={withAssetVersion(item.url, siteConfig.updatedAtIso)}
                          alt={item.label || 'Saved logo'}
                          className="w-12 h-12 rounded-lg object-contain border border-slate-200 dark:border-[#30445F] bg-[#071426]/60 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {item.label || 'Uploaded Logo'}
                          </div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {isHeader && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E]">
                                Header
                              </span>
                            )}
                            {isFav && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#00B8FF]/15 text-[#0284C7] dark:text-[#00B8FF]">
                                Favicon
                              </span>
                            )}
                            {isApp && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#FFB020]/15 text-[#B45309] dark:text-[#FFB020]">
                                App
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setLogoUrl(item.url);
                            void persistBrandingNow({ logoUrl: item.url }, 'Active Header Logo updated.');
                          }}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-[#30445F] text-[10px] font-semibold text-slate-700 dark:text-[#AAB6C8] hover:bg-slate-100 dark:hover:bg-[#172A42] hover:dark:text-white cursor-pointer"
                        >
                          Header
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFaviconUrl(item.url);
                            void persistBrandingNow({ faviconUrl: item.url }, 'Active Browser Favicon updated.');
                          }}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-[#30445F] text-[10px] font-semibold text-slate-700 dark:text-[#AAB6C8] hover:bg-slate-100 dark:hover:bg-[#172A42] hover:dark:text-white cursor-pointer"
                        >
                          Favicon
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAppLogoUrl(item.url);
                            void persistBrandingNow({ appLogoUrl: item.url }, 'Active App Icon updated.');
                          }}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-[#30445F] text-[10px] font-semibold text-slate-700 dark:text-[#AAB6C8] hover:bg-slate-100 dark:hover:bg-[#172A42] hover:dark:text-white cursor-pointer"
                        >
                          App
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLogoUrl(item.url);
                            setFaviconUrl(item.url);
                            setAppLogoUrl(item.url);
                            void persistBrandingNow(
                              { logoUrl: item.url, faviconUrl: item.url, appLogoUrl: item.url },
                              'Selected logo applied to Header, Favicon, and App Icon.'
                            );
                          }}
                          className="px-2 py-1 rounded bg-[#A3F500]/15 text-[10px] font-bold text-[#15803D] dark:text-[#A3F500] hover:bg-[#A3F500]/25 cursor-pointer"
                        >
                          Use All
                        </button>
                        {confirmingDelete ? (
                          <div className="ml-auto flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const remaining = logoHistory.filter((x) => x.id !== item.id);
                                const nextLogo = isHeader ? '' : logoUrl;
                                const nextFav = isFav ? '' : faviconUrl;
                                const nextApp = isApp ? '' : appLogoUrl;
                                setLogoHistory(remaining);
                                if (isHeader) setLogoUrl('');
                                if (isFav) setFaviconUrl('');
                                if (isApp) setAppLogoUrl('');
                                setConfirmDeleteLogoId(null);
                                void persistBrandingNow(
                                  {
                                    logoUrl: nextLogo,
                                    faviconUrl: nextFav,
                                    appLogoUrl: nextApp,
                                    logoHistory: remaining,
                                  },
                                  'Logo asset removed from library.'
                                );
                              }}
                              className="px-2 py-1 rounded bg-[#EF4444] text-white text-[10px] font-bold cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteLogoId(null)}
                              className="px-2 py-1 rounded border border-slate-300 dark:border-[#30445F] text-[10px] font-semibold text-slate-600 dark:text-[#AAB6C8] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLogoId(item.id)}
                            className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-white mb-1.5">
                Site Display Name
              </label>
              <input
                type="text"
                maxLength={40}
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-white mb-1.5">
                Opening Splash Animation
              </label>
              <select
                value={openingAnimation}
                onChange={(e) => setOpeningAnimation(e.target.value as OpeningAnimationStyle)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              >
                <option value="kinetic">SwariBet Kinetic Orbit (Default)</option>
                <option value="emerald">Emerald Pitch Surge</option>
                <option value="gold">Championship Gold Crest</option>
                <option value="none">Disabled (Instant Load)</option>
              </select>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-white">
                  Custom Opening Animation Media
                </span>
                {openingAnimationUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpeningAnimationUrl('');
                      void persistBrandingNow({ openingAnimationUrl: '' }, 'Custom opening animation deleted.');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#EF4444] hover:opacity-80 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
              <FileUploaderRegular
                pubkey={UPLOADCARE_PUBKEY}
                sourceList="local, url, camera"
                multiple={false}
                imgOnly={false}
                onCommonUploadSuccess={(state) => {
                  const asset = extractUploadAsset(state, false);
                  if (asset) {
                    setOpeningAnimationUrl(asset.url);
                    void persistBrandingNow(
                      { openingAnimationUrl: asset.url },
                      'Opening animation media uploaded and saved permanently.'
                    );
                  }
                }}
              />
              <input
                type="url"
                value={openingAnimationUrl}
                onChange={(e) => setOpeningAnimationUrl(e.target.value)}
                placeholder="Optional GIF / Lottie / MP4 / Image URL"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-4 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-[#A3F500]" />
                  <span>Casino Game Cover Images ({CASINO_GAMES.length} Games)</span>
                </span>
                <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
                  Select any casino game below to upload your own cover image or paste a URL ({Object.keys(casinoGameImages).length} customized).
                </p>
              </div>
              {casinoGameImages[selectedCasinoGameId] && (
                <button
                  type="button"
                  onClick={() => {
                    const nextMap = { ...casinoGameImages };
                    delete nextMap[selectedCasinoGameId];
                    setCasinoGameImages(nextMap);
                    void persistBrandingNow(
                      { casinoGameImages: nextMap },
                      'Custom game cover cleared back to default artwork.'
                    );
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#EF4444] hover:opacity-80 cursor-pointer self-start sm:self-auto"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Reset Cover</span>
                </button>
              )}
            </div>

            {(() => {
              const chosenGame =
                CASINO_GAMES.find((g) => g.id === selectedCasinoGameId) || CASINO_GAMES[0];
              const activeCover =
                casinoGameImages[selectedCasinoGameId] || chosenGame?.imageUrl || '';
              return (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                  <div className="md:col-span-5 flex flex-col gap-2">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8]">
                      Select Casino Game
                    </label>
                    <select
                      value={selectedCasinoGameId}
                      onChange={(e) => setSelectedCasinoGameId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                    >
                      {CASINO_GAMES.map((g) => (
                        <option key={g.id} value={g.id}>
                          {casinoGameImages[g.id] ? '★ ' : ''}
                          {g.title} ({g.provider})
                        </option>
                      ))}
                    </select>

                    {activeCover && (
                      <div className="w-full h-36 rounded-xl overflow-hidden border border-slate-200 dark:border-[#30445F] bg-[#071426] flex items-center justify-center">
                        <img
                          src={activeCover}
                          alt={chosenGame?.title || 'Casino game cover'}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-7 flex flex-col gap-2.5">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8]">
                      Upload New Cover for {chosenGame?.title}
                    </span>
                    <FileUploaderRegular
                      pubkey={UPLOADCARE_PUBKEY}
                      sourceList="local, url, camera"
                      multiple={false}
                      imgOnly
                      onCommonUploadSuccess={(state) => {
                        const asset = extractUploadAsset(state, true);
                        if (asset && chosenGame) {
                          const nextMap = { ...casinoGameImages, [chosenGame.id]: asset.url };
                          setCasinoGameImages(nextMap);
                          void persistBrandingNow(
                            { casinoGameImages: nextMap },
                            `${chosenGame.title} cover image saved permanently.`
                          );
                        }
                      }}
                    />
                    <input
                      type="url"
                      value={casinoGameImages[selectedCasinoGameId] || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCasinoGameImages((prev) => {
                          const copy = { ...prev };
                          if (val.trim()) copy[selectedCasinoGameId] = val;
                          else delete copy[selectedCasinoGameId];
                          return copy;
                        });
                      }}
                      placeholder="Or paste custom cover image URL for this game"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                    />
                  </div>
                </div>
              );
            })()}

            {Object.keys(casinoGameImages).length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-[#30445F] flex flex-col gap-2">
                <div className="text-[11px] font-bold text-slate-700 dark:text-white">
                  Saved Custom Game Covers ({Object.keys(casinoGameImages).length}) — Delete 1 by 1
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {Object.entries(casinoGameImages).map(([gameId, imgUrl]) => {
                    const g = CASINO_GAMES.find((x) => x.id === gameId);
                    return (
                      <div
                        key={gameId}
                        className="rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] p-2 flex items-center gap-2.5"
                      >
                        <img
                          src={imgUrl}
                          alt={g?.title || gameId}
                          className="w-11 h-11 rounded object-cover border border-slate-300 dark:border-[#30445F] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {g?.title || gameId}
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <button
                              type="button"
                              onClick={() => setSelectedCasinoGameId(gameId)}
                              className="text-[10px] font-semibold text-[#00B8FF] hover:underline cursor-pointer"
                            >
                              Select
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nextMap = { ...casinoGameImages };
                                delete nextMap[gameId];
                                setCasinoGameImages(nextMap);
                                void persistBrandingNow(
                                  { casinoGameImages: nextMap },
                                  `Removed custom cover for ${g?.title || gameId}.`
                                );
                              }}
                              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#EF4444] hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] text-[#071426] text-xs font-extrabold cursor-pointer min-h-[42px]"
            >
              {busy ? 'Saving...' : 'Save Branding & Animation'}
            </button>
          </div>
        </form>
      )}

      {/* TAB: SLIDESHOW POSTERS & JACKPOT BACKGROUNDS (IMAGES & VIDEOS) */}
      {tab === 'slideshow' && (
        <div className="flex flex-col gap-5">
          {/* Jackpot Prize & Betting Entry Price Controls */}
          <div className="rounded-2xl border border-[#22C55E]/35 bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#22C55E]" />
                  <span>Jackpot Prize to Win &amp; Entry Price</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-0.5">
                  Change the prize pool and ticket betting price for Mega &amp; Daily Jackpots. Updates everywhere immediately.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void persistBrandingNow({}, 'Jackpot prize & entry prices updated live.')
                }
                className="px-4 py-2 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] text-[#071426] text-xs font-extrabold cursor-pointer shrink-0 min-h-[38px]"
              >
                {busy ? 'Saving...' : 'Save Jackpot Prices'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-bold text-slate-600 dark:text-[#AAB6C8]">
                  Mega Jackpot Prize (KES)
                </span>
                <input
                  type="number"
                  min={100}
                  max={10000000000}
                  value={megaJackpotPrize}
                  onChange={(e) => setMegaJackpotPrize(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-bold text-slate-600 dark:text-[#AAB6C8]">
                  Mega Betting Price (KES)
                </span>
                <input
                  type="number"
                  min={1}
                  max={1000000}
                  value={megaJackpotStake}
                  onChange={(e) => setMegaJackpotStake(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-bold text-slate-600 dark:text-[#AAB6C8]">
                  Daily Jackpot Prize (KES)
                </span>
                <input
                  type="number"
                  min={100}
                  max={10000000000}
                  value={dailyJackpotPrize}
                  onChange={(e) => setDailyJackpotPrize(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-bold text-slate-600 dark:text-[#AAB6C8]">
                  Daily Betting Price (KES)
                </span>
                <input
                  type="number"
                  min={1}
                  max={1000000}
                  value={dailyJackpotStake}
                  onChange={(e) => setDailyJackpotStake(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </label>
            </div>
          </div>

          {/* Jackpot Hero Card Backgrounds */}
          <div className="rounded-2xl border border-[#FFB020]/35 bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#FFB020]" />
                  <span>Jackpot Hero Backgrounds (Image or Video Behind Mega &amp; Daily Jackpot)</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-0.5">
                  Upload any full-size image or looping video to display behind the SwariBet Mega Jackpot and Daily Jackpot cards.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void persistBrandingNow({}, 'Jackpot background media saved permanently.')}
                className="px-4 py-2 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] text-[#071426] text-xs font-extrabold cursor-pointer shrink-0 min-h-[38px]"
              >
                {busy ? 'Saving...' : 'Save Jackpot Backgrounds'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Mega Jackpot Background */}
              <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    SwariBet Mega Jackpot (KES {Number(megaJackpotPrize || 50000000).toLocaleString('en-KE')})
                  </span>
                  {megaJackpotBgUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setMegaJackpotBgUrl('');
                        setMegaJackpotBgType('image');
                        void persistBrandingNow(
                          { megaJackpotBgUrl: '', megaJackpotBgType: 'image' },
                          'Mega Jackpot background cleared.'
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                <FileUploaderRegular
                  pubkey={UPLOADCARE_PUBKEY}
                  sourceList="local, url, camera"
                  multiple={false}
                  imgOnly={false}
                  onCommonUploadSuccess={(state) => {
                    const asset = extractUploadAsset(state, false);
                    if (asset) {
                      setMegaJackpotBgUrl(asset.url);
                      setMegaJackpotBgType(asset.mediaType);
                      void persistBrandingNow(
                        { megaJackpotBgUrl: asset.url, megaJackpotBgType: asset.mediaType },
                        'Mega Jackpot background uploaded & activated.'
                      );
                    }
                  }}
                />

                {megaJackpotBgUrl && (
                  <div className="w-full rounded-lg overflow-hidden bg-[#071426] border border-[#30445F] flex items-center justify-center">
                    {isVideoMedia(megaJackpotBgUrl, megaJackpotBgType) ? (
                      <video
                        src={megaJackpotBgUrl}
                        controls
                        autoPlay
                        muted
                        loop
                        playsInline
                        className="w-full max-h-48 object-contain"
                      />
                    ) : (
                      <img
                        src={megaJackpotBgUrl}
                        alt="Mega Jackpot Background Preview"
                        className="w-full max-h-48 object-contain"
                      />
                    )}
                  </div>
                )}

                <input
                  type="url"
                  value={megaJackpotBgUrl}
                  onChange={(e) => {
                    setMegaJackpotBgUrl(e.target.value);
                    setMegaJackpotBgType(isVideoMedia(e.target.value) ? 'video' : 'image');
                  }}
                  placeholder="Paste Mega Jackpot Image or Video URL"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>

              {/* Daily Jackpot Background */}
              <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    SwariBet Daily Jackpot (KES {Number(dailyJackpotPrize || 2500000).toLocaleString('en-KE')})
                  </span>
                  {dailyJackpotBgUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setDailyJackpotBgUrl('');
                        setDailyJackpotBgType('image');
                        void persistBrandingNow(
                          { dailyJackpotBgUrl: '', dailyJackpotBgType: 'image' },
                          'Daily Jackpot background cleared.'
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                <FileUploaderRegular
                  pubkey={UPLOADCARE_PUBKEY}
                  sourceList="local, url, camera"
                  multiple={false}
                  imgOnly={false}
                  onCommonUploadSuccess={(state) => {
                    const asset = extractUploadAsset(state, false);
                    if (asset) {
                      setDailyJackpotBgUrl(asset.url);
                      setDailyJackpotBgType(asset.mediaType);
                      void persistBrandingNow(
                        { dailyJackpotBgUrl: asset.url, dailyJackpotBgType: asset.mediaType },
                        'Daily Jackpot background uploaded & activated.'
                      );
                    }
                  }}
                />

                {dailyJackpotBgUrl && (
                  <div className="w-full rounded-lg overflow-hidden bg-[#071426] border border-[#30445F] flex items-center justify-center">
                    {isVideoMedia(dailyJackpotBgUrl, dailyJackpotBgType) ? (
                      <video
                        src={dailyJackpotBgUrl}
                        controls
                        autoPlay
                        muted
                        loop
                        playsInline
                        className="w-full max-h-48 object-contain"
                      />
                    ) : (
                      <img
                        src={dailyJackpotBgUrl}
                        alt="Daily Jackpot Background Preview"
                        className="w-full max-h-48 object-contain"
                      />
                    )}
                  </div>
                )}

                <input
                  type="url"
                  value={dailyJackpotBgUrl}
                  onChange={(e) => {
                    setDailyJackpotBgUrl(e.target.value);
                    setDailyJackpotBgType(isVideoMedia(e.target.value) ? 'video' : 'image');
                  }}
                  placeholder="Paste Daily Jackpot Image or Video URL"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>

              {/* SwariBet Native Casino Hero Background */}
              <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    SwariBet Native Casino Banner (Behind Real KES Wallet)
                  </span>
                  {casinoBgUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setCasinoBgUrl('');
                        setCasinoBgType('image');
                        void persistBrandingNow(
                          { casinoBgUrl: '', casinoBgType: 'image' },
                          'Casino hero background cleared.'
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                <FileUploaderRegular
                  pubkey={UPLOADCARE_PUBKEY}
                  sourceList="local, url, camera"
                  multiple={false}
                  imgOnly={false}
                  onCommonUploadSuccess={(state) => {
                    const asset = extractUploadAsset(state, false);
                    if (asset) {
                      setCasinoBgUrl(asset.url);
                      setCasinoBgType(asset.mediaType);
                      void persistBrandingNow(
                        { casinoBgUrl: asset.url, casinoBgType: asset.mediaType },
                        'Casino hero background uploaded & activated.'
                      );
                    }
                  }}
                />

                {casinoBgUrl && (
                  <div className="w-full rounded-lg overflow-hidden bg-[#071426] border border-[#30445F] flex items-center justify-center">
                    {isVideoMedia(casinoBgUrl, casinoBgType) ? (
                      <video
                        src={casinoBgUrl}
                        controls
                        autoPlay
                        muted
                        loop
                        playsInline
                        className="w-full max-h-48 object-contain"
                      />
                    ) : (
                      <img
                        src={casinoBgUrl}
                        alt="Casino Hero Background Preview"
                        className="w-full max-h-48 object-contain"
                      />
                    )}
                  </div>
                )}

                <input
                  type="url"
                  value={casinoBgUrl}
                  onChange={(e) => {
                    setCasinoBgUrl(e.target.value);
                    setCasinoBgType(isVideoMedia(e.target.value) ? 'video' : 'image');
                  }}
                  placeholder="Paste Casino Hero Image or Video URL"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>

              {/* Virtual Football Header Background */}
              <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    SwariBet Virtual Sports Header (Behind Virtual Matchday)
                  </span>
                  {virtualsBgUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setVirtualsBgUrl('');
                        setVirtualsBgType('image');
                        void persistBrandingNow(
                          { virtualsBgUrl: '', virtualsBgType: 'image' },
                          'Virtuals header background cleared.'
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                <FileUploaderRegular
                  pubkey={UPLOADCARE_PUBKEY}
                  sourceList="local, url, camera"
                  multiple={false}
                  imgOnly={false}
                  onCommonUploadSuccess={(state) => {
                    const asset = extractUploadAsset(state, false);
                    if (asset) {
                      setVirtualsBgUrl(asset.url);
                      setVirtualsBgType(asset.mediaType);
                      void persistBrandingNow(
                        { virtualsBgUrl: asset.url, virtualsBgType: asset.mediaType },
                        'Virtuals header background uploaded & activated.'
                      );
                    }
                  }}
                />

                {virtualsBgUrl && (
                  <div className="w-full rounded-lg overflow-hidden bg-[#071426] border border-[#30445F] flex items-center justify-center">
                    {isVideoMedia(virtualsBgUrl, virtualsBgType) ? (
                      <video
                        src={virtualsBgUrl}
                        controls
                        autoPlay
                        muted
                        loop
                        playsInline
                        className="w-full max-h-48 object-contain"
                      />
                    ) : (
                      <img
                        src={virtualsBgUrl}
                        alt="Virtuals Header Background Preview"
                        className="w-full max-h-48 object-contain"
                      />
                    )}
                  </div>
                )}

                <input
                  type="url"
                  value={virtualsBgUrl}
                  onChange={(e) => {
                    setVirtualsBgUrl(e.target.value);
                    setVirtualsBgType(isVideoMedia(e.target.value) ? 'video' : 'image');
                  }}
                  placeholder="Paste Virtuals Header Image or Video URL"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleAddSlideSubmit}
              className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3.5"
            >
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#A3F500]" />
                <span>Add Slideshow Poster (Image or Video)</span>
              </h2>

              <div className="rounded-xl border border-slate-200 dark:border-[#30445F] p-3 bg-slate-50 dark:bg-[#14243A] flex flex-col gap-2">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8]">
                  Upload Poster Image or Video (Uploadcare CDN)
                </span>
                <FileUploaderRegular
                  pubkey={UPLOADCARE_PUBKEY}
                  sourceList="local, url, camera"
                  multiple={false}
                  imgOnly={false}
                  onCommonUploadSuccess={(state) => {
                    const asset = extractUploadAsset(state, false);
                    if (asset) {
                      setSlideImageUrl(asset.url);
                      setSlideMediaType(asset.mediaType);
                    }
                  }}
                />
                {slideImageUrl && (
                  <div className="w-full rounded-lg overflow-hidden bg-[#071426] border border-[#30445F] flex items-center justify-center">
                    {isVideoMedia(slideImageUrl, slideMediaType) ? (
                      <video
                        src={slideImageUrl}
                        controls
                        autoPlay
                        muted
                        loop
                        playsInline
                        className="w-full max-h-52 object-contain"
                      />
                    ) : (
                      <img
                        src={slideImageUrl}
                        alt="Slide preview"
                        className="w-full max-h-52 object-contain"
                      />
                    )}
                  </div>
                )}
              </div>

            <input
              type="url"
              required
              value={slideImageUrl}
              onChange={(e) => {
                setSlideImageUrl(e.target.value);
                setSlideMediaType(isVideoMedia(e.target.value) ? 'video' : 'image');
              }}
              placeholder="Poster Image or Video URL (auto-filled on upload)"
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={slideKicker}
                onChange={(e) => setSlideKicker(e.target.value)}
                placeholder="Badge / Kicker"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
              <input
                type="text"
                value={slideCtaLabel}
                onChange={(e) => setSlideCtaLabel(e.target.value)}
                placeholder="Button label"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </div>
            <input
              type="text"
              required
              value={slideTitle}
              onChange={(e) => setSlideTitle(e.target.value)}
              placeholder="Poster Headline (e.g. Weekend Super Boost)"
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
            <textarea
              rows={2}
              value={slideSubtitle}
              onChange={(e) => setSlideSubtitle(e.target.value)}
              placeholder="Short promo subtitle..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
            <select
              value={slideTarget}
              onChange={(e) => setSlideTarget(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            >
              {TARGET_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] text-[#071426] text-xs font-extrabold cursor-pointer min-h-[42px]"
            >
              {busy ? 'Publishing...' : 'Publish to Hero Slideshow'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Active Slideshow Posters ({siteConfig.slides.length})
            </h3>
            {siteConfig.slides.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#AAB6C8] py-8 text-center">
                No custom slideshow posters yet. Add image or video promo posters on the left.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {siteConfig.slides.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-3 flex items-center gap-3"
                  >
                    {isVideoMedia(s.imageUrl, s.mediaType) ? (
                      <video
                        src={s.imageUrl}
                        autoPlay
                        muted
                        loop
                        playsInline
                        className="w-28 h-20 rounded-lg object-contain bg-[#071426] border border-[#30445F] shrink-0"
                      />
                    ) : (
                      <img
                        src={s.imageUrl}
                        alt={s.title}
                        className="w-28 h-20 rounded-lg object-contain bg-[#071426] border border-[#30445F] shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold uppercase text-[#FFB020]">{s.kicker}</div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {s.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8] truncate">
                        {s.ctaLabel} → {s.target}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyPosterLink(s.id)}
                      aria-label="Copy poster share link"
                      className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 dark:border-[#30445F] flex items-center justify-center text-slate-600 dark:text-[#AAB6C8] cursor-pointer"
                    >
                      {copiedId === s.id ? <Check className="w-4 h-4 text-[#22C55E]" /> : <Share2 className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleSlide(s.id, !s.active)}
                      aria-label={s.active ? 'Hide slide' : 'Show slide'}
                      className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 dark:border-[#30445F] flex items-center justify-center text-slate-600 dark:text-[#AAB6C8] cursor-pointer"
                    >
                      {s.active ? <Eye className="w-4 h-4 text-[#22C55E]" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteSlide(s.id)}
                      aria-label="Delete slide"
                      className="min-w-[36px] min-h-[36px] rounded-lg border border-[#EF4444]/30 text-[#EF4444] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* TAB: ADVERT POSTERS (IMAGES & VIDEOS) */}
      {tab === 'adverts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleAddAdvertSubmit}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3.5"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#A3F500]" />
              <span>Post Feed Advert (Image or Video)</span>
            </h2>

            <div className="rounded-xl border border-slate-200 dark:border-[#30445F] p-3 bg-slate-50 dark:bg-[#14243A] flex flex-col gap-2">
              <FileUploaderRegular
                pubkey={UPLOADCARE_PUBKEY}
                sourceList="local, url, camera"
                multiple={false}
                imgOnly={false}
                onCommonUploadSuccess={(state) => {
                  const asset = extractUploadAsset(state, false);
                  if (asset) {
                    setAdvImageUrl(asset.url);
                    setAdvMediaType(asset.mediaType);
                  }
                }}
              />
              {advImageUrl && (
                <div className="w-full rounded-lg overflow-hidden bg-[#071426] border border-[#30445F] flex items-center justify-center">
                  {isVideoMedia(advImageUrl, advMediaType) ? (
                    <video
                      src={advImageUrl}
                      controls
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="w-full max-h-52 object-contain"
                    />
                  ) : (
                    <img
                      src={advImageUrl}
                      alt="Advert preview"
                      className="w-full max-h-52 object-contain"
                    />
                  )}
                </div>
              )}
            </div>

            <input
              type="url"
              required
              value={advImageUrl}
              onChange={(e) => {
                setAdvImageUrl(e.target.value);
                setAdvMediaType(isVideoMedia(e.target.value) ? 'video' : 'image');
              }}
              placeholder="Advert Image or Video URL"
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={advBadge}
                onChange={(e) => setAdvBadge(e.target.value)}
                placeholder="Tag (e.g. Cashback)"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
              <input
                type="text"
                value={advCtaLabel}
                onChange={(e) => setAdvCtaLabel(e.target.value)}
                placeholder="CTA label"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </div>
            <input
              type="text"
              required
              value={advTitle}
              onChange={(e) => setAdvTitle(e.target.value)}
              placeholder="Advert Headline"
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
            <input
              type="text"
              value={advSubtitle}
              onChange={(e) => setAdvSubtitle(e.target.value)}
              placeholder="Short promo line"
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
            <select
              value={advTarget}
              onChange={(e) => setAdvTarget(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            >
              {TARGET_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] text-[#071426] text-xs font-extrabold cursor-pointer min-h-[42px]"
            >
              {busy ? 'Publishing...' : 'Post Advert Poster'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Posted Advert Posters ({siteConfig.adverts.length})
            </h3>
            {siteConfig.adverts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#AAB6C8] py-8 text-center">
                No feed advert posters posted yet.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {siteConfig.adverts.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-[#A3F500]/45 bg-[#071426] p-3 flex items-center gap-3 shadow-sm"
                  >
                    <div className="relative w-28 h-20 rounded-lg overflow-hidden border border-[#30445F] bg-black shrink-0">
                      {isVideoMedia(a.imageUrl, a.mediaType) ? (
                        <video
                          src={a.imageUrl}
                          autoPlay
                          muted
                          loop
                          playsInline
                          className="w-full h-full object-cover bg-black"
                        />
                      ) : (
                        <img
                          src={a.imageUrl}
                          alt={a.title}
                          className="w-full h-full object-cover bg-black"
                        />
                      )}
                      <img
                        src="/assets/aistudio/48uir294af.ucarecd.net-1280x800-full-20261217-101125_09d4fed9.png"
                        alt="SwariBet"
                        className="absolute bottom-1 left-1 w-6 h-6 rounded border border-[#A3F500]/70 object-cover bg-black"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded bg-[#FFB020]/15 border border-[#FFB020]/40 text-[9px] font-black uppercase text-[#FFB020]">
                          {a.badge}
                        </span>
                        <span className="text-[10px] font-black italic">
                          <span className="text-white">Swari</span>
                          <span className="text-[#A3F500]">Bet</span>
                        </span>
                      </div>
                      <div className="text-xs font-black italic text-white truncate mt-0.5">
                        {a.title}
                      </div>
                      <div className="text-[11px] text-[#AAB6C8] truncate">
                        {a.subtitle || `${a.ctaLabel} → ${a.target}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyPosterLink(a.id)}
                      aria-label="Copy advert share link"
                      className="min-w-[36px] min-h-[36px] rounded-lg border border-[#30445F] flex items-center justify-center text-[#AAB6C8] hover:text-white cursor-pointer"
                    >
                      {copiedId === a.id ? <Check className="w-4 h-4 text-[#22C55E]" /> : <Share2 className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleAdvert(a.id, !a.active)}
                      className="min-w-[36px] min-h-[36px] rounded-lg border border-[#30445F] text-[#AAB6C8] flex items-center justify-center cursor-pointer"
                    >
                      {a.active ? <Eye className="w-4 h-4 text-[#22C55E]" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteAdvert(a.id)}
                      className="min-w-[36px] min-h-[36px] rounded-lg border border-[#EF4444]/30 text-[#EF4444] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: FLASH ADVERTS (IMAGES & VIDEOS) */}
      {tab === 'flash' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleAddFlashSubmit}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3.5"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FFB020]" />
              <span>Create Flash Advert (Image or Video)</span>
            </h2>

            <div className="rounded-xl border border-slate-200 dark:border-[#30445F] p-3 bg-slate-50 dark:bg-[#14243A] flex flex-col gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8]">
                Optional Image or Video Graphic (Uploadcare)
              </span>
              <FileUploaderRegular
                pubkey={UPLOADCARE_PUBKEY}
                sourceList="local, url, camera"
                multiple={false}
                imgOnly={false}
                onCommonUploadSuccess={(state) => {
                  const asset = extractUploadAsset(state, false);
                  if (asset) {
                    setFlashImageUrl(asset.url);
                    setFlashMediaType(asset.mediaType);
                  }
                }}
              />
              {flashImageUrl && (
                <div className="w-full rounded-lg overflow-hidden bg-[#071426] border border-[#30445F] flex items-center justify-center">
                  {isVideoMedia(flashImageUrl, flashMediaType) ? (
                    <video
                      src={flashImageUrl}
                      controls
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="w-full max-h-52 object-contain"
                    />
                  ) : (
                    <img
                      src={flashImageUrl}
                      alt="Flash advert preview"
                      className="w-full max-h-52 object-contain"
                    />
                  )}
                </div>
              )}
            </div>

            <input
              type="url"
              value={flashImageUrl}
              onChange={(e) => {
                setFlashImageUrl(e.target.value);
                setFlashMediaType(isVideoMedia(e.target.value) ? 'video' : 'image');
              }}
              placeholder="Optional Image or Video URL"
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
            <input
              type="text"
              required
              value={flashTitle}
              onChange={(e) => setFlashTitle(e.target.value)}
              placeholder="Flash Headline (e.g. 50M Jackpot Closes Soon!)"
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
            <input
              type="text"
              value={flashMessage}
              onChange={(e) => setFlashMessage(e.target.value)}
              placeholder="Short promo message..."
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#AAB6C8] mb-1">
                  Stay Visible (sec)
                </label>
                <input
                  type="number"
                  min={3}
                  max={30}
                  value={flashDuration}
                  onChange={(e) =>
                    setFlashDuration(Math.max(3, Math.min(30, Number(e.target.value) || 3)))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#AAB6C8] mb-1">
                  Repeat Cooldown (sec, 5h = 18000)
                </label>
                <input
                  type="number"
                  min={15}
                  max={86400}
                  value={flashRepeat}
                  onChange={(e) =>
                    setFlashRepeat(Math.max(15, Math.min(86400, Number(e.target.value) || 18000)))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
              Active flash adverts display for 3 seconds, stay hidden for 5 hours across reloads, and rotate posters automatically.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={flashCtaLabel}
                onChange={(e) => setFlashCtaLabel(e.target.value)}
                placeholder="CTA label"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
              <select
                value={flashTarget}
                onChange={(e) => setFlashTarget(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              >
                {TARGET_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] text-[#071426] text-xs font-extrabold cursor-pointer min-h-[42px]"
            >
              {busy ? 'Scheduling...' : 'Save Flash Advert'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Scheduled Flash Adverts ({siteConfig.flashAdverts.filter((f) => f.active).length} active / {siteConfig.flashAdverts.length} total)
              </h3>
              {siteConfig.flashAdverts.some((f) => !f.active) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleActivateAllFlash()}
                  className="px-3 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16a34a] text-[#071426] text-[11px] font-extrabold cursor-pointer"
                >
                  Activate All
                </button>
              )}
            </div>
            {siteConfig.flashAdverts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#AAB6C8] py-8 text-center">
                No flash adverts scheduled. Create one to flash promos across user screens automatically.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {siteConfig.flashAdverts.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-3 flex items-center gap-3"
                  >
                    {f.imageUrl ? (
                      isVideoMedia(f.imageUrl, f.mediaType) ? (
                        <video
                          src={f.imageUrl}
                          autoPlay
                          muted
                          loop
                          playsInline
                          className="w-24 h-16 rounded-lg object-contain bg-[#071426] border border-[#30445F] shrink-0"
                        />
                      ) : (
                        <img
                          src={f.imageUrl}
                          alt={f.title}
                          className="w-24 h-16 rounded-lg object-contain bg-[#071426] border border-[#30445F] shrink-0"
                        />
                      )
                    ) : (
                      <div className="w-24 h-16 rounded-lg bg-[#FFB020]/15 border border-[#FFB020]/30 flex items-center justify-center text-[#FFB020] shrink-0">
                        <Sparkles className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {f.title}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase shrink-0 ${
                            f.active
                              ? 'bg-[#22C55E]/15 text-[#22C55E]'
                              : 'bg-[#64748B]/15 text-[#AAB6C8]'
                          }`}
                        >
                          {f.active ? 'ACTIVE' : 'PAUSED'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8] truncate mt-0.5">
                        Shows {f.durationSeconds === 7 ? 3 : f.durationSeconds || 3}s · cooldown{' '}
                        {!f.repeatSeconds || f.repeatSeconds < 18000 ? '5h (18000s)' : `${f.repeatSeconds}s`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPreviewFlash(f)}
                      title="Preview Flash Now"
                      className="px-2.5 py-1.5 rounded-lg bg-[#FFB020]/15 border border-[#FFB020]/30 text-[#FFB020] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>Test</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleFlashAdvert(f.id, !f.active)}
                      className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 dark:border-[#30445F] flex items-center justify-center cursor-pointer"
                    >
                      {f.active ? <Eye className="w-4 h-4 text-[#22C55E]" /> : <EyeOff className="w-4 h-4 text-[#AAB6C8]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteFlashAdvert(f.id)}
                      className="min-w-[36px] min-h-[36px] rounded-lg border border-[#EF4444]/30 text-[#EF4444] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: API INTEGRATIONS (PAYMENT API & SPORTS API) */}
      {tab === 'integrations' && (
        <form onSubmit={handleSaveIntegrationsSubmit} className="flex flex-col gap-5">
          <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Plug className="w-4 h-4 text-[#FFB020]" />
                <span>Payment API &amp; Sports Feed Integrations</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-0.5">
                Configure gateway credentials and sports data endpoints once — saved securely on the backend across restarts and server deployments.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSecrets((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#172A42] text-xs font-semibold text-slate-700 dark:text-white hover:border-[#00B8FF]/50 cursor-pointer shrink-0 transition-colors"
            >
              {showSecrets ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showSecrets ? 'Hide Secrets' : 'Show Secrets'}</span>
            </button>
          </div>

          <AdminBackendConnectionCard
            onBackendConnected={() => {
              void fetchFirebaseStatus();
              void fetchAdminDepositAccounts();
              if (gatewayTab === 'sasapay') {
                void fetchOutboundIp(true);
              }
            }}
          />

          {/* Firebase Control Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#00B8FF]" />
                  <span>Firebase Control</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-0.5">
                  Primary database for Sign-In, Google Sign-In, Sign-Up, Forgot Password, permissions, users, wallets, bets, and site settings.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void fetchFirebaseStatus()}
                  disabled={fbLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#172A42] text-xs font-semibold text-slate-700 dark:text-white hover:border-[#00B8FF]/50 cursor-pointer disabled:opacity-60 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${fbLoading ? 'animate-spin' : ''}`} />
                  <span>Check Status</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRunReadOnlyDiagnosis()}
                  disabled={fbDiagLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#FFB020]/40 bg-[#FFB020]/10 hover:bg-[#FFB020]/20 text-xs font-semibold text-[#FFB020] cursor-pointer disabled:opacity-60 transition-colors"
                >
                  <Activity className={`w-3.5 h-3.5 ${fbDiagLoading ? 'animate-pulse' : ''}`} />
                  <span>{fbDiagLoading ? 'Diagnosing...' : 'Run Read-Only Diagnosis'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSyncBothDatabases()}
                  disabled={fbLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#00B8FF] hover:bg-[#33c7ff] text-[#071426] text-xs font-extrabold cursor-pointer disabled:opacity-60 transition-colors"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Sync Database</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/5 p-3.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Firebase (Primary) — Auth &amp; Core Data
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    fbStatus?.primary?.status === 'ok'
                      ? 'bg-[#22C55E]/15 text-[#22C55E]'
                      : fbStatus?.primary?.status === 'permission_denied'
                      ? 'bg-[#FFB020]/15 text-[#FFB020]'
                      : fbStatus?.primary?.status === 'error'
                      ? 'bg-[#EF4444]/15 text-[#EF4444]'
                      : 'bg-[#22C55E]/15 text-[#22C55E]'
                  }`}
                >
                  {fbStatus?.primary?.status === 'ok'
                    ? 'Primary · Connected'
                    : fbStatus?.primary?.status === 'permission_denied'
                    ? 'Primary · IAM Pending'
                    : fbStatus?.primary?.status === 'error'
                    ? fbStatus.primary.message || 'Check Failed'
                    : 'Primary Active'}
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-600 dark:text-[#AAB6C8] break-all">
                Project: {FIREBASE_PROJECTS.authProjectId}
              </div>
              <div className="text-[10px] font-mono text-slate-500 dark:text-[#64748B] break-all">
                DB: {FIREBASE_PROJECTS.authDatabaseId}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
                Primary database for Google Sign-In, Phone/Email Sign-Up, Forgot Password, permissions, users, wallets, bets, and site settings.
              </p>
            </div>

            {fbDiag && (
              <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3.5 flex flex-col gap-2.5 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    Read-Only Firestore Diagnostic Results
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-[#AAB6C8]">
                    Auth source: {fbDiag.credentialSource} · {new Date(fbDiag.checkedAtIso).toLocaleTimeString()}
                  </span>
                </div>
                {fbDiag.primary && (() => {
                  const item = fbDiag.primary;
                  const isOk = item.status === 'ok';
                  return (
                    <div
                      className={`rounded-lg border p-2.5 font-mono flex flex-col gap-1 ${
                        isOk
                          ? 'border-[#22C55E]/30 bg-[#22C55E]/5'
                          : 'border-[#FFB020]/30 bg-[#FFB020]/5'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold uppercase text-slate-900 dark:text-white">
                          {item.role} ({item.projectId})
                        </span>
                        <span className={isOk ? 'text-[#22C55E] font-bold' : 'text-[#FFB020] font-bold'}>
                          {item.status} · {item.latencyMs}ms
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-[#AAB6C8] break-all">
                        DB: {item.databaseId}
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-[#AAB6C8]">
                        {item.appName ? `app: ${item.appName} · ` : ''}code: {String(item.code ?? 'n/a')} · cred: {item.credentialSource}
                        {typeof item.docExists === 'boolean' ? ` · docExists: ${String(item.docExists)}` : ''}
                      </div>
                      {item.message && (
                        <div className="text-[10px] text-slate-700 dark:text-white break-words">
                          {item.message}
                        </div>
                      )}
                    </div>
                  );
                })()}
                {fbDiag.primary?.status === 'permission_denied' && (
                  <p className="text-[11px] text-amber-700 dark:text-[#FFB020] leading-relaxed">
                    IAM access missing: grant <strong>Cloud Datastore User (roles/datastore.user)</strong> to{' '}
                    <span className="font-mono break-all">
                      ais-sandbox@ais-us-east1-90b031df00a54bb29.iam.gserviceaccount.com
                    </span>{' '}
                    on the affected project (or upload a project service-account JSON below).
                  </p>
                )}
              </div>
            )}

            {fbSyncMsg && (
              <div className="text-xs font-medium px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-100 dark:bg-[#172A42] text-slate-700 dark:text-white">
                {fbSyncMsg}
              </div>
            )}

            <AdminFirebaseServerCard
              defaultProjectId={FIREBASE_PROJECTS.authProjectId}
              onStatusUpdated={() => void fetchFirebaseStatus()}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Payment Gateways Card — Separate Tabbed Areas with 1-by-1 Activation */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#22C55E]" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Payment Gateways (Money In &amp; Money Out)
                  </h3>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    integrationStatus?.paymentConfigured || integrationStatus?.withdrawConfigured
                      ? 'bg-[#22C55E]/15 text-[#22C55E]'
                      : 'bg-[#EF4444]/15 text-[#EF4444]'
                  }`}
                >
                  {integrationStatus?.paymentConfigured || integrationStatus?.withdrawConfigured
                    ? `${integrationStatus?.activeGateways?.length || 1} Active`
                    : 'None Active'}
                </span>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
                Configure <strong>SasaPay</strong> (M-Pesa / Airtel / Kenya) and <strong>AstroPay</strong> (Global Wallet &amp; Cards) side-by-side.
                Historical transaction records from prior providers remain preserved in the ledger.
              </p>

              <AdminSasaPayPanel />

              {/* Gateway Sub-Tabs (SasaPay & AstroPay) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#071426] border border-slate-200 dark:border-[#30445F]">
                {(
                  [
                    { id: 'sasapay', name: 'SasaPay (M-Pesa / Kenya)' },
                    { id: 'astropay', name: 'AstroPay (Global Wallet & Cards)' },
                  ] as const
                ).map((gTab) => {
                  const gw = paymentForm.gateways[gTab.id];
                  const isSelected = gatewayTab === gTab.id;
                  const isTabPrimary = paymentForm.primaryProvider === gTab.id;
                  return (
                    <button
                      key={gTab.id}
                      type="button"
                      onClick={() => {
                        setGatewayTab(gTab.id);
                        setStatusMsg(null);
                      }}
                      className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-white dark:bg-[#172A42] text-slate-950 dark:text-white shadow-sm border border-[#A3F500]/60'
                          : 'text-slate-600 dark:text-[#AAB6C8] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="truncate">{gTab.name}</span>
                      <span className="flex items-center gap-1 shrink-0">
                        {isTabPrimary && (
                          <span className="text-[9px] font-extrabold uppercase text-[#FFB020]">
                            Primary
                          </span>
                        )}
                        <span
                          className={`w-2 h-2 rounded-full ${
                            gw?.enabled ? 'bg-[#22C55E]' : 'bg-[#64748B]'
                          }`}
                          title={gw?.enabled ? 'Active' : 'Inactive'}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>

              {(() => {
                const activeGw =
                  paymentForm.gateways[gatewayTab] || adminIntegrations.payment.gateways[gatewayTab];
                const patchActiveGw = (patch: Partial<PaymentGatewayConfig>) => {
                  setPaymentForm((prev) => ({
                    ...prev,
                    gateways: {
                      ...prev.gateways,
                      [gatewayTab]: {
                        ...(prev.gateways[gatewayTab] || adminIntegrations.payment.gateways[gatewayTab]),
                        ...patch,
                      },
                    },
                  }));
                };

                const isPrimary = paymentForm.primaryProvider === gatewayTab;

                return (
                  <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-4 flex flex-col gap-3.5">
                    {/* Top Row: Individual 1-by-1 Activation Switch + Default Priority */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-[#30445F]">
                      <div>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{activeGw.label} Configuration</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              activeGw.enabled
                                ? 'bg-[#22C55E]/15 text-[#22C55E]'
                                : 'bg-[#64748B]/20 text-[#AAB6C8]'
                            }`}
                          >
                            {activeGw.enabled ? 'Active' : 'Deactivated'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8] mt-0.5">
                          {gatewayTab === 'sasapay'
                            ? 'Real-Time M-Pesa C2B STK Money In & B2C Money Out via SasaPay'
                            : gatewayTab === 'astropay'
                            ? 'Global AstroPay OneTouch Hosted Deposits & Cashouts (HMAC-SHA256 Signed · SWARI SHOP Descriptor)'
                            : gatewayTab === 'paystack'
                            ? 'Paystack M-Pesa Mobile Money & Card Money In / Transfers Money Out'
                            : gatewayTab === 'daraja'
                            ? 'Safaricom M-Pesa Daraja Lipa Na M-Pesa & B2C'
                            : 'Compatible Custom HTTPS Payment Provider (with AI Real-Settings Helper)'}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isPrimary}
                          onClick={() =>
                            setPaymentForm((prev) => ({ ...prev, primaryProvider: gatewayTab }))
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                            isPrimary
                              ? 'border-[#FFB020]/50 bg-[#FFB020]/15 text-[#FFB020] cursor-default'
                              : 'border-slate-300 dark:border-[#30445F] text-slate-600 dark:text-[#AAB6C8] hover:border-[#FFB020]/50 cursor-pointer'
                          }`}
                        >
                          {isPrimary ? 'Primary Gateway' : 'Set as Primary'}
                        </button>

                        <button
                          type="button"
                          disabled={togglingGateway === gatewayTab}
                          onClick={() => void handleToggleSingleGateway(gatewayTab)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                            activeGw.enabled
                              ? 'bg-[#22C55E] hover:bg-[#1fb355] text-[#071426]'
                              : 'bg-slate-200 dark:bg-[#172A42] hover:bg-slate-300 dark:hover:bg-[#1e3552] text-slate-700 dark:text-white border border-transparent dark:border-[#30445F]'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>
                            {togglingGateway === gatewayTab
                              ? 'Updating...'
                              : activeGw.enabled
                              ? 'Deactivate'
                              : 'Activate'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Money In / Money Out & Environment */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(activeGw.allowDeposit)}
                          onChange={(e) => patchActiveGw({ allowDeposit: e.target.checked })}
                          className="accent-[#A3F500]"
                        />
                        Allow Money In (Deposits)
                      </label>
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(activeGw.allowWithdraw)}
                          onChange={(e) => patchActiveGw({ allowWithdraw: e.target.checked })}
                          className="accent-[#A3F500]"
                        />
                        Allow Money Out (Payouts)
                      </label>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                          Environment
                        </label>
                        <select
                          value={activeGw.environment || 'sandbox'}
                          onChange={(e) => {
                            const environment =
                              e.target.value === 'production' ? 'production' : 'sandbox';
                            let nextBase = activeGw.baseUrl;
                            if (
                              gatewayTab === 'sasapay' &&
                              (!nextBase || nextBase.includes('sasapay.app'))
                            ) {
                              nextBase =
                                environment === 'production'
                                  ? 'https://api.sasapay.app/api/v1'
                                  : 'https://sandbox.sasapay.app/api/v1';
                            } else if (
                              gatewayTab === 'astropay' &&
                              (!nextBase || nextBase.includes('astropay.com'))
                            ) {
                              nextBase =
                                environment === 'production'
                                  ? 'https://onetouch-api.astropay.com'
                                  : 'https://onetouch-api-sandbox.astropay.com';
                            } else if (
                              gatewayTab === 'paystack' &&
                              (!nextBase || nextBase.includes('paystack.co'))
                            ) {
                              nextBase = 'https://api.paystack.co';
                            } else if (
                              gatewayTab === 'daraja' &&
                              (!nextBase || nextBase.includes('safaricom.co.ke'))
                            ) {
                              nextBase =
                                environment === 'production'
                                  ? 'https://api.safaricom.co.ke'
                                  : 'https://sandbox.safaricom.co.ke';
                            }
                            patchActiveGw({ environment, baseUrl: nextBase });
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                        >
                          <option value="sandbox">Sandbox / Test</option>
                          <option value="production">Production / Live</option>
                        </select>
                      </div>
                    </div>

                    {/* Base URL & Gateway Display Label / SasaPay Paybill & Till */}
                    {gatewayTab === 'sasapay' ? (
                      <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                              SasaPay Paybill Number
                            </label>
                            <input
                              value={activeGw.paybillCode || ''}
                              onChange={(e) => {
                                const paybillCode = e.target.value;
                                const mode = activeGw.defaultMerchantType || 'paybill';
                                const nextMerchant =
                                  mode === 'till'
                                    ? (activeGw.tillCode || '').trim() || paybillCode.trim()
                                    : paybillCode.trim() || (activeGw.tillCode || '').trim();
                                patchActiveGw({
                                  paybillCode,
                                  merchantCode: nextMerchant || activeGw.merchantCode,
                                });
                              }}
                              placeholder="e.g. 4099xxx (Paybill)"
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                              SasaPay Till Number
                            </label>
                            <input
                              value={activeGw.tillCode || ''}
                              onChange={(e) => {
                                const tillCode = e.target.value;
                                const mode = activeGw.defaultMerchantType || 'paybill';
                                const nextMerchant =
                                  mode === 'till'
                                    ? tillCode.trim() || (activeGw.paybillCode || '').trim()
                                    : (activeGw.paybillCode || '').trim() || tillCode.trim();
                                patchActiveGw({
                                  tillCode,
                                  merchantCode: nextMerchant || activeGw.merchantCode,
                                });
                              }}
                              placeholder="e.g. 812xxxx (Till)"
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                              Default Collection Account
                            </label>
                            <select
                              value={activeGw.defaultMerchantType || 'paybill'}
                              onChange={(e) => {
                                const defaultMerchantType =
                                  e.target.value === 'till' ? 'till' : 'paybill';
                                const pb = (activeGw.paybillCode || '').trim();
                                const tl = (activeGw.tillCode || '').trim();
                                const nextMerchant =
                                  defaultMerchantType === 'till' ? tl || pb : pb || tl;
                                patchActiveGw({
                                  defaultMerchantType,
                                  ...(nextMerchant ? { merchantCode: nextMerchant } : {}),
                                });
                              }}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                            >
                              <option value="paybill">Paybill Number</option>
                              <option value="till">Till Number</option>
                            </select>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                              Active Merchant Code (Auto-synced or Override)
                            </label>
                            <input
                              value={activeGw.merchantCode}
                              onChange={(e) => patchActiveGw({ merchantCode: e.target.value })}
                              placeholder="Active Paybill or Till Merchant Code"
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                              Gateway Base URL (HTTPS)
                            </label>
                            <input
                              type="url"
                              required
                              value={activeGw.baseUrl}
                              onChange={(e) => patchActiveGw({ baseUrl: e.target.value })}
                              placeholder="https://api.sasapay.app/api/v1"
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {gatewayTab === 'custom' ? (
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                              Gateway Display Label
                            </label>
                            <input
                              value={activeGw.label}
                              onChange={(e) => patchActiveGw({ label: e.target.value })}
                              placeholder="Custom Gateway"
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                            />
                          </div>
                        ) : gatewayTab === 'daraja' ? (
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                              Business Shortcode (Paybill / Till)
                            </label>
                            <input
                              value={activeGw.shortcode}
                              onChange={(e) => patchActiveGw({ shortcode: e.target.value })}
                              placeholder="e.g. 174379"
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                            />
                          </div>
                        ) : gatewayTab === 'astropay' ? (
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                              AstroPay Merchant Reference / Label (Optional)
                            </label>
                            <input
                              value={activeGw.merchantCode}
                              onChange={(e) => patchActiveGw({ merchantCode: e.target.value })}
                              placeholder="SWARI SHOP"
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                            />
                          </div>
                        ) : (
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                              Paystack Subaccount / Split Code (Optional)
                            </label>
                            <input
                              value={activeGw.merchantCode}
                              onChange={(e) => patchActiveGw({ merchantCode: e.target.value })}
                              placeholder="Optional ACCT_... subaccount code"
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                            />
                          </div>
                        )}

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                            Gateway Base URL (HTTPS)
                          </label>
                          <input
                            type="url"
                            required
                            value={activeGw.baseUrl}
                            onChange={(e) => patchActiveGw({ baseUrl: e.target.value })}
                            placeholder="https://..."
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                          />
                        </div>
                      </div>
                    )}

                    {/* Credentials Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                          {gatewayTab === 'daraja'
                            ? 'Daraja Consumer Key'
                            : gatewayTab === 'sasapay'
                            ? 'SasaPay Client ID'
                            : gatewayTab === 'astropay'
                            ? 'AstroPay API Key (Merchant-Gateway-Api-Key)'
                            : gatewayTab === 'paystack'
                            ? 'Paystack Public Key (pk_live_... / pk_test_...)'
                            : 'API Key / Client ID'}
                        </label>
                        <input
                          type={showSecrets ? 'text' : 'password'}
                          value={activeGw.apiKey}
                          onChange={(e) => patchActiveGw({ apiKey: e.target.value })}
                          autoComplete="off"
                          placeholder={
                            gatewayTab === 'paystack'
                              ? 'pk_test_... or pk_live_...'
                              : gatewayTab === 'astropay'
                              ? 'Paste AstroPay API Key'
                              : 'Enter key / Client ID'
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                          {gatewayTab === 'daraja'
                            ? 'Daraja Consumer Secret'
                            : gatewayTab === 'sasapay'
                            ? 'SasaPay Client Secret'
                            : gatewayTab === 'astropay'
                            ? 'AstroPay Secret Key (HMAC Signature)'
                            : gatewayTab === 'paystack'
                            ? 'Paystack Secret Key (sk_live_... / sk_test_...)'
                            : 'Secret Key'}
                        </label>
                        <input
                          type={showSecrets ? 'text' : 'password'}
                          value={activeGw.secretKey}
                          onChange={(e) => patchActiveGw({ secretKey: e.target.value })}
                          autoComplete="off"
                          placeholder={
                            gatewayTab === 'paystack'
                              ? 'sk_test_... or sk_live_...'
                              : gatewayTab === 'astropay'
                              ? 'Paste AstroPay Secret Key'
                              : 'Enter secret key'
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                        />
                      </div>
                    </div>

                    {/* Daraja extra credentials vs Webhook Secret */}
                    {gatewayTab === 'daraja' ? (
                      <>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                            Lipa Na M-Pesa Online Passkey
                          </label>
                          <input
                            type={showSecrets ? 'text' : 'password'}
                            value={activeGw.passkey}
                            onChange={(e) => patchActiveGw({ passkey: e.target.value })}
                            autoComplete="off"
                            placeholder="Safaricom STK Passkey"
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                              B2C Initiator Name (For Money Out)
                            </label>
                            <input
                              value={activeGw.initiatorName}
                              onChange={(e) => patchActiveGw({ initiatorName: e.target.value })}
                              placeholder="e.g. testapi"
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                              B2C Security Credential
                            </label>
                            <input
                              type={showSecrets ? 'text' : 'password'}
                              value={activeGw.securityCredential}
                              onChange={(e) =>
                                patchActiveGw({ securityCredential: e.target.value })
                              }
                              autoComplete="off"
                              placeholder="Encrypted Daraja security credential"
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                          Webhook / IPN Signing Secret
                        </label>
                        <input
                          type={showSecrets ? 'text' : 'password'}
                          value={activeGw.webhookSecret}
                          onChange={(e) => patchActiveGw({ webhookSecret: e.target.value })}
                          autoComplete="off"
                          placeholder="HMAC-SHA256 signing secret (if supplied by provider)"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                        />
                      </div>
                    )}

                    {/* Callback & IPN URLs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                          Callback URL
                        </label>
                        <input
                          type="url"
                          value={activeGw.callbackUrl}
                          onChange={(e) => patchActiveGw({ callbackUrl: e.target.value })}
                          placeholder={buildApiUrl(`/api/${gatewayTab}/callback`)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                        />
                      </div>
                      {(gatewayTab === 'sasapay' || gatewayTab === 'paystack') && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                            {gatewayTab === 'paystack'
                              ? 'Webhook URL (HMAC-SHA512)'
                              : 'IPN Notification URL'}
                          </label>
                          <input
                            type="url"
                            value={activeGw.ipnUrl}
                            onChange={(e) => patchActiveGw({ ipnUrl: e.target.value })}
                            placeholder={
                              gatewayTab === 'paystack'
                                ? buildApiUrl('/api/paystack/webhook')
                                : buildApiUrl(`/api/${gatewayTab}/ipn`)
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                          />
                        </div>
                      )}
                    </div>

                    {gatewayTab === 'sasapay' && (
                      <div className="flex flex-col gap-2.5">
                        <div className="rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 px-3 py-2.5 text-[11px] text-emerald-800 dark:text-white leading-relaxed">
                          <strong className="text-[#22C55E]">Real-Time M-Pesa STK &amp; Strict Payout Guard:</strong> Deposits send an M-Pesa PIN prompt immediately and wait until SasaPay confirms real payment before crediting the player&apos;s wallet. Withdrawals strictly block any amount above the player&apos;s confirmed real cash balance.
                        </div>
                        <div className="rounded-lg border border-[#FFB020]/35 bg-[#FFB020]/10 px-3 py-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-amber-800 dark:text-[#FFB020]">
                              Server Outbound IP to Whitelist in SasaPay
                            </div>
                            <div className="text-[11px] text-amber-900/80 dark:text-[#AAB6C8] mt-0.5 leading-snug">
                              Add this verified server outbound IP to your SasaPay Developer Portal IP whitelist if Client ID/Secret returns Unauthorized. Visitor browser IPs are never used.
                            </div>
                            {outboundIp && (
                              <div className="text-[11px] text-emerald-700 dark:text-[#22C55E] mt-1 font-medium">
                                Verified via {outboundIpMeta?.source || 'HTTPS lookup'} (
                                {outboundIpMeta?.runtime === 'infinityfree_php'
                                  ? 'InfinityFree PHP server'
                                  : 'Node.js backend'}
                                )
                                {outboundIpMeta?.checkedAtIso
                                  ? ` · ${new Date(outboundIpMeta.checkedAtIso).toLocaleTimeString()}`
                                  : ''}
                              </div>
                            )}
                            {outboundIp && outboundIpMeta?.sharedHostingNotice && (
                              <div className="text-[11px] text-amber-800 dark:text-[#FFB020] mt-1 leading-snug">
                                {outboundIpMeta.sharedHostingNotice}
                              </div>
                            )}
                            {!outboundIp && !outboundIpLoading && (
                              <div
                                role="alert"
                                className="text-[11px] text-[#EF4444] mt-1.5 font-medium leading-snug"
                              >
                                {outboundIpError ||
                                  'Server outbound IP could not be verified: outbound HTTPS detection failed or was blocked by this host.'}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <code className="px-2.5 py-1.5 rounded-md border border-[#FFB020]/35 bg-white dark:bg-[#071426] text-xs font-mono font-bold text-slate-900 dark:text-white select-all">
                              {outboundIpLoading && !outboundIp
                                ? 'Detecting…'
                                : outboundIp
                                ? outboundIp
                                : outboundIpMeta?.requiresSeparateBackend
                                ? 'Outbound Blocked'
                                : 'Detection Failed'}
                            </code>
                            <button
                              type="button"
                              disabled={!outboundIp || !isValidPublicIpLiteral(outboundIp)}
                              onClick={() => void handleCopyOutboundIp()}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#FFB020] hover:bg-[#ffc04d] disabled:opacity-50 text-[#071426] text-[11px] font-bold cursor-pointer"
                            >
                              {outboundIpCopied ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{outboundIpCopied ? 'Copied' : 'Copy IP'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={outboundIpLoading}
                              onClick={() => void fetchOutboundIp(true)}
                              className="inline-flex items-center gap-1 p-1.5 rounded-md border border-[#FFB020]/35 bg-white dark:bg-[#071426] text-amber-700 dark:text-[#FFB020] cursor-pointer disabled:opacity-50"
                              title="Refresh outbound IP"
                              aria-label="Refresh outbound IP"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${outboundIpLoading ? 'animate-spin' : ''}`} />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {gatewayTab === 'custom' && (
                      <div className="rounded-xl border border-[#FFB020]/30 bg-[#FFB020]/5 p-3 flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-600 dark:text-[#FFB020]">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>AI Helper: Look Up Real Provider API Settings</span>
                          </div>
                          <span className="text-[10px] text-slate-500 dark:text-[#AAB6C8]">Live web lookup</span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-[#AAB6C8]">
                          Enter any payment provider name or official API documentation URL to auto-fill its real HTTPS base URL, Money-In path, Money-Out path, and webhook hints.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={aiQuery}
                            onChange={(e) => setAiQuery(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleAiDetectGateway();
                              }
                            }}
                            placeholder="e.g. Flutterwave, KoraPay, or https://developer.provider.com"
                            className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                          />
                          <button
                            type="button"
                            disabled={aiBusy || !aiQuery.trim()}
                            onClick={() => void handleAiDetectGateway()}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FFB020] hover:bg-[#ffc04d] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer shrink-0"
                          >
                            <Search className={`w-3.5 h-3.5 ${aiBusy ? 'animate-spin' : ''}`} />
                            <span>{aiBusy ? 'Searching...' : 'Get Real Settings'}</span>
                          </button>
                        </div>
                        {aiError && (
                          <div className="text-[11px] font-semibold text-[#EF4444]">{aiError}</div>
                        )}
                        {aiResult && (
                          <div className="rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] p-3 flex flex-col gap-2 text-[11px]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-extrabold text-slate-900 dark:text-white">
                                {aiResult.label}
                                <span className="ml-2 font-normal text-slate-500 dark:text-[#AAB6C8]">
                                  Auth: {aiResult.authType}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  patchActiveGw({
                                    label: aiResult.label || activeGw.label,
                                    ...(aiResult.baseUrl ? { baseUrl: aiResult.baseUrl } : {}),
                                    ...(aiResult.depositPath ? { depositPath: aiResult.depositPath } : {}),
                                    ...(aiResult.withdrawPath ? { withdrawPath: aiResult.withdrawPath } : {}),
                                    ...(aiResult.quotePath !== undefined ? { quotePath: aiResult.quotePath } : {}),
                                  });
                                  setStatusMsg({
                                    ok: true,
                                    text: `Applied ${aiResult.label} settings to Custom Gateway. Add your API keys and click Save All API Settings.`,
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#A3F500] hover:bg-[#b5ff1a] text-[#071426] text-[11px] font-extrabold cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                Apply Settings
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[10px] text-slate-700 dark:text-[#AAB6C8]">
                              <div>Base: {aiResult.baseUrl || 'Not specified'}</div>
                              <div>In: {aiResult.depositPath || '/charges'}</div>
                              <div>Out: {aiResult.withdrawPath || '/disbursements'}</div>
                              <div>Status/Quote: {aiResult.quotePath || '—'}</div>
                            </div>
                            {aiResult.webhookHint && (
                              <div className="text-slate-600 dark:text-[#AAB6C8]">
                                <strong className="text-white">Webhook:</strong> {aiResult.webhookHint}
                              </div>
                            )}
                            {aiResult.notes && (
                              <div className="text-slate-500 dark:text-[#64748B]">{aiResult.notes}</div>
                            )}
                            {aiResult.sources.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-200 dark:border-[#30445F]">
                                {aiResult.sources.slice(0, 4).map((src) => (
                                  <a
                                    key={src.url}
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[10px] text-[#00B8FF] hover:underline"
                                  >
                                    {src.title}
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Endpoint Paths */}
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 dark:text-[#AAB6C8] mb-1">
                          Money In Path
                        </label>
                        <input
                          type="text"
                          value={activeGw.depositPath}
                          onChange={(e) => patchActiveGw({ depositPath: e.target.value })}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[11px] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 dark:text-[#AAB6C8] mb-1">
                          Money Out Path
                        </label>
                        <input
                          type="text"
                          value={activeGw.withdrawPath}
                          onChange={(e) => patchActiveGw({ withdrawPath: e.target.value })}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[11px] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 dark:text-[#AAB6C8] mb-1">
                          Quote Path
                        </label>
                        <input
                          type="text"
                          value={activeGw.quotePath}
                          onChange={(e) => patchActiveGw({ quotePath: e.target.value })}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[11px] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                        />
                      </div>
                    </div>

                    <div className="pt-1 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={testingPay}
                        onClick={() => void handleTestPaymentClick()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/10 hover:bg-[#22C55E]/20 text-[#22C55E] text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Activity className={`w-3.5 h-3.5 ${testingPay ? 'animate-spin' : ''}`} />
                        <span>{testingPay ? 'Testing...' : `Test ${activeGw.label}`}</span>
                      </button>
                      <span className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
                        {activeGw.allowDeposit ? 'In' : 'No In'} ·{' '}
                        {activeGw.allowWithdraw ? 'Out' : 'No Out'}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Sports API Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#00B8FF]" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Sports Feed API (Live Odds &amp; Fixtures)
                  </h3>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    integrationStatus?.sportsKeyConfigured
                      ? 'bg-[#22C55E]/15 text-[#22C55E]'
                      : 'bg-[#64748B]/20 text-[#AAB6C8]'
                  }`}
                >
                  {integrationStatus?.sportsKeyConfigured ? 'Key Set' : 'Open Tier'}
                </span>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
                Uses free worldwide feeds: SportScore (live scores, historical fixtures, standings &amp; player stats; ~10k req/24h per IP with attribution), OpenFootball (zero-key public-domain seasonal fixtures), LiveScore, ESPN, OpenLigaDB &amp; TheSportsDB via{' '}
                <code>/api/v1/fixtures</code>, or any custom REST feed using{' '}
                <code>{'{sport}'}</code> and <code>{'{date}'}</code> placeholders. Leave Base URL blank to use your deployed backend URL automatically.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                    Provider Mode
                  </label>
                  <select
                    value={sportsForm.provider}
                    onChange={(e) =>
                      setSportsForm((prev) => ({
                        ...prev,
                        provider: e.target.value === 'custom' ? 'custom' : 'sportscore',
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                  >
                    <option value="sportscore">Free Feeds (SportScore + OpenFootball + LiveScore + ESPN + OpenLigaDB + TheSportsDB)</option>
                    <option value="custom">Custom Sports JSON API</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                    Custom API Base URL (optional, HTTPS)
                  </label>
                  <input
                    type="url"
                    value={sportsForm.baseUrl}
                    onChange={(e) =>
                      setSportsForm((prev) => ({ ...prev, baseUrl: e.target.value }))
                    }
                    placeholder="Leave blank to use your deployed Node.js backend /api/v1/fixtures"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                    Sports API Key
                  </label>
                  <input
                    type={showSecrets ? 'text' : 'password'}
                    value={sportsForm.apiKey}
                    onChange={(e) =>
                      setSportsForm((prev) => ({ ...prev, apiKey: e.target.value }))
                    }
                    placeholder="Optional X-Api-Key or Bearer token"
                    autoComplete="off"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                    Auth Header
                  </label>
                  <input
                    type="text"
                    value={sportsForm.apiKeyHeader}
                    onChange={(e) =>
                      setSportsForm((prev) => ({ ...prev, apiKeyHeader: e.target.value }))
                    }
                    placeholder="X-Api-Key"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Live Matches Endpoint Template
                </label>
                <input
                  type="text"
                  value={sportsForm.liveEndpoint}
                  onChange={(e) =>
                    setSportsForm((prev) => ({ ...prev, liveEndpoint: e.target.value }))
                  }
                  placeholder="/api/v1/{sport}/live"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Fixtures Endpoint Template
                </label>
                <input
                  type="text"
                  value={sportsForm.fixturesEndpoint}
                  onChange={(e) =>
                    setSportsForm((prev) => ({ ...prev, fixturesEndpoint: e.target.value }))
                  }
                  placeholder="/api/v1/fixtures?sport={sport}&date={date}&limit=500"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>

              <div className="pt-1 flex items-center gap-2">
                <button
                  type="button"
                  disabled={testingSports}
                  onClick={() => void handleTestSportsClick()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#00B8FF]/40 bg-[#00B8FF]/10 hover:bg-[#00B8FF]/20 text-[#00B8FF] text-xs font-bold cursor-pointer transition-colors"
                >
                  <Activity className={`w-3.5 h-3.5 ${testingSports ? 'animate-spin' : ''}`} />
                  <span>{testingSports ? 'Testing...' : 'Test Sports API'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={busy}
              className="px-6 py-3 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-60 text-[#071426] text-xs font-extrabold cursor-pointer min-h-[44px] shadow-[0_0_20px_rgba(163,245,0,0.18)] transition-colors"
            >
              {busy ? 'Saving API Settings...' : 'Save Payment & Sports API Settings'}
            </button>
          </div>
        </form>
      )}

      {/* Deposits, SasaPay Verification & Callback Logs */}
      {tab === 'integrations' && <AdminDepositsPanel />}

      {/* All-Countries Deposit Accounts Creator + Manual Deposit Requests Queue */}
      {tab === 'integrations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Create & Manage Country Deposit Accounts */}
          <form
            onSubmit={handleCreateDepositAccount}
            className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#22C55E]" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  All-Countries Deposit Accounts ({depositAccounts.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void fetchAdminDepositAccounts()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#172A42] text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] hover:text-white cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${accountsLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
              Add Paybill, Till, Mobile Money, Bank, or Crypto accounts for any country worldwide so players can deposit immediately in their local currency.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Country
                </label>
                <select
                  value={accCountryCode}
                  onChange={(e) => {
                    const opt = getCountryOption(e.target.value);
                    setAccCountryCode(opt.code);
                    setAccCurrency(opt.currency);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                >
                  {COUNTRY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Currency
                </label>
                <input
                  type="text"
                  required
                  value={accCurrency}
                  onChange={(e) => setAccCurrency(e.target.value.toUpperCase())}
                  placeholder="KES / UGX / USD"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Method Type
                </label>
                <select
                  value={accMethodType}
                  onChange={(e) => setAccMethodType(e.target.value as DepositAccountMethodType)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                >
                  <option value="mobile_money">Mobile Money</option>
                  <option value="paybill">Paybill</option>
                  <option value="till">Buy Goods Till</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="crypto">Crypto Wallet (USDT/BTC)</option>
                  <option value="other">Other Method</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Provider / Channel Label
                </label>
                <input
                  type="text"
                  required
                  value={accProviderLabel}
                  onChange={(e) => setAccProviderLabel(e.target.value)}
                  placeholder="e.g. MTN MoMo Uganda / M-Pesa Paybill / Equity Bank"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Bank / Network Name
                </label>
                <input
                  type="text"
                  value={accBankOrNetwork}
                  onChange={(e) => setAccBankOrNetwork(e.target.value)}
                  placeholder="e.g. MTN / Airtel / Safaricom / TRC20"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Account Holder Name
                </label>
                <input
                  type="text"
                  required
                  value={accAccountName}
                  onChange={(e) => setAccAccountName(e.target.value)}
                  placeholder="e.g. SwariBet Collections Ltd"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Account / Paybill / Wallet Number
                </label>
                <input
                  type="text"
                  required
                  value={accAccountNumber}
                  onChange={(e) => setAccAccountNumber(e.target.value)}
                  placeholder="e.g. 247247 or +256771234567"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Min Deposit
                </label>
                <input
                  type="number"
                  min={1}
                  value={accMinAmount}
                  onChange={(e) => setAccMinAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                  Max Deposit
                </label>
                <input
                  type="number"
                  min={10}
                  value={accMaxAmount}
                  onChange={(e) => setAccMaxAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] mb-1">
                Deposit Instructions (Shown to Player)
              </label>
              <input
                type="text"
                value={accInstructions}
                onChange={(e) => setAccInstructions(e.target.value)}
                placeholder="e.g. Send amount, enter Account Name as reference, then submit confirmation code."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </div>

            <button
              type="submit"
              disabled={savingAccount}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-60 text-[#071426] text-xs font-extrabold cursor-pointer min-h-[42px] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{savingAccount ? 'Saving Account...' : 'Add Country Deposit Account'}</span>
            </button>

            <div className="pt-2 border-t border-slate-200 dark:border-[#30445F] flex flex-col gap-2 max-h-64 overflow-y-auto">
              {depositAccounts.length === 0 ? (
                <div className="text-xs text-[#64748B] py-3 text-center">
                  No custom deposit accounts added yet.
                </div>
              ) : (
                depositAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded bg-[#FFB020]/15 text-[#FFB020] text-[10px] font-bold">
                          {acc.countryCode} · {acc.currency}
                        </span>
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {acc.providerLabel}
                        </span>
                        <span
                          className={`text-[10px] font-bold ${
                            acc.active ? 'text-[#22C55E]' : 'text-[#64748B]'
                          }`}
                        >
                          {acc.active ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-600 dark:text-[#AAB6C8] mt-0.5 truncate">
                        {acc.accountName} · {acc.accountNumber} ({acc.bankOrNetwork})
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleDepositAccount(acc)}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#172A42] text-[11px] font-semibold text-slate-700 dark:text-white cursor-pointer"
                      >
                        {acc.active ? 'Pause' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteDepositAccount(acc.id)}
                        aria-label={`Delete ${acc.providerLabel}`}
                        className="p-1.5 rounded-lg border border-[#EF4444]/30 text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </form>

          {/* Manual Deposit Submissions Verification Queue */}
          <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#FFB020]" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Manual Deposit Confirmations ({manualDeposits.filter((r) => r.status === 'pending').length} pending)
                </h3>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
              Verify payment codes submitted by players using your country deposit accounts. Approving automatically credits the player&apos;s wallet.
            </p>

            <div className="flex flex-col gap-2.5 max-h-[420px] overflow-y-auto">
              {manualDeposits.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#64748B]">
                  No player manual deposit references submitted yet.
                </div>
              ) : (
                manualDeposits.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                        {req.currency} {(Number(req.amount) || 0).toLocaleString()} · {req.accountLabel}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          req.status === 'approved'
                            ? 'bg-[#22C55E]/15 text-[#22C55E]'
                            : req.status === 'rejected'
                            ? 'bg-[#EF4444]/15 text-[#EF4444]'
                            : 'bg-[#FFB020]/15 text-[#FFB020]'
                        }`}
                      >
                        {req.status}
                        {req.creditedToWallet ? ' · Credited' : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-[#AAB6C8] flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>
                        Ref: <strong className="font-mono text-[#FFB020]">{req.referenceCode}</strong>
                      </span>
                      <span>From: {req.senderPhoneOrName}</span>
                      <span>{req.countryCode}</span>
                    </div>
                    {req.status === 'pending' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleResolveManualDeposit(req.id, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#1fb355] text-[#071426] text-[11px] font-extrabold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Approve &amp; Credit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleResolveManualDeposit(req.id, 'rejected')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 text-[11px] font-bold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: LOCKSCREEN NOTIFICATIONS & SOUND BROADCAST */}
      {tab === 'notifications' && (
        <div className="flex flex-col gap-5">
        <AdminAiAutomationPanel onStatus={setStatusMsg} />
        <AdminPushDashboard onStatus={setStatusMsg} />
        <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#FFB020]" />
                <span>Lockscreen Notifications &amp; Sound Alerts</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-0.5">
                Send real-time lockscreen alerts with sound and vibration to players who enable notifications on their phone or browser.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={async () => {
                  const res = await requestAppNotificationPermission();
                  setDeviceNotifPerm(res);
                  if (res === 'granted') {
                    await showLockscreenNotification({
                      title: 'SwariBet Alerts Enabled',
                      body: 'Lockscreen notifications and alert sound are active on this device.',
                      variant: 'deposit',
                    });
                    setStatusMsg({ ok: true, text: 'Notifications enabled & test alert sent to this device.' });
                  } else {
                    setStatusMsg({ ok: false, text: `Notification permission is ${res}. Allow notifications in browser settings.` });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E] text-xs font-bold cursor-pointer min-h-[38px]"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{deviceNotifPerm === 'granted' ? 'Device Enabled' : 'Enable on This Device'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !deviceSoundOn;
                  setDeviceSoundOn(next);
                  setNotificationSoundEnabled(next);
                  if (next) playNotificationChime('alert');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#172A42] text-slate-700 dark:text-white text-xs font-semibold cursor-pointer min-h-[38px]"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{deviceSoundOn ? 'Sound: ON' : 'Sound: OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() => playNotificationChime('alert')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#FFB020]/40 bg-[#FFB020]/10 text-[#FFB020] text-xs font-bold cursor-pointer min-h-[38px]"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Test Sound</span>
              </button>
            </div>
          </div>

          {/* AI Notification Composer */}
          <div className="rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/5 p-3.5 flex flex-col gap-2.5">
            <div className="text-xs font-extrabold text-emerald-700 dark:text-[#22C55E] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Generate Notification Message</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-[1fr_140px_auto] gap-2">
              <input
                type="text"
                value={aiNotifPrompt}
                onChange={(e) => setAiNotifPrompt(e.target.value)}
                placeholder="Topic, e.g. Weekend Aviator bonus, tonight's EPL matches, new KES 10 min deposit..."
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
              <select
                value={aiNotifTone}
                onChange={(e) => setAiNotifTone(e.target.value as 'exciting' | 'urgent' | 'friendly' | 'info')}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              >
                <option value="exciting">Exciting</option>
                <option value="urgent">Urgent</option>
                <option value="friendly">Friendly</option>
                <option value="info">Informative</option>
              </select>
              <button
                type="button"
                disabled={aiNotifBusy || !aiNotifPrompt.trim()}
                onClick={async () => {
                  if (!aiNotifPrompt.trim()) return;
                  setAiNotifBusy(true);
                  setStatusMsg(null);
                  try {
                    const user = auth.currentUser;
                    if (!user) {
                      setStatusMsg({ ok: false, text: 'Sign in as admin to generate AI messages.' });
                      return;
                    }
                    const token = await user.getIdToken();
                    const res = await fetch('/api/admin/notifications/ai-generate', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                      },
                      body: JSON.stringify({ prompt: aiNotifPrompt.trim(), tone: aiNotifTone }),
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok || !data?.ok) {
                      setStatusMsg({ ok: false, text: data?.error || 'Could not generate AI message.' });
                      return;
                    }
                    setNotifTitle(String(data.title || ''));
                    setNotifBody(String(data.body || ''));
                    if (data.url) setNotifUrl(String(data.url));
                    if (data.variant === 'deposit' || data.variant === 'default' || data.variant === 'alert') {
                      setNotifVariant(data.variant);
                    }
                    setStatusMsg({ ok: true, text: 'AI drafted your message below. Review or edit, then send!' });
                  } catch (err) {
                    setStatusMsg({
                      ok: false,
                      text: err instanceof Error ? err.message : 'Network error generating AI message.',
                    });
                  } finally {
                    setAiNotifBusy(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#00B8FF] hover:bg-[#33c7ff] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiNotifBusy ? 'Generating...' : 'Generate with AI'}</span>
              </button>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!notifTitle.trim() || !notifBody.trim()) {
                setStatusMsg({ ok: false, text: 'Enter both notification title and message.' });
                return;
              }
              if (!onBroadcastNotification) return;
              setBusy(true);
              setStatusMsg(null);
              try {
                const res = await onBroadcastNotification({
                  title: notifTitle.trim(),
                  body: notifBody.trim(),
                  url: notifUrl,
                  playSound: notifPlaySound,
                  variant: notifVariant,
                });
                if (res.ok) {
                  const emailSummary = res.emailConfigured
                    ? ` · ${res.emailSent ?? 0} Gmail email(s) sent`
                    : ' · Gmail not configured yet (set GMAIL_USER & GMAIL_APP_PASSWORD)';
                  setStatusMsg({
                    ok: true,
                    text: `Notification sent: ${res.deliveredClients ?? 0} live screen(s) · ${res.pushSent ?? 0} web push device(s)${emailSummary}.`,
                  });
                  setNotifTitle('');
                  setNotifBody('');
                  void loadSentNotifications();
                } else {
                  setStatusMsg({ ok: false, text: res.error || 'Could not send notification.' });
                }
              } catch (err) {
                setStatusMsg({
                  ok: false,
                  text: err instanceof Error && err.message ? err.message : 'Could not send notification.',
                });
              } finally {
                setBusy(false);
              }
            }}
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold text-slate-700 dark:text-[#AAB6C8]">Alert Title</span>
              <input
                type="text"
                maxLength={80}
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder="e.g. Mega Jackpot Starts in 30 Minutes!"
                className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold text-slate-700 dark:text-[#AAB6C8]">Open Page When Tapped</span>
              <select
                value={notifUrl}
                onChange={(e) => setNotifUrl(e.target.value)}
                className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              >
                <option value="/">Sportsbook Home</option>
                <option value="/casino/play/spribe/aviator">Play Aviator (Direct Link)</option>
                <option value="/casino/play/smartsoft/jetx">Play JetX (Direct Link)</option>
                <option value="/casino/play/avionix/1">Play Avionix (Direct Link)</option>
                <option value="/casino/play/pragmatic/spaceman">Play Spaceman (Direct Link)</option>
                <option value="/virtual">3D Virtual Football</option>
                <option value="/live">Live Matches</option>
                <option value="/jackpot">Jackpots</option>
                <option value="/casino">Casino Lobby</option>
                <option value="/mybets">My Bets</option>
                <option value="support:chat">24/7 Live Support Chat</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 md:col-span-2">
              <span className="text-xs font-bold text-slate-700 dark:text-[#AAB6C8]">Alert Message</span>
              <textarea
                rows={3}
                maxLength={240}
                value={notifBody}
                onChange={(e) => setNotifBody(e.target.value)}
                placeholder="e.g. Predict 13 games today for KES 99 and stand a chance to win the Mega Jackpot!"
                className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </label>
            <div className="flex items-center gap-4 flex-wrap">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifPlaySound}
                  onChange={(e) => setNotifPlaySound(e.target.checked)}
                  className="w-4 h-4 accent-[#A3F500]"
                />
                <span>Play Notification Sound &amp; Vibrate</span>
              </label>
              <select
                value={notifVariant}
                onChange={(e) => setNotifVariant(e.target.value as 'alert' | 'deposit' | 'default')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              >
                <option value="alert">Urgent Alert Chime</option>
                <option value="deposit">Deposit Success Chime</option>
                <option value="default">Soft Chime</option>
              </select>
            </div>
            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] text-[#071426] text-xs font-extrabold cursor-pointer min-h-[40px] shadow-[0_0_20px_rgba(163,245,0,0.18)] transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{busy ? 'Sending...' : 'Send Lockscreen Notification'}</span>
              </button>
            </div>
          </form>

          {/* Saved Sent Messages Log */}
          <div className="pt-4 border-t border-slate-200 dark:border-[#30445F] flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#FFB020]" />
                <span>Sent Messages Inbox ({sentNotifications.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => void loadSentNotifications()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#172A42] text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8] hover:text-white cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh</span>
              </button>
            </div>
            {sentNotifications.length === 0 ? (
              <div className="text-xs text-[#64748B] py-4 text-center rounded-xl border border-dashed border-slate-200 dark:border-[#30445F]">
                No sent notification messages yet.
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto flex flex-col gap-2 pr-1">
                {sentNotifications.map((msg) => {
                  const dt = new Date(msg.createdAtIso);
                  const when = Number.isNaN(dt.getTime())
                    ? ''
                    : dt.toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                  return (
                    <div
                      key={msg.id}
                      className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3 flex flex-col gap-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {msg.title}
                        </span>
                        <span className="text-[10px] font-mono text-[#64748B] shrink-0">
                          {when}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#AAB6C8] whitespace-pre-wrap leading-snug">
                        {msg.body}
                      </p>
                      <div className="flex items-center gap-2 text-[10px] text-[#64748B]">
                        <span className="font-mono text-[#00B8FF]">{msg.url || '/'}</span>
                        <span>•</span>
                        <span className="uppercase">{msg.variant || 'alert'}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* Quick Media Library Preview (Images & Videos) */}
      {uploadedMedia.length > 0 && (tab === 'slideshow' || tab === 'adverts' || tab === 'flash' || tab === 'branding') && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4">
          <div className="text-xs font-bold text-slate-700 dark:text-[#AAB6C8] mb-2">
            Recent Uploadcare Media (Images &amp; Videos — click to apply)
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {uploadedMedia.slice(0, 12).map((m) => {
              const chosenUrl = m.isVideo ? (m.cdnUrl || m.adaptiveVideoUrl) : m.previewUrl;
              const chosenType = m.isVideo ? 'video' : 'image';
              return (
                <button
                  key={m.uuid}
                  type="button"
                  onClick={() => {
                    if (tab === 'branding') {
                      if (m.isVideo) {
                        setOpeningAnimationUrl(chosenUrl);
                      } else {
                        setLogoUrl(m.previewUrl);
                      }
                    } else if (tab === 'slideshow') {
                      setSlideImageUrl(chosenUrl);
                      setSlideMediaType(chosenType);
                    } else if (tab === 'adverts') {
                      setAdvImageUrl(chosenUrl);
                      setAdvMediaType(chosenType);
                    } else if (tab === 'flash') {
                      setFlashImageUrl(chosenUrl);
                      setFlashMediaType(chosenType);
                    }
                  }}
                  className="relative w-16 h-12 rounded-lg overflow-hidden border border-slate-200 dark:border-[#30445F] hover:border-[#A3F500] shrink-0 cursor-pointer bg-[#071426]"
                  title={`Use ${m.name}`}
                >
                  {m.isVideo ? (
                    <>
                      <video
                        src={chosenUrl}
                        muted
                        className="w-full h-full object-contain"
                      />
                      <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-[#071426]/85 text-[9px] font-bold text-[#FFB020]">
                        VID
                      </span>
                    </>
                  ) : (
                    <img src={m.previewUrl} alt={m.name} className="w-full h-full object-cover" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
