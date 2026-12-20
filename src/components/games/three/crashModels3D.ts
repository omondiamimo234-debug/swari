import * as THREE from 'three';

export interface CrashModel3DInstance {
  group: THREE.Group;
  update: (elapsed: number, dt: number, phase: 'waiting' | 'flying' | 'crashed', mult: number) => void;
}

function makeFootballTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle stitched hexagonal seams
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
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

  // Iconic glossy black pentagon panels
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
  grad.addColorStop(0, '#7F1D1D');
  grad.addColorStop(0.5, '#C81E1E');
  grad.addColorStop(1, '#7F1D1D');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Equatorial raised golden-white seam stitches
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(0, 122);
  ctx.lineTo(512, 122);
  ctx.moveTo(0, 134);
  ctx.lineTo(512, 134);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * 1. Authentic Flagship 3D Crimson Propeller Plane (Aviator / AviaRush / Aviatrix / Aero)
 * Composite 12-part PBR assembly with glossy clearcoat fuselage, metallic wing struts,
 * glazed cockpit canopy, landing gear, and high-RPM spinning propeller + blur disc.
 */
function buildPropPlane3D(primaryHex: number, stripeHex: number, biplane = false): CrashModel3DInstance {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: primaryHex,
    metalness: 0.32,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.28,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    metalness: 0.94,
    roughness: 0.14,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeHex,
    metalness: 0.15,
    roughness: 0.3,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.1,
    roughness: 0.06,
    clearcoat: 1.0,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    metalness: 0.05,
    roughness: 0.88,
  });

  // Tapered aerodynamic fuselage (LatheGeometry rotated horizontally along +X)
  const fusePts = [
    new THREE.Vector2(0.01, -1.25),
    new THREE.Vector2(0.11, -1.1),
    new THREE.Vector2(0.22, -0.55),
    new THREE.Vector2(0.32, 0.15),
    new THREE.Vector2(0.34, 0.65),
    new THREE.Vector2(0.28, 0.98),
    new THREE.Vector2(0.16, 1.15),
    new THREE.Vector2(0.01, 1.2),
  ];
  const fuselageGeo = new THREE.LatheGeometry(fusePts, 24);
  fuselageGeo.rotateZ(-Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, bodyMat);
  fuselage.scale.set(1, 0.94, 0.84);
  group.add(fuselage);

  // Crisp racing stripe along fuselage flanks
  const stripeGeo = new THREE.BoxGeometry(1.45, 0.075, 0.57);
  const stripe = new THREE.Mesh(stripeGeo, stripeMat);
  stripe.position.set(0.05, 0.03, 0);
  group.add(stripe);

  // Main upper airfoil wing
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.34, -0.04);
  wingShape.quadraticCurveTo(0.05, 0.09, 0.36, 0.01);
  wingShape.quadraticCurveTo(0.05, -0.06, -0.34, -0.04);
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 2.35,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  wingGeo.center();
  const mainWing = new THREE.Mesh(wingGeo, bodyMat);
  mainWing.position.set(0.22, biplane ? 0.42 : 0.28, 0);
  mainWing.rotation.z = 0.06;
  group.add(mainWing);

  // Lower wing (full for biplane, stub aerodynamic wing for monoplane)
  const lowerWingGeo = new THREE.BoxGeometry(0.46, 0.06, biplane ? 2.05 : 1.15);
  const lowerWing = new THREE.Mesh(lowerWingGeo, bodyMat);
  lowerWing.position.set(0.18, -0.17, 0);
  group.add(lowerWing);

  // Wing struts (brushed chrome)
  const strutGeo = new THREE.CylinderGeometry(0.018, 0.018, biplane ? 0.58 : 0.46, 8);
  [-0.58, 0.58].forEach((zOff) => {
    const s1 = new THREE.Mesh(strutGeo, chromeMat);
    s1.position.set(0.32, 0.1, zOff);
    s1.rotation.x = zOff > 0 ? 0.25 : -0.25;
    group.add(s1);
  });

  // Tall vertical tail fin with white emblem panel
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.lineTo(0.55, 0);
  tailShape.lineTo(0.22, 0.64);
  tailShape.lineTo(-0.08, 0.6);
  tailShape.closePath();
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  tailGeo.center();
  const tailFin = new THREE.Mesh(tailGeo, bodyMat);
  tailFin.position.set(-0.96, 0.34, 0);
  group.add(tailFin);

  const tailStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, 0.095), stripeMat);
  tailStripe.position.set(-0.96, 0.35, 0);
  tailStripe.rotation.z = -0.22;
  group.add(tailStripe);

  // Rear horizontal stabilizer
  const stabGeo = new THREE.BoxGeometry(0.34, 0.045, 0.96);
  const stab = new THREE.Mesh(stabGeo, bodyMat);
  stab.position.set(-0.96, 0.06, 0);
  group.add(stab);

  // Glazed cockpit canopy bubble
  const canopyGeo = new THREE.SphereGeometry(0.24, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.scale.set(1.55, 0.85, 0.88);
  canopy.position.set(0.06, 0.22, 0);
  group.add(canopy);

  // Landing gear struts + twin wheels
  const gearStrutGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.38, 8);
  const wheelGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.07, 16);
  wheelGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.08, 12);
  hubGeo.rotateX(Math.PI / 2);

  [-0.24, 0.24].forEach((zPos) => {
    const leg = new THREE.Mesh(gearStrutGeo, darkMetalMat);
    leg.position.set(0.45, -0.35, zPos * 0.7);
    leg.rotation.x = zPos > 0 ? -0.35 : 0.35;
    group.add(leg);

    const tire = new THREE.Mesh(wheelGeo, rubberMat);
    tire.position.set(0.47, -0.52, zPos);
    group.add(tire);

    const hub = new THREE.Mesh(hubGeo, chromeMat);
    hub.position.set(0.47, -0.52, zPos);
    group.add(hub);
  });

  // Spinning nose propeller assembly
  const propGroup = new THREE.Group();
  propGroup.position.set(1.22, 0, 0);

  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 16), chromeMat);
  spinner.rotation.z = -Math.PI / 2;
  spinner.position.x = 0.08;
  propGroup.add(spinner);

  const bladeGeo = new THREE.BoxGeometry(0.03, 0.92, 0.09);
  const blade1 = new THREE.Mesh(bladeGeo, darkMetalMat);
  const blade2 = new THREE.Mesh(bladeGeo, darkMetalMat);
  blade2.rotation.x = Math.PI / 2;
  propGroup.add(blade1, blade2);

  const blurDiscMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const blurDisc = new THREE.Mesh(new THREE.CircleGeometry(0.47, 24), blurDiscMat);
  blurDisc.rotation.y = Math.PI / 2;
  propGroup.add(blurDisc);

  group.add(propGroup);

  // Subtle exhaust glow core behind fuselage
  const exhaustGlowMat = new THREE.MeshBasicMaterial({
    color: primaryHex,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const exhaustGlow = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.65, 12), exhaustGlowMat);
  exhaustGlow.rotation.z = Math.PI / 2;
  exhaustGlow.position.set(-1.45, 0, 0);
  group.add(exhaustGlow);

  return {
    group,
    update(elapsed, dt, phase) {
      const rpm = phase === 'waiting' ? 14 : 36;
      propGroup.rotation.x += dt * rpm;
      blurDiscMat.opacity = phase === 'waiting' ? 0.16 : 0.34;
      exhaustGlow.visible = phase === 'flying';
      if (phase === 'flying') {
        const pulse = 0.85 + Math.sin(elapsed * 28) * 0.22;
        exhaustGlow.scale.set(1, pulse, 1);
      }
    },
  };
}

