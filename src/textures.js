import * as THREE from 'three';

const FONT_DISPLAY = '"Barlow Condensed", "Arial Narrow", "Helvetica Neue", sans-serif';
const FONT_MONO = '"IBM Plex Mono", "Courier New", monospace';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex, amount) {
  const c = new THREE.Color(hex);
  if (amount >= 0) c.lerp(new THREE.Color('#ffffff'), amount);
  else c.lerp(new THREE.Color('#000000'), -amount);
  return `#${c.getHexString()}`;
}

function canvasTexture(width, height, draw, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  if (options.repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(options.repeat[0], options.repeat[1]);
  }
  texture.needsUpdate = true;
  return texture;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function fitFont(ctx, text, maxWidth, maxHeight, weight, family, startSize, letterSpacing = 0) {
  let size = startSize;
  for (let i = 0; i < 60; i++) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = `${letterSpacing}px`;
    const w = ctx.measureText(text).width;
    if (w <= maxWidth && size <= maxHeight) break;
    size -= Math.max(1, size * 0.04);
    if (size < 8) break;
  }
  return size;
}

function wrapLines(ctx, text, maxLines = 2) {
  const words = String(text).toUpperCase().split(/\s+/);
  if (words.length <= 1 || maxLines <= 1) return [words.join(' ')];
  let best = null;
  for (let split = 1; split < words.length; split++) {
    const a = words.slice(0, split).join(' ');
    const b = words.slice(split).join(' ');
    const score = Math.max(a.length, b.length) + Math.abs(a.length - b.length) * 0.35;
    if (!best || score < best.score) best = { lines: [a, b], score };
  }
  return best ? best.lines : [words.join(' ')];
}

function drawFittedBlock(ctx, text, cx, top, boxW, boxH, opts = {}) {
  const {
    weight = '800',
    family = FONT_DISPLAY,
    color = '#ffffff',
    maxLines = 2,
    minSize = 24,
    lineHeight = 0.86,
    align = 'center',
    letterSpacing = 0
  } = opts;
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const lines = wrapLines(text, maxLines);
  const heightPerLine = boxH / (lines.length * lineHeight + (1 - lineHeight));
  let size = Math.min(heightPerLine, boxW * 0.5);
  for (let i = 0; i < 50; i++) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = `${letterSpacing}px`;
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest <= boxW && size * lines.length * lineHeight <= boxH * 1.02) break;
    size -= Math.max(1, size * 0.045);
    if (size < minSize) break;
  }
  const totalH = size * (1 + (lines.length - 1) * lineHeight);
  const startY = top + (boxH - totalH) / 2 + size / 2;
  lines.forEach((line, i) => {
    const y = startY + i * size * lineHeight;
    if (align === 'center') {
      ctx.fillText(line, cx, y);
    } else if (align === 'right') {
      ctx.fillText(line, cx, y);
    } else {
      ctx.fillText(line, cx, y);
    }
  });
  ctx.restore();
}

