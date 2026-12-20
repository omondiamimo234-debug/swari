import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Camera, Radio } from 'lucide-react';
import { createLoopScheduler, createStudioWebGL } from './threeUtils';

export interface VirtualStadium3DProps {
  ballX: number; // 0..100 (left=home goal, right=away goal)
  ballY: number; // 0..100 (top..bottom pitch width)
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  homeColor?: string;
  awayColor?: string;
  minute: number;
  isPlaying: boolean;
  eventText: string;
  activePlayer?: string;
  heightClass?: string;
  showScorebug?: boolean;
}

const PITCH_W = 38; // x: -19 .. +19
const PITCH_D = 24; // z: -12 .. +12
const HALF_W = PITCH_W / 2;
const HALF_D = PITCH_D / 2;

const SKIN_TONES = [0x6f4328, 0x8d5524, 0x52311c, 0xc68642, 0xe0ac69, 0x462817, 0xa86b3c];
const HAIR_TONES = [0x111114, 0x1b1714, 0x2a1d14, 0x0d0d10];

interface ArticulatedPlayer {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  shadow: THREE.Mesh;
  team: 'home' | 'away' | 'ref';
  role: 'gk' | 'def' | 'mid' | 'fwd' | 'ref';
  anchorX: number;
  anchorZ: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  stridePhase: number;
  kickTimer: number;
  diveDir: number;
  diveTimer: number;
  seed: number;
}

function makePitchTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const ctx = c.getContext('2d')!;

  // 16 mowed turf stripes
  const stripeCount = 16;
  const sw = c.width / stripeCount;
  for (let i = 0; i < stripeCount; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#1b6d35' : '#155c2b';
    ctx.fillRect(i * sw, 0, sw + 1, c.height);
  }

  // Fine grass grain
  ctx.fillStyle = 'rgba(255,255,255,0.032)';
  for (let i = 0; i < 4200; i += 1) {
    const gx = (i * 197) % c.width;
    const gy = (i * 353) % c.height;
    ctx.fillRect(gx, gy, 2, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.045)';
  for (let i = 0; i < 3200; i += 1) {
    const gx = (i * 271 + 41) % c.width;
    const gy = (i * 419 + 19) % c.height;
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Subtle floodlight sheen across midfield
  const sheen = ctx.createRadialGradient(512, 320, 40, 512, 320, 540);
  sheen.addColorStop(0, 'rgba(187, 247, 208, 0.11)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, c.width, c.height);

  // Crisp FIFA pitch markings
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 4;

  const padX = 28;
  const padY = 24;
  const pw = c.width - padX * 2;
  const ph = c.height - padY * 2;
  const midX = c.width / 2;
  const midY = c.height / 2;

  // Outer touchlines & goal lines
  ctx.strokeRect(padX, padY, pw, ph);
  // Halfway line
  ctx.beginPath();
  ctx.moveTo(midX, padY);
  ctx.lineTo(midX, c.height - padY);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(midX, midY, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(midX, midY, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Left & right 18-yard boxes
  const boxW = 148;
  const boxH = 326;
  const boxY = midY - boxH / 2;
  ctx.strokeRect(padX, boxY, boxW, boxH);
  ctx.strokeRect(c.width - padX - boxW, boxY, boxW, boxH);

  // Left & right 6-yard boxes
  const sixW = 54;
  const sixH = 152;
  const sixY = midY - sixH / 2;
  ctx.strokeRect(padX, sixY, sixW, sixH);
  ctx.strokeRect(c.width - padX - sixW, sixY, sixW, sixH);

  // Penalty spots
  ctx.beginPath();
  ctx.arc(padX + 102, midY, 4.5, 0, Math.PI * 2);
  ctx.arc(c.width - padX - 102, midY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Penalty arcs
  ctx.beginPath();
  ctx.arc(padX + 102, midY, 72, -0.68, 0.68);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.width - padX - 102, midY, 72, Math.PI - 0.68, Math.PI + 0.68);
  ctx.stroke();

  // Corner arcs
  const cr = 18;
  ctx.beginPath();
  ctx.arc(padX, padY, cr, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.width - padX, padY, cr, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX, c.height - padY, cr, -Math.PI / 2, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.width - padX, c.height - padY, cr, Math.PI, Math.PI * 1.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeGoalNetTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.68)';
  ctx.lineWidth = 2;
  const step = 16;
  for (let x = 0; x <= 128; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let y = 0; y <= 128; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLedBoardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 96;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#042f2e');
  grad.addColorStop(0.25, '#065f46');
  grad.addColorStop(0.5, '#0f172a');
  grad.addColorStop(0.75, '#065f46');
  grad.addColorStop(1, '#042f2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 96);

  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 0, 1024, 7);
  ctx.fillRect(0, 89, 1024, 7);

  ctx.font = '900 36px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('SWARIBET VIRTUALS', 26, 49);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('★  LIVE 3D STADIUM  ★', 415, 49);
  ctx.fillStyle = '#34d399';
  ctx.fillText('M-PESA INSTANT', 785, 49);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2.5, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSoccerBallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0f172a';
  const spots: Array<[number, number, number]> = [
    [32, 32, 16],
    [96, 32, 16],
    [160, 32, 16],
    [224, 32, 16],
    [64, 88, 16],
    [128, 88, 16],
    [192, 88, 16],
    [0, 88, 16],
    [256, 88, 16],
  ];
  spots.forEach(([x, y, r]) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  });
  // Crisp emerald highlight seams
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(256, 64);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function buildGoalAssembly(
  side: -1 | 1,
  postMat: THREE.MeshStandardMaterial,
  netMat: THREE.MeshStandardMaterial
): { group: THREE.Group; backNet: THREE.Mesh } {
  const g = new THREE.Group();
  const goalW = 5.6; // spans Z: -2.8 .. +2.8
  const goalH = 2.35;
  const goalDepth = 1.85;
  const postR = 0.08;

  const postGeo = new THREE.CylinderGeometry(postR, postR, goalH, 10);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(0, goalH / 2, -goalW / 2);
  g.add(leftPost);

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(0, goalH / 2, goalW / 2);
  g.add(rightPost);

  const crossbarGeo = new THREE.CylinderGeometry(postR, postR, goalW + postR * 2, 10);
  const crossbar = new THREE.Mesh(crossbarGeo, postMat);
  crossbar.rotation.x = Math.PI / 2;
  crossbar.position.set(0, goalH, 0);
  g.add(crossbar);

  // Back frame stanchions
  const backDir = side; // -1 goes further negative X, +1 goes further positive X
  const stanchionGeo = new THREE.CylinderGeometry(0.05, 0.05, goalH + 0.35, 8);
  [-goalW / 2, goalW / 2].forEach((zPos) => {
    const st = new THREE.Mesh(stanchionGeo, postMat);
    st.position.set(backDir * goalDepth * 0.65, goalH * 0.48, zPos);
    st.rotation.z = backDir * 0.36;
    g.add(st);
  });

  // Back net (ripples on goal!)
  const backNetGeo = new THREE.PlaneGeometry(goalW, goalH, 8, 4);
  const backNet = new THREE.Mesh(backNetGeo, netMat);
  backNet.position.set(backDir * goalDepth, goalH / 2, 0);
  backNet.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
  g.add(backNet);

  // Top net
  const topNetGeo = new THREE.PlaneGeometry(goalDepth, goalW);
  const topNet = new THREE.Mesh(topNetGeo, netMat);
  topNet.rotation.x = -Math.PI / 2;
  topNet.position.set(backDir * (goalDepth / 2), goalH, 0);
  g.add(topNet);

  // Side nets
  const sideNetGeo = new THREE.PlaneGeometry(goalDepth, goalH);
  [-goalW / 2, goalW / 2].forEach((zPos) => {
    const sn = new THREE.Mesh(sideNetGeo, netMat);
    sn.position.set(backDir * (goalDepth / 2), goalH / 2, zPos);
    g.add(sn);
  });

  g.position.set(side * (HALF_W - 0.55), 0, 0);
  return { group: g, backNet };
}

function buildHumanPlayer3D(opts: {
  jerseyMat: THREE.MeshStandardMaterial;
  shortsMat: THREE.MeshStandardMaterial;
  sockMat: THREE.MeshStandardMaterial;
  skinColor: number;
  hairColor: number;
  shadowMat: THREE.MeshBasicMaterial;
  isGk?: boolean;
}): {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  shadow: THREE.Mesh;
} {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({
    color: opts.skinColor,
    roughness: 0.72,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: opts.hairColor,
    roughness: 0.88,
    metalness: 0.02,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: opts.isGk ? 0xf8fafc : 0x111827,
    roughness: 0.4,
    metalness: 0.25,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    roughness: 0.55,
  });

  // Ground contact shadow
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), opts.shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Athletic torso (jersey)
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.56, 10), opts.jerseyMat);
  chest.position.y = 1.16;
  chest.scale.set(1.12, 1, 0.74);
  chest.castShadow = true;
  body.add(chest);

  // Subtle shoulder ridge for realistic athletic silhouette
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 4, 8), opts.jerseyMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.position.y = 1.38;
  body.add(shoulders);

  // Pelvis / Shorts waist
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.20, 0.24, 10), opts.shortsMat);
  pelvis.position.y = 0.80;
  pelvis.scale.set(1.06, 1, 0.78);
  body.add(pelvis);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.11, 8), skinMat);
  neck.position.y = 1.49;
  body.add(neck);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), skinMat);
  head.position.y = 1.65;
  head.scale.set(0.92, 1.04, 0.96);
  head.castShadow = true;
  body.add(head);

  // Sculpted hair cap
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.position.set(0, 1.67, -0.015);
  hair.scale.set(0.95, 1.02, 0.98);
  body.add(hair);

  // Arms (pivoted at shoulder y = 1.38)
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.29, 1.38, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.22, 8), opts.jerseyMat);
    sleeve.position.y = -0.10;
    pivot.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.30, 8), skinMat);
    forearm.position.y = -0.34;
    pivot.add(forearm);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 6),
      opts.isGk ? gloveMat : skinMat
    );
    hand.position.y = -0.51;
    pivot.add(hand);

    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  body.add(leftArm, rightArm);

  // Legs (pivoted at hip y = 0.76)
  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.115, 0.76, 0);

    const shortsThigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.082, 0.24, 8),
      opts.shortsMat
    );
    shortsThigh.position.y = -0.11;
    pivot.add(shortsThigh);

    const knee = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.16, 8), skinMat);
    knee.position.y = -0.29;
    pivot.add(knee);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.052, 0.30, 8), opts.sockMat);
    sock.position.y = -0.51;
    pivot.add(sock);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.24), bootMat);
    boot.position.set(0, -0.69, 0.055);
    pivot.add(boot);

    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  body.add(leftLeg, rightLeg);

  return { root, body, leftLeg, rightLeg, leftArm, rightArm, shadow };
}

