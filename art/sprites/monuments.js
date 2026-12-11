(function (root) {
  'use strict';

  const { rect, shadow, sprite, ellipse } = root.LastStandRealmArt;

  const CRYSTAL = [
    '.....H.....', '....HWH....', '....HWGH...', '...HWWGDH..', '..HWLGGDDH.', '..HWLGGDDH.',
    '.HWLGLGDVHH', '.HLGGLDVVHH', '..HGGLDVHH.', '..HGDDVVH..', '...HDDVH...', '....HHH....'
  ];
  const CRYSTAL_INK = { H: '#543b7d', W: '#f7ecff', L: '#e4b4ff', G: '#b98cfa', D: '#8460c1', V: '#7068cc' };

  function crystal(c, p, clock, amount = 1) {
    const phase = clock * 2.2 + p.x * 0.003;
    const y = p.y - 13 - Math.round(Math.sin(phase) * 3);
    ellipse(c, p.x, p.y + 1, 17, 6, '#4c326b4d', '#b67af287');
    ellipse(c, p.x, y - 5, 21, 23, '#aa6aff29');
    if (amount > 1) {
      sprite(c, CRYSTAL, p.x - 23, y - 14, 1.45, CRYSTAL_INK);
      sprite(c, CRYSTAL, p.x + 7, y - 16, amount >= 4 ? 1.65 : 1.3, CRYSTAL_INK);
    }
    sprite(c, CRYSTAL, p.x - 13, y - 24, 2.35, CRYSTAL_INK);
    for (let i = 0; i < 5; i++) {
      const angle = phase * 0.75 + i * 2.4;
      const x = p.x + Math.cos(angle) * (19 + i % 2 * 5);
      const sy = y - 7 + Math.sin(angle) * 16 - i % 3 * 4;
      rect(c, x, sy, 2, 2, i % 2 ? '#bbaaff' : '#f9dcff');
      if (Math.sin(phase * 1.2 + i) > 0.35) {
        rect(c, x - 2, sy + 1, 6, 1, '#e8b9ff');
        rect(c, x + 1, sy - 2, 1, 6, '#f3dcff');
      }
    }
  }

  function facet(c, color, points) {
    c.beginPath();
    c.moveTo(Math.round(points[0][0]), Math.round(points[0][1]));
    for (const [x, y] of points.slice(1)) c.lineTo(Math.round(x), Math.round(y));
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }

  function hardenPixelEdges(c) {
    const pose = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
    for (let alpha = 3; alpha < pose.data.length; alpha += 4) {
      pose.data[alpha] = pose.data[alpha] >= 128 ? 255 : 0;
    }
    c.putImageData(pose, 0, 0);
  }

  const CAVE_PIXEL = 4;
  const CAVE_FRAME = { x: -112, y: -116, w: 224, h: 132 };
  const caveFrames = new Map();

  function cave(c, p, { destroyed = false, alarm = false, clock = 0 } = {}) {
    const key = destroyed ? 'ruin' : alarm ? 'alarm' : 'quiet';
    const { x, y, w, h } = CAVE_FRAME;
    if (!caveFrames.has(key)) {
      const frame = document.createElement('canvas');
      frame.width = w / CAVE_PIXEL;
      frame.height = h / CAVE_PIXEL;
      const paint = frame.getContext('2d', { willReadFrequently: true });
      paint.setTransform(1 / CAVE_PIXEL, 0, 0, 1 / CAVE_PIXEL, -x / CAVE_PIXEL, -y / CAVE_PIXEL);
      paintCave(paint, destroyed, alarm);
      hardenPixelEdges(paint);
      caveFrames.set(key, frame);
    }
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y + 24));
    shadow(c, { x: 0, y: 5 }, 198, 26);
    c.imageSmoothingEnabled = false;
    c.drawImage(caveFrames.get(key), x, y, w, h);
    if (!destroyed) caveFire(c, clock, alarm);
    c.restore();
  }

  function paintCave(c, destroyed, alarm) {
    facet(c, '#252c2d', [[-105, 1], [-88, -23], [-72, -31], [-54, -63], [-31, -81],
      [-20, -101], [4, -111], [26, -95], [33, -84], [49, -81], [66, -57], [90, -34], [105, 4], [75, 11], [-73, 11]]);
    facet(c, '#3f4a47', [[-96, -3], [-69, -37], [-52, -65], [-31, -81], [-20, -101], [4, -111], [12, -92],
      [-2, -71], [-14, -52], [-25, -36], [-47, -26], [-52, 2]]);
    facet(c, '#63695a', [[-61, -53], [-44, -69], [-31, -82], [-20, -101], [4, -111], [1, -98],
      [-21, -87], [-31, -65], [-48, -56], [-55, -41]]);
    facet(c, '#343e40', [[7, -104], [27, -95], [32, -82], [48, -78], [67, -55], [91, -29], [100, -3],
      [57, 6], [48, -21], [25, -35], [29, -62], [8, -76], [12, -92]]);
    facet(c, '#52605a', [[-33, -60], [-17, -75], [11, -81], [26, -63], [45, -47], [47, -23],
      [36, -9], [26, -49], [10, -63], [-7, -65], [-29, -49], [-40, -22], [-52, -12]]);
    facet(c, '#7c7d62', [[-34, -60], [-17, -75], [11, -81], [24, -67], [8, -72],
      [-15, -67], [-33, -53], [-43, -35], [-50, -26]]);
    facet(c, '#151a22', [[-54, 3], [-47, -23], [-31, -49], [-14, -61], [10, -66],
      [23, -56], [35, -40], [47, -9], [55, 5]]);
    facet(c, destroyed ? '#2d3033' : alarm ? '#522c31' : '#33292b',
      [[-48, 4], [-36, -17], [-18, -28], [13, -32], [31, -22], [46, -5], [51, 5]]);
    if (!destroyed) {
      rect(c, -24, -12, 48, 12, alarm ? '#824437' : '#533a32');
      rect(c, -16, -20, 28, 8, alarm ? '#6b3936' : '#43302d');
      for (const [x, y, w] of [[-36, -4, 12], [-20, 0, 16], [4, -8, 16], [24, 0, 12]]) {
        rect(c, x, y, w, 4, alarm ? '#c36649' : '#8b6545');
        rect(c, x + 4, y, 4, 4, alarm ? '#f8ac65' : '#b88a55');
      }
    }
    const stone = [[-88, -12, 12], [-76, -28, 8], [-68, -20, 16], [-60, -40, 8], [-48, -52, 8],
      [-36, -76, 12], [-24, -88, 8], [-12, -96, 8], [12, -96, 12], [24, -84, 8], [36, -72, 12],
      [40, -56, 12], [56, -48, 12], [68, -28, 12], [80, -20, 8], [-76, -4, 12], [-60, -4, 12], [64, -8, 20], [88, 0, 12]];
    for (const [x, y, w] of stone) {
      rect(c, x, y, w, 4, '#898c6882');
      rect(c, x + w - 4, y + 4, 4, 4, '#161e2480');
    }
    for (const [x, y] of [[-64, -24], [-56, -36], [-44, -64], [-28, -80], [-20, -88], [44, -60], [60, -36], [72, -12]]) {
      rect(c, x, y, 4, 4, '#777e50');
      rect(c, x + 4, y + 4, 8, 4, '#515d44');
    }
    if (destroyed) {
      for (const [x, y, w, h] of [[0, -108, 4, 16], [-8, -96, 12, 4], [-8, -92, 4, 16], [-16, -80, 12, 4], [-16, -76, 4, 12]]) {
        rect(c, x, y, w, h, '#242a32');
      }
    }
    for (const [x, y, w, h] of [[-84, 4, 12, 8], [-68, 0, 12, 8], [52, 0, 12, 8], [64, 4, 16, 8], [84, 4, 12, 8],
      ...(destroyed ? [[-40, -8, 24, 20], [-20, -24, 24, 36], [-4, -12, 24, 24], [12, -20, 24, 32], [32, -4, 16, 16]] : [])]) {
      facet(c, '#4f5554', [[x, y + h], [x + 4, y + 4], [x + w - 4, y], [x + w, y + h]]);
      rect(c, x + 4, y + 4, w - 8, 4, '#80816e');
    }
    if (!destroyed) for (const x of [-44, 40]) rect(c, x, -16, 4, 16, '#3d322a');
  }

  function caveFire(c, clock, alarm) {
    const step = Math.floor(clock * (alarm ? 10 : 6));
    for (const x of [-44, 40]) {
      rect(c, x - 4, -20, 12, 4, alarm ? '#c77049' : '#a97e49');
      rect(c, x, -24, 4, 4, '#f0b86c');
      if (step % 3 !== 0) rect(c, x + (step % 2 ? 4 : 0), -28, 4, 4, alarm ? '#ffd78c' : '#ce9256');
    }
    for (let i = 0; i < (alarm ? 7 : 3); i++) {
      const rise = (step + i * 3) % 9;
      const x = (i * 7 % 15 - 7 + Math.floor(rise / 3) % 2) * CAVE_PIXEL;
      rect(c, x, -4 - rise * CAVE_PIXEL, CAVE_PIXEL, CAVE_PIXEL, rise > 5 ? '#ad6c507a' : '#e9a66b');
    }
  }

  // ---- 古符遗迹: a broken shrine of two pillars and a stepped dais, a carved rune
  // shard hovering above it. Painted on the 2px creature grid, cached, outlined.
  const RUIN_CELL = 2;
  const RUIN_STONE = ['#2a2c38', '#474b5c', '#6f7486', '#9da2b2'];
  const RUIN_MOSS = ['#2b4529', '#4a7438', '#79a452'];
  const RUNE_STONE = ['#221b36', '#3e3163', '#625196', '#8f7cc4'];
  const RUNE_GLOW = ['#9b6cf0', '#d4b4ff', '#fff3e2'];

  function box(c, x, y, w, h, color) { c.fillStyle = color; c.fillRect(x, y, w, h); }
  // a stone block lit from the upper left, with a dark seam along the bottom and right
  function block(c, x, y, w, h, s = RUIN_STONE) {
    box(c, x, y, w, h, s[0]);
    box(c, x, y, w - 1, h - 1, s[1]);
    box(c, x, y, w - 1, 1, s[2]);
    box(c, x, y, 1, h - 1, s[2]);
    if (w > 4 && h > 2) box(c, x + 1, y, Math.min(3, w - 3), 1, s[3]);
  }

  function paintRuin(c, k) {
    const { ell, poly, limb } = k;
    // lower step, cracked
    block(c, -13, -3, 26, 3);
    box(c, -5, -3, 1, 3, RUIN_STONE[0]); box(c, 4, -2, 1, 2, RUIN_STONE[0]); box(c, 5, -3, 1, 1, RUIN_STONE[0]);
    // the dais the shard floats over, a rune band carved in its face
    block(c, -6, -6, 12, 3);
    block(c, -4, -8, 8, 2);
    for (const x of [-4, -1, 2]) box(c, x, -5, 2, 1, RUNE_GLOW[0]);
    box(c, -3, -4, 1, 1, RUNE_GLOW[0]); box(c, 3, -4, 1, 1, RUNE_GLOW[0]);
    // left pillar: tall, snapped at the top
    block(c, -12, -20, 5, 17);
    for (const y of [-16, -11, -7]) box(c, -12, y, 5, 1, RUIN_STONE[0]);
    poly(c, [[-12, -20], [-12, -23], [-10.6, -22], [-9.6, -24.4], [-8.4, -21.6], [-7, -22.6], [-7, -20]], RUIN_STONE[1]);
    poly(c, [[-12, -21], [-12, -23], [-10.6, -22], [-9.6, -24.4], [-9.2, -23]], RUIN_STONE[2]);
    box(c, -13, -4, 7, 1, RUIN_STONE[2]); // plinth lip
    // right pillar: a stump, its top drum fallen beside it
    block(c, 7, -12, 5, 9);
    for (const y of [-8]) box(c, 7, y, 5, 1, RUIN_STONE[0]);
    poly(c, [[7, -12], [7, -14], [8.4, -13.2], [9.6, -15], [11, -13], [12, -13.6], [12, -12]], RUIN_STONE[1]);
    box(c, 6, -4, 7, 1, RUIN_STONE[2]);
    block(c, 13, -4, 5, 4);
    box(c, 14, -4, 1, 3, RUIN_STONE[0]);
    // moss and creepers
    ell(c, -9.5, -22.6, 2.4, 1, RUIN_MOSS[1]); box(c, -11, -23, 2, 1, RUIN_MOSS[2]);
    ell(c, 9.5, -13.4, 2.2, 1, RUIN_MOSS[1]); box(c, 8, -14, 2, 1, RUIN_MOSS[2]);
    ell(c, -10, -3.2, 3.4, 0.9, RUIN_MOSS[1]); ell(c, 9, -3.2, 2.4, 0.9, RUIN_MOSS[1]);
    ell(c, 15.5, -4.1, 1.8, 0.8, RUIN_MOSS[1]);
    limb(c, -7.4, -21, -7.6, -14, 0.8, 0.8, RUIN_MOSS[0]);
    limb(c, -11.6, -19, -11.8, -12.5, 0.8, 0.8, RUIN_MOSS[0]);
    for (const [x, y] of [[-8, -18], [-7, -16], [-8, -14], [-12, -16], [-11, -13], [11, -10], [12, -8]]) box(c, x, y, 1, 1, RUIN_MOSS[2]);
    limb(c, 11.4, -12, 11.6, -6, 0.8, 0.8, RUIN_MOSS[0]);
    // grass tufts at the foot
    for (const [x, h] of [[-14, 2], [-6, 1], [12, 2], [19, 1]]) { box(c, x, -h, 1, h, RUIN_MOSS[1]); box(c, x + 1, -h - 1, 1, h + 1, RUIN_MOSS[2]); }
  }

  // the floating shard: a pointed slab with carved, glowing runes. lit 0..2
  function paintShard(c, k, lit) {
    const { poly, limb } = k;
    const s = RUNE_STONE;
    poly(c, [[-4.2, 0], [-4.6, -9], [-2.6, -13.4], [0, -15], [2.6, -13.4], [4.6, -9], [4.2, 0], [0, 2.2]], s[0]);
    poly(c, [[-3.6, -0.4], [-4, -9], [-2.2, -12.8], [0, -14.2], [2, -12.8], [3.6, -9], [3.2, -0.6], [0, 1.2]], s[1]);
    poly(c, [[-3.6, -0.4], [-4, -9], [-2.2, -12.8], [0, -14.2], [-1.6, -11], [-2.4, -2]], s[2]);
    limb(c, -1.6, -13, 0, -14, 0.8, 0.8, s[3]);
    box(c, -3, -9, 1, 4, s[3]);
    // carved glyphs: a ring, a stroke and a fork, lit from within
    const g = RUNE_GLOW[lit >= 1 ? 1 : 0], core = lit >= 2 ? RUNE_GLOW[2] : RUNE_GLOW[1];
    box(c, -1, -11, 2, 1, g); box(c, -2, -10, 1, 2, g); box(c, 1, -10, 1, 2, g); box(c, -1, -8, 2, 1, g);
    box(c, -1, -10, 2, 2, core);
    box(c, 0, -7, 1, 4, g); box(c, -2, -5, 1, 1, g); box(c, 2, -5, 1, 1, g); box(c, -1, -4, 1, 1, g); box(c, 1, -4, 1, 1, g);
    box(c, -1, -2, 3, 1, g);
    if (lit >= 2) box(c, 0, -6, 1, 2, core);
  }

  function relic(c, p, clock) {
    const k = root.LastStandRealmArt.creatureKit;
    shadow(c, p, 50, 12);
    if (!k) return;
    const lit = Math.floor(clock * 1.6) % 6 < 2 ? 2 : Math.floor(clock * 1.6) % 6 < 4 ? 1 : 0;
    const base = k.bitmap('ruin|base', 40, 30, 20, 28, ctx => paintRuin(ctx, k));
    const shard = k.bitmap('ruin|shard|' + lit, 14, 22, 7, 17, ctx => paintShard(ctx, k, lit));
    const float = Math.round(Math.sin(clock * 2.4) * 1.2);
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y));
    // a soft violet glow behind the shard
    const gy = -40 - float * RUIN_CELL;
    const glow = c.createRadialGradient(0, gy, 0, 0, gy, 30);
    glow.addColorStop(0, lit >= 2 ? '#c99cff55' : '#c99cff33');
    glow.addColorStop(1, '#a070ff00');
    c.fillStyle = glow;
    c.fillRect(-30, gy - 30, 60, 60);
    c.scale(RUIN_CELL, RUIN_CELL);
    k.stamp(c, base, 0, 0);
    k.stamp(c, shard, 0, -11 - float);
    // motes rising from the dais and two chips orbiting the shard
    for (let i = 0; i < 4; i++) {
      const rise = (clock * 5 + i * 4.3) % 14;
      const x = Math.round(-4 + (i * 5) % 9 + Math.sin(rise * 0.7 + i) * 1.4);
      box(c, x, Math.round(-8 - rise), 1, 1, rise > 10 ? RUNE_GLOW[0] : i % 2 ? RUNE_GLOW[1] : RUNE_GLOW[2]);
    }
    for (let i = 0; i < 2; i++) {
      const a = clock * 1.7 + i * Math.PI;
      box(c, Math.round(Math.cos(a) * 7.5) - 1, Math.round(-17 - float + Math.sin(a) * 2), 2, 1, Math.sin(a) > 0 ? RUNE_STONE[3] : RUNE_STONE[2]);
    }
    c.restore();
  }

  function campAltar(c, p, state, clock, progress = 0) {
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y - 35));
    const active = state === 'summoning';
    const ready = active || state === 'ready';
    rect(c, -20, -20, 40, 30, '#2d3039');
    rect(c, -18, -20, 36, 3, '#a79873');
    rect(c, -16, -17, 32, 25, '#555467');
    rect(c, -16, 5, 32, 3, '#9d926d');
    for (const x of [-16, 11]) {
      rect(c, x, -22, 5, 27, '#b79963');
      rect(c, x + 1, -22, 2, 25, '#e5ca8f');
    }
    facet(c, '#252d40', [[-8, -15], [8, -15], [12, -9], [8, 1], [-8, 1], [-12, -9]]);
    if (state === 'building') {
      rect(c, -20, 12, 40, 3, '#25242e');
      rect(c, -20, 12, Math.max(1, progress * 40), 3, '#d9b47d');
    } else {
      const inner = ready ? '#e7c8ff' : '#9a88ac';
      const edge = ready ? '#b485f5' : '#655a82';
      facet(c, edge, [[-3,-15],[5,-15],[9,-9],[5,-1],[-3,2],[-8,-7]]);
      facet(c, inner, [[-3,-12],[4,-12],[6,-8],[0,-2],[-4,-7]]);
      rect(c, -1, -11, 2, 4, '#fff0e1');
      if (ready) {
        const glow = c.createRadialGradient(0,-7,0,0,-7,active ? 43 : 23);
        glow.addColorStop(0, active ? '#d1a7fa8c' : '#d1a7fa44');
        glow.addColorStop(1, '#bb83fe00');
        c.fillStyle = glow;
        c.fillRect(-43,-51,86,85);
        for (let j = 0; j < (active ? 9 : 4); j++) {
          const height = (clock * (active ? 39 : 17) + j * 7) % (active ? 66 : 24);
          rect(c, -12 + (j * 8) % 27 + Math.sin(height / 8) * 6, -12 - height, 2, 2, j % 2 ? '#ffe3af' : inner);
        }
      }
    }
    c.restore();
  }

  // ---- 飞龙: a jade-scaled dragon with bronze belly plates, horned head, dusk-red
  // bat wings and a spade tail. Painted on the 2px creature grid (local x grows
  // toward the head, y = 0 is the ground), cached per wing beat / fold step.
  // The dragon is designed on the fine creature grid, then merged 2x2 into chunky
  // cells (majority colour, the eye always wins) and outlined again, so it is
  // drawn with 4px pixels and the small scale details drop out.
  const DRAGON_CELL = 4;
  const DRAGON_POSE = { w: 124, h: 96, ax: 64, ay: 86 };
  const dragonCache = new Map();
  function dragonPose(k, key, f) {
    if (dragonCache.has(key)) return dragonCache.get(key);
    const { w, h, ax, ay } = DRAGON_POSE;
    const fine = root.LastStandRealmArt.pixelCanvas?.(w, h), coarse = root.LastStandRealmArt.pixelCanvas?.(w / 2, h / 2);
    let entry = null;
    if (fine && coarse) {
      const fc = fine.getContext('2d', { willReadFrequently: true });
      // skip hairlines and specks (finger bones, scale crescents, teeth, claws):
      // after the merge they would only leave stray dots
      const chunky = {
        ...k,
        limb: (c, x1, y1, x2, y2, w1, w2, color) => { if (Math.max(w1, w2) >= 1.4) k.limb(c, x1, y1, x2, y2, w1, w2, color); },
        poly: (c, pts, color) => {
          const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
          if ((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) >= 3) k.poly(c, pts, color);
        }
      };
      fc.save(); fc.translate(ax, ay); paintDragon(fc, chunky, f); fc.restore();
      const src = fc.getImageData(0, 0, w, h).data;
      const cc = coarse.getContext('2d', { willReadFrequently: true });
      const out = cc.createImageData(w / 2, h / 2);
      const eye = parseInt(DR.eye.slice(1), 16);
      for (let y = 0; y < h / 2; y++) for (let x = 0; x < w / 2; x++) {
        const counts = new Map();
        let best = -1, most = 0, opaque = 0;
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
          const i = ((y * 2 + dy) * w + x * 2 + dx) * 4;
          if (src[i + 3] < 128) continue;
          opaque++;
          const rgb = (src[i] << 16) | (src[i + 1] << 8) | src[i + 2];
          const n = (counts.get(rgb) || 0) + 1;
          counts.set(rgb, n);
          if (n > most) { most = n; best = rgb; }
        }
        if (opaque < 2) continue;
        if (counts.has(eye)) best = eye;
        const o = (y * (w / 2) + x) * 4;
        out.data[o] = best >> 16; out.data[o + 1] = (best >> 8) & 255; out.data[o + 2] = best & 255; out.data[o + 3] = 255;
      }
      cc.putImageData(root.LastStandRealmArt.polishImage(out, { outline: k.INK, light: 0, shade: 0, grain: 0 }), 0, 0);
      entry = { canvas: coarse, ax: ax / 2, ay: ay / 2 };
    }
    if (dragonCache.size > 400) dragonCache.clear();
    dragonCache.set(key, entry);
    return entry;
  }
  const blend = (open, closed, fold) => open + (closed - open) * fold;
  const DR = {
    scale: ['#132a2b', '#24504a', '#3f7d68', '#74b08c'],
    farScale: ['#0e1e21', '#1a3a37', '#2b5a4d', '#3f7d68'],
    belly: ['#6a4426', '#a47442', '#d6a866'],
    spine: ['#4d2f24', '#94603a', '#d39a5a'],
    wing: ['#3a1726', '#6b2a3c', '#9b4552', '#c2685f'],
    farWing: ['#26101c', '#47202e', '#66303d', '#7f3e47'],
    bone: ['#8a7f68', '#cfc3a2', '#f1e9cf'],
    eye: '#ffcb47', eyeCore: '#fff6c8'
  };
  const lerpPt = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const polar = (p, deg, len) => [p[0] + Math.cos(deg * Math.PI / 180) * len, p[1] + Math.sin(deg * Math.PI / 180) * len];

  // b: wing beat -1 (down) .. 1 (up); fold 0 (flying) .. 1 (folded on the back)
  function dragonWing(c, k, S, b, fold, far) {
    const { poly, limb, ell } = k;
    const W = far ? DR.farWing : DR.wing, arm = far ? DR.farScale : DR.scale;
    const t = (b + 1) / 2;
    const a1 = -165 + t * 62;
    const openElbow = polar(S, a1, 13);
    const openWrist = polar(openElbow, a1 + 28, 16);
    const openTips = [polar(openWrist, a1 - 36, 27), polar(openWrist, a1 - 60, 27), polar(openWrist, a1 - 86, 21)];
    const foldElbow = [S[0] - 6, S[1] - 3];
    const foldWrist = [S[0] - 1, S[1] - 13];
    const foldTips = [[S[0] - 25, S[1] - 9], [S[0] - 26, S[1] - 4], [S[0] - 21, S[1] + 1]];
    const elbow = lerpPt(openElbow, foldElbow, fold), wrist = lerpPt(openWrist, foldWrist, fold);
    const tips = openTips.map((p, i) => lerpPt(p, foldTips[i], fold));
    const root = [S[0] - 13 + fold * 2, S[1] + 3];
    const scallop = (a, z) => lerpPt(lerpPt(a, z, 0.5), wrist, 0.26);
    const edge = [tips[0], scallop(tips[0], tips[1]), tips[1], scallop(tips[1], tips[2]), tips[2], lerpPt(lerpPt(tips[2], root, 0.5), wrist, 0.2), root];
    // membrane, darker panels toward the trailing edge
    poly(c, [S, elbow, wrist, ...edge], W[1]);
    poly(c, [wrist, tips[1], scallop(tips[1], tips[2]), tips[2]], W[0]);
    poly(c, [wrist, tips[2], edge[5], root, S], W[1]);
    poly(c, [S, elbow, wrist, lerpPt(wrist, tips[0], 0.35), lerpPt(S, root, 0.4)], W[2]);
    if (!far) poly(c, [elbow, wrist, lerpPt(wrist, tips[0], 0.25), lerpPt(elbow, S, 0.4)], W[3]);
    // finger bones and the arm
    const bone = far ? DR.farScale[2] : DR.bone[0];
    for (const tip of tips) limb(c, wrist[0], wrist[1], tip[0], tip[1], 1.1, 0.6, bone);
    limb(c, S[0], S[1], elbow[0], elbow[1], 3.4, 2.4, arm[1]);
    limb(c, elbow[0], elbow[1], wrist[0], wrist[1], 2.4, 1.6, arm[1]);
    if (!far) limb(c, S[0] - 0.4, S[1] - 0.6, elbow[0] - 0.3, elbow[1] - 0.5, 1.2, 0.8, arm[2]);
    // the thumb claw at the wrist
    const claw = polar(wrist, a1 + 70 - fold * 40, 2.4);
    limb(c, wrist[0], wrist[1], claw[0], claw[1], 1.3, 0.5, far ? DR.bone[0] : DR.bone[1]);
    ell(c, wrist[0], wrist[1], 1.2, 1.2, arm[far ? 1 : 2]);
  }

  function dragonLeg(c, k, hip, knee, foot, thick, s, far, front) {
    const { limb, ell, ball } = k;
    const R = { d: s[0], m: s[1], l: s[2], h: s[3] };
    if (!front) ball(c, hip[0], hip[1], thick * 0.9, thick, R);
    const draw = far ? limb : k.inked.limb;
    draw(c, knee[0], knee[1], foot[0], foot[1], thick * 0.9, thick * 0.7, s[far ? 0 : 1]);
    draw(c, hip[0], hip[1], knee[0], knee[1], thick * 1.4, thick * 0.9, s[1]);
    if (!far) limb(c, hip[0] - 0.6, hip[1] - 0.4, knee[0] - 0.5, knee[1] - 0.3, thick * 0.4, thick * 0.3, s[2]);
    ell(c, foot[0] + 0.6, foot[1] - 0.6, 2, 1.1, s[far ? 0 : 1]);
    const claw = far ? DR.bone[0] : DR.bone[1];
    for (let i = 0; i < 3; i++) limb(c, foot[0] + 1 + i * 0.9, foot[1] - 0.8, foot[0] + 2.4 + i * 1.1, foot[1] + 0.2, 0.9, 0.5, claw);
  }

  function paintDragon(c, k, f) {
    const { ell, poly, limb, ball, turn, INK } = k;
    const { b, fold, sway, blink, breathe } = f;
    const S = DR.scale, B = DR.belly, Sp = DR.spine;
    const R = { d: S[0], m: S[1], l: S[2], h: S[3] };
    const lift = breathe;
    // --- tail: a tapering chain, curled on the ground when landed, trailing in flight
    const landedTail = [[-14, -15], [-22, -10], [-30, -6], [-37, -4], [-43, -5], [-48, -8]];
    const flightTail = [[-14, -18], [-23, -18], [-32, -17], [-40, -15], [-47, -12], [-53, -9]];
    const tail = landedTail.map((p, i) => {
      const q = lerpPt(flightTail[i], p, fold);
      return [q[0], q[1] + Math.sin(i * 0.9) * sway * i * 0.35];
    });
    const widths = [10, 8, 6, 4.4, 3, 2];
    for (let i = 0; i < tail.length - 1; i++) limb(c, tail[i][0], tail[i][1], tail[i + 1][0], tail[i + 1][1], widths[i], widths[i + 1], S[1]);
    for (let i = 0; i < tail.length - 1; i++) limb(c, tail[i][0], tail[i][1] + widths[i] * 0.3, tail[i + 1][0], tail[i + 1][1] + widths[i + 1] * 0.3, widths[i] * 0.35, widths[i + 1] * 0.35, B[1]);
    for (let i = 0; i < tail.length - 2; i++) limb(c, tail[i][0], tail[i][1] - widths[i] * 0.3, tail[i + 1][0], tail[i + 1][1] - widths[i + 1] * 0.3, 1, 0.8, S[2]);
    const [tx, ty] = tail[tail.length - 1], [px, py] = tail[tail.length - 2];
    const ang = Math.atan2(ty - py, tx - px);
    const spade = [[0, 0], [2.6, -3.2], [7, 0], [2.6, 3.2]].map(([x, y]) => { const [rx, ry] = turn(x, y, ang); return [tx + rx, ty + ry]; });
    poly(c, spade, Sp[1]);
    poly(c, [spade[0], spade[1], spade[2]], Sp[2]);

    // --- far side: legs and wing, darker
    const F = DR.farScale;
    const hindKneeL = [-6, -6], hindFootL = [-8, 0], hindKneeF = [-16, -9], hindFootF = [-21, -8];
    const foreKneeL = [13, -6], foreFootL = [14, 0], foreKneeF = [15, -10], foreFootF = [19, -12];
    dragonLeg(c, k, [-6, -13 + lift], lerpPt([-12, -8], [-3, -6], fold), lerpPt([-17, -6], [-4, 0], fold), 3.6, F, true, false);
    dragonLeg(c, k, [14, -14 + lift], lerpPt([18, -10], [17, -6], fold), lerpPt([21, -11], [18, 0], fold), 2.8, F, true, true);
    dragonWing(c, k, [6, -25 + lift], Math.min(1, b + 0.4), fold, true);

    // --- body: haunch, barrel, chest
    ball(c, -10, -16 + lift, 8, 8, R);
    ball(c, 0, -16 + lift, 13, 8, R, { highlight: false });
    ball(c, 10, -18 + lift, 8, 8.4, R);
    limb(c, -14, -21.4 + lift, 12, -23.4 + lift, 1.4, 1.2, S[2]);
    limb(c, -12, -21.8 + lift, -4, -22.2 + lift, 1, 1, S[3]);
    // belly plates
    // belly plates: one band from the tail root, under the barrel, up into the throat
    limb(c, -15, -12.4 + lift, -4, -9.8 + lift, 2.4, 3.6, B[1]);
    limb(c, -4, -9.8 + lift, 8, -10.6 + lift, 3.6, 3.8, B[1]);
    limb(c, 8, -10.6 + lift, 15, -14.4 + lift, 3.8, 3, B[1]);
    for (const x of [-9, -5, -1, 3, 7, 11]) {
      const y = x < -4 ? -11.6 + (x + 4) * -0.15 : x < 8 ? -10.4 - (x + 4) * 0.03 : -11.4 - (x - 8) * 0.5;
      limb(c, x, y - 1.2 + lift, x - 0.4, y + 1.2 + lift, 0.6, 0.6, B[0]);
    }
    limb(c, -12, -12.6 + lift, 13, -13.6 + lift, 0.6, 0.6, B[2]);
    // scale rows: a few darker crescents along the flank
    for (const [x, y] of [[-12, -17], [-7, -18], [-2, -18], [3, -18], [8, -19], [-9, -14], [-4, -14], [1, -14], [6, -15]]) {
      limb(c, x, y + lift, x + 2, y + 1 + lift, 0.7, 0.7, S[0]);
    }

    // --- neck and head
    const nk = [lerpPt([14, -20], [12, -21], fold), lerpPt([21, -23], [18, -28], fold), lerpPt([27, -25], [21, -34], fold)];
    const head = lerpPt([33, -28], [25, -38], fold);
    limb(c, nk[0][0], nk[0][1] + lift, nk[1][0], nk[1][1] + lift, 9, 6.6, S[1]);
    limb(c, nk[1][0], nk[1][1] + lift, nk[2][0], nk[2][1] + lift, 6.6, 5.4, S[1]);
    limb(c, nk[2][0], nk[2][1] + lift, head[0] - 1, head[1] + lift, 5.4, 5, S[1]);
    // throat plates on the front/lower side
    const throat = (p, d) => [p[0] + d * (1 - fold * 0.2), p[1] + d * (0.9 + fold * 0.3) + lift];
    limb(c, ...throat(nk[0], 2.6), ...throat(nk[1], 2.2), 2.4, 2, B[1]);
    limb(c, ...throat(nk[1], 2.2), ...throat(nk[2], 1.8), 2, 1.8, B[1]);
    limb(c, nk[0][0] - 1, nk[0][1] - 3.4 + lift, nk[1][0] - 1.4, nk[1][1] - 2.6 + lift, 1, 1, S[2]);
    limb(c, nk[1][0] - 1.4, nk[1][1] - 2.6 + lift, nk[2][0] - 1.4, nk[2][1] - 2.4 + lift, 1, 1, S[2]);

    // dorsal spines from crown to tail
    const spines = [
      [nk[2][0] - 2.2, nk[2][1] - 2.4, 2], [nk[1][0] - 2.4, nk[1][1] - 3, 2.6], [nk[0][0] - 2, nk[0][1] - 4.2, 3],
      [6, -23.6, 3.4], [0, -22.6, 3.8], [-6, -22.4, 3.6], [-12, -21.6, 3], [-17, -19 + (1 - fold) * -1, 2.4]
    ];
    for (const [x, y, h] of spines) {
      poly(c, [[x - h * 0.55, y + 1.2 + lift], [x - h * 0.5, y - h + lift], [x + h * 0.55, y + 1.2 + lift]], Sp[1]);
      limb(c, x - h * 0.45, y + lift, x - h * 0.48, y - h + 0.6 + lift, 0.6, 0.6, Sp[2]);
    }
    for (let i = 1; i < tail.length - 1; i++) {
      const [x, y] = tail[i], h = Math.max(1.2, 2.4 - i * 0.3);
      poly(c, [[x - 1.6, y - widths[i] * 0.4], [x - 1.4, y - widths[i] * 0.4 - h], [x + 0.8, y - widths[i] * 0.4]], Sp[1]);
    }

    // the head, tilted slightly upward when landed
    const tilt = blend(0.05, -0.12, fold);
    const H = (x, y) => { const [rx, ry] = turn(x, y, tilt); return [head[0] + rx, head[1] + ry + lift]; };
    // horns behind the skull
    limb(c, ...H(-1, -2.4), ...H(-7.4, -6.6), 2.2, 0.8, DR.bone[1]);
    limb(c, ...H(-1.4, -2.4), ...H(-7, -6.2), 0.8, 0.5, DR.bone[2]);
    limb(c, ...H(-2, -0.6), ...H(-7.2, -2.2), 1.6, 0.6, DR.bone[0]);
    ball(c, ...H(0, 0), 4.4, 3.6, R);
    poly(c, [H(1.6, -2.8), H(8.4, -1.8), H(9.8, -0.2), H(9.4, 1.2), H(2, 1.6)], S[1]);
    limb(c, ...H(2.2, -2.4), ...H(8.2, -1.4), 1, 0.8, S[2]);
    // jaw and chin plates
    poly(c, [H(-0.4, 1.4), H(8.6, 1.4), H(7.8, 3.2), H(0.6, 3.6)], S[0]);
    limb(c, ...H(1, 2.6), ...H(7.2, 2.4), 1, 0.8, B[1]);
    for (const x of [3.6, 5.6, 7.4]) { const [tx2, ty2] = H(x, 1.4); poly(c, [[tx2, ty2], [tx2 + 0.8, ty2], [tx2 + 0.4, ty2 + 1.2]], DR.bone[2]); }
    // brow, eye, nostril
    limb(c, ...H(-1.2, -2.6), ...H(3.6, -2.4), 1.6, 1.2, S[0]);
    if (blink) limb(c, ...H(0.6, -1.2), ...H(2.6, -1.2), 0.8, 0.8, S[0]);
    else { ell(c, ...H(1.6, -1.2), 1.3, 0.9, DR.eye); ell(c, ...H(2, -1.3), 0.5, 0.5, DR.eyeCore); }
    ell(c, ...H(8.6, -0.8), 0.6, 0.5, INK);
    // cheek frill
    poly(c, [H(-3, 0.4), H(-6.4, 2.6), H(-2.6, 2.4)], Sp[1]);
    poly(c, [H(-2.4, 1.6), H(-5, 4.4), H(-1.2, 3)], Sp[0]);

    // --- near legs
    dragonLeg(c, k, [-10, -12 + lift], lerpPt(hindKneeF, hindKneeL, fold), lerpPt(hindFootF, hindFootL, fold), 5, S, false, false);
    dragonLeg(c, k, [11, -13 + lift], lerpPt(foreKneeF, foreKneeL, fold), lerpPt(foreFootF, foreFootL, fold), 3.8, S, false, true);

    // --- near wing over the shoulder
    dragonWing(c, k, [3, -23 + lift], b, fold, false);
  }

  function dragon(c, p, clock, mode = 'flight', flip = false, approach = 0) {
    const k = root.LastStandRealmArt.creatureKit;
    if (!k) return;
    const grounded = mode === 'landed';
    const fold = Math.round((grounded ? 1 : approach) * 8) / 8;
    // eight wing-beat frames; the downstroke is quicker than the upstroke
    const cycle = (clock * 3.1 / (Math.PI * 2)) % 1;
    const frame = fold >= 1 ? 0 : Math.floor(cycle * 8);
    const b = [1, 0.55, -0.2, -0.85, -1, -0.6, 0.05, 0.6][frame];
    const sway = Math.round(Math.sin(clock * 2.2) * 2 * (fold >= 1 ? 0.5 : 1)) / 2;
    const blink = fold >= 1 && Math.floor(clock * 2) % 13 === 12;
    const breathe = fold >= 1 && Math.floor(clock * 0.9) % 2 === 0 ? -0.6 : 0;
    const key = 'dragon|' + frame + '|' + fold + '|' + sway + '|' + (blink ? 1 : 0) + '|' + breathe;
    const pose = dragonPose(k, key, { b: blend(b, 0, fold), fold, sway, blink, breathe });
    // in flight the body rides up on each downstroke
    const lift = blend(34 + Math.sin(clock * 1.8) * 2 + (b < 0 ? 2 : 0), 0, fold);
    if (grounded) shadow(c, p, 112, 16);
    else if (fold > 0) shadow(c, p, 70 + fold * 40, 10 + fold * 6);
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y - lift));
    if (flip) c.scale(-1, 1);
    c.scale(DRAGON_CELL, DRAGON_CELL);
    k.stamp(c, pose, 0, 0);
    // a wisp of smoke from the nostrils every few seconds while resting
    if (grounded && clock % 5 < 0.9) {
      const t = clock % 5 * 4.5;
      const x = Math.round(17.5 + t), y = Math.round(-20 - t * 0.6);
      c.fillStyle = '#d9c9b28c'; c.fillRect(x, y, 1, 1);
      c.fillStyle = '#d9c9b245'; c.fillRect(x + 1, y - 1, 1, 1);
    }
    c.restore();
  }

  Object.assign(root.LastStandRealmArt, { cave, relic, crystal, campAltar, dragon });
})(globalThis);