export function makeWallTexture(theme) {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    const rand = rng(1337);
    ctx.fillStyle = theme.grout;
    ctx.fillRect(0, 0, w, h);

    const drawTileGrid = (x0, y0, ww, hh, cols, rows, colorFn, groutSize = 5) => {
      const tw = ww / cols;
      const th = hh / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = x0 + c * tw + groutSize * 0.5;
          const y = y0 + r * th + groutSize * 0.5;
          ctx.fillStyle = colorFn(c, r, rand);
          ctx.fillRect(x, y, tw - groutSize, th - groutSize);
          const gl = ctx.createLinearGradient(x, y, x, y + th);
          gl.addColorStop(0, 'rgba(255,255,255,0.10)');
          gl.addColorStop(0.25, 'rgba(255,255,255,0.0)');
          gl.addColorStop(1, 'rgba(0,0,0,0.10)');
          ctx.fillStyle = gl;
          ctx.fillRect(x, y, tw - groutSize, th - groutSize);
          if (rand() > 0.88) {
            ctx.fillStyle = 'rgba(0,0,0,0.12)';
            ctx.beginPath();
            ctx.ellipse(x + rand() * tw, y + rand() * th, tw * 0.16, th * 0.1, rand() * 3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    };

    // Main cream/stone glazed field
    drawTileGrid(0, 0, w, h * 0.6, 16, 5, (c, r, rnd) => {
      const v = (rnd() - 0.5) * 0.1 + (r % 2 === 0 ? 0.025 : 0);
      return shade(theme.tileMain, v);
    }, 5);

    // Decorative accent band
    const bandY = h * 0.6;
    ctx.fillStyle = theme.trim;
    ctx.fillRect(0, bandY, w, h * 0.028);
    const bandH = h * 0.075;
    for (let c = 0; c < 32; c++) {
      const x = (c * w) / 32;
      ctx.fillStyle = c % 4 === 0 ? theme.tileLower : c % 4 === 2 ? theme.tileAccent : shade(theme.tileMain, -0.12);
      ctx.fillRect(x + 2, bandY + h * 0.028, w / 32 - 4, bandH - 4);
    }
    ctx.fillStyle = theme.trim;
    ctx.fillRect(0, bandY + h * 0.028 + bandH, w, h * 0.015);

    // Deep glazed lower band
    const lowerY = bandY + h * 0.028 + bandH + h * 0.015;
    drawTileGrid(0, lowerY, w, h - lowerY, 16, 4, (c, r, rnd) => {
      const v = (rnd() - 0.5) * 0.12 + (r === 0 ? 0.07 : 0);
      return shade(theme.tileLower, v);
    }, 5);

    // Grime, streaks and patina
    const grime = ctx.createLinearGradient(0, h * 0.58, 0, h);
    grime.addColorStop(0, 'rgba(8, 12, 10, 0)');
    grime.addColorStop(1, 'rgba(8, 12, 10, 0.42)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, h * 0.55, w, h * 0.45);
    const sideGrime = ctx.createLinearGradient(0, 0, w, 0);
    sideGrime.addColorStop(0, 'rgba(5,8,8,0.25)');
    sideGrime.addColorStop(0.08, 'rgba(5,8,8,0)');
    sideGrime.addColorStop(0.92, 'rgba(5,8,8,0)');
    sideGrime.addColorStop(1, 'rgba(5,8,8,0.25)');
    ctx.fillStyle = sideGrime;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 26; i++) {
      const x = rand() * w;
      const y0 = h * (0.1 + rand() * 0.5);
      const len = 30 + rand() * 150;
      const streak = ctx.createLinearGradient(0, y0, 0, y0 + len);
      streak.addColorStop(0, `rgba(20,24,20,${0.08 + rand() * 0.14})`);
      streak.addColorStop(1, 'rgba(20,24,20,0)');
      ctx.fillStyle = streak;
      ctx.fillRect(x, y0, 1 + rand() * 4, len);
    }
    // Chipped tiles
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = 'rgba(20, 24, 22, 0.22)';
      ctx.beginPath();
      ctx.arc(rand() * w, h * (0.65 + rand() * 0.35), 4 + rand() * 11, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeat: [1, 1] });
}

export function makeFloorTexture(theme) {
  const tex = canvasTexture(512, 512, (ctx, w, h) => {
    const rand = rng(4242);
    ctx.fillStyle = theme.floorGrout;
    ctx.fillRect(0, 0, w, h);
    const cells = 4;
    const size = w / cells;
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        const x = c * size;
        const y = r * size;
        const base = (r + c) % 2 === 0 ? theme.floorA : theme.floorB;
        ctx.fillStyle = shade(base, (rand() - 0.5) * 0.12);
        ctx.fillRect(x + 3, y + 3, size - 6, size - 6);
        // speckled terrazzo
        for (let i = 0; i < 55; i++) {
          const light = rand() > 0.5;
          ctx.fillStyle = light ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.14)';
          const sx = x + 6 + rand() * (size - 14);
          const sy = y + 6 + rand() * (size - 14);
          const s = 1 + rand() * 3.5;
          ctx.fillRect(sx, sy, s, s * (0.5 + rand()));
        }
        const sheen = ctx.createLinearGradient(x, y, x + size, y + size);
        sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
        sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
        sheen.addColorStop(1, 'rgba(0,0,0,0.10)');
        ctx.fillStyle = sheen;
        ctx.fillRect(x + 3, y + 3, size - 6, size - 6);
      }
    }
    // scuffs and grime
    for (let i = 0; i < 18; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 30 + rand() * 55);
      g.addColorStop(0, 'rgba(8,10,10,0.2)');
      g.addColorStop(1, 'rgba(8,10,10,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 90, y - 90, 180, 180);
    }
    for (let i = 0; i < 10; i++) {
      ctx.strokeStyle = `rgba(10,12,12,${0.08 + rand() * 0.1})`;
      ctx.lineWidth = 2 + rand() * 2;
      ctx.beginPath();
      const x = rand() * w;
      const y = rand() * h;
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (rand() - 0.5) * 80, y + (rand() - 0.5) * 40, x + (rand() - 0.5) * 130, y + (rand() - 0.5) * 70);
      ctx.stroke();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function makeTactileTexture() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d6a21f';
    ctx.fillRect(0, 0, w, h);
    // panel seams
    ctx.fillStyle = 'rgba(60,40,6,0.3)';
    ctx.fillRect(0, 0, 3, h);
    ctx.fillRect(w / 2 - 1, 0, 3, h);
    const dotRows = 2;
    const dotCols = 8;
    for (let r = 0; r < dotRows; r++) {
      for (let c = 0; c < dotCols; c++) {
        const x = ((c + 0.5) / dotCols) * w;
        const y = ((r + 0.5) / dotRows) * h;
        ctx.fillStyle = 'rgba(74,45,5,0.55)';
        ctx.beginPath();
        ctx.arc(x + 2, y + 3, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f5c63c';
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,240,170,0.75)';
        ctx.beginPath();
        ctx.arc(x - 2.5, y - 3, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // wear
    const rand = rng(919);
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = `rgba(50,35,10,${0.05 + rand() * 0.1})`;
      ctx.fillRect(rand() * w, rand() * h, 8 + rand() * 35, 2 + rand() * 5);
    }
  }, { repeat: [1, 1] });
}

