import * as THREE from 'three';

export interface CrashModel3DInstance {
  group: THREE.Group;
  update: (elapsed: number, dt: number, phase: 'waiting' | 'flying' | 'crashed', mult: number) => void;
}

/**
 * Procedural aerospace metal / carbon-weave / riveted skin CanvasTexture
 * Gives aircraft, fighter jets, Avionix, helicopters, and rockets authentic real-world surface detail (not plastic toys).
 */
function makeAerospaceSkinTexture(
  baseHex: string,
  panelHex: string,
  stripeHex: string,
  callsign: string,
  mode: 'stealth-carbon' | 'brushed-alloy' | 'military-matte' | 'gloss-livery',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Base metallic gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, baseHex);
  grad.addColorStop(0.5, panelHex);
  grad.addColorStop(1, baseHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (mode === 'stealth-carbon') {
    // Micro carbon-fiber weave
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let y = 0; y < 256; y += 8) {
      for (let x = (y % 16 === 0 ? 0 : 4); x < 512; x += 8) {
        ctx.fillRect(x, y, 4, 4);
      }
    }
    // Stealth sawtooth radar-absorbent panel edges
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.lineWidth = 1.5;
    for (let x = 64; x < 512; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 14, 64);
      ctx.lineTo(x, 128);
      ctx.lineTo(x + 14, 192);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
  } else {
    // Brushed aluminum / riveted aircraft hull panels
    ctx.strokeStyle = 'rgba(15,23,42,0.34)';
    ctx.lineWidth = 1.5;
    for (let x = 48; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();

      // Micro rivets along panel seam
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      for (let y = 10; y < 256; y += 16) {
        ctx.fillRect(x - 4, y, 2, 2);
        ctx.fillRect(x + 3, y, 2, 2);
      }
    }
    for (let y = 42; y < 256; y += 54) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  }

  // Sleek fuselage cheatline / tactical trim
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 118, 512, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(0, 114, 512, 3);

  // Subtle airframe stencil / callsign
  if (callsign) {
    ctx.fillStyle = mode === 'gloss-livery' ? 'rgba(255,255,255,0.92)' : 'rgba(226,232,240,0.82)';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(callsign, 190, 104);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeBalloonFabricTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const colors = ['#EA580C', '#F8FAFC', '#B91C1C', '#F59E0B', '#0F172A', '#F8FAFC', '#DC2626', '#F59E0B'];
  const stripeW = 512 / colors.length;
  colors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(i * stripeW, 0, stripeW + 1, 256);
  });
  // Horizontal ripstop nylon panel seams
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 2;
  for (let y = 24; y < 256; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeFootballTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2.2;
  for (let y = 0; y < 256; y += 44) {
    for (let x = 0; x < 512; x += 52) {
      const ox = (Math.floor(y / 44) % 2) * 26;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = x + ox + Math.cos(a) * 22;
        const py = y + Math.sin(a) * 22;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  ctx.fillStyle = '#0F172A';
  const spots = [
    [64, 64], [192, 64], [320, 64], [448, 64],
    [128, 134], [256, 134], [384, 134], [0, 134], [512, 134],
    [64, 202], [192, 202], [320, 202], [448, 202],
  ];
  spots.forEach(([cx, cy]) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * 18;
      const py = cy + Math.sin(a) * 18;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeCricketTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#6B1212');
  grad.addColorStop(0.5, '#B91C1C');
  grad.addColorStop(1, '#5F1010');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#FEF3C7';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(0, 121);
  ctx.lineTo(512, 121);
  ctx.moveTo(0, 135);
  ctx.lineTo(512, 135);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Helper: Port (red) + Starboard (green) + Tail (white) real aircraft navigation strobes
 */
function addNavStrobes(
  parent: THREE.Group,
  wingTipPos: [number, number, number],
  tailPos: [number, number, number]
): { strobes: THREE.Mesh[] } {
  const redMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const greenMat = new THREE.MeshBasicMaterial({ color: 0x22ff66 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const geo = new THREE.SphereGeometry(0.036, 8, 8);

  const port = new THREE.Mesh(geo, redMat);
  port.position.set(wingTipPos[0], wingTipPos[1], -wingTipPos[2]);
  const stbd = new THREE.Mesh(geo, greenMat);
  stbd.position.set(wingTipPos[0], wingTipPos[1], wingTipPos[2]);
  const tail = new THREE.Mesh(geo, whiteMat);
  tail.position.set(tailPos[0], tailPos[1], tailPos[2]);
  parent.add(port, stbd, tail);
  return { strobes: [port, stbd, tail] };
}

/**
 * 1. Authentic Realistic 3D Propeller / Aerobatic / Bush Aircraft
 * (Aviator keeps classic Spribe crimson-and-white metal skin; Aviatrix / AviaRush / Aero have real riveted alloy liveries)
 */
function buildPropPlane3D(
  primaryHex: string,
  panelHex: string,
  stripeHex: string,
  callsign: string,
  biplane: boolean,
  maxAnisotropy: number
): CrashModel3DInstance {
  const group = new THREE.Group();
  const skinTex = makeAerospaceSkinTexture(primaryHex, panelHex, stripeHex, callsign, 'gloss-livery', maxAnisotropy);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: skinTex,
    metalness: 0.42,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const cowlMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.92,
    roughness: 0.2,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.3,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    metalness: 0.15,
    roughness: 0.05,
    clearcoat: 1.0,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    metalness: 0.05,
    roughness: 0.88,
  });

  // Sculpted tapered aircraft fuselage
  const fusePts = [
    new THREE.Vector2(0.02, -1.32),
    new THREE.Vector2(0.09, -1.16),
    new THREE.Vector2(0.21, -0.58),
    new THREE.Vector2(0.32, 0.12),
    new THREE.Vector2(0.34, 0.68),
    new THREE.Vector2(0.29, 1.0),
    new THREE.Vector2(0.23, 1.14),
    new THREE.Vector2(0.04, 1.2),
  ];
  const fuselageGeo = new THREE.LatheGeometry(fusePts, 28);
  fuselageGeo.rotateZ(-Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, bodyMat);
  fuselage.scale.set(1, 0.94, 0.84);
  group.add(fuselage);

  // Brushed aluminum radial engine cowling ring + exhaust pipes
  const cowlRing = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.24, 24), cowlMat);
  cowlRing.rotation.z = Math.PI / 2;
  cowlRing.position.set(1.02, 0, 0);
  group.add(cowlRing);

  [-0.22, 0.22].forEach((zOff) => {
    const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.35, 8), darkMetalMat);
    exhaustPipe.rotation.z = Math.PI / 2 + 0.14;
    exhaustPipe.position.set(0.74, -0.14, zOff);
    group.add(exhaustPipe);
  });

  // Cambered airfoil main wing
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.36, -0.035);
  wingShape.quadraticCurveTo(0.06, 0.095, 0.38, 0.005);
  wingShape.quadraticCurveTo(0.06, -0.055, -0.36, -0.035);
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 2.55,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  wingGeo.center();
  const mainWing = new THREE.Mesh(wingGeo, bodyMat);
  mainWing.position.set(0.24, biplane ? 0.44 : 0.26, 0);
  mainWing.rotation.z = 0.05;
  group.add(mainWing);

  // Lower wing / fairings
  const lowerWing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, biplane ? 2.15 : 1.05), bodyMat);
  lowerWing.position.set(0.18, -0.17, 0);
  group.add(lowerWing);

  // Brushed titanium wing struts
  const strutGeo = new THREE.CylinderGeometry(0.017, 0.017, biplane ? 0.62 : 0.45, 8);
  [-0.64, 0.64].forEach((zOff) => {
    const s = new THREE.Mesh(strutGeo, cowlMat);
    s.position.set(0.3, 0.11, zOff);
    s.rotation.x = zOff > 0 ? 0.24 : -0.24;
    group.add(s);
  });

  // Swept vertical stabilizer + rudder
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.lineTo(0.58, 0);
  tailShape.lineTo(0.22, 0.66);
  tailShape.lineTo(-0.08, 0.62);
  tailShape.closePath();
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  tailGeo.center();
  const tailFin = new THREE.Mesh(tailGeo, bodyMat);
  tailFin.position.set(-1.02, 0.34, 0);
  group.add(tailFin);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.042, 1.04), bodyMat);
  hStab.position.set(-1.02, 0.06, 0);
  group.add(hStab);

  // Framed cockpit canopy + dark pilot helmet inside
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
    glassMat
  );
  canopy.scale.set(1.65, 0.86, 0.88);
  canopy.position.set(0.04, 0.22, 0);
  group.add(canopy);

  const canopyFrame = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.014, 8, 18, Math.PI), darkMetalMat);
  canopyFrame.position.set(0.14, 0.24, 0);
  canopyFrame.rotation.y = Math.PI / 2;
  group.add(canopyFrame);

  // Landing gear + wheel spats
  const legGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.38, 8);
  const tireGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.075, 16);
  tireGeo.rotateX(Math.PI / 2);
  [-0.26, 0.26].forEach((zOff) => {
    const leg = new THREE.Mesh(legGeo, darkMetalMat);
    leg.position.set(0.45, -0.35, zOff * 0.72);
    leg.rotation.x = zOff > 0 ? -0.34 : 0.34;
    group.add(leg);

    const tire = new THREE.Mesh(tireGeo, rubberMat);
    tire.position.set(0.47, -0.52, zOff);
    group.add(tire);
  });

  // High-RPM 3-blade aerospace propeller
  const propGroup = new THREE.Group();
  propGroup.position.set(1.22, 0, 0);

  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 18), cowlMat);
  spinner.rotation.z = -Math.PI / 2;
  spinner.position.x = 0.09;
  propGroup.add(spinner);

  const bladeGeo = new THREE.BoxGeometry(0.025, 0.52, 0.078);
  for (let b = 0; b < 3; b++) {
    const blade = new THREE.Mesh(bladeGeo, darkMetalMat);
    const a = (b * Math.PI * 2) / 3;
    blade.position.set(0, Math.cos(a) * 0.26, Math.sin(a) * 0.26);
    blade.rotation.x = a;
    propGroup.add(blade);
  }

  const blurDiscMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const blurDisc = new THREE.Mesh(new THREE.CircleGeometry(0.52, 24), blurDiscMat);
  blurDisc.rotation.y = Math.PI / 2;
  propGroup.add(blurDisc);
  group.add(propGroup);

  const { strobes } = addNavStrobes(group, [0.22, biplane ? 0.44 : 0.26, 1.28], [-1.32, 0.62, 0]);

  return {
    group,
    update(elapsed, dt, phase) {
      const rpm = phase === 'waiting' ? 14 : 42;
      propGroup.rotation.x += dt * rpm;
      blurDiscMat.opacity = phase === 'waiting' ? 0.14 : 0.32;
      const blink = Math.sin(elapsed * 8) > 0.35;
      strobes[2].visible = blink;
    },
  };
}

