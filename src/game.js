import * as THREE from 'three';
import { STATE, WORLD, WEAPONS, STATIONS, SETTINGS } from './config.js';
import { buildStation } from './station.js';
import { Train, TransitTunnel } from './train.js';
import { Effects } from './effects.js';
import { Viewmodel } from './weapons.js';
import { ZombieManager } from './enemies.js';
import { PickupManager } from './pickups.js';
import { UI } from './ui.js';
import { AudioEngine } from './audio.js';

const _camPos = new THREE.Vector3();
const _baseDir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _muzzle = new THREE.Vector3();
const _end = new THREE.Vector3();
const _point = new THREE.Vector3();
const _dmgPos = new THREE.Vector3();

const SPAWN_X = -14.2;
const SPAWN_Z = -1.75;
const BEST_KEY = 'lastStopBest_v1';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
function damp(current, target, lambda, dt) {
  return THREE.MathUtils.damp(current, target, lambda, dt);
}
function approach(current, target, maxDelta) {
  if (current < target) return Math.min(current + maxDelta, target);
  return Math.max(current - maxDelta, target);
}
function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function makeEmptyTrainState() {
  return {
    phase: 'waiting',
    doorAnim: 0,
    doorsOpen: false,
    grace: 0,
    boarded: false,
    boardTimer: 0,
    departing: false,
    closeT: 0,
    closeTotal: 1.9,
    timer: 0,
    duration: 1,
    events: [],
    eventIndex: 0,
    clackT: 0,
    speed: 0,
    horn2: false,
    brakesPlayed: false,
    toastShown: false,
    cabinWarned: false,
    distance: 0
  };
}