export function makeStationSign(station) {
  const theme = station.theme;
  return canvasTexture(2048, 320, (ctx, w, h) => {
    ctx.fillStyle = '#081012';
    ctx.fillRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,255,255,0.06)');
    grad.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e7dfcb';
    ctx.lineWidth = 9;
    ctx.strokeRect(16, 16, w - 32, h - 32);
    // Accent line block
    ctx.fillStyle = theme.accent;
    ctx.fillRect(16, 16, 34, h - 32);
    ctx.fillRect(16, h - 52, w - 32, 12);
    // code chip
    ctx.fillStyle = theme.accent;
    ctx.fillRect(84, 54, 208, 196);
    ctx.fillStyle = '#071012';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = fitFont(ctx, station.code, 180, 94, '800', FONT_DISPLAY, 100, 1);
    ctx.font = `800 ${size}px ${FONT_DISPLAY}`;
    const codeLines = station.code.split('-');
    if (codeLines.length === 2) {
      ctx.font = `800 ${Math.min(84, size)}px ${FONT_DISPLAY}`;
      ctx.fillText(codeLines[0], 188, 124);
      ctx.fillText(codeLines[1], 188, 202);
    } else {
      ctx.fillText(station.code, 188, 152);
    }
    // Station name
    ctx.fillStyle = '#f2ebd8';
    ctx.textAlign = 'left';
    size = fitFont(ctx, station.name, 1250, 176, '800', FONT_DISPLAY, 186, 2);
    ctx.font = `800 ${size}px ${FONT_DISPLAY}`;
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '2px';
    ctx.fillText(station.name, 326, 158);
    // Secondary line
    ctx.fillStyle = theme.accent;
    ctx.font = `600 38px ${FONT_MONO}`;
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '3px';
    ctx.fillText(station.line, 330, 262);
    // Right badge
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e7dfcb';
    ctx.font = `700 46px ${FONT_DISPLAY}`;
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '2px';
    ctx.fillText('NIGHT LINE 9', w - 52, 92);
    ctx.fillStyle = 'rgba(231,223,203,0.65)';
    ctx.font = `500 28px ${FONT_MONO}`;
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '1px';
    ctx.fillText('METRO AUTHORITY', w - 52, 138);
    // arrow glyph
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(w - 300, 228);
    ctx.lineTo(w - 64, 228);
    ctx.moveTo(w - 112, 184);
    ctx.lineTo(w - 64, 228);
    ctx.lineTo(w - 112, 272);
    ctx.stroke();
  });
}