/**
 * 2. REAL 3D Supersonic Stealth Fighter Jet (JetX / JetX3) — F-22 / Su-57 / MiG-29 realistic proportion & metallurgy
 */
function buildRealFighterJet3D(
  afterburnerHex: number,
  callsign: string,
  maxAnisotropy: number
): CrashModel3DInstance {
  const group = new THREE.Group();
  const hullTex = makeAerospaceSkinTexture('#475569', '#64748B', '#CBD5E1', callsign, 'brushed-alloy', maxAnisotropy);

  const titaniumHull = new THREE.MeshPhysicalMaterial({
    map: hullTex,
    metalness: 0.78,
    roughness: 0.28,
    clearcoat: 0.35,
  });
  const darkStealthMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.82,
    roughness: 0.38,
  });
  const radomeMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.35,
    roughness: 0.42,
  });
  const iridiumCanopyMat = new THREE.MeshPhysicalMaterial({
    color: 0xd97706,
    metalness: 0.45,
    roughness: 0.06,
    clearcoat: 1.0,
    emissive: 0x92400e,
    emissiveIntensity: 0.18,
  });
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    metalness: 0.95,
    roughness: 0.26,
  });

  // Sculpted supersonic blended fuselage (LatheGeometry flattened vertically like an F-22)
  const fusePts = [
    new THREE.Vector2(0.01, -1.25),
    new THREE.Vector2(0.24, -1.1),
    new THREE.Vector2(0.28, -0.35),
    new THREE.Vector2(0.27, 0.35),
    new THREE.Vector2(0.2, 0.95),
    new THREE.Vector2(0.11, 1.42),
    new THREE.Vector2(0.01, 1.72),
  ];
  const fuseGeo = new THREE.LatheGeometry(fusePts, 24);
  fuseGeo.rotateZ(-Math.PI / 2);
  const fuselage = new THREE.Mesh(fuseGeo, titaniumHull);
  fuselage.scale.set(1.0, 0.62, 1.38);
  group.add(fuselage);

  // Dark radar nose cone (radome)
  const radome = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.62, 20), radomeMat);
  radome.rotation.z = -Math.PI / 2;
  radome.scale.set(0.68, 1, 1.15);
  radome.position.set(1.42, -0.01, 0);
  group.add(radome);

  // Twin stealth DSI side air intakes
  [-0.36, 0.36].forEach((zOff) => {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.19, 0.22), darkStealthMat);
    intake.position.set(0.1, -0.04, zOff);
    intake.rotation.y = zOff > 0 ? -0.1 : 0.1;
    group.add(intake);
  });

  // Authentic diamond-cropped F-22 main wings (swept leading edge + forward-swept trailing edge)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.85, 0);
  wingShape.lineTo(0.55, 0);
  wingShape.lineTo(-0.28, 1.38);
  wingShape.lineTo(-0.72, 1.32);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  wingGeo.rotateX(Math.PI / 2);

  const leftWing = new THREE.Mesh(wingGeo, titaniumHull);
  leftWing.position.set(0.02, 0.02, 0.16);
  group.add(leftWing);

  const rightWing = leftWing.clone();
  rightWing.scale.z = -1;
  rightWing.position.z = -0.16;
  group.add(rightWing);

  // Rear horizontal stabilators
  const stabShape = new THREE.Shape();
  stabShape.moveTo(-0.35, 0);
  stabShape.lineTo(0.18, 0);
  stabShape.lineTo(-0.18, 0.62);
  stabShape.lineTo(-0.42, 0.56);
  stabShape.closePath();
  const stabGeo = new THREE.ExtrudeGeometry(stabShape, { depth: 0.03, bevelEnabled: false });
  stabGeo.rotateX(Math.PI / 2);

  const lStab = new THREE.Mesh(stabGeo, darkStealthMat);
  lStab.position.set(-0.92, -0.01, 0.22);
  group.add(lStab);
  const rStab = lStab.clone();
  rStab.scale.z = -1;
  rStab.position.z = -0.22;
  group.add(rStab);

  // Twin outward-canted stealth vertical stabilizers
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.36, 0);
  finShape.lineTo(0.32, 0);
  finShape.lineTo(-0.08, 0.56);
  finShape.lineTo(-0.34, 0.52);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.032, bevelEnabled: false });
  finGeo.center();

  [-0.29, 0.29].forEach((zOff) => {
    const fin = new THREE.Mesh(finGeo, titaniumHull);
    fin.position.set(-0.84, 0.26, zOff);
    fin.rotation.x = zOff > 0 ? 0.36 : -0.36;
    group.add(fin);
  });

  // Gold-iridium stealth bubble canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 14), iridiumCanopyMat);
  canopy.scale.set(2.45, 0.68, 0.85);
  canopy.position.set(0.54, 0.14, 0);
  group.add(canopy);

  // Twin thrust-vectoring nozzles + volumetric Mach shock-diamond afterburners
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: afterburnerHex,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const shockRingMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  const burners: THREE.Group[] = [];
  [-0.17, 0.17].forEach((zOff) => {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.135, 0.28, 16), nozzleMat);
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.set(-1.18, -0.01, zOff);
    group.add(nozzle);

    const flameGrp = new THREE.Group();
    flameGrp.position.set(-1.32, -0.01, zOff);

    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.35, 14), flameOuterMat);
    outer.rotation.z = Math.PI / 2;
    outer.position.x = -0.66;
    flameGrp.add(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.82, 12), flameInnerMat);
    inner.rotation.z = Math.PI / 2;
    inner.position.x = -0.4;
    flameGrp.add(inner);

    // 3 Mach shock diamonds inside the afterburner plume
    [0.24, 0.52, 0.8].forEach((dx, idx) => {
      const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.052 - idx * 0.008, 0), shockRingMat);
      diamond.scale.set(1.7, 0.7, 0.7);
      diamond.position.x = -dx;
      flameGrp.add(diamond);
    });

    group.add(flameGrp);
    burners.push(flameGrp);
  });

  const { strobes } = addNavStrobes(group, [-0.46, 0.02, 1.52], [-1.15, 0.48, 0]);

  return {
    group,
    update(elapsed, _dt, phase) {
      const flying = phase === 'flying';
      burners.forEach((b, i) => {
        b.visible = flying;
        if (flying) {
          const pulse = 0.86 + Math.sin(elapsed * 42 + i * 1.3) * 0.24;
          b.scale.set(pulse, 0.94 + Math.cos(elapsed * 30) * 0.08, 0.94 + Math.cos(elapsed * 30) * 0.08);
        }
      });
      strobes[2].visible = Math.sin(elapsed * 9) > 0.4;
    },
  };
}

