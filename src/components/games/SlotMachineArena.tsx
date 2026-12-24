import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Info,
  Loader2,
  Play,
  RotateCw,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ASSETS } from '../../data/sportsbookData';
import { CasinoGame, CasinoWalletMode } from '../../types/sportsbook';
import { casinoAudio, isCasinoMuted, setCasinoMuted } from '../../utils/casinoAudio';
import { logRealCasinoHistory, requestCasinoOutcome } from '../../utils/casinoControlClient';
import { readActiveGameState, writeActiveGameState } from '../../utils/walletPersistence';

interface PersistedSlotState {
  stake: number;
  finalGridIds: string[][];
  candidateOrb: number | null;
  startedAt: number;
}

interface SlotMachineArenaProps {
  game: CasinoGame;
  userId?: string | null;
  customImageUrl?: string;
  walletMode?: CasinoWalletMode;
  balance: number;
  isLoggedIn: boolean;
  isPaused?: boolean;
  onWalletDelta: (delta: number, label: string) => boolean;
  onInPlayStakeChange?: (stake: number) => void;
  onOpenWallet: () => void;
  onLogin: () => void;
}

interface SlotSymbol {
  id: string;
  label: string;
  glyph: string;
  visualKind:
    | 'cherry'
    | 'watermelon'
    | 'grape'
    | 'lemon'
    | 'apple'
    | 'gem'
    | 'crown'
    | 'bolt'
    | 'bell'
    | 'bar'
    | 'seven'
    | 'fish'
    | 'hook'
    | 'moon'
    | 'book'
    | 'star'
    | 'card';
  bg: string;
  color: string;
  payout3: number;
  payout4: number;
  payout5: number;
  isScatter?: boolean;
  isWild?: boolean;
}

const SlotEmblemSvg: React.FC<{ sym: SlotSymbol; sizeClass?: string }> = ({
  sym,
  sizeClass = 'w-8 h-8 sm:w-11 sm:h-11',
}) => {
  switch (sym.visualKind) {
    case 'cherry':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <defs>
            <radialGradient id={`ch-${sym.id}`} cx="35%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#FDA4AF" />
              <stop offset="45%" stopColor="#DC2626" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </radialGradient>
          </defs>
          <path d="M32 10 Q28 24 21 34 M32 10 Q40 24 44 36" fill="none" stroke="#4ADE80" strokeWidth="3" strokeLinecap="round" />
          <path d="M32 10 C40 6 47 10 46 16 C40 16 34 14 32 10Z" fill="#22C55E" />
          <circle cx="21" cy="42" r="12" fill={`url(#ch-${sym.id})`} />
          <ellipse cx="17" cy="37" rx="3.5" ry="2" fill="#FFFFFF" opacity="0.6" transform="rotate(-25 17 37)" />
          <circle cx="43" cy="45" r="11" fill={`url(#ch-${sym.id})`} />
          <ellipse cx="39" cy="40" rx="3" ry="1.8" fill="#FFFFFF" opacity="0.6" transform="rotate(-25 39 40)" />
        </svg>
      );
    case 'watermelon':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <path d="M10 38 A22 22 0 0 0 54 38 Z" fill="#15803D" />
          <path d="M13 38 A19 19 0 0 0 51 38 Z" fill="#DCFCE7" />
          <path d="M16 38 A16 16 0 0 0 48 38 Z" fill="#E11D48" />
          <circle cx="25" cy="43" r="1.4" fill="#0F172A" />
          <circle cx="32" cy="46" r="1.4" fill="#0F172A" />
          <circle cx="39" cy="43" r="1.4" fill="#0F172A" />
        </svg>
      );
    case 'grape':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <path d="M32 8 L32 16" stroke="#22C55E" strokeWidth="3" strokeLinecap="round" />
          <circle cx="25" cy="24" r="6.5" fill="#7E22CE" />
          <circle cx="39" cy="24" r="6.5" fill="#9333EA" />
          <circle cx="20" cy="34" r="6.5" fill="#6B21A8" />
          <circle cx="32" cy="34" r="6.5" fill="#A855F7" />
          <circle cx="44" cy="34" r="6.5" fill="#7E22CE" />
          <circle cx="26" cy="44" r="6.5" fill="#9333EA" />
          <circle cx="38" cy="44" r="6.5" fill="#6B21A8" />
          <circle cx="32" cy="52" r="6" fill="#7E22CE" />
        </svg>
      );
    case 'lemon':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <ellipse cx="32" cy="34" rx="20" ry="15" transform="rotate(-18 32 34)" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.5" />
          <ellipse cx="26" cy="28" rx="6" ry="2.6" transform="rotate(-18 26 28)" fill="#FEF9C3" opacity="0.7" />
          <path d="M44 21 C51 16 54 22 48 25Z" fill="#22C55E" />
        </svg>
      );
    case 'apple':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <path d="M32 16 Q34 9 40 10" stroke="#22C55E" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <path d="M32 20 C22 14 14 23 15 36 C16 49 25 55 32 52 C39 55 48 49 49 36 C50 23 42 14 32 20Z" fill="#E11D48" />
          <ellipse cx="23" cy="29" rx="3" ry="6" fill="#FFFFFF" opacity="0.35" transform="rotate(-18 23 29)" />
        </svg>
      );
    case 'gem':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <polygon points="20,14 44,14 54,28 32,54 10,28" fill={sym.color} stroke="#FFFFFF" strokeWidth="1.4" />
          <polygon points="20,14 44,14 38,28 26,28" fill="#FFFFFF" opacity="0.35" />
          <polygon points="26,28 38,28 32,54" fill="#000000" opacity="0.22" />
        </svg>
      );
    case 'crown':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <polygon points="10,46 14,20 26,32 32,16 38,32 50,20 54,46" fill="#FBBF24" stroke="#FEF08A" strokeWidth="1.6" />
          <rect x="10" y="46" width="44" height="6" rx="2" fill="#D97706" />
          <circle cx="32" cy="14" r="3" fill="#FEF08A" />
        </svg>
      );
    case 'bolt':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <polygon points="36,8 16,36 30,36 26,56 48,26 34,26" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.5" />
        </svg>
      );
    case 'bell':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <path d="M32 10 C21 10 18 22 18 35 L13 44 L51 44 L46 35 C46 22 43 10 32 10Z" fill="#FBBF24" stroke="#FEF08A" strokeWidth="1.4" />
          <circle cx="32" cy="48" r="5" fill="#B45309" />
        </svg>
      );
    case 'bar':
    case 'seven':
      return (
        <div
          style={{ color: sym.color }}
          className="px-2 py-1 rounded border border-amber-300/50 bg-gradient-to-b from-amber-500/30 to-amber-900/40 font-mono text-base sm:text-xl font-black tracking-tighter shadow-inner"
        >
          {sym.glyph}
        </div>
      );
    case 'fish':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <ellipse cx="30" cy="32" rx="18" ry="11" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.4" />
          <polygon points="46,32 58,22 55,32 58,42" fill="#059669" />
          <circle cx="20" cy="29" r="2.2" fill="#0F172A" />
        </svg>
      );
    case 'hook':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <circle cx="32" cy="14" r="5" fill="none" stroke="#38BDF8" strokeWidth="3" />
          <path d="M32 19 L32 42 A10 10 0 0 1 16 40 L20 35" fill="none" stroke="#E2E8F0" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <circle cx="32" cy="32" r="20" fill="#FEF08A" />
          <circle cx="25" cy="26" r="4" fill="#CA8A04" opacity="0.25" />
          <circle cx="39" cy="38" r="5.5" fill="#CA8A04" opacity="0.2" />
        </svg>
      );
    case 'book':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <rect x="14" y="12" width="36" height="40" rx="4" fill="#92400E" stroke="#FACC15" strokeWidth="2" />
          <rect x="20" y="18" width="24" height="28" rx="2" fill="none" stroke="#FDE047" strokeWidth="1.4" />
          <circle cx="32" cy="32" r="5" fill="#FACC15" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 64 64" className={sizeClass}>
          <polygon points="32,8 38,24 56,24 41,35 47,52 32,42 17,52 23,35 8,24 26,24" fill={sym.color} stroke="#FFFFFF" strokeWidth="1.4" />
        </svg>
      );
    default:
      return (
        <span style={{ color: sym.color }} className="font-mono text-xl sm:text-3xl font-black">
          {sym.glyph}
        </span>
      );
  }
};

