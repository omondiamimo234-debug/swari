import { FlashAdvertPoster, NavSection } from '../types/sportsbook';
import { resolveAiImage } from '../utils/aiImageResolver';

const slideAviatorImg = '/images/ai/swari_3d_aviator_crash.jpg';
const slideSpinsTournamentImg = '/images/ai/swari_3d_spins_tournament.jpg';
const slideCasinoVipImg = '/images/ai/swari_3d_casino_vip.jpg';
const slideFootballLiveImg = '/images/ai/swari_3d_football_live.jpg';
const slideMegaJackpotImg = '/images/ai/swari_3d_mega_jackpot.jpg';
const slideVirtualFootballImg = resolveAiImage('slide_virtual_football_3d_1797796340366.jpg');
const slideVipJackpotImg = resolveAiImage('slide_vip_jackpot_support_1797796340263.jpg');

export interface FeaturedGameSlide {
  id: string;
  kicker: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  ctaLabel: string;
  /** Real canonical in-app URL for direct linking, copy-link, and open-in-new-tab */
  href: string;
  /** Target game ID in CASINO_GAMES if this slide launches a specific casino/crash game */
  gameId?: string;
  /** Target section if this slide launches a sportsbook/virtual/jackpot section */
  section?: NavSection;
  /** Clean unboxed metadata shown below subtitle */
  meta: string;
}

export const SLIDESHOW_AI_ART = {
  aviator: slideAviatorImg,
  spins: slideSpinsTournamentImg,
  casinoVip: slideCasinoVipImg,
  footballLive: slideFootballLiveImg,
  megaJackpot: slideMegaJackpotImg,
  virtualFootball: slideVirtualFootballImg,
  jackpotVip: slideVipJackpotImg,
} as const;

export const MOST_PLAYED_GAME_SLIDES: FeaturedGameSlide[] = [
  {
    id: 'featured-spins-tournament',
    kicker: 'Spins Tournament · Daily Cash Drops',
    title: 'Daily Spins Frenzy',
    subtitle: 'Spin top video slots, climb the live leaderboard, and win instant KES M-Pesa prizes.',
    imageUrl: slideSpinsTournamentImg,
    ctaLabel: 'Play Slots',
    href: '/casino?category=Spins%20Tournament',
    gameId: 'gates-of-olympus',
    meta: 'Instant Entry · Min KES 10 · Instant Payouts',
  },
  {
    id: 'featured-aviator',
    kicker: 'Most Played Crash · #1 in Kenya',
    title: 'Aviator Live Flight',
    subtitle: 'Cash out up to 30,000× with dual auto-cashout and instant KES M-Pesa payouts.',
    imageUrl: slideAviatorImg,
    ctaLabel: 'Play Aviator',
    href: '/casino/play/spribe/aviator',
    gameId: 'aviator',
    meta: 'Spribe · Min KES 10 · 95% RTP · Up to 30,000×',
  },
  {
    id: 'featured-casino-vip',
    kicker: 'VIP Live Casino Tables',
    title: 'Roulette, Blackjack & VIP Cards',
    subtitle: 'Experience crystal-clear live tables and instant settlement directly in Kenyan Shillings.',
    imageUrl: slideCasinoVipImg,
    ctaLabel: 'Open Live Tables',
    href: '/casino/play/vip/roulette',
    gameId: 'vip-roulette',
    meta: 'Live Studio · 24/7 Open Tables',
  },
  {
    id: 'featured-live-sports',
    kicker: 'Live In-Play Odds',
    title: '500+ Real Live & Upcoming Games',
    subtitle: 'Live football, basketball, ice hockey, rugby, cricket & 141+ markets per match.',
    imageUrl: slideFootballLiveImg,
    ctaLabel: 'Bet Live Now',
    href: '/live',
    section: 'live',
    meta: 'SportScore + OpenFootball + LiveScore + ESPN',
  },
  {
    id: 'featured-mega-jackpot',
    kicker: 'Mega & Daily Jackpots',
    title: 'Mega Jackpot Pool',
    subtitle: 'Predict real weekend football fixtures for massive KES cash jackpots and bonus tiers.',
    imageUrl: slideMegaJackpotImg,
    ctaLabel: 'Play Jackpot',
    href: '/jackpot',
    section: 'jackpots',
    meta: 'From KES 20 · Bonus Payouts Included',
  },
];

/**
 * Built-in Flash Support & Featured Offers pool used when Admin has no custom active flash adverts,
 * and merged seamlessly so Flash Adverts always serve both live game promos and instant 24/7 Support.
 */
export const DEFAULT_SUPPORT_FLASH_ADVERTS: FlashAdvertPoster[] = [
  {
    id: 'flash-support-247',
    title: '24/7 SwariBet Live Support & Instant M-Pesa Help',
    message:
      'Need help with an M-Pesa deposit, withdrawal, bet ticket, or Aviator cashout? Open Live Support or chat with Amani, Leo & Zuri right now.',
    imageUrl: slideVipJackpotImg,
    mediaType: 'image',
    ctaLabel: 'Open Live Support',
    target: 'support:chat',
    durationSeconds: 6,
    repeatSeconds: 90,
    active: true,
    createdAtIso: '2026-12-20T00:00:00.000Z',
  },
  {
    id: 'flash-most-played-aviator',
    title: 'Most Played Right Now: Aviator & JetX',
    message:
      'Jump straight into non-stop 3D crash flights from KES 10 with instant M-Pesa payouts — or tap Live Support anytime.',
    imageUrl: slideAviatorImg,
    mediaType: 'image',
    ctaLabel: 'Play Aviator Now',
    target: '/casino/play/spribe/aviator',
    durationSeconds: 6,
    repeatSeconds: 90,
    active: true,
    createdAtIso: '2026-12-20T00:00:00.000Z',
  },
  {
    id: 'flash-virtual-3d',
    title: 'New 3D Virtual Football Stadium Live',
    message:
      'Watch real animated players score under night floodlights and settle Virtual Matchday bets in seconds.',
    imageUrl: slideVirtualFootballImg,
    mediaType: 'image',
    ctaLabel: 'Open 3D Virtuals',
    target: '/virtual',
    durationSeconds: 6,
    repeatSeconds: 90,
    active: true,
    createdAtIso: '2026-12-20T00:00:00.000Z',
  },
];