/**
 * 3. REAL 3D AVIONIX-1 Carbon-Titanium Stealth Supersonic Interceptor / Executive Aerospace Jet
 * Sleek matte carbon-weave fuselage, swept supercritical wings, twin rear turbofan nacelles with spinning turbine blades,
 * emerald-cyan navigation HUD lights, and clean supersonic plasma exhaust.
 */
function buildRealAvionix3D(maxAnisotropy: number): CrashModel3DInstance {
  const group = new THREE.Group();
  const carbonTex = makeAerospaceSkinTexture('#0F172A', '#1E293B', '#10B981', 'AVX-01', 'stealth-carbon', maxAnisotropy);

  const carbonHull = new THREE.MeshPhysicalMaterial({
    map: carbonTex,
    metalness: 0.65,
    roughness: 0.26,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
  });
  const titaniumTrim = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.92,
    roughness: 0.22,
  });
  const glassCanopy = new THREE.MeshPhysicalMaterial({
    color: 0x064e3b,
    metalness: 0.3,
    roughness: 0.04,
    clearcoat: 1.0,
    emissive: 0x10b981,
    emissiveIntensity: 0.28,
  });
  const ledStripMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });

  // Long sleek Concord/SR-71/Gulfstream hybrid supersonic airframe
  const pts = [
    new THREE.Vector2(0.01, -1.45),
    new THREE.Vector2(0.14, -1.2),
    new THREE.Vector2(0.24, -0.55),
    new THREE.Vector2(0.27, 0.25),
    new THREE.Vector2(0.23, 0.92),
    new THREE.Vector2(0.14, 1.38),
    new THREE.Vector2(0.01, 1.82),
  ];
  const fuseGeo = new THREE.LatheGeometry(pts, 28);
  fuseGeo.rotateZ(-Math.PI / 2);
  const fuselage = new THREE.Mesh(fuseGeo, carbonHull);
  fuselage.scale.set(1, 0.76, 0.92);
  group.add(fuselage);

  // Forward canard fins (authentic next-gen supersonic aerodynamics)
  [-0.22, 0.22].forEach((zOff) => {
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.024, 0.42), titaniumTrim);
    canard.position.set(0.82, -0.02, zOff * 1.45);
    canard.rotation.y = zOff > 0 ? -0.42 : 0.42;
    group.add(canard);
  });

  // Swept supercritical wings + upturned winglets
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.78, 0);
  wingShape.lineTo(0.42, 0);
  wingShape.lineTo(-0.48, 1.48);
  wingShape.lineTo(-0.82, 1.42);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  wingGeo.rotateX(Math.PI / 2);

  const lWing = new THREE.Mesh(wingGeo, carbonHull);
  lWing.position.set(-0.04, -0.02, 0.16);
  group.add(lWing);
  const rWing = lWing.clone();
  rWing.scale.z = -1;
  rWing.position.z = -0.16;
  group.add(rWing);

  // Sculpted vertical winglets at wingtips
  [-1.62, 1.62].forEach((zOff) => {
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.028), titaniumTrim);
    winglet.position.set(-0.68, 0.12, zOff);
    winglet.rotation.x = zOff > 0 ? 0.22 : -0.22;
    winglet.rotation.z = 0.25;
    group.add(winglet);
  });

  // Swept T-tail vertical fin
  const tailShape = new THREE.Shape();
  tailShape.moveTo(-0.42, 0);
  tailShape.lineTo(0.28, 0);
  tailShape.lineTo(-0.18, 0.68);
  tailShape.lineTo(-0.48, 0.64);
  tailShape.closePath();
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.04, bevelEnabled: false });
  tailGeo.center();
  const vTail = new THREE.Mesh(tailGeo, carbonHull);
  vTail.position.set(-1.08, 0.34, 0);
  group.add(vTail);

  const tStab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.032, 0.88), titaniumTrim);
  tStab.position.set(-1.26, 0.66, 0);
  group.add(tStab);

  // Panoramic wrap-around stealth glass cockpit + emerald HUD visor line
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.2, 22, 14), glassCanopy);
  cockpit.scale.set(2.2, 0.72, 0.88);
  cockpit.position.set(0.68, 0.12, 0);
  group.add(cockpit);

  const hudLine = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 0.46), ledStripMat);
  hudLine.position.set(0.12, 0.02, 0);
  group.add(hudLine);

  // Twin rear-fuselage titanium turbofan nacelles + spinning turbine fans + cyan-emerald jet cores
  const fans: THREE.Group[] = [];
  const plumes: THREE.Group[] = [];
  const plasmaOuterMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.75, depthWrite: false });
  const plasmaCoreMat = new THREE.MeshBasicMaterial({ color: 0xecfdf5, transparent: true, opacity: 0.95, depthWrite: false });

  [-0.36, 0.36].forEach((zOff) => {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.12, 0.78, 20), titaniumTrim);
    nacelle.rotation.z = Math.PI / 2;
    nacelle.position.set(-0.78, 0.07, zOff);
    group.add(nacelle);

    // Spinning front fan blades inside intake
    const fan = new THREE.Group();
    fan.position.set(-0.38, 0.07, zOff);
    for (let b = 0; b < 6; b++) {
      const fb = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.21, 0.03), carbonHull);
      fb.rotation.x = (b * Math.PI) / 3;
      fan.add(fb);
    }
    group.add(fan);
    fans.push(fan);

    const plume = new THREE.Group();
    plume.position.set(-1.18, 0.07, zOff);
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.15, 14), plasmaOuterMat);
    outer.rotation.z = Math.PI / 2;
    outer.position.x = -0.56;
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.68, 10), plasmaCoreMat);
    core.rotation.z = Math.PI / 2;
    core.position.x = -0.34;
    plume.add(outer, core);
    group.add(plume);
    plumes.push(plume);
  });

  const { strobes } = addNavStrobes(group, [-0.68, 0.22, 1.64], [-1.42, 0.66, 0]);

  return {
    group,
    update(elapsed, dt, phase) {
      const flying = phase === 'flying';
      fans.forEach((f) => {
        f.rotation.x += dt * (flying ? 32 : 8);
      });
      plumes.forEach((p, idx) => {
        p.visible = flying;
        if (flying) {
          p.scale.set(0.88 + Math.sin(elapsed * 38 + idx) * 0.22, 1, 1);
        }
      });
      strobes[2].visible = Math.sin(elapsed * 10) > 0.35;
    },
  };
}

