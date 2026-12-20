import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { ASSETS } from '../../data/sportsbookData';
import { CasinoGame } from '../../types/sportsbook';
import { CrashRoundPhase } from '../../utils/crashScheduleEngine';
import { CrashStage3DCanvas } from './three/CrashStage3DCanvas';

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

  // Continuous smooth flight clock (drives organic climb, cruise wave, and scrolling rails)
  const flightT =
    phase === 'waiting'
      ? 0
      : Math.max(0, elapsedFlightSec ?? Math.log(safeMult) / 0.14);

  // Authentic Spribe Aviator kinematics:
  // Origin at bottom-left corner (4, 92). Sweeps smoothly across into upper-right cruise (76, 19)
  // within ~4.4s (~1.85x), then breathes organically in a smooth figure-8 cruise while the red sail flexes underneath.
  const computeAviatorKinematics = () => {
    const originX = 4;
    const originY = 92;

    if (phase === 'waiting') {
      return {
        x: 11.5,
        y: 85.5,
        tailX: 4,
        tailY: 92,
        pitchDeg: -6,
        originX,
        originY,
      };
    }

    if (phase === 'crashed') {
      return {
        x: 120,
        y: -20,
        tailX: 112,
        tailY: -12,
        pitchDeg: -26,
        originX,
        originY,
      };
    }

    const climbNorm = Math.min(1, flightT / 4.5);
    const easedClimb = 1 - Math.pow(1 - climbNorm, 2.15);

    const cruiseBlend = Math.min(1, Math.max(0, (flightT - 2.6) / 2.2));
    const waveY = Math.sin(Math.max(0, flightT - 2.4) * 1.85) * 4.8 * cruiseBlend;
    const waveX = Math.cos(Math.max(0, flightT - 2.4) * 1.15) * 2.8 * cruiseBlend;

    const highAltBoost = Math.min(4.5, Math.max(0, Math.log(safeMult) - 0.8) * 1.3);

    const x = Math.min(82, Math.max(11.5, 11.5 + easedClimb * 64.5 + waveX));
    const y = Math.max(13, Math.min(85.5, 85.5 - Math.pow(easedClimb, 0.94) * 62.5 - highAltBoost + waveY));

    const tailX = Math.max(originX, x - 3.2);
    const tailY = Math.min(originY, y + 2.4);

    const pitchDeg =
      -15 * (1 - cruiseBlend * 0.42) +
      Math.cos(Math.max(0, flightT - 2.4) * 1.85) * 2.6 * cruiseBlend;

    return { x, y, tailX, tailY, pitchDeg, originX, originY };
  };

  // Smooth flight kinematics for all other crash games
  const computeOtherCoords = () => {
    const climbNorm = Math.min(1, flightT / 5.2);
    const eased = 1 - Math.pow(1 - climbNorm, 2.0);
    const cruiseBlend = Math.min(1, Math.max(0, (flightT - 3.2) / 2.0));
    const wave = Math.sin(Math.max(0, flightT - 3.0) * 2.0) * 3.8 * cruiseBlend;

    if (phase === 'waiting') {
      if (id === 'balloon') return { x: 50, y: 52, pitchDeg: 0 };
      return { x: 12, y: 84, pitchDeg: -8 };
    }
    if (phase === 'crashed') {
      if (id === 'balloon') return { x: 50, y: 48, pitchDeg: 0 };
      if (id === 'footballx' || id === 'cricketx') {
        return { x: 46 + progress * 36, y: 78 - Math.pow(progress, 0.85) * 52, pitchDeg: 0 };
      }
      if (id === 'spaceman') return { x: 64, y: -18, pitchDeg: -28 };
      return { x: 122, y: -22, pitchDeg: -28 };
    }
    if (id === 'balloon') return { x: 50, y: 50 - eased * 6, pitchDeg: 0 };
    if (id === 'footballx') {
      const bounce = Math.abs(Math.sin(flightT * 3.6)) * 13;
      return {
        x: 12 + eased * 68,
        y: Math.max(16, 78 - eased * 42 - bounce),
        pitchDeg: 0,
      };
    }
    if (id === 'cricketx') {
      const arc = Math.sin(Math.min(1, eased) * Math.PI) * 24;
      return {
        x: 11 + eased * 70,
        y: Math.max(14, 80 - eased * 38 - arc),
        pitchDeg: 0,
      };
    }
    if (id === 'helicopterx') {
      return {
        x: 15 + eased * 62,
        y: Math.max(16, 80 - eased * 54 + wave),
        pitchDeg: -6,
      };
    }
    if (id === 'spaceman') {
      return {
        x: 14 + eased * 64,
        y: Math.max(16, 82 - eased * 58 + wave * 1.1),
        pitchDeg: -12,
      };
    }
    if (id === 'bazooka' || id === 'pepeta') {
      return {
        x: 12 + eased * 66,
        y: Math.max(15, 84 - Math.pow(eased, 1.15) * 62 + wave * 0.7),
        pitchDeg: -26,
      };
    }
    return {
      x: 12 + eased * 66,
      y: Math.max(15, 84 - Math.pow(eased, 0.96) * 62 + wave),
      pitchDeg: -16,
    };
  };

  const aviatorKin = isAviatorSpribe ? computeAviatorKinematics() : null;
  const otherCoords = isAviatorSpribe ? null : computeOtherCoords();
  const craftX = aviatorKin ? aviatorKin.x : otherCoords!.x;
  const craftY = aviatorKin ? aviatorKin.y : otherCoords!.y;
  const pitchDeg = aviatorKin ? aviatorKin.pitchDeg : otherCoords!.pitchDeg;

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

  const bgImage = (customImageUrl || '').trim() || game.imageUrl || ASSETS.coverAviator;

  const renderBackdrop = () => {
    if (isAviatorSpribe) {
      return (
        <>
          {/* Authentic Spribe matte jet-black stage */}
          <div className="absolute inset-0 bg-[#0A0A0D]" />

          {/* Subtle cinematic living texture from game cover image at ultra-low opacity */}
          {customImageUrl && (
            <img
              src={bgImage}
              alt=""
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-15 animate-cinema-kenburns pointer-events-none"
            />
          )}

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

    // Living Cinema Video Backdrop derived directly from each casino game's artwork image
    return (
      <>
        <img
          src={bgImage}
          alt={game.title}
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover opacity-80 pointer-events-none ${
            phase === 'flying' ? 'animate-cinema-flight' : 'animate-cinema-kenburns'
          }`}
        />

        {/* Dynamic atmospheric scrim + accent cinema spotlight */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#060911]/92 via-[#060911]/45 to-[#060911]/65 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none transition-opacity duration-500"
          style={{
            background: `radial-gradient(ellipse 62% 60% at 50% 48%, ${game.accentColor}48 0%, transparent 72%)`,
            opacity: phase === 'flying' ? 1 : 0.45,
          }}
        />

        {/* High-speed cinema motion streaks while flying */}
        {phase === 'flying' && id !== 'balloon' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none overflow-hidden opacity-45"
          >
            <div
              className="absolute -inset-x-1/2 top-1/4 h-[1.5px] bg-gradient-to-r from-transparent via-white/75 to-transparent animate-cinema-streak"
            />
            <div
              className="absolute -inset-x-1/2 top-1/2 h-[1px] bg-gradient-to-r from-transparent via-white/60 to-transparent animate-cinema-streak"
              style={{ animationDelay: '0.45s' }}
            />
            <div
              className="absolute -inset-x-1/2 top-3/4 h-[1.5px] bg-gradient-to-r from-transparent via-white/70 to-transparent animate-cinema-streak"
              style={{ animationDelay: '0.9s' }}
            />
          </div>
        )}

        {/* Theme-native environmental HUD layers */}
        {id === 'avionix-1' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-22 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(16,185,129,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,185,129,0.5) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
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
            className="absolute bottom-0 inset-x-0 h-16 bg-gradient-to-t from-emerald-950/85 to-transparent border-t border-emerald-400/20 pointer-events-none"
          />
        )}
        {id === 'spaceman' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage:
                'radial-gradient(1.5px 1.5px at 20% 30%, #fff, transparent), radial-gradient(1.2px 1.2px at 65% 20%, #7dd3fc, transparent), radial-gradient(1.8px 1.8px at 80% 60%, #fde68a, transparent), radial-gradient(1.2px 1.2px at 35% 75%, #c4b5fd, transparent)',
              opacity: phase === 'flying' ? 0.9 : 0.45,
            }}
          />
        )}
      </>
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
  const formattedMult = `${safeMult.toFixed(2)}×`;

  // Concave parabolic curve geometry
  const avOriginX = aviatorKin?.originX ?? 4;
  const avOriginY = aviatorKin?.originY ?? 92;
  const avEndX = aviatorKin?.tailX ?? Math.max(8, craftX - 3);
  const avEndY = aviatorKin?.tailY ?? Math.min(86, craftY + 2);
  const avCtrlX = avOriginX + (avEndX - avOriginX) * 0.56;
  const avCtrlY = avOriginY - Math.max(0, (avOriginY - avEndY) * 0.06);

  return (
    <div
      className={`relative rounded-2xl overflow-hidden flex items-center justify-center border select-none ${
        isAviatorSpribe
          ? 'h-80 sm:h-[390px] border-[#26272C] bg-[#0A0A0D] shadow-[inset_0_0_70px_rgba(0,0,0,0.72)]'
          : 'h-80 sm:h-[380px] border-slate-200 dark:border-slate-800 bg-[#090D14]'
      }`}
    >
      {renderBackdrop()}

      {/* Smooth Trajectory Curve & Vivid Red Sail Fill (100% locked to 3D craft coordinates) */}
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

              <path
                d={`M ${avOriginX} ${avOriginY} Q ${avCtrlX} ${avCtrlY}, ${avEndX} ${avEndY} L ${avEndX} ${avOriginY} Z`}
                fill="url(#aviatorSailFill)"
              />
              <line
                x1={avEndX}
                y1={avEndY}
                x2={avEndX}
                y2={avOriginY}
                stroke="url(#aviatorDropEdge)"
                strokeWidth="0.45"
              />
              <path
                d={`M ${avOriginX} ${avOriginY} Q ${avCtrlX} ${avCtrlY}, ${avEndX} ${avEndY}`}
                fill="none"
                stroke="#FF1E2D"
                strokeOpacity="0.34"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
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
                  <stop offset="0%" stopColor={curveStroke} stopOpacity="0.52" />
                  <stop offset="100%" stopColor={curveStroke} stopOpacity="0.06" />
                </linearGradient>
              </defs>
              <path
                d={`M 8 86 Q ${(8 + avEndX) * 0.56} 85, ${avEndX} ${avEndY} L ${avEndX} 86 Z`}
                fill={`url(#curveGrad-${id})`}
              />
              <path
                d={`M 8 86 Q ${(8 + avEndX) * 0.56} 85, ${avEndX} ${avEndY}`}
                fill="none"
                stroke={curveStroke}
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <path
                d={`M 8 86 Q ${(8 + avEndX) * 0.56} 85, ${avEndX} ${avEndY}`}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.45"
                strokeWidth="0.6"
              />
            </>
          )}
        </svg>
      )}

      {/* Real-Time Three.js PBR 3D Vehicle / Aircraft / Character Layer */}
      <CrashStage3DCanvas
        gameId={id}
        accentColor={game.accentColor}
        phase={phase}
        multiplier={safeMult}
        craftX={craftX}
        craftY={craftY}
        pitchDeg={pitchDeg}
      />

      {/* Top-Left Game Identity (solid dark surface, no backdrop-filter over WebGL) */}
      <div className="absolute top-3 left-3.5 z-30 flex items-center gap-2 pointer-events-none">
        {isAviatorSpribe ? (
          <span className="font-display italic font-black text-base sm:text-lg tracking-tight text-[#E50914] drop-shadow-[0_2px_10px_rgba(229,9,20,0.45)]">
            Aviator
          </span>
        ) : (
          <span className="text-[11px] font-bold text-white/95 bg-[#090D16]/85 border border-white/10 px-2.5 py-1 rounded-md">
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
              <div className="mt-1 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#1C4D17]/90 border border-[#4ADE80]/35 text-[11px] font-semibold text-white shadow-[0_6px_22px_rgba(22,163,74,0.3)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
                <span>Official Game · Provably Fair</span>
              </div>
            ) : (
              <div className="font-mono text-sm font-bold text-slate-200 tabular-nums drop-shadow">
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
      <div className="absolute bottom-2.5 right-3.5 z-30 text-[10px] font-mono text-white/50 pointer-events-none">
        RTP {game.rtp}
      </div>
    </div>
  );
};