interface SlotThemeConfig {
  backdrop: string;
  frameBorder: string;
  titleColor: string;
  supportsMultipliers: boolean;
  symbols: SlotSymbol[];
}

const SLOT_THEMES: Record<string, SlotThemeConfig> = {
  bonanza: {
    backdrop: 'from-[#3B0764] via-[#4C0519] to-[#1E1B4B]',
    frameBorder: 'border-pink-400/40',
    titleColor: 'text-pink-300',
    supportsMultipliers: true,
    symbols: [
      { id: 'lolli', label: 'Star Scatter', glyph: '★', visualKind: 'star', bg: '#831843', color: '#F472B6', payout3: 3.0, payout4: 8.0, payout5: 22, isScatter: true },
      { id: 'heart', label: 'Ruby Heart', glyph: '♦', visualKind: 'gem', bg: '#701A75', color: '#F472B6', payout3: 2.6, payout4: 6.5, payout5: 18 },
      { id: 'gem', label: 'Violet Crystal', glyph: '♦', visualKind: 'gem', bg: '#312E81', color: '#C084FC', payout3: 2.1, payout4: 5.0, payout5: 13 },
      { id: 'melon', label: 'Watermelon', glyph: 'W', visualKind: 'watermelon', bg: '#064E3B', color: '#34D399', payout3: 1.5, payout4: 3.5, payout5: 9.0 },
      { id: 'plum', label: 'Ripe Grapes', glyph: 'G', visualKind: 'grape', bg: '#3B0764', color: '#A78BFA', payout3: 1.1, payout4: 2.5, payout5: 6.5 },
      { id: 'apple', label: 'Crisp Apple', glyph: 'A', visualKind: 'apple', bg: '#7F1D1D', color: '#FB7185', payout3: 1.1, payout4: 2.2, payout5: 5.0 },
      { id: 'banana', label: 'Fresh Lemon', glyph: 'L', visualKind: 'lemon', bg: '#713F12', color: '#FDE047', payout3: 0.9, payout4: 1.8, payout5: 4.0 },
    ],
  },
  olympus: {
    backdrop: 'from-[#1E1B4B] via-[#312E81] to-[#0F172A]',
    frameBorder: 'border-indigo-400/40',
    titleColor: 'text-amber-300',
    supportsMultipliers: true,
    symbols: [
      { id: 'zeus', label: 'Zeus Bolt', glyph: '⚡', visualKind: 'bolt', bg: '#312E81', color: '#FACC15', payout3: 3.0, payout4: 8.0, payout5: 22, isScatter: true },
      { id: 'crown', label: 'Golden Crown', glyph: 'C', visualKind: 'crown', bg: '#78350F', color: '#FDE047', payout3: 2.6, payout4: 6.5, payout5: 18 },
      { id: 'hourglass', label: 'Sapphire Gem', glyph: '♦', visualKind: 'gem', bg: '#1E3A8A', color: '#60A5FA', payout3: 2.1, payout4: 5.0, payout5: 13 },
      { id: 'ring', label: 'Amethyst Gem', glyph: '♦', visualKind: 'gem', bg: '#4C1D95', color: '#C4B5FD', payout3: 1.5, payout4: 3.5, payout5: 9.0 },
      { id: 'chalice', label: 'Gold Chalice', glyph: 'C', visualKind: 'crown', bg: '#713F12', color: '#FBBF24', payout3: 1.1, payout4: 2.5, payout5: 6.5 },
      { id: 'ruby', label: 'Ruby Gem', glyph: '♦', visualKind: 'gem', bg: '#7F1D1D', color: '#F87171', payout3: 1.1, payout4: 2.2, payout5: 5.0 },
      { id: 'emerald', label: 'Emerald Gem', glyph: '♦', visualKind: 'gem', bg: '#064E3B', color: '#34D399', payout3: 0.9, payout4: 1.8, payout5: 4.0 },
    ],
  },
  bass: {
    backdrop: 'from-[#0C4A6E] via-[#0F172A] to-[#064E3B]',
    frameBorder: 'border-sky-400/40',
    titleColor: 'text-sky-300',
    supportsMultipliers: false,
    symbols: [
      { id: 'fisherman', label: 'Golden Hook', glyph: 'W', visualKind: 'hook', bg: '#075985', color: '#38BDF8', payout3: 5.5, payout4: 15, payout5: 40, isWild: true },
      { id: 'bass', label: 'Trophy Bass', glyph: 'F', visualKind: 'fish', bg: '#065F46', color: '#34D399', payout3: 4.2, payout4: 11, payout5: 28 },
      { id: 'tackle', label: 'Gold Bullion', glyph: 'BAR', visualKind: 'bar', bg: '#7C2D12', color: '#FB923C', payout3: 3.2, payout4: 8.0, payout5: 20 },
      { id: 'float', label: 'Ruby Gem', glyph: '♦', visualKind: 'gem', bg: '#7F1D1D', color: '#F87171', payout3: 2.2, payout4: 5.5, payout5: 13 },
      { id: 'ace', label: 'Ace A', glyph: 'A', visualKind: 'card', bg: '#1E293B', color: '#F8FAFC', payout3: 1.5, payout4: 3.5, payout5: 8.5 },
      { id: 'king', label: 'King K', glyph: 'K', visualKind: 'card', bg: '#1E293B', color: '#FCD34D', payout3: 1.1, payout4: 2.5, payout5: 6.0 },
      { id: 'queen', label: 'Queen Q', glyph: 'Q', visualKind: 'card', bg: '#1E293B', color: '#93C5FD', payout3: 1.1, payout4: 2.2, payout5: 5.0 },
    ],
  },
  sugar: {
    backdrop: 'from-[#831843] via-[#4C1D95] to-[#1E1B4B]',
    frameBorder: 'border-fuchsia-400/40',
    titleColor: 'text-fuchsia-300',
    supportsMultipliers: true,
    symbols: [
      { id: 'rocket', label: 'Star Scatter', glyph: '★', visualKind: 'star', bg: '#9D174D', color: '#F472B6', payout3: 3.0, payout4: 8.0, payout5: 22, isScatter: true },
      { id: 'bear', label: 'Gold Crown', glyph: 'C', visualKind: 'crown', bg: '#78350F', color: '#FBBF24', payout3: 2.6, payout4: 6.5, payout5: 18 },
      { id: 'star', label: 'Diamond Star', glyph: '♦', visualKind: 'gem', bg: '#4C1D95', color: '#FDE047', payout3: 2.1, payout4: 5.0, payout5: 13 },
      { id: 'donut', label: 'Ripe Grapes', glyph: 'G', visualKind: 'grape', bg: '#701A75', color: '#F0ABFC', payout3: 1.5, payout4: 3.5, payout5: 9.0 },
      { id: 'cupcake', label: 'Watermelon', glyph: 'W', visualKind: 'watermelon', bg: '#064E3B', color: '#6EE7B7', payout3: 1.1, payout4: 2.5, payout5: 6.5 },
      { id: 'cherry', label: 'Twin Cherry', glyph: 'C', visualKind: 'cherry', bg: '#7F1D1D', color: '#FCA5A5', payout3: 1.1, payout4: 2.2, payout5: 5.0 },
      { id: 'lemon', label: 'Fresh Lemon', glyph: 'L', visualKind: 'lemon', bg: '#713F12', color: '#FEF08A', payout3: 0.9, payout4: 1.8, payout5: 4.0 },
    ],
  },
  fruit: {
    backdrop: 'from-[#7C2D12] via-[#450A0A] to-[#111827]',
    frameBorder: 'border-orange-400/40',
    titleColor: 'text-orange-300',
    supportsMultipliers: false,
    symbols: [
      { id: 'seven', label: 'Blazing 777', glyph: '777', visualKind: 'seven', bg: '#991B1B', color: '#FACC15', payout3: 5.5, payout4: 15, payout5: 40, isWild: true },
      { id: 'bar', label: 'Golden BAR', glyph: 'BAR', visualKind: 'bar', bg: '#78350F', color: '#FDE047', payout3: 4.2, payout4: 11, payout5: 28 },
      { id: 'bell', label: 'Liberty Bell', glyph: 'B', visualKind: 'bell', bg: '#713F12', color: '#FBBF24', payout3: 3.2, payout4: 8.0, payout5: 20 },
      { id: 'melon', label: 'Watermelon', glyph: 'W', visualKind: 'watermelon', bg: '#064E3B', color: '#34D399', payout3: 2.2, payout4: 5.5, payout5: 13 },
      { id: 'lemon', label: 'Golden Lemon', glyph: 'L', visualKind: 'lemon', bg: '#713F12', color: '#FDE047', payout3: 1.5, payout4: 3.5, payout5: 8.5 },
      { id: 'plum', label: 'Purple Grapes', glyph: 'G', visualKind: 'grape', bg: '#581C87', color: '#C084FC', payout3: 1.1, payout4: 2.5, payout5: 6.0 },
      { id: 'cherry', label: 'Cherries', glyph: 'C', visualKind: 'cherry', bg: '#7F1D1D', color: '#FB7185', payout3: 1.1, payout4: 2.2, payout5: 5.0 },
    ],
  },
  wolf: {
    backdrop: 'from-[#78350F] via-[#27170A] to-[#0F172A]',
    frameBorder: 'border-amber-500/40',
    titleColor: 'text-amber-300',
    supportsMultipliers: true,
    symbols: [
      { id: 'wolf', label: 'Golden Crown Wild', glyph: 'WILD', visualKind: 'crown', bg: '#451A03', color: '#FBBF24', payout3: 2.8, payout4: 7.5, payout5: 20, isWild: true },
      { id: 'moon', label: 'Full Moon', glyph: 'M', visualKind: 'moon', bg: '#1E3A8A', color: '#FEF08A', payout3: 2.2, payout4: 5.5, payout5: 15, isScatter: true },
      { id: 'buffalo', label: 'Gold Ingot', glyph: 'BAR', visualKind: 'bar', bg: '#7C2D12', color: '#FDBA74', payout3: 1.7, payout4: 4.2, payout5: 10 },
      { id: 'eagle', label: 'Amber Gem', glyph: '♦', visualKind: 'gem', bg: '#3F2E21', color: '#FBBF24', payout3: 1.3, payout4: 3.0, payout5: 7.5 },
      { id: 'puma', label: 'Star Emblem', glyph: '★', visualKind: 'star', bg: '#713F12', color: '#FCD34D', payout3: 1.1, payout4: 2.3, payout5: 5.5 },
      { id: 'ace', label: 'Ace A', glyph: 'A', visualKind: 'card', bg: '#1E293B', color: '#F8FAFC', payout3: 1.1, payout4: 2.0, payout5: 4.5 },
      { id: 'king', label: 'King K', glyph: 'K', visualKind: 'card', bg: '#1E293B', color: '#93C5FD', payout3: 0.85, payout4: 1.7, payout5: 3.6 },
    ],
  },
  book: {
    backdrop: 'from-[#713F12] via-[#422006] to-[#090D16]',
    frameBorder: 'border-yellow-500/40',
    titleColor: 'text-yellow-300',
    supportsMultipliers: false,
    symbols: [
      { id: 'book', label: 'Book Wild', glyph: 'B', visualKind: 'book', bg: '#78350F', color: '#FACC15', payout3: 5.5, payout4: 15, payout5: 40, isWild: true },
      { id: 'pharaoh', label: 'Royal Crown', glyph: 'C', visualKind: 'crown', bg: '#713F12', color: '#FDE047', payout3: 4.2, payout4: 11, payout5: 28 },
      { id: 'ankh', label: 'Sun Bolt', glyph: '⚡', visualKind: 'bolt', bg: '#451A03', color: '#FBBF24', payout3: 3.2, payout4: 8.0, payout5: 20 },
      { id: 'scarab', label: 'Emerald Gem', glyph: '♦', visualKind: 'gem', bg: '#065F46', color: '#34D399', payout3: 2.2, payout4: 5.5, payout5: 13 },
      { id: 'ace', label: 'Ace A', glyph: 'A', visualKind: 'card', bg: '#1E293B', color: '#F8FAFC', payout3: 1.5, payout4: 3.5, payout5: 8.5 },
      { id: 'king', label: 'King K', glyph: 'K', visualKind: 'card', bg: '#1E293B', color: '#FCD34D', payout3: 1.1, payout4: 2.5, payout5: 6.0 },
      { id: 'ten', label: 'Ten 10', glyph: '10', visualKind: 'card', bg: '#1E293B', color: '#CBD5E1', payout3: 1.1, payout4: 2.2, payout5: 5.0 },
    ],
  },
  starburst: {
    backdrop: 'from-[#3B0764] via-[#1E1B4B] to-[#090D16]',
    frameBorder: 'border-purple-400/40',
    titleColor: 'text-purple-300',
    supportsMultipliers: false,
    symbols: [
      { id: 'starburst', label: 'Starburst Wild', glyph: '★', visualKind: 'star', bg: '#581C87', color: '#FDE047', payout3: 5.5, payout4: 15, payout5: 40, isWild: true },
      { id: 'bar', label: 'Cosmic BAR', glyph: 'BAR', visualKind: 'bar', bg: '#312E81', color: '#38BDF8', payout3: 4.2, payout4: 11, payout5: 28 },
      { id: 'seven', label: 'Lucky 777', glyph: '777', visualKind: 'seven', bg: '#831843', color: '#F472B6', payout3: 3.2, payout4: 8.0, payout5: 20 },
      { id: 'diamond', label: 'Blue Diamond', glyph: '♦', visualKind: 'gem', bg: '#075985', color: '#38BDF8', payout3: 2.2, payout4: 5.5, payout5: 13 },
      { id: 'amethyst', label: 'Purple Gem', glyph: '♦', visualKind: 'gem', bg: '#4C1D95', color: '#C084FC', payout3: 1.5, payout4: 3.5, payout5: 8.5 },
      { id: 'emerald', label: 'Green Gem', glyph: '♦', visualKind: 'gem', bg: '#064E3B', color: '#34D399', payout3: 1.1, payout4: 2.5, payout5: 6.0 },
      { id: 'sun', label: 'Amber Gem', glyph: '♦', visualKind: 'gem', bg: '#78350F', color: '#FBBF24', payout3: 1.1, payout4: 2.2, payout5: 5.0 },
    ],
  },
  cherry3: {
    backdrop: 'from-[#7F1D1D] via-[#450A0A] to-[#090D16]',
    frameBorder: 'border-rose-400/50',
    titleColor: 'text-rose-300',
    supportsMultipliers: false,
    symbols: [
      { id: 'seven', label: 'Triple 777', glyph: '777', visualKind: 'seven', bg: '#991B1B', color: '#FEF08A', payout3: 6.0, payout4: 18, payout5: 50, isWild: true },
      { id: 'cherry', label: 'Ruby Cherries', glyph: 'C', visualKind: 'cherry', bg: '#881337', color: '#FDA4AF', payout3: 4.0, payout4: 10, payout5: 25 },
      { id: 'bell', label: 'Gold Bell', glyph: 'B', visualKind: 'bell', bg: '#78350F', color: '#FACC15', payout3: 3.0, payout4: 7.5, payout5: 18 },
      { id: 'bar', label: 'Double BAR', glyph: 'BAR', visualKind: 'bar', bg: '#451A03', color: '#FDE047', payout3: 2.2, payout4: 5.0, payout5: 12 },
      { id: 'melon', label: 'Watermelon', glyph: 'W', visualKind: 'watermelon', bg: '#064E3B', color: '#34D399', payout3: 1.5, payout4: 3.5, payout5: 8.5 },
      { id: 'lemon', label: 'Golden Lemon', glyph: 'L', visualKind: 'lemon', bg: '#713F12', color: '#FDE047', payout3: 1.1, payout4: 2.5, payout5: 6.0 },
      { id: 'grape', label: 'Sweet Grape', glyph: 'G', visualKind: 'grape', bg: '#581C87', color: '#C084FC', payout3: 1.0, payout4: 2.0, payout5: 4.5 },
    ],
  },
  cocktail: {
    backdrop: 'from-[#065F46] via-[#78350F] to-[#090D16]',
    frameBorder: 'border-amber-400/50',
    titleColor: 'text-amber-300',
    supportsMultipliers: false,
    symbols: [
      { id: 'melon', label: 'Cocktail Melon', glyph: 'W', visualKind: 'watermelon', bg: '#047857', color: '#6EE7B7', payout3: 5.5, payout4: 14, payout5: 38, isWild: true },
      { id: 'cherry', label: 'Bar Cherry', glyph: 'C', visualKind: 'cherry', bg: '#9F1239', color: '#FB7185', payout3: 4.0, payout4: 10, payout5: 25 },
      { id: 'lemon', label: 'Citrus Lemon', glyph: 'L', visualKind: 'lemon', bg: '#854D0E', color: '#FEF08A', payout3: 3.0, payout4: 7.5, payout5: 18 },
      { id: 'apple', label: 'Crisp Apple', glyph: 'A', visualKind: 'apple', bg: '#991B1B', color: '#FCA5A5', payout3: 2.2, payout4: 5.0, payout5: 12 },
      { id: 'grape', label: 'Island Grape', glyph: 'G', visualKind: 'grape', bg: '#6B21A8', color: '#D8B4FE', payout3: 1.5, payout4: 3.5, payout5: 8.0 },
      { id: 'bell', label: 'Tiki Bell', glyph: 'B', visualKind: 'bell', bg: '#78350F', color: '#FBBF24', payout3: 1.1, payout4: 2.5, payout5: 6.0 },
      { id: 'star', label: 'Sunset Star', glyph: '★', visualKind: 'star', bg: '#9A3412', color: '#FDBA74', payout3: 1.0, payout4: 2.0, payout5: 4.5, isScatter: true },
    ],
  },
  diamond: {
    backdrop: 'from-[#0C4A6E] via-[#1E1B4B] to-[#020617]',
    frameBorder: 'border-cyan-400/50',
    titleColor: 'text-cyan-300',
    supportsMultipliers: true,
    symbols: [
      { id: 'diamond', label: 'Prism Diamond', glyph: '♦', visualKind: 'gem', bg: '#0369A1', color: '#38BDF8', payout3: 5.0, payout4: 14, payout5: 36, isWild: true },
      { id: 'seven', label: 'Neon 777', glyph: '777', visualKind: 'seven', bg: '#312E81', color: '#7DD3FC', payout3: 3.5, payout4: 9.0, payout5: 24 },
      { id: 'star', label: 'Nova Star', glyph: '★', visualKind: 'star', bg: '#1E3A8A', color: '#E0F2FE', payout3: 2.8, payout4: 7.0, payout5: 18, isScatter: true },
      { id: 'emerald', label: 'Mint Prism', glyph: '♦', visualKind: 'gem', bg: '#065F46', color: '#34D399', payout3: 2.0, payout4: 4.5, payout5: 11 },
      { id: 'amethyst', label: 'Violet Shard', glyph: '♦', visualKind: 'gem', bg: '#4C1D95', color: '#C084FC', payout3: 1.4, payout4: 3.2, payout5: 7.5 },
      { id: 'bar', label: 'Chrome BAR', glyph: 'BAR', visualKind: 'bar', bg: '#0F172A', color: '#94A3B8', payout3: 1.1, payout4: 2.4, payout5: 5.5 },
      { id: 'ruby', label: 'Laser Ruby', glyph: '♦', visualKind: 'gem', bg: '#881337', color: '#FB7185', payout3: 0.9, payout4: 1.9, payout5: 4.2 },
    ],
  },
  pharaoh: {
    backdrop: 'from-[#78350F] via-[#1C1917] to-[#090D16]',
    frameBorder: 'border-amber-400/50',
    titleColor: 'text-amber-300',
    supportsMultipliers: false,
    symbols: [
      { id: 'pharaoh', label: 'Pharaoh Crown', glyph: 'C', visualKind: 'crown', bg: '#78350F', color: '#FEF08A', payout3: 5.5, payout4: 15, payout5: 40, isWild: true },
      { id: 'book', label: 'Gold Scroll', glyph: 'B', visualKind: 'book', bg: '#713F12', color: '#FACC15', payout3: 4.2, payout4: 11, payout5: 28, isScatter: true },
      { id: 'ankh', label: 'Ra Sun Bolt', glyph: '⚡', visualKind: 'bolt', bg: '#451A03', color: '#FBBF24', payout3: 3.2, payout4: 8.0, payout5: 20 },
      { id: 'scarab', label: 'Scarab Emerald', glyph: '♦', visualKind: 'gem', bg: '#065F46', color: '#34D399', payout3: 2.2, payout4: 5.5, payout5: 13 },
      { id: 'ace', label: 'Ace A', glyph: 'A', visualKind: 'card', bg: '#292524', color: '#FDE68A', payout3: 1.5, payout4: 3.5, payout5: 8.5 },
      { id: 'king', label: 'King K', glyph: 'K', visualKind: 'card', bg: '#292524', color: '#FCD34D', payout3: 1.1, payout4: 2.5, payout5: 6.0 },
      { id: 'queen', label: 'Queen Q', glyph: 'Q', visualKind: 'card', bg: '#292524', color: '#D6D3D1', payout3: 1.1, payout4: 2.2, payout5: 5.0 },
    ],
  },
  crownfire: {
    backdrop: 'from-[#831843] via-[#4C0519] to-[#090D16]',
    frameBorder: 'border-pink-400/50',
    titleColor: 'text-amber-300',
    supportsMultipliers: false,
    symbols: [
      { id: 'crown', label: 'Royal Crown', glyph: 'C', visualKind: 'crown', bg: '#831843', color: '#FDE047', payout3: 5.5, payout4: 15, payout5: 40, isWild: true },
      { id: 'seven', label: 'Fire 777', glyph: '777', visualKind: 'seven', bg: '#991B1B', color: '#FACC15', payout3: 4.2, payout4: 11, payout5: 28 },
      { id: 'star', label: 'Crown Star', glyph: '★', visualKind: 'star', bg: '#701A75', color: '#F472B6', payout3: 3.2, payout4: 8.0, payout5: 20, isScatter: true },
      { id: 'cherry', label: 'Flame Cherry', glyph: 'C', visualKind: 'cherry', bg: '#881337', color: '#FDA4AF', payout3: 2.2, payout4: 5.5, payout5: 13 },
      { id: 'melon', label: 'Melon Slice', glyph: 'W', visualKind: 'watermelon', bg: '#064E3B', color: '#34D399', payout3: 1.5, payout4: 3.5, payout5: 8.5 },
      { id: 'grape', label: 'Royal Grape', glyph: 'G', visualKind: 'grape', bg: '#581C87', color: '#C084FC', payout3: 1.1, payout4: 2.5, payout5: 6.0 },
      { id: 'lemon', label: 'Gold Lemon', glyph: 'L', visualKind: 'lemon', bg: '#713F12', color: '#FEF08A', payout3: 1.1, payout4: 2.2, payout5: 5.0 },
    ],
  },
};