/**
 * 4. REAL 3D Orbital EVA Astronaut (Spaceman)
 */
function buildSpaceman3D(): CrashModel3DInstance {
  const group = new THREE.Group();

  const suitMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    metalness: 0.14,
    roughness: 0.42,
    clearcoat: 0.35,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.65,
    roughness: 0.45,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x7c3aed,
    metalness: 0.5,
    roughness: 0.32,
  });
  const goldVisorMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    metalness: 0.98,
    roughness: 0.05,
    clearcoat: 1.0,
  });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.38, 12, 20), suitMat);
  group.add(torso);

  // NASA-style chest display control module (DCM)
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.15), jointMat);
  chest.position.set(0, 0.04, 0.24);
  group.add(chest);
  const chestScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  chestScreen.position.set(0, 0.06, 0.32);
  group.add(chestScreen);

  // Neck ring + pressure helmet + reflective gold sun-visor
  const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.032, 10, 22), jointMat);
  neckRing.rotation.x = Math.PI / 2;
  neckRing.position.set(0, 0.33, 0);
  group.add(neckRing);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 20), suitMat);
  helmet.position.set(0, 0.54, 0);
  group.add(helmet);

  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.225, 22, 18), goldVisorMat);
  visor.scale.set(1.06, 0.86, 0.86);
  visor.position.set(0.08, 0.54, 0.13);
  group.add(visor);

  // Articulated arms & legs with metallic joint rings
  const armGeo = new THREE.CapsuleGeometry(0.09, 0.32, 8, 14);
  const rightArm = new THREE.Mesh(armGeo, suitMat);
  rightArm.position.set(0.32, 0.28, 0.06);
  rightArm.rotation.z = -0.68;
  group.add(rightArm);

  const leftArm = new THREE.Mesh(armGeo, suitMat);
  leftArm.position.set(-0.34, 0.02, -0.05);
  leftArm.rotation.z = 0.54;
  group.add(leftArm);

  const legGeo = new THREE.CapsuleGeometry(0.105, 0.34, 8, 14);
  [-0.14, 0.14].forEach((xOff, i) => {
    const leg = new THREE.Mesh(legGeo, suitMat);
    leg.position.set(xOff, -0.48, i === 0 ? -0.05 : 0.05);
    leg.rotation.z = i === 0 ? 0.18 : -0.12;
    group.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 0.24), jointMat);
    boot.position.set(xOff + (i === 0 ? -0.04 : 0.03), -0.74, 0.03);
    group.add(boot);
  });

  // PLSS life-support jetpack + twin ion RCS plumes
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.24), jointMat);
  pack.position.set(-0.08, 0.08, -0.26);
  group.add(pack);
  const packTrim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.1, 0.26), accentMat);
  packTrim.position.set(-0.08, 0.22, -0.26);
  group.add(packTrim);

  const ionMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88, depthWrite: false });
  const ionPlumes: THREE.Mesh[] = [];
  [-0.13, 0.13].forEach((xOff) => {
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.72, 12), ionMat);
    plume.rotation.x = Math.PI;
    plume.position.set(-0.08 + xOff, -0.5, -0.26);
    group.add(plume);
    ionPlumes.push(plume);
  });

  group.rotation.z = -0.35;

  return {
    group,
    update(elapsed, _dt, phase) {
      group.rotation.y = Math.sin(elapsed * 1.8) * 0.32;
      ionPlumes.forEach((p, idx) => {
        p.visible = phase === 'flying';
        if (phase === 'flying') {
          p.scale.y = 0.8 + Math.sin(elapsed * 28 + idx) * 0.3;
        }
      });
    },
  };
}