/**
 * 2. Real 3D Supersonic Space Fighter Jet (JetX / JetX3 / Avionix)
 */
function buildSupersonicJet3D(accentHex: number, stealthDark = false): CrashModel3DInstance {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: stealthDark ? 0x111827 : 0xe2e8f0,
    metalness: stealthDark ? 0.72 : 0.88,
    roughness: stealthDark ? 0.34 : 0.2,
    clearcoat: 0.8,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    metalness: 0.4,
    roughness: 0.25,
    emissive: accentHex,
    emissiveIntensity: stealthDark ? 0.55 : 0.2,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    metalness: 0.2,
    roughness: 0.05,
    clearcoat: 1.0,
    emissive: 0x0284c7,
    emissiveIntensity: 0.3,
  });

  // Sleek pointed fuselage + nosecone
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 1.55, 16), hullMat);
  fuse.rotation.z = -Math.PI / 2;
  group.add(fuse);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 16), accentMat);
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 1.13;
  group.add(nose);

  // Swept delta wings
  const deltaShape = new THREE.Shape();
  deltaShape.moveTo(-0.75, 0);
  deltaShape.lineTo(0.45, 0);
  deltaShape.lineTo(-0.55, 1.25);
  deltaShape.lineTo(-0.82, 1.15);
  deltaShape.closePath();

  const leftWingGeo = new THREE.ExtrudeGeometry(deltaShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
  });
  leftWingGeo.rotateX(Math.PI / 2);
  const leftWing = new THREE.Mesh(leftWingGeo, hullMat);
  leftWing.position.set(0.05, 0.02, 0.12);
  group.add(leftWing);

  const rightWing = leftWing.clone();
  rightWing.scale.z = -1;
  rightWing.position.z = -0.12;
  group.add(rightWing);

  // Leading-edge neon accent strips
  const stripGeo = new THREE.BoxGeometry(0.95, 0.04, 0.08);
  [-0.55, 0.55].forEach((zOff) => {
    const strip = new THREE.Mesh(stripGeo, accentMat);
    strip.position.set(-0.22, 0.03, zOff);
    strip.rotation.y = zOff > 0 ? 0.68 : -0.68;
    group.add(strip);
  });

  // Twin canted vertical tail stabilizers
  [-0.22, 0.22].forEach((zOff) => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.045), accentMat);
    fin.position.set(-0.62, 0.26, zOff);
    fin.rotation.x = zOff > 0 ? 0.32 : -0.32;
    fin.rotation.z = 0.25;
    group.add(fin);
  });

  // Glowing canopy bubble
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), canopyMat);
  canopy.scale.set(2.1, 0.72, 0.82);
  canopy.position.set(0.32, 0.16, 0);
  group.add(canopy);

  // Twin afterburner cones
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.85,
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.95,
  });

  const flames: THREE.Group[] = [];
  [-0.14, 0.14].forEach((zOff) => {
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.22, 14),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.92, roughness: 0.25 })
    );
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.set(-0.85, 0, zOff);
    group.add(nozzle);

    const flameGrp = new THREE.Group();
    flameGrp.position.set(-0.96, 0, zOff);

    const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.92, 12), flameOuterMat);
    outerCone.rotation.z = Math.PI / 2;
    outerCone.position.x = -0.45;
    flameGrp.add(outerCone);

    const innerCone = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.56, 10), flameCoreMat);
    innerCone.rotation.z = Math.PI / 2;
    innerCone.position.x = -0.28;
    flameGrp.add(innerCone);

    group.add(flameGrp);
    flames.push(flameGrp);
  });

  return {
    group,
    update(elapsed, _dt, phase) {
      const flying = phase === 'flying';
      flames.forEach((f, idx) => {
        f.visible = flying;
        if (flying) {
          const stretch = 0.88 + Math.sin(elapsed * 34 + idx * 1.4) * 0.26;
          f.scale.set(stretch, 1, 1);
        }
      });
    },
  };
}

