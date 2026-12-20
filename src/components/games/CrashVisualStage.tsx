import React from 'react';
import { ShieldCheck } from 'lucide-react';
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
  elapsedFlightSec?: number;
}

export const CrashVisualStage: React.FC<CrashVisualStageProps> = ({
  game,
  customImageUrl,
  phase,
  multiplier,
  countdown,
  waitProgress,
  elapsedFlightSec,
}) => {
  const safeMult = Math.max(1.0, multiplier);
  const progress = phase === 'waiting' ? 0 : Math.min(1, Math.log(safeMult) / Math.log(12));
  const id = game.id;
  const isAviatorSpribe = id === 'aviator';

  // Continuous smooth flight clock (drives organic Aviator climb, cruise wave, and scrolling rails)
  const flightT =
    phase === 'waiting'
      ? 0
      : Math.max(0, elapsedFlightSec ?? Math.log(safeMult) / 0.14);

  // Authentic Spribe Aviator kinematics:
  // Origin at bottom-left corner (4, 92). Sweeps smoothly across into upper-right cruise (77, 19)
  // within ~4.4s (~1.85x), then breathes organically in a smooth figure-8 cruise while the red sail flexes underneath.
  const computeAviatorKinematics = () => {
    const originX = 4;
    const originY = 92;

    if (phase === 'waiting') {
      return {
        x: 10.5,
        y: 86,
        tailX: 4,
        tailY: 92,
        pitchDeg: -5,
        originX,
        originY,
      };
    }

    if (phase === 'crashed') {
      return {
        x: 118,
        y: -18,
        tailX: 112,
        tailY: -12,
        pitchDeg: -24,
        originX,
        originY,
      };
    }

    // Smooth climb phase (0 -> 1 over first ~4.5s) using cubic ease-out so takeoff feels immediate & energetic
    const climbNorm = Math.min(1, flightT / 4.5);
    const easedClimb = 1 - Math.pow(1 - climbNorm, 2.15);

    // Smoothly blend in gentle aerodynamic cruising hover once aloft
    const cruiseBlend = Math.min(1, Math.max(0, (flightT - 2.6) / 2.2));
    const waveY = Math.sin(Math.max(0, flightT - 2.4) * 1.85) * 4.8 * cruiseBlend;
    const waveX = Math.cos(Math.max(0, flightT - 2.4) * 1.15) * 2.8 * cruiseBlend;

    // Subtle lift as multiplier climbs higher into purple/magenta stratosphere
    const highAltBoost = Math.min(4.5, Math.max(0, Math.log(safeMult) - 0.8) * 1.3);

    const x = Math.min(82, Math.max(10.5, 10.5 + easedClimb * 65.5 + waveX));
    const y = Math.max(13, Math.min(86, 86 - Math.pow(easedClimb, 0.94) * 63 - highAltBoost + waveY));

    // Anchor curve seamlessly right under the plane's tail/belly
    const tailX = Math.max(originX, x - 2.2);
    const tailY = Math.min(originY, y + 2.4);

    // Dynamic nose pitch: steeper on takeoff, settles smoothly during cruise with subtle wave tilt
    const pitchDeg =
      -14 * (1 - cruiseBlend * 0.42) +
      Math.cos(Math.max(0, flightT - 2.4) * 1.85) * 2.4 * cruiseBlend;

    return { x, y, tailX, tailY, pitchDeg, originX, originY };
  };

  // Unique flight kinematics for non-Aviator games (never duplicated curves)
  const computeOtherCoords = () => {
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
    return {
      x: 8 + progress * 76,
      y: 84 - Math.pow(progress, 0.86) * 62,
    };
  };

  const aviatorKin = isAviatorSpribe ? computeAviatorKinematics() : null;
  const otherCoords = isAviatorSpribe ? null : computeOtherCoords();
  const craftX = aviatorKin ? aviatorKin.x : otherCoords!.x;
  const craftY = aviatorKin ? aviatorKin.y : otherCoords!.y;

  // Subtle organic banking wobble for non-Aviator planes
  const bobOffsetPx = !isAviatorSpribe && phase === 'flying' ? Math.sin(safeMult * 5.2) * 3 : 0;

  // Continuous pixel-smooth scroll offsets for Aviator coordinate rails
  const yRailShiftPx = phase === 'flying' ? (flightT * 26) % 28 : 0;
  const xRailShiftPx = phase === 'flying' ? (flightT * 34) % 36 : 0;

  // Authentic Spribe center halo spotlight color by multiplier tier:
  // <2x electric sky-blue | 2x–9.99x vivid purple | 10x+ electric magenta | crashed crimson
  const aviatorCenterGlow =
    phase === 'crashed'
      ? 'radial-gradient(ellipse 48% 52% at 50% 50%, rgba(229, 9, 20, 0.34) 0%, rgba(229, 9, 20, 0.12) 42%, transparent 74%)'
      : phase === 'waiting'
      ? 'radial-gradient(ellipse 46% 48% at 50% 50%, rgba(229, 9, 20, 0.16) 0%, rgba(229, 9, 20, 0.05) 45%, transparent 72%)'
      : safeMult >= 10
      ? 'radial-gradient(ellipse 58% 64% at 50% 48%, rgba(192, 23, 180, 0.62) 0%, rgba(192, 23, 180, 0.24) 44%, transparent 74%)'
      : safeMult >= 2
      ? 'radial-gradient(ellipse 58% 64% at 50% 48%, rgba(145, 62, 248, 0.58) 0%, rgba(124, 58, 237, 0.22) 44%, transparent 74%)'
      : 'radial-gradient(ellipse 58% 64% at 50% 48%, rgba(29, 155, 240, 0.56) 0%, rgba(14, 116, 214, 0.22) 44%, transparent 74%)';

  const renderBackdrop = () => {
    if (isAviatorSpribe) {
      return (
        <>
          {/* Authentic Spribe matte jet-black stage */}
          <div className="absolute inset-0 bg-[#0A0A0D]" />

          {/* Iconic rotating dark sunburst rays anchored cleanly at bottom-left corner (0% 100%) */}
          <div
            aria-hidden="true"
            className="absolute pointer-events-none"
            style={{
              left: '-65%',
              bottom: '-65%',
              width: '230%',
              height: '230%',
              background:
                'repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.048) 0deg 8.5deg, transparent 8.5deg 18deg)',
              animation:
                phase === 'flying'
                  ? 'aviatorSunburstSpin 28s linear infinite'
                  : 'aviatorSunburstSpin 72s linear infinite',
              transformOrigin: '50% 50%',
            }}
          />

          {/* Subtle depth vignette around top & right edges */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, transparent 45%, rgba(0, 0, 0, 0.52) 100%)',
            }}
          />

          {/* Radiant Spribe center spotlight halo behind the multiplier (Sky-Blue -> Purple -> Magenta) */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none transition-[background] duration-500"
            style={{ background: aviatorCenterGlow }}
          />

          {/* Left vertical scrolling cyan dot rail */}
          <div className="absolute left-2 top-3 bottom-7 w-2.5 overflow-hidden pointer-events-none flex flex-col items-center">
            <div
              className="flex flex-col items-center gap-[22px] will-change-transform"
              style={{
                transform: `translate3d(0, ${yRailShiftPx - 28}px, 0)`,
              }}
            >
              {Array.from({ length: 18 }).map((_, i) => (
                <span
                  key={i}
                  className="w-1.5 h-1.5 rounded-full bg-[#38BDF8]/80 shrink-0 shadow-[0_0_6px_rgba(56,189,248,0.5)]"
                />
              ))}
            </div>
          </div>

          {/* Bottom horizontal scrolling white dot rail */}
          <div className="absolute left-6 right-3 bottom-2 h-2.5 overflow-hidden pointer-events-none flex items-center">
            <div
              className="flex items-center gap-[30px] will-change-transform"
              style={{
                transform: `translate3d(${-xRailShiftPx}px, 0, 0)`,
              }}
            >
              {Array.from({ length: 32 }).map((_, i) => (
                <span
                  key={i}
                  className="w-1.5 h-1.5 rounded-full bg-white/45 shrink-0"
                />
              ))}
            </div>
          </div>

          {/* Crisp Spribe L-frame coordinate axis hairlines */}
          <div className="absolute left-[4%] top-2 bottom-[8%] w-px bg-white/14 pointer-events-none" />
          <div className="absolute left-[4%] right-2 bottom-[8%] h-px bg-white/14 pointer-events-none" />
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

  const renderAviatorPlaneSvg = () => (
    <svg
      viewBox="0 0 144 74"
      className="w-28 sm:w-36 h-14 sm:h-[72px] drop-shadow-[0_0_24px_rgba(229,9,20,0.92)] overflow-visible"
    >
      <defs>
        <linearGradient id="aviatorFuselageRed" x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0%" stopColor="#B80712" />
          <stop offset="52%" stopColor="#E50914" />
          <stop offset="100%" stopColor="#FF2535" />
        </linearGradient>
        <linearGradient id="aviatorWingRed" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF2A3A" />
          <stop offset="100%" stopColor="#B91C1C" />
        </linearGradient>
        <linearGradient id="aviatorPropBlur" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.05" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.05" />
        </linearGradient>
      </defs>

      {/* Slipstream exhaust trail */}
      {phase === 'flying' && (
        <g opacity="0.72">
          <path d="M-12 43 Q4 40 20 42 Q4 45 -12 43 Z" fill="#FF3B47" opacity="0.6" />
          <path d="M0 42 Q12 40.5 23 42 Q12 43.5 0 42 Z" fill="#FFFFFF" opacity="0.55" />
        </g>
      )}

      {/* Rear stabilizer fin */}
      <path d="M16 39 L33 35 L33 43 L19 43 Z" fill="#991B1B" />

      {/* Iconic tall Spribe vertical tail fin with red rim & bold S/stripe mark */}
      <path
        d="M15 16 L34 21 L32 39 L19 39 Z"
        fill="url(#aviatorWingRed)"
        stroke="#FF9EA5"
        strokeWidth="0.9"
      />
      <path d="M22 21 L28 22.5 L26 35 L20.5 34.5 Z" fill="#FFFFFF" opacity="0.9" />
      <path d="M23.2 25 L26.4 25.8 L25.4 31.5 L22.2 31 Z" fill="#E50914" />

      {/* Main aerodynamic fuselage */}
      <path
        d="M21 38 C39 27, 74 22, 108 27 L119 33 L115 43 L92 47 L36 47 Z"
        fill="url(#aviatorFuselageRed)"
        stroke="#FF8A92"
        strokeWidth="0.9"
      />

      {/* Crisp racing livery stripe along fuselage */}
      <path d="M35 39 L94 31 L98 34 L38 43 Z" fill="#FFFFFF" opacity="0.9" />
      <path d="M40 43.5 L88 37.5 L89 39.2 L41 45 Z" fill="#FCA5A5" opacity="0.65" />

      {/* Swept upper wing & twin strut braces */}
      <path
        d="M46 18 L94 12 L101 19 L50 25 Z"
        fill="url(#aviatorWingRed)"
        stroke="#FFD1D5"
        strokeWidth="0.85"
      />
      <line x1="60" y1="22" x2="57" y2="33" stroke="#FECACA" strokeWidth="1.7" />
      <line x1="81" y1="19" x2="78" y2="29" stroke="#FECACA" strokeWidth="1.7" />

      {/* Dark glazed cockpit canopy with bright highlight */}
      <path
        d="M62 29 C65 22, 78 21, 86 27 L84 31 L62 32 Z"
        fill="#14161D"
        stroke="#E4E4E7"
        strokeWidth="1"
      />
      <path d="M67 26.5 C71 24.5, 76 24.5, 81 26.5" fill="none" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.7" />

      {/* Lower wing tip */}
      <path d="M60 44 L88 41 L82 49 L56 49 Z" fill="#991B1B" stroke="#FCA5A5" strokeWidth="0.6" />

      {/* Landing gear strut + wheel */}
      <line x1="76" y1="46" x2="82" y2="57" stroke="#991B1B" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="88" y1="45" x2="83" y2="56" stroke="#7F1D1D" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="82" cy="58" r="4.5" fill="#18181B" stroke="#E5E7EB" strokeWidth="1.4" />
      <circle cx="82" cy="58" r="1.5" fill="#EF4444" />

      {/* Nose engine cowling */}
      <path d="M108 27 L119 32 L117 43 L106 44 Z" fill="#DC2626" stroke="#FCA5A5" strokeWidth="0.7" />

      {/* High-RPM spinning propeller disc + flashing blade */}
      <ellipse cx="121" cy="37" rx="4.2" ry="22" fill="url(#aviatorPropBlur)" opacity={phase === 'waiting' ? 0.55 : 0.85} />
      <rect
        x="119.5"
        y="15"
        width="3"
        height="44"
        rx="1.5"
        fill="#FFFFFF"
        style={{
          animation: phase === 'waiting' ? 'propellerSpin 0.16s linear infinite' : 'propellerSpin 0.065s linear infinite',
          transformOrigin: '121px 37px',
        }}
      />
      <circle cx="121" cy="37" r="3.6" fill="#FFFFFF" stroke="#E50914" strokeWidth="1.2" />
    </svg>
  );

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

    // Authentic Aviator keeps the crimson plane idling at bottom-left even while waiting!
    if (isAviatorSpribe && aviatorKin) {
      return (
        <div
          style={{
            left: `${aviatorKin.x}%`,
            top: `${aviatorKin.y}%`,
            transform: `translate(-48%, -56%) rotate(${aviatorKin.pitchDeg.toFixed(1)}deg)`,
          }}
          className={`absolute z-20 pointer-events-none will-change-transform ${
            phase === 'crashed'
              ? 'transition-all duration-[460ms] ease-in opacity-0 scale-110'
              : phase === 'waiting'
              ? 'transition-all duration-300 opacity-95'
              : ''
          }`}
        >
          {renderAviatorPlaneSvg()}
        </div>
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
        {id === 'jetx' ? (
          <svg viewBox="0 0 112 52" className="w-24 sm:w-28 h-12 drop-shadow-[0_6px_22px_rgba(249,115,22,0.85)]">
            <polygon points="0,26 24,18 20,34" fill="#FDE047" className="animate-pulse" />
            <polygon points="8,26 25,21 23,31" fill="#FB923C" />
            <path d="M22 19 L74 15 L104 26 L74 37 L22 33 Z" fill="#F1F5F9" stroke="#F97316" strokeWidth="1.4" />
            <polygon points="28,19 14,5 50,17" fill="#EA580C" />
            <polygon points="28,33 14,47 50,35" fill="#EA580C" />
            <ellipse cx="70" cy="26" rx="11" ry="4.5" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.2" />
          </svg>
        ) : id === 'spaceman' ? (
          <svg viewBox="0 0 78 78" className="w-18 h-18 drop-shadow-[0_0_24px_rgba(139,92,246,0.9)]">
            <polygon points="6,45 26,48 12,68" fill="#38BDF8" opacity="0.9" className="animate-pulse" />
            <rect x="18" y="30" width="12" height="23" rx="4" fill="#475569" stroke="#A78BFA" strokeWidth="1.2" />
            <rect x="28" y="28" width="23" height="25" rx="8" fill="#F8FAFC" />
            <circle cx="39" cy="20" r="13" fill="#FFFFFF" stroke="#C4B5FD" strokeWidth="1.5" />
            <ellipse cx="42" cy="20" rx="8.5" ry="5.8" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.1" />
            <ellipse cx="44" cy="18.2" rx="3" ry="1.6" fill="#FFFFFF" opacity="0.7" />
          </svg>
        ) : id === 'avionix-1' ? (
          <svg viewBox="0 0 100 48" className="w-22 h-11 drop-shadow-[0_4px_20px_rgba(16,185,129,0.85)]">
            <polygon points="4,24 22,20 20,28" fill="#34D399" className="animate-pulse" />
            <polygon points="18,12 94,24 18,36 28,24" fill="#0F172A" stroke="#10B981" strokeWidth="1.8" />
            <polygon points="34,20 72,24 34,28" fill="#10B981" opacity="0.8" />
          </svg>
        ) : id === 'pepeta' ? (
          <svg viewBox="0 0 98 48" className="w-22 h-11 drop-shadow-[0_4px_20px_rgba(16,185,129,0.8)]">
            <polygon points="2,24 22,16 18,32" fill="#FACC15" className="animate-pulse" />
            <path d="M22 15 L68 15 C84 15, 92 24, 92 24 C92 24, 84 33, 68 33 L22 33 Z" fill="#059669" stroke="#6EE7B7" strokeWidth="1.4" />
            <circle cx="62" cy="24" r="5" fill="#0F172A" stroke="#A7F3D0" strokeWidth="1.2" />
            <polygon points="24,15 12,6 34,15" fill="#10B981" />
            <polygon points="24,33 12,42 34,33" fill="#10B981" />
          </svg>
        ) : id === 'bazooka' ? (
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

  // Format strictly to 2 decimal places with crisp multiplication sign (1.23×)
  const formattedMult = `${safeMult.toFixed(2)}×`;

  // Concave parabolic curve geometry for Spribe Aviator
  const avOriginX = aviatorKin?.originX ?? 4;
  const avOriginY = aviatorKin?.originY ?? 92;
  const avEndX = aviatorKin?.tailX ?? craftX;
  const avEndY = aviatorKin?.tailY ?? craftY;
  // Control point hugs bottom axis and lifts slightly at high altitude so the arc looks truly parabolic like Spribe
  const avCtrlX = avOriginX + (avEndX - avOriginX) * 0.56;
  const avCtrlY = avOriginY - Math.max(0, (avOriginY - avEndY) * 0.06);

  return (
    <div
      className={`relative rounded-2xl overflow-hidden flex items-center justify-center border select-none ${
        isAviatorSpribe
          ? 'h-80 sm:h-[390px] border-[#26272C] bg-[#0A0A0D] shadow-[inset_0_0_70px_rgba(0,0,0,0.72)]'
          : 'h-72 sm:h-88 border-slate-200 dark:border-slate-800 bg-[#090D14]'
      }`}
    >
      {renderBackdrop()}

      {/* Smooth Trajectory Curve & Vivid Red Sail Fill (100% locked to plane coordinates) */}
      {id !== 'balloon' && id !== 'jetx3' && (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
        >
          {phase === 'flying' && isAviatorSpribe && (
            <>
              <defs>
                <linearGradient id="aviatorSailFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF1A28" stopOpacity="0.64" />
                  <stop offset="55%" stopColor="#D80814" stopOpacity="0.42" />
                  <stop offset="100%" stopColor="#8F040C" stopOpacity="0.18" />
                </linearGradient>
                <linearGradient id="aviatorDropEdge" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF3B47" stopOpacity="0.7" />
                  <stop offset="100%" stopColor="#E50914" stopOpacity="0.14" />
                </linearGradient>
              </defs>

              {/* Glowing translucent red parabolic sail bounded by vertical edge down to baseline */}
              <path
                d={`M ${avOriginX} ${avOriginY} Q ${avCtrlX} ${avCtrlY}, ${avEndX} ${avEndY} L ${avEndX} ${avOriginY} Z`}
                fill="url(#aviatorSailFill)"
              />

              {/* Subtle vertical crimson right edge of the sail */}
              <line
                x1={avEndX}
                y1={avEndY}
                x2={avEndX}
                y2={avOriginY}
                stroke="url(#aviatorDropEdge)"
                strokeWidth="0.45"
              />

              {/* Outer soft neon red bloom along the curve */}
              <path
                d={`M ${avOriginX} ${avOriginY} Q ${avCtrlX} ${avCtrlY}, ${avEndX} ${avEndY}`}
                fill="none"
                stroke="#FF1E2D"
                strokeOpacity="0.34"
                strokeWidth="3.6"
                strokeLinecap="round"
              />

              {/* Razor-sharp Spribe crimson curve stroke */}
              <path
                d={`M ${avOriginX} ${avOriginY} Q ${avCtrlX} ${avCtrlY}, ${avEndX} ${avEndY}`}
                fill="none"
                stroke="#F0101D"
                strokeWidth="1.35"
                strokeLinecap="round"
              />
            </>
          )}

          {phase === 'flying' && !isAviatorSpribe && (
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
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d={`M 8 84 Q ${(8 + craftX) * 0.56} 83, ${craftX} ${craftY}`}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.35"
                strokeWidth="0.6"
              />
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
        {isAviatorSpribe ? (
          <span className="font-display italic font-black text-base sm:text-lg tracking-tight text-[#E50914] drop-shadow-[0_2px_10px_rgba(229,9,20,0.45)]">
            Aviator
          </span>
        ) : (
          <span className="text-[11px] font-bold text-white/90 bg-black/55 backdrop-blur-sm border border-white/10 px-2.5 py-1 rounded-md">
            {game.title} · {game.provider}
          </span>
        )}
      </div>

      {/* Center Multiplier / Authentic Spribe Waiting Overlay */}
      <div className="relative z-30 text-center px-4 pointer-events-none">
        {phase === 'waiting' ? (
          <div className="flex flex-col items-center gap-3">
            {isAviatorSpribe && (
              <div className="relative w-16 h-16 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-[#E50914]/20 blur-md" />
                <svg
                  viewBox="0 0 64 64"
                  className="relative w-14 h-14 text-[#E50914] drop-shadow-[0_0_12px_rgba(229,9,20,0.7)]"
                  style={{ animation: 'aviatorSunburstSpin 1.35s linear infinite' }}
                >
                  <circle cx="32" cy="32" r="5.5" fill="currentColor" />
                  <path
                    d="M32 5 C38 5, 40 20, 32 28 C24 20, 26 5, 32 5 Z M32 59 C38 59, 40 44, 32 36 C24 44, 26 59, 32 59 Z M5 32 C5 26, 20 24, 28 32 C20 40, 5 38, 5 32 Z M59 32 C59 26, 44 24, 36 32 C44 40, 59 38, 59 32 Z"
                    fill="currentColor"
                  />
                </svg>
              </div>
            )}

            <div className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-[0.18em] text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
              Waiting for next round
            </div>

            {/* Sleek shrinking crimson progress bar matching authentic Spribe */}
            <div className="w-52 sm:w-64 h-1.5 rounded-full bg-white/15 overflow-hidden shadow-inner">
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${Math.max(0, Math.min(100, Math.round((1 - waitProgress) * 100)))}%`,
                  backgroundColor: curveStroke,
                  boxShadow: isAviatorSpribe ? '0 0 12px rgba(229, 9, 20, 0.85)' : undefined,
                }}
              />
            </div>

            {isAviatorSpribe ? (
              <div className="mt-1 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#1C4D17]/85 border border-[#4ADE80]/35 text-[11px] font-semibold text-white shadow-[0_6px_22px_rgba(22,163,74,0.3)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
                <span>Official Game · Provably Fair</span>
              </div>
            ) : (
              <div className="font-mono text-sm font-bold text-slate-300 tabular-nums">
                Starting in {countdown}s
              </div>
            )}
          </div>
        ) : phase === 'crashed' ? (
          <div className="flex flex-col items-center gap-1.5 animate-win-pop">
            <span className="font-display text-base sm:text-xl font-extrabold text-white tracking-[0.14em] uppercase drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]">
              {crashHeadline}
            </span>
            <div
              className="font-display text-6xl sm:text-7xl lg:text-[5rem] leading-none font-black text-[#FF1724] tabular-nums tracking-tight"
              style={{
                textShadow:
                  '0 0 32px rgba(229, 9, 20, 0.65), 0 4px 18px rgba(0, 0, 0, 0.9)',
              }}
            >
              {formattedMult}
            </div>
          </div>
        ) : (
          <div
            className="font-display text-6xl sm:text-7xl lg:text-[5.25rem] leading-none font-black text-white tabular-nums tracking-tight"
            style={{
              textShadow: isAviatorSpribe
                ? '0 4px 28px rgba(0, 0, 0, 0.72), 0 0 18px rgba(255, 255, 255, 0.24)'
                : '0 6px 26px rgba(0, 0, 0, 0.92)',
            }}
          >
            {formattedMult}
          </div>
        )}
      </div>

      {/* Bottom-right subtle RTP mark */}
      <div className="absolute bottom-2.5 right-3.5 z-20 text-[10px] font-mono text-white/45 pointer-events-none">
        RTP {game.rtp}
      </div>
    </div>
  );
};