SLOT_THEMES.fire = SLOT_THEMES.fruit;
SLOT_THEMES.buffalo = SLOT_THEMES.wolf;

// 5 classic paylines on a 5x3 grid [col0Row, col1Row, col2Row, col3Row, col4Row]
const PAYLINES: { name: string; rows: number[]; color: string }[] = [
  { name: 'Middle Line', rows: [1, 1, 1, 1, 1], color: '#10B981' },
  { name: 'Top Line', rows: [0, 0, 0, 0, 0], color: '#F59E0B' },
  { name: 'Bottom Line', rows: [2, 2, 2, 2, 2], color: '#0EA5E9' },
  { name: 'V-Shape', rows: [0, 1, 2, 1, 0], color: '#EC4899' },
  { name: 'Inverted V', rows: [2, 1, 0, 1, 2], color: '#A855F7' },
];

function pickWeightedSymbol(symbols: SlotSymbol[], supportsMultipliers: boolean): SlotSymbol {
  // Calibrated ~86-91% owner-sustainable RTP across both orb and non-orb slot variants
  const weights = supportsMultipliers ? [5, 8, 12, 16, 19, 20, 20] : [6, 9, 13, 17, 19, 18, 18];
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < symbols.length; i++) {
    r -= weights[i] ?? 15;
    if (r <= 0) return symbols[i];
  }
  return symbols[symbols.length - 1];
}

