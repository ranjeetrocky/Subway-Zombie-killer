import * as THREE from 'three';
import { WEAPONS } from './config.js';
import { makeGlowTexture, makeMuzzleTexture } from './textures.js';

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.5, metalness: 0.5, ...extra });
}
function basic(color, extra = {}) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(color), ...extra });
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
}
function box(parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}
function cyl(parent, rt, rb, h, mat, x, y, z, rx = 0, ry = 0, rz = 0, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}
function torus(parent, radius, tube, mat, x, y, z, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2, seg = 8) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, seg, 18, arc), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}
function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
function damp(current, target, lambda, dt) {
  return THREE.MathUtils.damp(current, target, lambda, dt);
}

export class Viewmodel {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    this.root.name = 'viewmodel-root';
    camera.add(this.root);

    this.glowTex = makeGlowTexture('#ffffff');
    this.muzzleTexCache = new Map();

    this.mats = {
      gunmetal: std('#262e33', { roughness: 0.36, metalness: 0.8 }),
      gunmetalLight: std('#3b464c', { roughness: 0.34, metalness: 0.78 }),
      steel: std('#8c979b', { roughness: 0.28, metalness: 0.9 }),
      black: std('#101416', { roughness: 0.62, metalness: 0.32 }),
      polymer: std('#1b2226', { roughness: 0.74, metalness: 0.14 }),
      grip: std('#3d2d23', { roughness: 0.86, metalness: 0.04 }),
      rubber: std('#0a0d0e', { roughness: 0.94, metalness: 0.02 }),
      redShell: std('#a93427', { roughness: 0.62, metalness: 0.08 }),
      brass: std('#c89d4e', { roughness: 0.32, metalness: 0.82 }),
      accentYellow: std('#ffcf33', { roughness: 0.42, metalness: 0.25, emissive: new THREE.Color('#ffcf33'), emissiveIntensity: 0.45 }),
      accentTeal: std('#35d3c0', { roughness: 0.4, metalness: 0.25, emissive: new THREE.Color('#35d3c0'), emissiveIntensity: 0.55 }),
      accentOrange: std('#ff8c3d', { roughness: 0.42, metalness: 0.2, emissive: new THREE.Color('#ff8c3d'), emissiveIntensity: 0.55 }),
      accentRed: std('#ff5847', { roughness: 0.45, metalness: 0.2, emissive: new THREE.Color('#ff5847'), emissiveIntensity: 0.45 }),
      glowPistol: basic('#ffe2a1', { toneMapped: false }),
      glowRail: basic('#78f4ff', { toneMapped: false }),
      glowSmg: basic('#ff7a4d', { toneMapped: false }),
      coil: std('#b98a48', { roughness: 0.26, metalness: 0.86, emissive: new THREE.Color('#17616d'), emissiveIntensity: 0.4 })
    };

    // Small soft fill so the weapons read well in darker stations
    this.fill = new THREE.PointLight(new THREE.Color('#cfe0ec'), 1.5, 2.4, 2);
    this.fill.position.set(0.25, 0.05, 0.05);
    camera.add(this.fill);

    this.models = [];
    this.models.push(this.buildPistol());
    this.models.push(this.buildShotgun());
    this.models.push(this.buildSmg());
    this.models.push(this.buildRail());
    for (const model of this.models) {
      model.visible = false;
      this.root.add(model);
    }

    this.current = -1;
    this.currentModel = null;
    this.time = 0;
    this.recoil = { z: 0, zVel: 0, pitch: 0, pitchVel: 0, roll: 0, rollVel: 0 };
    this.slide = 0;
    this.pump = 1;
    this.glowBoost = 0;
    this.shellPulse = 0;
    this.flashTimer = 0;
    this.flashDur = 0.05;
    this.bobPhase = 0;
    this.sway = { x: 0, y: 0 };
    this.swayTarget = { x: 0, y: 0 };
    this.reloadPose = 0;
    this.reloading = false;
    this.sprintPose = 0;
    this.switchPose = 0;
    this.landDip = 0;
    this.landVel = 0;

