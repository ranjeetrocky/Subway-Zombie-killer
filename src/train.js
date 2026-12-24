import * as THREE from 'three';
import { WORLD } from './config.js';
import { makeLabelTexture, makeGlowTexture } from './textures.js';

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.78, metalness: 0.2, ...extra });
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
function addCyl(parent, rt, rb, height, material, x, y, z, rotation = null, segments = 14) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, height, segments), material);
  mesh.position.set(x, y, z);
  if (rotation) mesh.rotation.set(rotation[0] || 0, rotation[1] || 0, rotation[2] || 0);
  parent.add(mesh);
  return mesh;
}
function addPlane(parent, w, h, material, x, y, z, ry = 0, rx = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, 0);
  parent.add(mesh);
  return mesh;
}

const CAR_HALF = 13.0;
const SIDE_Z = 1.52;
const DOOR_Z = -1.5;

export class Train {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'subway-train';
    this.group.position.set(0, 0, WORLD.TRAIN_Z);
    this.group.visible = false;
    scene.add(this.group);

    this.doorOpen = 0;
    this.doorPanels = [];
    this.interiorLights = [];
    this.headlightSpots = [];
    this.looseTextures = [];
    this.time = 0;

    const M = {
      body: std('#202b2f', { roughness: 0.44, metalness: 0.62 }),
      bodyDark: std('#12191c', { roughness: 0.55, metalness: 0.55 }),
      bodyMid: std('#34474d', { roughness: 0.5, metalness: 0.48 }),
      accent: std('#2ea99a', { roughness: 0.42, metalness: 0.38, emissive: new THREE.Color('#2ea99a'), emissiveIntensity: 0.28 }),
      stripe: std('#ded7c4', { roughness: 0.55, metalness: 0.2 }),
      steel: std('#99a4a8', { roughness: 0.32, metalness: 0.86 }),
      darkMetal: std('#13191c', { roughness: 0.5, metalness: 0.68 }),
      interior: std('#d2ccbc', { roughness: 0.72, metalness: 0.05 }),
      interiorLower: std('#3c484d', { roughness: 0.62, metalness: 0.2 }),
      ceiling: std('#dcd7ca', { roughness: 0.8, metalness: 0.05 }),
      floor: std('#3f4649', { roughness: 0.58, metalness: 0.32 }),
      floorTrim: std('#262d30', { roughness: 0.62, metalness: 0.35 }),
      hazard: std('#eabd38', { roughness: 0.58, metalness: 0.1 }),
      seat: std('#2e6067', { roughness: 0.8, metalness: 0.04 }),
      seatBack: std('#25484e', { roughness: 0.82, metalness: 0.04 }),
      strap: std('#e9b73a', { roughness: 0.62, metalness: 0.05 }),
      glass: new THREE.MeshStandardMaterial({
        color: new THREE.Color('#a8deea'), roughness: 0.08, metalness: 0.25,
        transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide
      }),
      doorGlass: new THREE.MeshStandardMaterial({
        color: new THREE.Color('#a8deea'), roughness: 0.08, metalness: 0.25,
        transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide
      }),
      wheel: std('#22282b', { roughness: 0.45, metalness: 0.7 }),
      rubber: std('#0b0e0f', { roughness: 0.9, metalness: 0.05 }),
      interiorLight: basic('#ffe4b5', { toneMapped: false }),
      tailLight: basic('#ff3b2f', { toneMapped: false }),
      headlight: basic('#fff0cc', { toneMapped: false }),
      signBg: std('#0a0e10', { roughness: 0.5, metalness: 0.4 })
    };
    this.M = M;

