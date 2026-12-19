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
  const progress = phase === 'waiting' ? 0 : Math.min(1, Math.log(multiplier) / Math.log(12));
  const id = game.id;
  const isAviatorSpribe = id === 'aviator';

  // Game-specific flight path kinematics
  const computeCoords = () => {
    if (phase === 'crashed') {
      if (id === 'balloon' || id === 'footballx' || id === 'cricketx') {
        return { x: 50 + progress * 34, y: 80 - Math.pow(progress, 0.85) * 56 };
      }
      if (id === 'spaceman') return { x: 48 + progress * 36, y: 12 };
      return { x: 112, y: -16 };
    }
    if (id === 'jetx' || id === 'bazooka') {
      return {
        x: 10 + progress * 72,
        y: 86 - Math.pow(progress, 1.15) * 68,
      };
    }
    if (id === 'footballx') {
      const bounce = Math.abs(Math.sin(progress * Math.PI * 5)) * 11;
      return {
        x: 12 + progress * 74,
        y: Math.max(18, 76 - progress * 44 - bounce),
      };
    }
    if (id === 'cricketx') {
      const arc = Math.sin(progress * Math.PI) * 26;
      return {
        x: 10 + progress * 78,
        y: Math.max(14, 78 - progress * 34 - arc),
      };
    }
    if (id === 'helicopterx') {
      return {
        x: 16 + progress * 64,
        y: 80 - Math.pow(progress, 0.72) * 58,
      };
    }
    return {
      x: 9 + progress * 76,
      y: 84 - Math.pow(progress, 0.85) * 64,
    };
  };

  const { x: craftX, y: craftY } = computeCoords();

  // Realistic photorealistic backdrop or authentic Spribe dark stage per game
  const renderBackdrop = () => {
    if (isAviatorSpribe) {
      return (
        <>
          <div className="absolute inset-0 bg-[#0E0E10]" />
          {/* Spribe crimson sunburst beams anchored at bottom-left */}
          <div
            aria-hidden="true"
            className="absolute -inset-28 animate-sunburst pointer-events-none opacity-65"
            style={{
              background:
                'repeating-conic-gradient(from 0deg at 18% 88%, rgba(229,9,20,0.09) 0deg 10deg, transparent 10deg 20deg)',
            }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 12% 92%, rgba(229,9,20,0.22), rgba(14,14,16,0.92) 58%)',
            }}
          />
          {/* Authentic Spribe dotted coordinate axis ticks */}
          <div className="absolute left-2.5 top-5 bottom-6 flex flex-col justify-between pointer-events-none">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="w-1.5 h-1.5 rounded-full bg-cyan-400/55" />
            ))}
          </div>
          <div className="absolute left-6 right-5 bottom-2.5 flex items-center justify-between pointer-events-none">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <span key={i} className="w-1.5 h-1.5 rounded-full bg-white/35" />
            ))}
          </div>
        </>
      );
    }

    const bgImage = (customImageUrl || '').trim() || game.imageUrl || ASSETS.coverAviator;

    return (
      <>
        <img
          src={bgImage}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-70"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#090D14] via-[#090D14]/45 to-[#090D14]/65"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at 22% 84%, ${game.accentColor}2A, transparent 62%)`,
          }}
        />
      </>
    );
  };

  // High-precision non-cartoon craft / projectile visuals
  const renderCraft = () => {
    if (id === 'balloon') {
      const swell = phase === 'waiting' ? 0.9 : Math.min(2.05, 0.95 + progress * 1.08);
      if (phase === 'crashed') {
        return (
          <div className="relative flex items-center justify-center pointer-events-none">
            <div className="w-24 h-24 rounded-full border-4 border-amber-400/80 animate-ping opacity-75" />
          </div>
        );
      }
      return (
        <div
          style={{ transform: `scale(${swell})` }}
          className="relative flex flex-col items-center transition-transform duration-100 pointer-events-none"
        >
          <svg viewBox="0 0 80 100" className="w-16 h-20 drop-shadow-[0_10px_28px_rgba(245,158,11,0.55)]">
            <defs>
              <radialGradient id="realisticBalloon" cx="34%" cy="28%" r="68%">
                <stop offset="0%" stopColor="#FCD34D" />
                <stop offset="52%" stopColor="#EA580C" />
                <stop offset="100%" stopColor="#991B1B" />
              </radialGradient>
            </defs>
            <ellipse cx="40" cy="37" rx="27" ry="33" fill="url(#realisticBalloon)" />
            <path d="M40 4 C27 16, 27 56, 40 70" fill="none" stroke="#FDE68A" strokeWidth="0.9" opacity="0.45" />
            <path d="M40 4 C53 16, 53 56, 40 70" fill="none" stroke="#7C2D12" strokeWidth="0.9" opacity="0.4" />
            <polygon points="36,70 44,70 40,76" fill="#F97316" />
            <rect x="34" y="83" width="12" height="9" rx="1.5" fill="#451A03" stroke="#D97706" strokeWidth="1" />
            <line x1="36" y1="75" x2="35" y2="83" stroke="#E5E7EB" strokeWidth="0.9" />
            <line x1="44" y1="75" x2="45" y2="83" stroke="#E5E7EB" strokeWidth="0.9" />
          </svg>
        </div>
      );
    }

    if (id === 'jetx3') {
      const lanes = [
        { left: '16%', color: '#22D3EE', delay: 0 },
        { left: '50%', color: '#F97316', delay: 4 },
        { left: '84%', color: '#EC4899', delay: 2 },
      ];
      const laneTop = phase === 'crashed' ? -15 : 80 - progress * 64;
      return (
        <>
          {lanes.map((lane, i) => (
            <div
              key={i}
              style={{
                left: lane.left,
                top: `${Math.max(10, laneTop - lane.delay)}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute z-10 pointer-events-none ${
                phase === 'crashed' ? 'transition-all duration-700 opacity-0 scale-125' : ''
              }`}
            >
              <svg viewBox="0 0 36 62" className="w-8 h-12 drop-shadow-[0_0_14px_rgba(249,115,22,0.75)]">
                <polygon points="18,4 27,28 23,44 13,44 9,28" fill="#E2E8F0" stroke={lane.color} strokeWidth="1.4" />
                <polygon points="18,4 23,28 18,44 13,28" fill={lane.color} opacity="0.85" />
                <polygon points="14,44 22,44 18,60" fill="#FDE047" className="animate-pulse" />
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
              ? `translate(-50%, -50%) rotate(${Math.round(progress * 920)}deg)`
              : id === 'cricketx'
              ? `translate(-50%, -50%) rotate(${Math.round(progress * 1100)}deg)`
              : id === 'spaceman'
              ? 'translate(-50%, -50%) rotate(-8deg)'
              : 'translate(-50%, -50%) rotate(-12deg)',
        }}
        className={`absolute z-10 pointer-events-none ${
          phase === 'crashed' ? 'transition-all duration-700 ease-in opacity-0 scale-110' : 'transition-transform duration-75'
        }`}
      >
        {isAviatorSpribe ? (
          /* Authentic Spribe Crimson Biplane / Propeller Silhouette */
          <svg viewBox="0 0 112 58" className="w-24 sm:w-28 h-13 drop-shadow-[0_4px_20px_rgba(229,9,20,0.75)]">
            <ellipse cx="14" cy="31" rx="13" ry="3.5" fill="#E50914" opacity="0.45" />
            {/* Main red fuselage */}
            <path d="M18 30 L72 20 L92 25 L88 33 L24 35 Z" fill="#E50914" stroke="#FCA5A5" strokeWidth="0.9" />
            {/* Vertical tail fin */}
            <path d="M14 17 L27 17 L25 30 L17 30 Z" fill="#B91C1C" stroke="#FCA5A5" strokeWidth="0.8" />
            {/* Top wing & strut */}
            <path d="M40 16 L74 11 L78 16 L43 20 Z" fill="#DC2626" stroke="#FFFFFF" strokeWidth="0.8" />
            <line x1="56" y1="16" x2="54" y2="25" stroke="#FCA5A5" strokeWidth="1.4" />
            {/* Cockpit canopy */}
            <ellipse cx="64" cy="22" rx="8" ry="4" fill="#18181B" stroke="#E4E4E7" strokeWidth="0.8" />
            {/* Propeller disc */}
            <ellipse cx="93" cy="28" rx="3" ry="15" fill="#FFFFFF" opacity="0.32" />
            <rect x="91.5" y="13" width="3" height="30" rx="1.5" fill="#FFFFFF" className="animate-propeller origin-center" />
            <circle cx="93" cy="28" r="3" fill="#FFFFFF" />
          </svg>
        ) : id === 'spaceman' ? (
          /* Sleek Orbital Telemetry Pod / Astronaut */
          <svg viewBox="0 0 74 74" className="w-16 h-16 drop-shadow-[0_0_20px_rgba(56,189,248,0.8)]">
            <polygon points="8,42 24,48 12,64" fill="#38BDF8" opacity="0.85" className="animate-pulse" />
            <rect x="18" y="30" width="12" height="22" rx="4" fill="#334155" stroke="#94A3B8" strokeWidth="1" />
            <rect x="27" y="28" width="22" height="24" rx="7" fill="#E2E8F0" />
            <circle cx="38" cy="20" r="12.5" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.5" />
            <ellipse cx="41" cy="20" rx="8" ry="5.5" fill="#090D16" stroke="#38BDF8" strokeWidth="0.9" />
            <ellipse cx="43" cy="18.5" rx="2.8" ry="1.6" fill="#7DD3FC" opacity="0.85" />
          </svg>
        ) : id === 'footballx' ? (
          <svg viewBox="0 0 56 56" className="w-12 h-12 drop-shadow-[0_4px_16px_rgba(34,197,94,0.65)]">
            <circle cx="28" cy="28" r="24" fill="#F8FAFC" stroke="#0F172A" strokeWidth="2.2" />
            <polygon points="28,16 37,23 34,34 22,34 19,23" fill="#0F172A" />
            <polygon points="28,4 34,10 22,10" fill="#0F172A" />
            <polygon points="8,24 14,20 14,32" fill="#0F172A" />
            <polygon points="48,24 42,20 42,32" fill="#0F172A" />
          </svg>
        ) : id === 'cricketx' ? (
          <svg viewBox="0 0 52 52" className="w-11 h-11 drop-shadow-[0_4px_16px_rgba(220,38,38,0.8)]">
            <circle cx="26" cy="26" r="20" fill="#991B1B" stroke="#FCA5A5" strokeWidth="1.4" />
            <path d="M13 13 Q26 26 13 39" fill="none" stroke="#FDE68A" strokeWidth="1.8" strokeDasharray="3 2" />
            <path d="M39 13 Q26 26 39 39" fill="none" stroke="#FDE68A" strokeWidth="1.8" strokeDasharray="3 2" />
          </svg>
        ) : id === 'helicopterx' ? (
          <svg viewBox="0 0 96 64" className="w-20 h-14 drop-shadow-[0_6px_18px_rgba(20,184,166,0.75)]">
            <rect x="14" y="8" width="68" height="3" rx="1.5" fill="#E2E8F0" className="animate-pulse" />
            <rect x="46" y="10" width="4" height="8" fill="#94A3B8" />
            <ellipse cx="48" cy="26" rx="23" ry="11" fill="#0F766E" stroke="#5EEAD4" strokeWidth="1.2" />
            <ellipse cx="56" cy="24" rx="10" ry="6" fill="#090D16" stroke="#99F6E4" strokeWidth="1" />
            <rect x="12" y="23" width="17" height="4" rx="2" fill="#115E59" />
            <line x1="36" y1="39" x2="60" y2="39" stroke="#CBD5E1" strokeWidth="2" />
          </svg>
        ) : (
          /* Supersonic Metallic Fighter / Jet Craft */
          <svg viewBox="0 0 96 46" className="w-22 h-11 drop-shadow-[0_4px_18px_rgba(245,158,11,0.7)]">
            <polygon points="0,23 22,17 20,29" fill="#FDE047" className="animate-pulse" />
            <path
              d="M18 18 L68 14 L90 23 L68 32 L18 28 Z"
              fill="#CBD5E1"
              stroke={game.accentColor}
              strokeWidth="1.3"
            />
            <polygon points="24,18 14,7 38,16" fill={game.accentColor} opacity="0.95" />
            <polygon points="24,28 14,39 38,30" fill={game.accentColor} opacity="0.95" />
            <ellipse cx="62" cy="23" rx="9" ry="4" fill="#090D16" stroke="#7DD3FC" strokeWidth="1" />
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
  const curveFill = isAviatorSpribe ? 'rgba(229, 9, 20, 0.24)' : `${game.accentColor}34`;

  return (
    <div className="relative h-64 sm:h-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#0E0E10] overflow-hidden flex items-center justify-center">
      {renderBackdrop()}

      {/* Trajectory Curve */}
      {id !== 'balloon' && id !== 'jetx3' && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
          {phase === 'flying' && (
            <>
              <path
                d={`M 9 84 Q ${(9 + craftX) / 2} 82, ${craftX} ${craftY} L ${craftX} 84 Z`}
                fill={curveFill}
              />
              <path
                d={`M 9 84 Q ${(9 + craftX) / 2} 82, ${craftX} ${craftY}`}
                fill="none"
                stroke={curveStroke}
                strokeWidth="1.6"
              />
            </>
          )}
        </svg>
      )}

      {id === 'balloon' ? (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 opacity-90">
          {renderCraft()}
        </div>
      ) : (
        renderCraft()
      )}

      {/* Top-left Round Status Indicator */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-2 pointer-events-none">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/65 border border-white/10 text-[11px] font-semibold text-white">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          Live Multi-Player Round
        </span>
      </div>

      {/* Center Multiplier / Crisp Waiting Bar (NO "Preparing..." pause screen) */}
      <div className="relative z-10 text-center px-4">
        {phase === 'waiting' ? (
          <div className="flex flex-col items-center gap-2">
            <div className="text-xs font-bold uppercase tracking-widest text-slate-200 drop-shadow">
              Waiting for next round
            </div>
            <div className="font-mono text-2xl sm:text-3xl font-extrabold text-white tabular-nums drop-shadow">
              {countdown}s
            </div>
            <div className="w-44 h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${Math.round((1 - waitProgress) * 100)}%`,
                  backgroundColor: curveStroke,
                }}
              />
            </div>
          </div>
        ) : phase === 'crashed' ? (
          <div className="flex flex-col items-center gap-1 animate-win-pop">
            <span className="text-xs sm:text-sm font-bold text-rose-400 tracking-wider uppercase drop-shadow">
              {crashHeadline}
            </span>
            <div className="font-mono text-5xl sm:text-6xl font-extrabold text-rose-500 tabular-nums drop-shadow">
              {multiplier.toFixed(2)}x
            </div>
          </div>
        ) : (
          <div className="font-mono text-5xl sm:text-6xl font-extrabold text-white tabular-nums drop-shadow-[0_4px_22px_rgba(0,0,0,0.95)]">
            {multiplier.toFixed(2)}x
          </div>
        )}
      </div>
    </div>
  );
};