export const VirtualStadium3D: React.FC<VirtualStadium3DProps> = ({
  ballX,
  ballY,
  homeTeam,
  awayTeam,
  homeScore,
  awayScore,
  homeColor = '#10b981',
  awayColor = '#e11d48',
  minute,
  isPlaying,
  eventText,
  activePlayer,
  heightClass = 'h-64 sm:h-72 lg:h-80',
  showScorebug = true,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [camMode, setCamMode] = useState<'broadcast' | 'pitchside'>('broadcast');
  const [goalBanner, setGoalBanner] = useState<{ team: string; score: string } | null>(null);

  const stateRef = useRef({
    ballX,
    ballY,
    homeTeam,
    awayTeam,
    homeScore,
    awayScore,
    homeColor,
    awayColor,
    isPlaying,
    camMode,
    goalTriggerId: 0,
    goalTeam: 'home' as 'home' | 'away',
  });

  const prevScoresRef = useRef({ home: homeScore, away: awayScore });

  useEffect(() => {
    const prev = prevScoresRef.current;
    let triggered = false;
    let scorerSide: 'home' | 'away' = 'home';

    if (homeScore > prev.home) {
      triggered = true;
      scorerSide = 'home';
    } else if (awayScore > prev.away) {
      triggered = true;
      scorerSide = 'away';
    }
    prevScoresRef.current = { home: homeScore, away: awayScore };

    stateRef.current.ballX = ballX;
    stateRef.current.ballY = ballY;
    stateRef.current.homeTeam = homeTeam;
    stateRef.current.awayTeam = awayTeam;
    stateRef.current.homeScore = homeScore;
    stateRef.current.awayScore = awayScore;
    stateRef.current.homeColor = homeColor;
    stateRef.current.awayColor = awayColor;
    stateRef.current.isPlaying = isPlaying;
    stateRef.current.camMode = camMode;

    if (triggered) {
      stateRef.current.goalTriggerId += 1;
      stateRef.current.goalTeam = scorerSide;
      setGoalBanner({
        team: scorerSide === 'home' ? homeTeam : awayTeam,
        score: `${homeScore} - ${awayScore}`,
      });
      const t = window.setTimeout(() => setGoalBanner(null), 2600);
      return () => window.clearTimeout(t);
    }
  }, [
    ballX,
    ballY,
    homeTeam,
    awayTeam,
    homeScore,
    awayScore,
    homeColor,
    awayColor,
    isPlaying,
    camMode,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b14);
    scene.fog = new THREE.FogExp2(0x07101d, 0.0115);

    const handle = createStudioWebGL(container, scene, {
      alpha: false,
      exposure: 1.18,
      accentRimColor: 0x93c5fd,
    });
    if (!handle) return;

    const { renderer, isSoftwareGl } = handle;
    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      160
    );
    camera.position.set(0, 15.8, 22.5);
    camera.lookAt(0, 0.6, 0);

    // Extra overhead stadium floodlight sun for lush pitch lighting
    const floodlightMain = new THREE.DirectionalLight(0xf0f9ff, 1.65);
    floodlightMain.position.set(12, 26, 14);
    if (!isSoftwareGl) {
      floodlightMain.castShadow = true;
      floodlightMain.shadow.mapSize.set(1024, 1024);
      floodlightMain.shadow.camera.near = 4;
      floodlightMain.shadow.camera.far = 70;
      floodlightMain.shadow.camera.left = -24;
      floodlightMain.shadow.camera.right = 24;
      floodlightMain.shadow.camera.top = 18;
      floodlightMain.shadow.camera.bottom = -18;
    }
    scene.add(floodlightMain);

    // Stadium outer concrete floor / apron
    const apronMat = new THREE.MeshStandardMaterial({
      color: 0x0f1a24,
      roughness: 0.92,
      metalness: 0.05,
    });
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(92, 68), apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.04;
    scene.add(apron);

    // Technical green surround track
    const surroundMat = new THREE.MeshStandardMaterial({
      color: 0x0e3325,
      roughness: 0.88,
    });
    const surround = new THREE.Mesh(new THREE.PlaneGeometry(PITCH_W + 7.5, PITCH_D + 6.5), surroundMat);
    surround.rotation.x = -Math.PI / 2;
    surround.position.y = -0.015;
    scene.add(surround);

    // Striped Grass Pitch
    const pitchTex = makePitchTexture();
    const pitchMat = new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.85,
      metalness: 0.02,
    });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(PITCH_W, PITCH_D), pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.receiveShadow = true;
    scene.add(pitch);

    // 3D Goalposts + Nets
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.35,
    });
    const netTex = makeGoalNetTexture();
    const netMat = new THREE.MeshStandardMaterial({
      map: netTex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      roughness: 0.7,
    });
    const leftGoal = buildGoalAssembly(-1, postMat, netMat);
    const rightGoal = buildGoalAssembly(1, postMat, netMat);
    scene.add(leftGoal.group, rightGoal.group);

    // Glowing LED Perimeter Advertising Boards
    const ledTex = makeLedBoardTexture();
    const ledMat = new THREE.MeshStandardMaterial({
      map: ledTex,
      emissive: new THREE.Color(0x064e3b),
      emissiveMap: ledTex,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    });
    const northLed = new THREE.Mesh(new THREE.BoxGeometry(PITCH_W + 4.2, 0.95, 0.25), ledMat);
    northLed.position.set(0, 0.48, -HALF_D - 2.1);
    scene.add(northLed);

    const westLed = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.95, PITCH_D + 4.2), ledMat);
    westLed.position.set(-HALF_W - 2.2, 0.48, 0);
    scene.add(westLed);

    const eastLed = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.95, PITCH_D + 4.2), ledMat);
    eastLed.position.set(HALF_W + 2.2, 0.48, 0);
    scene.add(eastLed);

    // Tiered Stadium Grandstands (North, West, East)
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x162030,
      roughness: 0.9,
      metalness: 0.08,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.65,
      metalness: 0.3,
    });

    // North main grandstand (4 stepped tiers)
    for (let t = 0; t < 4; t += 1) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(50, 1.35, 2.5), concreteMat);
      step.position.set(0, 0.85 + t * 1.25, -HALF_D - 4.3 - t * 2.2);
      scene.add(step);
    }
    // North cantilever roof
    const northRoof = new THREE.Mesh(new THREE.BoxGeometry(52, 0.45, 9.5), roofMat);
    northRoof.position.set(0, 9.6, -HALF_D - 8.2);
    northRoof.rotation.x = 0.08;
    scene.add(northRoof);

    // Behind-goal stands (West & East)
    [-1, 1].forEach((side) => {
      for (let t = 0; t < 3; t += 1) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.25, 32), concreteMat);
        step.position.set(side * (HALF_W + 4.4 + t * 2.1), 0.75 + t * 1.2, 0);
        scene.add(step);
      }
    });

    // 4 Corner Floodlight Towers
    const mastMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.5,
      metalness: 0.7,
    });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const cornerCoords: Array<[number, number]> = [
      [-HALF_W - 4.5, -HALF_D - 4.5],
      [HALF_W + 4.5, -HALF_D - 4.5],
      [-HALF_W - 4.5, HALF_D + 3.5],
      [HALF_W + 4.5, HALF_D + 3.5],
    ];
    cornerCoords.forEach(([fx, fz]) => {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 17, 8), mastMat);
      mast.position.set(fx, 8.5, fz);
      scene.add(mast);

      const lampRack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.25, 0.45), lampMat);
      lampRack.position.set(fx, 16.8, fz);
      lampRack.lookAt(0, 0, 0);
      scene.add(lampRack);
    });

    // 320 Animated Cheering Spectators (InstancedMesh: torsos + heads = 2 draw calls total!)
    const crowdSpecs: Array<{
      x: number;
      y: number;
      z: number;
      phase: number;
      color: THREE.Color;
    }> = [];
    const fanPalette = [
      0x10b981, 0x059669, 0xf8fafc, 0xe11d48, 0xf59e0b, 0x38bdf8, 0x94a3b8, 0x1e293b,
    ];
    // North stand fans
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 44; col += 1) {
        const x = -22.5 + col * 1.05 + ((row * 17 + col * 7) % 5) * 0.08;
        const z = -HALF_D - 3.9 - row * 2.2;
        const y = 1.65 + row * 1.25;
        const hex = fanPalette[(row * 31 + col * 13) % fanPalette.length];
        crowdSpecs.push({
          x,
          y,
          z,
          phase: (row * 1.3 + col * 0.65) % (Math.PI * 2),
          color: new THREE.Color(hex),
        });
      }
    }
    // West & East behind-goal fans
    [-1, 1].forEach((side, sIdx) => {
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 24; col += 1) {
          const z = -13.2 + col * 1.15;
          const x = side * (HALF_W + 4.1 + row * 2.1);
          const y = 1.55 + row * 1.2;
          const hex = fanPalette[(sIdx * 19 + row * 23 + col * 11) % fanPalette.length];
          crowdSpecs.push({
            x,
            y,
            z,
            phase: (sIdx * 2.1 + row * 1.7 + col * 0.5) % (Math.PI * 2),
            color: new THREE.Color(hex),
          });
        }
      }
    });

    const fanCount = crowdSpecs.length;
    const fanTorsoGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.62, 6);
    const fanHeadGeo = new THREE.SphereGeometry(0.16, 6, 5);
    const fanTorsoMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.04 });
    const fanHeadMat = new THREE.MeshStandardMaterial({
      color: 0xb6865c,
      roughness: 0.8,
    });
    const fanTorsos = new THREE.InstancedMesh(fanTorsoGeo, fanTorsoMat, fanCount);
    const fanHeads = new THREE.InstancedMesh(fanHeadGeo, fanHeadMat, fanCount);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < fanCount; i += 1) {
      const f = crowdSpecs[i];
      dummy.position.set(f.x, f.y, f.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fanTorsos.setMatrixAt(i, dummy.matrix);
      fanTorsos.setColorAt(i, f.color);

      dummy.position.set(f.x, f.y + 0.45, f.z);
      dummy.updateMatrix();
      fanHeads.setMatrixAt(i, dummy.matrix);
    }
    fanTorsos.instanceMatrix.needsUpdate = true;
    if (fanTorsos.instanceColor) fanTorsos.instanceColor.needsUpdate = true;
    fanHeads.instanceMatrix.needsUpdate = true;
    scene.add(fanTorsos, fanHeads);

    // Team Kit Shared Materials
    const homeJerseyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(stateRef.current.homeColor),
      roughness: 0.65,
      metalness: 0.06,
    });
    const homeShortsMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
    const homeSockMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(stateRef.current.homeColor),
      roughness: 0.75,
    });

    const awayJerseyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(stateRef.current.awayColor),
      roughness: 0.65,
      metalness: 0.06,
    });
    const awayShortsMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72 });
    const awaySockMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(stateRef.current.awayColor),
      roughness: 0.75,
    });

    const gkHomeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
    const gkAwayMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.6 });
    const refJerseyMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7 });
    const refShortsMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.75 });

    const shadowTex = makeContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });

    // 15 Real Articulated Human Players (7 Home + 7 Away + 1 Referee)
    const rosterBlueprint: Array<{
      team: 'home' | 'away' | 'ref';
      role: 'gk' | 'def' | 'mid' | 'fwd' | 'ref';
      ax: number;
      az: number;
    }> = [
      // Home (attacks Left -> Right)
      { team: 'home', role: 'gk', ax: -17.4, az: 0 },
      { team: 'home', role: 'def', ax: -10.5, az: -6.2 },
      { team: 'home', role: 'def', ax: -11.4, az: 0.8 },
      { team: 'home', role: 'def', ax: -10.2, az: 6.4 },
      { team: 'home', role: 'mid', ax: -3.2, az: -3.2 },
      { team: 'home', role: 'mid', ax: 1.5, az: 5.8 },
      { team: 'home', role: 'fwd', ax: 6.2, az: -0.6 },
      // Away (attacks Right -> Left)
      { team: 'away', role: 'gk', ax: 17.4, az: 0 },
      { team: 'away', role: 'def', ax: 10.5, az: 6.2 },
      { team: 'away', role: 'def', ax: 11.4, az: -0.8 },
      { team: 'away', role: 'def', ax: 10.2, az: -6.4 },
      { team: 'away', role: 'mid', ax: 3.2, az: 3.2 },
      { team: 'away', role: 'mid', ax: -1.5, az: -5.8 },
      { team: 'away', role: 'fwd', ax: -6.2, az: 0.6 },
      // Referee
      { team: 'ref', role: 'ref', ax: 0, az: -4.8 },
    ];

    const players: ArticulatedPlayer[] = rosterBlueprint.map((bp, idx) => {
      const isGk = bp.role === 'gk';
      const jerseyMat =
        bp.team === 'ref'
          ? refJerseyMat
          : isGk
          ? bp.team === 'home'
            ? gkHomeMat
            : gkAwayMat
          : bp.team === 'home'
          ? homeJerseyMat
          : awayJerseyMat;
      const shortsMat =
        bp.team === 'ref' ? refShortsMat : bp.team === 'home' ? homeShortsMat : awayShortsMat;
      const sockMat =
        bp.team === 'ref' ? refShortsMat : bp.team === 'home' ? homeSockMat : awaySockMat;

      const built = buildHumanPlayer3D({
        jerseyMat,
        shortsMat,
        sockMat,
        skinColor: SKIN_TONES[(idx * 3 + 1) % SKIN_TONES.length],
        hairColor: HAIR_TONES[idx % HAIR_TONES.length],
        shadowMat,
        isGk,
      });
      built.root.position.set(bp.ax, 0, bp.az);
      scene.add(built.root);

      return {
        ...built,
        team: bp.team,
        role: bp.role,
        anchorX: bp.ax,
        anchorZ: bp.az,
        x: bp.ax,
        z: bp.az,
        vx: 0,
        vz: 0,
        facing: bp.team === 'home' ? Math.PI / 2 : -Math.PI / 2,
        stridePhase: idx * 1.1,
        kickTimer: 0,
        diveDir: 0,
        diveTimer: 0,
        seed: idx * 1.73 + 0.5,
      };
    });

    // Realistic Stitched Match Football + Dynamic Air Shadow
    const ballTex = makeSoccerBallTexture();
    const ballMat = new THREE.MeshStandardMaterial({
      map: ballTex,
      roughness: 0.35,
      metalness: 0.08,
    });
    const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), ballMat);
    ballMesh.castShadow = true;
    ballMesh.position.set(0, 0.32, 0);
    scene.add(ballMesh);

    const ballShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), shadowMat);
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.set(0, 0.035, 0);
    scene.add(ballShadow);

    // Ball Flight & Celebration Simulation State (zero allocations inside render loop)
    const mapX = (pct: number) => ((Math.max(4, Math.min(96, pct)) - 50) / 50) * (HALF_W - 0.8);
    const mapZ = (pct: number) => ((Math.max(6, Math.min(94, pct)) - 50) / 50) * (HALF_D - 0.9);

    let bx = mapX(stateRef.current.ballX);
    let bz = mapZ(stateRef.current.ballY);
    let by = 0.32;
    let startBx = bx;
    let startBz = bz;
    let targetBx = bx;
    let targetBz = bz;
    let passProgress = 1;
    let passArcHeight = 0.8;
    let lastRawBallX = stateRef.current.ballX;
    let lastRawBallY = stateRef.current.ballY;

    let lastGoalTriggerId = stateRef.current.goalTriggerId;
    let celebrationTimer = 0;
    let celebrationTeam: 'home' | 'away' = 'home';
    let netRippleSide: 'home' | 'away' | null = null;
    let netRippleTimer = 0;

    const camPosTarget = new THREE.Vector3(0, 15.8, 22.5);
    const camLookCurrent = new THREE.Vector3(0, 0.6, 0);
    const camLookTarget = new THREE.Vector3(0, 0.6, 0);

    let lastTime = performance.now();
    let elapsed = 0;
    const scheduler = createLoopScheduler(renderer, isSoftwareGl);

    const animate = () => {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const st = stateRef.current;

      // Sync kit colors dynamically if fixture changes
      homeJerseyMat.color.set(st.homeColor);
      homeSockMat.color.set(st.homeColor);
      awayJerseyMat.color.set(st.awayColor);
      awaySockMat.color.set(st.awayColor);

      // Detect new ball target -> fire parabolic pass / shot
      if (st.ballX !== lastRawBallX || st.ballY !== lastRawBallY) {
        lastRawBallX = st.ballX;
        lastRawBallY = st.ballY;
        startBx = bx;
        startBz = bz;
        targetBx = mapX(st.ballX);
        targetBz = mapZ(st.ballY);
        const dist = Math.hypot(targetBx - startBx, targetBz - startBz);
        passProgress = 0;
        passArcHeight = Math.min(3.6, Math.max(0.28, dist * 0.14));

        // Trigger kicking motion on closest outfield player to ball start
        let kicker: ArticulatedPlayer | null = null;
        let bestD = 999;
        for (let i = 0; i < players.length; i += 1) {
          const p = players[i];
          if (p.team === 'ref') continue;
          const d = Math.hypot(p.x - startBx, p.z - startBz);
          if (d < bestD) {
            bestD = d;
            kicker = p;
          }
        }
        if (kicker) kicker.kickTimer = 0.36;

        // Trigger goalkeeper dive if shot heads near goal mouth
        if (targetBx > HALF_W - 4.2) {
          const awayGk = players[7];
          awayGk.diveTimer = 0.72;
          awayGk.diveDir = targetBz >= awayGk.z ? 1 : -1;
        } else if (targetBx < -HALF_W + 4.2) {
          const homeGk = players[0];
          homeGk.diveTimer = 0.72;
          homeGk.diveDir = targetBz >= homeGk.z ? 1 : -1;
        }
      }

      // Detect goal celebration trigger
      if (st.goalTriggerId !== lastGoalTriggerId) {
        lastGoalTriggerId = st.goalTriggerId;
        celebrationTimer = 2.65;
        celebrationTeam = st.goalTeam;
        netRippleSide = st.goalTeam;
        netRippleTimer = 1.4;
        // Put ball right inside the net
        startBx = bx;
        startBz = bz;
        targetBx = st.goalTeam === 'home' ? HALF_W - 0.1 : -HALF_W + 0.1;
        targetBz = (Math.random() - 0.5) * 3.4;
        passProgress = 0;
        passArcHeight = 1.65;
      }

      if (celebrationTimer > 0) celebrationTimer = Math.max(0, celebrationTimer - dt);
      if (netRippleTimer > 0) netRippleTimer = Math.max(0, netRippleTimer - dt);

      // Advance ball along parabolic arc + realistic rolling spin
      const prevBx = bx;
      const prevBz = bz;
      if (passProgress < 1) {
        passProgress = Math.min(1, passProgress + dt * (st.isPlaying ? 1.75 : 1.15));
        const ease = 1 - Math.pow(1 - passProgress, 2.2);
        bx = startBx + (targetBx - startBx) * ease;
        bz = startBz + (targetBz - startBz) * ease;
        const arc = Math.sin(passProgress * Math.PI);
        by = 0.32 + arc * passArcHeight;
      } else {
        // Gentle live dribble weave while waiting for next tick
        if (st.isPlaying && celebrationTimer <= 0) {
          bx += Math.sin(elapsed * 2.4) * dt * 0.45;
          bz += Math.cos(elapsed * 1.9) * dt * 0.35;
        }
        by = 0.32;
      }

      const bvx = (bx - prevBx) / dt;
      const bvz = (bz - prevBz) / dt;
      ballMesh.position.set(bx, by, bz);
      ballMesh.rotation.z -= bvx * dt * 2.1;
      ballMesh.rotation.x += bvz * dt * 2.1;
      ballShadow.position.set(bx, 0.035, bz);
      const shadowScale = Math.max(0.45, 1 - (by - 0.32) * 0.16);
      ballShadow.scale.set(shadowScale, shadowScale, 1);

      // Rippling Goal Net & Gold LED Flash on Goal
      if (netRippleTimer > 0 && netRippleSide) {
        const net = netRippleSide === 'home' ? rightGoal.backNet : leftGoal.backNet;
        const amp = (netRippleTimer / 1.4) * 0.38;
        net.position.x =
          (netRippleSide === 'home' ? 1 : -1) * (1.85 + Math.sin(elapsed * 24) * amp);
      } else {
        rightGoal.backNet.position.x = 1.85;
        leftGoal.backNet.position.x = -1.85;
      }

      ledTex.offset.x = (ledTex.offset.x + dt * (celebrationTimer > 0 ? 0.55 : 0.08)) % 1;
      if (celebrationTimer > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 16);
        ledMat.emissive.setHex(pulse > 0.5 ? 0xf59e0b : 0x10b981);
        ledMat.emissiveIntensity = 1.45;
      } else {
        ledMat.emissive.setHex(0x064e3b);
        ledMat.emissiveIntensity = 0.85;
      }

      // Find closest Home & Away outfield players to the ball for realistic carrier/presser duels
      let closestHomeIdx = 6;
      let closestAwayIdx = 13;
      let bestHomeD = 999;
      let bestAwayD = 999;
      for (let i = 0; i < players.length; i += 1) {
        const p = players[i];
        if (p.role === 'gk' || p.role === 'ref') continue;
        const d = Math.hypot(p.x - bx, p.z - bz);
        if (p.team === 'home' && d < bestHomeD) {
          bestHomeD = d;
          closestHomeIdx = i;
        } else if (p.team === 'away' && d < bestAwayD) {
          bestAwayD = d;
          closestAwayIdx = i;
        }
      }

      // Update all 15 Real Articulated Human Players
      const ballNormX = bx / HALF_W; // -1..+1
      const ballNormZ = bz / HALF_D; // -1..+1

      for (let i = 0; i < players.length; i += 1) {
        const p = players[i];
        let goalX = p.anchorX;
        let goalZ = p.anchorZ;
        let maxSpeed = st.isPlaying ? 6.6 : 2.2;

        if (celebrationTimer > 0) {
          // Goal celebration choreography!
          if (p.team === celebrationTeam && (i === closestHomeIdx || i === closestAwayIdx || p.role === 'fwd')) {
            goalX = celebrationTeam === 'home' ? HALF_W - 4.2 : -HALF_W + 4.2;
            goalZ = -HALF_D + 3.0;
            maxSpeed = 7.4;
          } else if (p.team === celebrationTeam && p.role === 'mid') {
            goalX = (celebrationTeam === 'home' ? HALF_W - 6.0 : -HALF_W + 6.0) + (i % 2 ? 1.4 : -1.4);
            goalZ = -HALF_D + 4.8;
            maxSpeed = 6.2;
          } else {
            goalX = p.x;
            goalZ = p.z;
            maxSpeed = 0.8;
          }
        } else if (p.role === 'gk') {
          const gkHome = p.team === 'home';
          goalX = gkHome ? -HALF_W + 1.45 + Math.max(0, ballNormX + 0.5) * 1.1 : HALF_W - 1.45 - Math.max(0, 0.5 - ballNormX) * 1.1;
          goalZ = Math.max(-2.6, Math.min(2.6, bz * 0.42));
          maxSpeed = 5.4;
        } else if (p.role === 'ref') {
          goalX = Math.max(-13, Math.min(13, bx * 0.72));
          goalZ = Math.max(-9, Math.min(9, bz * 0.65 + (bz > 0 ? -4.2 : 4.2)));
          maxSpeed = 5.2;
        } else if (i === closestHomeIdx || i === closestAwayIdx) {
          // Active ball carrier & closing defender duel
          const isHome = p.team === 'home';
          const isCarrier = (isHome && bx >= -2) || (!isHome && bx < -2);
          const offset = isCarrier ? (isHome ? -0.55 : 0.55) : isHome ? -1.45 : 1.45;
          goalX = Math.max(-HALF_W + 1.2, Math.min(HALF_W - 1.2, bx + offset));
          goalZ = Math.max(-HALF_D + 1.2, Math.min(HALF_D - 1.2, bz + (isCarrier ? 0 : 0.9)));
          maxSpeed = 8.4;
        } else {
          // Organic tactical team shape shift + off-ball runs
          const shiftX = ballNormX * (p.role === 'def' ? 5.2 : p.role === 'mid' ? 7.6 : 8.5);
          const shiftZ = ballNormZ * 3.8;
          const runWaveX = Math.sin(elapsed * 1.45 + p.seed) * 1.85;
          const runWaveZ = Math.cos(elapsed * 1.15 + p.seed * 1.3) * 1.65;
          goalX = Math.max(-HALF_W + 2.0, Math.min(HALF_W - 2.0, p.anchorX + shiftX + runWaveX));
          goalZ = Math.max(-HALF_D + 1.4, Math.min(HALF_D - 1.4, p.anchorZ + shiftZ + runWaveZ));
          maxSpeed = 6.2;
        }

        // Smooth velocity steering
        const dx = goalX - p.x;
        const dz = goalZ - p.z;
        const dist = Math.hypot(dx, dz);
        let targetVx = 0;
        let targetVz = 0;
        if (dist > 0.15) {
          const spd = Math.min(maxSpeed, dist * 3.1);
          targetVx = (dx / dist) * spd;
          targetVz = (dz / dist) * spd;
        }

        const accel = Math.min(1, dt * 6.5);
        p.vx += (targetVx - p.vx) * accel;
        p.vz += (targetVz - p.vz) * accel;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.root.position.set(p.x, 0, p.z);

        const speed = Math.hypot(p.vx, p.vz);

        // Smooth body facing toward velocity (or toward the ball when stationary)
        let desiredFacing = p.facing;
        if (speed > 0.6) {
          desiredFacing = Math.atan2(p.vx, p.vz);
        } else {
          desiredFacing = Math.atan2(bx - p.x, bz - p.z);
        }
        let angleDiff = desiredFacing - p.facing;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        p.facing += angleDiff * Math.min(1, dt * 10);
        p.root.rotation.y = p.facing;

        // Biomechanical running stride, kicking, goalkeeper dive, and goal celebration!
        if (p.kickTimer > 0) p.kickTimer = Math.max(0, p.kickTimer - dt);
        if (p.diveTimer > 0) p.diveTimer = Math.max(0, p.diveTimer - dt);

        if (p.role === 'gk' && p.diveTimer > 0) {
          const diveArc = Math.sin((p.diveTimer / 0.72) * Math.PI);
          p.body.rotation.z = p.diveDir * diveArc * 1.18;
          p.body.position.y = diveArc * 0.55;
          p.leftArm.rotation.x = -2.4 * diveArc;
          p.rightArm.rotation.x = -2.4 * diveArc;
        } else {
          p.body.rotation.z *= 0.85;
          if (speed > 0.35) {
            p.stridePhase += dt * (4.2 + speed * 1.55);
            const swing = Math.min(0.95, speed * 0.13);
            const s = Math.sin(p.stridePhase);
            p.leftLeg.rotation.x = s * swing;
            p.rightLeg.rotation.x = -s * swing;
            p.leftArm.rotation.x = -s * swing * 0.85;
            p.rightArm.rotation.x = s * swing * 0.85;
            p.body.position.y = Math.abs(Math.cos(p.stridePhase)) * 0.08;
            p.body.rotation.x = Math.min(0.24, speed * 0.028);
          } else {
            p.leftLeg.rotation.x *= 0.84;
            p.rightLeg.rotation.x *= 0.84;
            p.leftArm.rotation.x *= 0.84;
            p.rightArm.rotation.x *= 0.84;
            p.body.position.y = Math.sin(elapsed * 2.5 + p.seed) * 0.02;
            p.body.rotation.x *= 0.84;
          }

          // Kick follow-through
          if (p.kickTimer > 0) {
            const k = Math.sin((p.kickTimer / 0.36) * Math.PI);
            p.rightLeg.rotation.x = -1.25 * k;
            p.leftArm.rotation.x = 0.7 * k;
          }

          // Arms raised in triumph during goal celebration!
          if (celebrationTimer > 0 && p.team === celebrationTeam && p.role !== 'gk') {
            p.leftArm.rotation.x = -2.65 + Math.sin(elapsed * 12 + p.seed) * 0.25;
            p.rightArm.rotation.x = -2.65 + Math.cos(elapsed * 12 + p.seed) * 0.25;
            p.leftArm.rotation.z = -0.35;
            p.rightArm.rotation.z = 0.35;
            p.body.position.y = Math.abs(Math.sin(elapsed * 9 + p.seed)) * 0.28;
          } else {
            p.leftArm.rotation.z = 0;
            p.rightArm.rotation.z = 0;
          }
        }
      }

      // Animate Cheering Crowd Spectators (subtle ambient sway; big jump during goals!)
      const crowdJump = celebrationTimer > 0 ? 0.34 : 0.05;
      const crowdFreq = celebrationTimer > 0 ? 11.5 : 2.6;
      for (let i = 0; i < fanCount; i += 1) {
        const f = crowdSpecs[i];
        const hop = Math.abs(Math.sin(elapsed * crowdFreq + f.phase)) * crowdJump;
        dummy.position.set(f.x, f.y + hop, f.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        fanTorsos.setMatrixAt(i, dummy.matrix);

        dummy.position.set(f.x, f.y + 0.45 + hop, f.z);
        dummy.updateMatrix();
        fanHeads.setMatrixAt(i, dummy.matrix);
      }
      fanTorsos.instanceMatrix.needsUpdate = true;
      fanHeads.instanceMatrix.needsUpdate = true;

      // Dynamic Broadcast TV Camera vs Low Pitchside Action Camera
      if (celebrationTimer > 0) {
        const scorerX = celebrationTeam === 'home' ? HALF_W - 4.2 : -HALF_W + 4.2;
        const scorerZ = -HALF_D + 3.0;
        camPosTarget.set(scorerX * 0.78, 6.2, scorerZ + 11.5);
        camLookTarget.set(scorerX, 1.4, scorerZ);
      } else if (st.camMode === 'pitchside') {
        camPosTarget.set(bx * 0.72, 4.4, HALF_D + 5.2 + bz * 0.18);
        camLookTarget.set(bx * 0.9, 1.1, bz * 0.78);
      } else {
        const boxZoom = Math.abs(bx) > 11.5 ? 2.2 : 0;
        camPosTarget.set(bx * 0.56, 15.2 - boxZoom * 0.75, 22.0 - boxZoom + bz * 0.22);
        camLookTarget.set(bx * 0.64, 0.5, bz * 0.45);
      }

      const camLerp = Math.min(1, dt * 3.6);
      camera.position.lerp(camPosTarget, camLerp);
      camLookCurrent.lerp(camLookTarget, camLerp);
      camera.lookAt(camLookCurrent);

      renderer.render(scene, camera);
      scheduler.schedule(animate);
    };

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    ro.observe(container);

    animate();

    return () => {
      scheduler.cancel();
      ro.disconnect();
      handle.dispose();
    };
  }, []);

  return (
    <div
      className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-emerald-500/35 bg-[#060B14] select-none`}
    >
      {/* Real 3D WebGL Stadium Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Solid TV Broadcast Scorebug (no backdrop-blur over WebGL) */}
      {showScorebug && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-10 flex items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-lg overflow-hidden border border-slate-700 bg-[#0B1220] shadow-lg text-[11px] sm:text-xs font-bold">
            <span className="px-2 py-1 bg-rose-600 text-white font-mono inline-flex items-center gap-1">
              <Radio className="w-3 h-3 animate-pulse" />
              {minute}&apos;
            </span>
            <span className="px-2 py-1 text-white flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: homeColor }}
              />
              <span className="max-w-[90px] sm:max-w-[140px] truncate">{homeTeam}</span>
            </span>
            <span className="px-2.5 py-1 bg-[#111C2E] text-emerald-400 font-mono font-black tabular-nums border-x border-slate-700">
              {homeScore} - {awayScore}
            </span>
            <span className="px-2 py-1 text-white flex items-center gap-1.5">
              <span className="max-w-[90px] sm:max-w-[140px] truncate">{awayTeam}</span>
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: awayColor }}
              />
            </span>
          </div>

          <button
            type="button"
            onClick={() => setCamMode((m) => (m === 'broadcast' ? 'pitchside' : 'broadcast'))}
            className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0B1220] hover:bg-[#142034] border border-slate-700 text-[10px] sm:text-[11px] font-semibold text-slate-200 cursor-pointer shadow-lg"
          >
            <Camera className="w-3.5 h-3.5 text-emerald-400" />
            <span>{camMode === 'broadcast' ? 'TV Cam' : 'Pitchside'}</span>
          </button>
        </div>
      )}

      {/* Goal Broadcast Celebration Banner */}
      {goalBanner && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-20 flex justify-center px-4">
          <div className="px-6 py-2.5 rounded-xl bg-[#0B1220] border-2 border-amber-400 shadow-[0_0_32px_rgba(245,158,11,0.55)] text-center animate-win-pop">
            <div className="text-[10px] font-black tracking-[0.26em] text-amber-300 uppercase">
              GOAL · LIVE 3D REPLAY
            </div>
            <div className="text-lg sm:text-2xl font-black text-white leading-tight mt-0.5">
              {goalBanner.team} <span className="text-emerald-400 font-mono">{goalBanner.score}</span>
            </div>
          </div>
        </div>
      )}

      {/* Live Commentary & Player Action Ticker */}
      <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 z-10 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#0B1220]/95 border border-emerald-500/30 text-[11px] text-slate-100 shadow-lg">
        <div className="flex items-center gap-2 min-w-0">
          {activePlayer && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-mono text-[10px] font-bold shrink-0">
              {activePlayer}
            </span>
          )}
          <span className="truncate font-medium text-emerald-200">{eventText}</span>
        </div>
        <span className="text-[10px] font-mono font-bold text-amber-300 shrink-0">
          {isPlaying ? 'HD 3D LIVE' : 'STANDBY'}
        </span>
      </div>
    </div>
  );
};
