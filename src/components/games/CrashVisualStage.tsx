import React from 'react';
import { ASSETS } from '../../data/sportsbookData';
import { CasinoGame } from '../../types/sportsbook';
import { CrashRoundPhase } from '../../utils/crashScheduleEngine';

interface CrashVisualStageProps {
  game: CasinoGame;
  customImageUrl?: string;
  phase: CrashRoundPhase;
  multiplier: number;
  countdown: number;
  waitProgress: number;
}

export const CrashVisualStage: React.FC<CrashVisualStageProps> = ({
  game,
  customImageUrl,
  phase,
  multiplier,
  countdown,
  waitProgress,
}) => {
  const safeMult = Math.max(1.0, multiplier);
  const progress = phase === 'waiting' ? 0 : Math.min(1, Math.log(safeMult) / Math.log(12));
  const id = game.id;
  const isAviatorSpribe = id === 'aviator';

  // Unique flight kinematics per game (never duplicated curves)
  const computeCoords = () => {
    if (phase === 'crashed') {
      if (id === 'balloon' || id === 'footballx' || id === 'cricketx') {
        return { x: 46 + progress * 36, y: 78 - Math.pow(progress, 0.85) * 52 };
      }
      if (id === 'spaceman') return { x: 48 + progress * 34, y: 12 };
      if (id === 'bazooka') return { x: 54 + progress * 34, y: 18 };
      return { x: 114, y: -18 };
    }
    if (id === 'jetx') {
      return {
        x: 9 + progress * 76,
        y: 86 - Math.pow(progress, 1.18) * 68,
      };
    }
    if (id === 'bazooka') {
      return {
        x: 11 + progress * 74,
        y: 82 - Math.pow(progress, 1.35) * 64,
      };
    }
    if (id === 'footballx') {
      const bounce = Math.abs(Math.sin(progress * Math.PI * 5.2)) * 11;
      return {
        x: 10 + progress * 78,
        y: Math.max(16, 78 - progress * 44 - bounce),
      };
    }
    if (id === 'cricketx') {
      const arc = Math.sin(progress * Math.PI) * 28;
      return {
        x: 9 + progress * 80,
        y: Math.max(13, 80 - progress * 36 - arc),
      };
    }
    if (id === 'helicopterx') {
      const hover = Math.sin(progress * Math.PI * 4) * 2.5;
      return {
        x: 14 + progress * 68,
        y: Math.max(14, 80 - Math.pow(progress, 0.72) * 56 + hover),
      };
    }
    if (id === 'spaceman') {
      const drift = Math.sin(progress * Math.PI * 2.5) * 4;
      return {
        x: 12 + progress * 72,
        y: Math.max(14, 82 - Math.pow(progress, 0.88) * 62 + drift),
      };
    }
    if (id === 'aviarush') {
      return {
        x: 8 + progress * 80,
        y: 82 - Math.pow(progress, 0.95) * 60,
      };
    }
    if (id === 'avionix-1') {
      return {
        x: 10 + progress * 76,
        y: 84 - Math.pow(progress, 0.78) * 62,
      };
    }
    if (id === 'aviatrix') {
      return {
        x: 9 + progress * 77,
        y: 83 - Math.pow(progress, 0.9) * 63,
      };
    }
    if (id === 'pepeta') {
      return {
        x: 10 + progress * 74,
        y: 86 - Math.pow(progress, 1.08) * 66,
      };
    }
    if (id === 'aero') {
      return {
        x: 10 + progress * 75,
        y: 82 - Math.pow(progress, 0.82) * 58,
      };
    }
    // Authentic Spribe Aviator curve (gentle takeoff lifting into steep climb)
    return {
      x: 8 + progress * 76,
      y: 84 - Math.pow(progress, 0.86) * 62,
    };
  };

  const { x: craftX, y: craftY } = computeCoords();

  // Subtle organic banking wobble when flying so planes feel genuinely alive
  const bobOffsetPx = phase === 'flying' ? Math.sin(safeMult * 5.2) * 3 : 0;

  const renderBackdrop = () => {
    if (isAviatorSpribe) {
      return (
        <>
          {/* Authentic Spribe matte obsidian canvas */}
          <div className="absolute inset-0 bg-[#0D0D0F]" />
          {/* Spribe iconic slowly rotating crimson sunburst rays from bottom-left */}
          <div
            aria-hidden="true"
            className="absolute -inset-[45%] pointer-events-none opacity-80"
            style={{
              background:
                'repeating-conic-gradient(from 0deg at 20% 82%, rgba(255,255,255,0.035) 0deg 8deg, transparent 8deg 16deg)',
              animation: phase === 'flying' ? 'aviatorSunburstSpin 32s linear infinite' : 'none',
            }}
          />
          <div
            aria-hidden="true"
            className="absolute -inset-[35%] pointer-events-none opacity-65"
            style={{
              background:
                'repeating-conic-gradient(from 6deg at 16% 86%, rgba(229,9,20,0.085) 0deg 9deg, transparent 9deg 18deg)',
              animation: phase === 'flying' ? 'aviatorSunburstSpin 46s linear infinite reverse' : 'none',
            }}
          />
          {/* Deep bottom-left crimson ambient glow */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                safeMult >= 10
                  ? 'radial-gradient(circle at 22% 85%, rgba(192,23,180,0.32), rgba(13,13,15,0.92) 64%)'
                  : safeMult >= 2
                  ? 'radial-gradient(circle at 22% 85%, rgba(145,62,248,0.28), rgba(13,13,15,0.92) 64%)'
                  : 'radial-gradient(circle at 18% 88%, rgba(229,9,20,0.24), rgba(13,13,15,0.92) 62%)',
            }}
          />
          {/* Spribe dotted coordinate axis rail (left vertical + bottom horizontal) */}
          <div className="absolute left-3 top-4 bottom-7 w-2 flex flex-col justify-between items-center pointer-events-none">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <span
                key={i}
                className="w-1.5 h-1.5 rounded-full bg-[#2EA7E0]/75 transition-transform duration-150"
                style={{
                  transform: phase === 'flying' ? `translateY(${((safeMult * 14 + i * 2) % 8) - 4}px)` : 'none',
                }}
              />
            ))}
          </div>
          <div className="absolute left-7 right-5 bottom-2.5 h-2 flex items-center justify-between pointer-events-none">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
              <span
                key={i}
                className="w-1.5 h-1.5 rounded-full bg-white/40 transition-transform duration-150"
                style={{
                  transform: phase === 'flying' ? `translateX(${-(((safeMult * 16 + i) % 10) - 5)}px)` : 'none',
                }}
              />
            ))}
          </div>
          {/* Thin crisp Spribe L-frame axis hairlines */}
          <div className="absolute left-6 top-3 bottom-6 w-px bg-white/15 pointer-events-none" />
          <div className="absolute left-6 right-4 bottom-6 h-px bg-white/15 pointer-events-none" />
        </>
      );
    }

    const bgImage = (customImageUrl || '').trim() || game.imageUrl || ASSETS.coverAviator;

    return (
      <>
        <img
          src={bgImage}
          alt={game.title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-78 transition-transform duration-700"
          style={{
            transform: phase === 'flying' ? `scale(${1.02 + progress * 0.08})` : 'scale(1.0)',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#070B12]/90 via-[#070B12]/38 to-[#070B12]/62"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at 20% 85%, ${game.accentColor}38, transparent 60%)`,
          }}
        />
        {/* Distinct subtle HUD grid overlays for radar/space/sports crash themes */}
        {id === 'avionix-1' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(16,185,129,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,185,129,0.5) 1px, transparent 1px)',
              backgroundSize: '42px 42px',
            }}
          />
        )}
        {id === 'bazooka' && phase === 'flying' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-25"
          >
            <div className="w-56 h-56 rounded-full border border-rose-500/80" />
            <div className="absolute w-36 h-36 rounded-full border border-dashed border-amber-400/70" />
          </div>
        )}
        {id === 'footballx' && (
          <div
            aria-hidden="true"
            className="absolute bottom-0 inset-x-0 h-16 bg-gradient-to-t from-emerald-900/75 to-transparent border-t border-emerald-400/20 pointer-events-none"
          />
        )}
        {id === 'spaceman' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage:
                'radial-gradient(1.5px 1.5px at 20% 30%, #fff, transparent), radial-gradient(1.2px 1.2px at 65% 20%, #7dd3fc, transparent), radial-gradient(1.8px 1.8px at 80% 60%, #fde68a, transparent), radial-gradient(1.2px 1.2px at 35% 75%, #c4b5fd, transparent)',
              opacity: phase === 'flying' ? 0.85 : 0.45,
            }}
          />
        )}
        {id === 'aero' && (
          <div className="absolute left-3 top-4 bottom-6 flex flex-col justify-between text-[9px] font-mono text-indigo-200/70 pointer-events-none">
            <span>10k</span>
            <span>5k</span>
            <span>2k</span>
            <span>1k</span>
          </div>
        )}
      </>
    );
  };

  const renderCraft = () => {
    if (id === 'balloon') {
      const swell = phase === 'waiting' ? 0.88 : Math.min(2.15, 0.92 + progress * 1.15);
      if (phase === 'crashed') {
        return (
          <div className="relative flex items-center justify-center pointer-events-none">
            <div className="w-28 h-28 rounded-full border-4 border-amber-400/90 animate-ping opacity-80" />
            <div className="absolute w-14 h-14 rounded-full bg-amber-300/60 blur-md animate-pulse" />
          </div>
        );
      }
      return (
        <div
          style={{ transform: `scale(${swell})` }}
          className="relative flex flex-col items-center transition-transform duration-100 pointer-events-none"
        >
          <svg viewBox="0 0 80 104" className="w-20 h-24 drop-shadow-[0_12px_30px_rgba(245,158,11,0.65)]">
            <defs>
              <radialGradient id="realisticBalloonV2" cx="32%" cy="28%" r="68%">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="48%" stopColor="#F97316" />
                <stop offset="100%" stopColor="#991B1B" />
              </radialGradient>
            </defs>
            <ellipse cx="40" cy="38" rx="28" ry="34" fill="url(#realisticBalloonV2)" />
            <ellipse cx="30" cy="24" rx="6" ry="11" fill="#FFFFFF" opacity="0.28" transform="rotate(-18 30 24)" />
            <path d="M40 4 C25 18, 25 56, 40 72" fill="none" stroke="#FDE68A" strokeWidth="1.1" opacity="0.5" />
            <path d="M40 4 C55 18, 55 56, 40 72" fill="none" stroke="#7C2D12" strokeWidth="1.1" opacity="0.4" />
            <polygon points="36,71 44,71 40,78" fill="#EA580C" />
            <rect x="33" y="86" width="14" height="10" rx="2" fill="#451A03" stroke="#F59E0B" strokeWidth="1.1" />
            <line x1="36" y1="77" x2="35" y2="86" stroke="#E5E7EB" strokeWidth="0.9" />
            <line x1="44" y1="77" x2="45" y2="86" stroke="#E5E7EB" strokeWidth="0.9" />
          </svg>
        </div>
      );
    }

    if (id === 'jetx3') {
      const lanes = [
        { left: '18%', color: '#22D3EE', delay: 0, label: 'J1' },
        { left: '50%', color: '#F97316', delay: 5, label: 'J2' },
        { left: '82%', color: '#EC4899', delay: 2.5, label: 'J3' },
      ];
      const laneTop = phase === 'crashed' ? -15 : 80 - progress * 64;
      return (
        <>
          {lanes.map((lane) => (
            <div
              key={lane.label}
              style={{
                left: lane.left,
                top: `${Math.max(11, laneTop - lane.delay)}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute z-10 pointer-events-none flex flex-col items-center ${
                phase === 'crashed' ? 'transition-all duration-700 opacity-0 scale-125' : ''
              }`}
            >
              <svg viewBox="0 0 38 66" className="w-9 h-14 drop-shadow-[0_0_16px_rgba(249,115,22,0.85)]">
                <polygon points="19,3 29,28 24,45 14,45 9,28" fill="#F1F5F9" stroke={lane.color} strokeWidth="1.5" />
                <polygon points="19,3 24,28 19,45 14,28" fill={lane.color} opacity="0.9" />
                <polygon points="4,37 12,30 13,43" fill={lane.color} />
                <polygon points="34,37 26,30 25,43" fill={lane.color} />
                <polygon points="15,45 23,45 19,64" fill="#FDE047" className="animate-pulse" />
              </svg>
            </div>
          ))}
        </>
      );
    }

    if (phase === 'waiting') return null;

    return (
      <div
        style={{
          left: `${craftX}%`,
          top: `${craftY}%`,
          transform:
            id === 'footballx'
              ? `translate(-50%, -50%) rotate(${Math.round(progress * 960)}deg)`
              : id === 'cricketx'
              ? `translate(-50%, -50%) rotate(${Math.round(progress * 1140)}deg)`
              : id === 'spaceman'
              ? `translate(-50%, calc(-50% + ${bobOffsetPx}px)) rotate(-10deg)`
              : id === 'helicopterx'
              ? `translate(-50%, calc(-50% + ${bobOffsetPx}px)) rotate(-5deg)`
              : id === 'bazooka'
              ? `translate(-50%, -50%) rotate(-32deg)`
              : `translate(-50%, calc(-50% + ${bobOffsetPx}px)) rotate(-11deg)`,
        }}
        className={`absolute z-10 pointer-events-none ${
          phase === 'crashed'
            ? 'transition-all duration-500 ease-in opacity-0 scale-115'
            : 'transition-transform duration-75'
        }`}
      >
        {isAviatorSpribe ? (
          /* Authentic Spribe Aviator Crimson Propeller Monoplane */
          <svg
            viewBox="0 0 128 64"
            className="w-28 sm:w-32 h-14 sm:h-16 drop-shadow-[0_6px_26px_rgba(229,9,20,0.82)]"
          >
            {/* Exhaust slipstream glow */}
            <path d="M2 35 Q16 33 28 35 Q16 38 2 35 Z" fill="#FFFFFF" opacity="0.55" />
            {/* Rear horizontal tailplane */}
            <path d="M16 32 L30 29 L30 35 Z" fill="#B91C1C" />
            {/* Vertical tail fin with crisp white accent stripe */}
            <path d="M14 14 L29 18 L28 32 L17 32 Z" fill="#E50914" stroke="#FFFFFF" strokeWidth="1" />
            <line x1="21" y1="16" x2="21" y2="31" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.7" />
            {/* Fuselage */}
            <path
              d="M20 31 C36 22, 68 18, 96 24 L104 28 L100 35 L32 39 Z"
              fill="#E50914"
              stroke="#FCA5A5"
              strokeWidth="0.9"
            />
            {/* Bold fuselage white chevron */}
            <path d="M40 31 L56 26 L60 28 L44 34 Z" fill="#FFFFFF" opacity="0.88" />
            {/* Upper swept biplane wing + struts */}
            <path d="M46 15 L84 11 L89 17 L48 21 Z" fill="#DC2626" stroke="#FFFFFF" strokeWidth="0.9" />
            <line x1="56" y1="19" x2="54" y2="27" stroke="#FCA5A5" strokeWidth="1.6" />
            <line x1="74" y1="17" x2="72" y2="24" stroke="#FCA5A5" strokeWidth="1.6" />
            {/* Cockpit canopy */}
            <ellipse cx="64" cy="23" rx="9" ry="4.4" fill="#18181B" stroke="#E4E4E7" strokeWidth="1" />
            {/* Landing gear strut + wheel */}
            <line x1="68" y1="36" x2="72" y2="45" stroke="#991B1B" strokeWidth="2.2" />
            <circle cx="72" cy="46" r="3.8" fill="#18181B" stroke="#E5E7EB" strokeWidth="1.2" />
            {/* High-RPM spinning propeller disc */}
            <ellipse cx="105" cy="31" rx="3.8" ry="18" fill="#FFFFFF" opacity="0.32" />
            <rect
              x="103.5"
              y="13"
              width="3"
              height="36"
              rx="1.5"
              fill="#FFFFFF"
              style={{ animation: 'propellerSpin 0.08s linear infinite', transformOrigin: '105px 31px' }}
            />
            <circle cx="105" cy="31" r="3.4" fill="#FFFFFF" />
          </svg>
        ) : id === 'jetx' ? (
          /* Supersonic Silver & Orange Afterburner SpaceJet */
          <svg viewBox="0 0 112 52" className="w-24 sm:w-28 h-12 drop-shadow-[0_6px_22px_rgba(249,115,22,0.85)]">
            <polygon points="0,26 24,18 20,34" fill="#FDE047" className="animate-pulse" />
            <polygon points="8,26 25,21 23,31" fill="#FB923C" />
            <path d="M22 19 L74 15 L104 26 L74 37 L22 33 Z" fill="#F1F5F9" stroke="#F97316" strokeWidth="1.4" />
            <polygon points="28,19 14,5 50,17" fill="#EA580C" />
            <polygon points="28,33 14,47 50,35" fill="#EA580C" />
            <ellipse cx="70" cy="26" rx="11" ry="4.5" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.2" />
          </svg>
        ) : id === 'spaceman' ? (
          /* Glowing Gold-Visor Orbital Astronaut */
          <svg viewBox="0 0 78 78" className="w-18 h-18 drop-shadow-[0_0_24px_rgba(139,92,246,0.9)]">
            <polygon points="6,45 26,48 12,68" fill="#38BDF8" opacity="0.9" className="animate-pulse" />
            <rect x="18" y="30" width="12" height="23" rx="4" fill="#475569" stroke="#A78BFA" strokeWidth="1.2" />
            <rect x="28" y="28" width="23" height="25" rx="8" fill="#F8FAFC" />
            <circle cx="39" cy="20" r="13" fill="#FFFFFF" stroke="#C4B5FD" strokeWidth="1.5" />
            <ellipse cx="42" cy="20" rx="8.5" ry="5.8" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.1" />
            <ellipse cx="44" cy="18.2" rx="3" ry="1.6" fill="#FFFFFF" opacity="0.7" />
          </svg>
        ) : id === 'avionix-1' ? (
          /* Emerald Stealth Delta Wing */
          <svg viewBox="0 0 100 48" className="w-22 h-11 drop-shadow-[0_4px_20px_rgba(16,185,129,0.85)]">
            <polygon points="4,24 22,20 20,28" fill="#34D399" className="animate-pulse" />
            <polygon points="18,12 94,24 18,36 28,24" fill="#0F172A" stroke="#10B981" strokeWidth="1.8" />
            <polygon points="34,20 72,24 34,28" fill="#10B981" opacity="0.8" />
          </svg>
        ) : id === 'pepeta' ? (
          /* Emerald Turbo Rocket */
          <svg viewBox="0 0 98 48" className="w-22 h-11 drop-shadow-[0_4px_20px_rgba(16,185,129,0.8)]">
            <polygon points="2,24 22,16 18,32" fill="#FACC15" className="animate-pulse" />
            <path d="M22 15 L68 15 C84 15, 92 24, 92 24 C92 24, 84 33, 68 33 L22 33 Z" fill="#059669" stroke="#6EE7B7" strokeWidth="1.4" />
            <circle cx="62" cy="24" r="5" fill="#0F172A" stroke="#A7F3D0" strokeWidth="1.2" />
            <polygon points="24,15 12,6 34,15" fill="#10B981" />
            <polygon points="24,33 12,42 34,33" fill="#10B981" />
          </svg>
        ) : id === 'bazooka' ? (
          /* Crimson Ballistic Missile */
          <svg viewBox="0 0 96 44" className="w-20 h-10 drop-shadow-[0_4px_18px_rgba(239,68,68,0.85)]">
            <polygon points="0,22 22,14 18,30" fill="#FB923C" className="animate-pulse" />
            <rect x="20" y="14" width="52" height="16" rx="4" fill="#DC2626" stroke="#FCA5A5" strokeWidth="1.2" />
            <polygon points="72,14 94,22 72,30" fill="#F8FAFC" />
            <polygon points="22,14 12,5 32,14" fill="#7F1D1D" />
            <polygon points="22,30 12,39 32,30" fill="#7F1D1D" />
          </svg>
        ) : id === 'footballx' ? (
          <svg viewBox="0 0 56 56" className="w-12 h-12 drop-shadow-[0_4px_18px_rgba(34,197,94,0.8)]">
            <circle cx="28" cy="28" r="24" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.4" />
            <polygon points="28,15 38,22 34,34 22,34 18,22" fill="#0F172A" />
            <polygon points="28,4 34,10 22,10" fill="#0F172A" />
            <polygon points="8,24 14,20 14,32" fill="#0F172A" />
            <polygon points="48,24 42,20 42,32" fill="#0F172A" />
          </svg>
        ) : id === 'cricketx' ? (
          <svg viewBox="0 0 52 52" className="w-11 h-11 drop-shadow-[0_4px_18px_rgba(220,38,38,0.85)]">
            <circle cx="26" cy="26" r="20" fill="#B91C1C" stroke="#FECACA" strokeWidth="1.6" />
            <path d="M13 13 Q26 26 13 39" fill="none" stroke="#FEF08A" strokeWidth="1.9" strokeDasharray="3 2" />
            <path d="M39 13 Q26 26 39 39" fill="none" stroke="#FEF08A" strokeWidth="1.9" strokeDasharray="3 2" />
          </svg>
        ) : id === 'helicopterx' ? (
          <svg viewBox="0 0 98 64" className="w-22 h-14 drop-shadow-[0_6px_18px_rgba(20,184,166,0.85)]">
            <rect x="10" y="8" width="76" height="3.2" rx="1.6" fill="#E2E8F0" className="animate-pulse" />
            <rect x="46" y="11" width="4" height="8" fill="#94A3B8" />
            <ellipse cx="48" cy="27" rx="24" ry="12" fill="#0F766E" stroke="#5EEAD4" strokeWidth="1.3" />
            <ellipse cx="56" cy="25" rx="10" ry="6" fill="#090D16" stroke="#99F6E4" strokeWidth="1" />
            <rect x="10" y="24" width="19" height="4" rx="2" fill="#115E59" />
            <circle cx="10" cy="26" r="5" fill="none" stroke="#5EEAD4" strokeWidth="1.4" />
            <line x1="35" y1="41" x2="62" y2="41" stroke="#CBD5E1" strokeWidth="2.2" />
          </svg>
        ) : (
          /* Distinct accent-themed aviation craft for AviaRush / Aviatrix / Aero */
          <svg viewBox="0 0 98 48" className="w-22 h-11 drop-shadow-[0_4px_18px_rgba(56,189,248,0.75)]">
            <polygon points="0,24 22,18 20,30" fill={game.accentColor} opacity="0.7" className="animate-pulse" />
            <path
              d="M18 19 L70 14 L92 24 L70 34 L18 29 Z"
              fill="#E2E8F0"
              stroke={game.accentColor}
              strokeWidth="1.5"
            />
            <polygon points="24,19 14,6 42,17" fill={game.accentColor} />
            <polygon points="24,29 14,42 42,31" fill={game.accentColor} />
            <ellipse cx="64" cy="24" rx="9" ry="4" fill="#090D16" stroke="#FFFFFF" strokeWidth="0.9" />
          </svg>
        )}
      </div>
    );
  };

  const crashHeadline =
    id === 'balloon'
      ? 'POPPED!'
      : id === 'footballx'
      ? 'WHISTLE BLOWN!'
      : id === 'cricketx'
      ? 'BOWLED OUT!'
      : id === 'spaceman'
      ? 'WARPED AWAY!'
      : id === 'jetx' || id === 'jetx3' || id === 'bazooka'
      ? 'EXPLODED!'
      : 'FLEW AWAY!';

  const curveStroke = isAviatorSpribe ? '#E50914' : game.accentColor;
  const curveFill = isAviatorSpribe ? 'rgba(229, 9, 20, 0.28)' : `${game.accentColor}36`;

  const multiplierColorClass =
    phase === 'crashed'
      ? 'text-[#E50914]'
      : isAviatorSpribe
      ? safeMult >= 10
        ? 'text-[#F472B6]'
        : safeMult >= 2
        ? 'text-white'
        : 'text-white'
      : 'text-white';

  return (
    <div
      className={`relative h-72 sm:h-88 rounded-2xl overflow-hidden flex items-center justify-center border ${
        isAviatorSpribe
          ? 'border-[#2A2B2F] bg-[#0D0D0F] shadow-[inset_0_0_60px_rgba(0,0,0,0.65)]'
          : 'border-slate-200 dark:border-slate-800 bg-[#090D14]'
      }`}
    >
      {renderBackdrop()}

      {/* Smooth Trajectory Curve (strictly synced with craftX, craftY) */}
      {id !== 'balloon' && id !== 'jetx3' && (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {phase === 'flying' && (
            <>
              <defs>
                <linearGradient id={`curveGrad-${id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={curveStroke} stopOpacity="0.48" />
                  <stop offset="100%" stopColor={curveStroke} stopOpacity="0.06" />
                </linearGradient>
              </defs>
              <path
                d={`M 8 84 Q ${(8 + craftX) * 0.56} 83, ${craftX} ${craftY} L ${craftX} 84 Z`}
                fill={`url(#curveGrad-${id})`}
              />
              <path
                d={`M 8 84 Q ${(8 + craftX) * 0.56} 83, ${craftX} ${craftY}`}
                fill="none"
                stroke={curveStroke}
                strokeWidth={isAviatorSpribe ? '1.8' : '1.5'}
                strokeLinecap="round"
              />
              {!isAviatorSpribe && (
                <path
                  d={`M 8 84 Q ${(8 + craftX) * 0.56} 83, ${craftX} ${craftY}`}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeOpacity="0.35"
                  strokeWidth="0.6"
                />
              )}
            </>
          )}
        </svg>
      )}

      {id === 'balloon' ? (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 opacity-95">
          {renderCraft()}
        </div>
      ) : (
        renderCraft()
      )}

      {/* Subtle Top-Left Game Identity */}
      <div className="absolute top-3 left-3.5 z-20 flex items-center gap-2 pointer-events-none">
        <span className="text-[11px] font-bold text-white/90 bg-black/55 backdrop-blur-sm border border-white/10 px-2.5 py-1 rounded-md">
          {game.title} · {game.provider}
        </span>
      </div>

      {/* Center Multiplier / Spribe Waiting Screen */}
      <div className="relative z-10 text-center px-4">
        {phase === 'waiting' ? (
          <div className="flex flex-col items-center gap-3">
            {isAviatorSpribe && (
              <div className="w-14 h-14 flex items-center justify-center">
                <svg
                  viewBox="0 0 64 64"
                  className="w-14 h-14 text-[#E50914]"
                  style={{ animation: 'aviatorSunburstSpin 1.4s linear infinite' }}
                >
                  <circle cx="32" cy="32" r="5" fill="currentColor" />
                  <path
                    d="M32 6 C38 6, 40 20, 32 28 C24 20, 26 6, 32 6 Z M32 58 C38 58, 40 44, 32 36 C24 44, 26 58, 32 58 Z M6 32 C6 26, 20 24, 28 32 C20 40, 6 38, 6 32 Z M58 32 C58 26, 44 24, 36 32 C44 40, 58 38, 58 32 Z"
                    fill="currentColor"
                  />
                </svg>
              </div>
            )}
            <div className="text-xs sm:text-sm font-extrabold uppercase tracking-[0.16em] text-white drop-shadow">
              Waiting for next round
            </div>
            <div className="w-48 sm:w-56 h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${Math.round((1 - waitProgress) * 100)}%`,
                  backgroundColor: curveStroke,
                }}
              />
            </div>
            <div className="font-mono text-sm font-bold text-slate-300 tabular-nums">
              Starting in {countdown}s
            </div>
          </div>
        ) : phase === 'crashed' ? (
          <div className="flex flex-col items-center gap-1 animate-win-pop">
            <span className="text-sm sm:text-base font-black text-white tracking-[0.12em] uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              {crashHeadline}
            </span>
            <div
              className="font-mono text-5xl sm:text-7xl font-black text-[#E50914] tabular-nums drop-shadow-[0_4px_26px_rgba(229,9,20,0.55)]"
            >
              {safeMult.toFixed(2)}x
            </div>
          </div>
        ) : (
          <div
            className={`font-mono text-5xl sm:text-7xl font-black tabular-nums drop-shadow-[0_6px_26px_rgba(0,0,0,0.92)] ${multiplierColorClass}`}
          >
            {safeMult.toFixed(2)}x
          </div>
        )}
      </div>

      {/* Bottom-left subtle fair badge */}
      <div className="absolute bottom-2 right-3 z-20 text-[10px] font-mono text-white/55 pointer-events-none">
        RTP {game.rtp}
      </div>
    </div>
  );
};
