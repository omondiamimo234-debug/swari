export type NavSection =
  | 'sports'
  | 'live'
  | 'match'
  | 'virtual'
  | 'aviator'
  | 'jackpots'
  | 'casino'
  | 'mybets'
  | 'messages'
  | 'profile'
  | 'admin'
  | 'login'
  | 'register';

export type SportId =
  | 'all'
  | 'football'
  | 'basketball'
  | 'tennis'
  | 'rugby'
  | 'cricket'
  | 'hockey'
  | 'handball'
  | 'table_tennis'
  | 'esoccer'
  | 'baseball'
  | 'american_football'
  | 'volleyball'
  | 'mma'
  | 'virtuals';

export type MarketGroup = '1X2' | 'DC' | 'OU25' | 'BTTS' | 'HT1X2' | 'DNB';

export interface OddsOption {
  id: string;
  label: string;
  shortLabel: string;
  odds: number;
  market: MarketGroup | string;
}

export type FixtureStatus =
  | 'scheduled'
  | 'not_started'
  | 'live'
  | 'first_half'
  | 'half_time'
  | 'second_half'
  | 'extra_time'
  | 'penalties'
  | 'finished'
  | 'postponed'
  | 'cancelled'
  | 'abandoned'
  | 'suspended';

export interface MatchItem {
  id: string;
  sport: Exclude<SportId, 'all'>;
  league: string;
  country: string;
  leagueLogo?: string;
  countryLogo?: string;
  competitionSlug?: string;
  detailPath?: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string;
  awayLogo?: string;
  venue?: string;
  referee?: string;
  kickoff: string;
  startTimeMs?: number;
  endTimeMs?: number;
  startTimeLabel?: string;
  endTimeLabel?: string;
  isLive: boolean;
  isFinished?: boolean;
  status?: FixtureStatus;
  statusText?: string;
  liveMinute?: string;
  livePeriod?: string;
  liveStatsSyncedAtMs?: number;
  liveCorners?: number;
  liveYellows?: number;
  liveReds?: number;
  homeScore?: number;
  awayScore?: number;
  marketCount: number;
  boosted?: boolean;
  source?: string;
  oddsProvider?: string;
  markets: {
    '1X2': OddsOption[];
    DC: OddsOption[];
    OU25: OddsOption[];
    BTTS: OddsOption[];
  };
}

export interface FootballCompetitionLink {
  name: string;
  path: string;
  logo?: string;
  country?: string;
}

export interface FootballTopScorer {
  rank: number;
  name: string;
  goals: number;
  playerLogo?: string;
  team?: string;
  path?: string;
}

export interface FootballResultItem {
  id: string;
  league: string;
  country: string;
  leagueLogo?: string;
  countryLogo?: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string;
  awayLogo?: string;
  homeScore: number;
  awayScore: number;
  statusText: string;
  startTimeMs: number;
  startTimeLabel: string;
  detailPath?: string;
}

export interface SportsFeedAttribution {
  provider: string;
  url: string;
  text: string;
}

export interface FootballHubData {
  topCompetitions: FootballCompetitionLink[];
  topLeagues: FootballCompetitionLink[];
  topScorers: FootballTopScorer[];
  recentResults: FootballResultItem[];
  counts: {
    live: number;
    scheduled: number;
    finished: number;
  };
  attribution?: SportsFeedAttribution[];
}

export interface FootballStandingRow {
  position: number;
  team: string;
  teamLogo?: string;
  teamPath?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: string;
  points: number;
  form: string[];
}

export interface FootballStandingsResponse {
  ok: boolean;
  competitionName: string;
  path: string;
  standings: FootballStandingRow[];
  topScorers: FootballTopScorer[];
  source?: string;
  attribution?: SportsFeedAttribution;
}