function makeEmptyStats() {
  return { score: 0, kills: 0, headshots: 0, shots: 0, hits: 0, damageTaken: 0, time: 0, stationsCleared: 0 };
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ui = new UI();
    this.audio = new AudioEngine();

    this.time = 0;
    this.menuTime = 0;
    this.state = STATE.MENU;
    this.paused = false;
    this.noLockMode = false;
    this.hasPointerLock = false;
    this.godMode = false;

    this.stationIndex = 0;
    this.stationRuntime = null;
    this.stationColliders = [];
    this.currentConfig = STATIONS[0];

    // Input
    this.keys = new Set();
    this.fireHeld = false;
    this.firePressed = false;
    this.jumpBuffer = 0;

    // Player
    this.player = {
      pos: new THREE.Vector3(SPAWN_X, 0, SPAWN_Z),
      vel: new THREE.Vector3(),
      yaw: -Math.PI / 2,
      pitch: 0,
      onGround: true,
      hp: 100,
      maxHp: 100,
      radius: WORLD.PLAYER_RADIUS,
      bobPhase: 0,
      bobAmp: 0,
      lastStep: 0,
      landDip: 0,
      landVel: 0,
      recoilPitch: 0,
      recoilPitchVel: 0,
      recoilYaw: 0,
      recoilYawVel: 0
    };
    this.camShake = 0;
    this.sprinting = false;
    this.heartbeatT = 0;
    this.deathT = 0;

    // Weapons
    this.ammo = WEAPONS.map((w) => w.magSize);
    this.reserve = WEAPONS.map((w) => w.reserveStart);
    this.weaponIndex = 0;
    this.pendingIndex = null;
    this.switched = true;
    this.switchTimer = 0;
    this.switchTotal = 0;
    this.cooldown = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.reloadTotal = 0;
    this.bloom = 0;

    // Waves / train / arrival
    this.waveTotal = 3;
    this.waveIndex = 0;
    this.wavePhase = 'idle';
    this.waveTimer = 0;
    this.spawnTimer = 0;
    this.spawnQueue = [];
    this.waveTotalCount = 0;
    this.trainState = makeEmptyTrainState();
    this.arrivalTimer = 0;
    this.arrivalBuilt = false;

    this.stats = makeEmptyStats();
    this.best = this.loadBest();
    this.newBest = false;

    this.initThree();
    this.bindUI();
    this.bindInput();
  }

  // ===========================================================================
  // Setup
  // ===========================================================================
  initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas, antialias: true, powerPreference: 'high-performance',
      alpha: false, stencil: false
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, SETTINGS.maxPixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setClearColor('#04090a', 1);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(SETTINGS.fov, window.innerWidth / window.innerHeight, 0.045, 165);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.train = new Train(this.scene);
    this.tunnel = new TransitTunnel(this.scene);
    this.transitFill = new THREE.HemisphereLight(new THREE.Color('#7e99b2'), new THREE.Color('#0a1114'), 0.62);
    this.transitFill.visible = false;
    this.scene.add(this.transitFill);

    this.effects = new Effects(this.scene, this.camera, document.getElementById('damage-layer'));
    this.vm = new Viewmodel(this.camera);
    this.vm.setVisible(false);
    this.enemies = new ZombieManager(this);
    this.pickups = new PickupManager(this.scene, this.effects);
  }

  async init() {
    this.enterMenu();
    this.ui.setBest(this.best.score, this.best.detail);
    this.ui.finishLoading();
    this.resize();
  }

  loadBest() {
    try {
      const raw = localStorage.getItem(BEST_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (typeof data.score === 'number') return { score: data.score, detail: data.detail || 'NO RECORD YET' };
      }
    } catch (e) { /* storage unavailable */ }
    return { score: 0, detail: 'NO RECORD YET' };
  }

  saveBest() {
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify(this.best));
    } catch (e) { /* ignore */ }
  }

  currentStationCfg() {
    return STATIONS[this.stationIndex % STATIONS.length];
  }

  currentLoop() {
    return Math.floor(this.stationIndex / STATIONS.length);
  }

  nextStationNameFor(index) {
    return STATIONS[(index + 1) % STATIONS.length].name;
  }

  nextStationName() {
    return this.nextStationNameFor(this.stationIndex);
  }

  // ===========================================================================
  // Station lifecycle
  // ===========================================================================
  loadStation(index, opts = {}) {
    const cfg = STATIONS[index % STATIONS.length];
    const old = this.stationRuntime;
    const runtime = buildStation(cfg, index);
    this.scene.add(runtime.group);
    if (old) old.dispose();

    this.stationRuntime = runtime;
    this.stationColliders = runtime.colliders;
    this.currentConfig = cfg;

    this.scene.fog = new THREE.Fog(new THREE.Color(cfg.theme.fogColor), cfg.theme.fogNear, cfg.theme.fogFar);
    this.scene.background = new THREE.Color(cfg.theme.background);
    this.train.setStationLook(cfg.theme, this.nextStationNameFor(index));
    this.tunnel.setTheme(cfg.theme);

    this.pickups.clear();
    if (opts.supplies) this.pickups.spawnStationSupplies(cfg);
  }

  placePlayerAtSpawn() {
    const p = this.player;
    p.pos.set(SPAWN_X, 0, SPAWN_Z);
    p.vel.set(0, 0, 0);
    p.yaw = -Math.PI / 2;
    p.pitch = 0;
    p.onGround = true;
    p.bobPhase = 0;
    p.bobAmp = 0;
    p.lastStep = 0;
    p.landDip = 0;
    p.landVel = 0;
    p.recoilPitch = 0;
    p.recoilPitchVel = 0;
    p.recoilYaw = 0;
    p.recoilYawVel = 0;
    this.sprinting = false;
    this.camShake = 0;
    this.jumpBuffer = 0;
  }

  resetLoadout() {
    this.ammo = WEAPONS.map((w) => w.magSize);
    this.reserve = WEAPONS.map((w) => w.reserveStart);
    this.weaponIndex = 0;
    this.pendingIndex = null;
    this.switched = true;
    this.switchTimer = 0;
    this.switchTotal = 0;
    this.cooldown = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.reloadTotal = 0;
    this.bloom = 0;
    this.vm.setReloading(false);
    this.vm.setWeapon(0);
    this.ui.setAmmoHud(0, this.ammo, this.reserve);
  }

  resetWeaponView() {
    this.vm.recoil.z = 0;
    this.vm.recoil.zVel = 0;
    this.vm.recoil.pitch = 0;
    this.vm.recoil.pitchVel = 0;
    this.vm.recoil.roll = 0;
    this.vm.recoil.rollVel = 0;
    this.vm.sway.x = 0;
    this.vm.sway.y = 0;
    this.vm.swayTarget.x = 0;
    this.vm.swayTarget.y = 0;
    this.vm.switchPose = 0;
  }

  // ===========================================================================
  // State transitions
  // ===========================================================================
  enterMenu() {
    this.state = STATE.MENU;
    this.paused = false;
    this.deathT = 0;
    this.keys.clear();
    this.fireHeld = false;
    this.firePressed = false;
    this.sprinting = false;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.audio.setRumble(0);
    this.audio.setWind(0);

    this.enemies.clearAll();
    this.effects.clear();
    this.tunnel.setVisible(false);
    this.tunnel.reset();
    this.transitFill.visible = false;
    this.train.group.visible = false;
    this.train.reset();
    this.stationIndex = 0;
    this.trainState = makeEmptyTrainState();
    this.wavePhase = 'idle';
    this.waveTimer = 0;
    this.spawnQueue = [];
    this.waveTotalCount = 0;
    this.arrivalTimer = 0;
    this.arrivalBuilt = false;

    this.loadStation(0, { supplies: false });
    this.player.hp = this.player.maxHp;
    this.placePlayerAtSpawn();
    this.resetLoadout();
    this.resetWeaponView();
    this.vm.setVisible(false);
    this.camShake = 0;
    this.heartbeatT = 0;

    this.ui.clearDamage();
    this.ui.setScore(0);
    this.ui.setHealth(100, 100);
    this.ui.hideBanner();
    this.ui.hideToast();
    this.ui.setPrompt(false);
    this.ui.setFade(0);
    this.ui.showMenu();
    this.ui.setBest(this.best.score, this.best.detail);
    this.menuTime = 0;
    this.applyMenuCamera(0, 0);
    this.ui.update(0, this.time);
  }

  startRun() {
    this.state = STATE.PLAYING;
    this.paused = false;
    this.deathT = 0;
    this.keys.clear();
    this.fireHeld = false;
    this.firePressed = false;
    this.sprinting = false;
    this.godMode = false;
    this.stats = makeEmptyStats();
    this.newBest = false;

    this.enemies.clearAll();
    this.effects.clear();
    this.ui.resetForRun();
    this.ui.enterGameplay();
    this.ui.clearDamage();

    this.stationIndex = 0;
    this.loadStation(0, { supplies: true });
    this.player.hp = this.player.maxHp;
    this.ui.setHealth(this.player.hp, this.player.maxHp);
    this.placePlayerAtSpawn();

    this.resetLoadout();
    this.resetWeaponView();
    this.vm.setVisible(true);
    this.vm.setWeapon(0);
    this.vm.setReloading(false);

    this.trainState = makeEmptyTrainState();
    this.train.reset();
    this.train.group.visible = false;
    this.tunnel.setVisible(false);
    this.tunnel.reset();
    this.transitFill.visible = false;
    this.audio.setRumble(0);
    this.audio.setWind(0);

    this.waveTotal = this.currentStationCfg().waveBase.length;
    this.waveIndex = 0;
    this.wavePhase = 'intro';
    this.waveTimer = 2.35;
    this.spawnQueue = [];
    this.waveTotalCount = 0;
    this.spawnTimer = 0;
    this.arrivalTimer = 0;
    this.arrivalBuilt = false;

    this.ui.setStation(this.currentConfig, this.stationIndex);
    this.ui.setWave('WAVE 1 / 3', 'GET READY', '');
    this.ui.setTrain({ label: 'NEXT TRAIN', value: 'ON STANDBY', sub: 'CLEAR ALL WAVES TO CALL THE NIGHT LINE', progress: 0, mode: 'idle' });
    this.ui.banner('NIGHT LINE 9 · PLATFORM 2', this.currentConfig.name, 'THREE WAVES. ONE LAST TRAIN. DO NOT MISS IT.', 'arrival', 2.3);
    this.ui.update(0, this.time);
    this.audio.stationChime();
    this.camera.fov = SETTINGS.fov;
    this.camera.updateProjectionMatrix();
    this.updateCamera(0.016);
  }

  startFromMenu() {
    if (this.state !== STATE.MENU) return;
    this.audio.init();
    this.audio.resume();
    this.audio.uiClick();
    this.noLockMode = false;
    this.startRun();
    this.requestLock();
  }

  retryFromGameOver() {
    if (this.state !== STATE.GAME_OVER) return;
    this.audio.init();
    this.audio.resume();
    this.audio.uiClick();
    this.noLockMode = false;
    this.startRun();
    this.requestLock();
  }

  restartFromPause() {
    if (this.state === STATE.MENU || this.state === STATE.GAME_OVER) return;
    this.audio.init();
    this.audio.uiClick();
    this.paused = false;
    this.noLockMode = false;
    this.ui.showPause(false);
    this.startRun();
    this.requestLock();
  }

  quitToMenu() {
    this.audio.init();
    this.audio.uiClick();
    this.paused = false;
    this.noLockMode = false;
    this.ui.showPause(false);
    this.enterMenu();
  }

  requestLock() {
    if (!this.canvas.requestPointerLock) {
      this.noLockMode = true;
      return;
    }
    try {
      const res = this.canvas.requestPointerLock();
      if (res && typeof res.catch === 'function') {
        res.catch(() => {
          this.noLockMode = true;
          if (this.paused && this.isGameplayState()) {
            this.paused = false;
            this.ui.showPause(false);
          }
        });
      }
    } catch (e) {
      this.noLockMode = true;
      if (this.paused && this.isGameplayState()) {
        this.paused = false;
        this.ui.showPause(false);
      }
    }
  }

  isActiveState() {
    return this.state === STATE.PLAYING || this.state === STATE.BOARDING || this.state === STATE.IN_TRANSIT;
  }

  isGameplayState() {
    return this.isActiveState() || this.state === STATE.STATION_ARRIVAL;
  }

  setPaused(paused) {
    if (!this.isGameplayState()) return;
    if (this.paused === paused) return;
    this.paused = paused;
    this.keys.clear();
    this.fireHeld = false;
    this.firePressed = false;
    this.jumpBuffer = 0;
    this.ui.showPause(paused);
    this.audio.pauseToggle(paused);
    if (paused) {
      this.audio.setRumble(0);
      this.audio.setWind(0);
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    } else {
      this.audio.resume();
      this.requestLock();
    }
  }

  resumeFromPause() {
    if (!this.paused) return;
    this.audio.uiClick();
    this.paused = false;
    this.ui.showPause(false);
    this.audio.resume();
    this.requestLock();
  }

  toggleMute() {
    this.audio.init();
    const muted = this.audio.toggleMute();
    this.ui.setMuted(muted);
  }

  gameOver() {
    if (this.state === STATE.GAME_OVER) return;
    this.state = STATE.GAME_OVER;
    this.paused = false;
    this.deathT = 0;
    this.keys.clear();
    this.fireHeld = false;
    this.firePressed = false;
    this.sprinting = false;
    this.reloading = false;
    this.switchTimer = 0;
    this.pendingIndex = null;
    this.vm.setReloading(false);
    this.ui.setPrompt(false);
    this.ui.hideBanner();
    this.ui.setFade(0);

    const accuracy = this.stats.shots > 0 ? Math.round((this.stats.hits / this.stats.shots) * 100) : 0;
    if (this.stats.score > this.best.score) {
      this.newBest = true;
      this.best = {
        score: this.stats.score,
        detail: `${this.stats.stationsCleared} STATION${this.stats.stationsCleared === 1 ? '' : 'S'} · ${this.stats.kills} KILLS · ${accuracy}% ACC`
      };
      this.saveBest();
    }
    const stats = {
      score: this.stats.score,
      kills: this.stats.kills,
      headshots: this.stats.headshots,
      accuracy,
      stationsCleared: this.stats.stationsCleared,
      time: this.stats.time,
      stationName: this.currentConfig.name,
      best: this.best.score,
      isNewBest: this.newBest,
      sub: `They dragged you off at ${this.currentConfig.name}. The night line kept moving.`
    };
    this.audio.gameOver();
    this.audio.setRumble(0);
    this.audio.setWind(0);
    this.ui.showGameOver(stats);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  // ===========================================================================
  // Input
  // ===========================================================================
  bindUI() {
    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', (e) => {
        e.preventDefault();
        fn();
      });
    };
    on('btn-start', () => this.startFromMenu());
    on('btn-resume', () => this.resumeFromPause());
    on('btn-restart', () => this.restartFromPause());
    on('btn-quit', () => this.quitToMenu());
    on('btn-retry', () => this.retryFromGameOver());
    on('btn-menu', () => this.quitToMenu());
    for (const id of ['mute-hud', 'mute-menu', 'mute-pause']) on(id, () => this.toggleMute());
  }

  bindInput() {
    window.addEventListener('resize', () => this.resize());

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      this.hasPointerLock = locked;
      if (locked) {
        this.noLockMode = false;
      } else {
        this.fireHeld = false;
        this.firePressed = false;
        if (this.isGameplayState() && !this.paused) this.setPaused(true);
      }
    });

    document.addEventListener('pointerlockerror', () => {
      this.noLockMode = true;
      if (this.paused && this.isGameplayState()) {
        this.paused = false;
        this.ui.showPause(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      const code = e.code;
      if (e.repeat) {
        if (code === 'Space' || code.startsWith('Arrow')) e.preventDefault();
        return;
      }

      if (code === 'KeyM') {
        this.toggleMute();
        return;
      }

      if (this.state === STATE.MENU) {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          this.startFromMenu();
        }
        return;
      }

      if (this.state === STATE.GAME_OVER) {
        if (code === 'Enter' || code === 'Space' || code === 'KeyR') {
          e.preventDefault();
          this.retryFromGameOver();
        }
        return;
      }

      if (this.paused) {
        if (code === 'Escape' || code === 'KeyP' || code === 'Enter') {
          e.preventDefault();
          this.resumeFromPause();
        }
        return;
      }

      if (!this.isGameplayState()) return;

      if (code === 'Escape' || code === 'KeyP') {
        this.setPaused(true);
        return;
      }

      if (!this.isActiveState()) return;

      this.keys.add(code);
      if (code === 'ShiftLeft' || code === 'ShiftRight') return;
      if (code === 'Space') {
        this.jumpBuffer = 0.14;
        e.preventDefault();
        return;
      }
      if (code.startsWith('Digit')) {
        const n = parseInt(code.slice(5), 10);
        if (n >= 1 && n <= 4) this.switchWeapon(n - 1);
        return;
      }
      if (code === 'KeyR') {
        this.startReload();
        return;
      }
      if (code === 'KeyE') {
        this.tryBoard();
        return;
      }
      if (code.startsWith('Arrow')) e.preventDefault();
    });

    document.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.fireHeld = false;
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.isGameplayState() && !this.paused) this.setPaused(true);
    });

    document.addEventListener('mousemove', (e) => {
      if (this.paused || !this.isGameplayState()) return;
      if (!this.hasPointerLock && !this.noLockMode) return;
      let dx = e.movementX || 0;
      let dy = e.movementY || 0;
      dx = clamp(dx, -180, 180);
      dy = clamp(dy, -180, 180);
      if (dx === 0 && dy === 0) return;
      const p = this.player;
      p.yaw -= dx * SETTINGS.sensitivity;
      p.pitch -= dy * SETTINGS.sensitivity;
      p.pitch = clamp(p.pitch, -1.45, 1.42);
      this.vm.addLook(dx, dy);
    });

    document.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (!this.isActiveState() || this.paused) return;
      if (!this.hasPointerLock && !this.noLockMode) return;
      const target = e.target;
      if (target && target.closest && target.closest('button')) return;
      if (target && target.closest && target.closest('.screen') && !target.closest('.is-hidden')) return;
      this.fireHeld = true;
      this.firePressed = true;
      this.audio.resume();
      e.preventDefault();
    });

    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.fireHeld = false;
    });

    document.addEventListener('contextmenu', (e) => {
      if (this.isGameplayState()) e.preventDefault();
    });

    this.canvas.addEventListener('wheel', (e) => {
      if (!this.isActiveState() || this.paused) return;
      e.preventDefault();
      if (Math.abs(e.deltaY) < 1) return;
      this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, SETTINGS.maxPixelRatio));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ===========================================================================
  // Movement
  // ===========================================================================
  isInsideCar(x, z) {
    return x >= WORLD.CAR_MIN_X && x <= WORLD.CAR_MAX_X && z >= WORLD.CAR_MIN_Z && z <= WORLD.CAR_MAX_Z;
  }

  onPlatform(x, z) {
    return x >= WORLD.PLATFORM_MIN_X && x <= WORLD.PLATFORM_MAX_X && z >= WORLD.PLATFORM_MIN_Z && z <= WORLD.PLATFORM_MAX_Z;
  }

  hitsObstacle(x, z) {
    const cols = this.stationColliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      const dx = x - c.x;
      const dz = z - c.z;
      const r = c.r + this.player.radius * 0.82;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  isWalkable(x, z) {
    const tr = this.trainState;
    if (this.state === STATE.IN_TRANSIT) return this.isInsideCar(x, z);
    if (this.state === STATE.BOARDING) {
      if (tr.departing || !tr.doorsOpen) return this.isInsideCar(x, z);
      if (this.isInsideCar(x, z)) return true;
      if (this.onPlatform(x, z)) return !this.hitsObstacle(x, z);
      if (tr.doorAnim > 0.58) {
        for (const dx of WORLD.DOORS) {
          if (Math.abs(x - dx) <= WORLD.DOOR_HALF_WIDTH && z >= WORLD.DOOR_CORRIDOR_MIN_Z && z <= WORLD.DOOR_CORRIDOR_MAX_Z) return true;
        }
      }
      return false;
    }
    return this.onPlatform(x, z) && !this.hitsObstacle(x, z);
  }

  updatePlayer(dt) {
    const p = this.player;
    const k = this.keys;
    const fwdX = -Math.sin(p.yaw);
    const fwdZ = -Math.cos(p.yaw);
    const rightX = Math.cos(p.yaw);
    const rightZ = -Math.sin(p.yaw);

    let ix = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    let iz = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    const il = Math.hypot(ix, iz);
    if (il > 0) { ix /= il; iz /= il; }
    const wishX = fwdX * iz + rightX * ix;
    const wishZ = fwdZ * iz + rightZ * ix;
    const moving = il > 0;

    const shift = k.has('ShiftLeft') || k.has('ShiftRight');
    const wantsSprint = moving && iz > 0.1 && shift && p.onGround && !this.reloading && this.switchTimer <= 0 && !(this.fireHeld && WEAPONS[this.weaponIndex].auto);
    this.sprinting = wantsSprint;
    const maxSpeed = (wantsSprint ? WORLD.PLAYER_SPRINT_SPEED : WORLD.PLAYER_BASE_SPEED) * (this.reloading ? 0.9 : 1);

    // Jump
    if (this.jumpBuffer > 0 && p.onGround) {
      p.vel.y = WORLD.PLAYER_JUMP_SPEED;
      p.onGround = false;
      this.jumpBuffer = 0;
      this.audio.jump();
    }

    // Horizontal acceleration
    const accel = (p.onGround ? 46 : 12) * dt;
    if (moving) {
      p.vel.x = approach(p.vel.x, wishX * maxSpeed, accel);
      p.vel.z = approach(p.vel.z, wishZ * maxSpeed, accel);
    } else if (p.onGround) {
      const f = Math.exp(-12 * dt);
      p.vel.x *= f;
      p.vel.z *= f;
    } else {
      const f = Math.exp(-1.2 * dt);
      p.vel.x *= f;
      p.vel.z *= f;
    }

    // Gravity
    p.vel.y -= WORLD.GRAVITY * dt;

    // Horizontal movement with axis-separated collision for sliding
    const stepX = p.vel.x * dt;
    const stepZ = p.vel.z * dt;
    if (stepX !== 0) {
      if (this.isWalkable(p.pos.x + stepX, p.pos.z)) p.pos.x += stepX;
      else p.vel.x = 0;
    }
    if (stepZ !== 0) {
      if (this.isWalkable(p.pos.x, p.pos.z + stepZ)) p.pos.z += stepZ;
      else p.vel.z = 0;
    }

    // Vertical
    p.pos.y += p.vel.y * dt;
    const inCar = this.isInsideCar(p.pos.x, p.pos.z) || this.state === STATE.IN_TRANSIT;
    const maxJumpY = inCar ? 0.48 : 99;
    if (p.pos.y > maxJumpY && p.vel.y > 0) {
      p.pos.y = maxJumpY;
      p.vel.y = 0;
    }
    if (p.pos.y <= 0) {
      if (!p.onGround) {
        const impact = clamp(-p.vel.y / 9, 0.15, 1.35);
        this.addShake(0.035 + impact * 0.11);
        this.vm.onLand(clamp(impact, 0.25, 1));
        this.audio.land(clamp(impact, 0.3, 1));
        p.landVel -= 0.45 + impact * 0.65;
      }
      p.pos.y = 0;
      p.vel.y = 0;
      p.onGround = true;
    } else {
      p.onGround = false;
    }

    // Head bob & footsteps
    const speed2d = Math.hypot(p.vel.x, p.vel.z);
    if (p.onGround && speed2d > 0.55) {
      p.bobPhase += dt * speed2d * (wantsSprint ? 1.22 : 1.12);
      const stepIndex = Math.floor(p.bobPhase / Math.PI);
      if (stepIndex !== p.lastStep) {
        p.lastStep = stepIndex;
        this.audio.footstep(wantsSprint, inCar);
      }
    } else if (p.onGround) {
      // settle phase to nearest neutral point
      p.bobPhase += dt * 0.6;
    }
    const targetAmp = p.onGround ? clamp(speed2d / WORLD.PLAYER_SPRINT_SPEED, 0, 1) : 0;
    p.bobAmp = damp(p.bobAmp, targetAmp, 10, dt);
  }

  addShake(amount) {
    this.camShake = Math.min(0.45, Math.max(this.camShake, amount));
  }

  // ===========================================================================
  // Camera
  // ===========================================================================
  updateCamera(dt) {
    const p = this.player;
    const cam = this.camera;

    // Recoil springs
    p.recoilPitchVel += (-210 * p.recoilPitch - 22 * p.recoilPitchVel) * dt;
    p.recoilPitch += p.recoilPitchVel * dt;
    p.recoilYawVel += (-180 * p.recoilYaw - 20 * p.recoilYawVel) * dt;
    p.recoilYaw += p.recoilYawVel * dt;

    // Landing spring
    p.landVel += (-190 * p.landDip - 19 * p.landVel) * dt;
    p.landDip += p.landVel * dt;

    // Bob
    const sprintMul = this.sprinting ? 1.35 : 1.0;
    const bobY = Math.sin(p.bobPhase * 2) * 0.03 * p.bobAmp * sprintMul;
    const bobX = Math.cos(p.bobPhase) * 0.022 * p.bobAmp * sprintMul;
    const bobRoll = Math.sin(p.bobPhase) * 0.006 * p.bobAmp * (this.sprinting ? 1.5 : 1);

    // Shake
    let sx = 0, sy = 0, sr = 0;
    if (this.camShake > 0.0005) {
      const s = this.camShake;
      sx = (Math.random() * 2 - 1) * s * 0.13;
      sy = (Math.random() * 2 - 1) * s * 0.1;
      sr = (Math.random() * 2 - 1) * s * 0.06;
      this.camShake *= Math.exp(-7.5 * dt);
      if (this.camShake < 0.002) this.camShake = 0;
    }

    // Transit sway
    let tx = 0, ty = 0, tRoll = 0, tYaw = 0;
    if (this.state === STATE.IN_TRANSIT) {
      const sf = clamp(this.trainState.speed / 27, 0, 1);
      tx = Math.sin(this.time * 1.85) * 0.024 * sf;
      ty = Math.sin(this.time * 4.6) * 0.008 * sf + Math.sin(this.time * 0.85) * 0.008 * sf;
      tRoll = Math.sin(this.time * 1.35) * 0.011 * sf + Math.sin(this.time * 3.2) * 0.0035 * sf;
      tYaw = Math.sin(this.time * 0.65) * 0.0035 * sf;
    }

    cam.position.set(
      p.pos.x + bobX + tx + sx * 0.55,
      p.pos.y + WORLD.EYE_HEIGHT + p.landDip + bobY + ty + sy * 0.55,
      p.pos.z
    );
    cam.rotation.set(
      p.pitch + p.recoilPitch + tYaw + sy * 0.22,
      p.yaw + p.recoilYaw + sx * 0.22,
      bobRoll + sr + tRoll
    );

    const targetFov = SETTINGS.fov + (this.sprinting ? SETTINGS.sprintFov - SETTINGS.fov : 0);
    const newFov = damp(cam.fov, targetFov, 9, dt);
    if (Math.abs(newFov - cam.fov) > 0.004) {
      cam.fov = newFov;
      cam.updateProjectionMatrix();
    }
  }

  applyMenuCamera(dt, time) {
    const t = time;
    const cam = this.camera;
    const x = -8.3 + (Math.sin(t * 0.055) + 1) * 2.1;
    const z = -1.2 + Math.sin(t * 0.07) * 0.45;
    cam.position.set(x, 1.7 + Math.sin(t * 0.36) * 0.024 + Math.sin(t * 1.6) * 0.008, z);
    cam.rotation.set(0.045 + Math.sin(t * 0.09) * 0.012, -1.31 + Math.sin(t * 0.05) * 0.06, Math.sin(t * 0.11) * 0.004);
    cam.fov = 68;
    cam.updateProjectionMatrix();
  }

  updateMenu(dt) {
    this.menuTime += dt;
    this.time += dt;
    if (this.stationRuntime) this.stationRuntime.update(dt, this.time);
    this.train.update(dt, this.time);
    this.effects.update(dt);
    this.applyMenuCamera(dt, this.menuTime);
    this.ui.update(dt, this.time);
    this.renderer.render(this.scene, this.camera);
  }

  updateGameOver(dt) {
    this.time += dt;
    this.deathT += dt;
    if (this.stationRuntime) this.stationRuntime.update(dt, this.time);
    this.train.update(dt, this.time);
    this.effects.update(dt);
    this.ui.update(dt, this.time);
    const k = Math.min(1, this.deathT / 1.0);
    const e = 1 - Math.pow(1 - k, 3);
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 0.72, e * 0.12);
    this.camera.rotation.z = THREE.MathUtils.lerp(this.camera.rotation.z, 0.34, e * 0.12);
    this.renderer.render(this.scene, this.camera);
  }

  // ===========================================================================
  // Weapon logic
  // ===========================================================================
  switchWeapon(index) {
    if (!this.isActiveState() || this.paused) return;
    if (this.switchTimer > 0) return;
    if (index === this.weaponIndex) return;
    if (this.reloading) this.cancelReload();
    const spec = WEAPONS[index];
    this.pendingIndex = index;
    this.switched = false;
    this.switchTotal = spec.switchTime;
    this.switchTimer = spec.switchTime;
    this.firePressed = false;
    this.audio.weaponSwap();
  }

  cycleWeapon(dir) {
    if (!this.isActiveState() || this.paused || this.switchTimer > 0) return;
    const base = this.pendingIndex !== null ? this.pendingIndex : this.weaponIndex;
    const next = (base + dir + WEAPONS.length) % WEAPONS.length;
    this.switchWeapon(next);
  }

  getSwitchLower() {
    if (this.switchTimer <= 0 || this.switchTotal <= 0) return 0;
    const prog = clamp(1 - this.switchTimer / this.switchTotal, 0, 1);
    return Math.sin(prog * Math.PI);
  }

  getReloadProgress() {
    if (!this.reloading || this.reloadTotal <= 0) return 0;
    return clamp(this.reloadTimer / this.reloadTotal, 0, 1);
  }

  startReload() {
    if (!this.isActiveState() || this.paused || this.switchTimer > 0) return false;
    if (this.reloading) return false;
    const idx = this.weaponIndex;
    const spec = WEAPONS[idx];
    if (this.ammo[idx] >= spec.magSize) return false;
    if (!spec.infiniteReserve && this.reserve[idx] <= 0) {
      this.audio.denied();
      return false;
    }
    this.reloading = true;
    this.reloadTimer = 0;
    this.reloadTotal = spec.reloadStyle === 'shell' ? spec.reloadShellTime : spec.reloadTime;
    this.vm.setReloading(true);
    this.audio.reload(spec.id, 'start');
    this.sprinting = false;
    return true;
  }

  finishReload() {
    const spec = WEAPONS[this.weaponIndex];
    this.reloading = false;
    this.reloadTimer = 0;
    this.vm.setReloading(false);
    this.audio.reload(spec.id, 'finish');
    this.ui.setAmmoHud(this.weaponIndex, this.ammo, this.reserve);
  }

  cancelReload() {
    if (!this.reloading) return;
    const spec = WEAPONS[this.weaponIndex];
    this.reloading = false;
    this.reloadTimer = 0;
    this.vm.setReloading(false);
    this.audio.reload(spec.id, 'cancel');
  }

  updateWeapon(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.bloom = Math.max(0, this.bloom - dt * 0.085);

    // Weapon switching
    if (this.switchTimer > 0) {
      const total = this.switchTotal;
      this.switchTimer = Math.max(0, this.switchTimer - dt);
      const prog = total > 0 ? 1 - this.switchTimer / total : 1;
      if (!this.switched && prog >= 0.5) {
        this.switched = true;
        this.weaponIndex = this.pendingIndex;
        this.pendingIndex = null;
        this.vm.setWeapon(this.weaponIndex);
        this.ui.setAmmoHud(this.weaponIndex, this.ammo, this.reserve);
        this.cooldown = Math.max(this.cooldown, 0.06);
      }
      this.firePressed = false;
      return;
    }

    const idx = this.weaponIndex;
    const spec = WEAPONS[idx];

    // Reloading
    if (this.reloading) {
      const canInterrupt = (this.firePressed || (spec.auto && this.fireHeld)) && spec.reloadStyle === 'shell' && this.ammo[idx] > 0;
      if (canInterrupt) {
        this.cancelReload();
      } else {
        this.reloadTimer += dt;
        if (spec.reloadStyle === 'shell') {
          if (this.reloadTimer >= this.reloadTotal) {
            const need = spec.magSize - this.ammo[idx];
            const hasReserve = spec.infiniteReserve || this.reserve[idx] > 0;
            if (need > 0 && hasReserve) {
              this.ammo[idx] += 1;
              if (!spec.infiniteReserve) this.reserve[idx] -= 1;
              this.vm.onShellLoad();
              this.audio.reload(spec.id, 'shell');
              this.ui.setAmmoHud(idx, this.ammo, this.reserve);
            }
            const moreNeeded = this.ammo[idx] < spec.magSize;
            const moreReserve = spec.infiniteReserve || this.reserve[idx] > 0;
            if (moreNeeded && moreReserve) {
              this.reloadTimer = 0;
              this.reloadTotal = spec.reloadShellTime;
            } else {
              this.finishReload();
            }
          }
        } else if (this.reloadTimer >= this.reloadTotal) {
          const need = spec.magSize - this.ammo[idx];
          const take = spec.infiniteReserve ? need : Math.min(need, this.reserve[idx]);
          this.ammo[idx] += take;
          if (!spec.infiniteReserve) this.reserve[idx] -= take;
          this.finishReload();
        }
        if (this.reloading) {
          this.firePressed = false;
          return;
        }
      }
    }

    // Firing
    const wantsFire = spec.auto ? this.fireHeld : this.firePressed;
    if (wantsFire) {
      if (this.ammo[idx] <= 0) {
        if (this.cooldown <= 0) {
          this.cooldown = 0.28;
          this.audio.dryFire();
          this.firePressed = false;
          if (this.reserve[idx] > 0 || spec.infiniteReserve) this.startReload();
        }
      } else if (this.cooldown <= 0) {
        this.fireWeapon(spec);
        this.firePressed = false;
      }
    } else {
      this.firePressed = false;
    }
  }

  fireWeapon(spec) {
    const idx = this.weaponIndex;
    const p = this.player;
    this.ammo[idx] -= 1;
    this.cooldown = spec.fireRate;
    this.stats.shots += 1;
    this.vm.onFire(spec);
    this.audio.shoot(spec.id);

    // Camera recoil
    const rec = spec.recoil;
    p.recoilPitchVel += rec.pitch * 21 * (0.88 + Math.random() * 0.24);
    p.recoilYawVel += (Math.random() * 2 - 1) * rec.yaw * 19;
    this.addShake(spec.id === 'rail' ? 0.11 : spec.id === 'shotgun' ? 0.085 : 0.02);

    // Ballistics setup
    const speed2d = Math.hypot(p.vel.x, p.vel.z);
    const spread = spec.spread + (speed2d > 0.8 ? spec.movingSpread : 0) + (p.onGround ? 0 : 0.022) + this.bloom + (this.sprinting ? 0.007 : 0);

    this.camera.updateMatrixWorld(true);
    _camPos.copy(this.camera.position);
    _baseDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    _right.set(1, 0, 0).applyQuaternion(this.camera.quaternion).normalize();
    _up.set(0, 1, 0).applyQuaternion(this.camera.quaternion).normalize();
    this.vm.getMuzzleWorld(_muzzle);

    const maxTargets = spec.pierce > 0 ? spec.pierce : 1;
    const tracerEvery = spec.pellets > 1 ? 2 : 1;
    let hitAny = false;
    let killAny = false;
    let headAny = false;

    for (let pellet = 0; pellet < spec.pellets; pellet++) {
      const tx = (Math.random() + Math.random() - 1) * spread;
      const ty = (Math.random() + Math.random() - 1) * spread;
      _dir.copy(_baseDir).addScaledVector(_right, tx).addScaledVector(_up, ty).normalize();
      const hits = this.enemies.raycast(_camPos, _dir, spec.range);
      let endT = spec.range;
      let pelletHit = false;

      if (hits.length > 0) {
        const count = Math.min(hits.length, maxTargets);
        for (let h = 0; h < count; h++) {
          const hit = hits[h];
          const zombie = hit.zombie;
          const dist = hit.t;
          _point.copy(_camPos).addScaledVector(_dir, dist);
          let dmg = spec.damage * (hit.headshot ? 2 : 1);
          if (spec.falloff) dmg *= clamp(1 - (dist / spec.range) * spec.falloff, 0.3, 1);
          if (h > 0) dmg *= 0.82;
          dmg = Math.max(1, dmg);
          const res = this.enemies.damage(zombie, dmg, {
            headshot: hit.headshot, dir: _dir, knockback: spec.knockback, point: _point, source: spec.id
          });
          pelletHit = true;
          if (res.killed) killAny = true;
          if (hit.headshot) headAny = true;
          this.effects.spawnBloodBurst(_point, _dir, spec.id === 'rail' || hit.headshot || res.killed);
          this.effects.spawnHitSpark(_point, spec.flashColor, spec.id === 'rail');
          _dmgPos.set(_point.x, _point.y + 0.26, _point.z);
          this.effects.damageNumber(_dmgPos, String(Math.round(dmg)), res.killed ? 'kill' : hit.headshot ? 'head' : '');
          endT = dist;
        }
        if (spec.pierce > 0) endT = hits[count - 1].t;
      } else {
        endT = Math.min(spec.range, spec.id === 'shotgun' ? 20 : 46);
      }

      if (pellet % tracerEvery === 0 || spec.pellets === 1) {
        _end.copy(_camPos).addScaledVector(_dir, endT);
        this.effects.spawnTracer(_muzzle, _end, spec.tracerColor, spec.tracerWidth, spec.id === 'rail' ? 0.17 : 0.08);
      }
      if (pelletHit) hitAny = true;
    }

    if (hitAny) {
      this.stats.hits += 1;
      this.ui.hitmarker(killAny ? 'kill' : headAny ? 'head' : 'body');
      this.audio.hit(killAny ? 'kill' : headAny ? 'head' : 'body');
    }

    const bloomAdd = spec.auto ? 0.0042 : spec.id === 'shotgun' ? 0.016 : spec.id === 'rail' ? 0.01 : 0.007;
    this.bloom = Math.min(0.036, this.bloom + bloomAdd);
    this.ui.setAmmoHud(idx, this.ammo, this.reserve);
  }

  // ===========================================================================
  // Waves
  // ===========================================================================
  buildWaveQueue(w) {
    const cfg = this.currentStationCfg();
    const loop = Math.floor(this.stationIndex / STATIONS.length);
    const base = Math.max(4, (cfg.waveBase[w] || 10) + loop * 4);
    let brutes = 0;
    if (w === cfg.waveBase.length - 1) brutes += 1;
    if (this.stationIndex >= 1 && w === cfg.waveBase.length - 2) brutes += 1;
    if (w === cfg.waveBase.length - 1 && this.stationIndex >= 2) brutes += Math.min(2, 1 + loop);
    brutes = Math.min(4, brutes);
    let runners = Math.max(1, Math.round(base * (0.15 + w * 0.045 + this.stationIndex * 0.012)));
    runners += w === 0 ? 0 : 0;
    if (runners + brutes > base - 2) runners = Math.max(1, base - 2 - brutes);
    const shamblers = Math.max(2, base - runners - brutes);

    const queue = [];
    for (let i = 0; i < shamblers; i++) queue.push('shambler');
    for (let i = 0; i < runners; i++) queue.push('runner');
    for (let i = 0; i < brutes; i++) queue.push('brute');

    // Shuffle
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    // Don't open a wave with a brute
    for (let i = 0; i < Math.min(3, queue.length); i++) {
      if (queue[i] === 'brute') {
        const lo = Math.min(queue.length - 1, 4);
        const j = lo + Math.floor(Math.random() * Math.max(1, queue.length - lo));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
    }
    return queue;
  }

  beginWave(w) {
    this.waveIndex = w;
    this.wavePhase = 'combat';
    this.spawnQueue = this.buildWaveQueue(w);
    this.waveTotalCount = this.spawnQueue.length;
    this.spawnTimer = 0.4;
    const isFinal = w === this.waveTotal - 1;
    this.audio.waveStart();
    this.ui.banner(
      `WAVE ${w + 1} OF ${this.waveTotal}`,
      isFinal ? 'FINAL STAND' : 'HOLD THE PLATFORM',
      isFinal ? 'THEY SAVED THEIR BIGGEST FOR LAST' : 'THEY ARE COMING OUT OF THE WALLS',
      'wave', 1.9
    );
    this.ui.setWave(`WAVE ${w + 1} / ${this.waveTotal}`, `${this.waveTotalCount} HOSTILES REMAINING`, 'danger');
    this.ui.setTrain({ label: 'NEXT TRAIN', value: 'ON STANDBY', sub: 'CLEAR THE WAVE TO CALL THE NIGHT LINE', progress: w / this.waveTotal, mode: 'idle' });
  }

  spawnPlatformZombie(type) {
    const rt = this.stationRuntime;
    if (!rt) return null;
    const roll = Math.random();
    let key, x, z;
    if (roll < 0.3) {
      key = 'stairsLeft';
      x = rt.spawnPoints.stairsLeft.x + (Math.random() - 0.5) * 0.55;
      z = rt.spawnPoints.stairsLeft.z + Math.random() * 0.15;
    } else if (roll < 0.6) {
      key = 'stairsRight';
      x = rt.spawnPoints.stairsRight.x + (Math.random() - 0.5) * 0.55;
      z = rt.spawnPoints.stairsRight.z + Math.random() * 0.15;
    } else if (roll < 0.8) {
      x = -30.7 + Math.random() * 0.8;
      z = -2.88 + (Math.random() - 0.5) * 1.1;
    } else {
      x = 30.7 - Math.random() * 0.8;
      z = -2.88 + (Math.random() - 0.5) * 1.1;
    }
    const facing = Math.atan2(this.player.pos.x - x, this.player.pos.z - z);
    const zombie = this.enemies.spawn(type, { mode: 'platform', x, z, y: 0, facing });
    if (zombie && type === 'brute') {
      this.audio.zombieSnarl('brute', this.enemies.panFor(zombie.pos));
      this.ui.toast('BRUTE INBOUND', 'SLOW · HEAVY · HITS LIKE A TRAIN', 2.0);
      this.addShake(0.07);
    } else if (zombie) {
      this.effects.spawnImpactDust(new THREE.Vector3(x, 0.1, z), '#8e9288');
    }
    return zombie;
  }

  updateWaveLogic(dt) {
    const cfg = this.currentStationCfg();
    const loop = this.currentLoop();

    if (this.wavePhase === 'intro') {
      this.waveTimer -= dt;
      const rem = Math.max(0, this.waveTimer);
      this.ui.setWave(`WAVE ${this.waveIndex + 1} / ${this.waveTotal}`, rem > 0.05 ? `INCOMING IN ${Math.ceil(rem)}` : 'INCOMING', 'danger');
      if (this.waveTimer <= 0) this.beginWave(this.waveIndex);
      return;
    }

    if (this.wavePhase === 'combat') {
      const alive = this.enemies.aliveCount('platform');
      const maxAlive = cfg.maxAlive + Math.min(2, loop);
      this.spawnTimer -= dt;
      if (this.spawnQueue.length > 0 && this.spawnTimer <= 0 && alive < maxAlive) {
        const type = this.spawnQueue.shift();
        this.spawnPlatformZombie(type);
        this.spawnTimer = 0.52 + Math.random() * 0.42 + (type === 'brute' ? 0.5 : 0);
      }
      const queueLeft = this.spawnQueue.length;
      const aliveNow = this.enemies.aliveCount('platform');
      const remaining = queueLeft + aliveNow;
      const cleared = this.waveTotalCount - remaining;
      this.ui.setWave(
        `WAVE ${this.waveIndex + 1} / ${this.waveTotal}`,
        remaining > 0 ? `${remaining} HOSTILE${remaining === 1 ? '' : 'S'} REMAINING` : 'CLEAR',
        remaining > 0 ? 'danger' : 'clear'
      );
      const waveProgress = this.waveTotalCount > 0 ? cleared / this.waveTotalCount : 0;
      const overall = (this.waveIndex + waveProgress) / this.waveTotal;
      this.ui.setTrain({
        label: 'NEXT TRAIN', value: 'ON STANDBY',
        sub: `${remaining} HOSTILE${remaining === 1 ? '' : 'S'} LEFT · CLEAR TO CALL THE NIGHT LINE`,
        progress: overall, mode: 'idle'
      });
      if (queueLeft === 0 && aliveNow === 0) this.onWaveCleared();
      return;
    }

    if (this.wavePhase === 'waveBreak') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.beginWave(this.waveIndex + 1);
      return;
    }

    if (this.wavePhase === 'trainCall') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.callTrain();
      return;
    }

    if (this.wavePhase === 'trainApproach') {
      this.updateTrainApproach(dt);
    }
  }

  onWaveCleared() {
    const isLast = this.waveIndex + 1 >= this.waveTotal;
    this.audio.waveClear();
    this.addScore(200 + this.waveIndex * 150);
    if (!isLast) {
      this.wavePhase = 'waveBreak';
      this.waveTimer = 3.0;
      this.ui.banner('WAVE CLEAR', 'SECTOR SECURE', `WAVE ${this.waveIndex + 2} INBOUND — STAY SHARP`, 'clear', 2.1);
      this.ui.setWave(`WAVE ${this.waveIndex + 1} / ${this.waveTotal}`, 'WAVE CLEAR', 'clear');
      this.ui.setTrain({ label: 'NEXT TRAIN', value: 'ON STANDBY', sub: 'NEXT WAVE INBOUND · REGROUP', progress: (this.waveIndex + 1) / this.waveTotal, mode: 'idle' });
      if (this.player.hp < this.player.maxHp) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 6);
        this.ui.setHealth(this.player.hp, this.player.maxHp);
      }
    } else {
      this.wavePhase = 'trainCall';
      this.waveTimer = 2.3;
      this.ui.banner('PLATFORM CLEAR', 'ALL WAVES CLEARED', 'CALLING THE NIGHT LINE — STAND BY FOR YOUR RIDE', 'clear', 2.4);
      this.ui.setWave(`WAVE ${this.waveIndex + 1} / ${this.waveTotal}`, 'PLATFORM CLEAR', 'clear');
      this.ui.setTrain({ label: 'NEXT TRAIN', value: 'CALLING…', sub: 'NIGHT LINE 9 DISPATCHED · STAND CLEAR', progress: 1, mode: 'inbound' });
      this.audio.stationChime();
    }
  }

  addScore(amount) {
    this.stats.score = Math.max(0, this.stats.score + Math.round(amount));
    this.ui.setScore(this.stats.score);
  }

  // ===========================================================================
  // Train: approach / boarding / transit / arrival
  // ===========================================================================
  callTrain() {
    this.wavePhase = 'trainApproach';
    const tr = this.trainState;
    tr.phase = 'inbound';
    tr.timer = 0;
    tr.duration = WORLD.TRAIN_APPROACH_TIME;
    tr.horn2 = false;
    tr.brakesPlayed = false;
    tr.speed = 0;
    tr.distance = WORLD.TRAIN_START_DISTANCE;

    this.train.reset();
    this.train.group.visible = true;
    this.train.setX(-WORLD.TRAIN_START_DISTANCE);
    this.train.setDoorOpen(0);
    this.train.setHeadlights(true, 1);
    this.audio.trainHorn(true);
    this.audio.setRumble(0.34);
    this.audio.setWind(0);
    this.ui.banner('NEXT TRAIN APPROACHING', 'STAND CLEAR OF THE EDGE', 'NIGHT LINE 9 · INBOUND FROM THE HARBOR TUNNEL', 'alert', 2.3);
    this.ui.setTrain({ label: 'TRAIN INBOUND', value: `${WORLD.TRAIN_START_DISTANCE} m`, sub: 'NIGHT LINE 9 · TRACK A · PLATFORM 2', progress: 0, mode: 'inbound' });
  }

  updateTrainApproach(dt) {
    const tr = this.trainState;
    tr.timer += dt;
    const p = clamp(tr.timer / tr.duration, 0, 1);
    const remaining = Math.pow(1 - p, 2) * WORLD.TRAIN_START_DISTANCE;
    tr.distance = remaining;
    this.train.setX(-remaining);
    const eta = Math.max(0, (1 - p) * tr.duration);

    if (!tr.horn2 && p > 0.58) {
      tr.horn2 = true;
      this.audio.trainHorn(false);
      this.addShake(0.045);
    }
    if (!tr.brakesPlayed && p > 0.5) {
      tr.brakesPlayed = true;
      this.audio.trainBrakes();
    }
    this.audio.setRumble(0.3 + 0.7 * p);

    const value = remaining > 25 ? `${Math.ceil(remaining)} m` : `${Math.max(1, Math.ceil(eta))} s`;
    this.ui.setTrain({
      label: 'TRAIN INBOUND', value,
      sub: `ETA ${Math.max(0, Math.ceil(eta))}s · NIGHT LINE 9 · TRACK A`,
      progress: p, mode: 'inbound'
    });
    this.ui.setWave(`WAVE ${this.waveIndex + 1} / ${this.waveTotal}`, 'TRAIN INBOUND — STAND CLEAR', 'clear');

    if (p >= 1) this.arriveTrain();
  }

  arriveTrain() {
    const tr = this.trainState;
    this.state = STATE.BOARDING;
    this.train.setX(0);
    this.train.setDoorOpen(0);
    tr.phase = 'boarding';
    tr.doorAnim = 0;
    tr.doorsOpen = false;
    tr.grace = WORLD.TRAIN_GRACE_TIME;
    tr.boarded = false;
    tr.boardTimer = 0;
    tr.departing = false;
    tr.closeT = 0;
    tr.closeTotal = 1.9;
    tr.toastShown = false;
    tr.speed = 0;

    this.train.setHeadlights(true, 0.3);
    this.audio.setRumble(0.1);
    this.audio.setWind(0);
    this.audio.doorOpen();
    this.audio.stationChime();
    this.ui.banner('TRAIN ARRIVED', 'ALL ABOARD', `WALK INTO THE CAR OR PRESS [E] AT THE DOOR · NEXT STOP: ${this.nextStationName()}`, 'boarding', 2.6);
    this.ui.setTrain({ label: 'BOARDING', value: `${WORLD.TRAIN_GRACE_TIME} s`, sub: `WALK INTO THE CAR · NEXT STOP: ${this.nextStationName()}`, progress: 0, mode: 'arrived' });
  }

  nearestDoor(maxDist = 2.4) {
    const p = this.player.pos;
    if (p.z < -2.4 || p.z > 0.4) return null;
    let best = null;
    for (const dx of WORLD.DOORS) {
      const d = Math.hypot(p.x - dx, Math.max(0, p.z + 0.45) * 0.55);
      if (d <= maxDist && (!best || d < best.dist)) best = { x: dx, dist: d };
    }
    return best;
  }

  tryBoard() {
    if (this.state !== STATE.BOARDING || this.paused) return false;
    const tr = this.trainState;
    if (tr.departing || !tr.doorsOpen) return false;
    if (this.isInsideCar(this.player.pos.x, this.player.pos.z)) {
      tr.boarded = true;
      if (tr.boardTimer <= 0) tr.boardTimer = 0.95;
      return true;
    }
    const near = this.nearestDoor();
    if (!near) return false;
    const p = this.player;
    p.pos.set(near.x, 0, WORLD.TRAIN_Z - 0.02);
    p.vel.set(0, 0, 0);
    p.pos.y = 0;
    p.vel.y = 0;
    p.onGround = true;
    p.bobPhase = 0;
    p.bobAmp = 0;
    p.lastStep = 0;
    tr.boarded = true;
    tr.boardTimer = 0.95;
    this.audio.doorBell();
    this.ui.toast('BOARDED', `NEXT STOP · ${this.nextStationName()}`, 1.7);
    this.ui.setPrompt(false);
    return true;
  }

  autoBoard() {
    const p = this.player;
    if (!this.isInsideCar(p.pos.x, p.pos.z)) {
      const dx = p.pos.x < 0 ? WORLD.DOORS[0] : WORLD.DOORS[1];
      p.pos.set(dx * 0.35, 0, WORLD.TRAIN_Z - 0.02);
    }
    p.vel.set(0, 0, 0);
    p.pos.y = 0;
    p.vel.y = 0;
    p.onGround = true;
    p.bobPhase = 0;
    p.bobAmp = 0;
    p.lastStep = 0;
    this.trainState.boarded = true;
    this.trainState.boardTimer = 0.8;
    this.audio.doorBell();
    this.ui.toast('LAST CALL', 'AUTO-BOARDED — DOORS CLOSING', 1.8);
  }

  updateBoarding(dt) {
    const tr = this.trainState;
    const p = this.player;

    // Closing doors, about to depart
    if (tr.departing) {
      const elapsed = tr.closeTotal - tr.closeT;
      const closeP = clamp(elapsed / 1.25, 0, 1);
      this.train.setDoorOpen(1 - easeInOutCubic(closeP));
      tr.closeT -= dt;
      this.ui.setTrain({
        label: 'DEPARTING', value: 'DOORS CLOSING',
        sub: `NEXT STOP · ${this.nextStationName()}`,
        progress: clamp(elapsed / tr.closeTotal, 0, 1), mode: 'transit'
      });
      this.ui.setPrompt(false);
      this.ui.setWave(`WAVE ${this.waveIndex + 1} / ${this.waveTotal}`, 'DEPARTING', 'clear');
      if (tr.closeT <= 0) this.beginTransit();
      return;
    }

    // Opening doors
    tr.doorAnim = clamp(tr.doorAnim + dt / 1.25, 0, 1);
    this.train.setDoorOpen(easeInOutCubic(tr.doorAnim));
    tr.doorsOpen = tr.doorAnim > 0.6;
    this.audio.setRumble(0.1 * clamp(1 - tr.doorAnim, 0, 1));

    if (!tr.toastShown && tr.doorAnim >= 1) {
      tr.toastShown = true;
      this.ui.toast('DOORS OPEN', 'WALK IN OR PRESS [E] AT THE DOOR', 2.6);
    }

    const inside = this.isInsideCar(p.pos.x, p.pos.z);
    if (inside) {
      if (!tr.boarded) {
        tr.boarded = true;
        tr.boardTimer = 0.95;
        this.audio.doorBell();
        this.ui.toast('BOARDED', `NEXT STOP · ${this.nextStationName()}`, 1.6);
      }
      if (tr.doorAnim >= 1) {
        tr.boardTimer -= dt;
        if (tr.boardTimer <= 0) {
          this.startDeparture();
          return;
        }
      }
    }

    // Grace timer
    tr.grace = Math.max(0, tr.grace - dt);
    const secs = Math.ceil(tr.grace);
    const near = (tr.doorsOpen && !inside) ? this.nearestDoor(2.4) : null;
    this.ui.setPrompt(!!near, 'BOARD TRAIN', 'E');

    if (tr.grace <= 0) {
      if (!inside) this.autoBoard();
      this.startDeparture();
      return;
    }

    if (inside) {
      this.ui.setTrain({
        label: 'BOARDING', value: 'ALL ABOARD',
        sub: `DEPARTING IN ${Math.max(0, tr.boardTimer).toFixed(1)}s — HOLD ON`,
        progress: 1 - clamp(tr.boardTimer / 0.95, 0, 1), mode: 'arrived'
      });
    } else {
      this.ui.setTrain({
        label: 'BOARDING', value: `${secs} s`,
        sub: `WALK INTO THE CAR · DOORS CLOSE IN ${secs}s · NEXT: ${this.nextStationName()}`,
        progress: 1 - tr.grace / WORLD.TRAIN_GRACE_TIME, mode: 'arrived'
      });
    }
    this.ui.setWave(`WAVE ${this.waveIndex + 1} / ${this.waveTotal}`, `TRAIN ARRIVED — BOARD NOW · ${secs}s`, 'clear');
  }

  startDeparture() {
    const tr = this.trainState;
    if (tr.departing) return;
    tr.departing = true;
    tr.doorsOpen = false;
    tr.closeTotal = 1.9;
    tr.closeT = 1.9;
    if (!this.isInsideCar(this.player.pos.x, this.player.pos.z)) this.autoBoard();
    if (this.reloading) this.cancelReload();
    this.firePressed = false;
    this.ui.setPrompt(false);
    this.ui.hideBanner();
    this.ui.banner('DOORS CLOSING', `NEXT STOP · ${this.nextStationName()}`, 'STAY INSIDE THE CAR — THEY WILL FOLLOW', 'transit', 1.7);
    this.ui.setTrain({ label: 'DEPARTING', value: 'DOORS CLOSING', sub: `NEXT STOP · ${this.nextStationName()}`, progress: 0, mode: 'transit' });
    this.audio.doorClose();
  }

  buildTransitEvents() {
    const s = this.stationIndex;
    const events = [
      { t: 1.5, kind: 'cabin', type: 'shambler', side: -1 },
      { t: 2.1, kind: 'cabin', type: 'runner', side: 1 },
      { t: 4.8, kind: 'clinger', type: 'shambler', x: -5.3, cling: 5.0 },
      { t: 7.1, kind: 'cabin', type: 'shambler', side: s % 2 === 0 ? 1 : -1 },
      { t: 8.4, kind: 'clinger', type: 'runner', x: 4.8, cling: 4.8 },
      { t: 11.0, kind: 'cabin', type: 'runner', side: -1 },
      { t: 12.3, kind: 'clinger', type: 'shambler', x: 0.2, cling: 4.2 },
      { t: 13.6, kind: 'cabin', type: 'shambler', side: 1 }
    ];
    if (s >= 1) {
      events.push({ t: 9.6, kind: 'cabin', type: 'runner', side: Math.random() < 0.5 ? -1 : 1 });
    }
    if (s >= 2) {
      events.push({ t: 15.2, kind: 'cabin', type: 'runner', side: 1 });
    }
    events.sort((a, b) => a.t - b.t);
    return events;
  }

  beginTransit() {
    const tr = this.trainState;
    this.state = STATE.IN_TRANSIT;
    tr.phase = 'transit';
    tr.timer = 0;
    tr.duration = WORLD.TRANSIT_TIME + Math.min(3.5, this.stationIndex * 0.45);
    tr.events = this.buildTransitEvents();
    tr.eventIndex = 0;
    tr.clackT = 0.4;
    tr.speed = 0;
    tr.cabinWarned = false;

    if (this.stationRuntime) this.stationRuntime.group.visible = false;
    this.pickups.clear();
    this.tunnel.reset();
    this.tunnel.setVisible(true);
    this.transitFill.visible = true;
    this.train.group.visible = true;
    this.train.setX(0);
    this.train.setDoorOpen(0);
    this.train.setHeadlights(false, 0);

    this.ui.setPrompt(false);
    this.ui.hideBanner();
    this.ui.banner('IN TRANSIT', `NEXT STOP · ${this.nextStationName()}`, 'DEFEND THE CAR · WATCH THE WINDOWS', 'transit', 2.2);
    this.audio.setRumble(0.7);
    this.audio.setWind(0.15);
    this.audio.stationChime();
    this.audio.doorBell();
  }

  spawnTransitEvent(ev) {
    const tr = this.trainState;
    if (ev.kind === 'cabin') {
      const side = ev.side;
      const x = side < 0 ? -11.1 : 11.1;
      const z = 1.95 + Math.random() * 1.25;
      const facing = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      this.enemies.spawn(ev.type, { mode: 'cabin', x, z, y: 0.08, facing, hpMul: 0.84 });
      this.audio.zombieSnarl(ev.type, side < 0 ? -0.65 : 0.65);
      this.addShake(0.06);
      if (!tr.cabinWarned) {
        tr.cabinWarned = true;
        this.ui.toast('CABIN BREACH', 'THEY ARE COMING IN FROM THE NEXT CAR', 1.9);
      }
    } else {
      const z = WORLD.TRAIN_Z + 1.52 + 0.18;
      this.enemies.spawn(ev.type, { mode: 'clinger', x: ev.x, z, y: 0.07, facing: Math.PI, hpMul: 0.8, clingTime: ev.cling });
      this.audio.windowScratch(clamp(ev.x / 6, -1, 1));
      this.addShake(0.04);
    }
  }

  updateTransit(dt) {
    const tr = this.trainState;
    tr.timer += dt;
    const p = clamp(tr.timer / tr.duration, 0, 1);
    let speed = 0;
    if (p < 0.2) {
      const q = p / 0.2;
      speed = 27 * q * q;
    } else if (p > 0.82) {
      const q = (p - 0.82) / 0.18;
      speed = 27 * (1 - q * q);
    } else {
      speed = 27;
    }
    tr.speed = speed;
    const sp = clamp(speed / 27, 0, 1);
    this.audio.setRumble(0.25 + 0.6 * sp);
    this.audio.setWind(0.06 + 0.75 * sp);

    tr.clackT -= dt;
    if (tr.clackT <= 0 && speed > 3) {
      tr.clackT = clamp(3.4 / Math.max(6, speed), 0.22, 0.48);
      this.audio.transitClack(clamp(speed / 18, 0.25, 1));
      this.addShake(0.014 * sp);
    }

    while (tr.eventIndex < tr.events.length && tr.events[tr.eventIndex].t <= tr.timer) {
      this.spawnTransitEvent(tr.events[tr.eventIndex]);
      tr.eventIndex++;
    }

    const eta = Math.max(0, Math.ceil(tr.duration - tr.timer));
    const hostiles = this.enemies.transitAliveCount();
    const next = this.nextStationName();
    this.ui.setWave(
      `IN TRANSIT · NEXT: ${next}`,
      hostiles > 0 ? `${hostiles} HOSTILE${hostiles === 1 ? '' : 'S'} IN THE CAR` : 'CAR SECURE — HOLD ON',
      hostiles > 0 ? 'danger' : ''
    );
    this.ui.setTrain({
      label: 'IN TRANSIT', value: `${eta} s`,
      sub: `NEXT STOP · ${next} · ${Math.round(speed * 3.6)} KM/H`,
      progress: p, mode: 'transit'
    });

    if (p >= 1) this.arriveNextStation();
  }

  arriveNextStation() {
    const tr = this.trainState;
    tr.speed = 0;
    tr.phase = 'arriving';
    this.state = STATE.STATION_ARRIVAL;
    this.arrivalTimer = 0;
    this.arrivalBuilt = false;

    this.enemies.removeMode('transit');
    this.tunnel.setVisible(false);
    this.transitFill.visible = false;
    this.train.group.visible = false;
    this.train.setDoorOpen(0);
    this.train.setHeadlights(false, 0);
    this.audio.setRumble(0);
    this.audio.setWind(0);
    this.audio.stationChime();

    this.ui.setPrompt(false);
    this.ui.hideBanner();
    this.ui.hideToast();
    this.ui.setFade(1);

    if (this.reloading) this.cancelReload();
    this.fireHeld = false;
    this.firePressed = false;
    this.keys.clear();
    this.switchTimer = 0;
    this.pendingIndex = null;
    this.vm.setReloading(false);
    this.sprinting = false;
    const p = this.player;
    p.vel.set(0, 0, 0);
    p.pos.y = 0;
    p.vel.y = 0;
    p.onGround = true;
    p.bobAmp = 0;
    p.bobPhase = 0;
    p.lastStep = 0;
    p.recoilPitch = 0;
    p.recoilPitchVel = 0;
    p.recoilYaw = 0;
    p.recoilYawVel = 0;
    this.camShake = 0;
    this.bloom = 0;
    this.cooldown = 0;

    this.stationIndex += 1;
    this.stats.stationsCleared = this.stationIndex;
    this.waveTotal = STATIONS[this.stationIndex % STATIONS.length].waveBase.length;
    const nextCfg = STATIONS[this.stationIndex % STATIONS.length];
    this.ui.setWave('NOW ARRIVING', nextCfg.name, 'clear');
    this.ui.setTrain({ label: 'ARRIVING', value: 'NOW ARRIVING', sub: `${nextCfg.name} · PLATFORM 2`, progress: 1, mode: 'arrival' });
    this.arrivalBuilt = false;
  }

  updateArrival(dt) {
    this.arrivalTimer += dt;
    if (!this.arrivalBuilt && this.arrivalTimer >= 0.4) {
      this.arrivalBuilt = true;
      this.addScore(500);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 20);
      this.ui.setHealth(this.player.hp, this.player.maxHp);
      this.ui.clearDamage();
      this.loadStation(this.stationIndex, { supplies: true });
      this.placePlayerAtSpawn();
      this.ui.setStation(this.currentConfig, this.stationIndex);
      this.ui.setFade(0);
      this.audio.stationChime();
      this.ui.banner('NOW ARRIVING', this.currentConfig.name, `${this.currentConfig.descriptor.toUpperCase()} · THREAT LEVEL ${this.stationIndex + 1}`, 'arrival', 2.6);
      this.ui.setWave(`WAVE 1 / ${this.waveTotal}`, 'GET READY', '');
      this.ui.setTrain({ label: 'NEXT TRAIN', value: 'ON STANDBY', sub: 'CLEAR ALL WAVES TO CALL THE NIGHT LINE', progress: 0, mode: 'idle' });
      this.ui.setScore(this.stats.score);
    }
    if (this.arrivalTimer >= 2.9) {
      this.state = STATE.PLAYING;
      this.wavePhase = 'intro';
      this.waveIndex = 0;
      this.waveTimer = 0.9;
      this.spawnQueue = [];
      this.waveTotalCount = 0;
      this.spawnTimer = 0;
      this.waveTotal = this.currentStationCfg().waveBase.length;
      this.player.recoilPitch = 0;
      this.player.recoilYaw = 0;
      this.camShake = 0;
    }
  }

  // ===========================================================================
  // Enemies / pickups callbacks
  // ===========================================================================
  onZombieKilled(zombie, info = {}) {
    this.stats.kills += 1;
    if (info.headshot) this.stats.headshots += 1;
    const mult = (info.headshot ? 1.35 : 1) * (1 + this.stationIndex * 0.08);
    this.addScore(zombie.cfg.score * mult);

    // Drops
    const type = zombie.type;
    const mode = zombie.mode;
    if (mode === 'clinger') return;
    let roll = Math.random();
    let dropType = null;
    if (type === 'brute') {
      dropType = Math.random() < 0.55 ? 'med' : 'ammo';
    } else if (roll < 0.22) {
      dropType = 'ammo';
    } else if (roll < 0.34) {
      dropType = 'med';
    }
    if (!dropType) return;

    if (mode === 'cabin') {
      const x = clamp(zombie.pos.x, -11.0, 11.0);
      const z = clamp(zombie.pos.z, 1.85, 3.35);
      this.pickups.spawn(dropType, x, z, { baseY: 0.095, life: 26, amount: dropType === 'med' ? 30 : 1 });
    } else {
      const x = clamp(zombie.pos.x, WORLD.PLATFORM_MIN_X + 0.4, WORLD.PLATFORM_MAX_X - 0.4);
      const z = clamp(zombie.pos.z, WORLD.PLATFORM_MIN_Z + 0.1, WORLD.PLATFORM_MAX_Z - 0.15);
      this.pickups.spawn(dropType, x, z, { baseY: 0.06, life: 28, amount: dropType === 'med' ? 30 : 1 });
    }
  }

  onClingerBreach(zombie) {
    this.audio.glassBreak(this.enemies.panFor(zombie.pos));
    this.addShake(0.2);
    this.ui.toast('GLASS BREACHED', 'IT IS INSIDE THE CAR — WATCH YOUR BACK', 1.9);
  }

  damagePlayer(amount, source, kind = 'zombie') {
    if (!this.isActiveState() || this.godMode) return;
    const p = this.player;
    if (p.hp <= 0) return;
    p.hp = Math.max(0, p.hp - amount);
    this.stats.damageTaken += amount;
    this.ui.setHealth(p.hp, p.maxHp);
    this.ui.damageFlash(clamp(0.5 + amount / 48, 0.55, 1.05));
    this.addShake(clamp(0.12 + amount / 70, 0.13, 0.32));
    this.audio.playerHurt(amount);
    p.recoilPitchVel += amount * 0.018;
    p.recoilYawVel += (Math.random() * 2 - 1) * amount * 0.016;
    if (p.hp <= 0) this.gameOver();
  }

  collectPickup(item) {
    const p = this.player;
    if (item.type === 'med') {
      if (p.hp >= p.maxHp - 0.5) return false;
      const healed = Math.min(item.amount, p.maxHp - p.hp);
      p.hp = Math.min(p.maxHp, p.hp + item.amount);
      this.ui.setHealth(p.hp, p.maxHp);
      this.ui.toast(`+${Math.round(healed)} HEALTH`, 'MEDKIT USED', 1.7);
      this.audio.pickup('med');
      return true;
    }
    // Ammo resupply for all limited weapons
    let addedAny = false;
    let first = true;
    for (let i = 0; i < WEAPONS.length; i++) {
      const spec = WEAPONS[i];
      if (spec.infiniteReserve) continue;
      const before = this.reserve[i];
      this.reserve[i] = Math.min(spec.reserveMax, this.reserve[i] + spec.ammoPack);
      if (this.reserve[i] > before) addedAny = true;
      if (first && this.ammo[i] === 0 && this.reserve[i] > 0 && this.switchTimer <= 0) {
        // auto reload handled by player pressing fire/R; don't force state here
      }
      first = false;
    }
    if (!addedAny) return false;
    this.ui.setAmmoHud(this.weaponIndex, this.ammo, this.reserve);
    this.ui.toast('AMMO RESUPPLY', `M12 +${WEAPONS[1].ammoPack} · V-45 +${WEAPONS[2].ammoPack} · ARC-7 +${WEAPONS[3].ammoPack}`, 1.9);
    this.audio.pickup('ammo');
    return true;
  }

  // ===========================================================================
  // HUD runtime
  // ===========================================================================
  updateRuntimeHud() {
    if (this.state === STATE.GAME_OVER) return;
    if (this.state === STATE.STATION_ARRIVAL) {
      this.ui.setAmmoHud(this.weaponIndex, this.ammo, this.reserve);
      this.ui.setCrosshair(6, false, 0);
      return;
    }
    this.ui.setAmmoHud(this.weaponIndex, this.ammo, this.reserve);
    const spec = WEAPONS[this.weaponIndex];
    const speed = Math.hypot(this.player.vel.x, this.player.vel.z);
    const spread = spec.spread + (speed > 0.8 ? spec.movingSpread : 0) + (this.player.onGround ? 0 : 0.02) + this.bloom;
    const gap = clamp(5 + spread * 460 + (this.sprinting ? 3 : 0), 5, 44);
    this.ui.setCrosshair(gap, this.reloading, this.getReloadProgress());
  }

  updateTimers(dt) {
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.isActiveState() && this.player.hp <= 35) {
      this.heartbeatT -= dt;
      if (this.heartbeatT <= 0) {
        this.heartbeatT = this.player.hp <= 18 ? 0.68 : 0.92;
        this.audio.heartbeat();
      }
    } else {
      this.heartbeatT = 0;
    }
  }

  // ===========================================================================
  // Main frame
  // ===========================================================================
  frame(rawDt) {
    const dt = Math.min(Math.max(rawDt || 0, 0), 0.05);

    if (this.state === STATE.MENU) {
      this.updateMenu(dt);
      return;
    }
    if (this.state === STATE.GAME_OVER) {
      this.updateGameOver(dt);
      return;
    }
    if (this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.time += dt;
    this.stats.time += dt;
    this.updateTimers(dt);

    // 1. State logic
    if (this.state === STATE.PLAYING) this.updateWaveLogic(dt);
    else if (this.state === STATE.BOARDING) this.updateBoarding(dt);
    else if (this.state === STATE.IN_TRANSIT) this.updateTransit(dt);
    else if (this.state === STATE.STATION_ARRIVAL) this.updateArrival(dt);

    if (this.state === STATE.GAME_OVER) {
      this.updateGameOver(dt);
      return;
    }

    // 2. Player, camera, viewmodel, weapons
    const interactive = this.isActiveState();
    if (interactive) {
      this.updatePlayer(dt);
      this.updateCamera(dt);
      this.vm.update(dt, {
        reloading: this.reloading,
        reloadProgress: this.getReloadProgress(),
        sprinting: this.sprinting,
        switchLower: this.getSwitchLower(),
        bobPhase: this.player.bobPhase,
        moveAmount: this.player.bobAmp
      });
      this.camera.updateMatrixWorld(true);
      this.updateWeapon(dt);
    } else {
      // STATION_ARRIVAL: look around, no movement or shooting
      this.sprinting = false;
      this.player.bobAmp = damp(this.player.bobAmp, 0, 10, dt);
      this.updateCamera(dt);
    }

    // 3. World simulation
    if (this.stationRuntime) this.stationRuntime.update(dt, this.time);
    this.train.update(dt, this.time);
    if (this.state === STATE.IN_TRANSIT) this.tunnel.update(dt, this.trainState.speed);
    this.enemies.update(dt, this.time);

    if (this.state === STATE.PLAYING || this.state === STATE.BOARDING) {
      this.pickups.update(dt, this.player, (item) => this.collectPickup(item));
    }

    this.effects.update(dt);
    this.updateRuntimeHud();
    this.ui.update(dt, this.time);
    this.renderer.render(this.scene, this.camera);
  }

  // ===========================================================================
  // Debug / QA hooks (used by automated tests; harmless in normal play)
  // ===========================================================================
  debugStartRun() {
    this.noLockMode = true;
    this.audio.init();
    this.startRun();
    this.paused = false;
    this.ui.showPause(false);
  }

  debugCallTrain() {
    if (this.state !== STATE.PLAYING) return;
    this.spawnQueue = [];
    this.enemies.removeMode('platform');
    this.wavePhase = 'trainCall';
    this.waveTimer = 0.12;
    this.waveIndex = Math.max(0, this.waveTotal - 1);
  }

  debugAutoBoard() {
    if (this.state === STATE.BOARDING && !this.trainState.departing) {
      if (!this.isInsideCar(this.player.pos.x, this.player.pos.z)) this.autoBoard();
      this.trainState.boardTimer = 0.05;
    }
  }

  debugFinishTransit() {
    if (this.state === STATE.IN_TRANSIT) {
      this.trainState.timer = this.trainState.duration - 0.02;
    }
  }

  debugSpawn(type = 'shambler') {
    if (this.state !== STATE.PLAYING) return null;
    return this.spawnPlatformZombie(type);
  }
}