/**
 * 5. REAL 3D Tactical Military / Rescue Helicopter (Helicopter X)
 * Angular stealth gunmetal airframe, chin FLIR sensor turret, twin turbine intakes,
 * 4-blade swept main rotor, shrouded Fenestron tail rotor, and realistic landing skids.
 */
function buildRealHelicopter3D(maxAnisotropy: number): CrashModel3DInstance {
  const group = new THREE.Group();
  const camoTex = makeAerospaceSkinTexture('#1E293B', '#334155', '#14B8A6', 'TAC-145', 'military-matte', maxAnisotropy);

  const hullMat = new THREE.MeshStandardMaterial({
    map: camoTex,
    metalness: 0.58,
    roughness: 0.42,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.86,
    roughness: 0.28,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.9,
    roughness: 0.22,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x082f49,
    metalness: 0.25,
    roughness: 0.05,
    clearcoat: 1.0,
    emissive: 0x0d9488,
    emissiveIntensity: 0.16,
  });

  // Angular sculpted helicopter cabin profile
  const cabShape = new THREE.Shape();
  cabShape.moveTo(-0.78, -0.26);
  cabShape.lineTo(0.65, -0.26);
  cabShape.lineTo(1.06, -0.06);
  cabShape.lineTo(0.86, 0.22);
  cabShape.lineTo(0.32, 0.36);
  cabShape.lineTo(-0.56, 0.34);
  cabShape.lineTo(-0.82, 0.12);
  cabShape.closePath();

  const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
    depth: 0.56,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  cabGeo.center();
  const cabin = new THREE.Mesh(cabGeo, hullMat);
  group.add(cabin);

  // Wrap-around armored glass cockpit windscreen
  const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.58), glassMat);
  windscreen.position.set(0.54, 0.08, 0);
  windscreen.rotation.z = -0.45;
  group.add(windscreen);

  // Chin FLIR optical targeting gimbal
  const flir = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 12), darkMetal);
  flir.position.set(0.84, -0.24, 0);
  group.add(flir);

  // Twin side turbine cowlings + exhaust pipes
  [-0.24, 0.24].forEach((zOff) => {
    const turbine = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.62, 14), darkMetal);
    turbine.rotation.z = Math.PI / 2;
    turbine.position.set(-0.18, 0.38, zOff);
    group.add(turbine);
  });

  // Tapered tail boom + horizontal stabilizers + shrouded Fenestron tail fin
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.15, 1.55, 14), hullMat);
  boom.rotation.z = Math.PI / 2;
  boom.position.set(-1.26, 0.1, 0);
  group.add(boom);

  const tailStab = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.72), hullMat);
  tailStab.position.set(-1.62, 0.12, 0);
  group.add(tailStab);

  const tailShroud = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 10, 22), hullMat);
  tailShroud.position.set(-1.98, 0.26, 0);
  group.add(tailShroud);

  // Stub sensor/wing pylons
  const stubWing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 1.32), darkMetal);
  stubWing.position.set(0.02, -0.05, 0);
  group.add(stubWing);

  // Landing skids + crossbars
  [-0.36, 0.36].forEach((zOff) => {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.48, 10), steelMat);
    skid.rotation.z = Math.PI / 2;
    skid.position.set(0.12, -0.5, zOff);
    group.add(skid);

    [-0.32, 0.38].forEach((xOff) => {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), darkMetal);
      strut.position.set(xOff, -0.36, zOff * 0.78);
      strut.rotation.x = zOff > 0 ? -0.35 : 0.35;
      group.add(strut);
    });
  });

  // Main rotor mast + 4 realistic dark composite rotor blades + motion blur ring
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.32, 12), steelMat);
  mast.position.set(0.04, 0.48, 0);
  group.add(mast);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0.04, 0.64, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), darkMetal);
  mainRotor.add(hub);

  const rBladeGeo = new THREE.BoxGeometry(1.38, 0.02, 0.095);
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(rBladeGeo, darkMetal);
    const a = (b * Math.PI) / 2;
    blade.position.set(Math.cos(a) * 0.68, 0, Math.sin(a) * 0.68);
    blade.rotation.y = -a;
    mainRotor.add(blade);
  }

  const rotorDisc = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 1.38, 32),
    new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  rotorDisc.rotation.x = Math.PI / 2;
  mainRotor.add(rotorDisc);
  group.add(mainRotor);

  // Shrouded Fenestron fan blades
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-1.98, 0.26, 0);
  for (let i = 0; i < 4; i++) {
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.02), steelMat);
    tb.rotation.z = (i * Math.PI) / 4;
    tailRotor.add(tb);
  }
  group.add(tailRotor);

  const { strobes } = addNavStrobes(group, [0.02, -0.05, 0.68], [-2.05, 0.5, 0]);

  return {
    group,
    update(elapsed, dt, phase) {
      const speed = phase === 'waiting' ? 12 : 34;
      mainRotor.rotation.y += dt * speed;
      tailRotor.rotation.z += dt * speed * 1.9;
      strobes[2].visible = Math.sin(elapsed * 8) > 0.35;
    },
  };
}