/**
 * 3. Real 3D Orbital Astronaut (Spaceman)
 */
function buildSpaceman3D(): CrashModel3DInstance {
  const group = new THREE.Group();

  const suitMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    metalness: 0.12,
    roughness: 0.26,
    clearcoat: 0.65,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x8b5cf6,
    metalness: 0.55,
    roughness: 0.3,
    emissive: 0x6d28d9,
    emissiveIntensity: 0.35,
  });
  const goldVisorMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    metalness: 0.96,
    roughness: 0.08,
    clearcoat: 1.0,
  });

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.36, 10, 18), suitMat);
  group.add(torso);

  // Chest control module
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.14), trimMat);
  chest.position.set(0, 0.04, 0.25);
  group.add(chest);

  // Helmet + reflective 24k gold visor
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.28, 22, 18), suitMat);
  helmet.position.set(0, 0.52, 0);
  group.add(helmet);

  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), goldVisorMat);
  visor.scale.set(1.05, 0.85, 0.85);
  visor.position.set(0.08, 0.53, 0.14);
  group.add(visor);

  // Raised superhero flight arms & angled legs
  const armGeo = new THREE.CapsuleGeometry(0.095, 0.32, 8, 12);
  const rightArm = new THREE.Mesh(armGeo, suitMat);
  rightArm.position.set(0.32, 0.28, 0.05);
  rightArm.rotation.z = -0.65;
  group.add(rightArm);

  const leftArm = new THREE.Mesh(armGeo, suitMat);
  leftArm.position.set(-0.34, 0.02, -0.05);
  leftArm.rotation.z = 0.52;
  group.add(leftArm);

  const legGeo = new THREE.CapsuleGeometry(0.11, 0.34, 8, 12);
  [-0.14, 0.14].forEach((xOff, i) => {
    const leg = new THREE.Mesh(legGeo, suitMat);
    leg.position.set(xOff, -0.46, i === 0 ? -0.05 : 0.05);
    leg.rotation.z = i === 0 ? 0.18 : -0.1;
    group.add(leg);
  });

  // Jetpack + twin glowing cyan ion plumes
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.22), trimMat);
  pack.position.set(-0.08, 0.06, -0.26);
  group.add(pack);

  const ionMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
  const ionPlumes: THREE.Mesh[] = [];
  [-0.12, 0.12].forEach((xOff) => {
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.65, 12), ionMat);
    plume.rotation.x = Math.PI;
    plume.position.set(-0.08 + xOff, -0.48, -0.26);
    group.add(plume);
    ionPlumes.push(plume);
  });

  // Orbital energy halo ring
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.022, 10, 36),
    new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.5 })
  );
  halo.rotation.x = Math.PI * 0.42;
  group.add(halo);

  // Tilt astronaut forward in flight pose
  group.rotation.z = -0.35;

  return {
    group,
    update(elapsed, dt, phase) {
      halo.rotation.z += dt * 1.8;
      group.rotation.y = Math.sin(elapsed * 2.1) * 0.35;
      ionPlumes.forEach((p, idx) => {
        p.visible = phase === 'flying';
        if (phase === 'flying') {
          p.scale.y = 0.8 + Math.sin(elapsed * 26 + idx) * 0.3;
        }
      });
    },
  };
}

