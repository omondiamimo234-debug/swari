import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  CrashRoundPhase,
  computeCrashStageKinematics,
  getCrashRoundSnapshot,
} from '../../../utils/crashScheduleEngine';
import { createCrashModel3D } from './crashModels3D';
import { createLoopScheduler, createStudioWebGL } from './threeUtils';

interface CrashStage3DCanvasProps {
  gameId: string;
  accentColor: string;
  phase: CrashRoundPhase;
  multiplier: number;
  craftX: number; // 0..100 (% from left)
  craftY: number; // 0..100 (% from top)
  pitchDeg: number;
}

const PARTICLE_COUNT = 24;
const _dummyObj = new THREE.Object3D();

export const CrashStage3DCanvas: React.FC<CrashStage3DCanvasProps> = React.memo(({
  gameId,
  accentColor,
  phase,
  multiplier,
  craftX,
  craftY,
  pitchDeg,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Fallback props ref (live 60fps loop samples getCrashRoundSnapshot directly for zero React-lag)
  const fallbackRef = useRef({
    phase,
    multiplier,
    craftX,
    craftY,
    pitchDeg,
  });
  fallbackRef.current = { phase, multiplier, craftX, craftY, pitchDeg };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    camera.position.set(0, 0, 10.5);
    camera.lookAt(0, 0, 0);

    const accentHex = new THREE.Color(accentColor || '#E50914').getHex();
    const studio = createStudioWebGL(container, scene, {
      alpha: true,
      exposure: 1.18,
      accentRimColor: accentHex,
    });
    if (!studio) return;

    const { renderer, isSoftwareGl, isConstrained, dispose } = studio;
    const maxAniso = isConstrained ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());

    // Build dedicated 3D composite vehicle/character model
    const model = createCrashModel3D(gameId, accentColor, maxAniso);
    const pivot = new THREE.Group();
    pivot.add(model.group);
    scene.add(pivot);

    // Real-time 3D exhaust / magic trail sparks (InstancedMesh — single draw call!)
    const particleGeo = new THREE.SphereGeometry(0.075, 6, 6);
    const particleMat = new THREE.MeshBasicMaterial({
      color: gameId === 'aviator' ? 0xff3b47 : accentHex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const trailMesh = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
    trailMesh.frustumCulled = false;
    scene.add(trailMesh);

    const pX = new Float32Array(PARTICLE_COUNT);
    const pY = new Float32Array(PARTICLE_COUNT);
    const pZ = new Float32Array(PARTICLE_COUNT);
    const pVX = new Float32Array(PARTICLE_COUNT);
    const pVY = new Float32Array(PARTICLE_COUNT);
    const pLife = new Float32Array(PARTICLE_COUNT);
    const pParked = new Uint8Array(PARTICLE_COUNT);
    let spawnCursor = 0;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      pLife[i] = 0;
      pParked[i] = 1;
      _dummyObj.position.set(0, -100, 0);
      _dummyObj.scale.setScalar(0.0001);
      _dummyObj.updateMatrix();
      trailMesh.setMatrixAt(i, _dummyObj.matrix);
    }
    trailMesh.instanceMatrix.needsUpdate = true;

    // Smoothly damped world position & rotation
    let smoothX = -4.2;
    let smoothY = -2.4;
    let smoothPitch = 0.1;
    let smoothRoll = 0.24;
    let prevPhase: CrashRoundPhase = fallbackRef.current.phase;
    let lastTime = performance.now();
    let elapsed = 0;
    let frameCounter = 0;

    // Cache visible frustum dimensions at z = 0 so (craftX%, craftY%) maps 1:1 with the 2D curve
    const vFovTan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    let visibleH = 2 * vFovTan * camera.position.z;
    let visibleW = visibleH * camera.aspect;

    // Pre-warm shaders on GPU
    if (!isSoftwareGl && !isConstrained) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      visibleH = 2 * vFovTan * camera.position.z;
      visibleW = visibleH * camera.aspect;
      renderer.setSize(w, h, false);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const loop = createLoopScheduler(renderer, isSoftwareGl, isConstrained);

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;
      frameCounter += 1;

      const snap = getCrashRoundSnapshot(gameId);
      const kin = computeCrashStageKinematics(
        gameId,
        snap.phase,
        snap.multiplier,
        snap.elapsedFlightSec
      );
      const curPhase = snap.phase;
      const curMult = Math.max(1.0, snap.multiplier);

      const isBalloon = gameId === 'balloon';
      const targetWorldX = isBalloon ? 0 : ((kin.x / 100) - 0.5) * visibleW;
      const targetWorldY = isBalloon ? -0.15 : (0.5 - (kin.y / 100)) * visibleH;

      // Snap cleanly when resetting to waiting so the plane doesn't slide backward across the stage
      if (curPhase === 'waiting' && prevPhase !== 'waiting') {
        smoothX = targetWorldX;
        smoothY = targetWorldY;
      }

      // Burst explosion particles when balloon pops or missile/jet crashes
      if (curPhase === 'crashed' && prevPhase === 'flying' && (isBalloon || gameId === 'bazooka' || gameId === 'jetx')) {
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const ang = (i / PARTICLE_COUNT) * Math.PI * 2;
          const spd = 2.4 + (i % 5) * 0.9;
          pX[i] = smoothX;
          pY[i] = smoothY;
          pZ[i] = ((i % 7) - 3) * 0.14;
          pVX[i] = Math.cos(ang) * spd;
          pVY[i] = Math.sin(ang) * spd;
          pLife[i] = 1.0;
          pParked[i] = 0;
        }
      }
      prevPhase = curPhase;

      const dampSpeed = curPhase === 'crashed' ? 7.5 : 14;
      smoothX = THREE.MathUtils.damp(smoothX, targetWorldX, dampSpeed, dt);
      smoothY = THREE.MathUtils.damp(smoothY, targetWorldY, dampSpeed, dt);

      pivot.position.set(smoothX, smoothY, 0);

      // Scale hero craft cleanly relative to viewport height
      const baseScale = isBalloon
        ? Math.min(1.05, visibleH * 0.16)
        : gameId === 'jetx3'
        ? Math.min(0.95, visibleH * 0.14)
        : Math.min(1.18, visibleH * 0.155);
      pivot.scale.setScalar(baseScale);

      // Realistic 3D camera-angled perspective + banking roll
      const targetPitch = -THREE.MathUtils.degToRad(kin.pitchDeg);
      const targetRoll =
        curPhase === 'flying'
          ? 0.28 + Math.sin(elapsed * 2.2) * 0.14
          : 0.22;
      smoothPitch = THREE.MathUtils.damp(smoothPitch, targetPitch, 9, dt);
      smoothRoll = THREE.MathUtils.damp(smoothRoll, targetRoll, 6, dt);

      if (isBalloon || gameId === 'footballx' || gameId === 'cricketx' || gameId === 'spaceman') {
        pivot.rotation.set(0, 0, 0);
      } else {
        // Angle slightly toward the camera (-0.28 Y yaw + banking X roll) so full 3D depth shines!
        pivot.rotation.set(smoothRoll, -0.34, smoothPitch);
      }

      model.update(elapsed, dt, curPhase, curMult);

      // Emit exhaust / slipstream sparks during flight (lightweight on mobile)
      if (curPhase === 'flying' && !isBalloon && (!isConstrained || frameCounter % 2 === 0)) {
        const idx = spawnCursor % PARTICLE_COUNT;
        spawnCursor += 1;
        pX[idx] = smoothX - 0.65 * baseScale + (Math.random() - 0.5) * 0.14;
        pY[idx] = smoothY - 0.15 * baseScale + (Math.random() - 0.5) * 0.14;
        pZ[idx] = (Math.random() - 0.5) * 0.2;
        pVX[idx] = -2.4 - Math.random() * 1.6;
        pVY[idx] = -0.55 + (Math.random() - 0.5) * 0.65;
        pLife[idx] = 0.72 + Math.random() * 0.3;
        pParked[idx] = 0;
      }

      // Advance particle trail instances (skip matrix upload when all parked)
      let matrixDirty = false;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        if (pLife[i] > 0) {
          pLife[i] -= dt * 1.65;
          pX[i] += pVX[i] * dt;
          pY[i] += pVY[i] * dt;
          const s = Math.max(0.0001, pLife[i] * 1.15);
          _dummyObj.position.set(pX[i], pY[i], pZ[i]);
          _dummyObj.scale.setScalar(s);
          _dummyObj.updateMatrix();
          trailMesh.setMatrixAt(i, _dummyObj.matrix);
          pParked[i] = 0;
          matrixDirty = true;
        } else if (pParked[i] === 0) {
          pParked[i] = 1;
          _dummyObj.position.set(0, -100, 0);
          _dummyObj.scale.setScalar(0.0001);
          _dummyObj.updateMatrix();
          trailMesh.setMatrixAt(i, _dummyObj.matrix);
          matrixDirty = true;
        }
      }
      if (matrixDirty) {
        trailMesh.instanceMatrix.needsUpdate = true;
      }

      // Subtle living camera breathing for video-like cinema depth
      camera.position.x = Math.sin(elapsed * 0.55) * 0.14;
      camera.position.y = Math.cos(elapsed * 0.42) * 0.09;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
      loop.schedule(tick);
    };

    loop.schedule(tick);

    return () => {
      loop.cancel();
      resizeObserver.disconnect();
      dispose();
    };
  }, [gameId, accentColor]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="absolute inset-0 z-20 pointer-events-none"
    />
  );
}, (prev, next) => prev.gameId === next.gameId && prev.accentColor === next.accentColor);

CrashStage3DCanvas.displayName = 'CrashStage3DCanvas';