export function makeAdTexture(ad) {
  return canvasTexture(512, 704, (ctx, w, h) => {
    const { bg, fg, accent, title, sub, tag, style } = ad;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Style-specific background art
    if (style === 0) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.3, 165, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.3, 112, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.3, 58, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 1) {
      ctx.fillStyle = accent;
      for (let i = -4; i < 12; i++) {
        ctx.save();
        ctx.translate(i * 62, 0);
        ctx.rotate(-0.35);
        ctx.fillRect(0, -h, 26, h * 3);
        ctx.restore();
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, h * 0.48, w, h * 0.42);
      ctx.fillStyle = accent;
      ctx.fillRect(0, h * 0.48, w, 14);
      ctx.fillRect(0, h * 0.48 + h * 0.42 - 14, w, 14);
    } else if (style === 2) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 12;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.82, 90 + i * 74, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(w * 0.82, h * 0.16, 46, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 3) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      for (let x = 0; x < w; x += 42) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.fillStyle = accent;
      ctx.fillRect(0, h * 0.62, w, 8);
      ctx.font = `800 190px ${FONT_DISPLAY}`;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.textAlign = 'right';
      ctx.fillText('09', w - 18, h * 0.95);
    } else {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(w * 0.25, h * 0.36, 124, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w * 0.25, h * 0.36);
      ctx.lineTo(w * 0.25 + 86, h * 0.36 - 70);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(w * 0.25, h * 0.36, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, 0, w, h * 0.64);
    }

    // Top rule and kicker
    ctx.fillStyle = fg;
    ctx.fillRect(34, 34, w - 68, 5);
    ctx.font = `600 22px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '3px';
    ctx.fillText('NIGHT LINE 9  /  CITY OF TOMORROW', 36, 62);
    ctx.fillRect(34, h - 62, w - 68, 2);
    ctx.font = `500 18px ${FONT_MONO}`;
    ctx.fillText('METRO AUTHORITY · PAID PARTNERSHIP', 36, h - 38);

    // Title block
    const titleBg = style === 1 ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,0)';
    ctx.fillStyle = titleBg;
    drawFittedBlock(ctx, title, w / 2, h * 0.44, w - 76, h * 0.24, {
      weight: '800', color: fg, maxLines: 2, lineHeight: 0.82
    });
    // Subtitle plate
    const subY = h * 0.7;
    ctx.fillStyle = accent;
    const subLines = wrapLines(sub, 2);
    const plateH = 24 + subLines.length * 46;
    ctx.fillRect(34, subY, w - 68, plateH);
    drawFittedBlock(ctx, sub, w / 2, subY + 6, w - 96, plateH - 12, {
      weight: '800', color: style === 1 ? '#101417' : bg, maxLines: 2, lineHeight: 0.9
    });
    // Tag line
    ctx.fillStyle = fg;
    ctx.font = `600 22px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '1.5px';
    const tagFit = fitFont(ctx, tag, w - 80, 26, '600', FONT_MONO, 22, 1);
    ctx.font = `600 ${tagFit}px ${FONT_MONO}`;
    ctx.fillText(tag, w / 2, subY + plateH + 40);
  });
}

export function makeExitTexture(label = 'EXIT') {
  return canvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#04140c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#5dffa8';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#7dffb8';
    ctx.shadowColor = '#42ff96';
    ctx.shadowBlur = 20;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `800 108px ${FONT_DISPLAY}`;
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '8px';
    ctx.fillText(label, 48, 84);
    // arrow
    ctx.beginPath();
    ctx.moveTo(w - 124, 114);
    ctx.lineTo(w - 124, 58);
    ctx.moveTo(w - 154, 88);
    ctx.lineTo(w - 124, 54);
    ctx.lineTo(w - 94, 88);
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#7dffb8';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  });
}