export interface FootballMatchDetails {
  ok: boolean;
  path: string;
  venue?: string;
  venueCity?: string;
  referee?: string;
  competitionName?: string;
  competitionPath?: string;
  source?: string;
  attribution?: SportsFeedAttribution;
  summary: {
    homePossession?: string;
    awayPossession?: string;
    homeCorners?: string;
    awayCorners?: string;
    homeYellow?: string;
    awayYellow?: string;
    homeRed?: string;
    awayRed?: string;
  };
  stats: Array<{
    key: string;
    label: string;
    home: string;
    away: string;
    homePct: number;
    awayPct: number;
  }>;
  timeline: Array<{
    minute: string;
    side: 'home' | 'away';
    type: 'goal' | 'yellow' | 'red' | 'sub' | 'var' | 'miss' | 'event';
    label: string;
    scoreSnap?: string;
  }>;
  h2h: {
    totalMeetings: number;
    homeWins: number;
    draws: number;
    awayWins: number;
    homeName?: string;
    awayName?: string;
    recentMeetings: Array<{
      date: string;
      home: string;
      away: string;
      score: string;
      path?: string;
    }>;
  } | null;
  lineups: {
    available: boolean;
    statusMessage?: string;
    homeFormation?: string;
    awayFormation?: string;
    homePlayers: Array<{ number?: string; name: string; pos?: string }>;
    awayPlayers: Array<{ number?: string; name: string; pos?: string }>;
  };
}

export interface BetSelection {
  id: string; // matchId + ':' + market + ':' + optionId
  matchId: string;
  matchLabel: string;
  league: string;
  sport?: Exclude<SportId, 'all'>;
  marketLabel: string;
  pickLabel: string;
  odds: number;
  isLive: boolean;
  startTimeMs?: number;
  endTimeMs?: number;
  startTimeLabel?: string;
  endTimeLabel?: string;
}

export type BetLegStatus = 'upcoming' | 'live' | 'awaiting_result' | 'won' | 'lost';

export interface BetLegMetadata {
  matchId: string;
  matchLabel: string;
  sport: string;
  league: string;
  marketLabel: string;
  pickLabel: string;
  odds: number;
  startTimeMs: number;
  endTimeMs: number;
  startTimeLabel: string;
  endTimeLabel: string;
}

export interface BetLegEvaluation extends BetLegMetadata {
  legStatus: BetLegStatus;
  homeScore?: number;
  awayScore?: number;
  liveMinute?: string;
}

export interface BetEvaluationResult {
  betId: string;
  ticketStatus: 'open' | 'won' | 'lost';
  wonCount: number;
  lostCount: number;
  awaitingResultCount?: number;
  totalCount: number;
  verifiedByFeed?: boolean;
  manualOverride?: boolean;
  jackpotPoolId?: string;
  jackpotFinishTimeMs?: number;
  jackpotFinishLabel?: string;
  legs: BetLegEvaluation[];
  evaluatedAtMs: number;
}

export interface PlacedBet {
  id: string;
  ticketCode: string;
  placedAt: string;
  type: 'single' | 'multi' | 'jackpot';
  selections: {
    matchLabel: string;
    marketLabel: string;
    pickLabel: string;
    odds: number;
  }[];
  stake: number;
  totalOdds: number;
  bonusAmount: number;
  potentialWin: number;
  status: 'open' | 'won' | 'lost' | 'cashed_out';
  cashoutValue?: number;
}

export interface JackpotFixture {
  id: string;
  order: number;
  league: string;
  homeTeam: string;
  awayTeam: string;
  kickoff: string;
  startTimeMs?: number;
  endTimeMs?: number;
  startTimeLabel?: string;
  endTimeLabel?: string;
  odds: {
    '1': number;
    X: number;
    '2': number;
  };
}

export interface JackpotPool {
  id: string;
  title: string;
  prizeAmount: number;
  stakePerTicket: number;
  closesAt: string;
  closesAtMs?: number;
  finishTimeMs?: number;
  finishTimeLabel?: string;
  bonusesNote: string;
  fixtures: JackpotFixture[];
}