function generateGrid(symbols: SlotSymbol[], supportsMultipliers: boolean): SlotSymbol[][] {
  // 5 columns, 3 rows each
  return Array.from({ length: 5 }, () =>
    Array.from({ length: 3 }, () => pickWeightedSymbol(symbols, supportsMultipliers))
  );
}

function scoreSlotGridMultiplier(grid: SlotSymbol[][], symbols: SlotSymbol[]): number {
  let totalMult = 0;
  for (const line of PAYLINES) {
    const lineSyms = line.rows.map((r, c) => grid[c][r]);
    const baseSym = lineSyms.find((s) => !s.isWild) || lineSyms[0];
    if (!baseSym || baseSym.isScatter) continue;
    let matchCount = 0;
    for (let c = 0; c < 5; c++) {
      const s = lineSyms[c];
      if (s.id === baseSym.id || s.isWild) matchCount += 1;
      else break;
    }
    if (matchCount >= 3) {
      totalMult += matchCount === 5 ? baseSym.payout5 : matchCount === 4 ? baseSym.payout4 : baseSym.payout3;
    }
  }
  let scatters = 0;
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 3; r++) {
      if (grid[c][r].isScatter) scatters += 1;
    }
  }
  if (scatters >= 3) {
    const scatterSym = symbols.find((s) => s.isScatter) || symbols[0];
    totalMult += scatters >= 5 ? scatterSym.payout5 : scatters === 4 ? scatterSym.payout4 : scatterSym.payout3;
  }
  return totalMult;
}