export function makeLabelTexture(text, options = {}) {
  const {
    width = 1024, height = 192, bg = '#0a0f12', fg = '#f3ead6', accent = '#ffcf33',
    border = true, sub = null, subColor = null, weight = '800', letterSpacing = 2,
    family = FONT_DISPLAY, align = 'center', borderColor = null, fontSize = null,
    monoSub = true, inset = 8
  } = options;
  return canvasTexture(width, height, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    if (border) {
      ctx.strokeStyle = borderColor || accent;
      ctx.lineWidth = inset;
      ctx.strokeRect(inset / 2, inset / 2, w - inset, h - inset);
    }
    const subH = sub ? h * 0.26 : 0;
    const pad = 30;
    ctx.fillStyle = fg;
    ctx.textBaseline = 'middle';
    ctx.textAlign = align;
    const x = align === 'center' ? w / 2 : align === 'right' ? w - pad : pad;
    const mainH = h - subH - 14;
    if (fontSize) {
      ctx.font = `${weight} ${fontSize}px ${family}`;
      if (ctx.letterSpacing !== undefined) ctx.letterSpacing = `${letterSpacing}px`;
      ctx.fillText(text, x, 8 + mainH / 2);
    } else {
      const size = fitFont(ctx, text, w - pad * 2, mainH * 0.76, weight, family, h * 0.62, letterSpacing);
      ctx.font = `${weight} ${size}px ${family}`;
      if (ctx.letterSpacing !== undefined) ctx.letterSpacing = `${letterSpacing}px`;
      ctx.fillText(text, x, 8 + mainH / 2);
    }
    if (sub) {
      ctx.fillStyle = subColor || accent;
      ctx.font = `600 ${Math.round(h * 0.115)}px ${monoSub ? FONT_MONO : FONT_DISPLAY}`;
      if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '2px';
      ctx.fillText(sub, x, h - subH * 0.55 - 4);
    }
  });
}

export function makeGlowTexture(color = '#ffffff') {
  return canvasTexture(128, 128, (ctx, w, h) => {
    const c = new THREE.Color(color);
    const rgb = `${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}`;
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, `rgba(${rgb},0.95)`);
    g.addColorStop(0.5, `rgba(${rgb},0.32)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

export function makeMuzzleTexture(color = '#ffd27a') {
  return canvasTexture(128, 128, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const c = new THREE.Color(color);
    const rgb = `${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}`;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 52);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, `rgba(${rgb},0.95)`);
    g.addColorStop(0.6, `rgba(${rgb},0.4)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      ctx.save();
      ctx.rotate((i / 7) * Math.PI * 2 + (i % 2) * 0.25);
      const len = i % 2 === 0 ? 62 : 40;
      const grad = ctx.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)');
      grad.addColorStop(0.45, `rgba(${rgb},0.85)`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  });
}

export function makeCheckerTexture(colorA = '#e6e1d4', colorB = '#171b1e', size = 128) {
  return canvasTexture(size * 2, size * 2, (ctx, w, h) => {
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? colorA : colorB;
        ctx.fillRect(x * size, y * size, size, size);
      }
    }
  }, { repeat: [1, 1] });
}

