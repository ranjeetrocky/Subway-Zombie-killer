import * as THREE from 'three';
import { ZOMBIES, WORLD } from './config.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
function damp(current, target, lambda, dt) {
  return THREE.MathUtils.damp(current, target, lambda, dt);
}
function angleDelta(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const ocx = ox - cx;
  const ocy = oy - cy;
  const ocz = oz - cz;
  const b = ocx * dx + ocy * dy + ocz * dz;
  const c = ocx * ocx + ocy * ocy + ocz * ocz - r * r;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const s = Math.sqrt(disc);
  let t = -b - s;
  if (t < 0) t = -b + s;
  return t >= 0 ? t : -1;
}

export class ZombieManager {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.zombies = [];
    this.idCounter = 0;
    this.groanCooldown = 0;

    this.geos = {
      torso: new THREE.BoxGeometry(0.56, 0.64, 0.34),
      chest: new THREE.BoxGeometry(0.61, 0.24, 0.37),
      hips: new THREE.BoxGeometry(0.48, 0.24, 0.3),
      head: new THREE.BoxGeometry(0.34, 0.36, 0.34),
      jaw: new THREE.BoxGeometry(0.26, 0.085, 0.24),
      neck: new THREE.BoxGeometry(0.16, 0.12, 0.16),
      arm: new THREE.BoxGeometry(0.16, 0.64, 0.18),
      hand: new THREE.BoxGeometry(0.175, 0.17, 0.195),
      leg: new THREE.BoxGeometry(0.21, 0.78, 0.23),
      boot: new THREE.BoxGeometry(0.23, 0.14, 0.35),
      shoulder: new THREE.BoxGeometry(0.29, 0.2, 0.34),
      eye: new THREE.BoxGeometry(0.075, 0.05, 0.03),
      stripe: new THREE.BoxGeometry(0.07, 0.28, 0.025),
      strap: new THREE.BoxGeometry(0.62, 0.1, 0.37),
      cap: new THREE.BoxGeometry(0.37, 0.095, 0.38),
      brim: new THREE.BoxGeometry(0.34, 0.035, 0.2),
      hood: new THREE.BoxGeometry(0.41, 0.17, 0.4),
      vest: new THREE.BoxGeometry(0.44, 0.4, 0.37),
      band: new THREE.BoxGeometry(0.18, 0.085, 0.2),
      ring: new THREE.RingGeometry(0.74, 0.93, 34)
    };
  }

  makeMat(color, rough = 0.9, metal = 0.02) {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(color), roughness: rough, metalness: metal,
      emissive: new THREE.Color('#ffe0aa'), emissiveIntensity: 0
    });
  }

  buildMesh(type) {
    const cfg = ZOMBIES[type];
    const G = this.geos;
    const cloth = cfg.cloth[Math.floor(Math.random() * cfg.cloth.length)];
    const mats = {
      skin: this.makeMat(cfg.skin, 0.88),
      cloth: this.makeMat(cloth, 0.94),
      pants: this.makeMat(cfg.pants, 0.92),
      accent: this.makeMat(cfg.accent, 0.7, 0.06),
      dark: this.makeMat('#1b1e21', 0.86),
      eye: new THREE.MeshBasicMaterial({ color: new THREE.Color(cfg.eye), toneMapped: false }),
      ring: new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ff4938'), transparent: true, opacity: 0,
        depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false
      })
    };

    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);

    const mesh = (geo, mat, x, y, z, parent = body) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };

    // Core body
    mesh(G.hips, mats.pants, 0, 0.86, 0);
    mesh(G.torso, mats.cloth, 0, 1.24, 0);
    mesh(G.neck, mats.skin, 0, 1.58, 0);
    mesh(G.strap, mats.dark, 0, 1.01, 0);

    if (type === 'brute') {
      mesh(G.vest, mats.accent, 0, 1.31, 0.005);
      mesh(G.chest, mats.dark, 0, 1.5, 0);
      mesh(G.stripe, mats.dark, -0.13, 1.34, 0.195);
      mesh(G.stripe, mats.dark, 0.13, 1.34, 0.195);
    } else if (type === 'runner') {
      mesh(G.chest, mats.accent, 0, 1.4, 0.01);
      mesh(G.stripe, mats.dark, 0, 1.4, 0.19);
    } else {
      mesh(G.chest, mats.cloth, 0, 1.38, 0.01);
      mesh(G.stripe, mats.accent, -0.12, 1.3, 0.177);
      mesh(G.stripe, mats.dark, 0.12, 1.3, 0.177);
    }

    // Head
    const head = new THREE.Group();
    head.position.set(0, 1.64, 0);
    body.add(head);
    mesh(G.head, mats.skin, 0, 0.13, 0, head);
    const jaw = mesh(G.jaw, mats.skin, 0, 0.0, 0.085, head);
    const eyeL = mesh(G.eye, mats.eye, -0.085, 0.16, 0.174, head);
    const eyeR = mesh(G.eye, mats.eye, 0.085, 0.16, 0.174, head);
    if (type === 'brute') {
      mesh(G.cap, mats.dark, 0, 0.31, -0.01, head);
    } else if (type === 'runner') {
      mesh(G.hood, mats.cloth, 0, 0.27, -0.035, head);
    } else if (Math.random() < 0.42) {
      mesh(G.cap, mats.accent, 0, 0.325, 0, head);
      mesh(G.brim, mats.dark, 0, 0.29, 0.24, head);
    }
    head.rotation.z = (Math.random() - 0.5) * 0.28;

    // Arms
    const buildArm = (side) => {
      const arm = new THREE.Group();
      arm.position.set(side * (type === 'brute' ? 0.43 : 0.4), 1.49, 0);
      body.add(arm);
      mesh(G.arm, mats.cloth, 0, -0.31, 0, arm);
      mesh(G.hand, mats.skin, 0, -0.69, 0, arm);
      if (type === 'brute') {
        mesh(G.shoulder, mats.dark, side * 0.045, 0.03, 0, arm);
        mesh(G.band, mats.accent, 0, -0.5, 0, arm);
      } else if (type === 'runner') {
        mesh(G.band, mats.accent, 0, -0.22, 0, arm);
      } else {
        mesh(G.band, mats.dark, 0, -0.44, 0, arm);
      }
      arm.rotation.z = side * (type === 'brute' ? 0.22 : 0.08);
      return arm;
    };
    const armL = buildArm(-1);
    const armR = buildArm(1);

    // Legs
    const buildLeg = (side) => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.155, 0.86, 0);
      body.add(leg);
      mesh(G.leg, mats.pants, 0, -0.39, 0, leg);
      mesh(G.boot, mats.dark, 0, -0.805, 0.05, leg);
      return leg;
    };
    const legL = buildLeg(-1);
    const legR = buildLeg(1);

    // Telegraph ring
    const ring = new THREE.Mesh(G.ring, mats.ring);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    ring.visible = false;
    ring.renderOrder = 3;
    group.add(ring);

    return {
      group, body, ring, mats,
      parts: { head, jaw, eyeL, eyeR, armL, armR, legL, legR },
      clothColor: cloth
    };
  }

  spawn(type, opts = {}) {
    const cfg = ZOMBIES[type];
    if (!cfg) return null;
    const { group, body, ring, mats, parts } = this.buildMesh(type);
    this.scene.add(group);

    const difficulty = this.game.stationIndex || 0;
    const mode = opts.mode || 'platform';
    const scale = cfg.scale * (opts.scaleMul || 1);
    const hpMul = (1 + difficulty * 0.16) * (opts.hpMul || 1);
    const hp = cfg.hp * hpMul;
    const rdmgMul = 1 + difficulty * 0.065;
    const speedMul = 1 + Math.min(0.22, difficulty * 0.022);
    const isClinger = mode === 'clinger';
    const x = opts.x ?? 0;
    const zCoord = opts.z ?? 0;
    const y = opts.y ?? (mode === 'cabin' ? 0.08 : 0.0);

    const zombie = {
      id: ++this.idCounter,
      type, cfg, mode,
      group, body, ring, mats, parts,
      pos: new THREE.Vector3(x, y, zCoord),
      vel: new THREE.Vector3(),
      knock: new THREE.Vector3(),
      hp, maxHp: hp,
      speed: cfg.speed * speedMul,
      damage: cfg.damage * rdmgMul,
      radius: cfg.radius,
      scale,
      attackRange: cfg.attackRange + (mode === 'cabin' ? 0.0 : 0.0),
      windupDur: cfg.windup * (mode === 'cabin' ? 0.86 : 1.0),
      recoverDur: cfg.recover,
      cooldown: 0,
      state: 'spawn',
      stateT: 0,
      deadT: 0,
      hitFlash: 0,
      anim: Math.random() * 6.28,
      animRate: type === 'runner' ? 11.5 : type === 'brute' ? 4.9 : 6.4,
      seed: Math.random() * 100,
      facing: opts.facing ?? (isClinger ? Math.PI : Math.atan2(-x, zCoord - 2.5)),
      headTilt: (Math.random() - 0.5) * 0.28,
      groanT: 1 + Math.random() * 5,
      eyeBase: new THREE.Color(cfg.eye),
      flashBase: new THREE.Color('#ffe3b0'),
      fallDir: 1,
      fallBaseRot: 0,
      stateBefore: 'chase',
      clingLeft: opts.clingTime ?? 5.2,
      clingTotal: opts.clingTime ?? 5.2,
      dead: false
    };

    group.position.copy(zombie.pos);
    group.rotation.y = zombie.facing;
    group.scale.setScalar(scale * 0.35);
    for (const k of ['skin', 'cloth', 'pants', 'accent', 'dark']) {
      mats[k].emissive.copy(zombie.flashBase);
    }
    this.zombies.push(zombie);
    return zombie;
  }

  aliveCount(mode = 'platform') {
    let count = 0;
    for (const z of this.zombies) {
      if (z.state !== 'dead' && z.mode === mode) count++;
    }
    return count;
  }

  transitAliveCount() {
    let count = 0;
    for (const z of this.zombies) {
      if (z.state !== 'dead' && (z.mode === 'cabin' || z.mode === 'clinger')) count++;
    }
    return count;
  }

  removeZombie(z) {
    const idx = this.zombies.indexOf(z);
    if (idx !== -1) this.zombies.splice(idx, 1);
    z.group.removeFromParent();
    for (const key in z.mats) {
      const m = z.mats[key];
      if (m && m.dispose) m.dispose();
    }
    z.dead = true;
  }

  removeMode(mode) {
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      const match = mode === 'all'
        ? true
        : mode === 'transit'
          ? (z.mode === 'cabin' || z.mode === 'clinger')
          : z.mode === mode;
      if (match) this.removeZombie(z);
    }
  }

  clearAll() {
    for (let i = this.zombies.length - 1; i >= 0; i--) this.removeZombie(this.zombies[i]);
  }

  // ---------------------------------------------------------------------------
  // Hitscan
  // ---------------------------------------------------------------------------
  raycast(origin, dir, maxRange) {
    const hits = [];
    const ox = origin.x, oy = origin.y, oz = origin.z;
    const dx = dir.x, dy = dir.y, dz = dir.z;
    for (const z of this.zombies) {
      if (z.state === 'dead') continue;
      if (z.state === 'spawn' && z.stateT < 0.16) continue;
      const s = z.scale;
      const p = z.pos;
      const bodyT = raySphere(ox, oy, oz, dx, dy, dz, p.x, p.y + 1.17 * s, p.z, 0.45 * s);
      const headT = raySphere(ox, oy, oz, dx, dy, dz, p.x, p.y + 1.76 * s, p.z, 0.255 * s);
      const bodyValid = bodyT >= 0 && bodyT <= maxRange;
      const headValid = headT >= 0 && headT <= maxRange;
      if (!bodyValid && !headValid) continue;
      const t = Math.min(bodyValid ? bodyT : Infinity, headValid ? headT : Infinity);
      hits.push({ zombie: z, t, headshot: headValid, point: null });
    }
    hits.sort((a, b) => a.t - b.t);
    return hits;
  }

  damage(zombie, amount, info = {}) {
    if (!zombie || zombie.state === 'dead') return { killed: false, dealt: 0 };
    const dmg = amount;
    zombie.hp -= dmg;
    zombie.hitFlash = 1;
    const dir = info.dir;
    if (dir && info.knockback) {
      const resist = zombie.type === 'brute' ? 0.2 : zombie.mode === 'clinger' ? 0 : zombie.mode === 'cabin' ? 0.5 : 1.0;
      zombie.knock.x += dir.x * info.knockback * resist;
      zombie.knock.z += dir.z * info.knockback * resist;
    }
    if (zombie.hp <= 0) {
      this.killZombie(zombie, info);
      return { killed: true, dealt: dmg };
    }
    return { killed: false, dealt: dmg };
  }

  killZombie(zombie, info = {}) {
    zombie.state = 'dead';
    zombie.deadT = 0;
    zombie.hp = 0;
    zombie.knock.set(0, 0, 0);
    zombie.ring.visible = false;
    zombie.fallBaseRot = zombie.body.rotation.x;
    // Fall away from the shot if we have a direction
    if (info.dir) {
      const fx = Math.sin(zombie.facing);
      const fz = Math.cos(zombie.facing);
      const dot = info.dir.x * fx + info.dir.z * fz; // >0 means shot traveling toward local +Z (from behind)
      zombie.fallDir = dot > 0 ? -1 : 1;
    } else {
      zombie.fallDir = Math.random() < 0.5 ? -1 : 1;
    }
    this.game.effects.spawnDeathBurst(
      new THREE.Vector3(zombie.pos.x, zombie.pos.y + 1.1 * zombie.scale, zombie.pos.z),
      [zombie.mats.cloth.color.getStyle(), zombie.mats.accent.color.getStyle(), '#7e1f24', '#a52a2c', '#3c4a36']
    );
    this.game.onZombieKilled(zombie, info);
  }

  // ---------------------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------------------
  update(dt, time) {
    this.groanCooldown = Math.max(0, this.groanCooldown - dt);
    const player = this.game.player;
    const px = player.pos.x;
    const pz = player.pos.z;
    const colliders = this.game.stationColliders || [];

    // ---- Per-zombie state ----
    const active = this.zombies;
    for (let i = active.length - 1; i >= 0; i--) {
      const z = active[i];
      if (z.state === 'dead') {
        this.updateDeath(z, dt);
        continue;
      }

      z.cooldown = Math.max(0, z.cooldown - dt);
      if (z.hitFlash > 0) {
        z.hitFlash = Math.max(0, z.hitFlash - dt * 6.5);
        const f = z.hitFlash;
        for (const k of ['skin', 'cloth', 'pants', 'accent', 'dark']) z.mats[k].emissiveIntensity = f * 1.0;
        z.mats.eye.color.copy(z.eyeBase).lerp(new THREE.Color('#ffffff'), f * 0.4);
      }

      // Spawn pop-in
      if (z.state === 'spawn') {
        z.stateT += dt;
        const p = clamp(z.stateT / (z.mode === 'clinger' ? 0.34 : 0.46), 0, 1);
        const ease = 1 - Math.pow(1 - p, 3);
        const pop = 1 + 0.07 * Math.sin(p * Math.PI);
        z.group.scale.setScalar(z.scale * (0.35 + 0.65 * ease) * pop);
        z.group.position.copy(z.pos);
        if (p >= 1) {
          z.group.scale.setScalar(z.scale);
          z.stateT = 0;
          if (z.mode === 'clinger') {
            z.state = 'cling';
            z.clingLeft = z.clingTotal;
          } else {
            z.state = 'chase';
            z.cooldown = 0.15;
          }
        }
        continue;
      }

      // Clingers outside the train window
      if (z.mode === 'clinger' && z.state === 'cling') {
        this.updateClinger(z, dt, time);
        continue;
      }

      z.stateT += dt;

      // ---- Steering / attack state machine ----
      const dx = px - z.pos.x;
      const dz = pz - z.pos.z;
      const dist = Math.max(0.001, Math.hypot(dx, dz));
      const nx = dx / dist;
      const nz = dz / dist;
      const wantFacing = Math.atan2(nx, nz);
      z.facing += angleDelta(z.facing, wantFacing) * Math.min(1, dt * 9);

      let targetVx = 0;
      let targetVz = 0;

      if (z.state === 'chase') {
        if (dist <= z.attackRange && z.cooldown <= 0) {
          z.state = 'windup';
          z.stateT = 0;
          z.vel.x *= 0.4;
          z.vel.z *= 0.4;
          this.game.audio.zombieSnarl(z.type, this.panFor(z.pos));
        } else {
          let speed = z.speed;
          if (z.type === 'runner') speed *= 0.82 + 0.3 * Math.pow(Math.sin(z.seed + time * (2.2 + (z.seed % 1))), 2);
          if (dist < z.attackRange * 0.86) speed = 0;
          targetVx = nx * speed;
          targetVz = nz * speed;
        }
      } else if (z.state === 'windup') {
        if (z.stateT >= z.windupDur) {
          // Strike
          if (dist <= z.attackRange + 0.35) {
            this.game.damagePlayer(z.damage, z, 'zombie');
          } else {
            this.game.audio.zombieMiss(z.type, this.panFor(z.pos));
          }
          z.state = 'recover';
          z.stateT = 0;
          z.cooldown = z.cfg.attackCooldown;
        }
      } else if (z.state === 'recover') {
        if (z.stateT >= z.recoverDur) {
          z.state = 'chase';
          z.stateT = 0;
        }
      }

      const accel = z.state === 'chase' ? 9 : 14;
      z.vel.x = damp(z.vel.x, targetVx, accel, dt);
      z.vel.z = damp(z.vel.z, targetVz, accel, dt);
      z.pos.x += (z.vel.x + z.knock.x) * dt;
      z.pos.z += (z.vel.z + z.knock.z) * dt;
      z.knock.multiplyScalar(Math.exp(-6.2 * dt));

      // Occasional groans
      z.groanT -= dt;
      if (z.groanT <= 0) {
        z.groanT = (3.6 + Math.random() * 4.5) / z.cfg.groanRate;
        if (this.groanCooldown <= 0) {
          this.groanCooldown = 0.45;
          this.game.audio.zombieGroan(z.type, this.panFor(z.pos), dist);
        }
      }
    }

    // ---- Separation + containment ----
    for (let i = 0; i < active.length; i++) {
      const a = active[i];
      if (a.state === 'dead' || a.mode === 'clinger' || a.state === 'spawn') continue;
      for (let j = i + 1; j < active.length; j++) {
        const b = active[j];
        if (b.state === 'dead' || b.mode === 'clinger' || b.state === 'spawn' || b.mode !== a.mode) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const minDist = a.radius + b.radius + 0.22;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDist * minDist) {
          const d = Math.sqrt(d2) || 0.0001;
          const push = (minDist - d) * 0.5;
          const ux = d > 0.001 ? dx / d : Math.cos(a.seed + i);
          const uz = d > 0.001 ? dz / d : Math.sin(a.seed + j);
          a.pos.x -= ux * push;
          a.pos.z -= uz * push;
          b.pos.x += ux * push;
          b.pos.z += uz * push;
        }
      }
    }

    for (const z of active) {
      if (z.state === 'dead' || z.state === 'spawn') continue;
      if (z.mode === 'clinger') continue;

      if (z.mode === 'platform') {
        z.pos.x = clamp(z.pos.x, WORLD.PLATFORM_MIN_X + 0.35, WORLD.PLATFORM_MAX_X - 0.35);
        z.pos.z = clamp(z.pos.z, -5.12, -0.6);
        for (const c of colliders) {
          const dx = z.pos.x - c.x;
          const dz = z.pos.z - c.z;
          const minD = c.r + z.radius * 0.92;
          const d2 = dx * dx + dz * dz;
          if (d2 < minD * minD) {
            const d = Math.sqrt(d2);
            if (d < 0.0001) {
              z.pos.x = c.x + minD;
            } else {
              z.pos.x = c.x + (dx / d) * minD;
              z.pos.z = c.z + (dz / d) * minD;
            }
          }
        }
      } else {
        z.pos.x = clamp(z.pos.x, -11.72, 11.72);
        z.pos.z = clamp(z.pos.z, 1.58, 3.64);
      }
      z.pos.y = z.mode === 'cabin' ? 0.08 : 0;
    }

    // ---- Pose / animation ----
    for (const z of active) {
      if (z.state === 'dead' || z.mode === 'clinger') continue;
      this.animateZombie(z, dt);
      z.group.position.copy(z.pos);
      z.group.rotation.y = z.facing;
    }
  }

  panFor(pos) {
    const cam = this.game.camera;
    const dx = pos.x - cam.position.x;
    const dz = pos.z - cam.position.z;
    const yaw = this.game.player.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const lateral = dx * rx + dz * rz;
    const dist = Math.max(1, Math.hypot(dx, dz));
    return clamp(lateral / dist, -1, 1);
  }

  animateZombie(z, dt) {
    const p = z.parts;
    const cfg = z.cfg;
    const speedNow = Math.hypot(z.vel.x, z.vel.z);
    const ratio = clamp(speedNow / Math.max(0.1, z.speed), 0, 1.4);
    const isBrute = z.type === 'brute';
    const isRunner = z.type === 'runner';
    z.anim += dt * z.animRate * (0.25 + 0.85 * ratio);

    const stride = isRunner ? 0.88 : isBrute ? 0.46 : 0.56;
    const armSwing = isRunner ? 0.45 : isBrute ? 0.24 : 0.26;
    let legX = Math.sin(z.anim) * stride * (0.3 + 0.7 * Math.min(1, ratio));
    let bob = Math.abs(Math.sin(z.anim)) * (isRunner ? 0.055 : isBrute ? 0.03 : 0.045);
    let baseLean = isRunner ? 0.17 : isBrute ? 0.05 : 0.02;
    let lean = baseLean;
    let armBase = isRunner ? -1.12 : isBrute ? -0.42 : -0.86;
    let armL = armBase + Math.sin(z.anim) * armSwing;
    let armR = armBase - Math.sin(z.anim) * armSwing;
    let armZ = isBrute ? 0.24 : 0.09;
    let roll = Math.sin(z.anim * 0.5 + z.seed) * (isRunner ? 0.06 : 0.085);
    let headPitch = 0;
    let ringOpacity = 0;
    let ringScale = 0.75;

    if (z.state === 'windup') {
      const w = clamp(z.stateT / z.windupDur, 0, 1);
      const k = w * w * (3 - 2 * w);
      legX *= 1 - k;
      armL = THREE.MathUtils.lerp(armL, isBrute ? -2.65 : -2.35, k);
      armR = THREE.MathUtils.lerp(armR, isBrute ? -2.45 : -2.15, k);
      armZ = THREE.MathUtils.lerp(armZ, isBrute ? 0.32 : 0.2, k);
      lean = THREE.MathUtils.lerp(lean, isBrute ? -0.34 : -0.25, k);
      bob *= 1 - k;
      headPitch = -0.25 * k;
      roll *= 1 - k * 0.5;
      ringOpacity = 0.25 + 0.72 * w;
      ringScale = 0.72 + 0.42 * w;
    } else if (z.state === 'recover') {
      const r = clamp(z.stateT / z.recoverDur, 0, 1);
      const lunge = Math.sin(r * Math.PI);
      legX *= 0.2;
      armL = THREE.MathUtils.lerp(armL, isBrute ? -1.6 : -1.85, lunge);
      armR = THREE.MathUtils.lerp(armR, isBrute ? -1.4 : -1.65, lunge);
      lean = THREE.MathUtils.lerp(lean, isBrute ? 0.32 : 0.36, lunge);
      bob *= 0.4;
      headPitch = 0.2 * lunge;
      ringOpacity = Math.max(0, 0.5 * (1 - r * 3));
    }

    p.armL.rotation.x = damp(p.armL.rotation.x, armL, 15, dt);
    p.armR.rotation.x = damp(p.armR.rotation.x, armR, 15, dt);
    p.armL.rotation.z = damp(p.armL.rotation.z, armZ, 12, dt);
    p.armR.rotation.z = damp(p.armR.rotation.z, -armZ, 12, dt);
    p.legL.rotation.x = damp(p.legL.rotation.x, legX, 16, dt);
    p.legR.rotation.x = damp(p.legR.rotation.x, -legX, 16, dt);
    z.body.rotation.x = damp(z.body.rotation.x, lean, 12, dt);
    z.body.rotation.z = damp(z.body.rotation.z, roll, 8, dt);
    z.body.position.y = damp(z.body.position.y, bob, 14, dt);
    z.body.position.x = 0;
    z.parts.head.rotation.x = damp(z.parts.head.rotation.x, headPitch + Math.sin(z.anim * 0.5) * 0.05, 12, dt);
    z.parts.jaw.rotation.x = damp(z.parts.jaw.rotation.x, 0.18 + 0.22 * Math.sin(z.anim * 0.8 + z.seed), 8, dt);
    z.parts.legL.position.y = 0.86;
    z.parts.legR.position.y = 0.86;

    if (ringOpacity > 0.01) {
      z.ring.visible = true;
      z.mats.ring.opacity = ringOpacity;
      const pulse = 1 + 0.06 * Math.sin(z.stateT * 30);
      z.ring.scale.setScalar(ringScale * pulse);
    } else if (z.ring.visible) {
      z.ring.visible = false;
    }
  }

  updateClinger(z, dt, time) {
    const p = z.parts;
    z.clingLeft -= dt;
    const wob = Math.sin(time * 9 + z.seed);
    const wob2 = Math.sin(time * 13 + z.seed * 2.1);
    p.armL.rotation.x = damp(p.armL.rotation.x, -1.66 + wob * 0.12, 14, dt);
    p.armR.rotation.x = damp(p.armR.rotation.x, -1.66 - wob * 0.12, 14, dt);
    p.armL.rotation.z = damp(p.armL.rotation.z, 0.34, 12, dt);
    p.armR.rotation.z = damp(p.armR.rotation.z, -0.34, 12, dt);
    p.legL.rotation.x = damp(p.legL.rotation.x, Math.sin(time * 8 + z.seed) * 0.32, 12, dt);
    p.legR.rotation.x = damp(p.legR.rotation.x, -Math.sin(time * 8 + z.seed) * 0.32, 12, dt);
    z.body.rotation.x = damp(z.body.rotation.x, 0.08 + wob2 * 0.03, 10, dt);
    z.body.rotation.z = damp(z.body.rotation.z, wob * 0.05, 10, dt);
    z.body.position.y = Math.abs(Math.sin(time * 5.5 + z.seed)) * 0.025;
    p.head.rotation.x = damp(p.head.rotation.x, -0.16 + wob2 * 0.08, 10, dt);
    p.jaw.rotation.x = 0.2 + 0.25 * Math.abs(Math.sin(time * 7 + z.seed));

    z.pos.y = 0.07 + Math.sin(time * 6 + z.seed) * 0.018;
    z.group.position.copy(z.pos);
    z.group.rotation.y = Math.PI + wob * 0.045;
    z.group.scale.setScalar(z.scale * 0.96);
    z.ring.visible = false;

    // Clawing audio occasionally
    z.groanT -= dt;
    if (z.groanT <= 0) {
      z.groanT = 1.5 + Math.random() * 1.5;
      this.game.audio.windowScratch(this.panFor(z.pos));
    }

    if (z.clingLeft <= 0) this.breachClinger(z);
  }

  breachClinger(z) {
    const glassPos = new THREE.Vector3(z.pos.x, 1.55, WORLD.TRAIN_Z + 1.56);
    this.game.effects.spawnGlassBurst(glassPos);
    z.mode = 'cabin';
    z.state = 'chase';
    z.stateT = 0;
    z.cooldown = 0.55;
    z.pos.y = 0.08;
    z.pos.z = WORLD.TRAIN_Z + 0.82;
    z.body.rotation.x = 0.15;
    z.group.position.copy(z.pos);
    z.group.scale.setScalar(z.scale);
    this.game.onClingerBreach(z);
  }

  updateDeath(z, dt) {
    z.deadT += dt;
    const p = clamp(z.deadT / 0.46, 0, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    const target = -Math.PI / 2 * z.fallDir;
    // Keep a little lateral roll so bodies don't all look identical
    z.body.rotation.x = THREE.MathUtils.lerp(z.fallBaseRot, target, ease);
    z.body.rotation.z = THREE.MathUtils.lerp(z.body.rotation.z, 0.14 * z.fallDir, ease);
    z.body.position.y = damp(z.body.position.y, z.mode === 'clinger' ? -0.5 : 0.05, 8, dt);
    if (z.mode === 'clinger') {
      z.pos.y -= dt * 3.2;
      z.group.position.copy(z.pos);
    } else if (z.deadT > 0.8) {
      z.group.position.y = z.pos.y - (z.deadT - 0.8) * 0.45;
    }
    if (z.deadT > 1.25) this.removeZombie(z);
  }
}