/**
 * 4. Real 3D Tactical Helicopter (Helicopter X)
 */
function buildHelicopter3D(): CrashModel3DInstance {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f766e,
    metalness: 0.5,
    roughness: 0.22,
    clearcoat: 0.9,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.2,
    roughness: 0.06,
    clearcoat: 1.0,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.18,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.9,
    roughness: 0.22,
  });

  // Sculpted cabin fuselage
  const cabin = new THREE.Mesh(new THREE.SphereGeometry(0.42, 22, 16), bodyMat);
  cabin.scale.set(1.65, 0.92, 0.88);
  group.add(cabin);

  // Front glazed cockpit dome
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), glassMat);
  canopy.scale.set(1.25, 0.78, 0.84);
  canopy.position.set(0.32, 0.05, 0);
  group.add(canopy);

  // Tail boom + vertical tail fin
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.35, 12), bodyMat);
  boom.rotation.z = Math.PI / 2;
  boom.position.set(-0.98, 0.08, 0);
  group.add(boom);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.06), bodyMat);
  tailFin.position.set(-1.58, 0.22, 0);
  tailFin.rotation.z = 0.28;
  group.add(tailFin);

  // Landing skids
  [-0.32, 0.32].forEach((zOff) => {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 10), metalMat);
    skid.rotation.z = Math.PI / 2;
    skid.position.set(0.08, -0.48, zOff);
    group.add(skid);
  });

  // Main overhead spinning rotor mast + blades + blur disc
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.28, 12), metalMat);
  mast.position.set(0.05, 0.46, 0);
  group.add(mast);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0.05, 0.58, 0);
  const rotorBladeGeo = new THREE.BoxGeometry(2.4, 0.025, 0.11);
  const rb1 = new THREE.Mesh(rotorBladeGeo, metalMat);
  const rb2 = new THREE.Mesh(rotorBladeGeo, metalMat);
  rb2.rotation.y = Math.PI / 2;
  mainRotor.add(rb1, rb2);

  const rotorDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.22, 28),
    new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  rotorDisc.rotation.x = Math.PI / 2;
  mainRotor.add(rotorDisc);
  group.add(mainRotor);

  // Tail rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-1.62, 0.22, 0.09);
  const trBlade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.02), metalMat);
  const trBlade2 = trBlade.clone();
  trBlade2.rotation.z = Math.PI / 2;
  tailRotor.add(trBlade, trBlade2);
  group.add(tailRotor);

  return {
    group,
    update(_elapsed, dt, phase) {
      const speed = phase === 'waiting' ? 12 : 30;
      mainRotor.rotation.y += dt * speed;
      tailRotor.rotation.z += dt * speed * 1.6;
    },
  };
}