export type CasinoCategory = 'crash' | 'instant' | 'slots' | 'table' | 'virtuals';

export type CasinoEngine =
  | 'crash'
  | 'slot'
  | 'roulette'
  | 'blackjack'
  | 'baccarat'
  | 'mines'
  | 'plinko'
  | 'dice'
  | 'limbo'
  | 'wheel'
  | 'keno'
  | 'hilo'
  | 'coinflip'
  | 'scratch'
  | 'videopoker'
  | 'virtual';

export type CasinoWalletMode = 'demo' | 'real';

export interface CasinoDemoWalletState {
  playerKey: string;
  displayName: string;
  balance: number;
  totalWagered: number;
  totalWon: number;
  roundsPlayed: number;
  refillCount: number;
  storageBackend: 'neon' | 'local';
  updatedAtIso: string;
}

export interface CasinoHistoryItem {
  id: string;
  playerKey: string;
  walletMode: CasinoWalletMode;
  gameId: string;
  gameTitle: string;
  engine: CasinoEngine;
  stake: number;
  multiplier: number;
  payout: number;
  netProfit: number;
  outcomeSummary: string;
  rngProofHash: string;
  balanceAfter: number | null;
  createdAtIso: string;
}

export interface OpenSourceGameLicense {
  id: string;
  repo: string;
  url: string;
  author: string;
  license: string;
  adaptedFor: string;
}

export interface CasinoGame {
  id: string;
  slug: string;
  title: string;
  provider: string;
  providerSlug: string;
  playPath: string;
  category: CasinoCategory;
  engine: CasinoEngine;
  rtp: string;
  minBet: number;
  maxMultiplier: string;
  accentColor: string;
  tagline: string;
  imageUrl?: string;
  featured?: boolean;
  isFlagshipAviator?: boolean;
  themeKey?: string;
  openSourceRepo?: string;
  openSourceLicense?: string;
}

export type PaymentProviderId =
  | 'sasapay'
  | 'astropay'
  | 'paystack'
  | 'daraja'
  | 'custom';

export interface CountryOption {
  code: string;
  name: string;
  dialCode: string;
  currency: string;
  defaultNetwork: string;
  phonePlaceholder: string;
  flag: string;
}

export type DepositAccountMethodType =
  | 'mobile_money'
  | 'paybill'
  | 'till'
  | 'bank'
  | 'crypto'
  | 'other';