    // -------------------------------------------------------------------------
    // Underbody, floor, roof, ends
    // -------------------------------------------------------------------------
    addBox(this.group, 25.8, 0.52, 2.86, M.bodyDark, 0, -0.39, 0);
    addBox(this.group, 26.1, 0.3, 3.24, M.bodyDark, 0, 2.95, 0);
    // Roof equipment
    addBox(this.group, 3.8, 0.28, 1.75, M.darkMetal, -6.0, 3.23, 0);
    addBox(this.group, 3.8, 0.28, 1.75, M.darkMetal, 6.0, 3.23, 0);
    addBox(this.group, 2.2, 0.2, 1.25, M.bodyMid, 0, 3.2, 0);
    for (let i = 0; i < 5; i++) {
      addBox(this.group, 2.6, 0.035, 0.06, M.darkMetal, -6, 3.385, -0.55 + i * 0.275);
      addBox(this.group, 2.6, 0.035, 0.06, M.darkMetal, 6, 3.385, -0.55 + i * 0.275);
    }
    // Bogies + wheels
    for (const bx of [-9.1, 9.1]) {
      addBox(this.group, 2.7, 0.34, 2.1, M.darkMetal, bx, -0.52, 0);
      for (const ax of [-0.85, 0.85]) {
        addCyl(this.group, 0.08, 0.08, 2.0, M.steel, bx + ax, -0.6, 0, [Math.PI / 2, 0, 0], 8);
        for (const wz of [-1.02, 1.02]) {
          addCyl(this.group, 0.34, 0.34, 0.16, M.wheel, bx + ax, -0.42, wz, [Math.PI / 2, 0, 0], 20);
          addCyl(this.group, 0.2, 0.2, 0.18, M.steel, bx + ax, -0.42, wz, [Math.PI / 2, 0, 0], 12);
        }
      }
    }
    // Couplers
    addBox(this.group, 0.9, 0.25, 0.35, M.darkMetal, -CAR_HALF - 0.38, -0.25, 0);
    addBox(this.group, 0.9, 0.25, 0.35, M.darkMetal, CAR_HALF + 0.38, -0.25, 0);

    // Interior floor
    addBox(this.group, 25.9, 0.14, 2.72, M.floor, 0, 0.01, 0);
    addBox(this.group, 25.7, 0.015, 0.44, M.floorTrim, 0, 0.087, 0);
    // subtle floor guide strips
    for (const gz of [-0.62, 0.62]) {
      addBox(this.group, 25.4, 0.012, 0.035, M.steel, 0, 0.09, gz);
    }

    // Interior ceiling
    addBox(this.group, 25.9, 0.1, 2.74, M.ceiling, 0, 2.8, 0);
    // Ceiling light strips
    for (const lx of [-8.2, 0, 8.2]) {
      addBox(this.group, 4.1, 0.09, 0.52, M.darkMetal, lx, 2.73, 0);
      addBox(this.group, 3.8, 0.045, 0.2, M.interiorLight, lx, 2.675, -0.12);
      addBox(this.group, 3.8, 0.045, 0.2, M.interiorLight, lx, 2.675, 0.12);
    }
    // Interior point lights
    for (const lx of [-7.6, 7.6]) {
      const light = new THREE.PointLight(new THREE.Color('#ffdfb0'), 16, 11, 1.65);
      light.position.set(lx, 2.45, 0);
      this.group.add(light);
      this.interiorLights.push(light);
    }
    {
      const light = new THREE.PointLight(new THREE.Color('#ffe7c2'), 11, 9, 1.65);
      light.position.set(0, 2.45, 0);
      this.group.add(light);
      this.interiorLights.push(light);
    }

    // End walls (interior side panels + exterior)
    for (const side of [-1, 1]) {
      const ex = side * (CAR_HALF - 0.06);
      addBox(this.group, 0.18, 2.78, 3.16, M.bodyDark, ex + side * 0.06, 1.44, 0);
      addBox(this.group, 0.06, 2.52, 2.66, M.interior, ex - side * 0.07, 1.36, 0);
      // Gangway door
      addBox(this.group, 0.07, 2.05, 0.95, M.bodyMid, ex - side * 0.11, 1.1, 0);
      addBox(this.group, 0.025, 0.62, 0.54, M.doorGlass, ex - side * 0.15, 1.6, 0);
      addBox(this.group, 0.05, 0.08, 0.26, M.steel, ex - side * 0.17, 1.08, 0.26);
      addBox(this.group, 0.07, 0.12, 0.95, M.hazard, ex - side * 0.12, 0.1, 0);
      // End wall top destination display
      const destBack = addBox(this.group, 0.08, 0.42, 2.2, M.signBg, ex - side * 0.115, 2.58, 0);
      destBack.renderOrder = 0;
    }
    // The train approaches from the left tunnel moving +X, so its +x end is the leading cab.
    // Tail lights (-x end) and headlight lenses (+x end)
    for (const lz of [-0.95, 0.95]) {
      addBox(this.group, 0.08, 0.34, 0.42, M.darkMetal, -CAR_HALF - 0.13, 0.82, lz);
      addBox(this.group, 0.03, 0.22, 0.28, M.tailLight, -CAR_HALF - 0.18, 0.82, lz);
      addBox(this.group, 0.08, 0.5, 0.5, M.darkMetal, CAR_HALF + 0.13, 0.86, lz);
      addBox(this.group, 0.035, 0.36, 0.36, M.headlight, CAR_HALF + 0.18, 0.86, lz);
    }
    // Headlight glow sprites + spotlights
    const headGlowTex = makeGlowTexture('#ffe7b3');
    this.looseTextures.push(headGlowTex);
    for (const lz of [-0.95, 0.95]) {
      const glowMat = new THREE.SpriteMaterial({
        map: headGlowTex, color: new THREE.Color('#ffe9bb'), transparent: true, opacity: 0.92,
        depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
      });
      const sprite = new THREE.Sprite(glowMat);
      sprite.position.set(CAR_HALF + 0.32, 0.86, lz);
      sprite.scale.set(3.4, 3.4, 1);
      this.group.add(sprite);
    }
    for (const lz of [-0.55, 0.55]) {
      const spot = new THREE.SpotLight(new THREE.Color('#ffe3ad'), 850, 60, 0.36, 0.65, 1.8);
      spot.position.set(CAR_HALF + 0.2, 1.1, lz);
      spot.target.position.set(42, -0.2, lz * 0.4);
      this.group.add(spot);
      this.group.add(spot.target);
      this.headlightSpots.push(spot);
    }

