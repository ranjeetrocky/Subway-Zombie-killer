import * as THREE from 'three';
import { makeGlowTexture, makeLabelTexture } from './textures.js';

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.62, metalness: 0.2, ...extra });
}

export class PickupManager {
  constructor(scene, effects) {
    this.scene = scene;
    this.effects = effects;
    this.group = new THREE.Group();
    this.group.name = 'pickups';
    scene.add(this.group);
    this.items = [];

    this.geos = {
      unit: new THREE.BoxGeometry(1, 1, 1),
      cyl: new THREE.CylinderGeometry(0.028, 0.028, 0.15, 8),
      ring: new THREE.RingGeometry(0.34, 0.46, 28),
      plane: new THREE.PlaneGeometry(0.3, 0.17)
    };
    const ammoLabelTex = makeLabelTexture('AMMO', { width: 256, height: 150, bg: '#22291d', fg: '#ffcf33', accent: '#ffcf33', letterSpacing: 2, border: true, inset: 6 });
    const medLabelTex = makeLabelTexture('MED', { width: 256, height: 150, bg: '#e8e2d4', fg: '#c5302a', accent: '#c5302a', letterSpacing: 2, border: true, inset: 6 });
    this.glowTex = makeGlowTexture('#ffffff');
    this.labelTextures = [ammoLabelTex, medLabelTex];
    this.mats = {
      ammoBody: std('#48543a', { roughness: 0.66, metalness: 0.28 }),
      ammoLid: std('#2b3324', { roughness: 0.6, metalness: 0.35 }),
      ammoBand: std('#f0bf36', { roughness: 0.5, metalness: 0.12, emissive: new THREE.Color('#f0bf36'), emissiveIntensity: 0.3 }),
      brass: std('#d3a64f', { roughness: 0.3, metalness: 0.86 }),
      medBody: std('#e7e1d3', { roughness: 0.55, metalness: 0.08 }),
      medTrim: std('#3a4448', { roughness: 0.55, metalness: 0.25 }),
      medRed: std('#d2382f', { roughness: 0.5, metalness: 0.08, emissive: new THREE.Color('#d2382f'), emissiveIntensity: 0.35 }),
      ammoLabel: new THREE.MeshStandardMaterial({ map: ammoLabelTex, roughness: 0.6, emissive: '#ffffff', emissiveMap: ammoLabelTex, emissiveIntensity: 0.35 }),
      medLabel: new THREE.MeshStandardMaterial({ map: medLabelTex, roughness: 0.6, emissive: '#ffffff', emissiveMap: medLabelTex, emissiveIntensity: 0.3 }),
      ammoRing: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf33'), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }),
      medRing: new THREE.MeshBasicMaterial({ color: new THREE.Color('#53f0b2'), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }),
      ammoGlow: new THREE.SpriteMaterial({ map: this.glowTex, color: new THREE.Color('#ffd04a'), transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      medGlow: new THREE.SpriteMaterial({ map: this.glowTex, color: new THREE.Color('#64f5c0'), transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
    };
  }

  makeBox(parent, w, h, d, mat, x, y, z) {
    const m = new THREE.Mesh(this.geos.unit, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  makeVisual(type) {
    const M = this.mats;
    const G = this.geos;
    const spin = new THREE.Group();
    if (type === 'ammo') {
      this.makeBox(spin, 0.44, 0.25, 0.3, M.ammoBody, 0, 0, 0);
      this.makeBox(spin, 0.47, 0.065, 0.32, M.ammoLid, 0, 0.14, 0);
      this.makeBox(spin, 0.455, 0.04, 0.31, M.ammoBand, 0, 0.1, 0);
      this.makeBox(spin, 0.06, 0.265, 0.315, M.ammoBand, -0.14, 0, 0);
      this.makeBox(spin, 0.06, 0.265, 0.315, M.ammoBand, 0.14, 0, 0);
      for (let i = 0; i < 4; i++) {
        const round = new THREE.Mesh(G.cyl, M.brass);
        round.position.set(-0.105 + i * 0.07, 0.2, 0.04);
        spin.add(round);
        const tip = new THREE.Mesh(G.cyl, M.ammoBand);
        tip.scale.set(0.85, 0.32, 0.85);
        tip.position.set(-0.105 + i * 0.07, 0.29, 0.04);
        spin.add(tip);
      }
      for (const sz of [1, -1]) {
        const label = new THREE.Mesh(G.plane, M.ammoLabel);
        label.position.set(0, -0.01, sz * 0.152);
        label.rotation.y = sz > 0 ? 0 : Math.PI;
        spin.add(label);
      }
      const endLabel = new THREE.Mesh(G.plane, M.ammoLabel);
      endLabel.position.set(0.222, -0.01, 0);
      endLabel.rotation.y = Math.PI / 2;
      endLabel.scale.set(0.55, 0.86, 1);
      spin.add(endLabel);
    } else {
      this.makeBox(spin, 0.42, 0.28, 0.27, M.medBody, 0, 0, 0);
      this.makeBox(spin, 0.44, 0.05, 0.29, M.medTrim, 0, -0.125, 0);
      this.makeBox(spin, 0.44, 0.045, 0.29, M.medTrim, 0, 0.125, 0);
      // red cross on top
      this.makeBox(spin, 0.21, 0.025, 0.06, M.medRed, 0, 0.152, 0);
      this.makeBox(spin, 0.06, 0.025, 0.21, M.medRed, 0, 0.152, 0);
      // cross on ends
      for (const sx of [1, -1]) {
        this.makeBox(spin, 0.02, 0.16, 0.055, M.medRed, sx * 0.214, 0, 0);
        this.makeBox(spin, 0.02, 0.055, 0.16, M.medRed, sx * 0.214, 0, 0);
      }
      // handle
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 14, Math.PI), M.medTrim);
      handle.position.set(0, 0.17, 0);
      spin.add(handle);
      const label = new THREE.Mesh(G.plane, M.medLabel);
      label.position.set(0, -0.01, 0.137);
      spin.add(label);
      const labelB = new THREE.Mesh(G.plane, M.medLabel);
      labelB.position.set(0, -0.01, -0.137);
      labelB.rotation.y = Math.PI;
      spin.add(labelB);
    }
    return spin;
  }

  spawn(type, x, z, opts = {}) {
    const group = new THREE.Group();
    const baseY = opts.baseY ?? 0.06;
    group.position.set(x, baseY, z);
    const spin = this.makeVisual(type);
    spin.position.y = 0.26;
    group.add(spin);
    const ring = new THREE.Mesh(this.geos.ring, type === 'ammo' ? this.mats.ammoRing : this.mats.medRing);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.035;
    ring.renderOrder = 3;
    group.add(ring);
    const beam = new THREE.Sprite(type === 'ammo' ? this.mats.ammoGlow : this.mats.medGlow);
    beam.position.y = 0.5;
    beam.scale.set(1.2, 1.9, 1);
    group.add(beam);
    this.group.add(group);
    const item = {
      type, group, spin, ring, beam,
      x, z, baseY,
      amount: opts.amount ?? (type === 'ammo' ? 1 : 35),
      life: opts.stationary ? Infinity : (opts.life ?? 30),
      age: 0,
      phase: Math.random() * 6.28,
      stationary: !!opts.stationary,
      collected: false,
      deniedT: 0
    };
    this.items.push(item);
    return item;
  }

  spawnStationSupplies(station) {
    const benches = station.benches || [];
    benches.forEach((bx, i) => {
      if (i % 2 === 0) this.spawn('med', bx, -5.14, { baseY: 0.7, stationary: true, amount: 35 });
      else this.spawn('ammo', bx, -5.14, { baseY: 0.7, stationary: true, amount: 1 });
    });
  }

  update(dt, player, onCollect) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.age += dt;
      if (it.age > it.life) {
        it.group.removeFromParent();
        this.items.splice(i, 1);
        continue;
      }
      const bob = Math.sin(it.age * 2.7 + it.phase) * 0.055;
      it.spin.position.y = 0.26 + bob;
      it.spin.rotation.y += dt * 1.65;
      const pulse = 1 + Math.sin(it.age * 3.4 + it.phase) * 0.07;
      it.ring.scale.setScalar(pulse);
      it.ring.rotation.z += dt * 0.5;
      it.beam.position.y = 0.52 + bob * 0.3;
      if (it.life !== Infinity && it.life - it.age < 4) {
        it.group.visible = Math.sin(it.age * 22) > -0.35;
      }
      if (it.deniedT > 0) it.deniedT = Math.max(0, it.deniedT - dt);
      const dx = player.pos.x - it.x;
      const dz = player.pos.z - it.z;
      if (dx * dx + dz * dz < 1.42 * 1.42 && it.deniedT <= 0) {
        const took = onCollect(it);
        if (took) {
          const burstPos = new THREE.Vector3(it.x, it.baseY + 0.4, it.z);
          this.effects.spawnPickupBurst(burstPos, it.type === 'ammo' ? '#ffd04a' : '#6ff5c2');
          it.group.removeFromParent();
          this.items.splice(i, 1);
        } else {
          it.deniedT = 2.2;
        }
      }
    }
  }

  clear() {
    for (const it of this.items) it.group.removeFromParent();
    this.items.length = 0;
  }
}