/**
 * 5. Real 3D Turbo Rocket / Ballistic Missile (Pepeta / Bazooka)
 */
function buildRocket3D(primaryHex: number, noseHex: number): CrashModel3DInstance {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: primaryHex,
    metalness: 0.55,
    roughness: 0.22,
    clearcoat: 0.9,
  });
  const noseMat = new THREE.MeshPhysicalMaterial({
    color: noseHex,
    metalness: 0.72,
    roughness: 0.18,
    clearcoat: 1.0,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 1.3, 20), bodyMat);
  body.rotation.z = -Math.PI / 2;
  group.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 20), noseMat);
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 0.96;
  group.add(nose);

  // 4 tail fins
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 0.045), noseMat);
    const angle = (i * Math.PI) / 2;
    fin.position.set(-0.52, Math.sin(angle) * 0.32, Math.cos(angle) * 0.32);
    fin.rotation.x = angle + Math.PI / 2;
    group.add(fin);
  }

  // Porthole window
  const windowMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 14, 14),
    new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, metalness: 0.3, roughness: 0.08, clearcoat: 1 })
  );
  windowMesh.position.set(0.28, 0.08, 0.2);
  group.add(windowMesh);

  // Roaring flame plume
  const flame = new THREE.Group();
  flame.position.set(-0.7, 0, 0);
  const outer = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 1.05, 14),
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 })
  );
  outer.rotation.z = Math.PI / 2;
  outer.position.x = -0.52;
  const inner = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.68, 12),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95 })
  );
  inner.rotation.z = Math.PI / 2;
  inner.position.x = -0.34;
  flame.add(outer, inner);
  group.add(flame);

  return {
    group,
    update(elapsed, dt, phase) {
      group.rotation.x += dt * (phase === 'flying' ? 2.4 : 0.4);
      flame.visible = phase === 'flying';
      if (phase === 'flying') {
        flame.scale.set(0.85 + Math.sin(elapsed * 32) * 0.25, 1, 1);
      }
    },
  };
}

/**
 * 6. Real 3D Glossy Hot-Air Balloon (Balloon)
 */
function buildBalloon3D(): CrashModel3DInstance {
  const group = new THREE.Group();

  const envelopeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf97316,
    metalness: 0.22,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const goldRibMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    metalness: 0.85,
    roughness: 0.22,
  });
  const basketMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    metalness: 0.1,
    roughness: 0.85,
  });

  const envelope = new THREE.Mesh(new THREE.SphereGeometry(0.88, 28, 24), envelopeMat);
  envelope.scale.set(1, 1.18, 1);
  envelope.position.y = 0.28;
  group.add(envelope);

  // Decorative gold meridian ribs
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.89, 0.022, 8, 28), goldRibMat);
    rib.scale.set(1, 1.18, 1);
    rib.rotation.y = (i * Math.PI) / 6;
    rib.position.y = 0.28;
    group.add(rib);
  }

  // Burner collar + glowing flame
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.18, 16), goldRibMat);
  collar.position.y = -0.76;
  group.add(collar);

  const burnerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.26, 12),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  burnerFlame.position.y = -0.9;
  group.add(burnerFlame);

  // Wicker basket
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.36), basketMat);
  basket.position.y = -1.2;
  group.add(basket);

  return {
    group,
    update(elapsed, dt, phase, mult) {
      group.rotation.y += dt * 0.65;
      const swell = phase === 'waiting' ? 0.82 : Math.min(1.85, 0.88 + Math.log(Math.max(1, mult)) * 0.42);
      const breathe = phase === 'flying' ? 1 + Math.sin(elapsed * 8) * 0.025 : 1;
      group.scale.setScalar(swell * breathe);
      burnerFlame.scale.y = phase === 'flying' ? 0.9 + Math.sin(elapsed * 22) * 0.35 : 0.4;
      group.visible = phase !== 'crashed';
    },
  };
}