    // -------------------------------------------------------------------------
    // Side walls
    // -------------------------------------------------------------------------
    const buildWindowBand = (parent, x0, x1, z, outsideDir, glassMat) => {
      const len = x1 - x0;
      const cx = (x0 + x1) / 2;
      // glass
      addBox(parent, len - 0.05, 0.98, 0.025, glassMat, cx, 1.54, z);
      // sill + header rails
      addBox(parent, len, 0.08, 0.16, M.steel, cx, 1.015, z + outsideDir * 0.01);
      addBox(parent, len, 0.08, 0.16, M.steel, cx, 2.075, z + outsideDir * 0.01);
      // mullions
      const n = Math.max(1, Math.round(len / 1.55));
      const step = len / n;
      for (let i = 0; i <= n; i++) {
        addBox(parent, 0.085, 1.0, 0.12, M.body, x0 + i * step, 1.54, z);
      }
    };

    const addWallSegment = (x0, x1, z, outsideDir, withWindows = true) => {
      const len = x1 - x0;
      const cx = (x0 + x1) / 2;
      // Interior core lower / upper
      addBox(this.group, len, 0.95, 0.13, M.interiorLower, cx, 0.565, z);
      addBox(this.group, len, 0.72, 0.13, M.interior, cx, 2.43, z);
      // Interior cream wainscot band on lower wall
      addBox(this.group, len, 0.14, 0.02, M.interior, cx, 0.95, z - outsideDir * 0.075);
      // Exterior skin
      addBox(this.group, len, 0.95, 0.035, M.body, cx, 0.565, z + outsideDir * 0.085);
      addBox(this.group, len, 0.72, 0.035, M.bodyMid, cx, 2.43, z + outsideDir * 0.085);
      // Accent waist stripe exterior
      addBox(this.group, len, 0.16, 0.025, M.accent, cx, 0.62, z + outsideDir * 0.108);
      addBox(this.group, len, 0.055, 0.025, M.stripe, cx, 0.83, z + outsideDir * 0.108);
      // Exterior upper stripe
      addBox(this.group, len, 0.07, 0.025, M.stripe, cx, 2.64, z + outsideDir * 0.108);
      if (withWindows) buildWindowBand(this.group, x0, x1, z, outsideDir, M.glass);
    };

    // Outer side (no doors, continuous windows)
    addWallSegment(-CAR_HALF + 0.02, CAR_HALF - 0.02, SIDE_Z, 1, true);