/**
 * 6. REAL 3D Aerospace Launch Vehicle / Hypersonic Missile (Pepeta / Bazooka)
 */
function buildRealRocket3D(
  hullHex: string,
  stripeHex: string,
  callsign: string,
  maxAnisotropy: number
): CrashModel3DInstance {
  const group = new THREE.Group();
  const hullTex = makeAerospaceSkinTexture(hullHex, '#CBD5E1', stripeHex, callsign, 'brushed-alloy', maxAnisotropy);

  const hullMat = new THREE.MeshPhysicalMaterial({
    map: hullTex,
    metalness: 0.68,
    roughness: 0.25,
    clearcoat: 0.55,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    metalness: 0.72,
    roughness: 0.35,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.92,
    roughness: 0.22,
  });

  // Main cryo-tank stage
  const stage1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 1.42, 24), hullMat);
  stage1.rotation.z = -Math.PI / 2;
  group.add(stage1);

  // Carbon interstage collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.248, 0.24, 24), carbonMat);
  collar.rotation.z = -Math.PI / 2;
  collar.position.x = 0.42;
  group.add(collar);

  // Ogive aerodynamic payload fairing
  const fairingPts = [
    new THREE.Vector2(0.24, 0),
    new THREE.Vector2(0.22, 0.26),
    new THREE.Vector2(0.15, 0.52),
    new THREE.Vector2(0.06, 0.72),
    new THREE.Vector2(0.005, 0.84),
  ];
  const fairingGeo = new THREE.LatheGeometry(fairingPts, 24);
  fairingGeo.rotateZ(-Math.PI / 2);
  const fairing = new THREE.Mesh(fairingGeo, hullMat);
  fairing.position.x = 0.7;
  group.add(fairing);

  // 4 realistic swept titanium tail stabilizers + upper grid fins
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.032), carbonMat);
    fin.position.set(-0.56, Math.sin(angle) * 0.3, Math.cos(angle) * 0.3);
    fin.rotation.x = angle + Math.PI / 2;
    group.add(fin);

    const gridFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.025), alloyMat);
    gridFin.position.set(0.42, Math.sin(angle) * 0.31, Math.cos(angle) * 0.31);
    gridFin.rotation.x = angle + Math.PI / 2;
    group.add(gridFin);
  }

  // Bell rocket engine nozzle
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, 0.28, 20, 1, true), alloyMat);
  bell.rotation.z = -Math.PI / 2;
  bell.position.x = -0.84;
  group.add(bell);

  // Multi-layer exhaust flame with Mach diamonds
  const flame = new THREE.Group();
  flame.position.set(-0.96, 0, 0);
  const outer = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 1.35, 16),
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85, depthWrite: false })
  );
  outer.rotation.z = Math.PI / 2;
  outer.position.x = -0.66;
  const inner = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.82, 14),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.96, depthWrite: false })
  );
  inner.rotation.z = Math.PI / 2;
  inner.position.x = -0.4;
  flame.add(outer, inner);
  group.add(flame);

  return {
    group,
    update(elapsed, dt, phase) {
      group.rotation.x += dt * (phase === 'flying' ? 1.8 : 0.25);
      flame.visible = phase === 'flying';
      if (phase === 'flying') {
        flame.scale.set(0.86 + Math.sin(elapsed * 36) * 0.24, 1, 1);
      }
    },
  };
}