function generateControlledGrid(
  symbols: SlotSymbol[],
  supportsMultipliers: boolean,
  tier: 'loss' | 'win' | 'big_win',
  targetMultiplier: number
): { finalGrid: SlotSymbol[][]; candidateOrb: number | null } {
  const nonSpecial = symbols.filter((s) => !s.isScatter && !s.isWild);
  const pool = nonSpecial.length >= 2 ? nonSpecial : symbols;

  if (tier === 'loss') {
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const g = generateGrid(symbols, supportsMultipliers);
      // Force break in column 0 vs column 1 across all rows to prevent accidental payline matches
      for (let r = 0; r < 3; r += 1) {
        if (g[0][r].id === g[1][r].id || g[1][r].isWild) {
          g[1][r] = pool.find((s) => s.id !== g[0][r].id) || pool[pool.length - 1];
        }
        if (g[2][r].isScatter) g[2][r] = pool[pool.length - 1];
        if (g[3][r].isScatter) g[3][r] = pool[0];
        if (g[4][r].isScatter) g[4][r] = pool[pool.length - 1];
      }
      if (scoreSlotGridMultiplier(g, symbols) === 0) {
        return { finalGrid: g, candidateOrb: null };
      }
    }
    // Guaranteed zero-match fallback grid
    const fallbackGrid: SlotSymbol[][] = Array.from({ length: 5 }, (_, c) =>
      Array.from({ length: 3 }, (__, r) => pool[(c + r) % pool.length])
    );
    return { finalGrid: fallbackGrid, candidateOrb: null };
  }

  // Construct clean winning grid calibrated to targetMultiplier
  const g = generateGrid(symbols, supportsMultipliers);
  // Start from non-matching base so only chosen payline hits cleanly
  for (let c = 0; c < 5; c += 1) {
    for (let r = 0; r < 3; r += 1) {
      g[c][r] = pool[(c * 2 + r) % pool.length];
    }
  }
  const line = PAYLINES[Math.floor(Math.random() * 3)];
  const matchCount = tier === 'big_win' || targetMultiplier >= 8 ? 5 : targetMultiplier >= 3 ? 4 : 3;
  let chosen = pool[pool.length - 1];
  let bestDiff = Infinity;
  for (const s of symbols) {
    if (s.isScatter) continue;
    const p = matchCount === 5 ? s.payout5 : matchCount === 4 ? s.payout4 : s.payout3;
    const diff = Math.abs(p - targetMultiplier);
    if (diff < bestDiff) {
      bestDiff = diff;
      chosen = s;
    }
  }
  for (let c = 0; c < matchCount; c += 1) {
    g[c][line.rows[c]] = chosen;
  }
  if (matchCount < 5) {
    const breaker = pool.find((s) => s.id !== chosen.id) || pool[0];
    g[matchCount][line.rows[matchCount]] = breaker;
  }
  let candidateOrb: number | null = null;
  if (supportsMultipliers && (tier === 'big_win' || targetMultiplier >= 8)) {
    const basePay = matchCount === 5 ? chosen.payout5 : matchCount === 4 ? chosen.payout4 : chosen.payout3;
    if (targetMultiplier > basePay * 1.5) {
      candidateOrb = Math.max(2, Math.min(20, Math.round(targetMultiplier / Math.max(1, basePay))));
    }
  }
  return { finalGrid: g, candidateOrb };
}

