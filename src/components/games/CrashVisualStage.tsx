import React, { useEffect, useRef } from 'react';
import { ShieldCheck } from 'lucide-react';
import { ASSETS } from '../../data/sportsbookData';
import { CasinoGame } from '../../types/sportsbook';
import {
  CrashRoundPhase,
  computeCrashStageKinematics,
  getCrashRoundSnapshot,
} from '../../utils/crashScheduleEngine';
import { CrashStage3DCanvas } from './three/CrashStage3DCanvas';
import { detectConstrainedDevice } from './three/threeUtils';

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
    case 'space-xyz':
      return 'deep-space';
    case 'helicopterx':
      return 'tactical-chopper';
    case 'aviatrix':
    case 'aviarush':
    case 'aero':
    case 'sky-king-aviator':
      return 'aviation-pro';
    case 'pepeta':
    case 'bazooka':
    case 'crash-rocket-x':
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

export const CrashVisualStage: React.FC<CrashVisualStageProps> = React.memo(({
  game,
  customImageUrl,
  phase,
  multiplier,
  countdown,
  waitProgress,
  elapsedFlightSec,
  animationEnabled = true,
  onlinePlayerCount = 0,
}) => {
  const safeMult = Math.max(1.0, multiplier);
  const id = game.id;
  const family = getStageStyleFamily(id);
  const isAviatorSpribe = family === 'aviator';

  const flightT =
    phase === 'waiting'
      ? 0
      : Math.max(0, elapsedFlightSec ?? Math.log(safeMult) / 0.14);

  const kin = computeCrashStageKinematics(id, phase, safeMult, flightT);
  const craftX = kin.x;
  const craftY = kin.y;
  const pitchDeg = kin.pitchDeg;

  const yRailShiftPx = phase === 'flying' ? (flightT * 26) % 28 : 0;
  const xRailShiftPx = phase === 'flying' ? (flightT * 34) % 36 : 0;

  // Live realistic telemetry readouts for cockpit HUDs
  const liveAltitudeFt = phase === 'waiting' ? 0 : Math.round(1400 + Math.pow(safeMult, 1.42) * 4200);
  const liveMach = phase === 'waiting' ? '0.00' : Math.min(9.99, 0.82 + Math.log(safeMult) * 1.35).toFixed(2);
  const liveAirspeedKt = phase === 'waiting' ? 110 : Math.round(240 + Math.log(safeMult) * 310);
  const liveShotKmh = phase === 'waiting' ? 0 : Math.round(88 + Math.log(safeMult) * 58);

  // Direct DOM refs for 60fps butter-smooth updates without triggering React tree reconciliation
  const multDisplayRef = useRef<HTMLDivElement | null>(null);
  const flightSecRef = useRef<HTMLSpanElement | null>(null);
  const waitBarRef = useRef<HTMLDivElement | null>(null);
  const aviatorGlowRef = useRef<HTMLDivElement | null>(null);
  const yRailRef = useRef<HTMLDivElement | null>(null);
  const xRailRef = useRef<HTMLDivElement | null>(null);
  const avSailRef = useRef<SVGPathElement | null>(null);
  const avDropRef = useRef<SVGLineElement | null>(null);
  const avGlowRef = useRef<SVGPathElement | null>(null);
  const avCoreRef = useRef<SVGPathElement | null>(null);
  const othFillRef = useRef<SVGPathElement | null>(null);
  const othMainRef = useRef<SVGPathElement | null>(null);
  const othGlowRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let cancelled = false;
    const isConstrained = detectConstrainedDevice();
    const minIntervalMs = isConstrained ? 24 : 0;
    let lastRunMs = 0;
    let lastMultText = '';
    let lastSecText = '';
    let lastWaitPct = -1;
    let lastGlowTier = -1;
    let lastCurveKey = '';

    const frame = (nowMs: number) => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.hidden) {
        rafId = window.requestAnimationFrame(frame);
        return;
      }
      if (minIntervalMs > 0 && nowMs - lastRunMs < minIntervalMs) {
        rafId = window.requestAnimationFrame(frame);
        return;
      }
      lastRunMs = nowMs;

      const snap = getCrashRoundSnapshot(id);
      const sMult = Math.max(1.0, snap.multiplier);

      if (snap.phase === 'flying' && multDisplayRef.current) {
        const nextMultText = `${sMult.toFixed(2)}×`;
        if (nextMultText !== lastMultText) {
          lastMultText = nextMultText;
          multDisplayRef.current.textContent = nextMultText;
        }
        if (isAviatorSpribe && aviatorGlowRef.current) {
          const tier = sMult >= 10 ? 3 : sMult >= 2 ? 2 : 1;
          if (tier !== lastGlowTier) {
            lastGlowTier = tier;
            aviatorGlowRef.current.style.background =
              tier === 3
                ? 'radial-gradient(ellipse 58% 64% at 50% 48%, rgba(192, 23, 180, 0.62) 0%, rgba(192, 23, 180, 0.24) 44%, transparent 74%)'
                : tier === 2
                ? 'radial-gradient(ellipse 58% 64% at 50% 48%, rgba(145, 62, 248, 0.58) 0%, rgba(124, 58, 237, 0.22) 44%, transparent 74%)'
                : 'radial-gradient(ellipse 58% 64% at 50% 48%, rgba(29, 155, 240, 0.56) 0%, rgba(14, 116, 214, 0.22) 44%, transparent 74%)';
          }
        }
      } else {
        lastGlowTier = -1;
      }

      if (flightSecRef.current) {
        const nextSecText =
          snap.phase === 'waiting' ? '0.0s' : `${Math.max(0, snap.elapsedFlightSec).toFixed(1)}s`;
        if (nextSecText !== lastSecText) {
          lastSecText = nextSecText;
          flightSecRef.current.textContent = nextSecText;
        }
      }

      if (snap.phase === 'waiting' && waitBarRef.current) {
        const pct = Math.max(0, Math.min(100, Math.round((1 - snap.waitProgress) * 100)));
        if (pct !== lastWaitPct) {
          lastWaitPct = pct;
          waitBarRef.current.style.width = `${pct}%`;
        }
      } else {
        lastWaitPct = -1;
      }

      if (animationEnabled && snap.phase === 'flying') {
        const fT = Math.max(0, snap.elapsedFlightSec ?? Math.log(sMult) / 0.14);
        const k = computeCrashStageKinematics(id, snap.phase, sMult, fT);

        if (yRailRef.current) {
          const yShift = (fT * 26) % 28;
          yRailRef.current.style.transform = `translate3d(0, ${(yShift - 28).toFixed(1)}px, 0)`;
        }
        if (xRailRef.current) {
          const xShift = (fT * 34) % 36;
          xRailRef.current.style.transform = `translate3d(${(-xShift).toFixed(1)}px, 0, 0)`;
        }

        const eX = Number(k.tailX.toFixed(2));
        const eY = Number(k.tailY.toFixed(2));
        const curveKey = `${eX}:${eY}`;
        if (curveKey !== lastCurveKey) {
          lastCurveKey = curveKey;
          if (isAviatorSpribe) {
            const oX = k.originX;
            const oY = k.originY;
            const cX = Number((oX + (eX - oX) * 0.56).toFixed(2));
            const cY = Number((oY - Math.max(0, (oY - eY) * 0.06)).toFixed(2));
            const curveD = `M ${oX} ${oY} Q ${cX} ${cY}, ${eX} ${eY}`;
            const sailD = `${curveD} L ${eX} ${oY} Z`;
            avSailRef.current?.setAttribute('d', sailD);
            if (avDropRef.current) {
              avDropRef.current.setAttribute('x1', String(eX));
              avDropRef.current.setAttribute('y1', String(eY));
              avDropRef.current.setAttribute('x2', String(eX));
              avDropRef.current.setAttribute('y2', String(oY));
            }
            avGlowRef.current?.setAttribute('d', curveD);
            avCoreRef.current?.setAttribute('d', curveD);
          } else if (id !== 'balloon' && id !== 'jetx3') {
            const cX = Number(((8 + eX) * 0.56).toFixed(2));
            const curveD = `M 8 86 Q ${cX} 85, ${eX} ${eY}`;
            othFillRef.current?.setAttribute('d', `${curveD} L ${eX} 86 Z`);
            othMainRef.current?.setAttribute('d', curveD);
            othGlowRef.current?.setAttribute('d', curveD);
          }
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [id, animationEnabled, isAviatorSpribe]);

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
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-85"
            style={{
              background:
                'repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.042) 0deg 8.5deg, transparent 8.5deg 18deg)',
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
            ref={aviatorGlowRef}
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none transition-[background] duration-500"
            style={{ background: aviatorCenterGlow }}
          />
          <div className="absolute left-2 top-3 bottom-7 w-2.5 overflow-hidden pointer-events-none flex flex-col items-center">
            <div
              ref={yRailRef}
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
              ref={xRailRef}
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

        {/* Ambient backdrop from each game's cover image blended into the real atmosphere */}
        <img
          src={bgImage}
          alt={game.title}
          decoding="async"
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${
            family === 'avionix-cockpit' || family === 'fighter-jet' ? 'opacity-28' : 'opacity-42'
          }`}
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
                    'conic-gradient(from 0deg, rgba(20,184,166,0.34) 0deg 32deg, transparent 32deg 360deg)',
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
              className="pointer-events-none absolute -top-8 left-[14%] w-32 h-56 bg-gradient-to-b from-white/20 via-emerald-300/5 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-8 right-[14%] w-32 h-56 bg-gradient-to-b from-amber-100/20 via-emerald-200/5 to-transparent"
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

  const avOriginX = kin.originX;
  const avOriginY = kin.originY;
  const avEndX = kin.tailX;
  const avEndY = kin.tailY;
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
                ref={avSailRef}
                d={`M ${avOriginX} ${avOriginY} Q ${avCtrlX} ${avCtrlY}, ${avEndX} ${avEndY} L ${avEndX} ${avOriginY} Z`}
                fill="url(#aviatorSailFill)"
              />
              <line
                ref={avDropRef}
                x1={avEndX}
                y1={avEndY}
                x2={avEndX}
                y2={avOriginY}
                stroke="url(#aviatorDropEdge)"
                strokeWidth="0.45"
              />
              <path
                ref={avGlowRef}
                d={`M ${avOriginX} ${avOriginY} Q ${avCtrlX} ${avCtrlY}, ${avEndX} ${avEndY}`}
                fill="none"
                stroke="#FF1E2D"
                strokeOpacity="0.34"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <path
                ref={avCoreRef}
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
                ref={othFillRef}
                d={`M 8 86 Q ${(8 + avEndX) * 0.56} 85, ${avEndX} ${avEndY} L ${avEndX} 86 Z`}
                fill={`url(#curveGrad-${id})`}
              />
              <path
                ref={othMainRef}
                d={`M 8 86 Q ${(8 + avEndX) * 0.56} 85, ${avEndX} ${avEndY}`}
                fill="none"
                stroke={curveStroke}
                strokeWidth="1.65"
                strokeLinecap="round"
              />
              <path
                ref={othGlowRef}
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
                  style={{ animation: 'aviatorSunburstSpin 1.35s linear infinite', willChange: 'transform' }}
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
                ref={waitBarRef}
                className="h-full rounded-full"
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
            ref={multDisplayRef}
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
      <div className="absolute bottom-2.5 right-3 z-30 inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-black/55 border border-white/10 pointer-events-none">
        <div className="flex items-center -space-x-2">
          {[
            '/images/avatars/avatar_1.jpg',
            '/images/avatars/avatar_2.jpg',
            '/images/avatars/avatar_3.jpg',
          ].map((src, idx) => (
            <img
              key={idx}
              src={src}
              alt=""
              width={20}
              height={20}
              loading="lazy"
              className="w-5 h-5 rounded-full object-cover ring-1 ring-black/80 shrink-0 bg-slate-800"
              aria-hidden="true"
            />
          ))}
        </div>
        <span className="text-xs font-semibold text-white tabular-nums leading-none">
          {Math.max(0, Math.round(onlinePlayerCount)).toLocaleString('en-US')}
        </span>
      </div>

      {/* Top-right subtle live flight timer & RTP readout */}
      <div className="absolute top-3 right-3.5 z-30 flex items-center gap-2 text-[10px] font-mono text-white/55 tabular-nums pointer-events-none">
        <span ref={flightSecRef}>
          {phase === 'waiting' ? '0.0s' : `${Math.max(0, flightT).toFixed(1)}s`}
        </span>
        <span className="text-white/25">·</span>
        <span>RTP {game.rtp}</span>
      </div>
    </div>
  );
}, (prev, next) => {
  if (
    prev.game.id !== next.game.id ||
    prev.customImageUrl !== next.customImageUrl ||
    prev.phase !== next.phase ||
    prev.animationEnabled !== next.animationEnabled ||
    prev.onlinePlayerCount !== next.onlinePlayerCount
  ) {
    return false;
  }
  if (prev.phase === 'crashed') {
    return prev.multiplier === next.multiplier;
  }
  if (prev.phase === 'waiting') {
    return prev.countdown === next.countdown;
  }
  // During active flight, DOM refs + Three.js animate directly at 60fps with zero React re-renders
  return true;
});

CrashVisualStage.displayName = 'CrashVisualStage';