    // Platform side (door gaps at -7 and 7)
    const doorHalfGap = 0.88;
    const pSegments = [
      [-CAR_HALF + 0.02, WORLD.DOORS[0] - doorHalfGap],
      [WORLD.DOORS[0] + doorHalfGap, WORLD.DOORS[1] - doorHalfGap],
      [WORLD.DOORS[1] + doorHalfGap, CAR_HALF - 0.02]
    ];
    for (const [x0, x1] of pSegments) addWallSegment(x0, x1, DOOR_Z, -1, true);
    for (const dx of WORLD.DOORS) {
      // Header above door
      addBox(this.group, doorHalfGap * 2, 0.62, 0.13, M.interior, dx, 2.43, DOOR_Z);
      addBox(this.group, doorHalfGap * 2, 0.62, 0.035, M.bodyMid, dx, 2.43, DOOR_Z - 0.085);
      addBox(this.group, doorHalfGap * 2, 0.07, 0.025, M.stripe, dx, 2.64, DOOR_Z - 0.108);
      // Door frame posts
      addBox(this.group, 0.11, 2.16, 0.2, M.darkMetal, dx - doorHalfGap - 0.02, 1.15, DOOR_Z);
      addBox(this.group, 0.11, 2.16, 0.2, M.darkMetal, dx + doorHalfGap + 0.02, 1.15, DOOR_Z);
      // Top track housing
      addBox(this.group, doorHalfGap * 2 + 0.28, 0.2, 0.28, M.bodyDark, dx, 2.24, DOOR_Z - 0.02);
      addBox(this.group, 1.25, 0.07, 0.1, M.hazard, dx, 2.24, DOOR_Z - 0.17);
      // Threshold
      addBox(this.group, doorHalfGap * 2, 0.045, 0.44, M.hazard, dx, 0.085, DOOR_Z - 0.12);
      addBox(this.group, doorHalfGap * 2, 0.03, 0.18, M.floorTrim, dx, 0.085, DOOR_Z + 0.12);
      // Sliding door panels
      for (const halfSide of [-1, 1]) {
        const pg = new THREE.Group();
        pg.position.set(dx + halfSide * 0.43, 0.08, DOOR_Z - 0.15);
        this.group.add(pg);
        addBox(pg, 0.84, 0.94, 0.055, M.bodyMid, 0, 0.47, 0);
        addBox(pg, 0.84, 0.25, 0.055, M.bodyMid, 0, 1.985, 0);
        // window through door
        addBox(pg, 0.56, 0.92, 0.025, M.doorGlass, 0, 1.4, 0);
        // door frame
        addBox(pg, 0.85, 0.09, 0.075, M.darkMetal, 0, 0.045, 0);
        addBox(pg, 0.85, 0.07, 0.075, M.darkMetal, 0, 1.895, 0);
        addBox(pg, 0.085, 2.11, 0.075, M.darkMetal, -0.385, 1.055, 0);
        addBox(pg, 0.085, 2.11, 0.075, M.darkMetal, 0.385, 1.055, 0);
        // window vertical divider
        addBox(pg, 0.035, 0.92, 0.06, M.darkMetal, 0, 1.4, 0);
        // accent stripe and rubber edge
        addBox(pg, 0.84, 0.15, 0.025, M.accent, 0, 0.56, -0.04);
        addBox(pg, 0.035, 2.1, 0.03, M.rubber, -halfSide * 0.42, 1.055, 0.01);
        pg.userData.closedX = dx + halfSide * 0.43;
        pg.userData.halfSide = halfSide;
        pg.userData.doorCenter = dx;
        this.doorPanels.push(pg);
      }
    }

    // Exterior destination board (platform side, facing platform)
    this.destMat = new THREE.MeshBasicMaterial({ map: null, toneMapped: false });
    addBox(this.group, 5.2, 0.56, 0.1, M.signBg, 0, 2.42, DOOR_Z - 0.15);
    addPlane(this.group, 4.95, 0.5, this.destMat, 0, 2.42, DOOR_Z - 0.21, Math.PI, 0).renderOrder = 1;
    // Interior destination boards at ends
    addPlane(this.group, 1.75, 0.3, this.destMat, -CAR_HALF + 0.015, 2.58, 0, Math.PI / 2, 0).renderOrder = 1;
    addPlane(this.group, 1.75, 0.3, this.destMat, CAR_HALF - 0.015, 2.58, 0, -Math.PI / 2, 0).renderOrder = 1;

    // Car number + line plate on exterior
    {
      const nTex = makeLabelTexture('N9', { width: 256, height: 192, bg: '#e7dfcb', fg: '#0d1416', accent: '#0d1416', border: false, letterSpacing: 0 });
      this.looseTextures.push(nTex);
      const nMat = new THREE.MeshStandardMaterial({ map: nTex, roughness: 0.55, emissive: '#ffffff', emissiveMap: nTex, emissiveIntensity: 0.12 });
      for (const nx of [-10.7, 10.7]) {
        addPlane(this.group, 0.85, 0.6, nMat, nx, 2.42, DOOR_Z - 0.225, Math.PI, 0);
      }
    }

