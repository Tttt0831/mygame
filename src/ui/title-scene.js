(function (root) {
  'use strict';

  const art = root.LastStandRealmArt;
  const { rect } = art;
  const W = 960, H = 600;
  const FIRE = { x: 688, y: 512 };
  let backdrop = null;

  function hash(n) {
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function ridge(x, seed, scale, rough) {
    return Math.sin(x / scale + seed) * 0.55 + Math.sin(x / (scale * 0.43) + seed * 2.1) * 0.3 +
      Math.sin(x / (scale * 0.17) + seed * 5.3) * 0.15 * rough;
  }

  function mix(a, b, t) {
    const pa = a.match(/\w\w/g).map(h => parseInt(h, 16)), pb = b.match(/\w\w/g).map(h => parseInt(h, 16));
    return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }

  // Sky painted in flat bands with a checker dither between them, like a hand-made palette ramp.
  function sky(c) {
    const stops = [[0, '0a0e20'], [150, '141c38'], [270, '27304f'], [345, '3d3c5a'], [390, '5a4a5e']];
    const band = 6;
    for (let y = 0; y < 400; y += band) {
      let i = 0;
      while (i < stops.length - 2 && y > stops[i + 1][0]) i++;
      const [y0, a] = stops[i], [y1, b] = stops[i + 1];
      const t = Math.max(0, Math.min(1, (y - y0) / (y1 - y0)));
      const step = Math.round(t * 5) / 5, next = Math.min(1, step + 0.2);
      rect(c, 0, y, W, band, mix(a, b, step));
      if (t * 5 % 1 > 0.5) for (let x = (y / band) % 2 * 2; x < W; x += 4) rect(c, x, y + band - 2, 2, 2, mix(a, b, next));
    }
  }

  function moonHalo(c, x, y) {
    for (const [r, alpha] of [[156, 0.022], [128, 0.026], [104, 0.032], [84, 0.04], [68, 0.05], [56, 0.06]]) {
      c.fillStyle = 'rgba(214,206,190,' + alpha + ')';
      c.beginPath();
      for (let a = 0; a < 64; a++) {
        const ang = a / 64 * Math.PI * 2;
        const px = Math.round((x + Math.cos(ang) * r) / 3) * 3, py = Math.round((y + Math.sin(ang) * r) / 3) * 3;
        if (a === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.fill();
    }
  }

  function moon(c, x, y, r) {
    for (let dy = -r; dy < r; dy += 2) {
      const half = Math.round(Math.sqrt(r * r - (dy + 1) * (dy + 1)) / 2) * 2;
      const shade = (dy + r) / (2 * r);
      rect(c, x - half, y + dy, half * 2, 2, shade < 0.55 ? '#efe3c4' : shade < 0.8 ? '#e0d0ac' : '#cbb995');
      // terminator: slightly darker rim on the lower-left
      rect(c, x - half, y + dy, Math.max(2, Math.round(half * 0.22)), 2, '#c7b38f');
    }
    for (const [dx, dy, w, h, tone] of [[-20, -16, 14, 6, '#cdbd9c'], [-16, -14, 8, 2, '#dccbaa'], [6, -24, 8, 4, '#d5c4a2'],
      [10, 2, 18, 8, '#cbb998'], [14, 4, 8, 2, '#dccaa8'], [-26, 10, 10, 6, '#c8b592'], [-6, 20, 14, 4, '#cdbb98'], [24, -8, 6, 4, '#d1bf9e']]) {
      rect(c, x + dx, y + dy, w, h, tone);
    }
    rect(c, x - 10, y - r + 6, 18, 2, '#fbf3dc');
    rect(c, x - 20, y - r + 10, 8, 2, '#fbf3dc');
  }

  function mountains(c, floor, height, color, light, seed, scale, snow) {
    for (let x = 0; x < W; x += 3) {
      const h = Math.round((ridge(x, seed, scale, 1) * 0.5 + 0.5) * height / 3) * 3;
      const top = floor - h;
      rect(c, x, top, 3, H - top, color);
      const slope = ridge(x + 3, seed, scale, 1) - ridge(x - 3, seed, scale, 1);
      if (slope < -0.01) rect(c, x, top, 3, Math.min(18, h), light);
      if (snow && h > height * 0.72) rect(c, x, top, 3, Math.round((h - height * 0.72) / 3) * 3 + 3, slope < 0 ? '#9aa3bb' : '#6c7590');
    }
  }

  function castle(c, x, y) {
    const dark = '#141a2a', rim = '#2c3550';
    rect(c, x - 52, y - 20, 104, 40, dark);
    for (const [tx, w, h] of [[-58, 18, 58], [40, 18, 52], [-12, 24, 78]]) {
      rect(c, x + tx, y - h, w, h + 20, dark);
      for (let i = 0; i < w; i += 6) rect(c, x + tx + i, y - h - 6, 4, 6, dark);
      rect(c, x + tx + w - 3, y - h, 3, h, rim);
    }
    rect(c, x - 2, y - 98, 2, 20, dark);
    rect(c, x, y - 98, 10, 6, '#7d3b3a');
    for (let i = -46; i < 40; i += 8) rect(c, x + i, y - 26, 5, 6, dark);
    // a single warm window: home is still lit
    rect(c, x - 3, y - 52, 6, 8, '#f6c56b');
    rect(c, x - 2, y - 51, 4, 3, '#fff0b5');
    rect(c, x + 46, y - 30, 4, 6, '#d99a4f');
  }

  function pine(c, x, base, height, color, rim) {
    const w = Math.round(height * 0.42);
    rect(c, x - 1, base - 6, 3, 8, color);
    for (let row = 0; row < height; row += 3) {
      const t = row / height;
      const tier = (row % 12) / 12;
      const half = Math.max(1, Math.round((w * (1 - t) * (0.7 + tier * 0.45)) / 2));
      rect(c, x - half, base - 6 - row, half * 2 + 1, 3, color);
      if (rim) rect(c, x + half - 2, base - 6 - row, 2, 3, rim);
    }
    rect(c, x, base - 6 - height, 1, 3, color);
  }

  function forest(c, floor, count, minH, maxH, color, rim, seed, fill) {
    rect(c, 0, floor, W, H - floor, fill || color);
    for (let i = 0; i < count; i++) {
      const x = Math.round((i / count) * (W + 40) - 20 + (hash(seed + i) - 0.5) * (W / count) * 0.9);
      const h = Math.round(minH + hash(seed * 7 + i) * (maxH - minH));
      const base = floor + Math.round(ridge(x, seed, 90, 0) * 6) + 4;
      pine(c, x, base, h, color, rim);
    }
  }

  function buildBackdrop() {
    const canvas = art.surface(W, H);
    const c = canvas.getContext('2d');
    sky(c);
    for (let i = 0; i < 150; i++) {
      const x = Math.floor(hash(i * 13 + 1) * W), y = Math.floor(hash(i * 17 + 5) * 330);
      if (Math.hypot(x - 760, y - 130) < 64) continue;
      rect(c, x, y, 1, 1, hash(i) > 0.7 ? '#cfd6ee' : '#7b86a8');
    }
    moonHalo(c, 760, 130);
    moon(c, 760, 130, 44);
    mountains(c, 352, 120, '#222a44', '#343e5e', 1.7, 120, true);
    castle(c, 566, 342);
    mountains(c, 382, 70, '#1a2236', '#28324d', 4.2, 80, false);
    forest(c, 402, 64, 26, 52, '#141c2b', '#26324a', 11);
    forest(c, 440, 46, 40, 78, '#0f1621', '#1f2a3c', 29);
    forest(c, 474, 30, 58, 104, '#0b1118', null, 53);
    // foreground clearing
    for (let y = 488; y < H; y += 3) {
      const t = (y - 488) / (H - 488);
      for (let x = 0; x < W; x += 3) {
        const bump = Math.round(Math.sin(x / 70) * 5 + Math.sin(x / 23) * 2);
        if (y < 492 + bump) continue;
        const shade = hash(x * 31 + y * 7) < 0.08 ? '#1d2c22' : t < 0.25 ? '#15211b' : '#121c17';
        rect(c, x, y, 3, 3, shade);
      }
    }
    for (let i = 0; i < 120; i++) {
      const x = Math.floor(hash(i * 3 + 900) * W), y = 500 + Math.floor(hash(i * 5 + 77) * 96);
      rect(c, x, y, 1, 3, '#24382a'); rect(c, x + 2, y + 1, 1, 2, '#24382a');
    }
    return canvas;
  }

  function stars(c, clock) {
    for (let i = 0; i < 26; i++) {
      const x = Math.floor(hash(i * 41 + 3) * W), y = Math.floor(hash(i * 43 + 9) * 300);
      if (Math.hypot(x - 760, y - 130) < 70 || (x < 470 && y > 130 && y < 330)) continue;
      const tw = Math.sin(clock * (1.3 + hash(i) * 2) + i * 2.3);
      if (tw < -0.3) continue;
      const big = tw > 0.75;
      rect(c, x, y, 1, 1, '#f4f1ff');
      if (big) { rect(c, x - 1, y, 3, 1, '#aab4dd'); rect(c, x, y - 1, 1, 3, '#aab4dd'); }
    }
  }

  function clouds(c, clock) {
    for (const [y, len, speed, tone, offset] of [[96, 170, 5, '#2f3958', 0], [148, 230, 3.2, '#353f60', 380],
      [182, 140, 4.1, '#2c3554', 700], [118, 120, 2.4, '#4a5476', 150]]) {
      const x = ((clock * speed + offset) % (W + len * 2)) - len;
      c.globalAlpha = 0.55;
      rect(c, x, y, len, 3, tone);
      rect(c, x + 18, y - 3, len - 50, 3, tone);
      rect(c, x + 40, y + 3, len - 70, 3, tone);
      c.globalAlpha = 1;
    }
  }

  function mist(c, clock) {
    // Broken wisps rather than full-width bars, so the haze reads as drifting fog.
    for (const [y, alpha, speed, seed] of [[398, 0.1, 6, 3], [430, 0.08, -4, 7], [462, 0.07, 3, 11]]) {
      c.fillStyle = 'rgba(160,170,200,' + alpha + ')';
      for (let k = 0; k < 5; k++) {
        const len = 60 + Math.floor(hash(seed * 13 + k) * 110), span = W + 240;
        const x = (((clock * speed + hash(seed + k * 5) * span) % span) + span) % span - 160;
        const lift = Math.floor(hash(seed * 3 + k) * 4) * 3;
        c.fillRect(Math.round(x + 12), y - lift, len - 24, 3);
        c.fillRect(Math.round(x), y + 3 - lift, len, 3);
        c.fillRect(Math.round(x + 20), y + 6 - lift, len - 46, 3);
      }
    }
  }

  function dragonPass(c, clock) {
    const period = 46, t = (clock % period) / period;
    if (t > 0.62) return;
    const p = t / 0.62;
    const startX = 1060, endX = -240;
    const x = startX + (endX - startX) * p, y = 150 + Math.sin(p * Math.PI * 1.4) * 34 - p * 30;
    c.save();
    c.translate(Math.round(x), Math.round(y));
    c.scale(0.55, 0.55);
    c.globalAlpha = 0.95;
    art.dragon(c, { x: 0, y: 0 }, clock * 0.8, 'flight', endX < startX);
    c.restore();
  }

  function fireLight(c, clock) {
    const flicker = Math.sin(clock * 9.3) * 3 + Math.sin(clock * 14.1) * 2;
    for (const [r, alpha] of [[190, 0.05], [150, 0.06], [112, 0.08], [80, 0.1], [52, 0.12]]) {
      c.fillStyle = 'rgba(255,170,80,' + alpha + ')';
      const rr = r + flicker;
      c.beginPath();
      for (let a = 0; a < 48; a++) {
        const ang = a / 48 * Math.PI * 2;
        const px = Math.round((FIRE.x + Math.cos(ang) * rr) / 3) * 3;
        const py = Math.round((FIRE.y - 8 + Math.sin(ang) * rr * 0.45) / 3) * 3;
        if (a === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.fill();
    }
  }

  function embers(c, clock) {
    for (let i = 0; i < 18; i++) {
      const life = 2.4 + hash(i * 7) * 1.6;
      const t = ((clock + hash(i * 3) * life) % life) / life;
      const x = FIRE.x + (hash(i * 11) - 0.5) * 26 + Math.sin(clock * 2 + i) * 6 * t;
      const y = FIRE.y - 24 - t * 120;
      c.globalAlpha = 1 - t;
      rect(c, x, y, t < 0.3 ? 2 : 1, t < 0.3 ? 2 : 1, t < 0.4 ? '#ffd27a' : '#f08a42');
    }
    c.globalAlpha = 1;
  }

  function fireflies(c, clock) {
    for (let i = 0; i < 14; i++) {
      const bx = hash(i * 19 + 2) * W, by = 430 + hash(i * 23 + 1) * 120;
      const x = bx + Math.sin(clock * 0.6 + i) * 18, y = by + Math.cos(clock * 0.8 + i * 1.7) * 10;
      const glow = Math.sin(clock * 2.2 + i * 1.9);
      if (glow < 0.1) continue;
      c.globalAlpha = glow;
      rect(c, x - 1, y - 1, 3, 3, '#c9f27a44');
      rect(c, x, y, 1, 1, '#eaffb0');
    }
    c.globalAlpha = 1;
  }

  function campsite(c, clock) {
    fireLight(c, clock);
    const s = 2;
    c.save();
    c.translate(FIRE.x, FIRE.y);
    c.scale(s, s);
    art.shadow(c, { x: -58, y: -6 }, 60, 8);
    art.tent(c, { x: -58, y: -8 });
    art.shadow(c, { x: 66, y: -12 }, 66, 9);
    art.lodge(c, { x: 66, y: -14 }, 'archer', clock);
    art.shadow(c, { x: 0, y: 0 }, 52, 9);
    art.fire(c, { x: 0, y: -2 }, clock, 2);
    art.actor(c, { x: -30, y: 6 }, { angle: 0 }, 'archer', clock);
    art.actor(c, { x: 31, y: 8 }, { angle: Math.PI }, 'player', clock);
    art.actor(c, { x: 4, y: 28 }, { angle: -Math.PI / 2 }, 'builder', clock);
    c.restore();
    // warm rim light on the figures' faces
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = 'rgba(255,140,60,0.05)';
    c.fillRect(FIRE.x - 110, FIRE.y - 90, 220, 120);
    c.globalCompositeOperation = 'source-over';
  }

  function vignette(c) {
    const g = c.createRadialGradient(330, 250, 80, 330, 260, 520);
    g.addColorStop(0, 'rgba(6,9,18,0.55)');
    g.addColorStop(0.45, 'rgba(6,9,18,0.25)');
    g.addColorStop(1, 'rgba(6,9,18,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const edge = c.createLinearGradient(0, 0, 0, H);
    edge.addColorStop(0, 'rgba(3,5,12,0.45)'); edge.addColorStop(0.18, 'rgba(3,5,12,0)');
    edge.addColorStop(0.82, 'rgba(3,5,12,0)'); edge.addColorStop(1, 'rgba(3,5,12,0.6)');
    c.fillStyle = edge; c.fillRect(0, 0, W, H);
  }

  function titleScene(game) {
    const c = game.ctx, clock = game.clock;
    if (!backdrop) backdrop = buildBackdrop();
    const smoothing = c.imageSmoothingEnabled;
    c.imageSmoothingEnabled = false;
    c.drawImage(backdrop, 0, 0, W, H);
    c.imageSmoothingEnabled = smoothing;
    stars(c, clock);
    clouds(c, clock);
    dragonPass(c, clock);
    mist(c, clock);
    campsite(c, clock);
    embers(c, clock);
    fireflies(c, clock);
    vignette(c);
  }

  // Title lockup for the main menu; drawn by the view layer above the scene.
  function titleLockup(game) {
    const c = game.ctx, clock = game.clock;
    const glow = 0.5 + Math.sin(clock * 1.4) * 0.5;
    art.pixelText(c, '长夜归途', 262, 180, { size: 30, scale: 3, align: 'center', weight: 800,
      ramp: ['#fff6d8', '#ffe2a0', '#f2bd6a', '#d08a3c', '#a9622c'], outline: '#1b0f08', shadow: '#00000099',
      glow: 'rgba(255,190,110,' + (0.10 + glow * 0.08).toFixed(3) + ')' });
    art.pixelText(c, 'THE  LONG  NIGHT  HOME', 262, 252, { size: 11, scale: 2, align: 'center', weight: 700,
      ramp: ['#d9dcf0', '#a9b0cf'], outline: '#0b0e1c', shadow: null });
    rect(c, 132, 276, 92, 2, '#c99a58'); rect(c, 300, 276, 92, 2, '#c99a58');
    rect(c, 256, 273, 12, 8, '#c99a58'); rect(c, 259, 275, 6, 4, '#f6d48d');
    game.text('从一堆篝火，守到飞龙降临。', 262, 304, 17, '#e3d2b0', 'center', '600');
    game.text('探索 · 招募 · 建造 · 守夜 · 撤离', 262, 330, 12, '#9fa8bf', 'center', '600');
  }

  root.LongNightTitle = { titleScene, titleLockup };
})(globalThis);