/**
 * 7. REAL 3D Ripstop Nylon Hot-Air Balloon (Balloon)
 */
function buildRealBalloon3D(maxAnisotropy: number): CrashModel3DInstance {
  const group = new THREE.Group();
  const fabricTex = makeBalloonFabricTexture(maxAnisotropy);

  const envelopeMat = new THREE.MeshPhysicalMaterial({
    map: fabricTex,
    metalness: 0.08,
    roughness: 0.42,
    clearcoat: 0.35,
  });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.25 });
  const wickerMat = new THREE.MeshStandardMaterial({ color: 0x78350f, metalness: 0.05, roughness: 0.9 });

  // Authentic teardrop hot-air balloon LatheGeometry
  const pts = [
    new THREE.Vector2(0.18, -0.78),
    new THREE.Vector2(0.32, -0.52),
    new THREE.Vector2(0.58, -0.14),
    new THREE.Vector2(0.86, 0.32),
    new THREE.Vector2(0.92, 0.68),
    new THREE.Vector2(0.76, 1.02),
    new THREE.Vector2(0.42, 1.24),
    new THREE.Vector2(0.01, 1.32),
  ];
  const envGeo = new THREE.LatheGeometry(pts, 32);
  const envelope = new THREE.Mesh(envGeo, envelopeMat);
  group.add(envelope);

  // Burner frame + roaring propane flame
  const burnerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.3, 12),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  burnerFlame.position.y = -0.84;
  group.add(burnerFlame);

  // 4 steel rigging cables down to wicker gondola
  [
    [-0.14, -0.14],
    [0.14, -0.14],
    [-0.14, 0.14],
    [0.14, 0.14],
  ].forEach(([cx, cz]) => {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 6), cableMat);
    cable.position.set(cx, -0.96, cz);
    group.add(cable);
  });

  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.36), wickerMat);
  basket.position.y = -1.24;
  group.add(basket);

  return {
    group,
    update(elapsed, dt, phase, mult) {
      group.rotation.y += dt * 0.5;
      const swell = phase === 'waiting' ? 0.78 : Math.min(1.65, 0.85 + Math.log(Math.max(1, mult)) * 0.36);
      const breathe = phase === 'flying' ? 1 + Math.sin(elapsed * 7) * 0.022 : 1;
      group.scale.setScalar(swell * breathe);
      burnerFlame.scale.y = phase === 'flying' ? 0.9 + Math.sin(elapsed * 24) * 0.35 : 0.35;
      group.visible = phase !== 'crashed';
    },
  };
}