    // -------------------------------------------------------------------------
    // Interior furniture: seats along outer wall, rails, straps
    // -------------------------------------------------------------------------
    for (const [x0, x1] of [[-11.8, -2.5], [2.5, 11.8]]) {
      const len = x1 - x0;
      const cx = (x0 + x1) / 2;
      addBox(this.group, len, 0.1, 0.34, M.seat, cx, 0.48, 1.05);
      addBox(this.group, len, 0.06, 0.36, M.seatBack, cx, 0.54, 1.05);
      addBox(this.group, len, 0.5, 0.075, M.seatBack, cx, 0.83, 1.26, [0.12, 0, 0]);
      for (const sx of [x0 + 0.08, cx, x1 - 0.08]) {
        addBox(this.group, 0.07, 0.42, 0.32, M.darkMetal, sx, 0.27, 1.07);
        addBox(this.group, 0.06, 0.26, 0.42, M.steel, sx, 0.66, 0.99);
      }
    }
    // longitudinal handrails
    for (const rz of [-0.92, 0.92]) {
      addCyl(this.group, 0.028, 0.028, 24.4, M.steel, 0, 2.28, rz, [0, 0, Math.PI / 2], 8);
      for (let rx = -10.5; rx <= 10.5; rx += 3.5) {
        addCyl(this.group, 0.02, 0.02, 0.42, M.steel, rx, 2.5, rz, null, 6);
      }
    }
    // vertical poles near doors
    for (const dx of [-8.05, -5.95, 5.95, 8.05]) {
      addCyl(this.group, 0.03, 0.03, 2.58, M.steel, dx, 1.37, -0.55, null, 8);
    }
    // Hanging straps
    for (let x = -9.6; x <= 9.61; x += 1.6) {
      for (const rz of [-0.92, 0.92]) {
        if (Math.abs(x - WORLD.DOORS[0]) < 1.2 || Math.abs(x - WORLD.DOORS[1]) < 1.2) continue;
        addBox(this.group, 0.035, 0.24, 0.025, M.strap, x, 2.12, rz);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 6, 14), M.strap);
        ring.position.set(x, 1.94, rz);
        ring.rotation.y = Math.PI / 2;
        this.group.add(ring);
      }
    }
    // Interior accent strip + small interior line plate above windows on outer wall
    for (const sz of [-1, 1]) {
      addBox(this.group, 25.6, 0.055, 0.025, M.accent, 0, 2.16, sz * (SIDE_Z - 0.075));
    }

    // -------------------------------------------------------------------------
    // Exterior roof line stripe and full-length trim
    // -------------------------------------------------------------------------
    for (const sz of [-1, 1]) {
      addBox(this.group, 25.94, 0.09, 0.03, M.stripe, 0, 2.82, sz * (SIDE_Z + 0.115));
      addBox(this.group, 25.94, 0.05, 0.035, M.accent, 0, 2.72, sz * (SIDE_Z + 0.118));
    }
  }

  setStationLook(theme, nextStationName) {
    const accent = new THREE.Color(theme.trainAccent);
    this.M.accent.color.copy(accent);
    this.M.accent.emissive.copy(accent);
    this.setDestination(nextStationName);
    // Reset interior lights
    for (const l of this.interiorLights) l.intensity = l.userData.baseIntensity ?? (l.userData.baseIntensity = l.intensity);
  }

  setDestination(name) {
    const tex = makeLabelTexture(`NEXT STOP · ${String(name).toUpperCase()}`, {
      width: 1536, height: 176, bg: '#090c0d', fg: '#ffb640', accent: '#ffb640',
      sub: 'NIGHT LINE 9  ·  ALL NIGHT SERVICE', subColor: '#ffb640', border: true, letterSpacing: 3, inset: 6
    });
    if (this.destMat.map) this.destMat.map.dispose();
    this.destMat.map = tex;
    this.destMat.needsUpdate = true;
  }

  setX(x) {
    this.group.position.x = x;
  }

  setDoorOpen(p) {
    this.doorOpen = THREE.MathUtils.clamp(p, 0, 1);
    const eased = this.doorOpen * this.doorOpen * (3 - 2 * this.doorOpen);
    for (const panel of this.doorPanels) {
      panel.position.x = panel.userData.closedX + panel.userData.halfSide * 0.86 * eased;
    }
  }

  setHeadlights(on, power = 1) {
    for (const s of this.headlightSpots) s.intensity = on ? 850 * power : 0;
  }

  reset() {
    this.setDoorOpen(0);
    this.setHeadlights(true, 1);
    this.group.position.set(0, 0, WORLD.TRAIN_Z);
    this.group.rotation.set(0, 0, 0);
  }

  update(dt, time) {
    this.time += dt;
    const pulse = 0.96 + 0.04 * Math.sin(time * 24.0) * Math.sin(time * 7.7);
    const base = new THREE.Color('#ffe4b5');
    this.M.interiorLight.color.copy(base).multiplyScalar(0.86 + 0.14 * pulse);
    for (let i = 0; i < this.interiorLights.length; i++) {
      const l = this.interiorLights[i];
      const baseI = l.userData.baseIntensity ?? 16;
      l.intensity = baseI * (0.94 + 0.06 * Math.sin(time * 15 + i * 2.3));
    }
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    });
    for (const t of this.looseTextures) t.dispose();
    this.group.removeFromParent();
  }
}

