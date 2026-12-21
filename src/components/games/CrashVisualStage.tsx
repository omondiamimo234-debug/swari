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
  animationEnabled?: boolean;
  onlinePlayerCount?: number;
}

type StageStyleFamily =
  | 'aviator'
  | 'fighter-jet'
  | 'avionix-cockpit'
  | 'deep-space'
  | 'tactical-chopper'
  | 'aviation-pro'
  | 'orbital-launch'
  | 'stadium-sport'
  | 'horizon-balloon';

function getStageStyleFamily(id: string): StageStyleFamily {
  switch (id) {
    case 'aviator':
      return 'aviator';
    case 'jetx':
    case 'jetx3':
      return 'fighter-jet';
    case 'avionix-1':
      return 'avionix-cockpit';
    case 'spaceman':
      return 'deep-space';
    case 'helicopterx':
      return 'tactical-chopper';
    case 'aviatrix':
    case 'aviarush':
    case 'aero':
      return 'aviation-pro';
    case 'pepeta':
    case 'bazooka':
      return 'orbital-launch';
    case 'footballx':
    case 'cricketx':
      return 'stadium-sport';
    case 'balloon':
      return 'horizon-balloon';
    default:
      return 'aviation-pro';
  }
}

export const CrashVisualStage: React.FC<CrashVisualStageProps> = ({
  game,
  customImageUrl,
  phase,
  multiplier,
  countdown,
  waitProgress,
  elapsedFlightSec,
  animationEnabled = true,
  onlinePlayerCount = 176,
}) => {
  const safeMult = Math.max(1.0, multiplier);
  const progress = phase === 'waiting' ? 0 : Math.min(1, Math.log(safeMult) / Math.log(12));
  const id = game.id;
  const family = getStageStyleFamily(id);
  const isAviatorSpribe = family === 'aviator';

  const flightT =
    phase === 'waiting'
      ? 0
      : Math.max(0, elapsedFlightSec ?? Math.log(safeMult) / 0.14);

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

  const computeOtherCoords = () => {
    const climbNorm = Math.min(1, flightT / 5.0);
    const eased = 1 - Math.pow(1 - climbNorm, 2.05);
    const cruiseBlend = Math.min(1, Math.max(0, (flightT - 3.0) / 2.0));
    const wave = Math.sin(Math.max(0, flightT - 2.8) * 1.9) * 3.6 * cruiseBlend;

    if (phase === 'waiting') {
      if (id === 'balloon') return { x: 50, y: 52, pitchDeg: 0 };
      return { x: 13, y: 83, pitchDeg: -7 };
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
        x: 13 + eased * 67,
        y: Math.max(16, 78 - eased * 42 - bounce),
        pitchDeg: 0,
      };
    }
    if (id === 'cricketx') {
      const arc = Math.sin(Math.min(1, eased) * Math.PI) * 24;
      return {
        x: 12 + eased * 69,
        y: Math.max(14, 80 - eased * 38 - arc),
        pitchDeg: 0,
      };
    }
    if (id === 'helicopterx') {
      return {
        x: 15 + eased * 62,
        y: Math.max(17, 80 - eased * 54 + wave),
        pitchDeg: -5,
      };
    }
    if (id === 'spaceman') {
      return {
        x: 15 + eased * 63,
        y: Math.max(16, 82 - eased * 58 + wave * 1.1),
        pitchDeg: -12,
      };
    }
    if (id === 'bazooka' || id === 'pepeta') {
      return {
        x: 13 + eased * 65,
        y: Math.max(15, 84 - Math.pow(eased, 1.12) * 62 + wave * 0.7),
        pitchDeg: -26,
      };
    }
    return {
      x: 13 + eased * 65,
      y: Math.max(15, 83 - Math.pow(eased, 0.95) * 61 + wave),
      pitchDeg: -15,
    };
  };

  const aviatorKin = isAviatorSpribe ? computeAviatorKinematics() : null;
  const otherCoords = isAviatorSpribe ? null : computeOtherCoords();
  const craftX = aviatorKin ? aviatorKin.x : otherCoords!.x;
  const craftY = aviatorKin ? aviatorKin.y : otherCoords!.y;
  const pitchDeg = aviatorKin ? aviatorKin.pitchDeg : otherCoords!.pitchDeg;

  const yRailShiftPx = phase === 'flying' ? (flightT * 26) % 28 : 0;
  const xRailShiftPx = phase === 'flying' ? (flightT * 34) % 36 : 0;

  // Live realistic telemetry readouts for cockpit HUDs
  const liveAltitudeFt = phase === 'waiting' ? 0 : Math.round(1400 + Math.pow(safeMult, 1.42) * 4200);
  const liveMach = phase === 'waiting' ? '0.00' : Math.min(9.99, 0.82 + Math.log(safeMult) * 1.35).toFixed(2);
  const liveAirspeedKt = phase === 'waiting' ? 110 : Math.round(240 + Math.log(safeMult) * 310);
  const liveShotKmh = phase === 'waiting' ? 0 : Math.round(88 + Math.log(safeMult) * 58);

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
          <div className="absolute inset-0 bg-[#0A0A0D]" />
          {customImageUrl && (
            <img
              src={bgImage}
              alt=""
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-15 animate-cinema-kenburns pointer-events-none"
            />
          )}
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
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, transparent 45%, rgba(0, 0, 0, 0.52) 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none transition-[background] duration-500"
            style={{ background: aviatorCenterGlow }}
          />
          <div className="absolute left-2 top-3 bottom-7 w-2.5 overflow-hidden pointer-events-none flex flex-col items-center">
            <div
              className="flex flex-col items-center gap-[22px] will-change-transform"
              style={{ transform: `translate3d(0, ${yRailShiftPx - 28}px, 0)` }}
            >
              {Array.from({ length: 18 }).map((_, i) => (
                <span
                  key={i}
                  className="w-1.5 h-1.5 rounded-full bg-[#38BDF8]/80 shrink-0 shadow-[0_0_6px_rgba(56,189,248,0.5)]"
                />
              ))}
            </div>
          </div>
          <div className="absolute left-6 right-3 bottom-2 h-2.5 overflow-hidden pointer-events-none flex items-center">
            <div
              className="flex items-center gap-[30px] will-change-transform"
              style={{ transform: `translate3d(${-xRailShiftPx}px, 0, 0)` }}
            >
              {Array.from({ length: 32 }).map((_, i) => (
                <span key={i} className="w-1.5 h-1.5 rounded-full bg-white/45 shrink-0" />
              ))}
            </div>
          </div>
          <div className="absolute left-[4%] top-2 bottom-[8%] w-px bg-white/14 pointer-events-none" />
          <div className="absolute left-[4%] right-2 bottom-[8%] h-px bg-white/14 pointer-events-none" />
        </>
      );
    }

    // Bespoke atmospheric sky & real-world backdrop per crash style family
    const skyGradientByFamily: Record<Exclude<StageStyleFamily, 'aviator'>, string> = {
      'fighter-jet':
        safeMult >= 5
          ? 'linear-gradient(180deg, #02040A 0%, #091326 42%, #1E293B 78%, #7C2D12 100%)'
          : 'linear-gradient(180deg, #060C1A 0%, #0F2342 46%, #1E3A5F 76%, #C2410C 100%)',
      'avionix-cockpit':
        'linear-gradient(180deg, #020807 0%, #051A16 48%, #072A24 82%, #020D0B 100%)',
      'deep-space':
        'linear-gradient(180deg, #02010A 0%, #0C0626 46%, #1E1148 78%, #0C4A6E 100%)',
      'tactical-chopper':
        'linear-gradient(180deg, #040B0A 0%, #0B1D1B 52%, #132F2B 82%, #071312 100%)',
      'aviation-pro':
        'linear-gradient(180deg, #050B18 0%, #0E1F3D 45%, #1D3557 74%, #9A3412 100%)',
      'orbital-launch':
        'linear-gradient(180deg, #04060D 0%, #10172A 48%, #291811 82%, #7C2D12 100%)',
      'stadium-sport':
        'linear-gradient(180deg, #030A07 0%, #071F14 55%, #0D3A24 85%, #04120B 100%)',
      'horizon-balloon':
        'linear-gradient(180deg, #0F172A 0%, #431407 42%, #9A3412 76%, #F59E0B 100%)',
    };

    return (
      <>
        <div
          className="absolute inset-0 transition-[background] duration-700"
          style={{ background: skyGradientByFamily[family] }}
        />

        {/* Living Cinema Video Layer from each game's cover image blended into the real atmosphere */}
        <img
          src={bgImage}
          alt={game.title}
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${
            family === 'avionix-cockpit' || family === 'fighter-jet' ? 'opacity-28' : 'opacity-42'
          } ${phase === 'flying' ? 'animate-cinema-flight' : 'animate-cinema-kenburns'}`}
        />

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#050810]/90 via-[#050810]/38 to-[#050810]/62 pointer-events-none"
        />

        {/* Dynamic atmospheric spotlight */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none transition-opacity duration-500"
          style={{
            background: `radial-gradient(ellipse 60% 58% at 50% 48%, ${game.accentColor}40 0%, transparent 72%)`,
            opacity: phase === 'flying' ? 1 : 0.4,
          }}
        />

        {/* Fighter Jet (JetX / JetX3) — Real Stratosphere Horizon, Mach Pitch Ladder & Vapor Shock Ring */}
        {family === 'fighter-jet' && (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-20 pointer-events-none"
              style={{
                background:
                  'linear-gradient(to top, rgba(249,115,22,0.22) 0%, rgba(56,189,248,0.12) 45%, transparent 100%)',
              }}
            />
            {/* Fighter HUD Pitch Ladder & Left/Right Telemetry Tapes */}
            <div
              aria-hidden="true"
              className="absolute left-3.5 top-12 bottom-10 w-14 border-r border-sky-400/25 pointer-events-none hidden sm:flex flex-col justify-between py-2 text-[9px] font-mono text-sky-300/75"
            >
              <span>MACH {liveMach}</span>
              <div className="flex flex-col gap-2 opacity-60">
                <div className="w-6 h-px bg-sky-300" />
                <div className="w-3 h-px bg-sky-300" />
                <div className="w-6 h-px bg-sky-300" />
                <div className="w-3 h-px bg-sky-300" />
                <div className="w-6 h-px bg-sky-300" />
              </div>
              <span>THRUST 100%</span>
            </div>
            <div
              aria-hidden="true"
              className="absolute right-3.5 top-12 bottom-10 w-16 border-l border-amber-400/25 pointer-events-none hidden sm:flex flex-col justify-between items-end py-2 text-[9px] font-mono text-amber-300/80"
            >
              <span>ALT FT</span>
              <span className="text-[11px] font-bold text-white tabular-nums">
                {liveAltitudeFt.toLocaleString()}
              </span>
              <span>{phase === 'flying' ? 'SUPERSONIC' : 'RUNWAY'}</span>
            </div>
          </>
        )}

        {/* Avionix-1 — Authentic Precision Glass-Cockpit Emerald Avionics HUD */}
        {family === 'avionix-cockpit' && (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-24 pointer-events-none"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(16,185,129,0.42) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,185,129,0.42) 1px, transparent 1px)',
                backgroundSize: '36px 36px',
              }}
            />
            {/* Artificial Horizon Center Pitch Bars */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-35"
            >
              <div className="w-56 sm:w-72 h-px bg-emerald-400/60" />
              <div className="absolute w-36 sm:w-48 h-36 sm:h-48 rounded-full border border-emerald-400/35" />
              <div className="absolute w-52 sm:w-64 h-52 sm:h-64 rounded-full border border-dashed border-emerald-400/20 animate-sunburst" />
            </div>
            <div
              aria-hidden="true"
              className="absolute left-3.5 top-12 bottom-10 w-16 border-r border-emerald-400/30 pointer-events-none hidden sm:flex flex-col justify-between py-2 text-[9px] font-mono text-emerald-300/85"
            >
              <span>IAS {liveAirspeedKt}KT</span>
              <span>HDG 074°</span>
              <span>AVX-01 LIVE</span>
            </div>
            <div
              aria-hidden="true"
              className="absolute right-3.5 top-12 bottom-10 w-16 border-l border-emerald-400/30 pointer-events-none hidden sm:flex flex-col justify-between items-end py-2 text-[9px] font-mono text-emerald-300/85"
            >
              <span>FL {Math.round(liveAltitudeFt / 100)}</span>
              <span className="text-[11px] font-bold text-emerald-200 tabular-nums">
                M {liveMach}
              </span>
              <span>RADAR LOCK</span>
            </div>
          </>
        )}

        {/* Spaceman — Deep Space Starfield + Glowing Curvature of Earth Below */}
        {family === 'deep-space' && (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage:
                  'radial-gradient(1.6px 1.6px at 14% 24%, #ffffff, transparent), radial-gradient(1.2px 1.2px at 34% 18%, #bae6fd, transparent), radial-gradient(1.8px 1.8px at 66% 22%, #fde68a, transparent), radial-gradient(1.3px 1.3px at 84% 38%, #c4b5fd, transparent), radial-gradient(1.5px 1.5px at 26% 62%, #ffffff, transparent), radial-gradient(1.4px 1.4px at 74% 68%, #93c5fd, transparent)',
                opacity: 0.9,
              }}
            />
            {/* Glowing curved Earth atmosphere horizon at bottom */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 left-1/2 -translate-x-1/2 w-[150%] h-36 rounded-[50%] border-t-2 border-sky-300/65 bg-gradient-to-b from-sky-500/30 via-blue-950/80 to-black shadow-[0_-12px_45px_rgba(56,189,248,0.45)]"
            />
          </>
        )}

        {/* Helicopter X — Tactical Night-Ops Radar Sweep & Rotor Telemetry */}
        {family === 'tactical-chopper' && (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-25"
            >
              <div className="w-64 h-64 rounded-full border border-teal-400/60" />
              <div className="absolute w-40 h-40 rounded-full border border-teal-400/45" />
              <div
                className="absolute w-64 h-64 rounded-full"
                style={{
                  background:
                    'conic-gradient(from 0deg, rgba(20,184,166,0.42) 0deg 32deg, transparent 32deg 360deg)',
                  animation: 'aviatorSunburstSpin 4.5s linear infinite',
                }}
              />
            </div>
            <div
              aria-hidden="true"
              className="absolute left-3.5 bottom-3 text-[10px] font-mono text-teal-300/80 pointer-events-none"
            >
              ROTOR 100% · AGL {Math.round(liveAltitudeFt * 0.25).toLocaleString()} FT
            </div>
          </>
        )}

        {/* Aviation Pro (Aviatrix / AviaRush / Aero) — Top Aviation Heading Compass & Cloud Layer */}
        {family === 'aviation-pro' && (
          <>
            <div
              aria-hidden="true"
              className="absolute top-3 left-1/2 -translate-x-1/2 hidden sm:flex items-center gap-4 px-4 py-1 rounded-full bg-[#090F1D]/85 border border-sky-400/25 text-[9px] font-mono text-sky-200/85 pointer-events-none"
            >
              <span>N 360</span>
              <span>030</span>
              <span className="text-amber-300 font-bold">060° ▲</span>
              <span>090</span>
              <span>E 120</span>
            </div>
            <div
              aria-hidden="true"
              className="absolute bottom-0 inset-x-0 h-16 bg-gradient-to-t from-slate-950/90 via-sky-900/20 to-transparent pointer-events-none"
            />
          </>
        )}

        {/* Orbital Launch (Pepeta / Bazooka) — Launch Telemetry Reticle */}
        {family === 'orbital-launch' && (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-25"
            >
              <div className="w-60 h-60 rounded-full border border-amber-400/55" />
              <div className="absolute w-36 h-36 rounded-full border border-dashed border-rose-400/65" />
              <div className="absolute w-72 h-px bg-amber-400/35" />
              <div className="absolute h-64 w-px bg-amber-400/35" />
            </div>
            <div
              aria-hidden="true"
              className="absolute left-3.5 bottom-3 text-[10px] font-mono text-amber-300/85 pointer-events-none"
            >
              STAGE 1 BURN · VEL {liveAirspeedKt * 3} M/S
            </div>
          </>
        )}

        {/* Stadium Sport (Football X / Cricket X) — Floodlit Night Stadium Cones & Shot Radar */}
        {family === 'stadium-sport' && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-8 left-[14%] w-32 h-56 bg-gradient-to-b from-white/25 via-emerald-300/5 to-transparent blur-md animate-floodlight-sweep"
            />
            <div
              aria-hidden="true"
              style={{ animationDelay: '-3s' }}
              className="pointer-events-none absolute -top-8 right-[14%] w-32 h-56 bg-gradient-to-b from-amber-100/25 via-emerald-200/5 to-transparent blur-md animate-floodlight-sweep"
            />
            <div
              aria-hidden="true"
              className="absolute bottom-0 inset-x-0 h-16 bg-gradient-to-t from-emerald-950/90 to-transparent border-t border-emerald-400/25 pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute left-3.5 bottom-3 text-[10px] font-mono text-emerald-300/90 pointer-events-none"
            >
              RADAR GUN · {liveShotKmh} KM/H
            </div>
          </>
        )}

        {/* Horizon Balloon — Warm Thermal Sunrise Glow */}
        {family === 'horizon-balloon' && (
          <div
            aria-hidden="true"
            className="absolute left-3.5 bottom-3 text-[10px] font-mono text-amber-200/90 pointer-events-none"
          >
            THERMAL ALT · {Math.round(liveAltitudeFt * 0.4).toLocaleString()} FT
          </div>
        )}

        {/* High-speed slipstream streaks while flying */}
        {phase === 'flying' && id !== 'balloon' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none overflow-hidden opacity-45"
          >
            <div className="absolute -inset-x-1/2 top-1/4 h-[1.5px] bg-gradient-to-r from-transparent via-white/75 to-transparent animate-cinema-streak" />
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

  const avOriginX = aviatorKin?.originX ?? 4;
  const avOriginY = aviatorKin?.originY ?? 92;
  const avEndX = aviatorKin?.tailX ?? Math.max(8, craftX - 3);
  const avEndY = aviatorKin?.tailY ?? Math.min(86, craftY + 2);
  const avCtrlX = avOriginX + (avEndX - avOriginX) * 0.56;
  const avCtrlY = avOriginY - Math.max(0, (avOriginY - avEndY) * 0.06);

  const cleanSunburstGlow =
    phase === 'crashed'
      ? 'radial-gradient(ellipse 46% 52% at 50% 50%, rgba(229, 9, 20, 0.36) 0%, rgba(160, 12, 22, 0.14) 44%, transparent 74%)'
      : phase === 'waiting'
      ? 'radial-gradient(ellipse 44% 48% at 50% 50%, rgba(30, 108, 152, 0.38) 0%, rgba(16, 62, 92, 0.14) 46%, transparent 76%)'
      : safeMult >= 10
      ? 'radial-gradient(ellipse 52% 58% at 50% 50%, rgba(192, 23, 180, 0.48) 0%, rgba(124, 22, 118, 0.18) 46%, transparent 76%)'
      : safeMult >= 2
      ? 'radial-gradient(ellipse 52% 58% at 50% 50%, rgba(110, 62, 210, 0.46) 0%, rgba(65, 36, 130, 0.16) 46%, transparent 76%)'
      : 'radial-gradient(ellipse 52% 58% at 50% 50%, rgba(22, 118, 168, 0.56) 0%, rgba(12, 68, 102, 0.24) 46%, transparent 76%)';

  return (
    <div
      className={`relative rounded-2xl overflow-hidden flex items-center justify-center border select-none ${
        !animationEnabled || isAviatorSpribe
          ? 'h-80 sm:h-[390px] border-[#26272C] bg-[#080A0D] shadow-[inset_0_0_70px_rgba(0,0,0,0.72)]'
          : 'h-80 sm:h-[390px] border-slate-700/80 bg-[#070B13] shadow-[0_18px_45px_rgba(0,0,0,0.55)]'
      }`}
    >
      {animationEnabled ? (
        renderBackdrop()
      ) : (
        <>
          <div className="absolute inset-0 bg-[#060709]" />
          <div
            aria-hidden="true"
            className="absolute pointer-events-none"
            style={{
              left: '-110%',
              bottom: '-110%',
              width: '260%',
              height: '260%',
              background:
                'repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.065) 0deg 8.5deg, rgba(0,0,0,0.02) 8.5deg 18deg)',
              transformOrigin: '50% 50%',
            }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none transition-[background] duration-500"
            style={{ background: cleanSunburstGlow }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, transparent 42%, rgba(0,0,0,0.6) 100%)',
            }}
          />
        </>
      )}

      {/* Trajectory Curve & Sail Fill synced 1:1 with 3D aircraft tail */}
      {animationEnabled && id !== 'balloon' && id !== 'jetx3' && (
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
                  <stop offset="0%" stopColor={curveStroke} stopOpacity="0.48" />
                  <stop offset="100%" stopColor={curveStroke} stopOpacity="0.04" />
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
                strokeWidth="1.65"
                strokeLinecap="round"
              />
              <path
                d={`M 8 86 Q ${(8 + avEndX) * 0.56} 85, ${avEndX} ${avEndY}`}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.55"
                strokeWidth="0.55"
              />
            </>
          )}
        </svg>
      )}

      {/* Real-Time Three.js PBR 3D Aircraft / Fighter Jet / Avionix / Astronaut Layer */}
      {animationEnabled && (
        <CrashStage3DCanvas
          gameId={id}
          accentColor={game.accentColor}
          phase={phase}
          multiplier={safeMult}
          craftX={craftX}
          craftY={craftY}
          pitchDeg={pitchDeg}
        />
      )}

      {/* Top-Left Game Identity */}
      <div className="absolute top-3 left-3.5 z-30 flex items-center gap-2 pointer-events-none">
        {isAviatorSpribe ? (
          <span className="font-display italic font-black text-base sm:text-lg tracking-tight text-[#E50914] drop-shadow-[0_2px_10px_rgba(229,9,20,0.45)]">
            Aviator
          </span>
        ) : (
          <div className="inline-flex items-center gap-2 bg-[#070B14]/90 border border-white/15 px-2.5 py-1 rounded-md">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: game.accentColor }}
            />
            <span className="text-[11px] font-black tracking-wide text-white uppercase">
              {game.title}
            </span>
            <span className="text-[10px] font-mono text-slate-400">· {game.provider}</span>
          </div>
        )}
      </div>

      {/* Center Multiplier / Launch Countdown Overlay */}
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
              {isAviatorSpribe ? 'Waiting for next round' : 'Cleared for takeoff · Place bets'}
            </div>

            <div className="w-52 sm:w-64 h-1.5 rounded-full bg-white/15 overflow-hidden shadow-inner">
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${Math.max(0, Math.min(100, Math.round((1 - waitProgress) * 100)))}%`,
                  backgroundColor: curveStroke,
                  boxShadow: `0 0 12px ${curveStroke}`,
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
                Launching in {countdown}s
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
                : `0 6px 26px rgba(0, 0, 0, 0.92), 0 0 24px ${game.accentColor}55`,
            }}
          >
            {formattedMult}
          </div>
        )}
      </div>

      {/* Bottom-right live avatars pill matching reference */}
      <div className="absolute bottom-2.5 right-3 z-30 inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-black/55 backdrop-blur-sm border border-white/10 pointer-events-none">
        <div className="flex items-center -space-x-2">
          {[
            { bg: '#831843', shirt: '#EC4899', skin: '#C68642', acc: 'glasses' },
            { bg: '#064E3B', shirt: '#10B981', skin: '#8D5524', acc: 'none' },
            { bg: '#1E3A8A', shirt: '#3B82F6', skin: '#6F4222', acc: 'cap' },
          ].map((av, idx) => (
            <svg
              key={idx}
              viewBox="0 0 36 36"
              className="w-5 h-5 rounded-full ring-1 ring-black/80 shrink-0"
              aria-hidden="true"
            >
              <rect width="36" height="36" rx="18" fill={av.bg} />
              <path d="M6 36c1.5-7 6-10 12-10s10.5 3 12 10Z" fill={av.shirt} />
              <circle cx="18" cy="14" r="6.2" fill={av.skin} />
              <path d="M12 13c.5-4 3-6 6-6s5.5 2 6 6c-1.5-1.5-4-2-6-2s-4.5.5-6 2Z" fill="#1E1B18" />
              {av.acc === 'glasses' && (
                <g fill="#E879F9">
                  <rect x="12.6" y="12.6" width="4.4" height="2.4" rx="1" />
                  <rect x="18.8" y="12.6" width="4.4" height="2.4" rx="1" />
                </g>
              )}
              {av.acc === 'cap' && (
                <path d="M11.5 11.8c1-3.5 3.6-5.2 6.5-5.2s5.5 1.7 6.5 5.2h3v1.6h-16v-1.6Z" fill="#F59E0B" />
              )}
            </svg>
          ))}
        </div>
        <span className="text-xs font-semibold text-white tabular-nums leading-none">
          {onlinePlayerCount}
        </span>
      </div>

      {/* Top-right subtle RTP readout */}
      <div className="absolute top-3 right-3.5 z-30 text-[10px] font-mono text-white/45 pointer-events-none">
        RTP {game.rtp}
      </div>
    </div>
  );
};