/**
 * 8. REAL 3D Stitched Leather Sports Balls (Football X & Cricket X)
 */
function buildSportsBall3D(kind: 'football' | 'cricket', maxAnisotropy: number): CrashModel3DInstance {
  const group = new THREE.Group();
  const tex = kind === 'football' ? makeFootballTexture(maxAnisotropy) : makeCricketTexture(maxAnisotropy);
  const ballMat = new THREE.MeshPhysicalMaterial({
    map: tex,
    metalness: 0.05,
    roughness: kind === 'football' ? 0.36 : 0.26,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.56, 32, 26), ballMat);
  group.add(sphere);

  return {
    group,
    update(_elapsed, dt, phase) {
      const spin = phase === 'flying' ? 9.5 : 1.1;
      sphere.rotation.x += dt * spin;
      sphere.rotation.y += dt * spin * 0.72;
    },
  };
}

export function createCrashModel3D(
  gameId: string,
  accentColor: string,
  maxAnisotropy: number
): CrashModel3DInstance {
  switch (gameId) {
    case 'aviator':
      return buildPropPlane3D('#DC0814', '#E50914', '#FFFFFF', 'AVR-01', false, maxAnisotropy);
    case 'aero':
      return buildPropPlane3D('#1E293B', '#334155', '#6366F1', 'AERO-9', true, maxAnisotropy);
    case 'aviatrix':
      return buildPropPlane3D('#0F172A', '#1E3A5F', '#38BDF8', 'AVX-77', false, maxAnisotropy);
    case 'aviarush':
      return buildPropPlane3D('#1E3A8A', '#1D4ED8', '#FACC15', 'RUSH-1', false, maxAnisotropy);
    case 'sky-king-aviator':
      return buildPropPlane3D('#0369A1', '#F59E0B', '#FEF08A', 'SKY-K', true, maxAnisotropy);
    case 'jetx':
      return buildRealFighterJet3D(0xf97316, 'JX-22', maxAnisotropy);
    case 'jetx3': {
      // Real 3-ship tactical supersonic fighter squadron in echelon formation!
      const formation = new THREE.Group();
      const j1 = buildRealFighterJet3D(0x38bdf8, 'JX-01', maxAnisotropy);
      const j2 = buildRealFighterJet3D(0xf97316, 'JX-02', maxAnisotropy);
      const j3 = buildRealFighterJet3D(0xf43f5e, 'JX-03', maxAnisotropy);
      j1.group.scale.setScalar(0.64);
      j2.group.scale.setScalar(0.76);
      j3.group.scale.setScalar(0.64);
      j1.group.position.set(-0.62, 0.82, -0.45);
      j2.group.position.set(0.24, 0, 0.25);
      j3.group.position.set(-0.52, -0.82, -0.25);
      formation.add(j1.group, j2.group, j3.group);
      return {
        group: formation,
        update(elapsed, dt, phase, mult) {
          j1.update(elapsed, dt, phase, mult);
          j2.update(elapsed + 0.35, dt, phase, mult);
          j3.update(elapsed + 0.7, dt, phase, mult);
        },
      };
    }
    case 'space-xyz':
      return buildRealFighterJet3D(0xa855f7, 'ORB-X', maxAnisotropy);
    case 'avionix-1':
      return buildRealAvionix3D(maxAnisotropy);
    case 'spaceman':
      return buildSpaceman3D();
    case 'helicopterx':
      return buildRealHelicopter3D(maxAnisotropy);
    case 'pepeta':
      return buildRealRocket3D('#E2E8F0', '#10B981', 'PEP-V', maxAnisotropy);
    case 'bazooka':
      return buildRealRocket3D('#334155', '#EF4444', 'BZK-8', maxAnisotropy);
    case 'crash-rocket-x':
      return buildRealRocket3D('#9A3412', '#F59E0B', 'RKX-1', maxAnisotropy);
    case 'balloon':
      return buildRealBalloon3D(maxAnisotropy);
    case 'footballx':
      return buildSportsBall3D('football', maxAnisotropy);
    case 'cricketx':
      return buildSportsBall3D('cricket', maxAnisotropy);
    default:
      return buildPropPlane3D('#1E293B', '#334155', accentColor || '#10B981', 'SWARI', false, maxAnisotropy);
  }
}
