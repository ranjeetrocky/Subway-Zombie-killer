import { WEAPONS } from './config.js';

function padScore(n) {
  return String(Math.max(0, Math.floor(n))).padStart(6, '0');
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export class UI {
  constructor() {
    const byId = (id) => document.getElementById(id);
    this.el = {
      hud: byId('hud'),
      line: byId('hud-line'),
      lineDot: byId('hud-line-dot'),
      stationCode: byId('hud-station-code'),
      stationName: byId('hud-station-name'),
      stationSub: byId('hud-station-sub'),
      wave: byId('hud-wave'),
      waveDetail: byId('hud-wave-detail'),
      mission: document.querySelector('.hud-mission'),
      trainPanel: byId('train-panel'),
      trainLabel: byId('train-label'),
      trainValue: byId('train-value'),
      trainFill: byId('train-fill'),
      trainSub: byId('train-sub'),
      score: byId('hud-score'),
      hp: byId('hud-hp'),
      hpFill: byId('hp-fill'),
      hpStatus: byId('hud-hp-status'),
      vitals: byId('hud-vitals'),
      ammoMag: byId('hud-ammo-mag'),
      ammoReserve: byId('hud-ammo-reserve'),
      weaponName: byId('hud-weapon-name'),
      weaponRole: byId('hud-weapon-role'),
      crosshair: byId('crosshair'),
      hitmarker: byId('hitmarker'),
      reloadIndicator: byId('reload-indicator'),
      reloadFill: byId('reload-fill'),
      interact: byId('interact'),
      interactKey: byId('interact-key'),
      interactText: byId('interact-text'),
      toast: byId('toast'),
      toastTitle: byId('toast-title'),
      toastSub: byId('toast-sub'),
      banner: byId('banner'),
      bannerKicker: byId('banner-kicker'),
      bannerTitle: byId('banner-title'),
      bannerSub: byId('banner-sub'),
      vignette: byId('vignette'),
      fade: byId('fade'),
      loading: byId('loading'),
      screenMenu: byId('screen-menu'),
      screenPause: byId('screen-pause'),
      screenGameover: byId('screen-gameover'),
      menuBestScore: byId('menu-best-score'),
      menuBestDetail: byId('menu-best-detail'),
      goSub: byId('go-sub'),
      goScore: byId('go-score'),
      goKills: byId('go-kills'),
      goHeadshots: byId('go-headshots'),
      goAccuracy: byId('go-accuracy'),
      goStations: byId('go-stations'),
      goTime: byId('go-time'),
      goBest: byId('go-best')
    };
    this.slots = Array.from(document.querySelectorAll('.weapon-slot'));
    this.muteButtons = Array.from(document.querySelectorAll('.mute-btn'));

    this.damageFlashAmount = 0;
    this.lowHealth = false;
    this.criticalHealth = false;
    this.lastVignette = -1;
    this.bannerTime = 0;
    this.toastTime = 0;
    this.lastSpread = -1;
    this.lastReloadRound = -1;
    this.reloadingShown = false;
    this.promptVisible = false;
    this.lastPrompt = '';

    this.cache = {
      hpKey: '', score: -1, stationKey: '', waveKey: '', waveTone: null,
      trainLabel: '', trainValue: '', trainSub: '', trainMode: '',
      ammoKey: '', magClass: '', weaponIndex: -1, lastMag: null
    };
  }

  // ---- Screen visibility ----------------------------------------------------
  setMuted(muted) {
    for (const btn of this.muteButtons) {
      btn.classList.toggle('is-muted', !!muted);
      btn.setAttribute('aria-pressed', String(!!muted));
    }
  }

  finishLoading() {
    this.el.loading.classList.add('is-done');
  }

  showMenu() {
    this.el.screenMenu.classList.remove('is-hidden');
    this.el.screenPause.classList.add('is-hidden');
    this.el.screenGameover.classList.add('is-hidden');
    this.el.hud.classList.add('is-hidden');
    this.setFade(0);
  }

  enterGameplay() {
    this.el.screenMenu.classList.add('is-hidden');
    this.el.screenPause.classList.add('is-hidden');
    this.el.screenGameover.classList.add('is-hidden');
    this.el.hud.classList.remove('is-hidden');
    this.setFade(0);
  }

  showPause(show) {
    this.el.screenPause.classList.toggle('is-hidden', !show);
  }

  showGameOver(stats) {
    this.el.screenMenu.classList.add('is-hidden');
    this.el.screenPause.classList.add('is-hidden');
    this.el.hud.classList.add('is-hidden');
    this.el.screenGameover.classList.remove('is-hidden');
    this.el.goSub.textContent = stats.sub || `The dark got you at ${stats.stationName}.`;
    this.el.goScore.textContent = padScore(stats.score);
    this.el.goKills.textContent = String(stats.kills);
    this.el.goHeadshots.textContent = String(stats.headshots);
    this.el.goAccuracy.textContent = `${stats.accuracy}%`;
    this.el.goStations.textContent = String(stats.stationsCleared);
    this.el.goTime.textContent = formatTime(stats.time);
    this.el.goBest.textContent = stats.isNewBest
      ? `NEW PERSONAL BEST · ${padScore(stats.best)}`
      : `PERSONAL BEST · ${padScore(stats.best)}`;
  }

  setBest(score, detail) {
    this.el.menuBestScore.textContent = padScore(score);
    this.el.menuBestDetail.textContent = detail || 'NO RECORD YET';
  }

  setFade(alpha) {
    this.el.fade.style.opacity = String(alpha);
  }

  // ---- Reset per run --------------------------------------------------------
  resetForRun() {
    this.damageFlashAmount = 0;
    this.lowHealth = false;
    this.criticalHealth = false;
    this.lastVignette = -1;
    this.bannerTime = 0;
    this.toastTime = 0;
    this.cache.hpKey = '';
    this.cache.score = -1;
    this.cache.waveKey = '';
    this.cache.ammoKey = '';
    this.cache.weaponIndex = -1;
    this.cache.lastMag = null;
    this.cache.magClass = '';
    this.el.banner.classList.remove('is-visible');
    this.el.toast.classList.remove('is-visible');
    this.el.interact.classList.remove('is-visible');
    this.promptVisible = false;
    this.reloadingShown = false;
    this.lastReloadRound = -1;
    this.el.reloadIndicator.classList.remove('is-visible');
    this.el.vignette.style.opacity = '0';
    this.el.hitmarker.classList.remove('is-show', 'is-head', 'is-kill');
    this.el.ammoMag.classList.remove('is-low', 'is-empty', 'is-bump');
    this.setScore(0);
    this.setHealth(100, 100);
  }

  // ---- Station / wave -------------------------------------------------------
  setStation(station, stationIndex) {
    const key = `${station.id}-${stationIndex}`;
    if (this.cache.stationKey === key) return;
    this.cache.stationKey = key;
    const root = document.documentElement.style;
    root.setProperty('--station-accent', station.theme.accent);
    root.setProperty('--station-light', station.theme.light);
    this.el.stationName.textContent = station.name;
    this.el.stationSub.textContent = station.descriptor.toUpperCase();
    this.el.stationCode.textContent = station.code;
    this.el.line.textContent = station.line;
    this.el.lineDot.style.background = station.theme.accent;
  }

  setWave(kicker, detail, tone = '') {
    const key = `${kicker}|${detail}|${tone}`;
    if (this.cache.waveKey === key) return;
    this.cache.waveKey = key;
    this.el.wave.textContent = kicker;
    this.el.waveDetail.textContent = detail;
    this.el.mission.classList.toggle('is-danger', tone === 'danger');
    this.el.mission.classList.toggle('is-clear', tone === 'clear');
  }

  setScore(score) {
    const v = Math.floor(score);
    if (this.cache.score === v) return;
    this.cache.score = v;
    this.el.score.textContent = padScore(v);
  }

  setHealth(hp, max = 100) {
    const shown = Math.max(0, Math.ceil(hp));
    const key = `${shown}|${max}`;
    if (this.cache.hpKey === key) return;
    this.cache.hpKey = key;
    const ratio = Math.max(0, Math.min(1, hp / max));
    this.el.hp.textContent = String(shown);
    this.el.hpFill.style.transform = `scaleX(${ratio.toFixed(3)})`;
    this.el.vitals.classList.toggle('is-low', ratio <= 0.55 && ratio > 0.28);
    this.el.vitals.classList.toggle('is-critical', ratio <= 0.28);
    this.el.hpStatus.textContent = ratio <= 0.001 ? 'DOWN' : ratio <= 0.28 ? 'CRITICAL' : ratio <= 0.55 ? 'HURT' : 'STABLE';
    this.lowHealth = ratio <= 0.34;
    this.criticalHealth = ratio <= 0.28;
  }

  // ---- Train status ---------------------------------------------------------
  setTrain({ label = '', value = '', sub = '', progress = 0, mode = 'idle' }) {
    if (this.cache.trainLabel !== label) {
      this.cache.trainLabel = label;
      this.el.trainLabel.textContent = label;
    }
    if (this.cache.trainValue !== value) {
      this.cache.trainValue = value;
      this.el.trainValue.textContent = value;
    }
    if (this.cache.trainSub !== sub) {
      this.cache.trainSub = sub;
      this.el.trainSub.textContent = sub;
    }
    if (this.cache.trainMode !== mode) {
      this.cache.trainMode = mode;
      this.el.trainPanel.dataset.mode = mode;
    }
    const p = Math.max(0, Math.min(1, progress));
    this.el.trainFill.style.transform = `scaleX(${p.toFixed(3)})`;
  }

  // ---- Weapon HUD -----------------------------------------------------------
  setAmmoHud(weaponIndex, ammoArr, reserveArr) {
    const key = `${weaponIndex}|${ammoArr.join(',')}|${reserveArr.map((r) => (r === Infinity ? 'i' : r)).join(',')}`;
    if (this.cache.ammoKey === key) return;
    const oldWeapon = this.cache.weaponIndex;
    const oldMag = this.cache.lastMag;
    this.cache.ammoKey = key;
    this.cache.weaponIndex = weaponIndex;
    const spec = WEAPONS[weaponIndex];
    const mag = ammoArr[weaponIndex];
    const reserve = reserveArr[weaponIndex];
    this.cache.lastMag = mag;

    this.el.weaponName.textContent = spec.name;
    this.el.weaponRole.textContent = spec.role;
    this.el.ammoMag.textContent = String(mag);
    this.el.ammoReserve.textContent = spec.infiniteReserve ? '∞' : String(reserve);

    const magClass = mag === 0 ? 'empty' : mag <= Math.max(1, Math.floor(spec.magSize * 0.28)) ? 'low' : '';
    if (magClass !== this.cache.magClass) {
      this.cache.magClass = magClass;
      this.el.ammoMag.classList.toggle('is-low', magClass === 'low');
      this.el.ammoMag.classList.toggle('is-empty', magClass === 'empty');
    }
    if (weaponIndex === oldWeapon && oldMag !== null && mag < oldMag) {
      this.el.ammoMag.classList.remove('is-bump');
      void this.el.ammoMag.offsetWidth;
      this.el.ammoMag.classList.add('is-bump');
    }

    this.slots.forEach((slot, i) => {
      const s = WEAPONS[i];
      const a = ammoArr[i];
      const r = reserveArr[i];
      slot.classList.toggle('is-active', i === weaponIndex);
      const low = a === 0 || (!s.infiniteReserve && r <= s.ammoPack && a <= Math.max(1, Math.floor(s.magSize * 0.28)));
      const empty = a === 0 && (s.infiniteReserve ? false : r === 0);
      slot.classList.toggle('is-low', low && !empty);
      slot.classList.toggle('is-empty', empty);
      const ammoEl = slot.querySelector('.slot-ammo');
      const text = s.infiniteReserve ? '∞' : String(a + r);
      if (ammoEl.textContent !== text) ammoEl.textContent = text;
    });
  }

  setCrosshair(spreadPx, reloading, reloadProgress) {
    const s = Math.round(spreadPx * 2) / 2;
    if (s !== this.lastSpread && !Number.isNaN(s)) {
      this.lastSpread = s;
      this.el.crosshair.style.setProperty('--gap', `${s}px`);
    }
    if (reloading !== this.reloadingShown) {
      this.reloadingShown = reloading;
      this.el.reloadIndicator.classList.toggle('is-visible', reloading);
      if (!reloading) this.el.reloadFill.style.transform = 'scaleX(0)';
    }
    if (reloading) {
      const p = Math.round(Math.max(0, Math.min(1, reloadProgress)) * 100) / 100;
      if (p !== this.lastReloadRound) {
        this.lastReloadRound = p;
        this.el.reloadFill.style.transform = `scaleX(${p})`;
      }
    }
  }

  hitmarker(kind = '') {
    const el = this.el.hitmarker;
    el.classList.remove('is-show', 'is-head', 'is-kill');
    void el.offsetWidth;
    el.classList.add('is-show');
    if (kind === 'head') el.classList.add('is-head');
    else if (kind === 'kill') el.classList.add('is-kill');
  }

  damageFlash(strength = 0.7) {
    this.damageFlashAmount = Math.min(1.3, Math.max(this.damageFlashAmount, strength));
  }

  clearDamage() {
    this.damageFlashAmount = 0;
    this.lastVignette = -1;
  }

  // ---- Prompt / toast / banner ---------------------------------------------
  setPrompt(visible, text = '', key = 'E') {
    const show = !!visible;
    const id = `${key}|${text}`;
    if (show && (this.el.interactKey.textContent !== key || this.el.interactText.textContent !== text)) {
      this.el.interactKey.textContent = key;
      this.el.interactText.textContent = text;
      this.lastPrompt = id;
    }
    if (show !== this.promptVisible) {
      this.promptVisible = show;
      this.el.interact.classList.toggle('is-visible', show);
    }
  }

  toast(title, sub = '', duration = 2.0) {
    this.el.toastTitle.textContent = title;
    this.el.toastSub.textContent = sub;
    this.el.toast.classList.add('is-visible');
    this.toastTime = duration;
  }

  hideToast() {
    this.toastTime = 0;
    this.el.toast.classList.remove('is-visible');
  }

  banner(kicker, title, sub = '', tone = '', duration = 2.3) {
    this.el.bannerKicker.textContent = kicker;
    this.el.bannerTitle.textContent = title;
    this.el.bannerSub.textContent = sub || '';
    this.el.banner.dataset.tone = tone;
    this.el.banner.classList.remove('is-visible');
    void this.el.banner.offsetWidth;
    this.el.banner.classList.add('is-visible');
    this.bannerTime = duration;
  }

  hideBanner() {
    this.bannerTime = 0;
    this.el.banner.classList.remove('is-visible');
  }

  // ---- Per-frame timers / vignette -----------------------------------------
  update(dt, time) {
    if (this.bannerTime > 0) {
      this.bannerTime -= dt;
      if (this.bannerTime <= 0) this.el.banner.classList.remove('is-visible');
    }
    if (this.toastTime > 0) {
      this.toastTime -= dt;
      if (this.toastTime <= 0) this.el.toast.classList.remove('is-visible');
    }
    this.damageFlashAmount = Math.max(0, this.damageFlashAmount - dt * 1.85);
    let op = this.damageFlashAmount * 0.92;
    if (this.lowHealth) {
      const base = this.criticalHealth ? 0.34 : 0.18;
      const amp = this.criticalHealth ? 0.14 : 0.08;
      op = Math.max(op, base + amp * Math.sin(time * (this.criticalHealth ? 6.2 : 4.8)));
    }
    op = Math.max(0, Math.min(0.95, op));
    if (Math.abs(op - this.lastVignette) > 0.003) {
      this.lastVignette = op;
      this.el.vignette.style.opacity = op.toFixed(3);
    }
  }
}