export class TransitTunnel {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'transit-tunnel';
    this.group.visible = false;
    scene.add(this.group);
    this.offset = 0;
    this.ribs = [];
    this.streaks = [];
    this.passLights = [];
    this.time = 0;

    const M = {
      wall: std('#141d21', { roughness: 0.95, metalness: 0.05 }),
      wallLower: std('#1e2d31', { roughness: 0.7, metalness: 0.15 }),
      rib: std('#222e33', { roughness: 0.72, metalness: 0.28 }),
      ribDark: std('#10171a', { roughness: 0.85, metalness: 0.2 }),
      pipe: std('#3a4b51', { roughness: 0.45, metalness: 0.6 }),
      floor: std('#0b0e10', { roughness: 0.95 }),
      accent: basic('#56e0d0', { toneMapped: false }),
      lamp: basic('#ffd69a', { toneMapped: false }),
      lampCyan: basic('#7cecff', { toneMapped: false }),
      lampRed: basic('#ff5446', { toneMapped: false })
    };
    this.M = M;

    // Tunnel shell walls, ceiling, floor
    const L = 106;
    // Far side (outer side of train; local z=+1.5 => world z≈4.12; wall at world z=6.7)
    addBox(this.group, L, 6.4, 0.4, M.wall, 0, 2.0, 6.95);
    addBox(this.group, L, 1.5, 0.12, M.wallLower, 0, 0.25, 6.72);
    // Near side (platform side; world z=-1.9)
    addBox(this.group, L, 6.4, 0.4, M.wall, 0, 2.0, -2.05);
    addBox(this.group, L, 1.5, 0.12, M.wallLower, 0, 0.25, -1.82);
    // Ceiling + floor
    addBox(this.group, L, 0.4, 9.6, M.wall, 0, 5.05, 2.45);
    addBox(this.group, L, 0.3, 9.4, M.floor, 0, -0.95, 2.45);
    // Continuous conduit lines
    for (const [z, y] of [[6.72, 3.3], [6.72, 3.52], [-1.82, 3.15], [-1.82, 3.36]]) {
      addCyl(this.group, 0.06, 0.06, L, M.pipe, 0, y, z, [0, 0, Math.PI / 2], 8);
    }
    // Continuous dim emissive guide lines along walls
    addBox(this.group, L, 0.045, 0.03, basic('#2b8e96', { toneMapped: false }), 0, 0.92, 6.69);
    addBox(this.group, L, 0.045, 0.03, basic('#2b8e96', { toneMapped: false }), 0, 0.92, -1.79);

