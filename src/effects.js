import * as THREE from 'three';

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

function randRange(a, b) {
  return a + Math.random() * (b - a);
}

export class Effects {
  constructor(scene, camera, damageLayer) {
    this.scene = scene;
    this.camera = camera;
    this.damageLayer = damageLayer;
    this.group = new THREE.Group();
    this.group.name = 'effects';
    scene.add(this.group);

    // --- Tracer pool ---------------------------------------------------------
    this.tracerGeom = new THREE.BoxGeometry(1, 1, 1);
    this.tracers = [];
    for (let i = 0; i < 34; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false
      });
      const mesh = new THREE.Mesh(this.tracerGeom, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      this.group.add(mesh);
      this.tracers.push({ mesh, mat, active: false, life: 0, maxLife: 0.08, width: 0.02 });
    }

    // --- Particle pool -------------------------------------------------------
    this.particleGeom = new THREE.BoxGeometry(1, 1, 1);
    this.particles = [];
    for (let i = 0; i < 150; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false });
      const mesh = new THREE.Mesh(this.particleGeom, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.particles.push({
        mesh, mat, active: false, vel: new THREE.Vector3(), life: 0, maxLife: 1,
        gravity: 12, drag: 0.6, size: 0.06, spin: new THREE.Vector3(), floorY: null
      });
    }
    this.particleCursor = 0;

    // --- Damage number DOM pool ---------------------------------------------
    this.numbers = [];
    this.damageLayer = damageLayer;
    if (damageLayer) {
      for (let i = 0; i < 30; i++) {
        const el = document.createElement('div');
        el.className = 'dmg-number';
        el.style.display = 'none';
        damageLayer.appendChild(el);
        this.numbers.push({ el, active: false, age: 0, maxAge: 0.74, x: 0, y: 0, driftX: 0, rise: 70, scale: 1 });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Tracers
  // ---------------------------------------------------------------------------
  spawnTracer(from, to, color = '#ffe7ad', width = 0.022, life = 0.075) {
    _v1.subVectors(to, from);
    const len = _v1.length();
    if (len < 0.05) return;
    let t = this.tracers.find((tr) => !tr.active);
    if (!t) t = this.tracers[0];
    t.active = true;
    t.life = life;
    t.maxLife = life;
    t.width = width;
    t.mesh.visible = true;
    t.mesh.position.copy(from).addScaledVector(_v1, 0.5);
    _v2.copy(_v1).normalize();
    t.mesh.quaternion.setFromUnitVectors(Z_AXIS, _v2);
    t.mesh.scale.set(width, width, len);
    t.mat.color.set(color);
    t.mat.opacity = 0.95;
  }

  // ---------------------------------------------------------------------------
  // Particles
  // ---------------------------------------------------------------------------
  spawnParticles(pos, opts = {}) {
    const {
      count = 8, colors = ['#ffd27a'], speed = 3.2, speedMin = 0.4, spread = 1,
      dir = null, dirBias = 0, gravity = 12, life = 0.45, lifeJitter = 0.3,
      size = 0.055, sizeJitter = 0.5, drag = 0.8, floorY = 0.03, additive = false, lift = 0.6
    } = opts;
    for (let n = 0; n < count; n++) {
      let p = null;
      for (let k = 0; k < this.particles.length; k++) {
        this.particleCursor = (this.particleCursor + 1) % this.particles.length;
        if (!this.particles[this.particleCursor].active) {
          p = this.particles[this.particleCursor];
          break;
        }
      }
      if (!p) return;
      p.active = true;
      p.maxLife = life * (1 - lifeJitter + Math.random() * lifeJitter * 2);
      p.life = p.maxLife;
      p.size = size * (1 - sizeJitter + Math.random() * sizeJitter * 2);
      p.gravity = gravity;
      p.drag = drag;
      p.floorY = floorY;
      p.mesh.visible = true;
      p.mesh.position.copy(pos);
      p.mesh.position.x += randRange(-0.08, 0.08) * spread;
      p.mesh.position.y += randRange(-0.08, 0.08) * spread;
      p.mesh.position.z += randRange(-0.08, 0.08) * spread;
      p.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.mesh.scale.setScalar(p.size);
      p.mat.color.set(colors[Math.floor(Math.random() * colors.length)]);
      p.mat.opacity = 1;
      p.mat.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
      p.mat.toneMapped = !additive;
      p.mat.needsUpdate = true;
      // Random direction on sphere
      const theta = Math.random() * Math.PI * 2;
      const z = randRange(-1, 1);
      const r = Math.sqrt(Math.max(0, 1 - z * z));
      _v1.set(r * Math.cos(theta), z, r * Math.sin(theta));
      if (dir) {
        _v1.multiplyScalar(1 - dirBias);
        _v1.addScaledVector(dir, dirBias);
      }
      _v1.y += lift * 0.4;
      _v1.normalize();
      const sp = speed * (speedMin + Math.random() * (1 - speedMin));
      p.vel.copy(_v1).multiplyScalar(sp);
      p.spin.set(randRange(-8, 8), randRange(-8, 8), randRange(-8, 8));
    }
  }

  spawnBloodBurst(pos, dir, heavy = false) {
    this.spawnParticles(pos, {
      count: heavy ? 18 : 8,
      colors: ['#7e1f24', '#a52a2c', '#5a151a', '#4a5c37', '#3b1d1f'],
      speed: heavy ? 4.6 : 3.1,
      dir, dirBias: 0.38,
      gravity: 14, life: heavy ? 0.6 : 0.45, size: heavy ? 0.075 : 0.05,
      floorY: 0.03, lift: 0.35
    });
  }

  spawnHitSpark(pos, color = '#ffe4a3', heavy = false) {
    this.spawnParticles(pos, {
      count: heavy ? 10 : 4,
      colors: [color, '#ffffff', color],
      speed: heavy ? 6.5 : 4.2,
      gravity: 4, life: heavy ? 0.3 : 0.2, size: heavy ? 0.06 : 0.038,
      additive: true, drag: 2.2, floorY: -10, lift: 0.2
    });
  }

  spawnImpactDust(pos, color = '#b4ada0') {
    this.spawnParticles(pos, {
      count: 4, colors: [color, '#8b877e'],
      speed: 1.8, gravity: 3, life: 0.34, size: 0.042, additive: false, drag: 2,
      floorY: null, lift: 0.5
    });
  }

  spawnDeathBurst(pos, colors) {
    this.spawnParticles(pos, {
      count: 16,
      colors: colors || ['#7e1f24', '#a52a2c', '#3c4a36', '#2e333d', '#5a151a'],
      speed: 4.2, gravity: 13, life: 0.7, size: 0.07, floorY: 0.04, lift: 0.45
    });
  }

  spawnGlassBurst(pos) {
    this.spawnParticles(pos, {
      count: 22,
      colors: ['#bff4ff', '#8edbe9', '#ffffff', '#62c4da'],
      speed: 4.8, gravity: 11, life: 0.65, size: 0.055, floorY: -2, additive: false, drag: 0.4, lift: 0.3
    });
  }

  spawnPickupBurst(pos, color = '#ffcf33') {
    this.spawnParticles(pos, {
      count: 12, colors: [color, '#ffffff', color],
      speed: 2.4, gravity: -1.5, life: 0.5, size: 0.045, additive: true, drag: 1.8, floorY: -10, lift: 0.9
    });
  }

  // ---------------------------------------------------------------------------
  // Floating damage numbers
  // ---------------------------------------------------------------------------
  damageNumber(worldPos, text, kind = '') {
    if (!this.damageLayer || !this.numbers.length) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    _v3.copy(worldPos);
    _v3.x += randRange(-0.14, 0.14);
    _v3.y += randRange(-0.08, 0.1);
    _v3.project(this.camera);
    if (_v3.z < -1 || _v3.z > 1) return;
    const sx = (_v3.x * 0.5 + 0.5) * width;
    const sy = (-_v3.y * 0.5 + 0.5) * height;
    if (sx < -60 || sx > width + 60 || sy < -40 || sy > height + 40) return;

    let slot = this.numbers.find((n) => !n.active);
    if (!slot) {
      slot = this.numbers.reduce((a, b) => (a.age / a.maxAge > b.age / b.maxAge ? a : b));
    }
    slot.active = true;
    slot.age = 0;
    slot.maxAge = kind === 'kill' ? 0.85 : 0.72;
    slot.x = sx;
    slot.y = sy;
    slot.driftX = randRange(-24, 24);
    slot.rise = kind === 'head' ? 86 : kind === 'kill' ? 78 : 66;
    slot.scale = kind === 'head' ? 1.16 : kind === 'kill' ? 1.08 : 1.0;
    slot.el.textContent = text;
    slot.el.className = `dmg-number${kind ? ` is-${kind}` : ''}`;
    slot.el.style.display = 'block';
    slot.el.style.left = `${sx}px`;
    slot.el.style.top = `${sy}px`;
    slot.el.style.opacity = '1';
    slot.el.style.transform = `translate(-50%, -50%) scale(${slot.scale})`;
  }

  // ---------------------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------------------
  update(dt) {
    for (const t of this.tracers) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.mesh.visible = false;
        continue;
      }
      const k = t.life / t.maxLife;
      t.mat.opacity = 0.15 + 0.85 * k;
      const w = t.width * (0.65 + 0.35 * k);
      t.mesh.scale.x = w;
      t.mesh.scale.y = w;
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.floorY !== null && p.mesh.position.y < p.floorY) {
        p.mesh.position.y = p.floorY;
        p.vel.y = Math.abs(p.vel.y) * 0.28;
        p.vel.x *= 0.6;
        p.vel.z *= 0.6;
        p.spin.multiplyScalar(0.5);
      }
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;
      const k = p.life / p.maxLife;
      p.mat.opacity = Math.min(1, k * 2.4);
      const s = p.size * (0.35 + 0.65 * k);
      p.mesh.scale.setScalar(s);
    }

    for (const n of this.numbers) {
      if (!n.active) continue;
      n.age += dt;
      if (n.age >= n.maxAge) {
        n.active = false;
        n.el.style.display = 'none';
        continue;
      }
      const p = n.age / n.maxAge;
      const easeOut = 1 - (1 - p) * (1 - p);
      const y = n.y - easeOut * n.rise;
      const x = n.x + n.driftX * easeOut;
      const pop = p < 0.14 ? 1.32 - (p / 0.14) * 0.32 : 1;
      const fade = p > 0.62 ? 1 - (p - 0.62) / 0.38 : 1;
      n.el.style.transform = `translate(-50%, -50%) translate(${(x - n.x).toFixed(1)}px, ${(y - n.y).toFixed(1)}px) scale(${(n.scale * pop).toFixed(3)})`;
      n.el.style.opacity = fade.toFixed(3);
    }
  }

  clear() {
    for (const t of this.tracers) {
      t.active = false;
      t.mesh.visible = false;
    }
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const n of this.numbers) {
      n.active = false;
      n.el.style.display = 'none';
    }
  }
}