export function makeRouteTexture(stations, currentIndex) {
  return canvasTexture(900, 560, (ctx, w, h) => {
    ctx.fillStyle = '#eee8d8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#10171b';
    ctx.fillRect(0, 0, w, 96);
    ctx.fillStyle = '#f2ebd8';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `800 60px ${FONT_DISPLAY}`;
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '3px';
    ctx.fillText('NIGHT LINE 9', 42, 50);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffcf33';
    ctx.font = `600 24px ${FONT_MONO}`;
    ctx.fillText('ALL NIGHT · ALL STOPS', w - 40, 52);
    // line
    const x = 150;
    const y0 = 170;
    const gap = 94;
    ctx.strokeStyle = '#1b9f93';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(x, y0 - 36);
    ctx.lineTo(x, y0 + gap * (stations.length - 1) + 36);
    ctx.stroke();
    stations.forEach((st, i) => {
      const y = y0 + i * gap;
      const active = i === currentIndex;
      ctx.fillStyle = '#eee8d8';
      ctx.beginPath();
      ctx.arc(x, y, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = active ? '#ff5a3c' : '#10171b';
      ctx.lineWidth = active ? 13 : 8;
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#10171b';
      ctx.textAlign = 'left';
      ctx.font = `800 50px ${FONT_DISPLAY}`;
      if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '2px';
      ctx.fillText(st.name, x + 56, y - 10);
      ctx.fillStyle = '#5b665f';
      ctx.font = `600 20px ${FONT_MONO}`;
      if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '1px';
      ctx.fillText(st.line, x + 58, y + 27);
      if (active) {
        ctx.fillStyle = '#ff5a3c';
        ctx.textAlign = 'right';
        ctx.font = `700 26px ${FONT_MONO}`;
        ctx.fillText('YOU ARE HERE', w - 42, y + 6);
      }
    });
    ctx.fillStyle = 'rgba(16,23,27,0.65)';
    ctx.font = `500 18px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('SERVICE SUBJECT TO UNDEAD ACTIVITY', 40, h - 28);
  });
}

export function makeVendingTexture(title = 'NIGHT OWL', accent = '#ffcf33') {
  return canvasTexture(512, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#0a1014';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, 150);
    ctx.fillStyle = '#0a1014';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 92px ${FONT_DISPLAY}`;
    ctx.fillText(title, w / 2, 78);
    // glowing products window
    ctx.fillStyle = '#d9f6ff';
    ctx.fillRect(34, 184, w - 68, 630);
    const colors = ['#ff7a3d', '#35d3c0', '#ffcf33', '#ff4f7c', '#4d8dff', '#c5f05a'];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        const x = 62 + c * 100;
        const y = 216 + r * 118;
        ctx.fillStyle = colors[(r * 3 + c) % colors.length];
        roundRect(ctx, x, y, 66, 92, 12);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillRect(x + 8, y + 8, 10, 70);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(44 + c * 100, 310 + r * 118, 102, 8);
      }
    }
    ctx.fillStyle = '#18232a';
    ctx.fillRect(34, 846, w - 68, 132);
    ctx.fillStyle = accent;
    ctx.fillRect(w - 148, 872, 88, 34);
    ctx.fillStyle = '#f4ecd8';
    ctx.font = `700 36px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('INSERT 2 TOKENS', 58, 890);
    ctx.fillStyle = '#93a3a7';
    ctx.font = `500 22px ${FONT_MONO}`;
    ctx.fillText('COLD · SWEET · ALIVE?', 58, 944);
  });
}

export function makeArcadeTexture(title, color) {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#090712';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = '#090712';
    ctx.fillRect(36, 36, w - 72, h - 72);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.25;
    for (let i = 0; i < 8; i++) ctx.fillRect(36 + i * 56, 36, 3, h - 72);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = color;
    ctx.shadowBlur = 28;
    ctx.fillStyle = '#fff5e0';
    const lines = wrapLines(title, 2);
    const size = fitFont(ctx, lines[0], w - 110, 150, '800', FONT_DISPLAY, 170, 2);
    ctx.font = `800 ${size}px ${FONT_DISPLAY}`;
    lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.45 + (i - (lines.length - 1) / 2) * size * 0.84));
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.font = `600 30px ${FONT_MONO}`;
    ctx.fillText('INSERT COIN', w / 2, h - 86);
    // pixel alien icon
    ctx.fillStyle = color;
    const px = 16;
    const glyph = ['00111100', '01111110', '11011011', '11111111', '00100100', '01011010'];
    glyph.forEach((row, r) => {
      [...row].forEach((bit, c) => {
        if (bit === '1') ctx.fillRect(w / 2 - 64 + c * px, 84 + r * px, px - 2, px - 2);
      });
    });
  });
}