/**
 * 7. Real 3D Sports Balls (Football X & Cricket X)
 */
function buildSportsBall3D(kind: 'football' | 'cricket', maxAnisotropy: number): CrashModel3DInstance {
  const group = new THREE.Group();
  const tex = kind === 'football' ? makeFootballTexture(maxAnisotropy) : makeCricketTexture(maxAnisotropy);
  const ballMat = new THREE.MeshPhysicalMaterial({
    map: tex,
    metalness: 0.08,
    roughness: kind === 'football' ? 0.32 : 0.24,
    clearcoat: 0.65,
    clearcoatRoughness: 0.15,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.56, 28, 24), ballMat);
  group.add(sphere);

  // Dynamic glowing aura ring around ball
  const aura = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.025, 10, 32),
    new THREE.MeshBasicMaterial({
      color: kind === 'football' ? 0x22c55e : 0xfacc15,
      transparent: true,
      opacity: 0.55,
    })
  );
  group.add(aura);

  return {
    group,
    update(_elapsed, dt, phase) {
      const spin = phase === 'flying' ? 8.5 : 1.2;
      sphere.rotation.x += dt * spin;
      sphere.rotation.y += dt * spin * 0.7;
      aura.rotation.z -= dt * 3.5;
      aura.rotation.x += dt * 1.4;
    },
  };
}

export function createCrashModel3D(
  gameId: string,
  accentColor: string,
  maxAnisotropy: number
): CrashModel3DInstance {
  const accentHex = new THREE.Color(accentColor || '#E50914').getHex();

  switch (gameId) {
    case 'aviator':
      return buildPropPlane3D(0xe50914, 0xffffff, false);
    case 'aero':
      return buildPropPlane3D(0x6366f1, 0xe0e7ff, true);
    case 'aviatrix':
      return buildPropPlane3D(0x06b6d4, 0xffffff, false);
    case 'aviarush':
      return buildPropPlane3D(0x2563eb, 0xfacc15, false);
    case 'jetx':
      return buildSupersonicJet3D(0xf97316, false);
    case 'jetx3': {
      // Three parallel 3D spacejets flying in formation!
      const formation = new THREE.Group();
      const j1 = buildSupersonicJet3D(0x22d3ee, false);
      const j2 = buildSupersonicJet3D(0xf97316, false);
      const j3 = buildSupersonicJet3D(0xec4899, false);
      j1.group.scale.setScalar(0.68);
      j2.group.scale.setScalar(0.78);
      j3.group.scale.setScalar(0.68);
      j1.group.position.set(-0.55, 0.85, -0.4);
      j2.group.position.set(0.2, 0, 0.25);
      j3.group.position.set(-0.45, -0.85, -0.2);
      formation.add(j1.group, j2.group, j3.group);
      return {
        group: formation,
        update(elapsed, dt, phase, mult) {
          j1.update(elapsed, dt, phase, mult);
          j2.update(elapsed + 0.4, dt, phase, mult);
          j3.update(elapsed + 0.8, dt, phase, mult);
        },
      };
    }
    case 'avionix-1':
      return buildSupersonicJet3D(0x10b981, true);
    case 'spaceman':
      return buildSpaceman3D();
    case 'helicopterx':
      return buildHelicopter3D();
    case 'pepeta':
      return buildRocket3D(0x10b981, 0xfacc15);
    case 'bazooka':
      return buildRocket3D(0xdc2626, 0xf8fafc);
    case 'balloon':
      return buildBalloon3D();
    case 'footballx':
      return buildSportsBall3D('football', maxAnisotropy);
    case 'cricketx':
      return buildSportsBall3D('cricket', maxAnisotropy);
    default:
      return buildPropPlane3D(accentHex, 0xffffff, false);
  }
}