export interface AdminDepositAccount {
  id: string;
  countryCode: string; // e.g. 'KE', 'UG', 'NG', or 'GLOBAL'
  countryName: string;
  currency: string;
  methodType: DepositAccountMethodType;
  providerLabel: string;
  accountName: string;
  accountNumber: string;
  bankOrNetwork: string;
  instructions: string;
  minAmount: number;
  maxAmount: number;
  active: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ManualDepositRequest {
  id: string;
  userId: string;
  userEmail?: string;
  userPhone: string;
  accountId: string;
  accountLabel: string;
  countryCode: string;
  currency: string;
  amount: number;
  bonusAwarded?: number;
  referenceCode: string;
  senderPhoneOrName: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  creditedToWallet?: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface WelcomeBonusStatus {
  eligible: boolean;
  claimed: boolean;
  amount: number;
  casinoWagerProgress: number;
  casinoWagerRequired: number;
  remainingWager: number;
  withdrawalUnlocked: boolean;
}

export interface WalletTransaction {
  id: string;
  type: 'deposit' | 'withdraw' | 'bet' | 'win';
  amount: number;
  reference: string;
  timestamp: string;
  phone?: string;
  currency?: string;
  countryCode?: string;
  providerMode?:
    | 'sasapay-live'
    | 'sasapay-sandbox'
    | 'astropay-live'
    | 'astropay-sandbox'
    | 'paystack-live'
    | 'custom-live'
    | 'daraja-live'
    | 'daraja-sandbox'
    | 'manual-account'
    | 'preview-sandbox'
    | 'admin-real'
    | 'admin-fake'
    | 'admin-payout'
    | 'wallet';
  checkoutRequestId?: string;
  status?: 'pending' | 'completed' | 'failed';
}

export interface WalletLedgerEntry {
  id: string;
  label: string;
  before: number;
  delta: number;
  after: number;
  timestamp: string;
  createdAtMs: number;
  status: 'pending' | 'synced' | 'local';
}

export interface UploadedMediaRecord {
  uuid: string;
  userId: string;
  cdnUrl: string;
  previewUrl: string;
  adaptiveVideoUrl: string;
  name: string;
  mimeType: string;
  size: number;
  isImage: boolean;
  isVideo: boolean;
  createdAtIso: string;
}

export interface AdminSlidePoster {
  id: string;
  kicker: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  mediaType?: 'image' | 'video';
  ctaLabel: string;
  target: string;
  active: boolean;
  createdAtIso: string;
}

export interface AdminAdvertPoster {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  mediaType?: 'image' | 'video';
  ctaLabel: string;
  target: string;
  active: boolean;
  createdAtIso: string;
}

export interface FlashAdvertPoster {
  id: string;
  title: string;
  message: string;
  imageUrl: string;
  mediaType?: 'image' | 'video';
  ctaLabel: string;
  target: string;
  durationSeconds: number;
  repeatSeconds: number;
  active: boolean;
  createdAtIso: string;
}

export type OpeningAnimationStyle = 'kinetic' | 'emerald' | 'gold' | 'none';

export interface LogoHistoryEntry {
  id: string;
  url: string;
  label?: string;
  uploadedAtIso: string;
}

export interface SiteConfig {
  siteName: string;
  logoUrl: string;
  faviconUrl: string;
  appLogoUrl?: string;
  logoHistory?: LogoHistoryEntry[];
  openingAnimation?: OpeningAnimationStyle;
  openingAnimationUrl?: string;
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
  slides: AdminSlidePoster[];
  adverts: AdminAdvertPoster[];
  flashAdverts: FlashAdvertPoster[];
  updatedAtIso: string;
}

export type SupportChannelId = 'admin' | 'odds' | 'mpesa' | 'casino';

export interface SupportMessageRecord {
  id: string;
  sender: 'user' | 'admin' | 'ai';
  channel: SupportChannelId;
  agentName?: string;
  text: string;
  createdAtIso: string;
}

export interface SupportThreadRecord {
  threadId: string;
  displayName: string;
  phoneNumber?: string;
  unreadForAdmin: boolean;
  updatedAtIso: string;
  messages: SupportMessageRecord[];
}

export interface MonitoredPlayerRecord {
  uid: string;
  displayName: string;
  phoneNumber: string;
  email?: string;
  balance: number;
  realBalance?: number;
  fakeBalance?: number;
  openBetsCount: number;
  totalBetsCount: number;
  totalStaked: number;
  totalDeposited: number;
  totalWithdrawn?: number;
  recentBets: Array<{
    ticketCode: string;
    type: string;
    stake: number;
    potentialWin: number;
    status: string;
    placedAt: string;
  }>;
  updatedAtIso: string;
}

export interface AdminWalletAdjustmentRecord {
  id: string;
  uid: string;
  kind: 'real' | 'fake';
  operation: 'credit' | 'debit' | 'payout';
  amount: number;
  signedDelta: number;
  delta?: number;
  note: string;
  adminEmail: string;
  payoutDetails?: {
    provider: string;
    method: 'bank' | 'mobile_money' | 'paybill' | 'till' | 'manual_bank';
    accountNumber: string;
    accountName: string;
    bankName?: string;
    countryCode?: string;
    currency?: string;
    reference: string;
    receiptNumber?: string;
    status: 'pending' | 'completed' | 'failed';
  };
  createdAtIso: string;
  createdAtMs: number;
  appliedToFirestore: boolean;
}

export interface AdminBankPayoutRecord {
  id: string;
  uid: string;
  playerName: string;
  amount: number;
  currency: string;
  countryCode: string;
  method: 'bank' | 'mobile_money' | 'paybill' | 'till' | 'manual_bank';
  provider: string;
  bankName?: string;
  bankCode?: string;
  accountNumber: string;
  accountName: string;
  reference: string;
  receiptNumber?: string;
  status: 'pending' | 'completed' | 'failed';
  deductedFromRealBalance: boolean;
  note: string;
  adminEmail: string;
  createdAtIso: string;
}

export type CasinoHouseMode = 'balanced' | 'house_favor' | 'player_boost';

export interface CasinoPublicConfig {
  globalMode: CasinoHouseMode;
  globalWinRatePct: number;
  maxMultiplierCap: number;
  pausedGames: string[];
  gameModes: Record<string, CasinoHouseMode>;
  updatedAtIso: string;
}

export interface PaymentGatewayConfig {
  provider: PaymentProviderId;
  label: string;
  enabled: boolean;
  allowDeposit: boolean;
  allowWithdraw: boolean;
  environment: 'sandbox' | 'production';
  baseUrl: string;
  apiKey: string;
  secretKey: string;
  webhookSecret: string;
  merchantCode: string;
  paybillCode?: string;
  tillCode?: string;
  defaultMerchantType?: 'paybill' | 'till';
  callbackUrl: string;
  ipnUrl: string;
  shortcode: string;
  passkey: string;
  initiatorName: string;
  securityCredential: string;
  depositPath: string;
  withdrawPath: string;
  quotePath: string;
}

export interface PaymentGatewaysMap {
  sasapay: PaymentGatewayConfig;
  astropay: PaymentGatewayConfig;
  paystack: PaymentGatewayConfig;
  daraja: PaymentGatewayConfig;
  custom: PaymentGatewayConfig;
}

export interface PaymentApiIntegration {
  primaryProvider: PaymentProviderId;
  gateways: PaymentGatewaysMap;
}

export type SasaPayChannelId =
  | 'mpesa'
  | 'airtel'
  | 'tkash'
  | 'sasapay_wallet'
  | 'card'
  | 'intl_card'
  | 'payment_link';

export interface SasaPayChannelFlags {
  mpesaDeposit: boolean;
  airtelDeposit: boolean;
  tkashDeposit: boolean;
  sasapayWalletDeposit: boolean;
  cardDeposit: boolean;
  intlCardDeposit: boolean;
  paymentLinkDeposit: boolean;
  mpesaWithdraw: boolean;
  airtelWithdraw: boolean;
  tkashWithdraw: boolean;
  sasapayWalletWithdraw: boolean;
}

export interface SasaPayLimitsAndFees {
  minDeposit: number;
  maxDeposit: number;
  minWithdraw: number;
  maxWithdraw: number;
  depositFeeFlat: number;
  depositFeePct: number;
  withdrawFeeFlat: number;
  withdrawFeePct: number;
  requireManualApprovalAbove: number;
  indicativeUsdToKesRate: number;
}

export interface SasaPayPublicConfig {
  environment: 'sandbox' | 'production';
  channels: SasaPayChannelFlags;
  limits: SasaPayLimitsAndFees;
  updatedAtIso: string;
}

export interface PublicGatewayOption {
  id: PaymentProviderId;
  label: string;
  allowDeposit: boolean;
  allowWithdraw: boolean;
  depositConfigured: boolean;
  withdrawConfigured: boolean;
}

export interface SportsApiIntegration {
  provider: 'sportscore' | 'custom';
  baseUrl: string;
  apiKey: string;
  apiKeyHeader: string;
  liveEndpoint: string;
  fixturesEndpoint: string;
}

export interface AdminApiIntegrations {
  payment: PaymentApiIntegration;
  sports: SportsApiIntegration;
  updatedAtIso: string;
}