export const SlotMachineArena: React.FC<SlotMachineArenaProps> = ({
  game,
  userId = null,
  customImageUrl,
  walletMode = 'real',
  balance,
  isLoggedIn,
  isPaused = false,
  onWalletDelta,
  onInPlayStakeChange,
  onOpenWallet,
  onLogin,
}) => {
  const unitLabel = walletMode === 'demo' ? 'DEMO' : 'KSh';
  const theme = useMemo(
    () => SLOT_THEMES[game.themeKey || 'bonanza'] || SLOT_THEMES.bonanza,
    [game.themeKey]
  );

  const [grid, setGrid] = useState<SlotSymbol[][]>(() =>
    generateGrid(theme.symbols, theme.supportsMultipliers)
  );
  const [stake, setStake] = useState<number>(Math.max(game.minBet, 50));
  const [spinningCols, setSpinningCols] = useState<boolean[]>([false, false, false, false, false]);
  const [winningCells, setWinningCells] = useState<Set<string>>(new Set());
  const [winningLineNames, setWinningLineNames] = useState<string[]>([]);
  const [multiplierOrb, setMultiplierOrb] = useState<number | null>(null);
  const [lastWin, setLastWin] = useState<number>(0);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [turbo, setTurbo] = useState(false);
  const [autoSpinsLeft, setAutoSpinsLeft] = useState(0);
  const [showPaytable, setShowPaytable] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => isCasinoMuted());
  const [recentWins, setRecentWins] = useState<{ stake: number; win: number }[]>([]);

  const isSpinning = spinningCols.some(Boolean);
  const spinIntervalRef = useRef<number | null>(null);
  const timeoutsRef = useRef<number[]>([]);
  const autoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setGrid(generateGrid(theme.symbols, theme.supportsMultipliers));
    setWinningCells(new Set());
    setWinningLineNames([]);
    setMultiplierOrb(null);
    setLastWin(0);
    setStatusMsg(null);
    setAutoSpinsLeft(0);

    const saved = readActiveGameState<PersistedSlotState>(userId, game.id);
    if (saved && Array.isArray(saved.finalGridIds) && saved.finalGridIds.length === 5) {
      writeActiveGameState(userId, game.id, null);
      onInPlayStakeChange?.(0);
      const restoredGrid = saved.finalGridIds.map((colIds) =>
        colIds.map(
          (id) => theme.symbols.find((s) => s.id === id) || theme.symbols[0]
        )
      );
      setStake(saved.stake || Math.max(game.minBet, 50));
      setGrid(restoredGrid);
      const resumeTimer = window.setTimeout(() => {
        evaluateGrid(restoredGrid, saved.stake, saved.candidateOrb);
      }, 280);
      timeoutsRef.current.push(resumeTimer);
    }
  }, [game.id, theme, userId]);

  useEffect(() => {
    return () => {
      if (spinIntervalRef.current) window.clearInterval(spinIntervalRef.current);
      if (autoTimerRef.current) window.clearTimeout(autoTimerRef.current);
      timeoutsRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const evaluateGrid = (finalGrid: SlotSymbol[][], currentStake: number, orbMult: number | null) => {
    writeActiveGameState(userId, game.id, null);
    onInPlayStakeChange?.(0);
    const winCellKeys = new Set<string>();
    const lineNames: string[] = [];
    let totalMult = 0;

    // Evaluate 5 paylines left-to-right (3, 4, or 5 matching, Wild substitutes for non-scatter)
    for (const line of PAYLINES) {
      const lineSyms = line.rows.map((r, c) => finalGrid[c][r]);
      const baseSym = lineSyms.find((s) => !s.isWild) || lineSyms[0];
      if (!baseSym || baseSym.isScatter) continue;

      let matchCount = 0;
      for (let c = 0; c < 5; c++) {
        const s = lineSyms[c];
        if (s.id === baseSym.id || s.isWild) {
          matchCount += 1;
        } else {
          break;
        }
      }

      if (matchCount >= 3) {
        const pay =
          matchCount === 5
            ? baseSym.payout5
            : matchCount === 4
            ? baseSym.payout4
            : baseSym.payout3;
        totalMult += pay;
        lineNames.push(`${line.name} (${matchCount}x ${baseSym.label})`);
        for (let c = 0; c < matchCount; c++) {
          winCellKeys.add(`${c}-${line.rows[c]}`);
        }
      }
    }

    // Evaluate Scatter wins anywhere on grid (3+)
    const scatterCoords: string[] = [];
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 3; r++) {
        if (finalGrid[c][r].isScatter) {
          scatterCoords.push(`${c}-${r}`);
        }
      }
    }
    if (scatterCoords.length >= 3) {
      const scatterSym = theme.symbols.find((s) => s.isScatter) || theme.symbols[0];
      const scatterPay =
        scatterCoords.length >= 5
          ? scatterSym.payout5
          : scatterCoords.length === 4
          ? scatterSym.payout4
          : scatterSym.payout3;
      totalMult += scatterPay;
      lineNames.push(`${scatterCoords.length}x Scatter Bonus`);
      scatterCoords.forEach((k) => winCellKeys.add(k));
    }

    const finalOrb = totalMult > 0 && orbMult ? orbMult : null;
    const appliedMult = finalOrb ? totalMult * finalOrb : totalMult;
    const payout = appliedMult > 0 ? Math.round(currentStake * appliedMult) : 0;

    setWinningCells(winCellKeys);
    setWinningLineNames(lineNames);
    setMultiplierOrb(finalOrb);

    if (payout > 0) {
      onWalletDelta(payout, `${game.title} Win (${appliedMult.toFixed(1)}x)`);
      setLastWin(payout);
      setRecentWins((prev) => [{ stake: currentStake, win: payout }, ...prev.slice(0, 7)]);
      casinoAudio.win(payout >= currentStake * 5);
      setStatusMsg({
        type: 'ok',
        text: `${finalOrb ? `${finalOrb}x Multiplier! ` : ''}Won ${unitLabel} ${payout.toLocaleString()}`,
      });
      if (walletMode === 'real') {
        void logRealCasinoHistory({
          gameId: game.id,
          gameTitle: game.title,
          engine: game.engine,
          stake: currentStake,
          payout,
          multiplier: Number(appliedMult.toFixed(2)),
          outcomeSummary: lineNames.slice(0, 2).join(' + ') || 'Payline Win',
        });
      }
    } else {
      setLastWin(0);
      setStatusMsg({ type: 'info', text: 'No payline match this spin. Spin again!' });
      if (walletMode === 'real') {
        void logRealCasinoHistory({
          gameId: game.id,
          gameTitle: game.title,
          engine: game.engine,
          stake: currentStake,
          payout: 0,
          multiplier: 0,
          outcomeSummary: 'No payline match',
        });
      }
    }
  };

  const spinSubmittingRef = useRef(false);

  const triggerSpin = async () => {
    if (isSpinning || spinSubmittingRef.current) return;

    if (isPaused) {
      setAutoSpinsLeft(0);
      setStatusMsg({ type: 'err', text: `${game.title} is temporarily paused by Admin.` });
      return;
    }

    if (walletMode === 'real' && !isLoggedIn) {
      setAutoSpinsLeft(0);
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES slots.' });
      onLogin();
      return;
    }

    if (balance < stake || balance <= 0) {
      setAutoSpinsLeft(0);
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? `Demo balance ${balance.toLocaleString()} DEMO is below stake ${stake} DEMO. Tap Refill Demo Chips.`
            : `Balance KSh ${balance.toLocaleString('en-KE')} is below stake KSh ${stake}. Deposit via M-Pesa.`,
      });
      return;
    }

    spinSubmittingRef.current = true;
    const serverRes = await requestCasinoOutcome(game.id, { stake });
    spinSubmittingRef.current = false;

    if (!serverRes.ok) {
      setAutoSpinsLeft(0);
      setStatusMsg({
        type: 'err',
        text: serverRes.error || `${game.title} round could not start.`,
      });
      return;
    }

    const debited = onWalletDelta(-stake, `${game.title} Spin`);
    if (!debited) {
      setAutoSpinsLeft(0);
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? 'Insufficient Demo Chips. Tap Refill Demo Chips.'
            : 'Insufficient wallet balance. Deposit via M-Pesa.',
      });
      return;
    }

    casinoAudio.click();
    setWinningCells(new Set());
    setWinningLineNames([]);
    setMultiplierOrb(null);
    setLastWin(0);
    setStatusMsg(null);
    setSpinningCols([true, true, true, true, true]);

    const outcomeTier =
      serverRes.outcome?.outcome === 'big_win' || serverRes.outcome?.outcome === 'win'
        ? serverRes.outcome.outcome
        : 'loss';
    const targetMult = Number(serverRes.outcome?.targetMultiplier) || 0;
    const { finalGrid, candidateOrb } = generateControlledGrid(
      theme.symbols,
      theme.supportsMultipliers,
      outcomeTier,
      targetMult
    );

    writeActiveGameState<PersistedSlotState>(userId, game.id, {
      stake,
      finalGridIds: finalGrid.map((col) => col.map((s) => s.id)),
      candidateOrb,
      startedAt: Date.now(),
    });
    onInPlayStakeChange?.(stake);

    const stepMs = turbo ? 60 : 95;
    if (spinIntervalRef.current) window.clearInterval(spinIntervalRef.current);
    spinIntervalRef.current = window.setInterval(() => {
      casinoAudio.spinTick();
      setGrid((prev) =>
        prev.map((col, ci) =>
          spinningColsRef.current[ci]
            ? Array.from({ length: 3 }, () =>
                pickWeightedSymbol(theme.symbols, theme.supportsMultipliers)
              )
            : col
        )
      );
    }, stepMs);

    const stopDelays = turbo
      ? [180, 260, 340, 420, 520]
      : [420, 640, 860, 1080, 1300];

    timeoutsRef.current.forEach((t) => window.clearTimeout(t));
    timeoutsRef.current = [];

    stopDelays.forEach((delay, colIdx) => {
      const tid = window.setTimeout(() => {
        casinoAudio.reelStop(colIdx);
        setSpinningCols((prev) => {
          const next = [...prev];
          next[colIdx] = false;
          return next;
        });
        setGrid((prev) => {
          const next = [...prev];
          next[colIdx] = finalGrid[colIdx];
          return next;
        });

        if (colIdx === 4) {
          if (spinIntervalRef.current) {
            window.clearInterval(spinIntervalRef.current);
            spinIntervalRef.current = null;
          }
          evaluateGrid(finalGrid, stake, candidateOrb);
        }
      }, delay);
      timeoutsRef.current.push(tid);
    });
  };

  const spinningColsRef = useRef(spinningCols);
  spinningColsRef.current = spinningCols;

  // Auto-spin scheduler
  useEffect(() => {
    if (autoSpinsLeft <= 0 || isSpinning) return;
    autoTimerRef.current = window.setTimeout(() => {
      setAutoSpinsLeft((n) => Math.max(0, n - 1));
      triggerSpin();
    }, turbo ? 550 : 900);
    return () => {
      if (autoTimerRef.current) window.clearTimeout(autoTimerRef.current);
    };
  }, [autoSpinsLeft, isSpinning]);

  const toggleMute = () => {
    const next = !muted;
    setCasinoMuted(next);
    setMuted(next);
  };

  const backdropCover = (customImageUrl || '').trim() || game.imageUrl || ASSETS.coverSweetBonanza;

  return (
    <div className="flex flex-col gap-4">
      <div
        className={`relative overflow-hidden rounded-2xl border ${theme.frameBorder} bg-gradient-to-br ${theme.backdrop} p-4 sm:p-6 shadow-2xl`}
      >
        <img
          src={backdropCover}
          alt=""
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover opacity-40 pointer-events-none ${
            isSpinning ? 'animate-cinema-flight' : 'animate-cinema-kenburns'
          }`}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/55 via-black/35 to-black/75"
        />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 -left-1/3 w-1/2 pointer-events-none bg-gradient-to-r from-transparent via-white/10 to-transparent animate-cinema-sheen"
        />
        <div className="relative z-10">
        {/* Top Stage Bar */}
        <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className={`w-5 h-5 ${theme.titleColor}`} />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white tracking-tight leading-none">
                {game.title}
              </h2>
              <div className="text-[11px] text-slate-300 mt-1">
                5x3 Reels · 5 Paylines + Scatters · Max {game.maxMultiplier}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {multiplierOrb && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-mono text-xs font-black">
                <Zap className="w-3.5 h-3.5 fill-current" />
                {multiplierOrb}x ORB
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowPaytable((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/35 hover:bg-black/50 border border-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" />
              Paytable
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              className="p-2 rounded-lg bg-black/35 hover:bg-black/50 border border-white/15 text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Paytable Drawer */}
        {showPaytable && (
          <div className="mb-4 rounded-xl bg-black/55 border border-white/15 p-4 backdrop-blur-md">
            <div className="text-xs font-bold text-amber-300 mb-2">
              Symbol Multipliers (x Stake on active paylines, Wild substitutes all except Scatter)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {theme.symbols.map((sym) => (
                <div
                  key={sym.id}
                  className="rounded-lg bg-white/5 border border-white/10 p-2 text-center flex flex-col items-center"
                >
                  <SlotEmblemSvg sym={sym} sizeClass="w-7 h-7" />
                  <div className="text-[11px] font-bold text-white truncate mt-1 w-full">{sym.label}</div>
                  <div className="text-[10px] font-mono text-slate-300 mt-0.5">
                    3:{sym.payout3}x · 4:{sym.payout4}x · 5:{sym.payout5}x
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5x3 Animated 3D Casino Cabinet Reel Window */}
        <div className="relative rounded-2xl border-4 border-amber-400/35 bg-gradient-to-b from-[#1A202C] via-[#0B111E] to-[#050810] p-2 sm:p-3.5 shadow-[inset_0_0_24px_rgba(255,176,32,0.14),0_20px_44px_rgba(0,0,0,0.65)]">
          {/* Cabinet Top Chasing LED Bezel */}
          <div className="flex items-center justify-between px-3 pb-2">
            <div className="flex items-center gap-1.5">
              {Array.from({ length: 7 }, (_, b) => (
                <span
                  key={b}
                  className={`w-2 h-2 rounded-full ${
                    isSpinning
                      ? b % 2 === 0
                        ? 'bg-[#A3F500] animate-ping'
                        : 'bg-[#FFB020] animate-pulse'
                      : b % 2 === 0
                      ? 'bg-amber-400/70'
                      : 'bg-white/25'
                  }`}
                />
              ))}
            </div>
            <span className="text-[10px] font-mono font-black tracking-[0.2em] uppercase text-amber-300/90">
              {theme.supportsMultipliers ? 'MULTIPLIER CASCADE CABINET' : '5-LINE VEGAS DRUM REELS'}
            </span>
            <div className="flex items-center gap-1.5">
              {Array.from({ length: 7 }, (_, b) => (
                <span
                  key={b}
                  className={`w-2 h-2 rounded-full ${
                    isSpinning
                      ? b % 2 === 1
                        ? 'bg-[#A3F500] animate-ping'
                        : 'bg-[#FFB020] animate-pulse'
                      : b % 2 === 1
                      ? 'bg-amber-400/70'
                      : 'bg-white/25'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-stretch gap-2">
            {/* Left Payline Indicator Pips */}
            <div className="hidden sm:flex flex-col justify-around py-3 px-0.5 shrink-0">
              {PAYLINES.map((pl, idx) => (
                <span
                  key={pl.name}
                  title={pl.name}
                  style={{ borderColor: pl.color, color: pl.color }}
                  className="w-6 h-5 rounded border bg-black/75 font-mono text-[9px] font-black flex items-center justify-center shadow"
                >
                  L{idx + 1}
                </span>
              ))}
            </div>

            <div className="relative flex-1 rounded-xl bg-[#050810] border-2 border-amber-300/30 p-2 sm:p-3.5 shadow-[inset_0_18px_30px_rgba(0,0,0,0.9),inset_0_-18px_30px_rgba(0,0,0,0.9)] overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-5 z-10 bg-gradient-to-b from-black/80 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-5 z-10 bg-gradient-to-t from-black/80 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-tr from-transparent via-white/[0.04] to-white/[0.08]"
              />
              {lastWin >= stake * 4 && !isSpinning && (
                <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-20 px-4 py-1 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 font-black text-xs tracking-wider shadow-xl animate-win-pop">
                  {lastWin >= stake * 15 ? 'MEGA WIN!' : 'BIG WIN!'} · {unitLabel} {lastWin.toLocaleString()}
                </div>
              )}
              <div className="grid grid-cols-5 gap-2 sm:gap-3">
                {grid.map((column, colIdx) => {
                  const colSpinning = spinningCols[colIdx];
                  return (
                    <div
                      key={colIdx}
                      className={`flex flex-col gap-2 sm:gap-3 rounded-xl p-1 sm:p-1.5 bg-slate-950/85 border transition-colors overflow-hidden ${
                        colSpinning ? 'border-amber-400/70' : 'border-white/10'
                      }`}
                    >
                      {column.map((sym, rowIdx) => {
                        const isWin = winningCells.has(`${colIdx}-${rowIdx}`);
                        return (
                          <div
                            key={`${colIdx}-${rowIdx}-${colSpinning ? 'spin' : sym.id}`}
                            style={{
                              background: `radial-gradient(circle at 35% 25%, ${sym.bg}, #0B0F17 95%)`,
                            }}
                            className={`relative h-16 sm:h-24 rounded-lg flex flex-col items-center justify-center select-none border ${
                              colSpinning
                                ? 'animate-slot-scroll opacity-90 border-white/10'
                                : isWin
                                ? 'animate-slot-drop border-amber-400 ring-2 ring-amber-400/70 scale-[1.03] shadow-lg shadow-amber-500/30'
                                : 'animate-slot-drop border-white/10'
                            }`}
                          >
                            <SlotEmblemSvg sym={sym} sizeClass="w-8 h-8 sm:w-11 sm:h-11" />
                            <span className="hidden sm:block text-[9px] font-semibold text-white/75 mt-1 truncate max-w-[90%]">
                              {sym.label.split(' ')[0]}
                            </span>
                            {sym.isWild && (
                              <span className="absolute top-1 right-1 text-[8px] font-black bg-[#FFB020] text-[#071426] px-1 rounded">
                                WILD
                              </span>
                            )}
                            {sym.isScatter && (
                              <span className="absolute top-1 right-1 text-[8px] font-black bg-[#00B8FF] text-[#071426] px-1 rounded">
                                SCAT
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Payline Indicator Pips */}
            <div className="hidden sm:flex flex-col justify-around py-3 px-0.5 shrink-0">
              {PAYLINES.map((pl, idx) => (
                <span
                  key={pl.name}
                  title={pl.name}
                  style={{ borderColor: pl.color, color: pl.color }}
                  className="w-6 h-5 rounded border bg-black/75 font-mono text-[9px] font-black flex items-center justify-center shadow"
                >
                  L{idx + 1}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Win Line Readout */}
        <div className="mt-4 min-h-10 flex flex-wrap items-center justify-between gap-3">
          {statusMsg ? (
            <div
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex flex-wrap items-center gap-2 ${
                statusMsg.type === 'err'
                  ? 'bg-[#EF4444]/20 border border-[#EF4444]/40 text-white'
                  : statusMsg.type === 'ok'
                  ? 'bg-[#22C55E]/20 border border-[#22C55E]/45 text-white'
                  : 'bg-[#14243A]/85 border border-[#30445F] text-[#AAB6C8]'
              }`}
            >
              <span>{statusMsg.text}</span>
              {winningLineNames.length > 0 && (
                <span className="text-[11px] font-normal text-[#FFB020]">
                  · {winningLineNames.slice(0, 2).join(' + ')}
                </span>
              )}
              {statusMsg.type === 'err' && (
                <button
                  type="button"
                  onClick={onOpenWallet}
                  className="px-2.5 py-1 rounded bg-[#A3F500] hover:bg-[#B7FF2E] text-[#071426] text-[11px] font-extrabold cursor-pointer"
                >
                  {walletMode === 'demo' ? 'Refill Demo Chips' : 'Deposit M-Pesa'}
                </button>
              )}
            </div>
          ) : (
            <div className="text-xs text-[#AAB6C8]">
              Match 3+ symbols across 5 paylines or land 3+ Scatters anywhere.
            </div>
          )}

          {lastWin > 0 && (
            <div className="font-mono text-sm font-black text-[#A3F500] tabular-nums">
              LAST WIN: {unitLabel} {lastWin.toLocaleString()}
            </div>
          )}
        </div>

        {/* Control Deck */}
        <div className="mt-4 pt-4 border-t border-white/10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#AAB6C8] font-semibold mr-1">Bet ({unitLabel}):</span>
            {[20, 50, 100, 250, 500, 1000].map((v) => (
              <button
                key={v}
                type="button"
                disabled={isSpinning || autoSpinsLeft > 0}
                onClick={() => {
                  casinoAudio.chip();
                  setStake(v);
                }}
                className={`px-3 py-1.5 min-h-[44px] rounded-lg font-mono text-xs font-bold tabular-nums border cursor-pointer disabled:opacity-50 ${
                  stake === v
                    ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                    : 'bg-[#071426]/80 border-[#30445F] text-white hover:border-[#A3F500]/50'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTurbo((t) => !t)}
              className={`px-3 py-2.5 min-h-[44px] rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                turbo
                  ? 'bg-[#FFB020]/20 border-[#FFB020] text-[#FFB020]'
                  : 'bg-[#071426]/80 border-[#30445F] text-[#AAB6C8]'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              Turbo
            </button>

            {autoSpinsLeft > 0 ? (
              <button
                type="button"
                onClick={() => setAutoSpinsLeft(0)}
                className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop Auto ({autoSpinsLeft})
              </button>
            ) : (
              <button
                type="button"
                disabled={isSpinning || isPaused}
                onClick={() => {
                  setAutoSpinsLeft(9);
                  void triggerSpin();
                }}
                className="px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#14243A] hover:bg-[#172A42] border border-[#30445F] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Auto 10
              </button>
            )}

            <button
              type="button"
              disabled={isSpinning || isPaused}
              onClick={() => void triggerSpin()}
              className="flex-1 sm:flex-initial px-7 py-2.5 min-h-[44px] rounded-xl sb-btn-lime disabled:opacity-60 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSpinning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Spinning...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  SPIN · {unitLabel} {stake}
                </>
              )}
            </button>
          </div>
        </div>
        </div>
      </div>

      {recentWins.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3 flex items-center gap-3 overflow-x-auto no-scrollbar text-xs">
          <span className="text-slate-500 dark:text-[#AAB6C8] shrink-0 font-semibold">
            Recent Slot Hits:
          </span>
          {recentWins.map((item, i) => (
            <span
              key={i}
              className="font-mono font-bold text-[#22C55E] shrink-0 tabular-nums"
            >
              +{unitLabel} {item.win.toLocaleString()}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