    // Repeating ribs, wall lights, pipes
    const RIB_COUNT = 18;
    const SPACING = 5.6;
    const PERIOD = RIB_COUNT * SPACING;
    this.ribPeriod = PERIOD;
    for (let i = 0; i < RIB_COUNT; i++) {
      const base = -PERIOD / 2 + i * SPACING;
      const g = new THREE.Group();
      this.group.add(g);
      // far wall rib
      addBox(g, 0.62, 5.8, 0.34, M.rib, base, 1.9, 6.66);
      addBox(g, 0.86, 0.36, 0.4, M.ribDark, base, 0.12, 6.66);
      // near wall rib
      addBox(g, 0.62, 5.8, 0.34, M.rib, base, 1.9, -1.76);
      addBox(g, 0.86, 0.36, 0.4, M.ribDark, base, 0.12, -1.76);
      // ceiling cross brace
      addBox(g, 0.4, 0.34, 9.3, M.ribDark, base, 4.78, 2.45);
      // lamps on ribs
      const lampMat = i % 4 === 1 ? M.lampCyan : i % 6 === 3 ? M.lampRed : M.lamp;
      addBox(g, 0.16, 0.42, 0.07, lampMat, base, 2.72, 6.46);
      addBox(g, 0.16, 0.42, 0.07, lampMat, base, 2.72, -1.56);
      // ceiling strip light
      addBox(g, 0.45, 0.07, 1.9, M.lamp, base + SPACING * 0.5, 4.83, 2.45);
      // vertical pipe
      addCyl(g, 0.07, 0.07, 4.2, M.pipe, base + 0.55, 2.3, 6.55, null, 8);
      addCyl(g, 0.07, 0.07, 4.2, M.pipe, base + 0.55, 2.3, -1.65, null, 8);
      g.userData.base = base;
      this.ribs.push(g);
    }

    // Speed streaks (long additive boxes hugging the walls)
    const streakMats = [
      basic('#a4f4ff', { transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      basic('#ffdca0', { transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      basic('#ff5a4a', { transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    ];
    const streakGeom = new THREE.BoxGeometry(1, 1, 1);
    let sseed = 4711;
    const srand = () => {
      sseed = (sseed * 16807) % 2147483647;
      return sseed / 2147483647;
    };
    for (let i = 0; i < 26; i++) {
      const far = i % 2 === 0;
      const mesh = new THREE.Mesh(streakGeom, streakMats[i % 3]);
      const base = -PERIOD / 2 + srand() * PERIOD;
      const y = 0.8 + srand() * 3.4;
      mesh.position.set(base, y, far ? 6.5 : -1.58);
      const w = 0.035 + srand() * 0.035;
      mesh.scale.set(1, w, w);
      mesh.userData = { base, speed: 1.15 + srand() * 0.75, len: 3 + srand() * 5 };
      this.group.add(mesh);
      this.streaks.push(mesh);
    }

    // Big passing light panels
    const glowTex = makeGlowTexture('#d6f3ff');
    this.looseTextures = [glowTex];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const base = -PERIOD / 2 + (i / 6) * PERIOD + 1.6;
      const far = i % 2 === 0;
      addBox(g, 0.75, 3.4, 0.08, basic(i % 2 === 0 ? '#d7f1ff' : '#ffe7ba', { toneMapped: false }), base, 2.2, far ? 6.42 : -1.52);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: new THREE.Color(i % 2 === 0 ? '#c9ecff' : '#ffe0ab'), transparent: true,
        opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
      }));
      sprite.position.set(base, 2.2, far ? 6.25 : -1.35);
      sprite.scale.set(8.5, 7.0, 1);
      g.add(sprite);
      g.userData = { base, speed: 1.45 };
      this.group.add(g);
      this.passLights.push(g);
    }
  }

  setTheme(theme) {
    this.M.accent.color.set(theme.accent);
  }

  setVisible(v) {
    this.group.visible = v;
  }

  reset() {
    this.offset = 0;
    this.time = 0;
  }

  update(dt, speed) {
    this.time += dt;
    this.offset += speed * dt;
    const period = this.ribPeriod;
    const wrapBase = (val) => ((((val + period / 2) % period) + period) % period) - period / 2;
    for (const g of this.ribs) {
      // Children were built at x = base, so translate the group by the wrapped delta.
      g.position.x = wrapBase(g.userData.base + this.offset) - g.userData.base;
    }
    const scaledSpeed = Math.min(1, speed / 26);
    for (const s of this.streaks) {
      s.position.x = wrapBase(s.userData.base + this.offset * s.userData.speed);
      s.scale.x = Math.max(0.5, (s.userData.len + speed * 0.16) * (0.4 + scaledSpeed * 0.7));
    }
    for (const g of this.passLights) {
      g.position.x = wrapBase(g.userData.base + this.offset * g.userData.speed) - g.userData.base;
    }
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) m.dispose();
      }
    });
    for (const t of this.looseTextures) t.dispose();
    this.group.removeFromParent();
  }
}