    this.setWeapon(0);
  }

  getMuzzleTexture(color) {
    if (!this.muzzleTexCache.has(color)) this.muzzleTexCache.set(color, makeMuzzleTexture(color));
    return this.muzzleTexCache.get(color);
  }

  finalizeFlash(g, spec, muzzlePos) {
    const flash = group(g, muzzlePos[0], muzzlePos[1], muzzlePos[2]);
    const starMat = new THREE.SpriteMaterial({
      map: this.getMuzzleTexture(spec.flashColor), color: 0xffffff, transparent: true,
      depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
    });
    const star = new THREE.Sprite(starMat);
    star.scale.setScalar(spec.flashSize * 2.4);
    star.renderOrder = 50;
    flash.add(star);

    const glowMat = new THREE.SpriteMaterial({
      map: this.glowTex, color: new THREE.Color(spec.flashColor), transparent: true,
      opacity: 0.55, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
    });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.setScalar(spec.flashSize * 4.4);
    glow.renderOrder = 49;
    flash.add(glow);

    flash.visible = false;

    const muzzle = new THREE.Object3D();
    muzzle.position.set(muzzlePos[0], muzzlePos[1], muzzlePos[2]);
    g.add(muzzle);

    const light = new THREE.PointLight(new THREE.Color(spec.flashColor), 0, 5.5, 2);
    light.position.set(muzzlePos[0], muzzlePos[1], muzzlePos[2] + 0.12);
    g.add(light);

    g.userData.flash = flash;
    g.userData.flashMats = [starMat, glowMat];
    g.userData.flashLight = light;
    g.userData.muzzle = muzzle;
  }

  buildPistol() {
    const M = this.mats;
    const spec = WEAPONS[0];
    const g = new THREE.Group();
    g.userData.parts = {};

    // Slide (animates backward on fire)
    const slide = group(g);
    slide.userData.baseZ = 0;
    box(slide, 0.105, 0.112, 0.38, M.gunmetal, 0, 0.055, -0.14);
    box(slide, 0.082, 0.018, 0.32, M.gunmetalLight, 0, 0.116, -0.14);
    box(slide, 0.03, 0.032, 0.04, M.black, 0, 0.132, -0.285);
    box(slide, 0.06, 0.028, 0.036, M.black, 0, 0.127, 0.025);
    for (let i = 0; i < 5; i++) {
      box(slide, 0.108, 0.078, 0.012, M.black, 0, 0.05, 0.02 + i * 0.02);
    }
    box(slide, 0.008, 0.024, 0.22, M.accentTeal, -0.055, 0.04, -0.15);
    box(slide, 0.008, 0.024, 0.22, M.accentTeal, 0.055, 0.04, -0.15);
    cyl(slide, 0.026, 0.026, 0.09, M.gunmetalLight, 0, 0.045, -0.37, Math.PI / 2, 0, 0, 12);
    cyl(slide, 0.017, 0.017, 0.02, M.black, 0, 0.045, -0.421, Math.PI / 2, 0, 0, 10);
    g.userData.parts.slide = slide;

    // Frame + rail
    box(g, 0.1, 0.08, 0.37, M.polymer, 0, -0.022, -0.115);
    box(g, 0.108, 0.022, 0.33, M.gunmetal, 0, 0.026, -0.14);
    box(g, 0.088, 0.04, 0.08, M.gunmetal, 0, -0.035, -0.35);
    box(g, 0.032, 0.02, 0.05, M.steel, 0, -0.06, -0.33);
    // Trigger guard + trigger
    torus(g, 0.05, 0.011, M.gunmetal, 0, -0.075, -0.06, 0, Math.PI / 2, 0, Math.PI * 2, 6);
    box(g, 0.02, 0.058, 0.02, M.steel, 0, -0.055, -0.06, 0.3, 0, 0);
    // Grip
    box(g, 0.104, 0.155, 0.142, M.grip, 0, -0.13, 0.022, 0.2, 0, 0);
    box(g, 0.098, 0.1, 0.13, M.polymer, 0, -0.24, 0.045, 0.2, 0, 0);
    box(g, 0.1, 0.22, 0.13, M.grip, 0, -0.16, 0.03, 0.2, 0, 0);
    box(g, 0.112, 0.028, 0.155, M.gunmetal, 0, -0.3, 0.058, 0.2, 0, 0);
    box(g, 0.108, 0.026, 0.08, M.gunmetal, 0, -0.052, 0.0, 0.2, 0, 0);
    box(g, 0.008, 0.18, 0.016, M.accentTeal, -0.055, -0.16, 0.035, 0.2, 0, 0);
    box(g, 0.008, 0.18, 0.016, M.accentTeal, 0.055, -0.16, 0.035, 0.2, 0, 0);

    // Support hand silhouette under grip
    box(g, 0.115, 0.075, 0.15, M.black, -0.035, -0.255, 0.02, 0.2, 0, 0.15);

    this.finalizeFlash(g, spec, [0, 0.045, -0.44]);
    return g;
  }

  buildShotgun() {
    const M = this.mats;
    const spec = WEAPONS[1];
    const g = new THREE.Group();
    const parts = {};
    g.userData.parts = parts;

    // Receiver
    box(g, 0.12, 0.16, 0.44, M.gunmetal, 0, 0.02, -0.1);
    box(g, 0.128, 0.032, 0.3, M.gunmetalLight, 0, 0.112, -0.12);
    box(g, 0.102, 0.052, 0.32, M.black, 0, -0.075, -0.1);
    box(g, 0.008, 0.028, 0.24, M.accentOrange, -0.062, 0.04, -0.12);
    box(g, 0.008, 0.028, 0.24, M.accentOrange, 0.062, 0.04, -0.12);
    // ejection port
    box(g, 0.006, 0.045, 0.11, M.black, 0.061, 0.06, -0.03);

    // Barrel + magazine tube
    cyl(g, 0.032, 0.032, 0.68, M.gunmetal, 0, 0.074, -0.53, Math.PI / 2, 0, 0, 14);
    cyl(g, 0.027, 0.027, 0.52, M.steel, 0, 0.018, -0.46, Math.PI / 2, 0, 0, 12);
    cyl(g, 0.04, 0.04, 0.055, M.black, 0, 0.074, -0.865, Math.PI / 2, 0, 0, 14);
    cyl(g, 0.02, 0.02, 0.012, M.rubber, 0, 0.074, -0.896, Math.PI / 2, 0, 0, 10);
    // barrel clamps
    box(g, 0.145, 0.062, 0.035, M.steel, 0, 0.046, -0.7);
    box(g, 0.075, 0.02, 0.04, M.black, 0, 0.112, -0.7);
    // bead sight
    box(g, 0.03, 0.032, 0.045, M.accentOrange, 0, 0.126, -0.82);
    box(g, 0.062, 0.025, 0.035, M.black, 0, 0.12, -0.03);

    // Pump (slides back on fire and during reload)
    const pump = group(g, 0, -0.005, -0.42);
    pump.userData.baseZ = -0.42;
    box(pump, 0.124, 0.09, 0.25, M.polymer, 0, 0, 0);
    for (let i = 0; i < 6; i++) {
      box(pump, 0.13, 0.094, 0.018, M.black, 0, 0, -0.095 + i * 0.038);
    }
    box(pump, 0.095, 0.022, 0.16, M.accentOrange, 0, -0.05, 0);
    parts.pump = pump;

    // Stock + grip
    box(g, 0.1, 0.14, 0.25, M.grip, 0, -0.015, 0.17, 0.1, 0, 0);
    box(g, 0.104, 0.155, 0.28, M.polymer, 0, -0.055, 0.33, 0.13, 0, 0);
    box(g, 0.116, 0.185, 0.045, M.rubber, 0, -0.075, 0.475, 0.13, 0, 0);
    box(g, 0.012, 0.075, 0.16, M.accentOrange, -0.054, -0.03, 0.06, 0.1, 0, 0);
    box(g, 0.012, 0.075, 0.16, M.accentOrange, 0.054, -0.03, 0.06, 0.1, 0, 0);
    torus(g, 0.048, 0.011, M.gunmetal, 0, -0.082, -0.02, 0, Math.PI / 2, 0, Math.PI * 2, 6);
    box(g, 0.022, 0.06, 0.02, M.steel, 0, -0.06, -0.03, 0.3, 0, 0);

    // Side saddle shells
    for (let i = 0; i < 3; i++) {
      const sy = 0.035 + i * 0.038;
      cyl(g, 0.016, 0.016, 0.085, M.redShell, -0.068, sy, -0.14, Math.PI / 2, 0, 0, 10);
      cyl(g, 0.018, 0.018, 0.02, M.brass, -0.068, sy, -0.19, Math.PI / 2, 0, 0, 10);
    }
    // Support hand
    box(g, 0.1, 0.06, 0.14, M.black, -0.035, -0.075, 0.11, 0.15, 0, 0.15);

    this.finalizeFlash(g, spec, [0, 0.074, -0.94]);
    return g;
  }

  buildSmg() {
    const M = this.mats;
    const spec = WEAPONS[2];
    const g = new THREE.Group();
    const parts = {};
    g.userData.parts = parts;

    // Receiver
    box(g, 0.096, 0.14, 0.42, M.gunmetal, 0, 0.02, -0.1);
    box(g, 0.102, 0.05, 0.36, M.black, 0, 0.1, -0.12);
    box(g, 0.07, 0.03, 0.28, M.steel, 0, 0.13, -0.13);
    box(g, 0.008, 0.028, 0.24, M.accentRed, -0.051, 0.025, -0.14);
    box(g, 0.008, 0.028, 0.24, M.accentRed, 0.051, 0.025, -0.14);
    box(g, 0.05, 0.055, 0.06, M.black, 0, 0.035, 0.125);

    // Barrel shroud + barrel
    cyl(g, 0.04, 0.04, 0.3, M.black, 0, 0.05, -0.43, Math.PI / 2, 0, 0, 14);
    for (const rz of [-0.33, -0.43, -0.53]) {
      cyl(g, 0.044, 0.044, 0.022, M.steel, 0, 0.05, rz, Math.PI / 2, 0, 0, 14);
    }
    cyl(g, 0.019, 0.019, 0.12, M.steel, 0, 0.05, -0.59, Math.PI / 2, 0, 0, 12);
    cyl(g, 0.028, 0.028, 0.05, M.gunmetal, 0, 0.05, -0.64, Math.PI / 2, 0, 0, 12);
    box(g, 0.02, 0.052, 0.03, M.steel, 0, 0.112, -0.52);

    // Stock
    box(g, 0.024, 0.024, 0.26, M.steel, -0.035, 0.045, 0.23);
    box(g, 0.024, 0.024, 0.26, M.steel, 0.035, 0.045, 0.23);
    box(g, 0.088, 0.145, 0.04, M.polymer, 0, 0.015, 0.365);
    box(g, 0.092, 0.06, 0.09, M.gunmetal, 0, 0.025, 0.13);

    // Pistol grip + foregrip
    box(g, 0.076, 0.21, 0.1, M.grip, 0, -0.12, 0.045, 0.22, 0, 0);
    box(g, 0.082, 0.026, 0.14, M.gunmetal, 0, -0.23, 0.07, 0.22, 0, 0);
    box(g, 0.008, 0.14, 0.03, M.accentRed, -0.04, -0.12, 0.045, 0.22, 0, 0);
    box(g, 0.008, 0.14, 0.03, M.accentRed, 0.04, -0.12, 0.045, 0.22, 0, 0);
    torus(g, 0.046, 0.011, M.gunmetal, 0, -0.08, -0.035, 0, Math.PI / 2, 0, Math.PI * 2, 6);
    box(g, 0.02, 0.056, 0.02, M.steel, 0, -0.058, -0.03, 0.3, 0, 0);
    box(g, 0.05, 0.16, 0.06, M.black, 0, -0.07, -0.34, 0.16, 0, 0);
    box(g, 0.056, 0.02, 0.066, M.steel, 0, -0.14, -0.35, 0.16, 0, 0);

    // Red-dot sight
    box(g, 0.06, 0.026, 0.13, M.black, 0, 0.155, -0.11);
    box(g, 0.012, 0.062, 0.045, M.black, -0.034, 0.195, -0.15);
    box(g, 0.012, 0.062, 0.045, M.black, 0.034, 0.195, -0.15);
    box(g, 0.08, 0.012, 0.05, M.black, 0, 0.228, -0.11);
    box(g, 0.036, 0.036, 0.008, M.glowSmg, 0, 0.195, -0.155);

    // Magazine (drops out during reload)
    const mag = group(g, 0, -0.1, -0.075);
    mag.rotation.x = -0.16;
    mag.userData.baseY = mag.position.y;
    mag.userData.baseRotX = mag.rotation.x;
    box(mag, 0.07, 0.31, 0.112, M.polymer, 0, -0.1, 0);
    box(mag, 0.076, 0.03, 0.118, M.steel, 0, -0.255, 0);
    box(mag, 0.073, 0.02, 0.116, M.accentRed, 0, -0.02, 0);
    box(mag, 0.074, 0.016, 0.116, M.accentYellow, 0, -0.13, 0);
    parts.mag = mag;

    // Charging handle (animates with slide)
    const bolt = group(g, 0.064, 0.06, -0.03);
    bolt.userData.baseZ = -0.03;
    box(bolt, 0.026, 0.026, 0.065, M.steel, 0, 0, 0);
    cyl(bolt, 0.018, 0.018, 0.03, M.gunmetal, 0.018, 0, 0, 0, 0, Math.PI / 2, 8);
    parts.bolt = bolt;

    // Support hand
    box(g, 0.11, 0.07, 0.16, M.black, -0.03, -0.16, 0.045, 0.2, 0, 0.15);

    this.finalizeFlash(g, spec, [0, 0.05, -0.68]);
    return g;
  }

  buildRail() {
    const M = this.mats;
    const spec = WEAPONS[3];
    const g = new THREE.Group();
    const parts = {};
    g.userData.parts = parts;

    // Angular receiver
    box(g, 0.112, 0.155, 0.58, M.gunmetal, 0, 0.01, -0.12);
    box(g, 0.124, 0.048, 0.34, M.black, 0, 0.1, -0.08);
    box(g, 0.13, 0.1, 0.2, M.black, 0, 0.038, -0.42);
    box(g, 0.104, 0.078, 0.1, M.steel, 0, 0.045, -0.33);
    box(g, 0.008, 0.02, 0.3, M.accentTeal, -0.06, 0.015, -0.13);
    box(g, 0.008, 0.02, 0.3, M.accentTeal, 0.06, 0.015, -0.13);

    // Twin rails + glowing accelerator core
    const glowMat = basic('#7df5ff', { toneMapped: false });
    parts.glowMat = glowMat;
    parts.glowBase = new THREE.Color('#7df5ff');
    for (const rx of [-0.04, 0.04]) {
      box(g, 0.02, 0.046, 0.64, M.steel, rx, 0.052, -0.72);
      box(g, 0.026, 0.018, 0.64, M.black, rx, 0.08, -0.72);
    }
    box(g, 0.04, 0.034, 0.6, glowMat, 0, 0.052, -0.72);
    // Accelerator coils
    for (const cz of [-0.45, -0.58, -0.71, -0.84, -0.97]) {
      torus(g, 0.066, 0.018, M.coil, 0, 0.052, cz, 0, 0, 0, Math.PI * 2, 6);
      torus(g, 0.04, 0.008, M.accentTeal, 0, 0.052, cz, 0, 0, 0, Math.PI * 2, 6);
    }
    // Muzzle brake / rail fork
    box(g, 0.155, 0.115, 0.065, M.gunmetal, 0, 0.05, -1.04);
    box(g, 0.112, 0.055, 0.05, M.black, 0, 0.05, -1.08);
    box(g, 0.03, 0.03, 0.045, glowMat, -0.058, 0.05, -1.055);
    box(g, 0.03, 0.03, 0.045, glowMat, 0.058, 0.05, -1.055);

    // Scope
    box(g, 0.04, 0.04, 0.06, M.black, 0, 0.16, -0.05);
    box(g, 0.04, 0.04, 0.06, M.black, 0, 0.16, -0.29);
    cyl(g, 0.046, 0.046, 0.31, M.gunmetal, 0, 0.19, -0.17, Math.PI / 2, 0, 0, 14);
    cyl(g, 0.052, 0.052, 0.035, M.black, 0, 0.19, -0.335, Math.PI / 2, 0, 0, 14);
    cyl(g, 0.052, 0.052, 0.035, M.black, 0, 0.19, -0.005, Math.PI / 2, 0, 0, 14);
    cyl(g, 0.038, 0.038, 0.008, glowMat, 0, 0.19, -0.356, Math.PI / 2, 0, 0, 14);
    cyl(g, 0.036, 0.036, 0.008, basic('#2a838e', { toneMapped: false }), 0, 0.19, 0.016, Math.PI / 2, 0, 0, 14);
    box(g, 0.028, 0.028, 0.05, M.gunmetal, 0, 0.245, -0.17);
    box(g, 0.028, 0.028, 0.05, M.accentTeal, 0.056, 0.19, -0.17);

    // Skeleton stock
    box(g, 0.075, 0.055, 0.28, M.gunmetal, 0, 0.105, 0.26);
    box(g, 0.062, 0.036, 0.26, M.steel, 0, -0.055, 0.26);
    box(g, 0.062, 0.18, 0.08, M.black, 0, 0.025, 0.16);
    box(g, 0.09, 0.15, 0.045, M.rubber, 0, 0.025, 0.405);
    box(g, 0.02, 0.04, 0.2, M.accentTeal, 0, 0.132, 0.26);

    // Grip + front grip
    box(g, 0.078, 0.2, 0.1, M.grip, 0, -0.115, 0.035, 0.22, 0, 0);
    box(g, 0.084, 0.026, 0.15, M.gunmetal, 0, -0.225, 0.06, 0.22, 0, 0);
    box(g, 0.008, 0.13, 0.03, M.accentTeal, -0.041, -0.115, 0.035, 0.22, 0, 0);
    box(g, 0.008, 0.13, 0.03, M.accentTeal, 0.041, -0.115, 0.035, 0.22, 0, 0);
    torus(g, 0.048, 0.011, M.gunmetal, 0, -0.078, -0.045, 0, Math.PI / 2, 0, Math.PI * 2, 6);
    box(g, 0.02, 0.055, 0.02, M.steel, 0, -0.056, -0.04, 0.3, 0, 0);
    box(g, 0.05, 0.14, 0.058, M.black, 0, -0.06, -0.56, 0.1, 0, 0);
    box(g, 0.056, 0.02, 0.064, M.accentTeal, 0, -0.125, -0.565, 0.1, 0, 0);

    // Energy cell (drops during reload)
    const mag = group(g, 0, -0.09, -0.06);
    mag.userData.baseY = mag.position.y;
    mag.userData.baseRotX = 0;
    box(mag, 0.086, 0.2, 0.16, M.black, 0, -0.06, 0);
    box(mag, 0.092, 0.03, 0.166, glowMat, 0, -0.045, 0);
    box(mag, 0.092, 0.03, 0.166, glowMat, 0, -0.105, 0);
    box(mag, 0.092, 0.045, 0.166, M.steel, 0, -0.155, 0);
    parts.mag = mag;

    // Support hand
    box(g, 0.11, 0.07, 0.16, M.black, -0.03, -0.16, 0.03, 0.2, 0, 0.15);

    this.finalizeFlash(g, spec, [0, 0.052, -1.13]);
    return g;
  }

  setWeapon(index) {
    if (this.currentModel) this.currentModel.visible = false;
    this.current = index;
    this.currentModel = this.models[index];
    this.currentModel.visible = true;
    for (const m of this.models) {
      if (m !== this.currentModel) {
        m.userData.flash.visible = false;
        m.userData.flashLight.intensity = 0;
      }
    }
    this.slide = 0;
    this.pump = 1;
    this.shellPulse = 0;
    this.glowBoost = 0.6;
    this.flashTimer = 0;
  }

  setVisible(v) {
    this.root.visible = v;
    this.fill.visible = v;
  }

  getMuzzleWorld(target) {
    if (!this.currentModel) return target.set(0, 0, 0);
    return this.currentModel.userData.muzzle.getWorldPosition(target);
  }

  setReloading(reloading) {
    this.reloading = reloading;
  }

  addLook(dx, dy) {
    this.swayTarget.x = clamp(-dx * 0.00042, -0.036, 0.036);
    this.swayTarget.y = clamp(dy * 0.00042, -0.028, 0.028);
  }

  onFire(spec) {
    const m = this.currentModel;
    if (!m) return;
    const r = spec.recoil;
    this.recoil.zVel += r.kick * 9.5;
    this.recoil.pitchVel += r.pitch * 16;
    this.recoil.rollVel += r.roll * 8.5;
    this.slide = 1;
    this.pump = 1;
    this.flashTimer = spec.flashTime;
    this.flashDur = spec.flashTime;
    this.glowBoost = 1;
    const flash = m.userData.flash;
    flash.visible = true;
    flash.scale.setScalar(0.82 + Math.random() * 0.38);
    flash.rotation.z = Math.random() * Math.PI * 2;
    m.userData.flashMats[0].rotation = Math.random() * Math.PI * 2;
    m.userData.flashMats[0].opacity = 1;
    m.userData.flashMats[1].opacity = 0.58;
  }

  onShellLoad() {
    this.shellPulse = 1;
  }

  onLand(strength) {
    this.landVel -= 0.6 * strength;
  }

  update(dt, opts = {}) {
    this.time += dt;
    const spec = WEAPONS[this.current];
    const m = this.currentModel;
    if (!m) return;
    const parts = m.userData.parts;

    // Springs
    const rc = this.recoil;
    rc.zVel += (-260 * rc.z - 26 * rc.zVel) * dt;
    rc.z += rc.zVel * dt;
    rc.pitchVel += (-240 * rc.pitch - 22 * rc.pitchVel) * dt;
    rc.pitch += rc.pitchVel * dt;
    rc.rollVel += (-200 * rc.roll - 20 * rc.rollVel) * dt;
    rc.roll += rc.rollVel * dt;

    this.landVel += (-180 * this.landDip - 18 * this.landVel) * dt;
    this.landDip += this.landVel * dt;

    this.slide = Math.max(0, this.slide - dt * 11);
    this.pump = Math.max(0, this.pump - dt / 0.44);
    this.shellPulse = Math.max(0, this.shellPulse - dt * 3.6);
    this.glowBoost = Math.max(0, this.glowBoost - dt * 3.2);

    const reloading = !!opts.reloading;
    if (reloading !== this.reloading) this.reloading = reloading;
    this.reloadPose = damp(this.reloadPose, reloading ? 1 : 0, 13, dt);
    this.sprintPose = damp(this.sprintPose, opts.sprinting ? 1 : 0, 9, dt);
    this.switchPose = damp(this.switchPose, opts.switchLower || 0, 24, dt);

    // Sway
    this.swayTarget.x *= Math.exp(-8 * dt);
    this.swayTarget.y *= Math.exp(-8 * dt);
    this.sway.x = damp(this.sway.x, this.swayTarget.x, 11, dt);
    this.sway.y = damp(this.sway.y, this.swayTarget.y, 11, dt);

    // Bob
    this.bobPhase = opts.bobPhase || 0;
    const moveAmt = opts.moveAmount || 0;
    const sprintMul = opts.sprinting ? 1.45 : 1.0;
    const bobX = Math.sin(this.bobPhase) * 0.011 * moveAmt * sprintMul;
    const bobY = Math.abs(Math.cos(this.bobPhase)) * 0.009 * moveAmt * sprintMul;

    // Flash decay
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      const ratio = this.flashTimer / this.flashDur;
      m.userData.flashMats[0].opacity = ratio;
      m.userData.flashMats[1].opacity = 0.58 * ratio;
      m.userData.flashLight.intensity = 10 * ratio * ratio;
      if (this.flashTimer <= 0) {
        m.userData.flash.visible = false;
        m.userData.flashLight.intensity = 0;
      }
    }

    // Part animations
    if (parts.slide) {
      parts.slide.position.z = parts.slide.userData.baseZ + this.slide * (spec.id === 'pistol' ? 0.075 : 0.02);
    }
    if (parts.bolt) {
      parts.bolt.position.z = parts.bolt.userData.baseZ + this.slide * 0.055;
    }
    if (parts.pump) {
      const curve = Math.sin((1 - this.pump) * Math.PI);
      let offset = curve * 0.13 + this.shellPulse * 0.075;
      if (reloading && spec.reloadStyle === 'shell') {
        offset += Math.sin(clamp(opts.reloadProgress || 0, 0, 1) * Math.PI) * 0.085;
      }
      parts.pump.position.z = parts.pump.userData.baseZ + offset;
    }
    if (parts.mag) {
      const cycle = reloading && spec.reloadStyle === 'mag'
        ? Math.sin(clamp(opts.reloadProgress || 0, 0, 1) * Math.PI)
        : 0;
      parts.mag.position.y = parts.mag.userData.baseY - cycle * 0.26;
      parts.mag.rotation.x = (parts.mag.userData.baseRotX || 0) + cycle * 0.26;
      parts.mag.visible = cycle < 0.93;
    }
    if (parts.glowMat) {
      const k = 0.7 + 0.16 * Math.sin(this.time * 5.2) + this.glowBoost * 0.55;
      parts.glowMat.color.copy(parts.glowBase).multiplyScalar(k);
    }

    // Final pose
    const b = spec.viewPos;
    const r = spec.viewRot;
    const sprint = this.sprintPose;
    const rel = this.reloadPose;
    const sw = this.switchPose;
    const shellStyle = spec.reloadStyle === 'shell';
    const idleY = Math.sin(this.time * 1.7) * 0.0035;
    const idleX = Math.sin(this.time * 0.9) * 0.002;
    const prog = clamp(opts.reloadProgress || 0, 0, 1);
    // A tiny jerk during each reload cycle (mag insert / shell push)
    const reloadKick = reloading ? Math.sin(prog * Math.PI) * (shellStyle ? 0.015 : 0.012) : 0;

    let px = b[0] + bobX + this.sway.x + idleX - 0.06 * sprint + 0.012 * rel;
    let py = b[1] + bobY + this.sway.y + idleY - 0.12 * sprint - (shellStyle ? 0.105 : 0.16) * rel - 0.4 * sw + this.landDip;
    let pz = b[2] + rc.z + 0.055 * sprint + 0.05 * rel + 0.055 * sw + reloadKick;
    let rx = r[0] + rc.pitch - 0.26 * sprint - (shellStyle ? 0.34 : 0.44) * rel - 0.85 * sw - this.landDip * 1.2;
    let ry = r[1] + 0.56 * sprint + 0.3 * rel + this.sway.x * 2.2 + 0.2 * sw;
    let rz = r[2] + rc.roll + 0.18 * sprint + 0.32 * rel + this.sway.x * 1.6 + 0.24 * sw;

    // Extra distinct reload flavour
    if (reloading) {
      if (shellStyle) rz += Math.sin(prog * Math.PI) * 0.05;
      else if (spec.id === 'rail') rz -= Math.sin(prog * Math.PI) * 0.32;
      else if (spec.id === 'smg') ry -= Math.sin(prog * Math.PI) * 0.14;
      else rx += Math.sin(prog * Math.PI) * 0.08;
    }

    m.position.set(px, py, pz);
    m.rotation.set(rx, ry, rz);
  }
}
