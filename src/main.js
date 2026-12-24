import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import './style.css';
import { Game } from './game.js';

async function waitForFonts() {
  if (!document.fonts || !document.fonts.load) return;
  try {
    await Promise.all([
      document.fonts.load('800 96px "Barlow Condensed"'),
      document.fonts.load('700 48px "Barlow Condensed"'),
      document.fonts.load('600 16px "IBM Plex Mono"'),
      document.fonts.load('500 12px "IBM Plex Mono"')
    ]);
    await document.fonts.ready;
  } catch (err) {
    // Fonts are a nice-to-have; canvas signs fall back to system type
  }
}

async function boot() {
  await waitForFonts();

  const canvas = document.getElementById('game-canvas');
  let game;
  try {
    game = new Game(canvas);
    await game.init();
  } catch (err) {
    console.error('[LAST STOP] Failed to start:', err);
    const loading = document.getElementById('loading');
    if (loading) {
      loading.classList.remove('is-done');
      loading.innerHTML = `<span>SERVICE UNAVAILABLE</span><small style="max-width:520px;text-align:center;line-height:1.8;letter-spacing:.08em;color:#f2ead7;font-size:11px">${String(err && err.message ? err.message : err)}<br>This game needs a browser with WebGL enabled.</small>`;
    }
    return;
  }

  // Debug / QA handle. Harmless in normal play.
  window.__LAST_STOP__ = game;

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    last = now;
    game.frame(raw);
  }
  requestAnimationFrame(frame);

  document.addEventListener('visibilitychange', () => {
    last = performance.now();
  });
}

boot();
