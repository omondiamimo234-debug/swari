import { FlashAdvertPoster, NavSection } from '../types/sportsbook';
import { resolveAiImage } from '../utils/aiImageResolver';

const slideAviatorImg = resolveAiImage('slide_aviator_flight_1797796338496.jpg');
const slideJetxImg = resolveAiImage('slide_jetx_supersonic_1797796337645.jpg');
const slideAvionixImg = resolveAiImage('slide_avionix_interceptor_1797796340193.jpg');
const slideVirtualFootballImg = resolveAiImage('slide_virtual_football_3d_1797796340366.jpg');
const slideSpacemanImg = resolveAiImage('slide_spaceman_orbit_1797796340331.jpg');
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
  jetx: slideJetxImg,
  avionix: slideAvionixImg,
  virtualFootball: slideVirtualFootballImg,
  spaceman: slideSpacemanImg,
  jackpotVip: slideVipJackpotImg,
} as const;

export const MOST_PLAYED_GAME_SLIDES: FeaturedGameSlide[] = [
  {
    id: 'featured-aviator',
    kicker: 'Most Played Crash · #1 in Kenya',
    title: 'Aviator Live Multiplier Flight',
    subtitle: 'Cash out before takeoff at up to 30,000× with instant KES M-Pesa payouts and dual auto-cashout.',
    imageUrl: slideAviatorImg,
    ctaLabel: 'Play Aviator',
    href: '/casino/play/spribe/aviator',
    gameId: 'aviator',
    meta: 'Spribe · Min KES 10 · 95% RTP · Up to 30,000×',
  },
  {
    id: 'featured-jetx',
    kicker: 'Supersonic Crash · Most Played',
    title: 'JetX Twin-Engine Fighter',
    subtitle: 'Afterburner altitude climbs with dual-bet cockpit controls and continuous zero-pause rounds.',
    imageUrl: slideJetxImg,
    ctaLabel: 'Play JetX',
    href: '/casino/play/smartsoft/jetx',
    gameId: 'jetx',
    meta: 'SmartSoft · Min KES 10 · Up to 30,000×',
  },
  {
    id: 'featured-avionix',
    kicker: 'Stealth Interceptor · Top Trending',
    title: 'Avionix Stratosphere Climb',
    subtitle: 'Carbon-titanium supersonic cockpit with live Mach telemetry and uninterrupted high multipliers.',
    imageUrl: slideAvionixImg,
    ctaLabel: 'Play Avionix',
    href: '/casino/play/avionix/1',
    gameId: 'avionix-1',
    meta: 'Avionix Studio · Min KES 10 · Live radar HUD',
  },
  {
    id: 'featured-virtual-3d',
    kicker: 'Live 3D Stadium · Real Match Action',
    title: 'Virtual Football 3D Matchday',
    subtitle: 'Watch 15 animated players battle under stadium floodlights with instant matchday coupons every minute.',
    imageUrl: slideVirtualFootballImg,
    ctaLabel: 'Watch & Bet Virtuals',
    href: '/virtual',
    section: 'virtual',
    meta: 'Kiron & Pascal · 3D Broadcast & Pitchside Cam',
  },
  {
    id: 'featured-spaceman',
    kicker: 'Orbital Crash · Fan Favorite',
    title: 'Spaceman Deep-Space Flight',
    subtitle: 'Launch above Earth’s horizon with smooth monotonic multiplier climb and instant wallet settlement.',
    imageUrl: slideSpacemanImg,
    ctaLabel: 'Play Spaceman',
    href: '/casino/play/pragmatic/spaceman',
    gameId: 'spaceman',
    meta: 'Pragmatic Play · Min KES 10 · Up to 30,000×',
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
