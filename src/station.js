import * as THREE from 'three';
import { WORLD, STATIONS } from './config.js';
import {
  makeWallTexture, makeFloorTexture, makeTactileTexture, makeStationSign, makeAdTexture,
  makeExitTexture, makeLabelTexture, makeRouteTexture, makeVendingTexture, makeArcadeTexture,
  makeGlowTexture
} from './textures.js';

const CEIL_Y = 6.15;

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.82, metalness: 0.08, ...extra });
}

function basic(color, extra = {}) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(color), ...extra });
}

function addBox(parent, w, h, d, material, x, y, z, rotation = null) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  if (rotation) mesh.rotation.set(rotation[0] || 0, rotation[1] || 0, rotation[2] || 0);
  parent.add(mesh);
  return mesh;
}

function addCylinder(parent, radiusTop, radiusBottom, height, material, x, y, z, rotation = null, segments = 14, openEnded = false) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments, 1, openEnded), material);
  mesh.position.set(x, y, z);
  if (rotation) mesh.rotation.set(rotation[0] || 0, rotation[1] || 0, rotation[2] || 0);
  parent.add(mesh);
  return mesh;
}

function cylinderBetween(parent, a, b, radius, material, segments = 10) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, segments), material);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

function addBillboardPlane(parent, w, h, material, x, y, z, ry = 0, rx = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

export function buildStation(config, stationIndex = 0) {
  const theme = config.theme;
  const group = new THREE.Group();
  group.name = `station-${config.id}`;
  const colliders = [];
  const flickers = [];
  const looseTextures = [];

  const baseWallTex = makeWallTexture(theme);
  const baseFloorTex = makeFloorTexture(theme);
  const baseTactileTex = makeTactileTexture();
  const exitTex = makeExitTexture('EXIT');
  const signTex = makeStationSign(config);
  const routeTex = makeRouteTexture(STATIONS, stationIndex % STATIONS.length);
  looseTextures.push(baseWallTex, baseFloorTex, baseTactileTex, exitTex, signTex, routeTex);

  const M = {
    floor: std('#ffffff', { map: baseFloorTex, roughness: 0.58, metalness: 0.16 }),
    tactile: std('#ffffff', { map: baseTactileTex, roughness: 0.66, metalness: 0.05 }),
    wallUpper: std(theme.wallUpper, { roughness: 0.94, metalness: 0.02 }),
    trim: std(theme.trim, { roughness: 0.72, metalness: 0.12 }),
    darkMetal: std('#1a2124', { roughness: 0.5, metalness: 0.62 }),
    steel: std('#8d999e', { roughness: 0.34, metalness: 0.86 }),
    rail: std('#9ba6aa', { roughness: 0.28, metalness: 0.92 }),
    sleeper: std('#393b39', { roughness: 0.96, metalness: 0.02 }),
    ballast: std('#1d1d1b', { roughness: 1.0, metalness: 0.0 }),
    bedBase: std('#131413', { roughness: 1.0, metalness: 0.0 }),
    wood: std('#6f5138', { roughness: 0.72, metalness: 0.04 }),
    woodDark: std('#4b3525', { roughness: 0.78, metalness: 0.04 }),
    ceiling: std(theme.ceiling, { roughness: 0.96, metalness: 0.02 }),
    beam: std('#20292b', { roughness: 0.9, metalness: 0.08 }),
    pillar: std(theme.pillar, { roughness: 0.58, metalness: 0.22 }),
    pillarTrim: std(theme.pillarTrim, { roughness: 0.6, metalness: 0.2 }),
    hazard: std(theme.hazard, { roughness: 0.64, metalness: 0.05 }),
    black: std('#050808', { roughness: 1, metalness: 0 }),
    tunnelDark: std('#070b0c', { roughness: 1, metalness: 0 }),
    pipe: std(theme.trim, { roughness: 0.45, metalness: 0.55 }),
    pipeAccent: std(theme.accent, { roughness: 0.42, metalness: 0.45 }),
    redLamp: basic('#ff4938', { toneMapped: false }),
    orangeLamp: basic('#ff9a3d', { toneMapped: false }),
    amberLamp: basic(theme.hazard, { toneMapped: false }),
    accentLine: basic(theme.accent, { toneMapped: false }),
    puddle: std(theme.puddle, { roughness: 0.08, metalness: 0.78, transparent: true, opacity: 0.72, depthWrite: false })
  };

  const wallMaterial = (width) => {
    const map = baseWallTex.clone();
    map.repeat.set(Math.max(0.2, width / 6.4), 1);
    map.needsUpdate = true;
    return std('#ffffff', { map, roughness: 0.42, metalness: 0.1 });
  };

  // ---------------------------------------------------------------------------
  // Platform floor & tactile edge
  // ---------------------------------------------------------------------------
  const platLen = 68;
  const platDepth = 6.05;
  baseFloorTex.repeat.set(platLen / 4, platDepth / 4);
  addBox(group, platLen, 0.4, platDepth, M.floor, 0, -0.2, -2.8);
  // Platform edge face strip
  addBox(group, platLen, 0.13, 0.14, M.steel, 0, -0.07, 0.21);
  addBox(group, platLen, 0.16, 0.22, M.trim, 0, 0.075, -5.72);

  baseTactileTex.repeat.set(platLen / 0.8, 1);
  addBox(group, platLen - 0.1, 0.03, 0.52, M.tactile, 0, 0.016, -0.11);

  // Puddles
  if (config.puddles) {
    for (const p of config.puddles) {
      const geom = new THREE.CircleGeometry(1, 26);
      const mesh = new THREE.Mesh(geom, M.puddle);
      mesh.rotation.x = -Math.PI / 2;
      mesh.scale.set(p.rx, p.rz, 1);
      mesh.position.set(p.x, 0.011, p.z);
      mesh.renderOrder = 1;
      group.add(mesh);
      // subtle rim
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.96, 1.0, 28), basic(theme.accent, { transparent: true, opacity: 0.18, depthWrite: false }));
      rim.rotation.x = -Math.PI / 2;
      rim.scale.set(p.rx, p.rz, 1);
      rim.position.set(p.x, 0.012, p.z);
      group.add(rim);
    }
  }

  // Loose papers on floor
  const paperMat = basic('#d7d0bd', { side: THREE.DoubleSide });
  const paperData = [
    [-14.5, -1.4, 0.5], [9.4, -2.1, 2.1], [-3.1, -3.9, 1.2], [19.2, -3.1, 2.8], [-23.6, -2.4, 0.2], [4.8, -0.9, 2.5]
  ];
  for (const [px, pz, rot] of paperData) {
    const paper = addBillboardPlane(group, 0.32, 0.44, paperMat, px, 0.013, pz, 0, -Math.PI / 2, rot);
    paper.renderOrder = 2;
  }

  // ---------------------------------------------------------------------------
  // Track bed, sleepers, rails, third rail
  // ---------------------------------------------------------------------------
  const trackLen = 108;
  addBox(group, trackLen, 0.25, 12.2, M.bedBase, 0, -0.855, 6.25);
  addBox(group, trackLen, 0.16, 12.0, M.ballast, 0, -0.8, 6.25);

  // Ballast stones (instanced low-poly chunks)
  {
    const stoneGeom = new THREE.DodecahedronGeometry(0.12, 0);
    const stoneMat = std('#4a4942', { roughness: 1, metalness: 0 });
    const count = 260;
    const inst = new THREE.InstancedMesh(stoneGeom, stoneMat, count);
    const dummy = new THREE.Object3D();
    let seed = 7123;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < count; i++) {
      dummy.position.set((rnd() - 0.5) * 98, -0.72 + rnd() * 0.025, 0.45 + rnd() * 11.4);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      const s = 0.5 + rnd() * 1.4;
      dummy.scale.set(s, 0.38 + rnd() * 0.35, s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  // Sleepers
  {
    const sleeperGeom = new THREE.BoxGeometry(0.26, 0.1, 10.9);
    const count = 86;
    const inst = new THREE.InstancedMesh(sleeperGeom, M.sleeper, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      dummy.position.set(-53 + i * 1.25, -0.69, 6.25);
      dummy.rotation.set(0, (i % 7) * 0.005, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  // Rails: near track and far track
  for (const z of [1.68, 3.56, 6.58, 8.5]) {
    addBox(group, trackLen, 0.13, 0.11, M.rail, 0, -0.56, z);
    addBox(group, trackLen, 0.04, 0.05, M.steel, 0, -0.485, z - 0.02);
  }
  // Third rail with cover board
  addBox(group, trackLen, 0.12, 0.16, M.rail, 0, -0.56, 4.48);
  addBox(group, trackLen, 0.035, 0.24, M.hazard, 0, -0.46, 4.48);
  // Thin cable conduit along platform edge underside
  addCylinder(group, 0.045, 0.045, 68, M.darkMetal, 0, -0.28, 0.12, [0, 0, Math.PI / 2], 8);
  // Edge strip light
  addBox(group, 66.5, 0.045, 0.035, M.accentLine, 0, -0.115, 0.3);

  // ---------------------------------------------------------------------------
  // Back wall with stair portals
  // ---------------------------------------------------------------------------
  const wallZ = -5.98;
  const wallFaceZ = -5.86;
  const portalHalf = 1.85;
  const portalTop = 3.28;
  const portalCenters = WORLD.PORTALS;
  const wallSegments = [
    [-34, portalCenters[0] - portalHalf],
    [portalCenters[0] + portalHalf, portalCenters[1] - portalHalf],
    [portalCenters[1] + portalHalf, 34]
  ];

  for (const [x0, x1] of wallSegments) {
    const width = x1 - x0;
    const cx = (x0 + x1) / 2;
    const lowerMat = wallMaterial(width);
    addBox(group, width, 3.42, 0.28, lowerMat, cx, 1.71, wallZ);
    addBox(group, width, CEIL_Y - 3.42, 0.28, M.wallUpper, cx, 3.42 + (CEIL_Y - 3.42) / 2, wallZ);
    addBox(group, width, 0.12, 0.2, M.trim, cx, 3.46, wallFaceZ + 0.02);
    addBox(group, width, 0.22, 0.14, M.darkMetal, cx, 0.11, wallFaceZ + 0.03);
  }
  // end margin walls
  addBox(group, 0.6, CEIL_Y, 0.3, M.wallUpper, -33.9, CEIL_Y / 2, wallZ);
  addBox(group, 0.6, CEIL_Y, 0.3, M.wallUpper, 33.9, CEIL_Y / 2, wallZ);

  // Stair portals
  for (const px of portalCenters) {
    // Wall above portal
    addBox(group, portalHalf * 2 + 0.6, CEIL_Y - portalTop - 0.2, 0.28, M.wallUpper, px, portalTop + 0.2 + (CEIL_Y - portalTop - 0.2) / 2, wallZ);
    // Frame
    const frameMat = std(theme.pillar, { roughness: 0.5, metalness: 0.35 });
    addBox(group, 0.3, portalTop + 0.25, 0.36, frameMat, px - portalHalf - 0.1, (portalTop + 0.25) / 2, wallFaceZ - 0.06);
    addBox(group, 0.3, portalTop + 0.25, 0.36, frameMat, px + portalHalf + 0.1, (portalTop + 0.25) / 2, wallFaceZ - 0.06);
    addBox(group, portalHalf * 2 + 0.56, 0.28, 0.4, frameMat, px, portalTop + 0.1, wallFaceZ - 0.06);
    addBox(group, portalHalf * 2 + 0.1, 0.1, 0.42, M.trim, px, portalTop + 0.28, wallFaceZ - 0.04);
    // Hazard posts at base
    addBox(group, 0.2, 0.9, 0.05, M.hazard, px - portalHalf + 0.08, 0.45, wallFaceZ + 0.14);
    addBox(group, 0.2, 0.9, 0.05, M.hazard, px + portalHalf - 0.08, 0.45, wallFaceZ + 0.14);

    // Dark stairwell interior
    const sg = new THREE.Group();
    group.add(sg);
    addBox(sg, portalHalf * 2 + 0.2, portalTop + 0.4, 0.1, M.tunnelDark, px, portalTop / 2, wallZ - 2.5);
    addBox(sg, 0.12, portalTop + 0.3, 2.7, M.wallUpper, px - portalHalf - 0.02, portalTop / 2, wallZ - 1.2);
    addBox(sg, 0.12, portalTop + 0.3, 2.7, M.wallUpper, px + portalHalf + 0.02, portalTop / 2, wallZ - 1.2);
    addBox(sg, portalHalf * 2 + 0.2, 0.1, 2.7, M.tunnelDark, px, portalTop + 0.1, wallZ - 1.2);
    // stairs
    for (let i = 0; i < 6; i++) {
      const h = 0.15 * (i + 1);
      addBox(sg, portalHalf * 2 - 0.15, h, 0.42, std(i % 2 ? '#4b504c' : '#555b57', { roughness: 0.9 }), px, h / 2, wallZ - 0.14 - i * 0.4);
      addBox(sg, portalHalf * 2 - 0.15, 0.025, 0.04, M.trim, px, h + 0.012, wallZ - 0.34 - i * 0.4);
    }
    // handrails
    const railMat = M.steel;
    const yA = 0.98;
    const yB = 2.05;
    cylinderBetween(sg, [px - 1.45, yA, wallZ + 0.05], [px - 1.45, yB, wallZ - 2.2], 0.035, railMat, 8);
    cylinderBetween(sg, [px + 1.45, yA, wallZ + 0.05], [px + 1.45, yB, wallZ - 2.2], 0.035, railMat, 8);
    for (let i = 0; i < 4; i++) {
      const z = wallZ - 0.1 - i * 0.65;
      const baseY = 0.15 * (Math.min(5, i + 1));
      addCylinder(sg, 0.035, 0.035, 1.1, railMat, px - 1.45, baseY + 0.55, z, null, 8);
      addCylinder(sg, 0.035, 0.035, 1.1, railMat, px + 1.45, baseY + 0.55, z, null, 8);
    }
    // Portal light
    const pLight = new THREE.PointLight(new THREE.Color('#ffb066'), 7, 6.5, 1.8);
    pLight.position.set(px, 2.55, wallZ - 1.25);
    group.add(pLight);
    // Inner step shadow plane
  }

  // EXIT signs above portals
  const exitMat = new THREE.MeshBasicMaterial({ map: exitTex, toneMapped: false });
  for (const px of portalCenters) {
    addBox(group, 2.35, 0.74, 0.12, M.darkMetal, px, 4.0, wallFaceZ - 0.04);
    addBillboardPlane(group, 2.2, 0.68, exitMat, px, 4.0, wallFaceZ + 0.025);
    // little brackets
    addBox(group, 0.05, 0.32, 0.05, M.steel, px - 0.9, 4.45, wallFaceZ - 0.04);
    addBox(group, 0.05, 0.32, 0.05, M.steel, px + 0.9, 4.45, wallFaceZ - 0.04);
  }

  // Station sign
  {
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false });
    addBox(group, 14.1, 2.36, 0.14, M.darkMetal, 0, 4.74, wallFaceZ - 0.04);
    addBillboardPlane(group, 13.8, 2.16, signMat, 0, 4.74, wallFaceZ + 0.045);
    // small downlights under sign
    addBox(group, 11.5, 0.045, 0.08, M.amberLamp, 0, 3.56, wallFaceZ + 0.08);
  }

  // Ad posters
  for (const ad of config.ads) {
    const tex = makeAdTexture(ad);
    looseTextures.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.62, metalness: 0.05,
      emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.22
    });
    addBox(group, 1.92, 2.58, 0.09, M.darkMetal, ad.x, 2.42, wallFaceZ - 0.02);
    addBillboardPlane(group, 1.74, 2.4, mat, ad.x, 2.42, wallFaceZ + 0.035);
    addBox(group, 1.3, 0.035, 0.14, M.darkMetal, ad.x, 3.76, wallFaceZ + 0.04);
    addBox(group, 1.05, 0.025, 0.05, M.amberLamp, ad.x, 3.745, wallFaceZ + 0.08);
  }

  // Route map board next to station sign
  {
    const x = portalCenters[1] > 0 ? -15.1 : 15.1;
    const mapMat = new THREE.MeshStandardMaterial({
      map: routeTex, roughness: 0.55, metalness: 0.05,
      emissive: new THREE.Color('#ffffff'), emissiveMap: routeTex, emissiveIntensity: 0.2
    });
    addBox(group, 1.72, 1.2, 0.08, M.darkMetal, x, 4.72, wallFaceZ - 0.02);
    addBillboardPlane(group, 1.58, 0.99, mapMat, x, 4.72, wallFaceZ + 0.03);
  }

  // ---------------------------------------------------------------------------
  // Pillars
  // ---------------------------------------------------------------------------
  for (const px of config.pillars) {
    const pz = config.pillarZ ?? -3.65;
    const pg = new THREE.Group();
    pg.position.set(px, 0, pz);
    group.add(pg);
    addBox(pg, 0.56, 5.5, 0.56, M.pillar, 0, 2.75, 0);
    addBox(pg, 0.82, 0.3, 0.82, M.pillarTrim, 0, 0.15, 0);
    addBox(pg, 0.72, 0.16, 0.72, M.pillarTrim, 0, 0.4, 0);
    addBox(pg, 0.84, 0.28, 0.84, M.pillarTrim, 0, 5.68, 0);
    addBox(pg, 0.72, 0.14, 0.72, M.darkMetal, 0, 5.45, 0);
    addBox(pg, 0.62, 0.12, 0.62, M.trim, 0, 1.22, 0);
    addBox(pg, 0.62, 0.1, 0.62, M.trim, 0, 3.15, 0);
    // Safety stripe wrap
    addBox(pg, 0.585, 0.5, 0.585, M.hazard, 0, 1.62, 0);
    // Accent edge strips (front and back)
    const stripMat = std(theme.accent, { roughness: 0.35, metalness: 0.3, emissive: new THREE.Color(theme.accent), emissiveIntensity: 0.3 });
    addBox(pg, 0.07, 3.2, 0.025, stripMat, 0, 3.55, 0.295);
    addBox(pg, 0.07, 3.2, 0.025, stripMat, 0, 3.55, -0.295);
    colliders.push({ x: px, z: pz, r: 0.52 });
  }

  // ---------------------------------------------------------------------------
  // Benches
  // ---------------------------------------------------------------------------
  const benchSeatY = 0.48;
  for (const bx of config.benches) {
    const bg = new THREE.Group();
    bg.position.set(bx, 0, -5.35);
    group.add(bg);
    // Frame legs
    for (const lx of [-0.84, 0.84]) {
      addBox(bg, 0.08, 0.48, 0.52, M.darkMetal, lx, 0.24, 0.1);
      addBox(bg, 0.08, 0.7, 0.08, M.darkMetal, lx, 0.75, -0.26, [-0.16, 0, 0]);
      addBox(bg, 0.06, 0.48, 0.08, M.steel, lx, 0.72, 0.14);
    }
    // Seat slats
    for (let i = 0; i < 3; i++) {
      addBox(bg, 2.15, 0.055, 0.14, i === 1 ? M.wood : M.woodDark, 0, benchSeatY, -0.08 + i * 0.16);
    }
    // Back slats
    for (let i = 0; i < 3; i++) {
      addBox(bg, 2.15, 0.12, 0.05, i === 1 ? M.wood : M.woodDark, 0, 0.68 + i * 0.18, -0.29 - i * 0.022, [-0.16, 0, 0]);
    }
    // Center armrest
    const arm = addBox(bg, 0.055, 0.08, 0.56, M.steel, 0, 0.69, 0.08);
    addBox(bg, 0.055, 0.2, 0.055, M.steel, 0, 0.57, 0.32);
    arm.renderOrder = 0;
    // Back top rail
    addBox(bg, 2.2, 0.055, 0.07, M.steel, 0, 1.16, -0.345);
  }

  // Trash bins along wall
  for (const tx of [-24.8, -2.4, 22.2, 23.6]) {
    if (config.vending && Math.abs(tx - config.vending) < 1.2) continue;
    const bin = addCylinder(group, 0.25, 0.22, 0.76, M.darkMetal, tx, 0.38, -5.4, null, 12);
    addCylinder(group, 0.27, 0.27, 0.06, M.steel, tx, 0.78, -5.4, null, 12);
    addCylinder(group, 0.18, 0.18, 0.02, M.black, tx, 0.815, -5.4, null, 12);
    bin.renderOrder = 0;
  }

  // ---------------------------------------------------------------------------
  // Vending machine
  // ---------------------------------------------------------------------------
  const vendingTitles = { 'harbor-row': 'NIGHT OWL', 'central-conduit': 'DEEP WATER', 'flooded-arcade': 'TOKENS', 'generator-vault': 'VOLT' };
  if (config.vending !== undefined) {
    const vx = config.vending;
    const vTex = makeVendingTexture(vendingTitles[config.id] || 'NIGHT OWL', theme.accent);
    looseTextures.push(vTex);
    const vMat = new THREE.MeshStandardMaterial({
      map: vTex, roughness: 0.35, metalness: 0.15,
      emissive: new THREE.Color('#ffffff'), emissiveMap: vTex, emissiveIntensity: 0.62
    });
    addBox(group, 1.16, 2.08, 0.72, std('#102024', { roughness: 0.4, metalness: 0.45 }), vx, 1.04, -5.42);
    addBox(group, 1.24, 0.16, 0.8, M.darkMetal, vx, 2.12, -5.42);
    addBox(group, 1.24, 0.14, 0.8, M.steel, vx, 0.07, -5.42);
    addBillboardPlane(group, 1.06, 1.93, vMat, vx, 1.08, -5.045);
    addBox(group, 0.12, 2.2, 0.82, std(theme.accent, { roughness: 0.45, metalness: 0.3 }), vx - 0.62, 1.08, -5.42);
    addBox(group, 0.05, 1.9, 0.05, M.black, vx, 1.08, -5.03);
  }

  // ---------------------------------------------------------------------------
  // Station-specific set dressing
  // ---------------------------------------------------------------------------
  // Wall pipes (shared across all stations, bigger for conduit)
  const bigPipes = config.extras?.type === 'conduit';
  const pipeY = [3.92, 4.16];
  for (let i = 0; i < 2; i++) {
    const r = bigPipes ? (i === 0 ? 0.14 : 0.1) : 0.075;
    addCylinder(group, r, r, 67.4, i === 0 ? M.pipe : M.darkMetal, 0, pipeY[i], -5.72, [0, 0, Math.PI / 2], 10);
  }
  if (bigPipes) {
    addCylinder(group, 0.09, 0.09, 67.4, M.pipeAccent, 0, 3.64, -5.7, [0, 0, Math.PI / 2], 10);
    for (const vx of [-26, -10, 10, 26]) {
      // Valve wheel
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 20), M.pipeAccent);
      wheel.position.set(vx, 3.95, -5.52);
      group.add(wheel);
      addCylinder(group, 0.06, 0.06, 0.25, M.steel, vx, 3.95, -5.63, [Math.PI / 2, 0, 0], 8);
      addBox(group, 0.56, 0.04, 0.04, M.steel, vx, 3.95, -5.51);
      addBox(group, 0.04, 0.56, 0.04, M.steel, vx, 3.95, -5.51);
    }
  }
  for (const bx of [-28, -14, 0, 14, 28]) {
    addBox(group, 0.12, 0.55, 0.16, M.darkMetal, bx, 4.04, -5.72);
  }
  // Vertical downpipes
  for (const dx of [-31.5, 31.5, -16.9, 16.9]) {
    addCylinder(group, 0.06, 0.06, 3.65, M.pipe, dx, 1.82, -5.7, null, 8);
    addBox(group, 0.24, 0.08, 0.24, M.darkMetal, dx, 0.45, -5.68);
  }

  if (config.extras?.type === 'arcade' && config.arcade) {
    for (const cab of config.arcade) {
      const cg = new THREE.Group();
      cg.position.set(cab.x, 0, -5.32);
      group.add(cg);
      const bodyMat = std('#151021', { roughness: 0.46, metalness: 0.35 });
      const trimMat = std(cab.color, { roughness: 0.4, metalness: 0.25, emissive: new THREE.Color(cab.color), emissiveIntensity: 0.55 });
      addBox(cg, 0.92, 1.9, 0.76, bodyMat, 0, 0.95, 0);
      addBox(cg, 0.98, 0.12, 0.82, trimMat, 0, 1.95, 0);
      addBox(cg, 0.98, 0.06, 0.82, M.darkMetal, 0, 0.06, 0);
      addBox(cg, 0.86, 0.9, 0.06, trimMat, 0, 0.7, 0.4);
      // Marquee
      const mTex = makeArcadeTexture(cab.title, cab.color);
      looseTextures.push(mTex);
      const mMat = new THREE.MeshBasicMaterial({ map: mTex, toneMapped: false });
      addBox(cg, 0.86, 0.42, 0.1, M.black, 0, 1.72, 0.38, [-0.18, 0, 0]);
      addBillboardPlane(cg, 0.8, 0.36, mMat, 0, 1.72, 0.44, 0, -0.18, 0);
      // Screen
      const sTex = makeLabelTexture('INSERT COIN', { width: 512, height: 384, bg: '#061421', fg: '#6ff5ff', accent: cab.color, sub: '1 CREDIT', letterSpacing: 1, border: true });
      looseTextures.push(sTex);
      const sMat = new THREE.MeshBasicMaterial({ map: sTex, toneMapped: false });
      addBox(cg, 0.84, 0.62, 0.12, M.black, 0, 1.28, 0.3, [-0.14, 0, 0]);
      addBillboardPlane(cg, 0.74, 0.54, sMat, 0, 1.28, 0.37, 0, -0.14, 0);
      // Control deck
      addBox(cg, 0.92, 0.14, 0.56, trimMat, 0, 0.92, 0.52, [0.12, 0, 0]);
      addBox(cg, 0.92, 0.05, 0.58, M.black, 0, 1.0, 0.52, [0.12, 0, 0]);
      // Joystick + buttons
      addCylinder(cg, 0.025, 0.025, 0.2, M.steel, -0.2, 1.1, 0.5, null, 8);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), basic(cab.color, { toneMapped: false }));
      ball.position.set(-0.2, 1.21, 0.5);
      cg.add(ball);
      for (let b = 0; b < 3; b++) {
        const btn = addCylinder(cg, 0.045, 0.045, 0.04, basic(['#ff3d6e', '#ffcf33', '#33e0cf'][b], { toneMapped: false }), 0.05 + b * 0.13, 1.06, 0.46 + b * 0.015, null, 12);
        btn.rotation.x = 0.12;
      }
      // Stool
      addCylinder(cg, 0.2, 0.18, 0.08, std('#7f1f3f', { roughness: 0.55 }), 0, 0.52, 0.95, null, 14);
      addCylinder(cg, 0.035, 0.045, 0.5, M.steel, 0, 0.25, 0.95, null, 8);
      addCylinder(cg, 0.23, 0.23, 0.04, M.darkMetal, 0, 0.02, 0.95, null, 14);
      // Floor neon spill
      const spill = addBillboardPlane(cg, 1.7, 1.3, basic(cab.color, { transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 0.02, 1.0, 0, -Math.PI / 2, 0);
      spill.renderOrder = 2;
    }
  }

  if (config.extras?.type === 'generator' && config.generatorUnits) {
    for (const gx of config.generatorUnits) {
      const gg = new THREE.Group();
      gg.position.set(gx, 0, -5.22);
      group.add(gg);
      const genBody = std('#3b403f', { roughness: 0.56, metalness: 0.5 });
      const genYellow = std('#d99a26', { roughness: 0.6, metalness: 0.2 });
      addBox(gg, 2.2, 0.22, 1.04, M.darkMetal, 0, 0.11, 0.02);
      addBox(gg, 2.1, 1.1, 0.94, genBody, 0, 0.78, 0);
      addBox(gg, 2.16, 0.16, 1.0, genYellow, 0, 1.4, 0);
      addBox(gg, 0.5, 1.1, 0.96, genYellow, -0.94, 0.8, 0.005);
      // Vents
      for (let v = 0; v < 6; v++) {
        addBox(gg, 1.1, 0.06, 0.05, M.black, 0.24, 0.46 + v * 0.14, 0.49);
      }
      // Control panel
      addBox(gg, 0.36, 0.42, 0.05, M.black, -0.85, 1.04, 0.49);
      addCylinder(gg, 0.055, 0.055, 0.03, M.redLamp, -0.93, 1.12, 0.525, [Math.PI / 2, 0, 0], 12);
      addCylinder(gg, 0.055, 0.055, 0.03, M.amberLamp, -0.77, 1.12, 0.525, [Math.PI / 2, 0, 0], 12);
      addBox(gg, 0.06, 0.12, 0.06, M.steel, -0.85, 0.94, 0.53);
      // Exhaust stack to ceiling
      addCylinder(gg, 0.14, 0.14, 4.4, M.pipe, 0.56, 3.66, -0.2, null, 12);
      addCylinder(gg, 0.2, 0.2, 0.14, M.darkMetal, 0.56, 2.3, -0.2, null, 12);
      addCylinder(gg, 0.2, 0.2, 0.14, M.darkMetal, 0.56, 4.35, -0.2, null, 12);
      // Cable bundle to floor
      cylinderBetween(gg, [-0.7, 0.2, 0.5], [-1.3, 0.03, 1.25], 0.05, M.black, 8);
      cylinderBetween(gg, [-0.55, 0.2, 0.5], [-1.1, 0.03, 1.4], 0.045, std('#8b2b23', { roughness: 0.8 }), 8);
      // Warning label
      const wTex = makeLabelTexture('HIGH VOLTAGE', { width: 512, height: 160, bg: '#e4b137', fg: '#16120c', accent: '#16120c', sub: 'KEEP CLEAR · 6600V', fontSize: 74, border: false });
      looseTextures.push(wTex);
      addBillboardPlane(gg, 0.74, 0.23, new THREE.MeshStandardMaterial({ map: wTex, roughness: 0.55, emissive: '#ffffff', emissiveMap: wTex, emissiveIntensity: 0.15 }), 0.26, 1.12, 0.485);
      // small amber glow spill
      const spill = addBillboardPlane(gg, 3.2, 2.0, basic('#ff9a3d', { transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 0.025, 1.25, 0, -Math.PI / 2, 0);
      spill.renderOrder = 2;
    }
  }

  // Wet floor signs near puddles
  if (config.puddles) {
    const wfTex = makeLabelTexture('CAUTION', { width: 512, height: 640, bg: '#e7b328', fg: '#17140d', accent: '#17140d', sub: 'WET FLOOR', letterSpacing: 1, border: true });
    looseTextures.push(wfTex);
    const wfMat = new THREE.MeshStandardMaterial({ map: wfTex, roughness: 0.65, emissive: '#ffffff', emissiveMap: wfTex, emissiveIntensity: 0.12, side: THREE.DoubleSide });
    for (const p of config.puddles.slice(0, 2)) {
      const sx = p.x + p.rx * 0.85;
      const sz = p.z - p.rz * 0.65;
      const wf = new THREE.Group();
      wf.position.set(sx, 0, sz);
      wf.rotation.y = (p.x > 0 ? -0.35 : 0.4);
      group.add(wf);
      addBillboardPlane(wf, 0.36, 0.62, wfMat, 0, 0.29, 0.115, 0, -0.25, 0);
      addBillboardPlane(wf, 0.36, 0.62, wfMat, 0, 0.29, -0.115, Math.PI, 0.25, 0);
      colliders.push({ x: sx, z: sz, r: 0.28 });
    }
  }

  // ---------------------------------------------------------------------------
  // Ceiling, beams, lights
  // ---------------------------------------------------------------------------
  addBox(group, platLen, 0.3, 18.35, M.ceiling, 0, CEIL_Y + 0.15, 3.2);
  const beamXs = [-31, -23, -15, -7, 1, 9, 17, 25, 33];
  for (const bx of beamXs) {
    addBox(group, 0.38, 0.46, 18.1, M.beam, bx, CEIL_Y - 0.23, 3.2);
    // rivet plates
    addBox(group, 0.5, 0.12, 0.7, M.darkMetal, bx, CEIL_Y - 0.46, -3.6);
    addBox(group, 0.5, 0.12, 0.7, M.darkMetal, bx, CEIL_Y - 0.46, -1.2);
  }
  for (const bz of [-4.6, -2.5, -0.2, 3.6, 8.9]) {
    addBox(group, platLen, 0.3, 0.26, M.beam, 0, CEIL_Y - 0.15, bz);
  }

  const lightColor = new THREE.Color(theme.light);
  const fixtureXs = [-27, -19, -11, -3, 5, 13, 21, 29];
  const fixtureZ = -2.5;
  fixtureXs.forEach((fx, idx) => {
    const fg = new THREE.Group();
    fg.position.set(fx, CEIL_Y - 0.76, fixtureZ);
    group.add(fg);
    addBox(fg, 2.45, 0.13, 0.46, M.darkMetal, 0, 0, 0);
    addBox(fg, 2.3, 0.05, 0.34, std('#d7d2c4', { roughness: 0.5, metalness: 0.3 }), 0, -0.075, 0);
    const tubeMat = new THREE.MeshBasicMaterial({ color: lightColor.clone(), toneMapped: false });
    addBox(fg, 2.08, 0.07, 0.1, tubeMat, 0, -0.115, -0.095);
    addBox(fg, 2.08, 0.07, 0.1, tubeMat, 0, -0.115, 0.095);
    // Hanger rods
    addCylinder(fg, 0.022, 0.022, 0.78, M.steel, -0.85, 0.4, 0, null, 6);
    addCylinder(fg, 0.022, 0.022, 0.78, M.steel, 0.85, 0.4, 0, null, 6);
    // End caps
    addBox(fg, 0.08, 0.17, 0.5, M.darkMetal, -1.23, -0.02, 0);
    addBox(fg, 0.08, 0.17, 0.5, M.darkMetal, 1.23, -0.02, 0);

    let light = null;
    if (idx % 2 === 0) {
      light = new THREE.PointLight(lightColor, theme.lightIntensity, 21, 1.55);
      light.position.set(fx, CEIL_Y - 1.1, fixtureZ);
      group.add(light);
    }
    const faulty = idx === 2 || idx === 5 || (config.extras?.type === 'generator' && idx === 6);
    flickers.push({
      tubeMat, light, baseColor: lightColor.clone(),
      baseIntensity: theme.lightIntensity, faulty, seed: idx * 17.31 + 3.7, phase: idx * 1.37
    });
  });

  // Additional fill lights over the tracks and platform ends
  const trackLights = [[-22, 9.0], [0, 9.0], [22, 9.0]];
  for (const [tx, tz] of trackLights) {
    const l = new THREE.PointLight(lightColor, 24, 26, 1.6);
    l.position.set(tx, 4.6, tz);
    group.add(l);
    // emissive fixture on far wall / ceiling
    addBox(group, 1.6, 0.08, 0.16, M.amberLamp, tx, 5.55, tz);
  }
  // Hemisphere + ambient + soft directional fill
  const hemi = new THREE.HemisphereLight(new THREE.Color(theme.hemiSky), new THREE.Color(theme.hemiGround), theme.hemiIntensity);
  group.add(hemi);
  const ambient = new THREE.AmbientLight(new THREE.Color(theme.hemiSky), theme.ambient);
  group.add(ambient);
  const dir = new THREE.DirectionalLight(new THREE.Color(theme.light), 0.85);
  dir.position.set(8, 14, 4);
  dir.target.position.set(0, 0, -3);
  group.add(dir);
  group.add(dir.target);

  // ---------------------------------------------------------------------------
  // Far side wall & overhead details
  // ---------------------------------------------------------------------------
  {
    const farMat = wallMaterial(104);
    farMat.map.repeat.set(104 / 6.4, 1);
    addBox(group, 104, 3.42, 0.35, farMat, 0, 0.98, 12.4);
    addBox(group, 104, 3.0, 0.35, std(theme.wallUpper, { roughness: 0.95 }), 0, 4.68, 12.4);
    addBox(group, 104, 0.16, 0.45, M.trim, 0, 2.74, 12.32);
    // vertical pilasters
    for (let x = -48; x <= 48; x += 8) {
      addBox(group, 0.62, 6.1, 0.5, std(theme.pillar, { roughness: 0.7, metalness: 0.15 }), x, 2.35, 12.22);
      addBox(group, 0.75, 0.22, 0.6, M.trim, x, 0.35, 12.2);
    }
    // conduit along far wall
    for (const y of [3.15, 3.38]) {
      addCylinder(group, 0.065, 0.065, 103, M.darkMetal, 0, y, 12.16, [0, 0, Math.PI / 2], 8);
    }
    // glowing signal lamps on the far wall
    for (let x = -40; x <= 40; x += 10) {
      addBox(group, 0.34, 0.14, 0.08, x % 20 === 0 ? M.redLamp : M.amberLamp, x, 4.15, 12.15);
      addBox(group, 0.46, 0.24, 0.12, M.darkMetal, x, 4.15, 12.2);
    }
    // rail tunnel mouth facades at both ends
    for (const side of [-1, 1]) {
      const tx = side * 48.5;
      const mat = std('#1d2526', { roughness: 0.92, metalness: 0.05 });
      addBox(group, 1.4, 2.0, 12.6, mat, tx, 5.15, 6.25); // lintel
      addBox(group, 1.4, 5.3, 1.4, mat, tx, 2.05, 0.92); // edge pier
      addBox(group, 1.4, 5.3, 1.5, mat, tx, 2.05, 5.1);
      addBox(group, 1.4, 5.3, 2.8, mat, tx, 2.05, 10.8); // far pier
      addBox(group, 1.5, 0.24, 12.6, M.trim, tx - side * 0.05, 4.22, 6.25);
      // glowing signal inside tunnel mouth
      addBox(group, 0.1, 0.22, 0.22, side < 0 ? M.redLamp : M.amberLamp, tx + side * 0.75, 3.55, 3.0);
      // deep black planes to swallow the track
      const black = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 6.2), basic('#010303'));
      black.position.set(tx + side * 10, 2.2, 6.25);
      black.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(black);
      addBox(group, 22, 0.25, 12.6, basic('#020404'), tx + side * 10, 5.1, 6.25);
    }
  }

  // Platform end walls with service tunnel doorways
  for (const side of [-1, 1]) {
    const ex = side * 34.03;
    const endWidth = 6.3;
    // side portions around doorway (door center z = -2.85, half width 1.15, height 2.85)
    const doorZ = -2.85;
    const doorHalf = 1.15;
    const doorH = 2.85;
    const zMin = -5.96;
    const zMax = 0.22;
    const matSideA = wallMaterial((doorZ - doorHalf - zMin));
    addBox(group, 0.3, 3.42, (doorZ - doorHalf) - zMin, matSideA, ex, 1.71, (zMin + (doorZ - doorHalf)) / 2);
    addBox(group, 0.3, CEIL_Y - 3.42, (doorZ - doorHalf) - zMin, M.wallUpper, ex, 3.42 + (CEIL_Y - 3.42) / 2, (zMin + (doorZ - doorHalf)) / 2);
    const matSideB = wallMaterial(zMax - (doorZ + doorHalf));
    addBox(group, 0.3, 3.42, zMax - (doorZ + doorHalf), matSideB, ex, 1.71, ((doorZ + doorHalf) + zMax) / 2);
    addBox(group, 0.3, CEIL_Y - 3.42, zMax - (doorZ + doorHalf), M.wallUpper, ex, 3.42 + (CEIL_Y - 3.42) / 2, ((doorZ + doorHalf) + zMax) / 2);
    // Above door
    addBox(group, 0.3, CEIL_Y - doorH, doorHalf * 2, M.wallUpper, ex, doorH + (CEIL_Y - doorH) / 2, doorZ);
    addBox(group, 0.38, 0.16, doorHalf * 2 + 0.4, M.trim, ex, doorH + 0.08, doorZ);
    // Door frame
    addBox(group, 0.4, doorH, 0.22, M.darkMetal, ex - side * 0.06, doorH / 2, doorZ - doorHalf);
    addBox(group, 0.4, doorH, 0.22, M.darkMetal, ex - side * 0.06, doorH / 2, doorZ + doorHalf);
    addBox(group, 0.22, 0.16, doorHalf * 2, M.hazard, ex - side * 0.18, 0.08, doorZ);
    // Dark interior
    addBox(group, 0.06, doorH - 0.1, doorHalf * 2 - 0.1, M.tunnelDark, ex + side * 0.13, doorH / 2 - 0.05, doorZ);
    addBox(group, 3.2, doorH, 0.1, M.tunnelDark, ex + side * 1.75, doorH / 2, doorZ);
    addBox(group, 3.2, 0.1, doorHalf * 2 + 0.1, M.tunnelDark, ex + side * 1.75, doorH, doorZ);
    // Service sign
    const sTex = makeLabelTexture('SERVICE TUNNEL', { width: 768, height: 150, bg: '#121a1b', fg: '#e7dfcb', accent: theme.hazard, sub: 'AUTHORIZED CREW ONLY', fontSize: 68, border: true });
    looseTextures.push(sTex);
    addBillboardPlane(group, 1.9, 0.38, new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.6, emissive: '#ffffff', emissiveMap: sTex, emissiveIntensity: 0.25 }), ex - side * 0.17, 3.28, doorZ, side < 0 ? Math.PI / 2 : -Math.PI / 2);
    // Warning beacon above doorway
    addBox(group, 0.16, 0.17, 0.22, M.redLamp, ex - side * 0.2, doorH + 0.42, doorZ);
  }

  // Hanging direction signs
  {
    const dirTex = makeLabelTexture('TRAINS  →', { width: 768, height: 192, bg: '#091012', fg: '#f2ead7', accent: theme.accent, sub: 'KEEP CLEAR OF THE PLATFORM EDGE', fontSize: 92, border: true });
    looseTextures.push(dirTex);
    const dirMat = new THREE.MeshStandardMaterial({ map: dirTex, roughness: 0.55, metalness: 0.1, emissive: '#ffffff', emissiveMap: dirTex, emissiveIntensity: 0.28 });
    for (const sx of [-11.5, 11.5]) {
      const sg = new THREE.Group();
      sg.position.set(sx, 4.45, -0.95);
      group.add(sg);
      addBox(sg, 3.1, 0.72, 0.09, M.darkMetal, 0, 0, 0);
      addBillboardPlane(sg, 2.95, 0.62, dirMat, 0, 0, 0.05);
      addCylinder(sg, 0.02, 0.02, 1.3, M.steel, -1.15, 0.99, 0, null, 6);
      addCylinder(sg, 0.02, 0.02, 1.3, M.steel, 1.15, 0.99, 0, null, 6);
      addBox(sg, 0.12, 0.06, 0.16, M.amberLamp, -0.9, -0.4, 0.02);
      addBox(sg, 0.12, 0.06, 0.16, M.amberLamp, 0.9, -0.4, 0.02);
    }
  }

  // Cables and pipes along ceiling
  for (const cz of [-4.9, 0.6, 5.4, 10.6]) {
    addCylinder(group, 0.05, 0.05, 68, M.darkMetal, 0, CEIL_Y - 0.34, cz, [0, 0, Math.PI / 2], 8);
  }
  // Small red/teal indicator lights scattered on ceiling beams facing camera
  for (const bx of [-23, -7, 9, 25]) {
    addBox(group, 0.28, 0.09, 0.05, M.accentLine, bx, CEIL_Y - 0.23, -4.93);
  }

  // Ambient dust / haze sprites? Keep cheap: a few large soft additive glow billboards at fixtures (visual bloom fake)
  {
    const glowTex = makeGlowTexture(theme.light);
    looseTextures.push(glowTex);
    const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(theme.light), transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    for (const fx of fixtureXs) {
      const s = new THREE.Sprite(glowMat);
      s.position.set(fx, CEIL_Y - 0.92, fixtureZ);
      s.scale.set(3.6, 1.7, 1);
      group.add(s);
    }
  }

  // Point-light glows for arcade/vault ambiance
  if (config.extras?.type === 'arcade') {
    const neonA = new THREE.PointLight(new THREE.Color('#ff3d9a'), 12, 9, 1.7);
    neonA.position.set(-1, 2.2, -4.2);
    group.add(neonA);
    const neonB = new THREE.PointLight(new THREE.Color('#39e0d0'), 10, 8, 1.7);
    neonB.position.set(10, 2.2, -4.2);
    group.add(neonB);
  }

  function update(dt, time) {
    for (const f of flickers) {
      const t = time + f.phase;
      let level = 0.95 + 0.05 * Math.sin(t * 2.1 + f.seed);
      if (f.faulty) {
        const cycle = ((t * 0.31 + f.seed * 0.13) % 1 + 1) % 1;
        const buzz = Math.sin(t * 53.0 + f.seed * 4.1) * Math.sin(t * 17.3 + f.seed * 2.7);
        if (cycle > 0.78 && cycle < 0.9) level *= buzz > -0.15 ? 0.95 : 0.18;
        else if (cycle > 0.9 && cycle < 0.925) level *= 0.42;
        else level *= 0.94 + 0.06 * Math.abs(buzz);
      }
      const k = 0.3 + 0.7 * level;
      f.tubeMat.color.copy(f.baseColor).multiplyScalar(k);
      if (f.light) f.light.intensity = f.baseIntensity * level;
    }
  }

  function dispose() {
    const geos = new Set();
    const mats = new Set();
    const maps = new Set();
    group.traverse((obj) => {
      if (obj.geometry) geos.add(obj.geometry);
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) {
          mats.add(m);
          if (m.map) maps.add(m.map);
          if (m.emissiveMap) maps.add(m.emissiveMap);
        }
      }
    });
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of maps) t.dispose();
    for (const t of looseTextures) t.dispose();
    group.removeFromParent();
  }

  return {
    group,
    colliders,
    flickers,
    update,
    dispose,
    spawnPoints: {
      stairsLeft: { x: portalCenters[0], z: -5.3 },
      stairsRight: { x: portalCenters[1], z: -5.3 },
      tunnelLeft: { x: -31.6, z: -2.85 },
      tunnelRight: { x: 31.6, z: -2.85 }
    },
    meta: { config, stationIndex }
  };
}
